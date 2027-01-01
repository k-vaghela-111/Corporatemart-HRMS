import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { calculateEmployeePayroll } = require("../src/lib/payroll-calc");
const { computeLateMark, computeEarlyGoing } = require("../src/lib/pagarguru");
const { getISTDateTime } = require("../src/lib/utils");
const { ensureSundayAttendanceAutoFilled } = require("../src/lib/sunday-attendance");

const baseInput = {
  dateOfJoining: "2026-01-01",
  monthlyGrossPaise: 3000000,
  basicPaise: 1500000,
  hraPaise: 750000,
  allowancesPaise: 750000,
  pfPaise: 180000,
  esiPaise: 0,
  ptPaise: 20000,
  tdsPaise: 0,
  workingDaysMode: "calendar_days",
  weeklyOffDays: [0],
  holidayDates: [],
  latePenaltyPerMarkPaise: 25000,
  overtimeHourlyRatePaise: 30000,
};

function makeFullMonthAttendance(month, days) {
  return Array.from({ length: days }, (_, i) => ({
    date: `${month}-${String(i + 1).padStart(2, "0")}`,
    status: "PRESENT",
  }));
}

describe("calculateEmployeePayroll", () => {
  it("handles 28-day month (Feb 2026) with full attendance on 30-day salary basis", () => {
    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-02",
      attendanceRecords: makeFullMonthAttendance("2026-02", 28),
    });
    expect(res.totalDaysInMonth).toBe(28);
    expect(res.workingDaysBasis).toBe(30);
    expect(res.payableDays).toBe(30);
    expect(res.grossEarnedPaise).toBe(3000000);
    expect(res.netPayPaise).toBe(3000000 - 200000);
  });

  it("handles 30-day month (Apr 2026) with half days and unpaid leave", () => {
    const records = makeFullMonthAttendance("2026-04", 30);
    records[2] = { date: "2026-04-03", status: "HALF_DAY" };
    records[3] = { date: "2026-04-04", status: "HALF_DAY" };
    records[4] = { date: "2026-04-05", status: "UNPAID_LEAVE" };
    records[5] = { date: "2026-04-06", status: "UNPAID_LEAVE" };

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-04",
      attendanceRecords: records,
    });

    expect(res.totalDaysInMonth).toBe(30);
    expect(res.workingDaysBasis).toBe(30);
    expect(res.payableDays).toBe(27);
    expect(res.grossEarnedPaise).toBe(2700000);
    expect(res.netPayPaise).toBe(2500000);
  });

  it("handles 31-day month (Dec 2026) mid-month joiner on 15th with 1-14 auto-absent", () => {
    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-12",
      dateOfJoining: "2026-12-15",
      asOfDate: "2026-12-31",
      monthlyGrossPaise: 3000000,
      basicPaise: 1500000,
      hraPaise: 750000,
      allowancesPaise: 750000,
      pfPaise: 0,
      ptPaise: 0,
      attendanceRecords: [],
    });

    expect(res.totalDaysInMonth).toBe(31);
    expect(res.workingDaysBasis).toBe(30);
    expect(res.absentDays).toBe(14);
    expect(res.payableDays).toBe(16);
    expect(res.grossEarnedPaise).toBe(1600000);
  });

  it("deducts only absent days from 30 days (4 Sundays included as paid)", () => {
    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-12",
      dateOfJoining: "2026-01-01",
      asOfDate: "2026-12-31",
      monthlyGrossPaise: 3000000,
      basicPaise: 3000000,
      hraPaise: 0,
      allowancesPaise: 0,
      pfPaise: 0,
      ptPaise: 0,
      attendanceRecords: [
        { date: "2026-12-10", status: "ABSENT" },
        { date: "2026-12-11", status: "ABSENT" },
      ],
    });

    expect(res.workingDaysBasis).toBe(30);
    expect(res.absentDays).toBe(2);
    expect(res.payableDays).toBe(28);
    expect(res.grossEarnedPaise).toBe(2800000);
  });

  it("calculates 1 / 30 for a 17th mid-month joiner on the 17th", () => {
    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-12",
      dateOfJoining: "2026-12-17",
      asOfDate: "2026-12-17",
      monthlyGrossPaise: 3000000,
      basicPaise: 3000000,
      hraPaise: 0,
      allowancesPaise: 0,
      pfPaise: 0,
      ptPaise: 0,
      attendanceRecords: [{ date: "2026-12-17", status: "PRESENT" }],
    });

    expect(res.workingDaysBasis).toBe(30);
    expect(res.presentDays).toBe(1);
    expect(res.absentDays).toBe(16);
    expect(res.payableDays).toBe(1);
    expect(res.perDayPaise).toBe(100000);
    expect(res.grossEarnedPaise).toBe(100000);
  });

  it("applies overtime, bonus, adjustments, and no penalty below 3 late marks", () => {
    const records = makeFullMonthAttendance("2026-11", 30).map((r, i) => ({
      ...r,
      overtimeHours: i === 0 ? 3 : 0,
      lateMark: i === 1 || i === 2,
    }));

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-11",
      attendanceRecords: records,
      adjustments: {
        bonusPaise: 500000,
        advanceEmiPaise: 100000,
      },
    });

    expect(res.lateMarks).toBe(2);
    expect(res.latePenaltyHalfDays).toBe(0);
    expect(res.penaltyHalfDays).toBe(0);
    expect(res.payableDays).toBe(30);
    expect(res.overtimePaise).toBe(90000);
    expect(res.latePenaltyPaise).toBe(0);
    expect(res.totalDeductionsPaise).toBe(180000 + 20000 + 100000);
    expect(res.netPayPaise).toBe(3000000 + 90000 + 500000 - 300000);
  });

  it("treats 09:45–18:45 (9h) as on-time with zero penalties", () => {
    expect(computeLateMark({ inTime: "09:45" })).toBe(false);
    expect(computeEarlyGoing({ inTime: "09:45", outTime: "18:45" })).toBe(false);

    const records = makeFullMonthAttendance("2026-11", 30).map((r) => ({
      ...r,
      inTime: "09:45",
      outTime: "18:45",
    }));

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-11",
      attendanceRecords: records,
    });

    expect(res.lateMarks).toBe(0);
    expect(res.earlyGoingDays).toBe(0);
    expect(res.penaltyHalfDays).toBe(0);
    expect(res.payableDays).toBe(30);
    expect(res.grossEarnedPaise).toBe(3000000);
  });

  it("deducts 1 half-day for 3 short-hour days (< 9h, e.g. 09:45–18:44)", () => {
    expect(computeLateMark({ inTime: "09:45" })).toBe(false);
    expect(computeEarlyGoing({ inTime: "09:45", outTime: "18:44" })).toBe(true);

    const records = makeFullMonthAttendance("2026-11", 30).map((r, i) => ({
      ...r,
      inTime: "09:45",
      outTime: i < 3 ? "18:44" : "18:45",
    }));

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-11",
      attendanceRecords: records,
    });

    expect(res.lateMarks).toBe(0);
    expect(res.earlyGoingDays).toBe(3);
    expect(res.shortHourHalfDays).toBe(1);
    expect(res.penaltyHalfDays).toBe(1);
    expect(res.payableDays).toBe(29.5);
    expect(res.grossEarnedPaise).toBe(2950000);
    expect(res.latePenaltyPaise).toBe(0);
  });

  it("deducts 1 half-day for 3 late marks (> 09:45) even when 9 hours are completed", () => {
    expect(computeLateMark({ inTime: "09:46" })).toBe(true);
    expect(computeEarlyGoing({ inTime: "09:46", outTime: "18:46" })).toBe(false);

    const records = makeFullMonthAttendance("2026-11", 30).map((r, i) => ({
      ...r,
      inTime: i < 3 ? "09:46" : "09:30",
      outTime: i < 3 ? "18:46" : "18:30",
    }));

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-11",
      attendanceRecords: records,
    });

    expect(res.lateMarks).toBe(3);
    expect(res.earlyGoingDays).toBe(0);
    expect(res.latePenaltyHalfDays).toBe(1);
    expect(res.penaltyHalfDays).toBe(1);
    expect(res.payableDays).toBe(29.5);
    expect(res.grossEarnedPaise).toBe(2950000);
    expect(res.latePenaltyPaise).toBe(0);
  });

  it("combines 3 late marks + 3 short-hour days into 2 half-days (1 full day) deducted", () => {
    const records = makeFullMonthAttendance("2026-11", 30).map((r, i) => ({
      ...r,
      inTime: i < 3 ? "09:50" : "09:45",
      outTime: i < 3 ? "18:50" : i < 6 ? "18:30" : "18:45",
    }));

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-11",
      attendanceRecords: records,
    });

    expect(res.lateMarks).toBe(3);
    expect(res.earlyGoingDays).toBe(3);
    expect(res.latePenaltyHalfDays).toBe(1);
    expect(res.shortHourHalfDays).toBe(1);
    expect(res.penaltyHalfDays).toBe(2);
    expect(res.payableDays).toBe(29);
    expect(res.grossEarnedPaise).toBe(2900000);
  });

  it("deducts penalty half-days in working_days mode and skips HALF_DAY rows", () => {
    const records = makeFullMonthAttendance("2026-04", 26).map((r, i) => ({
      ...r,
      status: i >= 23 ? "HALF_DAY" : "PRESENT",
      lateMark: i < 3,
      earlyGoing: i >= 23,
    }));

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-04",
      workingDaysMode: "working_days",
      attendanceRecords: records,
    });

    expect(res.lateMarks).toBe(3);
    expect(res.earlyGoingDays).toBe(0);
    expect(res.penaltyHalfDays).toBe(1);
    // 23 PRESENT + (3 * 0.5 HALF_DAY) - 0.5 penalty = 24
    expect(res.payableDays).toBe(24);
  });

  it("prorates Variable and Sales Incentive with paid leave (no deduction) and half day (half deduct)", () => {
    // 30-day month (Apr 2026): 28 PRESENT + 1 PAID_LEAVE (no deduction) + 1 HALF_DAY (0.5 deduction) = 29.5 payable days
    const records = makeFullMonthAttendance("2026-04", 30);
    records[4] = { date: "2026-04-05", status: "PAID_LEAVE" };
    records[9] = { date: "2026-04-10", status: "HALF_DAY" };

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-04",
      monthlyGrossPaise: 6000000, // ₹60,000 = Basic 25k + HRA 15k + Variable 10k + Allowances 5k + Sales Incentive 5k
      basicPaise: 2500000,
      hraPaise: 1500000,
      variablePaise: 1000000,
      allowancesPaise: 500000,
      incentivePaise: 500000,
      attendanceRecords: records,
    });

    expect(res.paidLeaveDays).toBe(1);
    expect(res.halfDays).toBe(1);
    expect(res.payableDays).toBe(29.5);
    expect(res.grossEarnedPaise).toBe(5900000); // ₹59,000 (0.5 day deducted = ₹1,000)
    expect(res.variableEarnedPaise).toBe(Math.round(1000000 * (29.5 / 30)));
    expect(res.incentiveEarnedPaise).toBe(Math.round(500000 * (29.5 / 30)));
  });

  it("calculates monthly and weekly sales incentives together", () => {
    const records = makeFullMonthAttendance("2026-02", 28); // 28 days = exactly 4 weeks
    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-02",
      monthlyGrossPaise: 4000000, // ₹40,000 incl. ₹5,000 monthly incentive
      basicPaise: 2000000,
      hraPaise: 1000000,
      variablePaise: 500000,
      allowancesPaise: 0,
      incentivePaise: 500000,
      weeklyIncentivePaise: 100000, // ₹1,000/week -> ₹4,000 for 28 days
      attendanceRecords: records,
    });

    expect(res.payableDays).toBe(30);
    expect(res.incentiveEarnedPaise).toBe(500000);
    expect(res.weeklyIncentiveEarnedPaise).toBe(400000);
    expect(res.grossEarnedPaise).toBe(4400000);
  });
});

describe("Sunday 9 AM IST attendance check", () => {
  it("skips non-Sunday dates and Sundays before 9:00 AM IST", async () => {
    // 2026-12-17 10:00 IST (Thursday) -> skipped
    const thu = await ensureSundayAttendanceAutoFilled({
      now: new Date("2026-12-17T04:30:00.000Z"),
    });
    expect(thu.triggered).toBe(false);
    expect(thu.reason).toBe("Not Sunday");

    // 2026-12-20 08:30 IST (Sunday 03:00 UTC) -> skipped before 9 AM IST
    const sunEarly = await ensureSundayAttendanceAutoFilled({
      now: new Date("2026-12-20T03:00:00.000Z"),
    });
    expect(sunEarly.triggered).toBe(false);
    expect(sunEarly.reason).toBe("Before 09:00 AM IST");

    // Verify IST date parser on 09:00 AM IST Sunday (2026-12-20 03:30 UTC)
    const ist = getISTDateTime(new Date("2026-12-20T03:30:00.000Z"));
    expect(ist.dateStr).toBe("2026-12-20");
    expect(ist.hour).toBe(9);
    expect(ist.dayOfWeek).toBe(0);
  });
});
