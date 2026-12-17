"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureSundayAttendanceAutoFilled = ensureSundayAttendanceAutoFilled;
exports.startSundayAttendanceScheduler = startSundayAttendanceScheduler;
const db_1 = require("./db");
const utils_1 = require("./utils");
const Employee_1 = require("../models/Employee");
const Attendance_1 = require("../models/Attendance");
const PayrollRun_1 = require("../models/PayrollRun");
const PayrollItem_1 = require("../models/PayrollItem");
const birthday_wishes_1 = require("./birthday-wishes");

let lastAutoFillDate = "";
let lastCheckAt = 0;

/**
 * Checks the current IST date & time. If it is Sunday (dayOfWeek === 0) at/after 9:00 AM IST
 * (unless options.forceDate / options.ignoreTime are passed for testing), marks all active
 * employees who joined on or before that date as PRESENT for that Sunday without overwriting
 * any manually recorded attendance.
 */
async function ensureSundayAttendanceAutoFilled(options = {}) {
    const ist = options.now ? (0, utils_1.getISTDateTime)(options.now) : (0, utils_1.getISTDateTime)();
    const targetDate = options.forceDate || ist.dateStr;
    const [ty, tm, td] = targetDate.split("-").map(Number);
    const dayOfWeek = new Date(Date.UTC(ty, tm - 1, td)).getUTCDay();

    if (dayOfWeek !== 0) {
        return { triggered: false, reason: "Not Sunday", date: targetDate, dayOfWeek };
    }
    if (!options.ignoreTime && ist.hour < 9) {
        return { triggered: false, reason: "Before 09:00 AM IST", date: targetDate, hour: ist.hour };
    }
    // Avoid redundant DB scans more than once every 5 minutes for the same Sunday unless forced
    const nowMs = Date.now();
    if (!options.force && lastAutoFillDate === targetDate && nowMs - lastCheckAt < 300_000) {
        return { triggered: false, reason: "Recently checked", date: targetDate };
    }

    await (0, db_1.connectDB)();
    const month = targetDate.slice(0, 7);
    const lockDoc = await Attendance_1.AttendanceLock.findOne({ month }).lean();
    if (lockDoc?.isLocked) {
        lastAutoFillDate = targetDate;
        lastCheckAt = nowMs;
        return { triggered: false, reason: `Month ${month} is locked`, date: targetDate };
    }

    const nonDraftRuns = await PayrollRun_1.PayrollRun.find({
        month,
        status: { $ne: "HR_DRAFT" },
        deletedAt: null,
    }).select("_id").lean();

    let lockedEmpSet = new Set();
    if (nonDraftRuns.length > 0) {
        const lockedItems = await PayrollItem_1.PayrollItem.find({
            runId: { $in: nonDraftRuns.map((r) => r._id) },
            deletedAt: null,
            attendanceLocked: { $ne: false },
            $or: [
                { attendanceUnlockedReason: { $exists: false } },
                { attendanceUnlockedReason: "" },
            ],
        }).select("employeeId").lean();
        lockedEmpSet = new Set(lockedItems.map((i) => String(i.employeeId)));
    }

    const activeEmployees = await Employee_1.Employee.find({
        deletedAt: null,
        status: "ACTIVE",
        "employment.dateOfJoining": { $lte: targetDate },
    }).select("_id").lean();

    const eligibleEmployees = activeEmployees.filter((e) => !lockedEmpSet.has(String(e._id)));
    let insertedCount = 0;
    if (eligibleEmployees.length > 0) {
        const ops = eligibleEmployees.map((emp) => ({
            updateOne: {
                filter: { employeeId: emp._id, date: targetDate },
                update: {
                    $setOnInsert: {
                        employeeId: emp._id,
                        date: targetDate,
                        month,
                        status: "PRESENT",
                        inTime: "",
                        outTime: "",
                        overtimeHours: 0,
                        lateMark: false,
                        remarks: "Auto-marked Present (Sunday 9:00 AM)",
                    },
                },
                upsert: true,
            },
        }));
        const result = await Attendance_1.Attendance.bulkWrite(ops);
        insertedCount = result.upsertedCount || 0;
    }

    lastAutoFillDate = targetDate;
    lastCheckAt = nowMs;
    return {
        triggered: true,
        date: targetDate,
        eligibleCount: eligibleEmployees.length,
        insertedCount,
    };
}

let schedulerStarted = false;
function startSundayAttendanceScheduler() {
    if (schedulerStarted)
        return;
    schedulerStarted = true;
    const runCheck = () => {
        ensureSundayAttendanceAutoFilled().catch((err) => {
            console.error("Sunday 9 AM auto-fill check error:", err);
        });
        (0, birthday_wishes_1.processBirthdayWishes)().catch((err) => {
            console.error("Daily 9 AM birthday wish check error:", err);
        });
    };
    runCheck();
    const timer = setInterval(runCheck, 60_000);
    if (typeof timer.unref === "function") {
        timer.unref();
    }
}
