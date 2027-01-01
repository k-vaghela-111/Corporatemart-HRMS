"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateEmployeePayroll = calculateEmployeePayroll;
/**
 * Pure, deterministic payroll calculation engine using integer paise arithmetic.
 * Attendance rules:
 * - Shift: 09:30–18:30 (9 hours = 540 mins), grace until 09:45 (585 mins).
 * - Every 3 late marks (in-time > 09:45) on working days deduct 1 half-day (0.5 payable day).
 * - Every 3 short-hour / early-going days (< 9 hours worked) on working days deduct 1 half-day (0.5 payable day).
 */
const SHIFT_GRACE_END_MIN = 9 * 60 + 45; // 09:45
const REQUIRED_WORK_MIN = 9 * 60; // 540 mins (9 hours)

function parseTimeToMinutes(t) {
    const m = String(t || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m)
        return null;
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59)
        return null;
    return hh * 60 + mm;
}

function calculateEmployeePayroll(input) {
    const [year, monthNum] = input.month.split("-").map(Number);
    const totalDaysInMonth = new Date(year, monthNum, 0).getDate();
    const monthStart = `${input.month}-01`;
    const monthEnd = `${input.month}-${String(totalDaysInMonth).padStart(2, "0")}`;
    const holidaySet = new Set(input.holidayDates);
    const weeklyOffSet = new Set(input.weeklyOffDays);
    // Determine workingDaysBasis for the month
    let workingDaysCount = 0;
    for (let d = 1; d <= totalDaysInMonth; d++) {
        const dateStr = `${input.month}-${String(d).padStart(2, "0")}`;
        const dayOfWeek = new Date(year, monthNum - 1, d).getDay();
        if (!weeklyOffSet.has(dayOfWeek) && !holidaySet.has(dateStr)) {
            workingDaysCount++;
        }
    }
    const workingDaysBasis = input.workingDaysMode === "working_days"
        ? Math.max(1, workingDaysCount)
        : 30;
    const asOfDate = input.asOfDate ||
        new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    // Map attendance by date
    const attMap = new Map();
    for (const rec of input.attendanceRecords) {
        const inMin = parseTimeToMinutes(rec.inTime);
        const outMin = parseTimeToMinutes(rec.outTime);
        const resolvedLate = rec.lateMark !== undefined
            ? Boolean(rec.lateMark)
            : (inMin !== null && inMin > SHIFT_GRACE_END_MIN);
        const resolvedEarly = rec.earlyGoing !== undefined
            ? Boolean(rec.earlyGoing)
            : (inMin !== null && outMin !== null && outMin - inMin < REQUIRED_WORK_MIN);
        attMap.set(rec.date, {
            status: rec.status,
            overtimeHours: rec.overtimeHours || 0,
            lateMark: resolvedLate,
            earlyGoing: resolvedEarly,
        });
    }
    let presentDays = 0;
    let wfhDays = 0;
    let halfDays = 0;
    let paidLeaveDays = 0;
    let unpaidLeaveDays = 0;
    let absentDays = 0;
    let weeklyOffDays = 0;
    let holidayDays = 0;
    let overtimeHours = 0;
    let lateMarks = 0;
    let earlyGoingDays = 0;
    const isOutOfEmploymentWindow = input.dateOfJoining > monthEnd ||
        Boolean(input.lastWorkingDay && input.lastWorkingDay < monthStart);
    const effectiveStart = input.dateOfJoining > monthStart ? input.dateOfJoining : monthStart;
    const effectiveEnd = input.lastWorkingDay && input.lastWorkingDay < monthEnd
        ? input.lastWorkingDay
        : monthEnd;
    for (let d = 1; d <= totalDaysInMonth; d++) {
        const dateStr = `${input.month}-${String(d).padStart(2, "0")}`;
        // Skip days outside employment window (mid-month joiner or exited)
        if (isOutOfEmploymentWindow || dateStr < effectiveStart || dateStr > effectiveEnd) {
            continue;
        }
        const existing = attMap.get(dateStr);
        if (existing) {
            overtimeHours += existing.overtimeHours;
            // Only count deductions/penalties for days up to asOfDate when running mid-month
            if (dateStr <= asOfDate) {
                if (existing.status === "PRESENT" || existing.status === "WFH") {
                    if (existing.lateMark)
                        lateMarks++;
                    if (existing.earlyGoing)
                        earlyGoingDays++;
                }
            }
            switch (existing.status) {
                case "PRESENT":
                    presentDays++;
                    break;
                case "WFH":
                    wfhDays++;
                    break;
                case "HALF_DAY":
                    if (dateStr <= asOfDate)
                        halfDays++;
                    break;
                case "PAID_LEAVE":
                    paidLeaveDays++;
                    break;
                case "UNPAID_LEAVE":
                    if (dateStr <= asOfDate)
                        unpaidLeaveDays++;
                    break;
                case "ABSENT":
                    if (dateStr <= asOfDate)
                        absentDays++;
                    break;
                case "WEEKLY_OFF":
                    weeklyOffDays++;
                    break;
                case "HOLIDAY":
                    holidayDays++;
                    break;
            }
        }
        else if (dateStr <= asOfDate) {
            // Infer weekly off / holiday only up to asOfDate (never future unmarked dates)
            const dayOfWeek = new Date(year, monthNum - 1, d).getDay();
            if (holidaySet.has(dateStr)) {
                holidayDays++;
            }
            else if (weeklyOffSet.has(dayOfWeek)) {
                weeklyOffDays++;
            }
        }
    }
    const latePenaltyHalfDays = Math.floor(lateMarks / 3);
    const shortHourHalfDays = Math.floor(earlyGoingDays / 3);
    const penaltyHalfDays = latePenaltyHalfDays + shortHourHalfDays;
    const ruleDeductionDays = penaltyHalfDays * 0.5;
    // Pre-joining automatic absent days (e.g. joining on 15th => days 1-14 are absent)
    const joinDay = !isOutOfEmploymentWindow && input.dateOfJoining > monthStart
        ? Number(input.dateOfJoining.slice(8, 10))
        : 1;
    const preJoiningAbsentDays = isOutOfEmploymentWindow
        ? 0
        : Math.min(29, Math.max(0, joinDay - 1));
    // Payable days formula:
    // In 30-day calendar mode: salary is already divided into 30 days (4 Sundays included as paid).
    // Deduct pre-joining days, post-exit days (relative to monthElapsedCap!), Absent, Unpaid Leave, Half Day (0.5),
    // and 3-strike late/short-hour penalties (0.5 day each).
    // Up to asOfDate if running mid-month; full 30 days once month has ended.
    let cappedPayableDays;
    let rawPayableDays;
    if (input.workingDaysMode === "working_days") {
        rawPayableDays = presentDays + wfhDays + paidLeaveDays + halfDays * 0.5 - ruleDeductionDays;
        cappedPayableDays = Math.min(workingDaysBasis, Math.max(0, rawPayableDays));
    }
    else if (isOutOfEmploymentWindow || asOfDate < monthStart) {
        rawPayableDays = 0;
        cappedPayableDays = 0;
    }
    else {
        const monthElapsedCap = asOfDate >= monthEnd
            ? 30
            : Math.min(30, Number(asOfDate.slice(8, 10)));
        const exitDayNum = !isOutOfEmploymentWindow && input.lastWorkingDay && input.lastWorkingDay < monthEnd
            ? Number(input.lastWorkingDay.slice(8, 10))
            : null;
        const postExitCap = totalDaysInMonth < 30 && asOfDate >= monthEnd
            ? totalDaysInMonth
            : monthElapsedCap;
        const postExitDays = exitDayNum !== null
            ? Math.max(0, postExitCap - exitDayNum)
            : 0;
        const deductedDays = preJoiningAbsentDays +
            postExitDays +
            absentDays +
            unpaidLeaveDays +
            halfDays * 0.5 +
            ruleDeductionDays;
        const workedOrPaidCount = presentDays + wfhDays + paidLeaveDays + halfDays;
        const unpaidFullDays = absentDays + unpaidLeaveDays + preJoiningAbsentDays + postExitDays;
        const allMonthUnpaid = workedOrPaidCount === 0 && unpaidFullDays >= totalDaysInMonth;
        // For short months (e.g. Feb with 28/29 days), do not award phantom days when all remaining days are absent/unpaid
        const shortMonthAllOthersUnpaid = totalDaysInMonth < 30 && asOfDate >= monthEnd && (workedOrPaidCount + weeklyOffDays + holidayDays + unpaidFullDays) >= totalDaysInMonth && unpaidFullDays > 0 && (weeklyOffDays + holidayDays === 0);
        if (allMonthUnpaid) {
            rawPayableDays = 0;
        }
        else if (shortMonthAllOthersUnpaid) {
            rawPayableDays = Math.max(0, presentDays + wfhDays + paidLeaveDays + halfDays * 0.5 - ruleDeductionDays);
        }
        else {
            rawPayableDays = Math.max(0, monthElapsedCap - deductedDays);
        }
        cappedPayableDays = Math.min(30, rawPayableDays);
        absentDays += preJoiningAbsentDays;
    }
    const perDayPaise = Math.round(input.monthlyGrossPaise / workingDaysBasis);
    // Prorate earnings accurately in integer paise
    const ratio = cappedPayableDays / workingDaysBasis;
    const variablePaise = input.variablePaise ?? input.daPaise ?? 0;
    const incentivePaise = input.incentivePaise || 0;
    const weeklyIncentivePaise = input.weeklyIncentivePaise || 0;
    const baseGrossEarnedPaise = Math.round(input.monthlyGrossPaise * ratio);
    const basicEarnedPaise = Math.round(input.basicPaise * ratio);
    const hraEarnedPaise = Math.round(input.hraPaise * ratio);
    const variableEarnedPaise = Math.round(variablePaise * ratio);
    const incentiveEarnedPaise = Math.round(incentivePaise * ratio);
    const allowancesEarnedPaise = Math.max(0, baseGrossEarnedPaise - basicEarnedPaise - hraEarnedPaise - variableEarnedPaise - incentiveEarnedPaise);
    const weeklyIncentiveDays = Math.min(cappedPayableDays, totalDaysInMonth);
    const weeklyIncentiveEarnedPaise = cappedPayableDays > 0 && weeklyIncentivePaise > 0
        ? Math.round(weeklyIncentivePaise * (weeklyIncentiveDays / 7))
        : 0;
    const grossEarnedPaise = baseGrossEarnedPaise + weeklyIncentiveEarnedPaise;
    // Additions
    const overtimePaise = Math.round(overtimeHours * input.overtimeHourlyRatePaise);
    const bonusPaise = input.adjustments?.bonusPaise || 0;
    const incentivesPaise = input.adjustments?.incentivesPaise || 0;
    const reimbursementsPaise = input.adjustments?.reimbursementsPaise || 0;
    // Deductions (statutory deductions prorated if zero payable days, else standard)
    // Late mark & short-hour penalties are already applied as 0.5-day deductions in payableDays.
    const pfPaise = cappedPayableDays > 0 ? input.pfPaise : 0;
    const esiPaise = cappedPayableDays > 0 ? input.esiPaise : 0;
    const ptPaise = cappedPayableDays > 0 ? input.ptPaise : 0;
    const tdsPaise = cappedPayableDays > 0 ? input.tdsPaise : 0;
    const advanceEmiPaise = input.adjustments?.advanceEmiPaise || 0;
    const latePenaltyPaise = 0;
    const otherDeductionsPaise = input.adjustments?.otherDeductionsPaise || 0;
    const totalDeductionsPaise = pfPaise +
        esiPaise +
        ptPaise +
        tdsPaise +
        advanceEmiPaise +
        latePenaltyPaise +
        otherDeductionsPaise;
    const totalAdditionsPaise = overtimePaise + bonusPaise + incentivesPaise + reimbursementsPaise;
    const netPayPaise = Math.max(0, grossEarnedPaise + totalAdditionsPaise - totalDeductionsPaise);
    return {
        totalDaysInMonth,
        workingDaysBasis,
        presentDays,
        wfhDays,
        halfDays,
        paidLeaveDays,
        unpaidLeaveDays,
        absentDays,
        weeklyOffDays,
        holidayDays,
        payableDays: cappedPayableDays,
        overtimeHours,
        lateMarks,
        earlyGoingDays,
        latePenaltyHalfDays,
        shortHourHalfDays,
        penaltyHalfDays,
        perDayPaise,
        grossEarnedPaise,
        basicEarnedPaise,
        hraEarnedPaise,
        variableEarnedPaise,
        allowancesEarnedPaise,
        incentiveEarnedPaise,
        weeklyIncentiveEarnedPaise,
        overtimePaise,
        bonusPaise,
        incentivesPaise,
        reimbursementsPaise,
        pfPaise,
        esiPaise,
        ptPaise,
        tdsPaise,
        advanceEmiPaise,
        latePenaltyPaise,
        otherDeductionsPaise,
        totalDeductionsPaise,
        netPayPaise,
    };
}
