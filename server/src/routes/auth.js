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
const User_1 = require("../models/User");
const Employee_1 = require("../models/Employee");
const Settings_1 = require("../models/Settings");
const validators_1 = require("../lib/validators");
const auth_1 = require("../lib/auth");
const audit_1 = require("../lib/audit");
const rate_limit_1 = require("../lib/rate-limit");
const mail_1 = require("../lib/mail");
const utils_1 = require("../lib/utils");
const storage_1 = require("../lib/storage");
const cache_1 = require("../lib/cache");
const crypto_2 = require("../lib/crypto");
const birthday_wishes_1 = require("../lib/birthday-wishes");
const email_template_1 = require("../lib/email-template");
const router = (0, express_1.Router)();
async function enrichUserBirthday(userPayload) {
    try {
        const mmdd = (0, utils_1.getISTDateTime)().dateStr.slice(5, 10);
        const [meta, settingsDoc] = await Promise.all([
            (0, auth_1.loadActiveUserMeta)(userPayload.userId),
            (0, cache_1.getCachedSettings)(),
        ]);
        const dob = meta?.dob || "";
        const isBirthdayToday = Boolean(dob && dob.length >= 10 && dob.slice(5, 10) === mmdd);
        if (isBirthdayToday) {
            (0, birthday_wishes_1.processBirthdayWishes)().catch(() => null);
        }
        let profilePhotoUrl = "";
        if (meta?.profilePhotoKey) {
            try {
                profilePhotoUrl = await storage_1.storageService.getSignedReadUrl(meta.profilePhotoKey);
            }
            catch {
                profilePhotoUrl = "";
            }
        }
        return {
            ...userPayload,
            isBirthdayToday,
            profilePhotoUrl,
            companyName: settingsDoc?.companyName || "CorporateMart",
        };
    }
    catch {
        return { ...userPayload, isBirthdayToday: false, companyName: "CorporateMart" };
    }
}
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
router.post("/login", async (req, res) => {
    try {
        const parsed = validators_1.loginSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({
                error: parsed.error.issues[0]?.message || "Invalid credentials format",
            });
            return;
        }
        await (0, db_1.connectDB)();
        const user = await User_1.User.findOne({
            email: parsed.data.email.toLowerCase(),
            deletedAt: null,
        });
        if (!user) {
            res.status(401).json({ error: "Invalid email or password" });
            return;
        }
        if (!user.isActive) {
            res.status(403).json({ error: "Your account is disabled. Contact Admin." });
            return;
        }
        if (!auth_1.ALL_ROLES.has(user.role)) {
            res.status(403).json({
                error: "Account role is not permitted to sign in.",
            });
            return;
        }
        if (user.lockUntil && user.lockUntil > new Date()) {
            const minsLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
            res.status(423).json({
                error: `Account locked due to failed attempts. Try again in ${minsLeft} min.`,
            });
            return;
        }
        const valid = await bcryptjs_1.default.compare(parsed.data.password, user.passwordHash);
        if (!valid) {
            const attempts = (user.failedLoginAttempts || 0) + 1;
            const update = { failedLoginAttempts: attempts };
            if (attempts >= MAX_FAILED_ATTEMPTS) {
                update.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
            }
            await User_1.User.updateOne({ _id: user._id }, { $set: update });
            await (0, audit_1.recordAuditLog)({
                actor: { userId: String(user._id), name: user.name, role: user.role },
                action: "LOGIN_FAILED",
                entityType: "User",
                entityId: String(user._id),
                details: { attempts },
                ip: (0, rate_limit_1.getClientIp)(req),
            });
            res.status(401).json({ error: "Invalid email or password" });
            return;
        }
        const loginUpdate = { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: new Date() };
        if (!user.passwordEnc) {
            loginUpdate.passwordEnc = (0, crypto_2.encryptField)(parsed.data.password);
        }
        await User_1.User.updateOne({ _id: user._id }, { $set: loginUpdate });
        const payload = {
            userId: String(user._id),
            email: user.email,
            name: user.name,
            role: user.role,
            employeeId: user.employeeId ? String(user.employeeId) : undefined,
        };
        const rememberMe = parsed.data.rememberMe !== false;
        (0, auth_1.setAuthCookies)(res, payload, { rememberMe }, req);
        await (0, audit_1.recordAuditLog)({
            actor: payload,
            action: "LOGIN_SUCCESS",
            entityType: "User",
            entityId: payload.userId,
            ip: (0, rate_limit_1.getClientIp)(req),
        });
        const enrichedUser = await enrichUserBirthday(payload);
        res.json({ user: enrichedUser });
    }
    catch (err) {
        console.error("Login error:", err);
        res.status(500).json({ error: "Internal server error" });
    }
});
router.post("/logout", (req, res) => {
    (0, auth_1.clearAuthCookie)(res, req);
    res.json({ ok: true });
});
router.get("/me", async (req, res) => {
    const accessUser = (0, auth_1.getOptionalUser)(req);
    if (accessUser) {
        const meta = await (0, auth_1.loadActiveUserMeta)(accessUser.userId);
        if (!meta || !meta.isActive || meta.deletedAt) {
            (0, auth_1.clearAuthCookie)(res, req);
            res.status(401).json({ error: "Session revoked or account disabled" });
            return;
        }
        const safeUser = {
            userId: accessUser.userId,
            email: accessUser.email,
            name: accessUser.name,
            role: meta.role || accessUser.role,
            employeeId: meta.employeeId ?? accessUser.employeeId,
        };
        // Rolling 30-day renewal: refresh persistent cookies when older than 12 hours
        const tokenAgeSec = accessUser.iat ? (Math.floor(Date.now() / 1000) - accessUser.iat) : Infinity;
        if (accessUser.remember !== false && tokenAgeSec > 12 * 3600) {
            (0, auth_1.setAuthCookies)(res, safeUser, { rememberMe: true }, req);
        }
        const enrichedUser = await enrichUserBirthday(safeUser);
        res.json({ user: enrichedUser });
        return;
    }
    const refreshedUser = await (0, auth_1.resolveUserFromRefreshCookie)(req, res);
    if (refreshedUser) {
        const enrichedUser = await enrichUserBirthday(refreshedUser);
        res.json({ user: enrichedUser });
        return;
    }
    (0, auth_1.clearAuthCookie)(res, req);
    res.status(401).json({ error: "Unauthorized" });
});
router.post("/refresh", async (req, res) => {
    const refreshedUser = await (0, auth_1.resolveUserFromRefreshCookie)(req, res);
    if (!refreshedUser) {
        (0, auth_1.clearAuthCookie)(res, req);
        res.status(401).json({ error: "Invalid or expired refresh token" });
        return;
    }
    const enrichedUser = await enrichUserBirthday(refreshedUser);
    res.json({ user: enrichedUser });
});
async function safeSignProfileFile(key) {
    if (!key)
        return "";
    try {
        return await storage_1.storageService.getSignedReadUrl(key);
    }
    catch {
        return "";
    }
}
function isSafeProfileFileKey(key) {
    if (!key)
        return false;
    const s = String(key).trim();
    if (!s || s.includes("..") || s.includes("\\") || s.startsWith("/"))
        return false;
    return s.startsWith("avatars/") || s.startsWith("onboarding/");
}
const optionalProfileTrimmed = (max = 200) => zod_1.z.string().trim().max(max).optional();
const safeDocKeySchema = zod_1.z
    .string()
    .trim()
    .max(400)
    .refine((v) => !v || isSafeProfileFileKey(v), "Invalid document file key")
    .optional();
