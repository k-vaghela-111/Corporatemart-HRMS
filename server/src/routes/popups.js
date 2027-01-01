"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const Announcement_1 = require("../models/Announcement");
const Employee_1 = require("../models/Employee");
const User_1 = require("../models/User");
const Ticket_1 = require("../models/Ticket");
const utils_1 = require("../lib/utils");
const cache_1 = require("../lib/cache");
const audit_1 = require("../lib/audit");
const birthday_wishes_1 = require("../lib/birthday-wishes");
const onboarding_welcome_1 = require("../lib/onboarding-welcome");
const route_utils_1 = require("../lib/route-utils");

const router = (0, express_1.Router)();

router.get("/active", auth_1.requireAuth, async (req, res) => {
    await (0, db_1.connectDB)();
    const ist = (0, utils_1.getISTDateTime)();
    const dateStr = ist.dateStr;
    const mmdd = dateStr.slice(5, 10);

    // Fire-and-forget birthday wish & 5-day onboarding welcome dispatch checks (throttled & atomic)
    (0, birthday_wishes_1.processBirthdayWishes)().catch(() => null);
    (0, onboarding_welcome_1.processScheduledOnboardingDispatches)().catch(() => null);

    const now = new Date();
    const isDeveloper = Boolean(req.user.isDeveloper);
    const [announcements, todayBirthdays, devTickets, devOpenTicketsCount] = await Promise.all([
        Announcement_1.Announcement.find({
            deletedAt: null,
            isActive: true,
            targetRoles: req.user.role,
            dismissedBy: { $ne: req.user.userId },
            $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
        })
            .select("title message category eventDate meta createdByName createdAt")
            .sort({ createdAt: -1 })
            .limit(10)
            .lean(),
        (0, cache_1.getCachedTodayBirthdays)(dateStr, async () => {
            const [emps, staff] = await Promise.all([
                Employee_1.Employee.find({
                    deletedAt: null,
                    status: "ACTIVE",
                    "personal.dob": { $regex: `-${mmdd}$` },
                })
                    .select("_id employeeCode personal.fullName employment.department employment.designation")
                    .lean(),
                User_1.User.find({
                    deletedAt: null,
                    isActive: true,
                    role: { $in: ["ADMIN", "HR", "ACCOUNTS"] },
                    dob: { $regex: `-${mmdd}$` },
                })
                    .select("_id name role employeeId")
                    .lean(),
            ]);
            const list = [];
            const seenEmpIds = new Set();
            for (const e of emps) {
                const id = String(e._id);
                seenEmpIds.add(id);
                list.push({
                    id: `emp:${id}`,
                    employeeId: id,
                    name: e.personal?.fullName || "Team Member",
                    subtitle: [e.employment?.designation, e.employment?.department].filter(Boolean).join(" · ") || e.employeeCode,
                });
            }
            for (const s of staff) {
                if (s.employeeId && seenEmpIds.has(String(s.employeeId)))
                    continue;
                list.push({
                    id: `user:${String(s._id)}`,
                    userId: String(s._id),
                    name: s.name,
                    subtitle: s.role,
                });
            }
            return list;
        }),
        isDeveloper
            ? Ticket_1.Ticket.find({
                deletedAt: null,
                status: "OPEN",
                devPopupSeenAt: null,
                createdBy: { $ne: req.user.userId },
            })
                .select("ticketNumber title category priority status description screenshotKey screenshotName createdByName createdByRole createdByEmail createdAt")
                .sort({ createdAt: -1 })
                .limit(10)
                .lean()
            : Promise.resolve([]),
        isDeveloper
            ? Ticket_1.Ticket.countDocuments({ deletedAt: null, status: { $in: ["OPEN", "IN_PROGRESS"] } })
            : Promise.resolve(0),
    ]);

    const otherBirthdays = todayBirthdays.filter((b) => {
        if (b.userId && String(b.userId) === String(req.user.userId))
            return false;
        if (b.employeeId && req.user.employeeId && String(b.employeeId) === String(req.user.employeeId))
            return false;
        return true;
    });

    res.json({
        date: dateStr,
        announcements,
        teamBirthdays: otherBirthdays,
        devTickets: isDeveloper ? devTickets : [],
        devOpenTicketsCount: isDeveloper ? devOpenTicketsCount : 0,
    });
});

router.post("/:id/dismiss", auth_1.requireAuth, (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    await Announcement_1.Announcement.updateOne(
        { _id: req.params.id, deletedAt: null },
        { $addToSet: { dismissedBy: req.user.userId } }
    );
    res.json({ ok: true });
}));

