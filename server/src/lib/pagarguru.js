"use strict";

const { connectDB } = require("./db");
const { getISTDateTime } = require("./utils");
const { Employee } = require("../models/Employee");
const { Attendance, AttendanceLock } = require("../models/Attendance");
const { mergeBranchFilter } = require("./branch");
const { PayrollRun } = require("../models/PayrollRun");
const { PayrollItem } = require("../models/PayrollItem");

const PAGARGURU_URL = "https://config.pagarguru.com/app_php/PagarGuru/requestAddAPI.php";

function getApiKey() {
    return String(process.env.PAGARGURU_API_KEY || "").trim();
}

function createHttpError(message, status = 502) {
    const err = new Error(message);
    err.status = status;
    err.statusCode = status;
    return err;
}

async function callPagarGuru(requestOf, requestPara = {}, timeoutMs = 7000) {
    const apiKey = getApiKey();
    if (!apiKey) {
        throw createHttpError("PAGARGURU_API_KEY is not configured in Vercel environment variables.", 503);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
        res = await fetch(PAGARGURU_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                request_of: requestOf,
                request_para: {
                    api_key: apiKey,
                    ...requestPara,
                },
            }),
            signal: controller.signal,
        });
    }
    catch (err) {
        if (err?.name === "AbortError") {
            throw createHttpError(`PagarGuru ${requestOf} request timed out`, 504);
        }
        throw createHttpError(`Could not reach PagarGuru (${err?.message || "network error"})`, 502);
    }
    finally {
        clearTimeout(timer);
    }
    const rawText = await res.text().catch(() => "");
    let json = null;
    try {
        json = rawText ? JSON.parse(rawText) : null;
    }
    catch {
        json = null;
    }
    if (!res.ok) {
        throw createHttpError(`PagarGuru API returned HTTP ${res.status}`, 502);
    }
    if (!json) {
        throw createHttpError(`PagarGuru returned an invalid non-JSON response for ${requestOf}`, 502);
    }
    if (Number(json.status) !== 1 && !Array.isArray(json.data)) {
        throw createHttpError(json.message || `PagarGuru ${requestOf} failed`, 502);
    }
    return Array.isArray(json.data) ? json.data : [];
}

function extractTime(dtStr) {
    const s = String(dtStr || "").trim();
    if (!s || s.startsWith("0000-00-00"))
        return "";
    const m = s.match(/\b(\d{2}:\d{2})/);
    return m ? m[1] : "";
}

function mapPagarGuruStatus(fstatus, fdayType) {
    const st = String(fstatus || "").trim().toLowerCase();
    const dt = String(fdayType || "").trim().toLowerCase();
    if (st.includes("half"))
        return "HALF_DAY";
    if (st.includes("present") || st.includes("overtime"))
        return "PRESENT";
    if (st.includes("wfh") || st.includes("work from home"))
        return "WFH";
    if (st.includes("unpaid") || st.includes("lwp") || st.includes("without pay"))
        return "UNPAID_LEAVE";
    if (st.includes("paid leave"))
        return "PAID_LEAVE";
    if (st.includes("leave"))
        return "UNPAID_LEAVE";
    if (st.includes("week") || dt.includes("week"))
        return "WEEKLY_OFF";
    if (st.includes("holiday") || dt.includes("holiday"))
        return "HOLIDAY";
    return "ABSENT";
}

function timeToMinutes(t) {
    const m = String(t || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m)
        return null;
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59)
        return null;
    return hh * 60 + mm;
}

function formatTotalHours(inTime, outTime) {
    const inMin = timeToMinutes(inTime);
    const outMin = timeToMinutes(outTime);
    if (inMin === null || outMin === null)
        return "";
    let diff = outMin - inMin;
    if (diff <= 0)
        return "";
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    return `${hrs}h ${String(mins).padStart(2, "0")}m`;
}

