"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const bcryptjs_1 = require("bcryptjs");
const crypto_1 = require("crypto");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const Employee_1 = require("../models/Employee");
const SalaryStructure_1 = require("../models/SalaryStructure");
const Attendance_1 = require("../models/Attendance");
const PayrollItem_1 = require("../models/PayrollItem");
const AuditLog_1 = require("../models/AuditLog");
const User_1 = require("../models/User");
const Settings_1 = require("../models/Settings");
const crypto_2 = require("../lib/crypto");
const storage_1 = require("../lib/storage");
const audit_1 = require("../lib/audit");
const mail_1 = require("../lib/mail");
const cache_1 = require("../lib/cache");
const route_utils_1 = require("../lib/route-utils");
const email_template_1 = require("../lib/email-template");
const branch_1 = require("../lib/branch");
const router = (0, express_1.Router)();
const optionalTrimmed = (max = 200) => zod_1.z.string().trim().max(max).optional();
const updateEmployeeSchema = zod_1.z.object({
    branch: zod_1.z.enum(["AHMEDABAD", "CHENNAI"]).optional(),
    personal: zod_1.z.object({
        fullName: zod_1.z.string().trim().min(2).max(160).optional(),
        dob: optionalTrimmed(40),
        gender: zod_1.z.enum(["Male", "Female", "Other"]).optional(),
        phone: optionalTrimmed(30),
        email: zod_1.z.string().trim().email("Valid email address is required").max(160).optional(),
        emergencyContactName: optionalTrimmed(160),
        emergencyContactRelation: optionalTrimmed(80),
        emergencyContactPhone: optionalTrimmed(30),
        currentAddress: optionalTrimmed(500),
        permanentAddress: optionalTrimmed(500),
        profilePhotoKey: optionalTrimmed(400),
    }).optional(),
    family: zod_1.z.object({
        fatherName: optionalTrimmed(160),
        fatherPhone: optionalTrimmed(30),
        motherName: optionalTrimmed(160),
        spouseName: optionalTrimmed(160),
    }).optional(),
    education: zod_1.z.object({
        highestQualification: optionalTrimmed(160),
        institution: optionalTrimmed(240),
        passingYear: optionalTrimmed(20),
        percentage: optionalTrimmed(30),
        certificateKey: optionalTrimmed(400),
    }).optional(),
    health: zod_1.z.object({
        status: zod_1.z.enum(["FIT", "HAS_CONCERN"]).optional(),
        description: optionalTrimmed(500),
    }).optional(),
    documents: zod_1.z.object({
        uan: optionalTrimmed(60),
        lastSalary: optionalTrimmed(60),
        highestQualification: optionalTrimmed(160),
    }).optional(),
    identity: zod_1.z.object({
        aadhaarNumber: zod_1.z.string().trim().refine((v) => !v || /^\d{12}$/.test(v), "Aadhaar must be exactly 12 digits").optional(),
        panNumber: zod_1.z.string().trim().toUpperCase().refine((v) => !v || /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(v), "PAN must match format ABCDE1234F").optional(),
    }).optional(),
    bank: zod_1.z.object({
        holderName: optionalTrimmed(160),
        bankName: optionalTrimmed(160),
        accountNumber: zod_1.z.string().trim().refine((v) => !v || /^\d{9,18}$/.test(v), "Account number must be 9-18 digits").optional(),
        ifsc: zod_1.z.string().trim().toUpperCase().refine((v) => !v || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), "Invalid IFSC code (e.g. HDFC0001234)").optional(),
        branch: optionalTrimmed(160),
    }).optional(),
    employment: zod_1.z.object({
        department: zod_1.z.string().trim().min(2).max(120).optional(),
        designation: zod_1.z.string().trim().min(2).max(120).optional(),
        dateOfJoining: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        employmentType: zod_1.z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"]).optional(),
        workMode: zod_1.z.enum(["OFFICE", "WFH"]).optional(),
        reportingManager: zod_1.z.string().trim().max(120).optional(),
    }).optional(),
    docKeys: zod_1.z.object({
        profilePhoto: zod_1.z.string().max(400).optional(),
        aadhaar: zod_1.z.string().max(400).optional(),
        aadhaarBack: zod_1.z.string().max(400).optional(),
        panDoc: zod_1.z.string().max(400).optional(),
        cheque: zod_1.z.string().max(400).optional(),
        lastSlip: zod_1.z.string().max(400).optional(),
        joiningLetter: zod_1.z.string().max(400).optional(),
        experienceLetter: zod_1.z.string().max(400).optional(),
        certificate: zod_1.z.string().max(400).optional(),
    }).optional(),
    salary: zod_1.z.object({
        monthlyGrossRupees: zod_1.z.number().nonnegative().optional(),
        basicRupees: zod_1.z.number().nonnegative(),
        hraRupees: zod_1.z.number().nonnegative(),
        variableRupees: zod_1.z.number().nonnegative().optional().default(0),
        allowancesRupees: zod_1.z.number().nonnegative(),
        incentiveRupees: zod_1.z.number().nonnegative().optional().default(0),
        weeklyIncentiveRupees: zod_1.z.number().nonnegative().optional().default(0),
        pfRupees: zod_1.z.number().nonnegative(),
        esiRupees: zod_1.z.number().nonnegative(),
        ptRupees: zod_1.z.number().nonnegative(),
        tdsRupees: zod_1.z.number().nonnegative(),
    }).optional(),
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
router.get("/", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const department = String(req.query.department || "");
    const status = String(req.query.status || "");
    const search = String(req.query.search || "").trim();
    const branch = (0, branch_1.getRequestBranch)(req);
    await (0, db_1.connectDB)();
    const filter = { deletedAt: null };
    if (department && department !== "ALL")
        filter["employment.department"] = department;
    if (status && status !== "ALL")
        filter.status = status;
    if (search) {
        const safeSearch = (0, route_utils_1.escapeRegex)(search);
        filter.$or = [
            { employeeCode: { $regex: safeSearch, $options: "i" } },
            { "personal.fullName": { $regex: safeSearch, $options: "i" } },
            { "personal.email": { $regex: safeSearch, $options: "i" } },
            { "employment.designation": { $regex: safeSearch, $options: "i" } },
        ];
    }
    const [employees, salaryList] = await Promise.all([
        Employee_1.Employee.find((0, branch_1.mergeBranchFilter)(filter, branch))
            .select("-identity.aadhaarEnc -identity.panEnc -bank.accountEnc -identity.aadhaarHash -identity.panHash -documents -family -education -health")
            .sort({ employeeCode: 1 })
            .lean(),
        SalaryStructure_1.SalaryStructure.find({ isActive: true })
            .select("employeeId monthlyGrossPaise basicPaise hraPaise variablePaise daPaise allowancesPaise incentivePaise weeklyIncentivePaise pfPaise esiPaise ptPaise tdsPaise effectiveFrom")
            .lean(),
    ]);
    const salaryMap = new Map(salaryList.map((s) => [String(s.employeeId), s]));
    const enriched = employees.map((emp) => {
        const sal = salaryMap.get(String(emp._id));
        const missingDocs = [];
        if (!emp.identity?.aadhaarFrontKey && !emp.identity?.aadhaarBackKey)
            missingDocs.push("Aadhaar");
        if (!emp.identity?.panDocKey)
            missingDocs.push("PAN");
        if (!emp.bank?.chequeKey)
            missingDocs.push("Bank Account PDF");
        return { ...emp, branch: (0, branch_1.normalizeBranch)(emp.branch), salaryStructure: sal || null, missingDocs };
    });
    res.json({ employees: enriched, branch });
}));
router.get("/me", (0, auth_1.requireRole)(["EMPLOYEE"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    if (!req.user.employeeId) {
        res.status(404).json({ error: "Employee profile not linked" });
        return;
    }
    await (0, db_1.connectDB)();
    const [emp, salary, settings] = await Promise.all([
        Employee_1.Employee.findOne({ _id: req.user.employeeId, deletedAt: null })
            .select("branch employeeCode status personal.fullName personal.email personal.phone personal.dob employment leaveBalances")
            .lean(),
        SalaryStructure_1.SalaryStructure.findOne({ employeeId: req.user.employeeId, isActive: true })
            .select("monthlyGrossPaise effectiveFrom")
            .lean(),
        (0, cache_1.getCachedSettings)(),
    ]);
    if (!emp) {
        res.status(404).json({ error: "Employee not found" });
        return;
    }
    res.json({
        employee: emp,
        salary: salary || null,
        settings: settings
            ? {
                companyName: settings.companyName,
                workStartTime: settings.workStartTime,
                workEndTime: settings.workEndTime,
            }
            : null,
    });
}));
router.get("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const { id } = req.params;
    await (0, db_1.connectDB)();
    const emp = await Employee_1.Employee.findOne({ _id: id, deletedAt: null })
        .select("-identity.aadhaarEnc -identity.panEnc -bank.accountEnc -identity.aadhaarHash -identity.panHash")
        .lean();
    if (!emp) {
        res.status(404).json({ error: "Employee not found" });
        return;
    }
    const [salary, recentAttendance, payrollHistory, timeline, portalUser, signedList] = await Promise.all([
        SalaryStructure_1.SalaryStructure.findOne({ employeeId: id, isActive: true }).lean(),
        Attendance_1.Attendance.find({ employeeId: id }).sort({ date: -1 }).limit(62).lean(),
        PayrollItem_1.PayrollItem.find({ employeeId: id, deletedAt: null })
            .sort({ month: -1 })
            .limit(12)
            .lean(),
        AuditLog_1.AuditLog.find({ entityId: id }).sort({ createdAt: -1 }).limit(20).lean(),
        User_1.User.findOne({ employeeId: id, role: "EMPLOYEE", deletedAt: null })
            .select("email isActive lastLoginAt")
            .lean(),
        Promise.all([
            safeSign(emp.personal?.profilePhotoKey),
            safeSign(emp.identity?.aadhaarFrontKey),
            safeSign(emp.identity?.aadhaarBackKey),
            safeSign(emp.identity?.panDocKey),
            safeSign(emp.bank?.chequeKey),
            safeSign(emp.documents?.lastSlipKey),
            safeSign(emp.documents?.joiningLetterKey),
            safeSign(emp.documents?.experienceLetterKey),
            safeSign(emp.documents?.certificateKey || emp.education?.certificateKey),
        ]),
    ]);
    const [profilePhoto, aadhaar, aadhaarBack, panDoc, cheque, lastSlip, joiningLetter, experienceLetter, certificate] = signedList;
    const docUrls = {
        profilePhoto,
        aadhaar,
        aadhaarBack,
        panDoc,
        cheque,
        lastSlip,
        joiningLetter,
        experienceLetter,
        certificate,
    };
    const docKeys = {
        profilePhoto: emp.personal?.profilePhotoKey || "",
        aadhaar: emp.identity?.aadhaarFrontKey || "",
        aadhaarBack: emp.identity?.aadhaarBackKey || "",
        panDoc: emp.identity?.panDocKey || "",
        cheque: emp.bank?.chequeKey || "",
        lastSlip: emp.documents?.lastSlipKey || "",
        joiningLetter: emp.documents?.joiningLetterKey || "",
        experienceLetter: emp.documents?.experienceLetterKey || "",
        certificate: emp.documents?.certificateKey || emp.education?.certificateKey || "",
    };
    res.json({
        employee: { ...emp, branch: (0, branch_1.normalizeBranch)(emp.branch) },
        salaryStructure: salary,
        recentAttendance,
        payrollHistory,
        timeline,
        docUrls,
        docKeys,
        portalUser: portalUser || null,
    });
}));
router.post("/:id/portal-login", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const emp = await Employee_1.Employee.findOne({ _id: req.params.id, deletedAt: null }).lean();
    if (!emp) {
        res.status(404).json({ error: "Employee not found" });
        return;
    }
    if (emp.status !== "ACTIVE") {
        res.status(400).json({ error: `Cannot issue portal login for an ${emp.status} employee` });
        return;
    }
    const loginEmail = emp.personal.email.toLowerCase();
    const existingByEmail = await User_1.User.findOne({ email: loginEmail, deletedAt: null }).lean();
    if (existingByEmail && (["ADMIN", "HR", "ACCOUNTS"].includes(existingByEmail.role) || (existingByEmail.employeeId && String(existingByEmail.employeeId) !== String(emp._id)))) {
        res.status(409).json({ error: "This email is already associated with another staff or employee account" });
        return;
    }
    const tempPassword = `CM-${crypto_1.randomBytes(3).toString("hex").toUpperCase()}`;
    const passwordHash = await bcryptjs_1.hash(tempPassword, 10);
    const existingForEmp = await User_1.User.findOne({ employeeId: emp._id, role: "EMPLOYEE", deletedAt: null }).select("_id").lean();
    const portalUserDoc = existingForEmp
        ? await User_1.User.findOneAndUpdate(
            { _id: existingForEmp._id },
            {
                $set: {
                    email: loginEmail,
                    passwordHash,
                    passwordEnc: (0, crypto_2.encryptField)(tempPassword),
                    name: emp.personal.fullName,
                    role: "EMPLOYEE",
                    employeeId: emp._id,
                    isActive: true,
                    failedLoginAttempts: 0,
                    lockUntil: null,
                    deletedAt: null,
                },
            },
            { new: true }
        )
        : await User_1.User.findOneAndUpdate(
            { email: loginEmail },
            {
                $set: {
                    email: loginEmail,
                    passwordHash,
                    passwordEnc: (0, crypto_2.encryptField)(tempPassword),
                    name: emp.personal.fullName,
                    role: "EMPLOYEE",
                    employeeId: emp._id,
                    isActive: true,
                    failedLoginAttempts: 0,
                    lockUntil: null,
                    deletedAt: null,
                },
            },
            { upsert: true, new: true }
        );
    await Employee_1.Employee.updateOne(
        { _id: emp._id },
        { $set: { "onboardingWelcome.tempPasswordEnc": "", "onboardingWelcome.emailSent": true } }
    );
    if (portalUserDoc?._id) {
        (0, cache_1.invalidateUserMetaCache)(portalUserDoc._id);
    }
    const settingsDoc = await (0, cache_1.getCachedSettings)();
    const companyName = settingsDoc?.companyName || "CorporateMart";
    const portalUrl = `${(process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "")}/login`;
    await mail_1.mailService.send({
        to: loginEmail,
        subject: `${companyName} Employee Portal Login Credentials (${emp.employeeCode})`,
        html: (0, email_template_1.buildBrandedEmail)({
            companyName,
            companyAddress: settingsDoc?.companyAddress || undefined,
            title: "Employee Self-Service Portal Access",
            subtitle: `Employee ID: ${emp.employeeCode}`,
            greeting: `Dear <strong>${(0, email_template_1.escHtml)(emp.personal.fullName)}</strong>,`,
            intro: `Your <strong>${(0, email_template_1.escHtml)(companyName)}</strong> Employee Self-Service Portal account has been activated for <strong>${(0, email_template_1.escHtml)(emp.employment.department)}</strong> (${(0, email_template_1.escHtml)(emp.employment.designation)}).`,
            details: [
                { label: "Employee ID", value: emp.employeeCode },
                { label: "Login Email", value: loginEmail },
                { label: "Password", value: `<code>${(0, email_template_1.escHtml)(tempPassword)}</code>`, rawHtml: true },
            ],
            bodyHtml: `<p style="margin:0;">For your security, please sign in using the button below and update your password anytime from your Profile page.</p>`,
            ctaLabel: "Sign In to Employee Portal",
            ctaUrl: portalUrl,
        }),
    });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "EMPLOYEE_PORTAL_LOGIN_ISSUED",
        entityType: "Employee",
        entityId: String(emp._id),
        details: { employeeCode: emp.employeeCode, email: loginEmail },
    });
    res.json({ ok: true, email: loginEmail, tempPassword });
}));
router.patch("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = updateEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid employee update payload" });
        return;
    }
    const { id } = req.params;
    await (0, db_1.connectDB)();
    const emp = await Employee_1.Employee.findOne({ _id: id, deletedAt: null });
    if (!emp) {
        res.status(404).json({ error: "Employee not found" });
        return;
    }
    const updatedSections = [];
    let shouldInvalidateBirthday = false;
    if (parsed.data.branch !== undefined) {
        const nextBranch = (0, branch_1.normalizeBranch)(parsed.data.branch);
        emp.branch = nextBranch;
        if (nextBranch === "CHENNAI" && parsed.data.employment?.workMode === undefined) {
            emp.employment.workMode = "WFH";
        }
        updatedSections.push("branch");
        shouldInvalidateBirthday = true;
    }
    if (parsed.data.personal) {
        const p = parsed.data.personal;
        for (const [k, v] of Object.entries(p)) {
            if (v !== undefined) {
                if (k === "email") {
                    emp.personal.email = String(v).toLowerCase();
                }
                else {
                    emp.personal[k] = v;
                }
                if (k === "dob")
                    shouldInvalidateBirthday = true;
            }
        }
        updatedSections.push("personal");
    }
    if (parsed.data.family) {
        emp.family = { ...(emp.family?.toObject?.() || emp.family || {}), ...parsed.data.family };
        updatedSections.push("family");
    }
    if (parsed.data.education) {
        emp.education = { ...(emp.education?.toObject?.() || emp.education || {}), ...parsed.data.education };
        if (parsed.data.education.highestQualification !== undefined) {
            emp.documents.highestQualification = parsed.data.education.highestQualification;
        }
        if (parsed.data.education.certificateKey !== undefined && parsed.data.education.certificateKey !== "") {
            emp.documents.certificateKey = parsed.data.education.certificateKey;
        }
        updatedSections.push("education");
    }
    if (parsed.data.health) {
        emp.health = { ...(emp.health?.toObject?.() || emp.health || {}), ...parsed.data.health };
        updatedSections.push("health");
    }
    if (parsed.data.documents) {
        emp.documents = { ...(emp.documents?.toObject?.() || emp.documents || {}), ...parsed.data.documents };
        updatedSections.push("documents");
    }
    if (parsed.data.identity) {
        const idf = parsed.data.identity;
        if (idf.aadhaarNumber) {
            emp.identity.aadhaarEnc = (0, crypto_2.encryptField)(idf.aadhaarNumber);
            emp.identity.aadhaarHash = (0, crypto_2.hashField)(idf.aadhaarNumber);
            emp.identity.aadhaarMasked = (0, crypto_2.maskAadhaar)(idf.aadhaarNumber);
        }
        if (idf.panNumber) {
            emp.identity.panEnc = (0, crypto_2.encryptField)(idf.panNumber);
            emp.identity.panHash = (0, crypto_2.hashField)(idf.panNumber);
            emp.identity.panMasked = (0, crypto_2.maskPan)(idf.panNumber);
        }
        updatedSections.push("identity");
    }
    if (parsed.data.bank) {
        const bk = parsed.data.bank;
        if (bk.holderName !== undefined && bk.holderName !== "")
            emp.bank.holderName = bk.holderName;
        if (bk.bankName !== undefined && bk.bankName !== "")
            emp.bank.bankName = bk.bankName;
        if (bk.ifsc !== undefined && bk.ifsc !== "")
            emp.bank.ifsc = bk.ifsc.toUpperCase();
        if (bk.branch !== undefined)
            emp.bank.branch = bk.branch;
        if (bk.accountNumber) {
            emp.bank.accountEnc = (0, crypto_2.encryptField)(bk.accountNumber);
            emp.bank.accountMasked = `XXXX-XXXX-${bk.accountNumber.slice(-4)}`;
        }
        updatedSections.push("bank");
    }
    if (parsed.data.employment) {
        const currentMode = emp.employment?.workMode === "WFH" ? "WFH" : "OFFICE";
        if (parsed.data.employment.workMode !== undefined && parsed.data.employment.workMode !== currentMode && req.user.role !== "ADMIN") {
            res.status(403).json({ error: "Only Admin can change employee Work Mode (Office / WFH)." });
            return;
        }
        emp.employment = { ...(emp.employment?.toObject?.() || emp.employment || {}), ...parsed.data.employment };
        if (emp.branch === "CHENNAI" && parsed.data.employment.workMode === undefined) {
            emp.employment.workMode = "WFH";
        }
        updatedSections.push("employment");
    }
    if (parsed.data.docKeys) {
        const dk = parsed.data.docKeys;
        if (dk.profilePhoto !== undefined && dk.profilePhoto !== "")
            emp.personal.profilePhotoKey = String(dk.profilePhoto);
        if (dk.aadhaar !== undefined && dk.aadhaar !== "")
            emp.identity.aadhaarFrontKey = String(dk.aadhaar);
        if (dk.aadhaarBack !== undefined && dk.aadhaarBack !== "")
            emp.identity.aadhaarBackKey = String(dk.aadhaarBack);
        if (dk.panDoc !== undefined && dk.panDoc !== "")
            emp.identity.panDocKey = String(dk.panDoc);
        if (dk.cheque !== undefined && dk.cheque !== "")
            emp.bank.chequeKey = String(dk.cheque);
        if (dk.lastSlip !== undefined && dk.lastSlip !== "")
            emp.documents.lastSlipKey = String(dk.lastSlip);
        if (dk.joiningLetter !== undefined && dk.joiningLetter !== "")
            emp.documents.joiningLetterKey = String(dk.joiningLetter);
        if (dk.experienceLetter !== undefined && dk.experienceLetter !== "")
            emp.documents.experienceLetterKey = String(dk.experienceLetter);
        if (dk.certificate !== undefined && dk.certificate !== "") {
            emp.documents.certificateKey = String(dk.certificate);
            emp.education.certificateKey = String(dk.certificate);
        }
        updatedSections.push("docKeys");
    }
    if (updatedSections.length > 0) {
        await emp.save();
    }
    if (parsed.data.salary) {
        const sal = parsed.data.salary;
        const toPaise = (r) => Math.round((Number(r) || 0) * 100);
        const basicPaise = toPaise(sal.basicRupees);
        const hraPaise = toPaise(sal.hraRupees);
        const variablePaise = toPaise(sal.variableRupees);
        const allowancesPaise = toPaise(sal.allowancesRupees);
        const incentivePaise = toPaise(sal.incentiveRupees);
        const weeklyIncentivePaise = toPaise(sal.weeklyIncentiveRupees);
        const computedGross = basicPaise + hraPaise + variablePaise + allowancesPaise + incentivePaise;
        const monthlyGrossPaise = computedGross > 0 ? computedGross : toPaise(sal.monthlyGrossRupees);
        if (monthlyGrossPaise <= 0 && weeklyIncentivePaise <= 0) {
            res.status(400).json({ error: "Monthly gross salary must be greater than zero" });
            return;
        }
        await SalaryStructure_1.SalaryStructure.updateMany({ employeeId: id, isActive: true }, { $set: { isActive: false } });
        await SalaryStructure_1.SalaryStructure.create({
            employeeId: String(id),
            effectiveFrom: new Date().toISOString().slice(0, 10),
            monthlyGrossPaise,
            basicPaise,
            hraPaise,
            variablePaise,
            allowancesPaise,
            incentivePaise,
            weeklyIncentivePaise,
            pfPaise: toPaise(sal.pfRupees),
            esiPaise: toPaise(sal.esiRupees),
            ptPaise: toPaise(sal.ptRupees),
            tdsPaise: toPaise(sal.tdsRupees),
            isActive: true,
            createdBy: req.user.userId,
        });
        updatedSections.push("salary");
    }
    if (shouldInvalidateBirthday) {
        (0, cache_1.invalidateBirthdayCache)();
    }
    (0, cache_1.invalidateDashboardCache)();
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "EMPLOYEE_UPDATED",
        entityType: "Employee",
        entityId: String(id),
        details: { sections: updatedSections },
    });
    res.json({ ok: true });
}));
router.delete("/:id", (0, auth_1.requireRole)(["ADMIN"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const now = new Date();
    const linkedUsers = await User_1.User.find({ employeeId: req.params.id, deletedAt: null }).select("_id role").lean();
    if (linkedUsers.some((u) => String(u._id) === String(req.user.userId))) {
        res.status(400).json({ error: "You cannot delete your own linked account" });
        return;
    }
    if (linkedUsers.some((u) => u.role === "ADMIN")) {
        res.status(400).json({ error: "Cannot delete an employee linked to an Admin login account" });
        return;
    }
    await Promise.all([
        Employee_1.Employee.updateOne({ _id: req.params.id, deletedAt: null }, { $set: { deletedAt: now, status: "INACTIVE" } }),
        SalaryStructure_1.SalaryStructure.updateMany({ employeeId: req.params.id, isActive: true }, { $set: { isActive: false } }),
        User_1.User.updateMany({ employeeId: req.params.id, deletedAt: null }, { $set: { isActive: false, deletedAt: now } }),
    ]);
    for (const u of linkedUsers) {
        (0, cache_1.invalidateUserMetaCache)(u._id);
    }
    (0, cache_1.invalidateBirthdayCache)();
    (0, cache_1.invalidateDashboardCache)();
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "EMPLOYEE_SOFT_DELETED",
        entityType: "Employee",
        entityId: String(req.params.id),
    });
    res.json({ ok: true });
}));
router.post("/:id/reveal", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({ field: zod_1.z.enum(["aadhaar", "pan", "account"]) })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid field" });
        return;
    }
    if (req.user.role === "ACCOUNTS" && parsed.data.field !== "account") {
        res.status(403).json({ error: "Accounts can only reveal bank account numbers" });
        return;
    }
    await (0, db_1.connectDB)();
    const emp = await Employee_1.Employee.findOne({
        _id: req.params.id,
        deletedAt: null,
    }).lean();
    if (!emp) {
        res.status(404).json({ error: "Employee not found" });
        return;
    }
    let value = "";
    if (parsed.data.field === "aadhaar")
        value = (0, crypto_2.decryptField)(emp.identity.aadhaarEnc);
    if (parsed.data.field === "pan")
        value = (0, crypto_2.decryptField)(emp.identity.panEnc);
    if (parsed.data.field === "account")
        value = (0, crypto_2.decryptField)(emp.bank.accountEnc);
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "EMPLOYEE_SENSITIVE_REVEAL",
        entityType: "Employee",
        entityId: String(req.params.id),
        details: { field: parsed.data.field, employeeCode: emp.employeeCode },
    });
    res.json({ value });
}));
router.post("/:id/exit", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({
        resignationDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        lastWorkingDay: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        settlementAmountRupees: zod_1.z.number().nonnegative(),
        exitRemarks: zod_1.z.string().optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid exit details" });
        return;
    }
    await (0, db_1.connectDB)();
    const emp = await Employee_1.Employee.findOne({ _id: req.params.id, deletedAt: null });
    if (!emp) {
        res.status(404).json({ error: "Employee not found" });
        return;
    }
    emp.status = "EXITED";
    emp.exitInfo = {
        resignationDate: parsed.data.resignationDate,
        lastWorkingDay: parsed.data.lastWorkingDay,
        settlementAmountPaise: Math.round(parsed.data.settlementAmountRupees * 100),
        exitRemarks: parsed.data.exitRemarks || "",
        exitedBy: req.user.userId,
        exitedAt: new Date(),
    };
    await emp.save();
    const linkedUsers = await User_1.User.find({ employeeId: req.params.id, role: "EMPLOYEE", deletedAt: null }).select("_id").lean();
    await User_1.User.updateMany({ employeeId: req.params.id, role: "EMPLOYEE" }, { $set: { isActive: false } });
    for (const u of linkedUsers) {
        (0, cache_1.invalidateUserMetaCache)(u._id);
    }
    (0, cache_1.invalidateBirthdayCache)();
    (0, cache_1.invalidateDashboardCache)();
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "EMPLOYEE_EXITED",
        entityType: "Employee",
        entityId: String(req.params.id),
        details: {
            employeeCode: emp.employeeCode,
            lastWorkingDay: parsed.data.lastWorkingDay,
            settlementRupees: parsed.data.settlementAmountRupees,
        },
    });
    res.json({ ok: true, status: "EXITED" });
}));
exports.default = router;
