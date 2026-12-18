"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateEmployeePayroll = calculateEmployeePayroll;
/**
 * Pure, deterministic payroll calculation engine using integer paise arithmetic.
 */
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
        attMap.set(rec.date, {
            status: rec.status,
            overtimeHours: rec.overtimeHours || 0,
            lateMark: Boolean(rec.lateMark),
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
            if (existing.lateMark)
                lateMarks++;
            switch (existing.status) {
                case "PRESENT":
                    presentDays++;
                    break;
                case "WFH":
                    wfhDays++;
                    break;
                case "HALF_DAY":
                    halfDays++;
                    break;
                case "PAID_LEAVE":
                    paidLeaveDays++;
                    break;
                case "UNPAID_LEAVE":
                    unpaidLeaveDays++;
                    break;
                case "ABSENT":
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
    // Pre-joining automatic absent days (e.g. joining on 15th => days 1-14 are absent)
    const joinDay = !isOutOfEmploymentWindow && input.dateOfJoining > monthStart
        ? Number(input.dateOfJoining.slice(8, 10))
        : 1;
    const preJoiningAbsentDays = isOutOfEmploymentWindow
        ? 0
        : Math.min(29, Math.max(0, joinDay - 1));
    const postExitDays = !isOutOfEmploymentWindow && input.lastWorkingDay && input.lastWorkingDay < monthEnd
        ? Math.max(0, (totalDaysInMonth < 30 ? totalDaysInMonth : 30) - Number(input.lastWorkingDay.slice(8, 10)))
        : 0;
    // Payable days formula:
    // In 30-day calendar mode: salary is already divided into 30 days (4 Sundays included as paid).
    // Deduct pre-joining days (e.g. 1-14 if joined on 15th), post-exit days, Absent, Unpaid Leave, and Half Day (0.5).
    // Up to asOfDate if running mid-month; full 30 days once month has ended.
    let cappedPayableDays;
    let rawPayableDays;
    if (input.workingDaysMode === "working_days") {
        rawPayableDays = presentDays + wfhDays + paidLeaveDays + halfDays * 0.5;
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
        const deductedDays = preJoiningAbsentDays +
            postExitDays +
            absentDays +
            unpaidLeaveDays +
            halfDays * 0.5;
        const workedOrPaidCount = presentDays + wfhDays + paidLeaveDays + halfDays;
        const allMonthUnpaid = workedOrPaidCount === 0 && (absentDays + unpaidLeaveDays + preJoiningAbsentDays + postExitDays) >= totalDaysInMonth;
        rawPayableDays = allMonthUnpaid ? 0 : Math.max(0, monthElapsedCap - deductedDays);
        cappedPayableDays = Math.min(30, rawPayableDays);
        absentDays += preJoiningAbsentDays;
    }
    const perDayPaise = Math.round(input.monthlyGrossPaise / workingDaysBasis);
    // Prorate earnings accurately in integer paise
    const ratio = cappedPayableDays / workingDaysBasis;
    const daPaise = input.daPaise || 0;
    const incentivePaise = input.incentivePaise || 0;
    const weeklyIncentivePaise = input.weeklyIncentivePaise || 0;
    const baseGrossEarnedPaise = Math.round(input.monthlyGrossPaise * ratio);
    const basicEarnedPaise = Math.round(input.basicPaise * ratio);
    const hraEarnedPaise = Math.round(input.hraPaise * ratio);
    const daEarnedPaise = Math.round(daPaise * ratio);
    const incentiveEarnedPaise = Math.round(incentivePaise * ratio);
    const allowancesEarnedPaise = Math.max(0, baseGrossEarnedPaise - basicEarnedPaise - hraEarnedPaise - daEarnedPaise - incentiveEarnedPaise);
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
    const pfPaise = cappedPayableDays > 0 ? input.pfPaise : 0;
    const esiPaise = cappedPayableDays > 0 ? input.esiPaise : 0;
    const ptPaise = cappedPayableDays > 0 ? input.ptPaise : 0;
    const tdsPaise = cappedPayableDays > 0 ? input.tdsPaise : 0;
    const advanceEmiPaise = input.adjustments?.advanceEmiPaise || 0;
    const latePenaltyPaise = lateMarks * input.latePenaltyPerMarkPaise;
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
        perDayPaise,
        grossEarnedPaise,
        basicEarnedPaise,
        hraEarnedPaise,
        daEarnedPaise,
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