router.get("/", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"]), async (req, res) => {
    await (0, db_1.connectDB)();
    const isAdmin = req.user.role === "ADMIN";
    const now = new Date();
    const filter = isAdmin
        ? { deletedAt: null }
        : {
            deletedAt: null,
            isActive: true,
            targetRoles: req.user.role,
            $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
        };
    const announcements = await Announcement_1.Announcement.find(filter)
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
    res.json({
        announcements: announcements.map((a) => ({
            ...a,
            dismissedCount: isAdmin && Array.isArray(a.dismissedBy) ? a.dismissedBy.length : undefined,
            dismissedBy: undefined,
        })),
    });
});

function formatEventSummary({ eventFromDate, eventToDate, eventStartTime, eventEndTime, eventDate }) {
    if (eventDate && !eventFromDate && !eventStartTime)
        return eventDate;
    const datePart = eventFromDate && eventToDate && eventToDate !== eventFromDate
        ? `${eventFromDate} to ${eventToDate}`
        : (eventFromDate || eventToDate || "");
    const timePart = eventStartTime && eventEndTime
        ? `${eventStartTime} – ${eventEndTime}`
        : (eventStartTime || eventEndTime || "");
    return [datePart, timePart].filter(Boolean).join(" · ");
}

router.post("/", (0, auth_1.requireRole)(["ADMIN"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({
            title: zod_1.z.string().trim().min(2, "Title is required").max(160),
            message: zod_1.z.string().trim().min(3, "Message is required").max(1500),
            category: zod_1.z
                .enum(["GENERAL", "DINNER", "PICNIC", "MEETING", "CELEBRATION", "URGENT"])
                .optional()
                .default("GENERAL"),
            eventDate: zod_1.z.string().trim().max(80).optional().default(""),
            eventFromDate: zod_1.z.string().trim().max(20).optional().default(""),
            eventToDate: zod_1.z.string().trim().max(20).optional().default(""),
            eventStartTime: zod_1.z.string().trim().max(10).optional().default(""),
            eventEndTime: zod_1.z.string().trim().max(10).optional().default(""),
            targetRoles: zod_1.z
                .array(zod_1.z.enum(["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"]))
                .min(1)
                .optional()
                .default(["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"]),
            expiresInDays: zod_1.z.number().min(0).max(90).optional().default(3),
        })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid announcement" });
        return;
    }
    if (parsed.data.eventFromDate && parsed.data.eventToDate && parsed.data.eventToDate < parsed.data.eventFromDate) {
        res.status(400).json({ error: "Event end date cannot be before start date" });
        return;
    }
    await (0, db_1.connectDB)();
    const expiresAt = parsed.data.expiresInDays > 0
        ? new Date(Date.now() + parsed.data.expiresInDays * 86_400_000)
        : null;
    const summaryDate = formatEventSummary(parsed.data);
    const created = await Announcement_1.Announcement.create({
        title: parsed.data.title,
        message: parsed.data.message,
        category: parsed.data.category,
        eventDate: summaryDate,
        eventFromDate: parsed.data.eventFromDate,
        eventToDate: parsed.data.eventToDate,
        eventStartTime: parsed.data.eventStartTime,
        eventEndTime: parsed.data.eventEndTime,
        targetRoles: parsed.data.targetRoles,
        isActive: true,
        expiresAt,
        createdBy: req.user.userId,
        createdByName: req.user.name || "Admin",
    });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "ANNOUNCEMENT_CREATED",
        entityType: "Announcement",
        entityId: String(created._id),
        details: { title: created.title, category: created.category, targetRoles: created.targetRoles },
    });
    (0, cache_1.invalidateDashboardCache)();
    res.status(201).json({ announcement: created });
}));

router.patch("/:id", (0, auth_1.requireRole)(["ADMIN"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({
            isActive: zod_1.z.boolean().optional(),
            title: zod_1.z.string().trim().min(2).max(160).optional(),
            message: zod_1.z.string().trim().min(3).max(1500).optional(),
        })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid update payload" });
        return;
    }
    await (0, db_1.connectDB)();
    const doc = await Announcement_1.Announcement.findOneAndUpdate(
        { _id: req.params.id, deletedAt: null },
        { $set: parsed.data },
        { new: true }
    );
    if (!doc) {
        res.status(404).json({ error: "Announcement not found" });
        return;
    }
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "ANNOUNCEMENT_UPDATED",
        entityType: "Announcement",
        entityId: String(doc._id),
        details: parsed.data,
    });
    (0, cache_1.invalidateDashboardCache)();
    res.json({ announcement: doc });
}));

router.delete("/:id", (0, auth_1.requireRole)(["ADMIN"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    await Announcement_1.Announcement.updateOne(
        { _id: req.params.id, deletedAt: null },
        { $set: { deletedAt: new Date(), isActive: false } }
    );
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "ANNOUNCEMENT_DELETED",
        entityType: "Announcement",
        entityId: String(req.params.id),
    });
    (0, cache_1.invalidateDashboardCache)();
    res.json({ ok: true });
}));

exports.default = router;
