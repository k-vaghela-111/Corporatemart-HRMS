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
const cache_1 = require("../lib/cache");
const birthday_wishes_1 = require("../lib/birthday-wishes");
const router = (0, express_1.Router)();
async function enrichUserBirthday(userPayload) {
    try {
        const mmdd = (0, utils_1.getISTDateTime)().dateStr.slice(5, 10);
        const [meta, settingsDoc] = await Promise.all([
            (0, cache_1.getCachedUserMeta)(userPayload.userId, async () => {
                await (0, db_1.connectDB)();
                const userDoc = await User_1.User.findById(userPayload.userId).select("dob employeeId").lean();
                let dob = userDoc?.dob || "";
                if (!dob && (userDoc?.employeeId || userPayload.employeeId)) {
                    const emp = await Employee_1.Employee.findById(userDoc?.employeeId || userPayload.employeeId)
                        .select("personal.dob")
                        .lean();
                    dob = emp?.personal?.dob || "";
                }
                return { dob };
            }),
            (0, cache_1.getCachedSettings)(),
        ]);
        const dob = meta?.dob || "";
        const isBirthdayToday = Boolean(dob && dob.length >= 10 && dob.slice(5, 10) === mmdd);
        if (isBirthdayToday) {
            (0, birthday_wishes_1.processBirthdayWishes)().catch(() => null);
        }
        return {
            ...userPayload,
            isBirthdayToday,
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
        await User_1.User.updateOne({ _id: user._id }, { $set: { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: new Date() } });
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
    const parsed = zod_1.z.object({ email: zod_1.z.string().email() }).safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Valid email is required" });
        return;
    }
    await (0, db_1.connectDB)();
    const user = await User_1.User.findOne({
        email: parsed.data.email.toLowerCase(),
        deletedAt: null,
    });
    if (user && user.isActive) {
        const rawToken = crypto_1.default.randomBytes(24).toString("hex");
        const tokenHash = crypto_1.default.createHash("sha256").update(rawToken).digest("hex");
        user.resetTokenHash = tokenHash;
        user.resetTokenExpiry = new Date(Date.now() + 30 * 60 * 1000);
        await user.save();
        const appUrl = process.env.CLIENT_URL || "http://localhost:5173";
        const resetLink = `${appUrl}/reset-password?token=${rawToken}`;
        console.log(`[PASSWORD RESET LINK] ${user.email}: ${resetLink}`);
        await mail_1.mailService.send({
            to: user.email,
            subject: "Password Reset Request - HR & Payroll System",
            html: `<p>Hello ${user.name},</p><p>Click the link below to reset your password (valid for 30 minutes):</p><p><a href="${resetLink}">${resetLink}</a></p>`,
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
    user.resetTokenHash = null;
    user.resetTokenExpiry = null;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    res.json({ ok: true });
});
exports.default = router;
