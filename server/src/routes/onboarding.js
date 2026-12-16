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
const SalaryStructure_1 = require("../models/SalaryStructure");
const User_1 = require("../models/User");
const validators_1 = require("../lib/validators");
const crypto_2 = require("../lib/crypto");
const rate_limit_1 = require("../lib/rate-limit");
const mail_1 = require("../lib/mail");
const notify_1 = require("../lib/notify");
const storage_1 = require("../lib/storage");
const audit_1 = require("../lib/audit");
const router = (0, express_1.Router)();
router.get("/status", async (_req, res) => {
    await (0, db_1.connectDB)();
    let settings = await Settings_1.Settings.findOne({ key: "default" }).lean();
    if (!settings)
        settings = await Settings_1.Settings.create({ key: "default" });
    res.json({
        enabled: settings.onboardingEnabled,
        passcodeRequired: settings.onboardingPasscodeEnabled,
        companyName: settings.companyName,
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
        const panHash = (0, crypto_2.hashField)(data.identity.panNumber);
        const accountHash = (0, crypto_2.hashField)(data.bank.accountNumber);
        const emailLower = data.personal.email.toLowerCase().trim();
        const phoneTrim = data.personal.phone.trim();
        if (data.referenceNo) {
            const existing = await OnboardingSubmission_1.OnboardingSubmission.findOne({
                referenceNo: data.referenceNo,
                status: "CORRECTION_REQUESTED",
                deletedAt: null,
            });
            if (!existing) {
                res
                    .status(404)
                    .json({ error: "Correction submission not found or not editable." });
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
                panEnc: (0, crypto_2.encryptField)(data.identity.panNumber.toUpperCase()),
                panHash,
                panMasked: (0, crypto_2.maskPan)(data.identity.panNumber),
                panDocKey: data.identity.panDocKey,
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
        const dupEmp = await Employee_1.Employee.findOne({
            deletedAt: null,
            $or: [
                { "identity.aadhaarHash": aadhaarHash },
                { "identity.panHash": panHash },
                { "personal.email": emailLower },
                { "personal.phone": phoneTrim },
            ],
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
            $or: [
                { "identity.aadhaarHash": aadhaarHash },
                { "identity.panHash": panHash },
                { "personal.email": emailLower },
                { "personal.phone": phoneTrim },
            ],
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
                panEnc: (0, crypto_2.encryptField)(data.identity.panNumber.toUpperCase()),
                panHash,
                panMasked: (0, crypto_2.maskPan)(data.identity.panNumber),
                panDocKey: data.identity.panDocKey,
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
        await mail_1.mailService.send({
            to: emailLower,
            subject: `Onboarding Form Received - Ref ${referenceNo}`,
            html: `<p>Dear ${data.personal.fullName},</p><p>Thank you for submitting your onboarding details to <strong>${settings?.companyName || "our company"}</strong>.</p><p>Your Reference Number is: <strong>${referenceNo}</strong></p><p>Our HR team will review your submission shortly.</p>`,
        });
        await (0, notify_1.createNotification)({
            targetRole: "HR",
            title: "New Onboarding Submission",
            message: `${data.personal.fullName} submitted onboarding form (${referenceNo}).`,
            type: "INFO",
            link: `/onboarding/${created._id}`,
        });
        await (0, notify_1.createNotification)({
            targetRole: "ADMIN",
            title: "New Onboarding Submission",
            message: `${data.personal.fullName} submitted onboarding form (${referenceNo}).`,
            type: "INFO",
            link: `/onboarding/${created._id}`,
        });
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
                panNumber: (0, crypto_2.decryptField)(sub.identity.panEnc),
                panDocKey: sub.identity.panDocKey,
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
router.get("/", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const status = String(req.query.status || "");
    const search = String(req.query.search || "").trim();
    await (0, db_1.connectDB)();
    const filter = { deletedAt: null };
    if (status && status !== "ALL")
        filter.status = status;
    if (search) {
        filter.$or = [
            { referenceNo: { $regex: search, $options: "i" } },
            { "personal.fullName": { $regex: search, $options: "i" } },
            { "personal.email": { $regex: search, $options: "i" } },
            { "personal.phone": { $regex: search, $options: "i" } },
        ];
    }
    const submissions = await OnboardingSubmission_1.OnboardingSubmission.find(filter)
        .select("-identity.aadhaarEnc -identity.panEnc -bank.accountEnc -identity.aadhaarHash -identity.panHash -bank.accountHash")
        .sort({ createdAt: -1 })
        .lean();
    res.json({ submissions });
});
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
router.get("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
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
    const signedUrls = {
        profilePhoto: await safeSign(sub.profilePhotoKey),
        aadhaarFront: await safeSign(sub.identity?.aadhaarFrontKey),
        aadhaarBack: await safeSign(sub.identity?.aadhaarBackKey),
        panDoc: await safeSign(sub.identity?.panDocKey),
        cheque: await safeSign(sub.bank?.chequeKey),
        lastSlip: await safeSign(sub.previousEmployment?.lastSlipKey),
        joiningLetter: await safeSign(sub.previousEmployment?.joiningLetterKey),
        experienceLetter: await safeSign(sub.previousEmployment?.experienceLetterKey),
        certificate: await safeSign(sub.education?.certificateKey || sub.previousEmployment?.certificateKey),
    };
    res.json({ submission: sub, signedUrls });
});
router.post("/:id/review", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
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
            await mail_1.mailService.send({
                to: sub.personal.email,
                subject: `Action Required: Onboarding Correction (${sub.referenceNo})`,
                html: `<p>Dear ${sub.personal.fullName},</p><p>HR has requested corrections on your onboarding submission (<strong>${sub.referenceNo}</strong>):</p><blockquote>${remarks}</blockquote><p>Please reopen the onboarding link, choose <strong>Edit Correction</strong>, and enter your Reference Number and Phone Number to update your form.</p>`,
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
                    panEnc: sub.identity.panEnc,
                    panHash: sub.identity.panHash,
                    panMasked: sub.identity.panMasked,
                    panDocKey: sub.identity.panDocKey,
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
                employment,
            },
        ], { session: session ?? undefined });
        const toPaise = (r) => Math.round((Number(r) || 0) * 100);
        const basicPaise = toPaise(salary.basicRupees);
        const hraPaise = toPaise(salary.hraRupees);
        const daPaise = toPaise(salary.daRupees);
        const allowancesPaise = toPaise(salary.allowancesRupees);
        const incentivePaise = toPaise(salary.incentiveRupees);
        const computedGross = basicPaise + hraPaise + daPaise + allowancesPaise + incentivePaise;
        await SalaryStructure_1.SalaryStructure.create([
            {
                employeeId: createdEmp._id,
                effectiveFrom: employment.dateOfJoining,
                monthlyGrossPaise: computedGross > 0 ? computedGross : toPaise(salary.monthlyGrossRupees),
                basicPaise,
                hraPaise,
                daPaise,
                allowancesPaise,
                incentivePaise,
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
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "ONBOARDING_APPROVED",
        entityType: "Employee",
        entityId: String(result._id),
        details: {
            referenceNo: sub.referenceNo,
            employeeCode: result.employeeCode,
            department: employment.department,
        },
    });
    await (0, notify_1.createNotification)({
        targetRole: "ADMIN",
        title: "New Employee Activated",
        message: `${result.personal.fullName} (${result.employeeCode}) joined ${employment.department}.`,
        type: "SUCCESS",
        link: `/employees/${result._id}`,
    });
    await mail_1.mailService.send({
        to: sub.personal.email,
        subject: `Welcome aboard! Employee ID ${result.employeeCode}`,
        html: `<p>Dear ${sub.personal.fullName},</p><p>Your onboarding has been approved! Your Employee ID is <strong>${result.employeeCode}</strong> (${employment.designation}, ${employment.department}).</p><p>Self-service portal login: ${sub.personal.email} / Temporary password: <code>Employee@123</code>.</p>`,
    });
    res.json({
        status: "APPROVED",
        employeeId: String(result._id),
        employeeCode: result.employeeCode,
    });
});
router.post("/:id/reveal", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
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
        value = (0, crypto_2.decryptField)(sub.identity.panEnc);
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
});
exports.default = router;
