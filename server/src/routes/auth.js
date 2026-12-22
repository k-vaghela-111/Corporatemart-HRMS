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
        (0, auth_1.setAuthCookies)(res, payload);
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
router.post("/logout", (_req, res) => {
    (0, auth_1.clearAuthCookie)(res);
    res.json({ ok: true });
});
async function resolveUserFromRefreshCookie(req, res) {
    const refreshToken = req.cookies?.[auth_1.REFRESH_COOKIE_NAME];
    if (!refreshToken)
        return null;
    const decoded = (0, auth_1.verifyRefreshToken)(refreshToken);
    if (!decoded)
        return null;
    await (0, db_1.connectDB)();
    const user = await User_1.User.findOne({
        _id: decoded.userId,
        deletedAt: null,
        isActive: true,
    }).lean();
    if (!user || !auth_1.ALL_ROLES.has(user.role))
        return null;
    const payload = {
        userId: String(user._id),
        email: user.email,
        name: user.name,
        role: user.role,
        employeeId: user.employeeId ? String(user.employeeId) : undefined,
    };
    (0, auth_1.setAuthCookies)(res, payload);
    return payload;
}
router.get("/me", async (req, res) => {
    const accessUser = (0, auth_1.getOptionalUser)(req);
    if (accessUser) {
        const enrichedUser = await enrichUserBirthday(accessUser);
        res.json({ user: enrichedUser });
        return;
    }
    const refreshedUser = await resolveUserFromRefreshCookie(req, res);
    if (refreshedUser) {
        const enrichedUser = await enrichUserBirthday(refreshedUser);
        res.json({ user: enrichedUser });
        return;
    }
    (0, auth_1.clearAuthCookie)(res);
    res.status(401).json({ error: "Unauthorized" });
});
router.post("/refresh", async (req, res) => {
    const refreshedUser = await resolveUserFromRefreshCookie(req, res);
    if (!refreshedUser) {
        (0, auth_1.clearAuthCookie)(res);
        res.status(401).json({ error: "Invalid or expired refresh token" });
        return;
    }
    const enrichedUser = await enrichUserBirthday(refreshedUser);
    res.json({ user: enrichedUser });
});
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
            .select("employeeCode status personal.fullName personal.email personal.phone personal.dob personal.gender personal.profilePhotoKey personal.currentAddress personal.permanentAddress personal.emergencyContactName personal.emergencyContactPhone employment")
            .lean()
        : null;
    const photoKey = dbUser.profilePhotoKey || emp?.personal?.profilePhotoKey || "";
    let profilePhotoUrl = "";
    if (photoKey) {
        try {
            profilePhotoUrl = await storage_1.storageService.getSignedReadUrl(photoKey);
        }
        catch {
            profilePhotoUrl = "";
        }
    }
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
                    emergencyContactPhone: emp.personal?.emergencyContactPhone || "",
                }
                : null,
        },
    });
});
router.patch("/profile", auth_1.requireAuth, async (req, res) => {
    const parsed = zod_1.z
        .object({
        name: zod_1.z.string().trim().min(2, "Name must be at least 2 characters").max(120),
        email: zod_1.z.string().trim().email("Valid email address is required"),
        phone: zod_1.z.string().trim().max(20).optional().default(""),
        dob: zod_1.z
            .string()
            .trim()
            .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "DOB must be YYYY-MM-DD")
            .optional()
            .default(""),
        profilePhotoKey: zod_1.z.string().trim().max(300).optional(),
        currentAddress: zod_1.z.string().trim().max(500).optional(),
        permanentAddress: zod_1.z.string().trim().max(500).optional(),
        emergencyContactName: zod_1.z.string().trim().max(120).optional(),
        emergencyContactPhone: zod_1.z.string().trim().max(20).optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid profile details" });
        return;
    }
    const cleanPhone = parsed.data.phone.trim();
    if (cleanPhone && cleanPhone.replace(/\D/g, "").length < 10) {
        res.status(400).json({ error: "Phone number must contain at least 10 digits" });
        return;
    }
    const nextEmail = parsed.data.email.toLowerCase();
    await (0, db_1.connectDB)();
    const dbUser = await User_1.User.findOne({ _id: req.user.userId, deletedAt: null });
    if (!dbUser) {
        res.status(404).json({ error: "User not found" });
        return;
    }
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
    dbUser.name = parsed.data.name;
    dbUser.email = nextEmail;
    dbUser.phone = cleanPhone;
    dbUser.dob = parsed.data.dob || "";
    if (parsed.data.profilePhotoKey !== undefined) {
        dbUser.profilePhotoKey = parsed.data.profilePhotoKey;
    }
    await dbUser.save();
    if (dbUser.employeeId) {
        const empUpdate = {
            "personal.fullName": parsed.data.name,
            "personal.email": nextEmail,
        };
        if (cleanPhone)
            empUpdate["personal.phone"] = cleanPhone;
        if (parsed.data.dob)
            empUpdate["personal.dob"] = parsed.data.dob;
        if (parsed.data.profilePhotoKey !== undefined)
            empUpdate["personal.profilePhotoKey"] = parsed.data.profilePhotoKey;
        if (parsed.data.currentAddress !== undefined)
            empUpdate["personal.currentAddress"] = parsed.data.currentAddress;
        if (parsed.data.permanentAddress !== undefined)
            empUpdate["personal.permanentAddress"] = parsed.data.permanentAddress;
        if (parsed.data.emergencyContactName !== undefined)
            empUpdate["personal.emergencyContactName"] = parsed.data.emergencyContactName;
        if (parsed.data.emergencyContactPhone !== undefined)
            empUpdate["personal.emergencyContactPhone"] = parsed.data.emergencyContactPhone;
        await Employee_1.Employee.updateOne({ _id: dbUser.employeeId, deletedAt: null }, { $set: empUpdate });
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
    (0, auth_1.setAuthCookies)(res, payload);
    const enrichedUser = await enrichUserBirthday(payload);
    await (0, audit_1.recordAuditLog)({
        actor: payload,
        action: "PROFILE_UPDATED",
        entityType: "User",
        entityId: payload.userId,
        details: { email: nextEmail, phone: cleanPhone },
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
    await dbUser.save();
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