/**
 * Shift & grace rule:
 * - Standard shift: 09:30 to 18:30 (9 hours = 540 mins).
 * - Grace period: 15 minutes (up to 09:45 = 585 mins inclusive).
 * - Late mark: in-time strictly after 09:45 (585 mins), even if 9 hours are completed.
 * - Short hours / early going: when both in-time and out-time exist, total worked time < 9 hours (540 mins).
 */
const SHIFT_GRACE_END_MIN = 9 * 60 + 45; // 09:45
const REQUIRED_WORK_MIN = 9 * 60; // 9 hours (540 mins)

function computeLateMark({ inTime, explicitLate = false, pgLateHint = false }) {
    const inMin = timeToMinutes(inTime);
    if (inMin !== null) {
        if (inMin > SHIFT_GRACE_END_MIN) {
            return true;
        }
        return Boolean(explicitLate);
    }
    return Boolean(explicitLate) || Boolean(pgLateHint);
}

function computeEarlyGoing({ inTime, outTime, explicitEarly = false, pgEarlyHint = false }) {
    const inMin = timeToMinutes(inTime);
    const outMin = timeToMinutes(outTime);
    if (inMin !== null && outMin !== null) {
        return outMin - inMin < REQUIRED_WORK_MIN;
    }
    if (inMin === null && outMin !== null && outTime < "18:30") {
        return true;
    }
    return Boolean(explicitEarly) || Boolean(pgEarlyHint);
}

function mapPagarGuruLog(log) {
    const status = mapPagarGuruStatus(log.fstatus, log.fday_type);
    const detail = String(log.fstatus2 || "").toLowerCase();
    const inTime = extractTime(log.fin_time);
    const outTime = extractTime(log.fout_time);
    return {
        date: String(log.fdate || "").slice(0, 10),
        status,
        inTime,
        outTime,
        lateMark: computeLateMark({
            inTime,
            pgLateHint: detail.includes("late"),
        }),
        earlyGoing: computeEarlyGoing({
            inTime,
            outTime,
            pgEarlyHint: detail.includes("early"),
        }),
    };
}

function normalizePhone(val) {
    const digits = String(val || "").replace(/\D/g, "");
    return digits.length > 10 ? digits.slice(-10) : digits;
}

function normalizeCodeNum(val) {
    const digits = String(val || "").replace(/\D/g, "");
    return digits ? String(Number(digits)) : "";
}

function buildEmployeeMatcher(employees) {
    const byEmail = new Map();
    const byPhone = new Map();
    const byCode = new Map();
    const byCodeNum = new Map();
    const byName = new Map();

    for (const emp of employees) {
        const email = String(emp.personal?.email || "").toLowerCase().trim();
        const phone = normalizePhone(emp.personal?.phone);
        const code = String(emp.employeeCode || "").toUpperCase().trim();
        const codeNum = normalizeCodeNum(code);
        const name = String(emp.personal?.fullName || "").toLowerCase().trim();

        if (email)
            byEmail.set(email, emp);
        if (phone)
            byPhone.set(phone, emp);
        if (code)
            byCode.set(code, emp);
        if (codeNum)
            byCodeNum.set(codeNum, emp);
        if (name && !byName.has(name))
            byName.set(name, emp);
    }

    return function matchPgEmployee(pgEmp) {
        const pgEmail = String(pgEmp.email_id || "").toLowerCase().trim();
        const pgPhone = normalizePhone(pgEmp.employee_number);
        const pgCode = String(pgEmp.employee_code || "").toUpperCase().trim();
        const pgCodeNum = normalizeCodeNum(pgCode);
        const pgName = String(pgEmp.employee_name || "").toLowerCase().trim();

        return (
            (pgEmail && byEmail.get(pgEmail)) ||
            (pgPhone && byPhone.get(pgPhone)) ||
            (pgCode && byCode.get(pgCode)) ||
            (pgCodeNum && byCodeNum.get(pgCodeNum)) ||
            (pgName && byName.get(pgName)) ||
            null
        );
    };
}

