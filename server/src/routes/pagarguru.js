"use strict";

const express = require("express");
const { connectDB } = require("../lib/db");
const { requireRole } = require("../lib/auth");
const { asyncHandler } = require("../lib/route-utils");
const { Employee } = require("../models/Employee");
const { Attendance } = require("../models/Attendance");
const { getApiKey, mapPagarGuruLog, syncPagarGuruAttendance } = require("../lib/pagarguru");

const router = express.Router();

router.get("/status", requireRole(["ADMIN", "HR"]), (_req, res) => {
    res.json({ configured: Boolean(getApiKey()) });
});

router.post("/sync", requireRole(["ADMIN", "HR"]), async (req, res) => {
    try {
        const { date, fromDate, endDate } = req.body || {};
        const result = await syncPagarGuruAttendance({
            date,
            fromDate,
            endDate,
            actorUserId: req.user.userId,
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
    const authHeader = req.headers.authorization;
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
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
    const logs = Array.isArray(req.body?.data) ? req.body.data : [];
    if (!logs.length) {
        res.json({ status: 1, message: "No logs in payload" });
        return;
    }
    await connectDB();
    const employees = await Employee.find({ deletedAt: null, status: "ACTIVE" })
        .select("_id employeeCode")
        .lean();
    const codeMap = new Map();
    for (const e of employees) {
        const c = String(e.employeeCode || "").toUpperCase().trim();
        if (c)
            codeMap.set(c, e);
        const num = c.replace(/\D/g, "");
        if (num)
            codeMap.set(String(Number(num)), e);
    }

    const ops = [];
    for (const raw of logs) {
        const mapped = mapPagarGuruLog(raw);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(mapped.date))
            continue;
        const pgCode = String(raw.fempl_code || "").toUpperCase().trim();
        const pgDigits = pgCode.replace(/\D/g, "");
        const emp = (pgCode && codeMap.get(pgCode)) || (pgDigits && codeMap.get(String(Number(pgDigits))));
        if (!emp)
            continue;
        ops.push({
            updateOne: {
                filter: { employeeId: emp._id, date: mapped.date },
                update: {
                    $set: {
                        employeeId: emp._id,
                        date: mapped.date,
                        month: mapped.date.slice(0, 7),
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
    res.json({ status: 1, message: "Synced", synced: ops.length });
}));

module.exports = router;
