"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const crypto_1 = require("crypto");
const express_1 = require("express");
const zod_1 = require("zod");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const Ticket_1 = require("../models/Ticket");
const audit_1 = require("../lib/audit");
const notify_1 = require("../lib/notify");
const cache_1 = require("../lib/cache");
const route_utils_1 = require("../lib/route-utils");

const router = (0, express_1.Router)();

const ALL_ROLES = ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"];
const TICKET_CATEGORIES = ["BUG", "UI_ISSUE", "DATA_ISSUE", "ACCESS_ISSUE", "FEATURE_REQUEST", "OTHER"];
const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];

const createTicketSchema = zod_1.z.object({
    title: zod_1.z.string().trim().min(3, "Subject is required").max(180),
    category: zod_1.z.enum(TICKET_CATEGORIES).optional().default("BUG"),
    priority: zod_1.z.enum(TICKET_PRIORITIES).optional().default("MEDIUM"),
    pagePath: zod_1.z.string().trim().max(200).optional().default(""),
    description: zod_1.z.string().trim().min(5, "Please describe the issue").max(5000),
    screenshotKey: zod_1.z.string().trim().max(350).optional().default(""),
    screenshotName: zod_1.z.string().trim().max(200).optional().default(""),
});

const updateTicketSchema = zod_1.z.object({
    status: zod_1.z.enum(TICKET_STATUSES).optional(),
    priority: zod_1.z.enum(TICKET_PRIORITIES).optional(),
    resolutionNote: zod_1.z.string().trim().max(3000).optional(),
});

function generateTicketNumber() {
    const d = new Date();
    const yymm = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, "0")}`;
    const code = (0, crypto_1.randomBytes)(2).toString("hex").toUpperCase();
    return `TKT-${yymm}-${code}`;
}

router.get("/", (0, auth_1.requireRole)(ALL_ROLES), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const isAdmin = req.user.role === "ADMIN";
    const statusFilter = typeof req.query.status === "string" && TICKET_STATUSES.includes(req.query.status)
        ? req.query.status
        : null;
    const filter = isAdmin
        ? { deletedAt: null }
        : { deletedAt: null, createdBy: req.user.userId };
    if (statusFilter) {
        filter.status = statusFilter;
    }
    const tickets = await Ticket_1.Ticket.find(filter)
        .sort({ createdAt: -1 })
        .limit(150)
        .lean();
    res.json({ tickets });
}));

router.post("/", (0, auth_1.requireRole)(ALL_ROLES), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = createTicketSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid ticket payload" });
        return;
    }
    if (parsed.data.screenshotKey && !parsed.data.screenshotKey.startsWith("tickets/")) {
        res.status(400).json({ error: "Invalid screenshot key" });
        return;
    }
    if (parsed.data.screenshotKey && req.user.role !== "ADMIN" && !parsed.data.screenshotKey.startsWith(`tickets/${req.user.userId}-`)) {
        res.status(403).json({ error: "Invalid screenshot ownership" });
        return;
    }

    await (0, db_1.connectDB)();
    const created = await Ticket_1.Ticket.create({
        ticketNumber: generateTicketNumber(),
        title: parsed.data.title,
        category: parsed.data.category,
        priority: parsed.data.priority,
        status: "OPEN",
        pagePath: parsed.data.pagePath,
        description: parsed.data.description,
        screenshotKey: parsed.data.screenshotKey,
        screenshotName: parsed.data.screenshotName,
        createdBy: req.user.userId,
        createdByName: req.user.name || req.user.role,
        createdByEmail: req.user.email || "",
        createdByRole: req.user.role,
    });

    await (0, notify_1.createNotification)({
        targetRole: "ADMIN",
        title: `New Support Ticket: ${created.ticketNumber}`,
        message: `${created.createdByName} (${created.createdByRole}): ${created.title}`,
        type: created.priority === "URGENT" || created.priority === "HIGH" ? "WARNING" : "INFO",
        link: "/tickets",
    });

    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "TICKET_CREATED",
        entityType: "Ticket",
        entityId: String(created._id),
        details: { ticketNumber: created.ticketNumber, title: created.title, category: created.category, priority: created.priority },
    });

    (0, cache_1.invalidateDashboardCache)();
    res.status(201).json({ ticket: created });
}));

router.patch("/:id", (0, auth_1.requireRole)(["ADMIN"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = updateTicketSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid update payload" });
        return;
    }
    await (0, db_1.connectDB)();
    const update = {
        ...parsed.data,
        updatedBy: req.user.userId,
        updatedByName: req.user.name || "Admin",
    };
    if (parsed.data.status === "RESOLVED" || parsed.data.status === "CLOSED") {
        update.resolvedAt = new Date();
    }
    else if (parsed.data.status === "OPEN" || parsed.data.status === "IN_PROGRESS") {
        update.resolvedAt = null;
    }
    const doc = await Ticket_1.Ticket.findOneAndUpdate(
        { _id: req.params.id, deletedAt: null },
        { $set: update },
        { new: true }
    );
    if (!doc) {
        res.status(404).json({ error: "Ticket not found" });
        return;
    }

    if (doc.createdBy && String(doc.createdBy) !== String(req.user.userId)) {
        await (0, notify_1.createNotification)({
            userId: doc.createdBy,
            title: `Ticket ${doc.ticketNumber} Updated`,
            message: `Status changed to ${doc.status.replace("_", " ")}${doc.resolutionNote ? `: ${doc.resolutionNote.slice(0, 100)}` : ""}`,
            type: doc.status === "RESOLVED" ? "SUCCESS" : "INFO",
            link: "/tickets",
        });
    }

    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "TICKET_UPDATED",
        entityType: "Ticket",
        entityId: String(doc._id),
        details: { ticketNumber: doc.ticketNumber, status: doc.status, updatedFields: Object.keys(parsed.data) },
    });

    (0, cache_1.invalidateDashboardCache)();
    res.json({ ticket: doc });
}));

router.delete("/:id", (0, auth_1.requireRole)(["ADMIN"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const doc = await Ticket_1.Ticket.findOneAndUpdate(
        { _id: req.params.id, deletedAt: null },
        { $set: { deletedAt: new Date() } },
        { new: true }
    );
    if (!doc) {
        res.status(404).json({ error: "Ticket not found" });
        return;
    }
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "TICKET_DELETED",
        entityType: "Ticket",
        entityId: String(req.params.id),
        details: { ticketNumber: doc.ticketNumber },
    });
    (0, cache_1.invalidateDashboardCache)();
    res.json({ ok: true });
}));

exports.default = router;
