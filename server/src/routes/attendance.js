"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.holidaysRouter = exports.leavesRouter = exports.attendanceRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const Attendance_1 = require("../models/Attendance");
const Employee_1 = require("../models/Employee");
const Holiday_1 = require("../models/Holiday");
const Leave_1 = require("../models/Leave");
const Settings_1 = require("../models/Settings");
const utils_1 = require("../lib/utils");
const audit_1 = require("../lib/audit");
exports.attendanceRouter = (0, express_1.Router)();
exports.leavesRouter = (0, express_1.Router)();
exports.holidaysRouter = (0, express_1.Router)();
// --- ATTENDANCE ---
exports.attendanceRouter.get("/", (0, auth_1.requireRole)(["ADMIN", "HR", "EMPLOYEE"]), async (req, res) => {
    const date = String(req.query.date || "");
    const month = String(req.query.month || (date ? date.slice(0, 7) : ""));
    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
        res.status(400).json({ error: "Valid month (YYYY-MM) or date required" });
        return;
    }
    await (0, db_1.connectDB)();
    const empFilter = { deletedAt: null, status: "ACTIVE" };
    if (req.user.role === "EMPLOYEE") {
        if (!req.user.employeeId) {
            res.json({ records: [], employees: [], isLocked: false });
            return;
        }
        empFilter._id = req.user.employeeId;
    }
    const attFilter = date ? { date } : { month };
    if (req.user.role === "EMPLOYEE" && req.user.employeeId) {
        attFilter.employeeId = req.user.employeeId;
    }
    const [employees, records, lockDoc, holidays] = await Promise.all([
        Employee_1.Employee.find(empFilter)
            .select("employeeCode personal.fullName employment.department employment.designation")
            .sort({ employeeCode: 1 })
            .lean(),
        Attendance_1.Attendance.find(attFilter).lean(),
        Attendance_1.AttendanceLock.findOne({ month }).lean(),
        Holiday_1.Holiday.find({ date: { $regex: `^${month}` } }).lean(),
    ]);
    res.json({
        employees,
        records,
        isLocked: Boolean(lockDoc?.isLocked),
        lockInfo: lockDoc || null,
        holidays,
    });
});
exports.attendanceRouter.post("/", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const parsed = zod_1.z
        .object({
        employeeId: zod_1.z.string().min(1),
        date: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        status: zod_1.z.enum([
            "PRESENT",
            "ABSENT",
            "HALF_DAY",
            "PAID_LEAVE",
            "UNPAID_LEAVE",
            "WEEKLY_OFF",
            "HOLIDAY",
            "WFH",
        ]),
        inTime: zod_1.z.string().optional(),
        outTime: zod_1.z.string().optional(),
        overtimeHours: zod_1.z.number().min(0).max(24).optional().default(0),
        lateMark: zod_1.z.boolean().optional().default(false),
        remarks: zod_1.z.string().optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid attendance payload" });
        return;
    }
    const { employeeId, date, status, lateMark, remarks } = parsed.data;
    const today = (0, utils_1.getTodayDate)();
    if (req.user.role === "HR" && date !== today) {
        res.status(403).json({
            error: `HR can only fill or edit today's attendance (${today}). Past and future dates are locked.`,
        });
        return;
    }
    const month = date.slice(0, 7);
    await (0, db_1.connectDB)();
    const lockDoc = await Attendance_1.AttendanceLock.findOne({ month }).lean();
    if (lockDoc?.isLocked) {
        res.status(423).json({
            error: `Attendance for ${month} is locked. Only Admin can unlock it.`,
        });
        return;
    }
    const record = await Attendance_1.Attendance.findOneAndUpdate({ employeeId, date }, {
        $set: {
            month,
            status,
            inTime: "",
            outTime: "",
            overtimeHours: 0,
            lateMark,
            remarks: remarks || "",
            updatedBy: req.user.userId,
        },
    }, { upsert: true, new: true });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "ATTENDANCE_MARKED",
        entityType: "Attendance",
        entityId: `${employeeId}:${date}`,
        details: { status, lateMark },
    });
    res.json({ record });
});
exports.attendanceRouter.post("/bulk", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const parsed = zod_1.z
        .object({
        action: zod_1.z.enum(["MARK_ALL_PRESENT", "COPY_YESTERDAY", "BULK_SET"]),
        date: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        status: zod_1.z
            .enum([
            "PRESENT",
            "ABSENT",
            "HALF_DAY",
            "PAID_LEAVE",
            "UNPAID_LEAVE",
            "WEEKLY_OFF",
            "HOLIDAY",
            "WFH",
        ])
            .optional(),
        employeeIds: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid bulk request" });
        return;
    }
    const { action, date, status, employeeIds } = parsed.data;
    const today = (0, utils_1.getTodayDate)();
    if (req.user.role === "HR" && date !== today) {
        res.status(403).json({
            error: `HR can only bulk-update today's attendance (${today}).`,
        });
        return;
    }
    const month = date.slice(0, 7);
    await (0, db_1.connectDB)();
    const lockDoc = await Attendance_1.AttendanceLock.findOne({ month }).lean();
    if (lockDoc?.isLocked) {
        res.status(423).json({ error: `Attendance for ${month} is locked.` });
        return;
    }
    if (action === "COPY_YESTERDAY") {
        const dt = new Date(date + "T00:00:00Z");
        dt.setUTCDate(dt.getUTCDate() - 1);
        const yesterday = dt.toISOString().slice(0, 10);
        const prevRecords = await Attendance_1.Attendance.find({ date: yesterday }).lean();
        if (!prevRecords.length) {
            res.status(404).json({ error: `No attendance found for ${yesterday}` });
            return;
        }
        const ops = prevRecords.map((r) => ({
            updateOne: {
                filter: { employeeId: r.employeeId, date },
                update: {
                    $set: {
                        month,
                        status: r.status,
                        inTime: "",
                        outTime: "",
                        overtimeHours: 0,
                        lateMark: false,
                        updatedBy: req.user.userId,
                    },
                },
                upsert: true,
            },
        }));
        await Attendance_1.Attendance.bulkWrite(ops);
        res.json({ ok: true, count: ops.length });
        return;
    }
    const targetStatus = action === "MARK_ALL_PRESENT" ? "PRESENT" : status || "PRESENT";
    const empFilter = { deletedAt: null, status: "ACTIVE" };
    if (employeeIds?.length)
        empFilter._id = { $in: employeeIds };
    const employees = await Employee_1.Employee.find(empFilter).select("_id").lean();
    const ops = employees.map((e) => ({
        updateOne: {
            filter: { employeeId: e._id, date },
            update: {
                $set: {
                    month,
                    status: targetStatus,
                    inTime: "",
                    outTime: "",
                    overtimeHours: 0,
                    updatedBy: req.user.userId,
                },
            },
            upsert: true,
        },
    }));
    if (ops.length)
        await Attendance_1.Attendance.bulkWrite(ops);
    res.json({ ok: true, count: ops.length });
});
exports.attendanceRouter.post("/lock", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const parsed = zod_1.z
        .object({
        month: zod_1.z.string().regex(/^\d{4}-\d{2}$/),
        lock: zod_1.z.boolean(),
        reason: zod_1.z.string().optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid request" });
        return;
    }
    const { month, lock, reason } = parsed.data;
    if (!lock && req.user.role !== "ADMIN") {
        res
            .status(403)
            .json({ error: "Only Admin can unlock attendance for a month" });
        return;
    }
    if (!lock && !reason?.trim()) {
        res.status(400).json({ error: "Reason is required to unlock attendance" });
        return;
    }
    await (0, db_1.connectDB)();
    const update = lock
        ? { isLocked: true, lockedBy: req.user.userId, lockedAt: new Date() }
        : {
            isLocked: false,
            unlockedBy: req.user.userId,
            unlockedAt: new Date(),
            unlockReason: reason,
        };
    const doc = await Attendance_1.AttendanceLock.findOneAndUpdate({ month }, { $set: update }, { upsert: true, new: true });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: lock ? "ATTENDANCE_MONTH_LOCKED" : "ATTENDANCE_MONTH_UNLOCKED",
        entityType: "AttendanceLock",
        entityId: month,
        details: { reason },
    });
    res.json({ lock: doc });
});
exports.attendanceRouter.get("/export", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const month = String(req.query.month || "");
    if (!/^\d{4}-\d{2}$/.test(month)) {
        res.status(400).json({ error: "Valid month (YYYY-MM) required" });
        return;
    }
    await (0, db_1.connectDB)();
    const [employees, records] = await Promise.all([
        Employee_1.Employee.find({ deletedAt: null }).select("employeeCode personal.fullName").lean(),
        Attendance_1.Attendance.find({ month }).sort({ date: 1 }).lean(),
    ]);
    const empMap = new Map(employees.map((e) => [String(e._id), e]));
    const rows = [
        ["EmployeeCode", "EmployeeName", "Date", "Status", "LateMark"].join(","),
    ];
    for (const r of records) {
        const emp = empMap.get(String(r.employeeId));
        if (!emp)
            continue;
        rows.push([
            emp.employeeCode,
            `"${emp.personal.fullName.replace(/"/g, '""')}"`,
            r.date,
            r.status,
            r.lateMark ? "YES" : "NO",
        ].join(","));
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="attendance-${month}.csv"`);
    res.send(rows.join("\n"));
});
const VALID_STATUSES = new Set([
    "PRESENT",
    "ABSENT",
    "HALF_DAY",
    "PAID_LEAVE",
    "UNPAID_LEAVE",
    "WEEKLY_OFF",
    "HOLIDAY",
    "WFH",
]);
exports.attendanceRouter.post("/import", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const parsed = zod_1.z.object({ csvText: zod_1.z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "CSV text is required" });
        return;
    }
    await (0, db_1.connectDB)();
    const employees = await Employee_1.Employee.find({ deletedAt: null })
        .select("_id employeeCode")
        .lean();
    const codeMap = new Map(employees.map((e) => [e.employeeCode.toUpperCase(), e._id]));
    const lines = parsed.data.csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    if (lines.length < 2) {
        res
            .status(400)
            .json({ error: "CSV must have header and at least one data row" });
        return;
    }
    const locks = await Attendance_1.AttendanceLock.find({ isLocked: true }).lean();
    const lockedMonths = new Set(locks.map((l) => l.month));
    const ops = [];
    const errors = [];
    for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
        const empCode = cols[0];
        const isShort = /^\d{4}-\d{2}-\d{2}$/.test(cols[1]);
        const actualDate = isShort ? cols[1] : cols[2];
        const actualStatus = (isShort ? cols[2] : cols[3])?.toUpperCase();
        const empId = codeMap.get((empCode || "").toUpperCase());
        if (!empId) {
            errors.push(`Row ${i + 1}: Unknown employee code ${empCode}`);
            continue;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(actualDate || "")) {
            errors.push(`Row ${i + 1}: Invalid date`);
            continue;
        }
        if (!VALID_STATUSES.has(actualStatus)) {
            errors.push(`Row ${i + 1}: Invalid status`);
            continue;
        }
        const month = actualDate.slice(0, 7);
        if (req.user.role === "HR" && actualDate !== (0, utils_1.getTodayDate)()) {
            errors.push(`Row ${i + 1}: HR can only import today's attendance (${(0, utils_1.getTodayDate)()})`);
            continue;
        }
        if (lockedMonths.has(month)) {
            errors.push(`Row ${i + 1}: Month ${month} is locked`);
            continue;
        }
        ops.push({
            updateOne: {
                filter: { employeeId: empId, date: actualDate },
                update: {
                    $set: {
                        month,
                        status: actualStatus,
                        updatedBy: req.user.userId,
                    },
                },
                upsert: true,
            },
        });
    }
    if (ops.length)
        await Attendance_1.Attendance.bulkWrite(ops);
    res.json({ imported: ops.length, errors });
});
// --- LEAVES ---
exports.leavesRouter.get("/", (0, auth_1.requireRole)(["ADMIN", "HR", "EMPLOYEE"]), async (req, res) => {
    await (0, db_1.connectDB)();
    const filter = {};
    if (req.user.role === "EMPLOYEE") {
        if (!req.user.employeeId) {
            res.json({ leaves: [] });
            return;
        }
        filter.employeeId = req.user.employeeId;
    }
    const leaves = await Leave_1.Leave.find(filter)
        .populate("employeeId", "employeeCode personal.fullName employment.department leaveBalances")
        .sort({ createdAt: -1 })
        .lean();
    res.json({ leaves });
});
exports.leavesRouter.post("/", (0, auth_1.requireRole)(["ADMIN", "HR", "EMPLOYEE"]), async (req, res) => {
    const parsed = zod_1.z
        .object({
        employeeId: zod_1.z.string().optional(),
        leaveType: zod_1.z.enum(["CASUAL", "SICK", "EARNED", "UNPAID"]),
        fromDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        toDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        days: zod_1.z.number().min(0.5),
        reason: zod_1.z.string().min(3),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid leave application" });
        return;
    }
    const targetEmpId = req.user.role === "EMPLOYEE"
        ? req.user.employeeId
        : parsed.data.employeeId;
    if (!targetEmpId) {
        res.status(400).json({ error: "Employee is required" });
        return;
    }
    await (0, db_1.connectDB)();
    const created = await Leave_1.Leave.create({
        employeeId: targetEmpId,
        leaveType: parsed.data.leaveType,
        fromDate: parsed.data.fromDate,
        toDate: parsed.data.toDate,
        days: parsed.data.days,
        reason: parsed.data.reason,
        status: "PENDING",
    });
    res.status(201).json({ leave: created });
});
exports.leavesRouter.patch("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const parsed = zod_1.z
        .object({
        status: zod_1.z.enum(["APPROVED", "REJECTED"]),
        remarks: zod_1.z.string().optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid request" });
        return;
    }
    await (0, db_1.connectDB)();
    const leave = await Leave_1.Leave.findById(req.params.id);
    if (!leave || leave.status !== "PENDING") {
        res.status(400).json({ error: "Leave not found or already processed" });
        return;
    }
    leave.status = parsed.data.status;
    leave.remarks = parsed.data.remarks || "";
    leave.reviewedBy = req.user.userId;
    leave.reviewedAt = new Date();
    await leave.save();
    if (parsed.data.status === "APPROVED") {
        const emp = await Employee_1.Employee.findById(leave.employeeId);
        if (emp && leave.leaveType !== "UNPAID") {
            const key = leave.leaveType === "CASUAL"
                ? "casual"
                : leave.leaveType === "SICK"
                    ? "sick"
                    : "earned";
            emp.leaveBalances[key] = Math.max(0, (emp.leaveBalances[key] || 0) - leave.days);
            await emp.save();
        }
        const attStatus = leave.leaveType === "UNPAID" ? "UNPAID_LEAVE" : "PAID_LEAVE";
        const start = new Date(leave.fromDate + "T00:00:00Z");
        const end = new Date(leave.toDate + "T00:00:00Z");
        for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
            const dateStr = d.toISOString().slice(0, 10);
            const month = dateStr.slice(0, 7);
            const locked = await Attendance_1.AttendanceLock.findOne({ month, isLocked: true }).lean();
            if (!locked) {
                await Attendance_1.Attendance.findOneAndUpdate({ employeeId: leave.employeeId, date: dateStr }, {
                    $set: {
                        month,
                        status: leave.days === 0.5 ? "HALF_DAY" : attStatus,
                        remarks: `Leave (${leave.leaveType})`,
                        updatedBy: req.user.userId,
                    },
                }, { upsert: true });
            }
        }
    }
    res.json({ leave });
});
// --- HOLIDAYS ---
exports.holidaysRouter.get("/", auth_1.requireAuth, async (req, res) => {
    const year = Number(req.query.year || new Date().getFullYear());
    await (0, db_1.connectDB)();
    const holidays = await Holiday_1.Holiday.find({ year }).sort({ date: 1 }).lean();
    res.json({ holidays });
});
exports.holidaysRouter.post("/", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const parsed = zod_1.z
        .object({
        date: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        name: zod_1.z.string().min(2),
        isOptional: zod_1.z.boolean().optional().default(false),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid holiday" });
        return;
    }
    await (0, db_1.connectDB)();
    const year = Number(parsed.data.date.slice(0, 4));
    const holiday = await Holiday_1.Holiday.findOneAndUpdate({ date: parsed.data.date }, { $set: { name: parsed.data.name, year, isOptional: parsed.data.isOptional } }, { upsert: true, new: true });
    res.status(201).json({ holiday });
});
exports.holidaysRouter.delete("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    await (0, db_1.connectDB)();
    await Holiday_1.Holiday.deleteOne({ _id: req.params.id });
    res.json({ ok: true });
});
