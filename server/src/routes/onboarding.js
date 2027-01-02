"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const zod_1 = require("zod");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const Settings_1 = require("../models/Settings");
const OnboardingSubmission_1 = require("../models/OnboardingSubmission");
const Employee_1 = require("../models/Employee");
const HiringLead_1 = require("../models/HiringLead");
const SalaryStructure_1 = require("../models/SalaryStructure");
const User_1 = require("../models/User");
const Announcement_1 = require("../models/Announcement");
const validators_1 = require("../lib/validators");
const crypto_2 = require("../lib/crypto");
const rate_limit_1 = require("../lib/rate-limit");
const mail_1 = require("../lib/mail");
const notify_1 = require("../lib/notify");
const storage_1 = require("../lib/storage");
const audit_1 = require("../lib/audit");
const cache_1 = require("../lib/cache");
const email_template_1 = require("../lib/email-template");
const onboarding_welcome_1 = require("../lib/onboarding-welcome");
const route_utils_1 = require("../lib/route-utils");
const branch_1 = require("../lib/branch");
const router = (0, express_1.Router)();
router.get("/status", async (req, res) => {
    const settings = await (0, cache_1.getCachedSettings)();
    const token = String(req.query.token || "").trim();
    let inviteValid = false;
    let inviteReason = "This onboarding form can only be opened using the personal link sent to your email by HR.";
    let invitedCandidate = null;
    if (token && token.length >= 12) {
        await (0, db_1.connectDB)();
        const lead = await HiringLead_1.HiringLead.findOne({ onboardingToken: token, deletedAt: null })
            .select("name email phone interestedRole")
            .lean();
        if (lead) {
            inviteValid = true;
            inviteReason = "";
            invitedCandidate = {
                name: lead.name || "",
                email: lead.email || "",
                phone: lead.phone || "",
                role: lead.interestedRole || "",
            };
        }
        else {
            inviteReason = "This onboarding invitation link is invalid or expired. Please contact HR.";
        }
    }
    else if (!token && settings.onboardingEnabled) {
        inviteValid = true;
        inviteReason = "";
    }
    res.json({
        enabled: settings.onboardingEnabled,
        passcodeRequired: settings.onboardingPasscodeEnabled,
        companyName: settings.companyName,
        inviteValid,
        inviteReason,
        invitedCandidate,
    });
});
router.post("/verify-passcode", async (req, res) => {
    const ip = (0, rate_limit_1.getClientIp)(req);
    const rl = await (0, rate_limit_1.checkRateLimit)(`passcode:${ip}`, 15, 300);
    if (!rl.allowed) {
        res.status(429).json({ error: "Too many attempts. Try again later." });
        return;
    }
    const parsed = zod_1.z.object({ passcode: zod_1.z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Passcode is required" });
        return;
    }
    await (0, db_1.connectDB)();
    const settings = await Settings_1.Settings.findOne({ key: "default" }).lean();
    if (!settings?.onboardingPasscodeEnabled || !settings.onboardingPasscodeHash) {
        res.json({ ok: true });
        return;
    }
    const valid = await bcryptjs_1.default.compare(parsed.data.passcode, settings.onboardingPasscodeHash);
    if (!valid) {
        res.status(403).json({ error: "Invalid joining passcode" });
        return;
    }
    res.json({ ok: true });
});
router.post("/submit", async (req, res) => {
    try {
        const ip = (0, rate_limit_1.getClientIp)(req);
        const rl = await (0, rate_limit_1.checkRateLimit)(`onboard_submit:${ip}`, 10, 900);
        if (!rl.allowed) {
            res.status(429).json({
                error: "Too many submissions from this IP. Please try again later.",
            });
            return;
        }
        const parsed = validators_1.onboardingSubmitSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({
                error: parsed.error.issues[0]?.message || "Validation failed",
                issues: parsed.error.issues,
            });
            return;
        }
        const data = parsed.data;
        await (0, db_1.connectDB)();
        const settings = await Settings_1.Settings.findOne({ key: "default" }).lean();
        if (settings && !settings.onboardingEnabled) {
            res.status(403).json({ error: "Onboarding is currently closed." });
            return;
        }
        if (settings?.onboardingPasscodeEnabled && settings.onboardingPasscodeHash) {
            if (!data.passcode ||
                !(await bcryptjs_1.default.compare(data.passcode, settings.onboardingPasscodeHash))) {
                res
                    .status(403)
                    .json({ error: "Valid company joining passcode is required." });
                return;
            }
        }
        const aadhaarHash = (0, crypto_2.hashField)(data.identity.aadhaarNumber);
        const panNumber = (data.identity.panNumber || "").trim().toUpperCase();
        const panHash = panNumber ? (0, crypto_2.hashField)(panNumber) : "";
        const panDocKey = data.identity.panDocKey || "";
        const accountHash = (0, crypto_2.hashField)(data.bank.accountNumber);
        const emailLower = data.personal.email.toLowerCase().trim();
        const phoneTrim = data.personal.phone.trim();
        const dupOr = [
            { "identity.aadhaarHash": aadhaarHash },
            ...(panHash ? [{ "identity.panHash": panHash }] : []),
            { "personal.email": emailLower },
            { "personal.phone": phoneTrim },
        ];
        if (data.referenceNo) {
            const refNorm = String(data.referenceNo).trim().toUpperCase();
            const existing = await OnboardingSubmission_1.OnboardingSubmission.findOne({
                referenceNo: refNorm,
                status: "CORRECTION_REQUESTED",
                deletedAt: null,
            });
            if (!existing) {
                res
                    .status(404)
                    .json({ error: "Correction submission not found or not editable." });
                return;
            }
            const existingPhone = String(existing.personal?.phone || "").replace(/\D/g, "").slice(-10);
            const submittedPhone = String(phoneTrim || "").replace(/\D/g, "").slice(-10);
            if (!existingPhone || submittedPhone !== existingPhone) {
                res.status(403).json({ error: "Phone number must match the original onboarding submission to save corrections." });
                return;
            }
            const [dupEmpCorr, dupSubCorr] = await Promise.all([
                Employee_1.Employee.findOne({
                    deletedAt: null,
                    $or: dupOr,
                }).select("_id").lean(),
                OnboardingSubmission_1.OnboardingSubmission.findOne({
                    _id: { $ne: existing._id },
                    deletedAt: null,
                    status: { $nin: ["REJECTED"] },
                    $or: dupOr,
                }).select("referenceNo").lean(),
            ]);
            if (dupEmpCorr) {
                res.status(409).json({
                    error: "An employee with this Aadhaar, PAN, email, or phone already exists in our records.",
                });
                return;
            }
            if (dupSubCorr) {
                res.status(409).json({
                    error: `A submission already exists with these details (Ref: ${dupSubCorr.referenceNo}).`,
                });
                return;
            }
            existing.personal = { ...data.personal, email: emailLower };
            existing.family = data.family;
            existing.education = data.education;
            existing.health = data.health;
            existing.identity = {
                aadhaarEnc: (0, crypto_2.encryptField)(data.identity.aadhaarNumber),
                aadhaarHash,
                aadhaarMasked: (0, crypto_2.maskAadhaar)(data.identity.aadhaarNumber),
                aadhaarFrontKey: data.identity.aadhaarFrontKey,
                aadhaarBackKey: data.identity.aadhaarBackKey || "",
                panEnc: panNumber ? (0, crypto_2.encryptField)(panNumber) : "",
                panHash,
                panMasked: panNumber ? (0, crypto_2.maskPan)(panNumber) : "",
                panDocKey,
            };
            existing.bank = {
                holderName: data.bank.holderName,
                bankName: data.bank.bankName,
                accountEnc: (0, crypto_2.encryptField)(data.bank.accountNumber),
                accountHash,
                accountMasked: (0, crypto_2.maskAccount)(data.bank.accountNumber),
                ifsc: data.bank.ifsc.toUpperCase(),
                branch: data.bank.branch,
                chequeKey: data.bank.chequeKey,
            };
            existing.previousEmployment = data.previousEmployment;
            existing.profilePhotoKey = data.profilePhotoKey;
            existing.declarationAccepted = true;
            existing.signatureType = data.signatureType;
            existing.signatureValue = data.signatureValue;
            existing.status = "PENDING_REVIEW";
            existing.remarks = "";
            existing.submittedIp = ip;
            await existing.save();
            await (0, notify_1.createNotification)({
                targetRole: "HR",
                title: "Onboarding Correction Resubmitted",
                message: `${data.personal.fullName} (${existing.referenceNo}) resubmitted their form.`,
                type: "INFO",
                link: `/onboarding/${existing._id}`,
            });
            res.json({ referenceNo: existing.referenceNo, status: existing.status });
            return;
        }
        let submissionBranch = (0, branch_1.normalizeBranch)(data.branch);
        const inviteToken = String(data.onboardingToken || "").trim();
        if (inviteToken) {
            if (inviteToken.length < 12) {
                res.status(403).json({
                    error: "Invalid or expired onboarding invitation link. Please contact HR.",
                });
                return;
            }
            const invitedLead = await HiringLead_1.HiringLead.findOne({
                onboardingToken: inviteToken,
                deletedAt: null,
            }).select("email branch").lean();
            if (!invitedLead) {
                res.status(403).json({
                    error: "Invalid or expired onboarding invitation link. Please contact HR.",
                });
                return;
            }
            if (invitedLead.email && invitedLead.email.toLowerCase().trim() !== emailLower) {
                res.status(403).json({
                    error: `Please submit using the invited email address (${invitedLead.email}).`,
                });
                return;
            }
            if (invitedLead.branch) {
                submissionBranch = (0, branch_1.normalizeBranch)(invitedLead.branch);
            }
        }
        const dupEmp = await Employee_1.Employee.findOne({
            deletedAt: null,
            $or: dupOr,
        }).lean();
        if (dupEmp) {
            res.status(409).json({
                error: "An employee with this Aadhaar, PAN, email, or phone already exists in our records.",
            });
            return;
        }
        const dupSub = await OnboardingSubmission_1.OnboardingSubmission.findOne({
            deletedAt: null,
            status: { $nin: ["REJECTED"] },
            $or: dupOr,
        }).lean();
        if (dupSub) {
            res.status(409).json({
                error: `A submission already exists with these details (Ref: ${dupSub.referenceNo}).`,
            });
            return;
        }
        const referenceNo = `ONB-${new Date().getFullYear()}-${crypto_1.default
            .randomBytes(3)
            .toString("hex")
            .toUpperCase()}`;
        const created = await OnboardingSubmission_1.OnboardingSubmission.create({
            referenceNo,
            branch: submissionBranch,
            status: "PENDING_REVIEW",
            personal: { ...data.personal, email: emailLower },
            family: data.family,
            education: data.education,
            health: data.health,
            identity: {
                aadhaarEnc: (0, crypto_2.encryptField)(data.identity.aadhaarNumber),
                aadhaarHash,
                aadhaarMasked: (0, crypto_2.maskAadhaar)(data.identity.aadhaarNumber),
                aadhaarFrontKey: data.identity.aadhaarFrontKey,
                aadhaarBackKey: data.identity.aadhaarBackKey || "",
                panEnc: panNumber ? (0, crypto_2.encryptField)(panNumber) : "",
                panHash,
                panMasked: panNumber ? (0, crypto_2.maskPan)(panNumber) : "",
                panDocKey,
            },
            bank: {
                holderName: data.bank.holderName,
                bankName: data.bank.bankName,
                accountEnc: (0, crypto_2.encryptField)(data.bank.accountNumber),
                accountHash,
                accountMasked: (0, crypto_2.maskAccount)(data.bank.accountNumber),
                ifsc: data.bank.ifsc.toUpperCase(),
                branch: data.bank.branch,
                chequeKey: data.bank.chequeKey,
            },
            previousEmployment: data.previousEmployment,
            profilePhotoKey: data.profilePhotoKey,
            declarationAccepted: true,
            signatureType: data.signatureType,
            signatureValue: data.signatureValue,
            submittedIp: ip,
        });
        (0, route_utils_1.waitUntilBackground)(
            mail_1.mailService.send({
                to: emailLower,
                subject: `Onboarding Form Received · Ref ${referenceNo}`,
                html: (0, email_template_1.buildBrandedEmail)({
                    companyName: settings?.companyName || "corporate-mart",
                    companyAddress: settings?.companyAddress || undefined,
                    title: "Onboarding Submission Received",
                    subtitle: `Reference: ${referenceNo}`,
                    greeting: `Dear <strong>${(0, email_template_1.escHtml)(data.personal.fullName)}</strong>,`,
                    intro: `Thank you for submitting your digital onboarding form and KYC documents to <strong>${(0, email_template_1.escHtml)(settings?.companyName || "our company")}</strong>.`,
                    details: [
                        { label: "Reference Number", value: referenceNo },
                        { label: "Applicant Name", value: data.personal.fullName },
                        { label: "Status", value: "Pending HR Verification" },
                    ],
                    bodyHtml: `<p style="margin:0;">Our HR team is reviewing your details and will notify you once your employee profile is activated. Please keep your Reference Number safe for future reference.</p>`,
                }),
            })
        );
        await Promise.all([
            (0, notify_1.createNotification)({
                targetRole: "HR",
                title: "New Onboarding Submission",
                message: `${data.personal.fullName} submitted onboarding form (${referenceNo}).`,
                type: "INFO",
                link: `/onboarding/${created._id}`,
            }),
            (0, notify_1.createNotification)({
                targetRole: "ADMIN",
                title: "New Onboarding Submission",
                message: `${data.personal.fullName} submitted onboarding form (${referenceNo}).`,
                type: "INFO",
                link: `/onboarding/${created._id}`,
            }),
        ]);
        res.status(201).json({ referenceNo, status: created.status });
    }
    catch (err) {
        console.error("Onboarding submit error:", err);
        res.status(500).json({ error: "Failed to submit onboarding form" });
    }
});
router.post("/lookup", async (req, res) => {
    const ip = (0, rate_limit_1.getClientIp)(req);
    const rl = await (0, rate_limit_1.checkRateLimit)(`onboard_lookup:${ip}`, 15, 300);
    if (!rl.allowed) {
        res.status(429).json({ error: "Too many attempts" });
        return;
    }
    const parsed = zod_1.z
        .object({ referenceNo: zod_1.z.string().min(4), phone: zod_1.z.string().min(10) })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Reference number and phone are required" });
        return;
    }
    await (0, db_1.connectDB)();
    const sub = await OnboardingSubmission_1.OnboardingSubmission.findOne({
        referenceNo: parsed.data.referenceNo.trim().toUpperCase(),
        "personal.phone": parsed.data.phone.trim(),
        deletedAt: null,
    }).lean();
    if (!sub) {
        res.status(404).json({ error: "No matching submission found" });
        return;
    }
    if (sub.status !== "CORRECTION_REQUESTED") {
        res.status(400).json({
            error: `Submission status is ${sub.status}. Only submissions marked for correction can be edited.`,
        });
        return;
    }
    res.json({
        submission: {
            referenceNo: sub.referenceNo,
            remarks: sub.remarks,
            personal: sub.personal,
            family: sub.family,
            education: sub.education,
            health: sub.health,
            identity: {
                aadhaarNumber: (0, crypto_2.decryptField)(sub.identity.aadhaarEnc),
                aadhaarFrontKey: sub.identity.aadhaarFrontKey,
                aadhaarBackKey: sub.identity.aadhaarBackKey,
                panNumber: sub.identity.panEnc ? (0, crypto_2.decryptField)(sub.identity.panEnc) : "",
                panDocKey: sub.identity.panDocKey || "",
            },
            bank: {
                holderName: sub.bank.holderName,
                bankName: sub.bank.bankName,
                accountNumber: (0, crypto_2.decryptField)(sub.bank.accountEnc),
                confirmAccountNumber: (0, crypto_2.decryptField)(sub.bank.accountEnc),
                ifsc: sub.bank.ifsc,
                branch: sub.bank.branch,
                chequeKey: sub.bank.chequeKey,
            },
            previousEmployment: sub.previousEmployment,
            profilePhotoKey: sub.profilePhotoKey,
            signatureType: sub.signatureType,
            signatureValue: sub.signatureValue,
        },
    });
});
// HR & Admin protected routes
router.get("/", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const status = String(req.query.status || "");
    const search = String(req.query.search || "").trim();
    const branch = (0, branch_1.getRequestBranch)(req);
    await (0, db_1.connectDB)();
    const filter = { deletedAt: null };
    if (status && status !== "ALL")
        filter.status = status;
    if (search) {
        const safeSearch = (0, route_utils_1.escapeRegex)(search);
        filter.$or = [
            { referenceNo: { $regex: safeSearch, $options: "i" } },
            { "personal.fullName": { $regex: safeSearch, $options: "i" } },
            { "personal.email": { $regex: safeSearch, $options: "i" } },
            { "personal.phone": { $regex: safeSearch, $options: "i" } },
        ];
    }
    const submissions = await OnboardingSubmission_1.OnboardingSubmission.find((0, branch_1.mergeBranchFilter)(filter, branch))
        .select("-identity.aadhaarEnc -identity.panEnc -bank.accountEnc -identity.aadhaarHash -identity.panHash -bank.accountHash")
        .sort({ createdAt: -1 })
        .lean();
    const enriched = await Promise.all(submissions.map(async (s) => ({
        ...s,
        branch: (0, branch_1.normalizeBranch)(s.branch),
        profilePhotoUrl: await safeSign(s.profilePhotoKey),
    })));
    res.json({ submissions: enriched, branch });
}));
async function safeSign(key) {
    if (!key)
        return null;
    try {
        return await storage_1.storageService.getSignedReadUrl(key);
    }
    catch {
        return null;
    }
}
router.get("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const sub = await OnboardingSubmission_1.OnboardingSubmission.findOne({
        _id: req.params.id,
        deletedAt: null,
    })
        .select("-identity.aadhaarEnc -identity.panEnc -bank.accountEnc -identity.aadhaarHash -identity.panHash -bank.accountHash")
        .lean();
    if (!sub) {
        res.status(404).json({ error: "Submission not found" });
        return;
    }
    const [profilePhoto, aadhaar, panDoc, cheque, lastSlip, joiningLetter, experienceLetter, certificate] = await Promise.all([
        safeSign(sub.profilePhotoKey),
        safeSign(sub.identity?.aadhaarFrontKey || sub.identity?.aadhaarBackKey),
        safeSign(sub.identity?.panDocKey),
        safeSign(sub.bank?.chequeKey),
        safeSign(sub.previousEmployment?.lastSlipKey),
        safeSign(sub.previousEmployment?.joiningLetterKey),
        safeSign(sub.previousEmployment?.experienceLetterKey),
        safeSign(sub.education?.certificateKey || sub.previousEmployment?.certificateKey),
    ]);
    const signedUrls = {
        profilePhoto,
        aadhaar,
        panDoc,
        cheque,
        lastSlip,
        joiningLetter,
        experienceLetter,
        certificate,
    };
    const docKeys = {
        aadhaar: sub.identity?.aadhaarFrontKey || sub.identity?.aadhaarBackKey || "",
        panDoc: sub.identity?.panDocKey || "",
        cheque: sub.bank?.chequeKey || "",
        lastSlip: sub.previousEmployment?.lastSlipKey || "",
        joiningLetter: sub.previousEmployment?.joiningLetterKey || "",
        experienceLetter: sub.previousEmployment?.experienceLetterKey || "",
        certificate: sub.education?.certificateKey || sub.previousEmployment?.certificateKey || "",
    };
    res.json({ submission: { ...sub, branch: (0, branch_1.normalizeBranch)(sub.branch) }, signedUrls, docKeys });
}));
router.post("/:id/review", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = validators_1.approveOnboardingSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({
            error: parsed.error.issues[0]?.message || "Invalid review payload",
        });
        return;
    }
    const { action, remarks, employment, salary } = parsed.data;
    await (0, db_1.connectDB)();
    const sub = await OnboardingSubmission_1.OnboardingSubmission.findOne({
        _id: req.params.id,
        deletedAt: null,
    });
    if (!sub) {
        res.status(404).json({ error: "Submission not found" });
        return;
    }
    if (sub.status === "APPROVED") {
        res.status(400).json({ error: "Submission is already approved" });
        return;
    }
    if (action !== "APPROVE") {
        if ((action === "REJECT" || action === "REQUEST_CORRECTION") &&
            !remarks?.trim()) {
            res.status(400).json({
                error: "Remarks are required for rejection or correction request",
            });
            return;
        }
        sub.status = action === "REJECT" ? "REJECTED" : "CORRECTION_REQUESTED";
        sub.remarks = remarks || "";
        sub.reviewedBy = req.user.userId;
        sub.reviewedAt = new Date();
        await sub.save();
        await (0, audit_1.recordAuditLog)({
            actor: req.user,
            action: `ONBOARDING_${action}`,
            entityType: "OnboardingSubmission",
            entityId: String(req.params.id),
            details: { referenceNo: sub.referenceNo, remarks },
        });
        if (action === "REQUEST_CORRECTION") {
            const originHeader = String(req.headers?.origin || "").trim();
            const hostHeader = req.get?.("host");
            const protoHeader = String(req.headers?.["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
            const clientUrl = (process.env.CLIENT_URL && process.env.CLIENT_URL.trim())
                ? process.env.CLIENT_URL.trim().replace(/\/$/, "")
                : (originHeader && /^https?:\/\//i.test(originHeader))
                    ? originHeader.replace(/\/$/, "")
                    : hostHeader
                        ? `${protoHeader}://${hostHeader}`
                        : "http://localhost:5173";
            await mail_1.mailService.send({
                to: sub.personal.email,
                subject: `Action Required: Onboarding Correction · Ref ${sub.referenceNo}`,
                html: (0, email_template_1.buildBrandedEmail)({
                    title: "Onboarding Correction Requested",
                    subtitle: `Reference: ${sub.referenceNo}`,
                    greeting: `Dear <strong>${(0, email_template_1.escHtml)(sub.personal.fullName)}</strong>,`,
                    intro: `Our HR team has reviewed your onboarding submission (<strong>${(0, email_template_1.escHtml)(sub.referenceNo)}</strong>) and requested the following update:`,
                    details: [
                        { label: "Reference Number", value: sub.referenceNo },
                        { label: "HR Remarks", value: remarks },
                    ],
                    bodyHtml: `<p style="margin:0;">Please open the onboarding portal below, choose <strong>Edit Correction</strong>, and enter your Reference Number and Phone Number to update your form.</p>`,
                    ctaLabel: "Update Onboarding Form",
                    ctaUrl: `${clientUrl}/join`,
                }),
            });
        }
        res.json({ status: sub.status });
        return;
    }
    if (!employment || !salary) {
        res.status(400).json({
            error: "Employment details and salary breakup are required to approve",
        });
        return;
    }
    const empEmailLower = sub.personal.email.toLowerCase();
    const existingUserConflict = await User_1.User.findOne({ email: empEmailLower, deletedAt: null }).select("_id role employeeId").lean();
    if (existingUserConflict && ["ADMIN", "HR", "ACCOUNTS"].includes(existingUserConflict.role)) {
        res.status(409).json({
            error: "This email belongs to an existing Admin/HR/Accounts account. Update the candidate's email before approving.",
        });
        return;
    }
    const tempPassword = `CM-${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`;
    const scheduledWelcomeDate = (0, onboarding_welcome_1.addDaysToDateStr)(employment.dateOfJoining, 5) || employment.dateOfJoining;
    const employeeBranch = (0, branch_1.normalizeBranch)(parsed.data.branch || sub.branch);
    const employeeEmployment = employeeBranch === "CHENNAI"
        ? { ...employment, workMode: "WFH" }
        : employment;
    try {
        const result = await (0, db_1.withTransaction)(async (session) => {
            const count = await Employee_1.Employee.countDocuments({}, { session: session ?? undefined });
            let seq = count + 1;
            let employeeCode = `EMP-${String(seq).padStart(4, "0")}`;
            while (await Employee_1.Employee.exists({ employeeCode }).session(session ?? null)) {
                seq++;
                employeeCode = `EMP-${String(seq).padStart(4, "0")}`;
            }
            const [createdEmp] = await Employee_1.Employee.create([
                {
                    employeeCode,
                    branch: employeeBranch,
                    status: "ACTIVE",
                    onboardingId: sub._id,
                    personal: { ...sub.personal, profilePhotoKey: sub.profilePhotoKey },
                    family: sub.family,
                    education: sub.education,
                    health: sub.health,
                    identity: {
                        aadhaarEnc: sub.identity.aadhaarEnc,
                        aadhaarHash: sub.identity.aadhaarHash,
                        aadhaarMasked: sub.identity.aadhaarMasked,
                        aadhaarFrontKey: sub.identity.aadhaarFrontKey,
                        aadhaarBackKey: sub.identity.aadhaarBackKey,
                        panEnc: sub.identity.panEnc || "",
                        panHash: sub.identity.panHash || "",
                        panMasked: sub.identity.panMasked || "",
                        panDocKey: sub.identity.panDocKey || "",
                    },
                    bank: {
                        holderName: sub.bank.holderName,
                        bankName: sub.bank.bankName,
                        accountEnc: sub.bank.accountEnc,
                        accountMasked: sub.bank.accountMasked,
                        ifsc: sub.bank.ifsc,
                        branch: sub.bank.branch,
                        chequeKey: sub.bank.chequeKey,
                    },
                    documents: {
                        lastSlipKey: sub.previousEmployment.lastSlipKey,
                        joiningLetterKey: sub.previousEmployment.joiningLetterKey,
                        lastSalary: sub.previousEmployment.lastSalary,
                        experienceLetterKey: sub.previousEmployment.experienceLetterKey,
                        certificateKey: sub.education?.certificateKey || sub.previousEmployment.certificateKey,
                        uan: sub.previousEmployment.uan,
                        highestQualification: sub.education?.highestQualification || sub.previousEmployment.highestQualification,
                    },
                    employment: employeeEmployment,
                    onboardingWelcome: {
                        scheduledDate: scheduledWelcomeDate,
                        emailSent: false,
                        popupCreated: false,
                        tempPasswordEnc: (0, crypto_2.encryptField)(tempPassword),
                        department: employment.department,
                        designation: employment.designation,
                        dateOfJoining: employment.dateOfJoining,
                        reportingManager: employment.reportingManager || "",
                    },
                },
            ], { session: session ?? undefined });
            const toPaise = (r) => Math.round((Number(r) || 0) * 100);
            const basicPaise = toPaise(salary.basicRupees);
            const hraPaise = toPaise(salary.hraRupees);
            const variablePaise = toPaise(salary.variableRupees);
            const allowancesPaise = toPaise(salary.allowancesRupees);
            const incentivePaise = toPaise(salary.incentiveRupees);
            const weeklyIncentivePaise = toPaise(salary.weeklyIncentivePaise ?? salary.weeklyIncentiveRupees);
            const computedGross = basicPaise + hraPaise + variablePaise + allowancesPaise + incentivePaise;
            await SalaryStructure_1.SalaryStructure.create([
                {
                    employeeId: createdEmp._id,
                    effectiveFrom: employment.dateOfJoining,
                    monthlyGrossPaise: computedGross > 0 ? computedGross : toPaise(salary.monthlyGrossRupees),
                    basicPaise,
                    hraPaise,
                    variablePaise,
                    allowancesPaise,
                    incentivePaise,
                    weeklyIncentivePaise,
                    pfPaise: toPaise(salary.pfRupees),
                    esiPaise: toPaise(salary.esiRupees),
                    ptPaise: toPaise(salary.ptRupees),
                    tdsPaise: toPaise(salary.tdsRupees),
                    isActive: true,
                    createdBy: req.user.userId,
                },
            ], { session: session ?? undefined });
            sub.status = "APPROVED";
            sub.remarks = remarks || "";
            sub.reviewedBy = req.user.userId;
            sub.reviewedAt = new Date();
            sub.employeeId = createdEmp._id;
            await sub.save({ session: session ?? undefined });
            return createdEmp;
        });

        const passwordHash = await bcryptjs_1.default.hash(tempPassword, 8);
        const portalUserDoc = await User_1.User.findOneAndUpdate(
            { email: empEmailLower },
            {
                $set: {
                    email: empEmailLower,
                    passwordHash,
                    passwordEnc: (0, crypto_2.encryptField)(tempPassword),
                    name: sub.personal.fullName,
                    role: "EMPLOYEE",
                    employeeId: result._id,
                    isActive: true,
                    failedLoginAttempts: 0,
                    lockUntil: null,
                    deletedAt: null,
                },
            },
            { upsert: true, new: true }
        );
        if (portalUserDoc?._id) {
            (0, cache_1.invalidateUserMetaCache)(portalUserDoc._id);
        }
        await Promise.all([
            (0, audit_1.recordAuditLog)({
                actor: req.user,
                action: "ONBOARDING_APPROVED",
                entityType: "Employee",
                entityId: String(result._id),
                details: {
                    referenceNo: sub.referenceNo,
                    employeeCode: result.employeeCode,
                    branch: employeeBranch,
                    department: employment.department,
                    scheduledWelcomeDate,
                },
            }),
            (0, notify_1.createNotification)({
                targetRole: "ADMIN",
                title: "New Employee Activated",
                message: `${result.personal.fullName} (${result.employeeCode}) joined ${employment.department}. Welcome mail & pop-up scheduled for ${scheduledWelcomeDate}.`,
                type: "SUCCESS",
                link: `/employees/${result._id}`,
            }),
        ]);

        (0, cache_1.invalidateBirthdayCache)();
        (0, cache_1.invalidateDashboardCache)();

        // Trigger immediately only if 5+ days have already passed since joining date; otherwise cron/active-popups sends on day 5
        const todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
        if (scheduledWelcomeDate <= todayIST) {
            (0, route_utils_1.waitUntilBackground)(
                (0, onboarding_welcome_1.processScheduledOnboardingDispatches)({ force: true })
            );
        }

        res.json({
            status: "APPROVED",
            employeeId: String(result._id),
            employeeCode: result.employeeCode,
            portalLoginEmail: sub.personal.email.toLowerCase(),
            tempPassword,
            scheduledWelcomeDate,
            emailSent: scheduledWelcomeDate <= todayIST,
            emailQueued: false,
            emailError: "",
        });
    }
    catch (err) {
        console.error("Onboarding approve error:", err);
        res.status(400).json({
            error: err instanceof Error ? err.message : "Failed to approve onboarding submission",
        });
    }
}));
router.post("/:id/reveal", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({ field: zod_1.z.enum(["aadhaar", "pan", "account"]) })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid field" });
        return;
    }
    await (0, db_1.connectDB)();
    const sub = await OnboardingSubmission_1.OnboardingSubmission.findOne({
        _id: req.params.id,
        deletedAt: null,
    }).lean();
    if (!sub) {
        res.status(404).json({ error: "Not found" });
        return;
    }
    let value = "";
    if (parsed.data.field === "aadhaar")
        value = (0, crypto_2.decryptField)(sub.identity.aadhaarEnc);
    if (parsed.data.field === "pan")
        value = sub.identity.panEnc ? (0, crypto_2.decryptField)(sub.identity.panEnc) : "";
    if (parsed.data.field === "account")
        value = (0, crypto_2.decryptField)(sub.bank.accountEnc);
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "SENSITIVE_FIELD_REVEALED",
        entityType: "OnboardingSubmission",
        entityId: String(req.params.id),
        details: { field: parsed.data.field, referenceNo: sub.referenceNo },
    });
    res.json({ value });
}));
exports.default = router;
