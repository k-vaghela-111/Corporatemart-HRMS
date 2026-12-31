"use strict";

const express = require("express");
const { connectDB } = require("../lib/db");
const { requireRole } = require("../lib/auth");
const { asyncHandler } = require("../lib/route-utils");
const { Employee } = require("../models/Employee");
const { Attendance, AttendanceLock } = require("../models/Attendance");
const { getRequestBranch } = require("../lib/branch");
const { getISTDateTime } = require("../lib/utils");
const { getApiKey, mapPagarGuruLog, getLockedEmployeeIdsForMonths, syncPagarGuruAttendance } = require("../lib/pagarguru");

const router = express.Router();

router.get("/status", requireRole(["ADMIN", "HR"]), (_req, res) => {
    res.json({ configured: Boolean(getApiKey()) });
});

router.post("/sync", requireRole(["ADMIN", "HR"]), async (req, res) => {
    try {
        const { date, fromDate, endDate } = req.body || {};
        const today = getISTDateTime().dateStr;
        if (req.user.role === "HR") {
            const reqFrom = String(fromDate || date || today);
            const reqEnd = String(endDate || date || reqFrom);
            if (reqFrom !== today || reqEnd !== today) {
                res.status(403).json({
                    error: `HR can only sync today's attendance (${today}). Only Admin can sync past or multi-day ranges.`,
                });
                return;
            }
        }
        const result = await syncPagarGuruAttendance({
            date,
            fromDate,
            endDate,
            actorUserId: req.user.userId,
            branch: getRequestBranch(req),
        });
        res.json(result);
    }
    catch (err) {
        console.error("[PagarGuru Sync Error]", err);
        const status = Number(err?.status || err?.statusCode) || 502;
        res.status(status).json({
            error: err instanceof Error ? err.message : "PagarGuru sync failed",
        });
    }
});

router.get("/daily-cron", asyncHandler(async (req, res) => {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.authorization || "";
    const isBearerValid = Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;
    if (cronSecret && !isBearerValid) {
        res.status(401).json({ error: "Unauthorized cron trigger" });
        return;
    }
    if (!cronSecret && process.env.NODE_ENV === "production" && !req.headers["x-vercel-cron"]) {
        res.status(401).json({ error: "Unauthorized cron trigger" });
        return;
    }
    if (!getApiKey()) {
        res.json({ ok: true, skipped: true, reason: "PAGARGURU_API_KEY not set" });
        return;
    }
    const result = await syncPagarGuruAttendance();
    res.json(result);
}));

// Real-time PagarGuru On-Punch Webhook
router.post("/webhook", asyncHandler(async (req, res) => {
    const webhookSecret = process.env.PAGARGURU_WEBHOOK_SECRET;
    if (webhookSecret) {
        const provided = String(req.headers["x-webhook-secret"] || "").trim() ||
            String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
        if (provided !== webhookSecret) {
            res.status(401).json({ error: "Invalid webhook secret" });
            return;
        }
    }
    const logs = Array.isArray(req.body?.data) ? req.body.data : [];
    if (!logs.length) {
        res.json({ status: 1, message: "No logs in payload" });
        return;
    }
    await connectDB();
    const mappedLogs = [];
    const monthsSet = new Set();
    for (const raw of logs) {
        const mapped = mapPagarGuruLog(raw);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(mapped.date))
            continue;
        monthsSet.add(mapped.date.slice(0, 7));
        mappedLogs.push({ raw, mapped });
    }
    const months = Array.from(monthsSet);
    const [employees, lockedMonthsDocs, lockedSet] = await Promise.all([
        Employee.find({ deletedAt: null, status: "ACTIVE" })
            .select("_id employeeCode")
            .lean(),
        months.length ? AttendanceLock.find({ month: { $in: months }, isLocked: true }).select("month").lean() : [],
        months.length ? getLockedEmployeeIdsForMonths(months) : new Set(),
    ]);
    const lockedMonthSet = new Set(lockedMonthsDocs.map((d) => d.month));
    const codeMap = new Map();
    for (const e of employees) {
        const c = String(e.employeeCode || "").toUpperCase().trim();
        if (c)
            codeMap.set(c, e);
        const num = c.replace(/\D/g, "");
        if (num)
            codeMap.set(String(Number(num)), e);
    }

    const empIdsForHook = employees.map((e) => e._id);
    const existingDates = Array.from(new Set(mappedLogs.map((x) => x.mapped.date)));
    const existingWfhDocs = empIdsForHook.length && existingDates.length
        ? await Attendance.find({
            employeeId: { $in: empIdsForHook },
            date: { $in: existingDates },
            "wfhCheckIn.punchedAt": { $ne: null },
        }).select("employeeId date").lean()
        : [];
    const wfhPunchSet = new Set(existingWfhDocs.map((d) => `${String(d.employeeId)}:${d.date}`));

    const ops = [];
    let skippedLocked = 0;
    for (const { raw, mapped } of mappedLogs) {
        const pgCode = String(raw.fempl_code || "").toUpperCase().trim();
        const pgDigits = pgCode.replace(/\D/g, "");
        const emp = (pgCode && codeMap.get(pgCode)) || (pgDigits && codeMap.get(String(Number(pgDigits))));
        if (!emp)
            continue;
        if (wfhPunchSet.has(`${String(emp._id)}:${mapped.date}`))
            continue;
        const month = mapped.date.slice(0, 7);
        if (lockedMonthSet.has(month) || lockedSet.has(`${String(emp._id)}:${month}`)) {
            skippedLocked++;
            continue;
        }
        ops.push({
            updateOne: {
                filter: { employeeId: emp._id, date: mapped.date },
                update: {
                    $set: {
                        employeeId: emp._id,
                        date: mapped.date,
                        month,
                        status: mapped.status,
                        inTime: mapped.inTime,
                        outTime: mapped.outTime,
                        lateMark: mapped.lateMark,
                        earlyGoing: mapped.earlyGoing,
                        remarks: "Synced from PagarGuru Webhook",
                    },
                },
                upsert: true,
            },
        });
    }
    if (ops.length > 0) {
        await Attendance.bulkWrite(ops, { ordered: false });
    }
    res.json({ status: 1, message: "Synced", synced: ops.length, skippedLocked });
}));

module.exports = router;