async function getLockedEmployeeIdsForMonths(months) {
    if (!months.length)
        return new Set();
    const runs = await PayrollRun.find({
        month: { $in: months },
        deletedAt: null,
        status: { $ne: "HR_DRAFT" },
    }).select("_id").lean();
    if (!runs.length)
        return new Set();
    const items = await PayrollItem.find({
        runId: { $in: runs.map((r) => r._id) },
        deletedAt: null,
        attendanceLocked: { $ne: false },
        $or: [
            { attendanceUnlockedReason: { $exists: false } },
            { attendanceUnlockedReason: "" },
        ],
    }).select("employeeId month").lean();
    return new Set(items.map((i) => `${String(i.employeeId)}:${i.month}`));
}

async function syncPagarGuruAttendance({ date, fromDate, endDate, actorUserId, branch } = {}) {
    const today = getISTDateTime().dateStr;
    let from = /^\d{4}-\d{2}-\d{2}$/.test(String(fromDate || date || "")) ? String(fromDate || date) : today;
    let end = /^\d{4}-\d{2}-\d{2}$/.test(String(endDate || date || "")) ? String(endDate || date) : from;
    if (end < from) {
        const tmp = from;
        from = end;
        end = tmp;
    }
    const validActorId = actorUserId && /^[0-9a-fA-F]{24}$/.test(String(actorUserId))
        ? String(actorUserId)
        : null;
    const deadlineMs = Date.now() + 22_000;

    await connectDB();
    const empQuery = branch
        ? mergeBranchFilter({ deletedAt: null, status: "ACTIVE" }, branch)
        : { deletedAt: null, status: "ACTIVE" };
    const months = Array.from(new Set([from.slice(0, 7), end.slice(0, 7)]));
    const [pgEmployees, hrmsEmployees, lockedMonthsDocs, lockedSet] = await Promise.all([
        callPagarGuru("PGA_EMPLOYEE_DETAILS_GET", {}, 8000),
        Employee.find(empQuery)
            .select("_id employeeCode personal.fullName personal.email personal.phone")
            .lean(),
        AttendanceLock.find({ month: { $in: months }, isLocked: true }).select("month").lean(),
        getLockedEmployeeIdsForMonths(months),
    ]);
    const lockedMonthSet = new Set(lockedMonthsDocs.map((d) => d.month));
    const existingAttDocs = hrmsEmployees.length
        ? await Attendance.find({
            employeeId: { $in: hrmsEmployees.map((e) => e._id) },
            date: { $gte: from, $lte: end },
        }).select("employeeId date status remarks wfhCheckIn.punchedAt").lean()
        : [];
    const existingAttMap = new Map(existingAttDocs.map((a) => [`${String(a.employeeId)}:${a.date}`, a]));
    const PRESERVED_STATUSES = new Set(["PAID_LEAVE", "UNPAID_LEAVE", "WFH", "HOLIDAY", "WEEKLY_OFF"]);

    const matchEmployee = buildEmployeeMatcher(hrmsEmployees);

    const ops = [];
    let matchedEmployees = 0;
    let skippedLocked = 0;
    let processedEmployees = 0;
    let partial = false;
    const unmatchedNames = [];
    const failedEmployees = [];

    const matchedPairs = [];
    for (const pgEmp of pgEmployees) {
        const emp = matchEmployee(pgEmp);
        if (!emp) {
            if (pgEmp.employee_name && unmatchedNames.length < 10) {
                unmatchedNames.push(`${pgEmp.employee_name} (${pgEmp.employee_code || "-"})`);
            }
            continue;
        }
        matchedEmployees++;
        matchedPairs.push({ pgEmp, emp });
    }

    // Fetch attendance logs in parallel batches within Vercel's 30s serverless budget
    const CONCURRENCY = 8;
    for (let i = 0; i < matchedPairs.length; i += CONCURRENCY) {
        const remainingMs = deadlineMs - Date.now();
        if (remainingMs < 2500) {
            partial = true;
            break;
        }
        const batchTimeout = Math.max(2500, Math.min(7000, remainingMs - 500));
        const batch = matchedPairs.slice(i, i + CONCURRENCY);
        const results = await Promise.all(batch.map(async ({ pgEmp, emp }) => {
            try {
                const logs = await callPagarGuru("PGA_ATTENDANCE_LOG_GET", {
                    empl_code: String(pgEmp.employee_code || ""),
                    from_date: from,
                    end_date: end,
                }, batchTimeout);
                return { emp, logs, error: null };
            }
            catch (err) {
                return {
                    emp,
                    logs: [],
                    error: `${pgEmp.employee_name || pgEmp.employee_code}: ${err instanceof Error ? err.message : "Failed"}`,
                };
            }
        }));

        for (const { emp, logs, error } of results) {
            processedEmployees++;
            if (error) {
                failedEmployees.push(error);
                continue;
            }
            for (const raw of logs) {
                const mapped = mapPagarGuruLog(raw);
                if (!/^\d{4}-\d{2}-\d{2}$/.test(mapped.date))
                    continue;
                const month = mapped.date.slice(0, 7);
                if (lockedMonthSet.has(month) || lockedSet.has(`${String(emp._id)}:${month}`)) {
                    skippedLocked++;
                    continue;
                }
                const prevRec = existingAttMap.get(`${String(emp._id)}:${mapped.date}`);
                // Never overwrite WFH face-scan punches with biometric sync
                if (prevRec?.wfhCheckIn?.punchedAt) {
                    continue;
                }
                // Never overwrite approved leaves, WFH, holidays, weekly offs, or Sunday auto-fill with empty ABSENT
                if (prevRec && mapped.status === "ABSENT" && !mapped.inTime && !mapped.outTime) {
                    if (PRESERVED_STATUSES.has(prevRec.status) || String(prevRec.remarks || "").includes("Sunday 9:00 AM")) {
                        continue;
                    }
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
                                remarks: "Synced from PagarGuru",
                                ...(validActorId ? { updatedBy: validActorId } : {}),
                            },
                        },
                        upsert: true,
                    },
                });
            }
        }
    }

    if (ops.length > 0) {
        await Attendance.bulkWrite(ops, { ordered: false });
    }

    return {
        ok: true,
        fromDate: from,
        endDate: end,
        pagarGuruTotal: pgEmployees.length,
        matchedEmployees,
        processedEmployees,
        partial,
        syncedRecords: ops.length,
        skippedLocked,
        unmatchedNames,
        failedEmployees,
    };
}

