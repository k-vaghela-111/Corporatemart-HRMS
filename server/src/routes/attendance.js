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
const PayrollRun_1 = require("../models/PayrollRun");
const PayrollItem_1 = require("../models/PayrollItem");
const Settings_1 = require("../models/Settings");
const utils_1 = require("../lib/utils");
const audit_1 = require("../lib/audit");
const notify_1 = require("../lib/notify");
const mail_1 = require("../lib/mail");
const sunday_attendance_1 = require("../lib/sunday-attendance");
const birthday_wishes_1 = require("../lib/birthday-wishes");
const onboarding_welcome_1 = require("../lib/onboarding-welcome");
const storage_1 = require("../lib/storage");
const route_utils_1 = require("../lib/route-utils");
const email_template_1 = require("../lib/email-template");
const pagarguru_1 = require("../lib/pagarguru");
const branch_1 = require("../lib/branch");
async function getLockedEmployeeSet(month) {
    const nonDraftRuns = await PayrollRun_1.PayrollRun.find({
        month,
        status: { $ne: "HR_DRAFT" },
        deletedAt: null,
    }).select("_id").lean();
    if (!nonDraftRuns.length)
        return new Set();
    const items = await PayrollItem_1.PayrollItem.find({
        runId: { $in: nonDraftRuns.map((r) => r._id) },
        deletedAt: null,
        attendanceLocked: { $ne: false },
        $or: [
            { attendanceUnlockedReason: { $exists: false } },
            { attendanceUnlockedReason: "" },
        ],
    }).select("employeeId").lean();
    return new Set(items.map((i) => String(i.employeeId)));
}
exports.attendanceRouter = (0, express_1.Router)();
exports.leavesRouter = (0, express_1.Router)();
exports.holidaysRouter = (0, express_1.Router)();
exports.attendanceRouter.all("/sunday-auto-fill", async (req, res) => {
    if (req.method !== "GET" && req.method !== "POST") {
        res.status(405).json({ error: "Method not allowed" });
        return;
    }
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.authorization || "";
    const isVercelCron = Boolean(req.headers["x-vercel-cron"]) ||
        (Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`);
    if (!isVercelCron) {
        const user = (0, auth_1.getOptionalUser)(req);
        if (!user || !["ADMIN", "HR"].includes(user.role)) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }
    }
    const forceRun = Boolean(req.query.force === "1" || req.body?.force);
    const [result, birthdayResult, onboardingDispatchResult] = await Promise.all([
        (0, sunday_attendance_1.ensureSundayAttendanceAutoFilled)({ force: forceRun }),
        (0, birthday_wishes_1.processBirthdayWishes)({ force: forceRun }),
        (0, onboarding_welcome_1.processScheduledOnboardingDispatches)({ force: forceRun }),
    ]);
    res.json({ ok: true, ...result, birthdayResult, onboardingDispatchResult });
});
// --- ATTENDANCE ---
exports.attendanceRouter.get("/", (0, auth_1.requireRole)(["ADMIN", "HR", "EMPLOYEE"]), async (req, res) => {
    const date = String(req.query.date || "");
    const month = String(req.query.month || (date ? date.slice(0, 7) : ""));
    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
        res.status(400).json({ error: "Valid month (YYYY-MM) or date required" });
        return;
    }
    await (0, db_1.connectDB)();
    await (0, sunday_attendance_1.ensureSundayAttendanceAutoFilled)().catch(() => null);
    const empFilter = { deletedAt: null, status: "ACTIVE" };
    const branch = (0, branch_1.getRequestBranch)(req);
    let finalEmpFilter = empFilter;
    if (req.user.role === "EMPLOYEE") {
        if (!req.user.employeeId) {
            res.json({ records: [], employees: [], isLocked: false });
            return;
        }
        empFilter._id = req.user.employeeId;
    }
    else {
        finalEmpFilter = (0, branch_1.mergeBranchFilter)(empFilter, branch);
    }
    const employees = await Employee_1.Employee.find(finalEmpFilter)
        .select("employeeCode personal.fullName employment.department employment.designation branch")
        .sort({ employeeCode: 1 })
        .lean();
    const empIds = employees.map((e) => e._id);
    const attFilter = date ? { date } : { month };
    if (req.user.role === "EMPLOYEE" && req.user.employeeId) {
        attFilter.employeeId = req.user.employeeId;
    }
    else {
        attFilter.employeeId = { $in: empIds };
    }
    const [records, lockDoc, holidays, nonDraftRuns, lockedItems] = await Promise.all([
        empIds.length
            ? Attendance_1.Attendance.find(attFilter)
                .select("employeeId date month status inTime outTime overtimeHours lateMark earlyGoing remarks")
                .lean()
            : [],
        Attendance_1.AttendanceLock.findOne({ month }).lean(),
        Holiday_1.Holiday.find({ date: { $regex: `^${month}` } }).select("date name isOptional").lean(),
        PayrollRun_1.PayrollRun.find({ month, status: { $ne: "HR_DRAFT" }, deletedAt: null }).select("_id").lean(),
        PayrollItem_1.PayrollItem.find({
            month,
            deletedAt: null,
            attendanceLocked: { $ne: false },
            $or: [
                { attendanceUnlockedReason: { $exists: false } },
                { attendanceUnlockedReason: "" },
            ],
        }).select("runId employeeId").lean(),
    ]);
    const nonDraftIdSet = new Set(nonDraftRuns.map((r) => String(r._id)));
    const lockedSet = new Set(lockedItems.filter((i) => nonDraftIdSet.has(String(i.runId))).map((i) => String(i.employeeId)));
    res.json({
        employees,
        records,
        isLocked: Boolean(lockDoc?.isLocked),
        lockedEmployeeIds: Array.from(lockedSet),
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
        earlyGoing: zod_1.z.boolean().optional(),
        remarks: zod_1.z.string().optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid attendance payload" });
        return;
    }
    const { employeeId, date, status, lateMark, earlyGoing, inTime, outTime, remarks } = parsed.data;
    const today = (0, utils_1.getTodayDate)();
    if (req.user.role === "HR" && date !== today) {
        res.status(403).json({
            error: `HR can only fill or edit today's attendance (${today}). Past and future dates are locked.`,
        });
        return;
    }
    const month = date.slice(0, 7);
    await (0, db_1.connectDB)();
    const [lockDoc, lockedSet, existingRec] = await Promise.all([
        Attendance_1.AttendanceLock.findOne({ month }).lean(),
        getLockedEmployeeSet(month),
        Attendance_1.Attendance.findOne({ employeeId, date }).lean(),
    ]);
    if (lockDoc?.isLocked) {
        res.status(423).json({
            error: `Attendance for ${month} is locked. Only Admin can unlock it.`,
        });
        return;
    }
    if (lockedSet.has(String(employeeId))) {
        res.status(423).json({
            error: `Attendance for this employee in ${month} is locked (payroll already sent to Accounts). Only Admin can unlock this employee.`,
        });
        return;
    }
    // In-time and out-time are read-only from PagarGuru sync / webhook
    const finalInTime = existingRec?.inTime || "";
    const finalOutTime = existingRec?.outTime || "";
    const computedLate = Boolean(lateMark);
    const computedEarly = earlyGoing !== undefined
        ? Boolean(earlyGoing)
        : Boolean(existingRec?.earlyGoing);
    const record = await Attendance_1.Attendance.findOneAndUpdate({ employeeId, date }, {
        $set: {
            month,
            status,
            inTime: finalInTime,
            outTime: finalOutTime,
            overtimeHours: 0,
            lateMark: computedLate,
            earlyGoing: computedEarly,
            remarks: remarks !== undefined ? remarks : (existingRec?.remarks || ""),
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
function analyzeAttendanceRecord(rec) {
    const lateComing = Boolean(rec.lateMark);
    const earlyGoing = Boolean(rec.earlyGoing);
    return {
        lateComing,
        earlyGoing,
    };
}
exports.attendanceRouter.get("/bdm-report", (0, auth_1.requireRole)(["ADMIN", "EMPLOYEE"]), async (req, res) => {
    const month = String(req.query.month || (0, utils_1.getCurrentMonth)());
    if (!/^\d{4}-\d{2}$/.test(month)) {
        res.status(400).json({ error: "Valid month (YYYY-MM) required" });
        return;
    }
    const department = String(req.query.department || "ALL");
    const targetEmpId = String(req.query.employeeId || "");
    const search = String(req.query.search || "").trim().toLowerCase();
    await (0, db_1.connectDB)();
    await (0, sunday_attendance_1.ensureSundayAttendanceAutoFilled)().catch(() => null);
    const empFilter = { deletedAt: null, status: "ACTIVE" };
    const branch = (0, branch_1.getRequestBranch)(req);
    let finalEmpFilter = empFilter;
    if (req.user.role === "EMPLOYEE") {
        if (!req.user.employeeId) {
            res.json({ month, employees: [], summary: null, dailyLogs: [], todayRecord: null });
            return;
        }
        empFilter._id = req.user.employeeId;
    }
    else {
        if (department && department !== "ALL")
            empFilter["employment.department"] = department;
        if (targetEmpId)
            empFilter._id = targetEmpId;
        finalEmpFilter = (0, branch_1.mergeBranchFilter)(empFilter, branch);
    }
    const employees = await Employee_1.Employee.find(finalEmpFilter)
        .select("employeeCode personal.fullName personal.email personal.profilePhotoKey employment.department employment.designation employment.dateOfJoining leaveBalances")
        .sort({ employeeCode: 1 })
        .lean();
    const filteredEmps = search
        ? employees.filter((e) => `${e.employeeCode} ${e.personal?.fullName} ${e.employment?.department || ""}`.toLowerCase().includes(search))
        : employees;
    const empIds = filteredEmps.map((e) => e._id);
    const today = (0, utils_1.getTodayDate)();
    const [records, leaves] = await Promise.all([
        empIds.length
            ? Attendance_1.Attendance.find({ month, employeeId: { $in: empIds } })
                .select("employeeId date status inTime outTime lateMark earlyGoing remarks")
                .sort({ date: -1 })
                .lean()
            : [],
        empIds.length
            ? Leave_1.Leave.find({ employeeId: { $in: empIds } })
                .select("employeeId status")
                .lean()
            : [],
    ]);
    const empMap = new Map(filteredEmps.map((e) => [String(e._id), e]));
    const recByEmp = new Map();
    for (const r of records) {
        const k = String(r.employeeId);
        if (!recByEmp.has(k))
            recByEmp.set(k, []);
        recByEmp.get(k).push(r);
    }
    const leavesByEmp = new Map();
    for (const l of leaves) {
        const k = String(l.employeeId);
        if (!leavesByEmp.has(k))
            leavesByEmp.set(k, []);
        leavesByEmp.get(k).push(l);
    }
    const rows = await Promise.all(filteredEmps.map(async (emp) => {
        const empRecs = recByEmp.get(String(emp._id)) || [];
        const empLeaves = leavesByEmp.get(String(emp._id)) || [];
        let presentDays = 0;
        let wfhDays = 0;
        let halfDays = 0;
        let paidLeaveDays = 0;
        let unpaidLeaveDays = 0;
        let absentDays = 0;
        let lateComingCount = 0;
        let earlyGoingCount = 0;
        for (const r of empRecs) {
            if (r.status === "PRESENT")
                presentDays++;
            else if (r.status === "WFH")
                wfhDays++;
            else if (r.status === "HALF_DAY")
                halfDays++;
            else if (r.status === "PAID_LEAVE")
                paidLeaveDays++;
            else if (r.status === "UNPAID_LEAVE")
                unpaidLeaveDays++;
            else if (r.status === "ABSENT")
                absentDays++;
            const flags = analyzeAttendanceRecord(r);
            if (flags.lateComing)
                lateComingCount++;
            if (flags.earlyGoing)
                earlyGoingCount++;
        }
        const pendingLeaves = empLeaves.filter((l) => l.status === "PENDING").length;
        const approvedLeaves = empLeaves.filter((l) => l.status === "APPROVED").length;
        let profilePhotoUrl = "";
        if (filteredEmps.length === 1 && emp.personal?.profilePhotoKey) {
            try {
                profilePhotoUrl = await storage_1.storageService.getSignedReadUrl(emp.personal.profilePhotoKey);
            }
            catch {
                profilePhotoUrl = "";
            }
        }
        return {
            employeeId: String(emp._id),
            employeeCode: emp.employeeCode,
            fullName: emp.personal?.fullName || "",
            email: emp.personal?.email || "",
            profilePhotoUrl,
            department: emp.employment?.department || "",
            designation: emp.employment?.designation || "",
            dateOfJoining: emp.employment?.dateOfJoining || "",
            leaveBalances: emp.leaveBalances || { casual: 6, sick: 6, earned: 12 },
            presentDays,
            wfhDays,
            halfDays,
            paidLeaveDays,
            unpaidLeaveDays,
            leaveDays: paidLeaveDays + unpaidLeaveDays,
            absentDays,
            lateComingCount,
            earlyGoingCount,
            pendingLeaves,
            approvedLeaves,
        };
    }));
    const dailyLogs = records.map((r) => {
        const emp = empMap.get(String(r.employeeId));
        const flags = analyzeAttendanceRecord(r);
        return {
            _id: String(r._id),
            employeeId: String(r.employeeId),
            employeeCode: emp?.employeeCode || "",
            employeeName: emp?.personal?.fullName || "",
            department: emp?.employment?.department || "",
            date: r.date,
            status: r.status,
            inTime: r.inTime || "",
            outTime: r.outTime || "",
            totalHours: (0, pagarguru_1.formatTotalHours)(r.inTime, r.outTime),
            remarks: r.remarks || "",
            ...flags,
        };
    });
    res.json({
        month,
        today,
        rows,
        dailyLogs,
    });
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
    const [lockDoc, lockedSet] = await Promise.all([
        Attendance_1.AttendanceLock.findOne({ month }).lean(),
        getLockedEmployeeSet(month),
    ]);
    if (lockDoc?.isLocked) {
        res.status(423).json({ error: `Attendance for ${month} is locked.` });
        return;
    }
    const branch = (0, branch_1.getRequestBranch)(req);
    if (action === "COPY_YESTERDAY") {
        const dt = new Date(date + "T00:00:00Z");
        dt.setUTCDate(dt.getUTCDate() - 1);
        const yesterday = dt.toISOString().slice(0, 10);
        const [activeEmps, prevRecords] = await Promise.all([
            Employee_1.Employee.find((0, branch_1.mergeBranchFilter)({ deletedAt: null, status: "ACTIVE" }, branch)).select("_id").lean(),
            Attendance_1.Attendance.find({ date: yesterday }).lean(),
        ]);
        const activeEmpSet = new Set(activeEmps.map((e) => String(e._id)));
        const activePrevRecords = prevRecords.filter((r) => activeEmpSet.has(String(r.employeeId)));
        const eligibleRecords = activePrevRecords.filter((r) => !lockedSet.has(String(r.employeeId)));
        if (!eligibleRecords.length) {
            res.status(404).json({ error: `No eligible unlocked attendance found for ${yesterday}` });
            return;
        }
        const ops = eligibleRecords.map((r) => ({
            updateOne: {
                filter: { employeeId: r.employeeId, date },
                update: {
                    $set: {
                        month,
                        status: r.status,
                        lateMark: false,
                        updatedBy: req.user.userId,
                    },
                    $setOnInsert: {
                        inTime: "",
                        outTime: "",
                        overtimeHours: 0,
                    },
                },
                upsert: true,
            },
        }));
        await Attendance_1.Attendance.bulkWrite(ops);
        await (0, audit_1.recordAuditLog)({
            actor: req.user,
            action: "ATTENDANCE_BULK_COPY_YESTERDAY",
            entityType: "Attendance",
            entityId: date,
            details: { fromDate: yesterday, count: ops.length },
        });
        res.json({ ok: true, count: ops.length, skippedLocked: activePrevRecords.length - eligibleRecords.length });
        return;
    }
    const targetStatus = action === "MARK_ALL_PRESENT" ? "PRESENT" : status || "PRESENT";
    const empFilter = { deletedAt: null, status: "ACTIVE" };
    if (employeeIds?.length)
        empFilter._id = { $in: employeeIds };
    const allEmployees = await Employee_1.Employee.find((0, branch_1.mergeBranchFilter)(empFilter, branch)).select("_id").lean();
    const employees = allEmployees.filter((e) => !lockedSet.has(String(e._id)));
    const skippedLocked = allEmployees.length - employees.length;
    const ops = employees.map((e) => ({
        updateOne: {
            filter: { employeeId: e._id, date },
            update: {
                $set: {
                    month,
                    status: targetStatus,
                    updatedBy: req.user.userId,
                },
                $setOnInsert: {
                    inTime: "",
                    outTime: "",
                    overtimeHours: 0,
                },
            },
            upsert: true,
        },
    }));
    if (ops.length)
        await Attendance_1.Attendance.bulkWrite(ops);
    res.json({ ok: true, count: ops.length, skippedLocked });
});
exports.attendanceRouter.post("/unlock-employee", (0, auth_1.requireRole)(["ADMIN"]), async (req, res) => {
    const parsed = zod_1.z
        .object({
        employeeId: zod_1.z.string().min(1),
        month: zod_1.z.string().regex(/^\d{4}-\d{2}$/),
        reason: zod_1.z.string().min(2, "Unlock reason is required"),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid unlock request" });
        return;
    }
    const { employeeId, month, reason } = parsed.data;
    await (0, db_1.connectDB)();
    await PayrollItem_1.PayrollItem.updateMany({ employeeId, month, deletedAt: null }, { $set: { attendanceLocked: false, attendanceUnlockedReason: reason.trim() } });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "EMPLOYEE_ATTENDANCE_UNLOCKED",
        entityType: "Employee",
        entityId: String(employeeId),
        details: { month, reason: reason.trim() },
    });
    res.json({ ok: true });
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
function safeCsvCell(val) {
    let s = String(val ?? "");
    if (/^[=+\-@\t\r]/.test(s)) {
        s = `'${s}`;
    }
    return `"${s.replace(/"/g, '""')}"`;
}
exports.attendanceRouter.get("/export", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const month = String(req.query.month || "");
    if (!/^\d{4}-\d{2}$/.test(month)) {
        res.status(400).json({ error: "Valid month (YYYY-MM) required" });
        return;
    }
    await (0, db_1.connectDB)();
    const branch = (0, branch_1.getRequestBranch)(req);
    const employees = await Employee_1.Employee.find((0, branch_1.mergeBranchFilter)({ deletedAt: null }, branch)).select("employeeCode personal.fullName").lean();
    const empIds = employees.map((e) => e._id);
    const records = empIds.length
        ? await Attendance_1.Attendance.find({ month, employeeId: { $in: empIds } }).sort({ date: 1 }).lean()
        : [];
    const empMap = new Map(employees.map((e) => [String(e._id), e]));
    const rows = [
        ["EmployeeCode", "EmployeeName", "Date", "Status", "InTime", "OutTime", "TotalHours", "LateMark", "EarlyLeaving", "PunchOutMiss"].join(","),
    ];
    const istNow = (0, utils_1.getISTDateTime)();
    for (const r of records) {
        const emp = empMap.get(String(r.employeeId));
        if (!emp)
            continue;
        const missedPunchOut = Boolean(r.inTime) && !String(r.outTime || "").trim() && (r.date < istNow.dateStr || (r.date === istNow.dateStr && istNow.hour >= 20));
        rows.push([
            safeCsvCell(emp.employeeCode || ""),
            safeCsvCell(emp.personal?.fullName || ""),
            safeCsvCell(r.date),
            safeCsvCell(r.status),
            safeCsvCell(r.inTime || ""),
            safeCsvCell(r.outTime || ""),
            safeCsvCell((0, pagarguru_1.formatTotalHours)(r.inTime, r.outTime)),
            r.lateMark ? "YES" : "NO",
            r.earlyGoing ? "YES" : "NO",
            missedPunchOut ? "YES" : "NO",
        ].join(","));
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="attendance-${month}.csv"`);
    res.send(rows.join("\n"));
}));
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
    else {
        const branch = (0, branch_1.getRequestBranch)(req);
        const branchEmps = await Employee_1.Employee.find((0, branch_1.mergeBranchFilter)({ deletedAt: null }, branch)).select("_id").lean();
        filter.employeeId = { $in: branchEmps.map((e) => e._id) };
    }
    const leaves = await Leave_1.Leave.find(filter)
        .populate("employeeId", "employeeCode personal.fullName employment.department leaveBalances")
        .sort({ createdAt: -1 })
        .lean();
    let leaveBalances = null;
    if (req.user.role === "EMPLOYEE" && req.user.employeeId) {
        const empDoc = await Employee_1.Employee.findById(req.user.employeeId).select("leaveBalances").lean();
        leaveBalances = empDoc?.leaveBalances || null;
    }
    res.json({ leaves, leaveBalances });
});
exports.leavesRouter.post("/", (0, auth_1.requireRole)(["EMPLOYEE"]), async (req, res) => {
    if (!req.user.employeeId) {
        res.status(400).json({ error: "Employee profile not linked" });
        return;
    }
    const parsed = zod_1.z
        .object({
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
    if (parsed.data.toDate < parsed.data.fromDate) {
        res.status(400).json({ error: "To date cannot be before From date" });
        return;
    }
    const startDt = new Date(parsed.data.fromDate + "T00:00:00Z");
    const endDt = new Date(parsed.data.toDate + "T00:00:00Z");
    const spanDays = Math.round((endDt - startDt) / 86_400_000) + 1;
    if (Number.isNaN(spanDays) || spanDays > 60) {
        res.status(400).json({ error: "Leave date range cannot exceed 60 days" });
        return;
    }
    if (parsed.data.days === 0.5 && parsed.data.fromDate !== parsed.data.toDate) {
        res.status(400).json({ error: "Half-day leave must have matching From and To dates" });
        return;
    }
    if (parsed.data.days > spanDays) {
        res.status(400).json({ error: `Leave days (${parsed.data.days}) cannot exceed selected date range (${spanDays} day(s))` });
        return;
    }
    await (0, db_1.connectDB)();
    const overlapping = await Leave_1.Leave.findOne({
        employeeId: req.user.employeeId,
        status: { $in: ["PENDING", "APPROVED"] },
        fromDate: { $lte: parsed.data.toDate },
        toDate: { $gte: parsed.data.fromDate },
    }).select("fromDate toDate status").lean();
    if (overlapping) {
        res.status(409).json({
            error: `You already have a ${overlapping.status.toLowerCase()} leave overlapping ${overlapping.fromDate} to ${overlapping.toDate}.`,
        });
        return;
    }
    const created = await Leave_1.Leave.create({
        employeeId: req.user.employeeId,
        leaveType: parsed.data.leaveType,
        fromDate: parsed.data.fromDate,
        toDate: parsed.data.toDate,
        days: parsed.data.days,
        reason: parsed.data.reason,
        status: "PENDING",
        hrApproval: { approved: false },
        adminApproval: { approved: false },
        approvedMarkAs: parsed.data.leaveType === "UNPAID" ? "UNPAID_LEAVE" : "PAID_LEAVE",
    });
    await (0, notify_1.createNotification)({
        targetRole: "HR",
        title: "New Leave Request",
        message: `${req.user.name} requested ${parsed.data.leaveType} leave (${parsed.data.fromDate} to ${parsed.data.toDate}, ${parsed.data.days} day(s)).`,
        type: "INFO",
        link: "/leave-requests",
    });
    res.status(201).json({ leave: created });
});
exports.leavesRouter.patch("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({
        status: zod_1.z.enum(["APPROVED", "REJECTED"]),
        markAs: zod_1.z.enum(["PAID_LEAVE", "UNPAID_LEAVE"]).optional(),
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
    const targetEmp = await Employee_1.Employee.findById(leave.employeeId).select("personal.fullName personal.email").lean();
    const empName = targetEmp?.personal?.fullName || "Employee";
    if (parsed.data.status === "REJECTED") {
        leave.status = "REJECTED";
        leave.remarks = parsed.data.remarks || "";
        leave.reviewedBy = req.user.userId;
        leave.reviewedAt = new Date();
        await leave.save();
        await (0, audit_1.recordAuditLog)({
            actor: req.user,
            action: "LEAVE_REJECTED",
            entityType: "Leave",
            entityId: String(leave._id),
            details: { employeeName: empName, role: req.user.role, remarks: leave.remarks },
        });
        if (targetEmp?.personal?.email) {
            (0, route_utils_1.waitUntilBackground)(
                mail_1.mailService.send({
                    to: targetEmp.personal.email,
                    subject: `Leave Request Update: ${leave.fromDate} to ${leave.toDate}`,
                    html: (0, email_template_1.buildBrandedEmail)({
                        title: "Leave Request Declined",
                        subtitle: `${leave.fromDate} to ${leave.toDate}`,
                        greeting: `Dear <strong>${(0, email_template_1.escHtml)(empName)}</strong>,`,
                        intro: `Your recent leave request has been reviewed and was <strong>not approved</strong> by ${(0, email_template_1.escHtml)(req.user.role)}.`,
                        details: [
                            { label: "Leave Type", value: leave.leaveType },
                            { label: "Dates", value: leave.fromDate === leave.toDate ? leave.fromDate : `${leave.fromDate} to ${leave.toDate}` },
                            { label: "Duration", value: `${leave.days} day(s)` },
                            ...(leave.remarks ? [{ label: "Reviewer Remarks", value: leave.remarks }] : []),
                        ],
                        bodyHtml: `<p style="margin:0;">Please reach out to HR if you have any questions or wish to submit a revised request.</p>`,
                    }),
                })
            );
        }
        res.json({ leave });
        return;
    }
    const selectedMarkAs = parsed.data.markAs || leave.approvedMarkAs || (leave.leaveType === "UNPAID" ? "UNPAID_LEAVE" : "PAID_LEAVE");
    const attStatus = leave.days === 0.5 && leave.fromDate === leave.toDate ? "HALF_DAY" : selectedMarkAs;
    const start = new Date(leave.fromDate + "T00:00:00Z");
    const end = new Date(leave.toDate + "T00:00:00Z");
    const datesToMark = [];
    const distinctMonths = new Set();
    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
        const dateStr = d.toISOString().slice(0, 10);
        datesToMark.push(dateStr);
        distinctMonths.add(dateStr.slice(0, 7));
    }
    const monthsList = Array.from(distinctMonths);
    const [lockedDocs, empLockedSets] = await Promise.all([
        Attendance_1.AttendanceLock.find({ month: { $in: monthsList }, isLocked: true }).select("month").lean(),
        Promise.all(monthsList.map(async (m) => [m, await getLockedEmployeeSet(m)])),
    ]);
    const lockedMonths = new Set(lockedDocs.map((l) => l.month));
    const empLockedByMonth = new Map(empLockedSets);
    const blockedMonth = monthsList.find((m) => lockedMonths.has(m) || empLockedByMonth.get(m)?.has(String(leave.employeeId)));
    if (blockedMonth) {
        res.status(423).json({
            error: `Attendance for ${blockedMonth} is locked (month locked or payroll already submitted to Accounts).`,
        });
        return;
    }

    leave.hrApproval = {
        approved: true,
        by: req.user.userId,
        byName: req.user.name || req.user.role,
        at: new Date(),
        markAs: selectedMarkAs,
        remarks: parsed.data.remarks || "",
    };
    leave.approvedMarkAs = selectedMarkAs;
    leave.status = "APPROVED";
    leave.reviewedBy = req.user.userId;
    leave.reviewedAt = new Date();
    if (parsed.data.remarks) {
        leave.remarks = parsed.data.remarks;
    }
    await leave.save();
    const emp = await Employee_1.Employee.findById(leave.employeeId);
    if (emp && selectedMarkAs === "PAID_LEAVE" && leave.leaveType !== "UNPAID") {
        const key = leave.leaveType === "CASUAL"
            ? "casual"
            : leave.leaveType === "SICK"
                ? "sick"
                : "earned";
        emp.leaveBalances[key] = Math.max(0, (emp.leaveBalances[key] || 0) - leave.days);
        await emp.save();
    }
    if (datesToMark.length > 0) {
        await Attendance_1.Attendance.bulkWrite(datesToMark.map((dateStr) => ({
            updateOne: {
                filter: { employeeId: leave.employeeId, date: dateStr },
                update: {
                    $set: {
                        month: dateStr.slice(0, 7),
                        status: attStatus,
                        remarks: `Leave (${leave.leaveType} · Approved)`,
                        updatedBy: req.user.userId,
                    },
                },
                upsert: true,
            },
        })));
    }
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "LEAVE_APPROVED",
        entityType: "Leave",
        entityId: String(leave._id),
        details: { employeeName: empName, markAs: attStatus, fromDate: leave.fromDate, toDate: leave.toDate },
    });
    if (targetEmp?.personal?.email) {
        const markLabel = attStatus === "PAID_LEAVE" ? "Paid Leave (No Salary Deduction)" : attStatus === "HALF_DAY" ? "Half Day" : "Leave (Unpaid)";
        (0, route_utils_1.waitUntilBackground)(
            mail_1.mailService.send({
                to: targetEmp.personal.email,
                subject: `Leave Request Approved: ${leave.fromDate} to ${leave.toDate}`,
                html: (0, email_template_1.buildBrandedEmail)({
                    title: "Leave Request Approved",
                    subtitle: `${leave.fromDate} to ${leave.toDate}`,
                    greeting: `Dear <strong>${(0, email_template_1.escHtml)(empName)}</strong>,`,
                    intro: `Your leave request has been <strong>approved</strong> by HR and updated in your attendance record.`,
                    details: [
                        { label: "Leave Type", value: leave.leaveType },
                        { label: "Dates", value: leave.fromDate === leave.toDate ? leave.fromDate : `${leave.fromDate} to ${leave.toDate}` },
                        { label: "Duration", value: `${leave.days} day(s)` },
                        { label: "Attendance Mark", value: markLabel },
                    ],
                }),
            })
        );
    }
    res.json({ leave });
}));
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
exports.holidaysRouter.delete("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    await Holiday_1.Holiday.deleteOne({ _id: req.params.id });
    res.json({ ok: true });
}));