router.get("/profile", auth_1.requireAuth, async (req, res) => {
    await (0, db_1.connectDB)();
    const dbUser = await User_1.User.findOne({ _id: req.user.userId, deletedAt: null })
        .select("name email phone dob profilePhotoKey role employeeId isActive lastLoginAt createdAt passwordEnc")
        .lean();
    if (!dbUser) {
        res.status(404).json({ error: "User not found" });
        return;
    }
    let currentPassword = "";
    if (dbUser.passwordEnc) {
        try {
            currentPassword = (0, crypto_2.decryptField)(dbUser.passwordEnc);
        }
        catch {
            currentPassword = "";
        }
    }
    const emp = dbUser.employeeId
        ? await Employee_1.Employee.findOne({ _id: dbUser.employeeId, deletedAt: null })
            .select("-identity.aadhaarEnc -identity.panEnc -bank.accountEnc -identity.aadhaarHash -identity.panHash")
            .lean()
        : null;
    const photoKey = dbUser.profilePhotoKey || emp?.personal?.profilePhotoKey || "";
    const certificateKey = emp?.documents?.certificateKey || emp?.education?.certificateKey || "";
    const docKeys = emp
        ? {
            profilePhoto: photoKey,
            aadhaar: emp.identity?.aadhaarFrontKey || "",
            aadhaarBack: emp.identity?.aadhaarBackKey || "",
            panDoc: emp.identity?.panDocKey || "",
            cheque: emp.bank?.chequeKey || "",
            certificate: certificateKey,
            lastSlip: emp.documents?.lastSlipKey || "",
            joiningLetter: emp.documents?.joiningLetterKey || "",
            experienceLetter: emp.documents?.experienceLetterKey || "",
        }
        : null;
    const [profilePhotoUrl, aadhaarUrl, aadhaarBackUrl, panDocUrl, chequeUrl, certificateUrl, lastSlipUrl, joiningLetterUrl, experienceLetterUrl] = await Promise.all([
        safeSignProfileFile(photoKey),
        safeSignProfileFile(docKeys?.aadhaar),
        safeSignProfileFile(docKeys?.aadhaarBack),
        safeSignProfileFile(docKeys?.panDoc),
        safeSignProfileFile(docKeys?.cheque),
        safeSignProfileFile(docKeys?.certificate),
        safeSignProfileFile(docKeys?.lastSlip),
        safeSignProfileFile(docKeys?.joiningLetter),
        safeSignProfileFile(docKeys?.experienceLetter),
    ]);
    const docUrls = emp
        ? {
            profilePhoto: profilePhotoUrl,
            aadhaar: aadhaarUrl,
            aadhaarBack: aadhaarBackUrl,
            panDoc: panDocUrl,
            cheque: chequeUrl,
            certificate: certificateUrl,
            lastSlip: lastSlipUrl,
            joiningLetter: joiningLetterUrl,
            experienceLetter: experienceLetterUrl,
        }
        : null;
    res.json({
        profile: {
            userId: String(dbUser._id),
            name: dbUser.name,
            email: dbUser.email,
            phone: dbUser.phone || emp?.personal?.phone || "",
            dob: dbUser.dob || emp?.personal?.dob || "",
            profilePhotoKey: photoKey,
            profilePhotoUrl,
            currentPassword,
            role: dbUser.role,
            isActive: dbUser.isActive,
            lastLoginAt: dbUser.lastLoginAt || null,
            createdAt: dbUser.createdAt || null,
            employee: emp
                ? {
                    _id: String(emp._id),
                    employeeCode: emp.employeeCode,
                    status: emp.status,
                    department: emp.employment?.department || "",
                    designation: emp.employment?.designation || "",
                    dateOfJoining: emp.employment?.dateOfJoining || "",
                    employmentType: emp.employment?.employmentType || "",
                    reportingManager: emp.employment?.reportingManager || "",
                    gender: emp.personal?.gender || "",
                    currentAddress: emp.personal?.currentAddress || "",
                    permanentAddress: emp.personal?.permanentAddress || "",
                    emergencyContactName: emp.personal?.emergencyContactName || "",
                    emergencyContactRelation: emp.personal?.emergencyContactRelation || "",
                    emergencyContactPhone: emp.personal?.emergencyContactPhone || "",
                    family: {
                        fatherName: emp.family?.fatherName || "",
                        fatherPhone: emp.family?.fatherPhone || "",
                        motherName: emp.family?.motherName || "",
                        spouseName: emp.family?.spouseName || "",
                    },
                    education: {
                        highestQualification: emp.education?.highestQualification || emp.documents?.highestQualification || "",
                        institution: emp.education?.institution || "",
                        passingYear: emp.education?.passingYear || "",
                        percentage: emp.education?.percentage || "",
                    },
                    health: {
                        status: emp.health?.status || "FIT",
                        description: emp.health?.description || "",
                    },
                    identity: {
                        aadhaarMasked: emp.identity?.aadhaarMasked || "",
                        panMasked: emp.identity?.panMasked || "",
                    },
                    bank: {
                        holderName: emp.bank?.holderName || "",
                        bankName: emp.bank?.bankName || "",
                        accountMasked: emp.bank?.accountMasked || "",
                        ifsc: emp.bank?.ifsc || "",
                        branch: emp.bank?.branch || "",
                    },
                    documents: {
                        uan: emp.documents?.uan || "",
                        lastSalary: emp.documents?.lastSalary || "",
                        highestQualification: emp.documents?.highestQualification || emp.education?.highestQualification || "",
                    },
                    docKeys,
                    docUrls,
                }
                : null,
        },
    });
});
router.patch("/profile", auth_1.requireAuth, async (req, res) => {
    const parsed = zod_1.z
        .object({
        name: zod_1.z.string().trim().min(2, "Name must be at least 2 characters").max(120).optional(),
        email: zod_1.z.string().trim().email("Valid email address is required").optional(),
        phone: zod_1.z.string().trim().max(20).optional(),
        dob: zod_1.z
            .string()
            .trim()
            .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "DOB must be YYYY-MM-DD")
            .optional(),
        gender: zod_1.z.enum(["Male", "Female", "Other"]).optional(),
        profilePhotoKey: safeDocKeySchema,
        currentAddress: optionalProfileTrimmed(500),
        permanentAddress: optionalProfileTrimmed(500),
        emergencyContactName: optionalProfileTrimmed(120),
        emergencyContactRelation: optionalProfileTrimmed(80),
        emergencyContactPhone: optionalProfileTrimmed(30),
        family: zod_1.z.object({
            fatherName: optionalProfileTrimmed(160),
            fatherPhone: optionalProfileTrimmed(30),
            motherName: optionalProfileTrimmed(160),
            spouseName: optionalProfileTrimmed(160),
        }).optional(),
        education: zod_1.z.object({
            highestQualification: optionalProfileTrimmed(160),
            institution: optionalProfileTrimmed(240),
            passingYear: optionalProfileTrimmed(20),
            percentage: optionalProfileTrimmed(30),
        }).optional(),
        health: zod_1.z.object({
            status: zod_1.z.enum(["FIT", "HAS_CONCERN"]).optional(),
            description: optionalProfileTrimmed(500),
        }).optional(),
        documents: zod_1.z.object({
            uan: optionalProfileTrimmed(60),
            lastSalary: optionalProfileTrimmed(60),
            highestQualification: optionalProfileTrimmed(160),
        }).optional(),
        identity: zod_1.z.object({
            aadhaarNumber: zod_1.z.string().trim().refine((v) => !v || /^\d{12}$/.test(v), "Aadhaar must be exactly 12 digits").optional(),
            panNumber: zod_1.z.string().trim().toUpperCase().refine((v) => !v || /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(v), "PAN must match format ABCDE1234F").optional(),
        }).optional(),
        bank: zod_1.z.object({
            holderName: optionalProfileTrimmed(160),
            bankName: optionalProfileTrimmed(160),
            accountNumber: zod_1.z.string().trim().refine((v) => !v || /^\d{9,18}$/.test(v), "Account number must be 9-18 digits").optional(),
            ifsc: zod_1.z.string().trim().toUpperCase().refine((v) => !v || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), "Invalid IFSC code (e.g. HDFC0001234)").optional(),
            branch: optionalProfileTrimmed(160),
        }).optional(),
        docKeys: zod_1.z.object({
            profilePhoto: safeDocKeySchema,
            aadhaar: safeDocKeySchema,
            aadhaarBack: safeDocKeySchema,
            panDoc: safeDocKeySchema,
            cheque: safeDocKeySchema,
            lastSlip: safeDocKeySchema,
            joiningLetter: safeDocKeySchema,
            experienceLetter: safeDocKeySchema,
            certificate: safeDocKeySchema,
        }).optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid profile details" });
        return;
    }
    const data = parsed.data;
    const cleanPhone = data.phone !== undefined ? data.phone.trim() : undefined;
    if (cleanPhone && cleanPhone.replace(/\D/g, "").length < 10) {
        res.status(400).json({ error: "Phone number must contain at least 10 digits" });
        return;
    }
    await (0, db_1.connectDB)();
    const dbUser = await User_1.User.findOne({ _id: req.user.userId, deletedAt: null });
    if (!dbUser) {
        res.status(404).json({ error: "User not found" });
        return;
    }
    const nextEmail = data.email !== undefined ? data.email.toLowerCase() : dbUser.email;
    if (nextEmail !== dbUser.email) {
        const duplicateUser = await User_1.User.findOne({
            email: nextEmail,
            deletedAt: null,
            _id: { $ne: dbUser._id },
        })
            .select("_id")
            .lean();
        if (duplicateUser) {
            res.status(409).json({ error: "This email is already used by another account" });
            return;
        }
        if (dbUser.employeeId) {
            const duplicateEmp = await Employee_1.Employee.findOne({
                "personal.email": nextEmail,
                deletedAt: null,
                _id: { $ne: dbUser.employeeId },
            })
                .select("_id")
                .lean();
            if (duplicateEmp) {
                res.status(409).json({ error: "This email is already registered with another employee" });
                return;
            }
        }
    }
    const dobChanged = data.dob !== undefined && data.dob !== dbUser.dob;
    if (data.name !== undefined)
        dbUser.name = data.name;
    if (data.email !== undefined)
        dbUser.email = nextEmail;
    if (cleanPhone !== undefined)
        dbUser.phone = cleanPhone;
    if (data.dob !== undefined)
        dbUser.dob = data.dob || "";
    const nextPhotoKey = data.docKeys?.profilePhoto || data.profilePhotoKey;
    if (nextPhotoKey) {
        dbUser.profilePhotoKey = nextPhotoKey;
    }
    await dbUser.save();
    const updatedSections = [];
    if (dbUser.employeeId) {
        const empUpdate = {};
        if (data.name !== undefined) {
            empUpdate["personal.fullName"] = data.name;
            updatedSections.push("personal");
        }
        if (data.email !== undefined)
            empUpdate["personal.email"] = nextEmail;
        if (cleanPhone)
            empUpdate["personal.phone"] = cleanPhone;
        if (data.dob)
            empUpdate["personal.dob"] = data.dob;
        if (data.gender !== undefined)
            empUpdate["personal.gender"] = data.gender;
        if (nextPhotoKey)
            empUpdate["personal.profilePhotoKey"] = nextPhotoKey;
        if (data.currentAddress !== undefined)
            empUpdate["personal.currentAddress"] = data.currentAddress;
        if (data.permanentAddress !== undefined)
            empUpdate["personal.permanentAddress"] = data.permanentAddress;
        if (data.emergencyContactName !== undefined)
            empUpdate["personal.emergencyContactName"] = data.emergencyContactName;
        if (data.emergencyContactRelation !== undefined)
            empUpdate["personal.emergencyContactRelation"] = data.emergencyContactRelation;
        if (data.emergencyContactPhone !== undefined)
            empUpdate["personal.emergencyContactPhone"] = data.emergencyContactPhone;
        if (data.family) {
            for (const [k, v] of Object.entries(data.family)) {
                if (v !== undefined)
                    empUpdate[`family.${k}`] = v;
            }
            updatedSections.push("family");
        }
        if (data.education) {
            for (const [k, v] of Object.entries(data.education)) {
                if (v !== undefined)
                    empUpdate[`education.${k}`] = v;
            }
            if (data.education.highestQualification !== undefined) {
                empUpdate["documents.highestQualification"] = data.education.highestQualification;
            }
            updatedSections.push("education");
        }
        if (data.health) {
            for (const [k, v] of Object.entries(data.health)) {
                if (v !== undefined)
                    empUpdate[`health.${k}`] = v;
            }
            updatedSections.push("health");
        }
        if (data.documents) {
            for (const [k, v] of Object.entries(data.documents)) {
                if (v !== undefined)
                    empUpdate[`documents.${k}`] = v;
            }
            updatedSections.push("documents");
        }
        if (data.identity) {
            if (data.identity.aadhaarNumber) {
                empUpdate["identity.aadhaarEnc"] = (0, crypto_2.encryptField)(data.identity.aadhaarNumber);
                empUpdate["identity.aadhaarHash"] = (0, crypto_2.hashField)(data.identity.aadhaarNumber);
                empUpdate["identity.aadhaarMasked"] = (0, crypto_2.maskAadhaar)(data.identity.aadhaarNumber);
                updatedSections.push("identity");
            }
            if (data.identity.panNumber) {
                empUpdate["identity.panEnc"] = (0, crypto_2.encryptField)(data.identity.panNumber);
                empUpdate["identity.panHash"] = (0, crypto_2.hashField)(data.identity.panNumber);
                empUpdate["identity.panMasked"] = (0, crypto_2.maskPan)(data.identity.panNumber);
                updatedSections.push("identity");
            }
        }
        if (data.bank) {
            if (data.bank.holderName !== undefined && data.bank.holderName !== "")
                empUpdate["bank.holderName"] = data.bank.holderName;
            if (data.bank.bankName !== undefined && data.bank.bankName !== "")
                empUpdate["bank.bankName"] = data.bank.bankName;
            if (data.bank.ifsc !== undefined && data.bank.ifsc !== "")
                empUpdate["bank.ifsc"] = data.bank.ifsc.toUpperCase();
            if (data.bank.branch !== undefined)
                empUpdate["bank.branch"] = data.bank.branch;
            if (data.bank.accountNumber) {
                empUpdate["bank.accountEnc"] = (0, crypto_2.encryptField)(data.bank.accountNumber);
                empUpdate["bank.accountMasked"] = `XXXX-XXXX-${data.bank.accountNumber.slice(-4)}`;
            }
            updatedSections.push("bank");
        }
        if (data.docKeys) {
            const dk = data.docKeys;
            if (dk.profilePhoto)
                empUpdate["personal.profilePhotoKey"] = dk.profilePhoto;
            if (dk.aadhaar)
                empUpdate["identity.aadhaarFrontKey"] = dk.aadhaar;
            if (dk.aadhaarBack)
                empUpdate["identity.aadhaarBackKey"] = dk.aadhaarBack;
            if (dk.panDoc)
                empUpdate["identity.panDocKey"] = dk.panDoc;
            if (dk.cheque)
                empUpdate["bank.chequeKey"] = dk.cheque;
            if (dk.lastSlip)
                empUpdate["documents.lastSlipKey"] = dk.lastSlip;
            if (dk.joiningLetter)
                empUpdate["documents.joiningLetterKey"] = dk.joiningLetter;
            if (dk.experienceLetter)
                empUpdate["documents.experienceLetterKey"] = dk.experienceLetter;
            if (dk.certificate) {
                empUpdate["documents.certificateKey"] = dk.certificate;
                empUpdate["education.certificateKey"] = dk.certificate;
            }
            updatedSections.push("docKeys");
        }
        if (Object.keys(empUpdate).length > 0) {
            await Employee_1.Employee.updateOne({ _id: dbUser.employeeId, deletedAt: null }, { $set: empUpdate });
        }
    }
    if (dobChanged) {
        (0, cache_1.invalidateBirthdayCache)();
    }
    (0, cache_1.invalidateUserMetaCache)(dbUser._id);
    (0, cache_1.invalidateDashboardCache)();
    const payload = {
        userId: String(dbUser._id),
        email: dbUser.email,
        name: dbUser.name,
        role: dbUser.role,
        employeeId: dbUser.employeeId ? String(dbUser.employeeId) : undefined,
    };
    (0, auth_1.setAuthCookies)(res, payload, { rememberMe: req.user.remember !== false }, req);
    const enrichedUser = await enrichUserBirthday(payload);
    await (0, audit_1.recordAuditLog)({
        actor: payload,
        action: "PROFILE_UPDATED",
        entityType: "User",
        entityId: payload.userId,
        details: { email: nextEmail, sections: Array.from(new Set(updatedSections)) },
        ip: (0, rate_limit_1.getClientIp)(req),
    });
    res.json({ ok: true, user: enrichedUser });
});
router.post("/change-password", auth_1.requireAuth, async (req, res) => {
    const parsed = zod_1.z
        .object({ currentPassword: zod_1.z.string().min(1), newPassword: zod_1.z.string().min(6) })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid password input" });
        return;
    }
    await (0, db_1.connectDB)();
    const dbUser = await User_1.User.findById(req.user.userId);
    if (!dbUser) {
        res.status(404).json({ error: "User not found" });
        return;
    }
    const ok = await bcryptjs_1.default.compare(parsed.data.currentPassword, dbUser.passwordHash);
    if (!ok) {
        res.status(400).json({ error: "Current password is incorrect" });
        return;
    }
    dbUser.passwordHash = await bcryptjs_1.default.hash(parsed.data.newPassword, 10);
    dbUser.passwordEnc = (0, crypto_2.encryptField)(parsed.data.newPassword);
    dbUser.resetTokenHash = null;
    dbUser.resetTokenExpiry = null;
    await dbUser.save();
    if (dbUser.employeeId) {
        await Employee_1.Employee.updateOne(
            { _id: dbUser.employeeId },
            { $set: { "onboardingWelcome.tempPasswordEnc": "", "onboardingWelcome.emailSent": true } }
        );
    }
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "PASSWORD_CHANGED",
        entityType: "User",
        entityId: req.user.userId,
    });
    res.json({ ok: true });
});
router.post("/forgot-password", async (req, res) => {
    const ip = (0, rate_limit_1.getClientIp)(req);
    const ipRl = await (0, rate_limit_1.checkRateLimit)(`forgot_ip:${ip}`, 8, 900);
    if (!ipRl.allowed) {
        res.status(429).json({ error: "Too many password reset requests. Please try again later." });
        return;
    }
    const parsed = zod_1.z.object({ email: zod_1.z.string().email() }).safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Valid email is required" });
        return;
    }
    const emailLower = parsed.data.email.toLowerCase().trim();
    const emailRl = await (0, rate_limit_1.checkRateLimit)(`forgot_email:${emailLower}`, 4, 900);
    if (!emailRl.allowed) {
        res.status(429).json({ error: "Too many password reset requests for this email. Please try again later." });
        return;
    }
    await (0, db_1.connectDB)();
    const user = await User_1.User.findOne({
        email: emailLower,
        deletedAt: null,
    });
    if (user && user.isActive) {
        const rawToken = crypto_1.default.randomBytes(24).toString("hex");
        const tokenHash = crypto_1.default.createHash("sha256").update(rawToken).digest("hex");
        user.resetTokenHash = tokenHash;
        user.resetTokenExpiry = new Date(Date.now() + 30 * 60 * 1000);
        await user.save();
        const appUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
        const resetLink = `${appUrl}/reset-password?token=${rawToken}`;
        if (process.env.NODE_ENV !== "production" && process.env.MAIL_DRIVER !== "smtp") {
            console.log(`[DEV PASSWORD RESET LINK] ${user.email}: ${resetLink}`);
        }
        await mail_1.mailService.send({
            to: user.email,
            subject: "Password Reset Request · HR & Payroll Portal",
            html: (0, email_template_1.buildBrandedEmail)({
                title: "Password Reset Request",
                subtitle: "Link Valid for 30 Minutes",
                greeting: `Hello <strong>${(0, email_template_1.escHtml)(user.name)}</strong>,`,
                intro: `We received a request to reset the password for your HR &amp; Payroll Portal account. Click the button below to choose a new password:`,
                ctaLabel: "Reset Password",
                ctaUrl: resetLink,
                bodyHtml: `<p style="margin:0;font-size:13px;color:#475569;">If you did not request a password reset, you can safely ignore this email—your account remains secure.</p>`,
                signOff: "IT & HR Support Team",
            }),
        });
    }
    res.json({
        ok: true,
        message: "If an account exists, a password reset link has been sent.",
    });
});
router.post("/reset-password", async (req, res) => {
    const parsed = zod_1.z
        .object({ token: zod_1.z.string().min(10), newPassword: zod_1.z.string().min(6) })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid request" });
        return;
    }
    const tokenHash = crypto_1.default
        .createHash("sha256")
        .update(parsed.data.token)
        .digest("hex");
    await (0, db_1.connectDB)();
    const user = await User_1.User.findOne({
        resetTokenHash: tokenHash,
        resetTokenExpiry: { $gt: new Date() },
        deletedAt: null,
    });
    if (!user) {
        res.status(400).json({ error: "Reset token is invalid or expired" });
        return;
    }
    user.passwordHash = await bcryptjs_1.default.hash(parsed.data.newPassword, 10);
    user.passwordEnc = (0, crypto_2.encryptField)(parsed.data.newPassword);
    user.resetTokenHash = null;
    user.resetTokenExpiry = null;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    res.json({ ok: true });
});
exports.default = router;