let lastAutoSyncDate = "";
let autoSyncTimer = null;

/**
 * Automatically fetches today's PagarGuru attendance every day at 8:00 PM IST (20:00).
 */
function startPagarGuruDailyScheduler() {
    if (autoSyncTimer)
        return;
    const tick = async () => {
        if (!getApiKey())
            return;
        const ist = getISTDateTime();
        if (ist.hour === 20 && ist.minute >= 0 && lastAutoSyncDate !== ist.dateStr) {
            lastAutoSyncDate = ist.dateStr;
            try {
                const res = await syncPagarGuruAttendance({ date: ist.dateStr });
                console.log(`[PagarGuru 8PM Sync] ${ist.dateStr}: synced ${res.syncedRecords} record(s) for ${res.matchedEmployees} employee(s)`);
            }
            catch (err) {
                console.error("[PagarGuru 8PM Sync Error]", err instanceof Error ? err.message : err);
            }
        }
    };
    autoSyncTimer = setInterval(tick, 60_000);
    if (typeof autoSyncTimer.unref === "function")
        autoSyncTimer.unref();
}

module.exports = {
    getApiKey,
    computeLateMark,
    computeEarlyGoing,
    formatTotalHours,
    mapPagarGuruLog,
    syncPagarGuruAttendance,
    startPagarGuruDailyScheduler,
};
