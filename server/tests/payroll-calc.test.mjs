import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { calculateEmployeePayroll } = require("../src/lib/payroll-calc");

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
  it("handles 28-day month (Feb 2026) with full attendance", () => {
    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-02",
      attendanceRecords: makeFullMonthAttendance("2026-02", 28),
    });
    expect(res.totalDaysInMonth).toBe(28);
    expect(res.payableDays).toBe(28);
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
    expect(res.payableDays).toBe(27);
    expect(res.grossEarnedPaise).toBe(2700000);
    expect(res.netPayPaise).toBe(2500000);
  });

  it("handles 31-day month (Dec 2026) with mid-month joining", () => {
    const records = makeFullMonthAttendance("2026-12", 31);
    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-12",
      dateOfJoining: "2026-12-16",
      monthlyGrossPaise: 3100000,
      basicPaise: 1550000,
      hraPaise: 775000,
      allowancesPaise: 775000,
      attendanceRecords: records,
    });

    expect(res.totalDaysInMonth).toBe(31);
    expect(res.payableDays).toBe(16);
    expect(res.grossEarnedPaise).toBe(1600000);
  });

  it("applies overtime, bonus, late-mark penalty, and adjustments", () => {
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

    expect(res.overtimePaise).toBe(90000);
    expect(res.latePenaltyPaise).toBe(50000);
    expect(res.totalDeductionsPaise).toBe(180000 + 20000 + 100000 + 50000);
    expect(res.netPayPaise).toBe(3000000 + 90000 + 500000 - 350000);
  });

  it("prorates DA and Sales Incentive with paid leave (no deduction) and half day (half deduct)", () => {
    // 30-day month (Apr 2026): 28 PRESENT + 1 PAID_LEAVE (no deduction) + 1 HALF_DAY (0.5 deduction) = 29.5 payable days
    const records = makeFullMonthAttendance("2026-04", 30);
    records[4] = { date: "2026-04-05", status: "PAID_LEAVE" };
    records[9] = { date: "2026-04-10", status: "HALF_DAY" };

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-04",
      monthlyGrossPaise: 6000000, // ₹60,000 = Basic 25k + HRA 15k + DA 10k + Allowances 5k + Sales Incentive 5k
      basicPaise: 2500000,
      hraPaise: 1500000,
      daPaise: 1000000,
      allowancesPaise: 500000,
      incentivePaise: 500000,
      attendanceRecords: records,
    });

    expect(res.paidLeaveDays).toBe(1);
    expect(res.halfDays).toBe(1);
    expect(res.payableDays).toBe(29.5);
    expect(res.grossEarnedPaise).toBe(5900000); // ₹59,000 (0.5 day deducted = ₹1,000)
    expect(res.daEarnedPaise).toBe(Math.round(1000000 * (29.5 / 30)));
    expect(res.incentiveEarnedPaise).toBe(Math.round(500000 * (29.5 / 30)));
  });
});
