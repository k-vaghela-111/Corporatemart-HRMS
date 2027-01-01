"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const Policy_1 = require("../models/Policy");
const Employee_1 = require("../models/Employee");
const audit_1 = require("../lib/audit");
const cache_1 = require("../lib/cache");
const route_utils_1 = require("../lib/route-utils");
const branch_1 = require("../lib/branch");

const router = (0, express_1.Router)();

const POLICY_CATEGORIES = [
    "GENERAL",
    "LEAVE",
    "ATTENDANCE",
    "PAYROLL",
    "INCENTIVE",
    "CONDUCT",
    "WORKPLACE",
    "IT_SECURITY",
    "BENEFITS",
];

const POLICY_ROLES = ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"];

const createPolicySchema = zod_1.z.object({
    branch: zod_1.z.enum(branch_1.BRANCHES).optional(),
    title: zod_1.z.string().trim().min(2, "Title is required").max(180),
    category: zod_1.z.enum(POLICY_CATEGORIES).optional().default("GENERAL"),
    summary: zod_1.z.string().trim().max(400).optional().default(""),
    content: zod_1.z.string().trim().min(5, "Policy content is required").max(15000),
    version: zod_1.z.string().trim().max(40).optional().default("1.0"),
    effectiveDate: zod_1.z.string().trim().max(20).optional().default(""),
    attachmentKey: zod_1.z.string().trim().max(300).optional().default(""),
    attachmentName: zod_1.z.string().trim().max(200).optional().default(""),
    targetRoles: zod_1.z.array(zod_1.z.enum(POLICY_ROLES)).min(1).optional().default(POLICY_ROLES),
});

const updatePolicySchema = zod_1.z.object({
    branch: zod_1.z.enum(branch_1.BRANCHES).optional(),
    title: zod_1.z.string().trim().min(2).max(180).optional(),
    category: zod_1.z.enum(POLICY_CATEGORIES).optional(),
    summary: zod_1.z.string().trim().max(400).optional(),
    content: zod_1.z.string().trim().min(5).max(15000).optional(),
    version: zod_1.z.string().trim().max(40).optional(),
    effectiveDate: zod_1.z.string().trim().max(20).optional(),
    attachmentKey: zod_1.z.string().trim().max(300).optional(),
    attachmentName: zod_1.z.string().trim().max(200).optional(),
    targetRoles: zod_1.z.array(zod_1.z.enum(POLICY_ROLES)).min(1).optional(),
    isActive: zod_1.z.boolean().optional(),
});

router.get("/", (0, auth_1.requireRole)(POLICY_ROLES), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const canManage = req.user.role === "ADMIN" || req.user.role === "HR";
    let branch;
    if (req.user.role === "EMPLOYEE") {
        if (!req.user.employeeId) {
            res.json({ policies: [], branch: branch_1.DEFAULT_BRANCH });
            return;
        }
        const emp = await Employee_1.Employee.findOne({ _id: req.user.employeeId, deletedAt: null })
            .select("branch")
            .lean();
        if (!emp) {
            res.json({ policies: [], branch: branch_1.DEFAULT_BRANCH });
            return;
        }
        branch = (0, branch_1.normalizeBranch)(emp.branch);
    }
    else {
        branch = (0, branch_1.getRequestBranch)(req);
    }
    const baseFilter = canManage
        ? { deletedAt: null }
        : {
            deletedAt: null,
            isActive: true,
            targetRoles: req.user.role,
        };
    const rawPolicies = await Policy_1.Policy.find((0, branch_1.mergeBranchFilter)(baseFilter, branch))
        .sort({ isActive: -1, updatedAt: -1 })
        .limit(100)
        .lean();
    const policies = rawPolicies.map((p) => ({
        ...p,
        branch: (0, branch_1.normalizeBranch)(p.branch),
    }));
    res.json({ policies, branch });
}));

router.post("/", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = createPolicySchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid policy payload" });
        return;
    }
    if (parsed.data.attachmentKey && !parsed.data.attachmentKey.startsWith("policies/") && !parsed.data.attachmentKey.startsWith("company/")) {
        res.status(400).json({ error: "Invalid attachment key" });
        return;
    }
    await (0, db_1.connectDB)();
    const branch = parsed.data.branch
        ? (0, branch_1.normalizeBranch)(parsed.data.branch)
        : (0, branch_1.getRequestBranch)(req);
    const created = await Policy_1.Policy.create({
        ...parsed.data,
        branch,
        isActive: true,
        createdBy: req.user.userId,
        createdByName: req.user.name || req.user.role,
    });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "POLICY_CREATED",
        entityType: "Policy",
        entityId: String(created._id),
        details: { title: created.title, branch: created.branch, category: created.category, version: created.version, targetRoles: created.targetRoles },
    });
    (0, cache_1.invalidateDashboardCache)();
    res.status(201).json({ policy: created });
}));

router.patch("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = updatePolicySchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid update payload" });
        return;
    }
    if (parsed.data.attachmentKey && !parsed.data.attachmentKey.startsWith("policies/") && !parsed.data.attachmentKey.startsWith("company/")) {
        res.status(400).json({ error: "Invalid attachment key" });
        return;
    }
    await (0, db_1.connectDB)();
    const doc = await Policy_1.Policy.findOneAndUpdate(
        { _id: req.params.id, deletedAt: null },
        {
            $set: {
                ...parsed.data,
                updatedBy: req.user.userId,
                updatedByName: req.user.name || req.user.role,
            },
        },
        { new: true }
    );
    if (!doc) {
        res.status(404).json({ error: "Policy not found" });
        return;
    }
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "POLICY_UPDATED",
        entityType: "Policy",
        entityId: String(doc._id),
        details: { title: doc.title, branch: doc.branch, updatedFields: Object.keys(parsed.data) },
    });
    (0, cache_1.invalidateDashboardCache)();
    res.json({ policy: doc });
}));

router.delete("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const doc = await Policy_1.Policy.findOneAndUpdate(
        { _id: req.params.id, deletedAt: null },
        { $set: { deletedAt: new Date(), isActive: false } },
        { new: true }
    );
    if (!doc) {
        res.status(404).json({ error: "Policy not found" });
        return;
    }
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "POLICY_DELETED",
        entityType: "Policy",
        entityId: String(req.params.id),
        details: { title: doc.title },
    });
    (0, cache_1.invalidateDashboardCache)();
    res.json({ ok: true });
}));

exports.default = router;
