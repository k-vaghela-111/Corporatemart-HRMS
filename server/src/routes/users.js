"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const zod_1 = require("zod");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const User_1 = require("../models/User");
const Employee_1 = require("../models/Employee");
const SalaryStructure_1 = require("../models/SalaryStructure");
const audit_1 = require("../lib/audit");
const crypto_1 = require("../lib/crypto");
const cache_1 = require("../lib/cache");
const router = (0, express_1.Router)();
router.use((0, auth_1.requireRole)(["ADMIN"]));
const createUserSchema = zod_1.z.object({
    name: zod_1.z.string().min(2),
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(6),
    role: zod_1.z.enum(["ADMIN", "HR", "ACCOUNTS"]),
    phone: zod_1.z.string().optional(),
    dob: zod_1.z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional(),
    employeeId: zod_1.z.string().optional(),
});
router.get("/", async (_req, res) => {
    await (0, db_1.connectDB)();
    const users = await User_1.User.find({ deletedAt: null })
        .select("-passwordHash -passwordEnc -resetTokenHash -resetTokenExpiry")
        .sort({ createdAt: -1 })
        .lean();
    res.json({ users });
});
router.post("/", async (req, res) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({
            error: parsed.error.issues[0]?.message || "Invalid user payload",
        });
        return;
    }
    await (0, db_1.connectDB)();
    const existing = await User_1.User.findOne({
        email: parsed.data.email.toLowerCase(),
        deletedAt: null,
    });
    if (existing) {
        res.status(409).json({ error: "A user with this email already exists" });
        return;
    }
    const passwordHash = await bcryptjs_1.default.hash(parsed.data.password, 10);
    const created = await User_1.User.create({
        name: parsed.data.name,
        email: parsed.data.email.toLowerCase(),
        passwordHash,
        passwordEnc: (0, crypto_1.encryptField)(parsed.data.password),
        role: parsed.data.role,
        phone: parsed.data.phone || "",
        dob: parsed.data.dob || "",
        employeeId: parsed.data.employeeId || undefined,
        isActive: true,
    });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "USER_CREATED",
        entityType: "User",
        entityId: String(created._id),
        details: { email: created.email, role: created.role },
    });
    res.status(201).json({
        user: {
            _id: created._id,
            name: created.name,
            email: created.email,
            role: created.role,
            isActive: created.isActive,
        },
    });
});
router.patch("/:id", async (req, res) => {
    const parsed = zod_1.z
        .object({
        isActive: zod_1.z.boolean().optional(),
        newPassword: zod_1.z.string().min(6).optional(),
        unlock: zod_1.z.boolean().optional(),
        phone: zod_1.z.string().optional(),
        dob: zod_1.z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid update payload" });
        return;
    }
    await (0, db_1.connectDB)();
    const target = await User_1.User.findOne({ _id: req.params.id, deletedAt: null });
    if (!target) {
        res.status(404).json({ error: "User not found" });
        return;
    }
    if (typeof parsed.data.isActive === "boolean") {
        if (String(target._id) === req.user.userId && !parsed.data.isActive) {
            res.status(400).json({ error: "You cannot disable your own account" });
            return;
        }
        target.isActive = parsed.data.isActive;
    }
    if (parsed.data.newPassword) {
        target.passwordHash = await bcryptjs_1.default.hash(parsed.data.newPassword, 10);
        target.passwordEnc = (0, crypto_1.encryptField)(parsed.data.newPassword);
    }
    if (parsed.data.unlock) {
        target.failedLoginAttempts = 0;
        target.lockUntil = null;
    }
    if (parsed.data.phone !== undefined) {
        target.phone = parsed.data.phone;
    }
    if (parsed.data.dob !== undefined) {
        target.dob = parsed.data.dob;
    }
    await target.save();
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "USER_UPDATED",
        entityType: "User",
        entityId: String(req.params.id),
        details: {
            isActive: parsed.data.isActive,
            passwordReset: Boolean(parsed.data.newPassword),
            unlocked: Boolean(parsed.data.unlock),
        },
    });
    res.json({ ok: true });
});
router.delete("/:id", async (req, res) => {
    if (req.params.id === req.user.userId) {
        res.status(400).json({ error: "Cannot delete your own account" });
        return;
    }
    await (0, db_1.connectDB)();
    await User_1.User.updateOne({ _id: req.params.id }, { $set: { deletedAt: new Date(), isActive: false } });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "USER_DELETED",
        entityType: "User",
        entityId: String(req.params.id),
    });
    res.json({ ok: true });
});
router.delete("/:id", async (req, res) => {
    await (0, db_1.connectDB)();
    const target = await User_1.User.findOne({ _id: req.params.id, deletedAt: null });
    if (!target) {
        res.status(404).json({ error: "User not found" });
        return;
    }
    if (String(target._id) === req.user.userId) {
        res.status(400).json({ error: "Cannot remove your own admin account" });
        return;
    }
    const now = new Date();
    target.isActive = false;
    target.deletedAt = now;
    await target.save();
    if (target.employeeId) {
        await Promise.all([
            Employee_1.Employee.updateOne(
                { _id: target.employeeId, deletedAt: null },
                { $set: { deletedAt: now, status: "EXITED" } }
            ),
            SalaryStructure_1.SalaryStructure.updateMany(
                { employeeId: target.employeeId, isActive: true },
                { $set: { isActive: false } }
            ),
        ]);
    }
    (0, cache_1.invalidateUserMetaCache)(target._id);
    (0, cache_1.invalidateDashboardCache)();
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "USER_REMOVED",
        entityType: "User",
        entityId: String(target._id),
        details: { email: target.email, role: target.role, employeeId: target.employeeId ? String(target.employeeId) : null },
    });
    res.json({ ok: true });
});
exports.default = router;
