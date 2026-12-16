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
        : totalDaysInMonth;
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
    const effectiveStart = input.dateOfJoining > monthStart ? input.dateOfJoining : monthStart;
    const effectiveEnd = input.lastWorkingDay && input.lastWorkingDay < monthEnd
        ? input.lastWorkingDay
        : monthEnd;
    for (let d = 1; d <= totalDaysInMonth; d++) {
        const dateStr = `${input.month}-${String(d).padStart(2, "0")}`;
        // Skip days outside employment window (mid-month joiner or exited)
        if (dateStr < effectiveStart || dateStr > effectiveEnd) {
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
        else {
            // Infer weekly off / holiday if no explicit attendance record was saved
            const dayOfWeek = new Date(year, monthNum - 1, d).getDay();
            if (holidaySet.has(dateStr)) {
                holidayDays++;
            }
            else if (weeklyOffSet.has(dayOfWeek)) {
                weeklyOffDays++;
            }
            // Unmarked working days are not counted as payable
        }
    }
    // Payable days formula:
    // In calendar_days mode: Present + WFH + PaidLeave + WeeklyOff + Holiday + (HalfDay * 0.5)
    // In working_days mode: Present + WFH + PaidLeave + (HalfDay * 0.5) (since weeklyOff & holidays are excluded from divisor)
    const payableDays = input.workingDaysMode === "working_days"
        ? presentDays + wfhDays + paidLeaveDays + halfDays * 0.5
        : presentDays +
            wfhDays +
            paidLeaveDays +
            weeklyOffDays +
            holidayDays +
            halfDays * 0.5;
    const cappedPayableDays = Math.min(workingDaysBasis, Math.max(0, payableDays));
    const perDayPaise = Math.round(input.monthlyGrossPaise / workingDaysBasis);
    // Prorate earnings accurately in integer paise
    const ratio = cappedPayableDays / workingDaysBasis;
    const daPaise = input.daPaise || 0;
    const incentivePaise = input.incentivePaise || 0;
    const grossEarnedPaise = Math.round(input.monthlyGrossPaise * ratio);
    const basicEarnedPaise = Math.round(input.basicPaise * ratio);
    const hraEarnedPaise = Math.round(input.hraPaise * ratio);
    const daEarnedPaise = Math.round(daPaise * ratio);
    const incentiveEarnedPaise = Math.round(incentivePaise * ratio);
    const allowancesEarnedPaise = Math.max(0, grossEarnedPaise - basicEarnedPaise - hraEarnedPaise - daEarnedPaise - incentiveEarnedPaise);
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
