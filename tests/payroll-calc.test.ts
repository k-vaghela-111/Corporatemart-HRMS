import { describe, it, expect } from "vitest";
import { calculateEmployeePayroll } from "../src/lib/payroll-calc";

const baseInput = {
  dateOfJoining: "2026-01-01",
  monthlyGrossPaise: 3000000, // ₹30,000
  basicPaise: 1500000,
  hraPaise: 750000,
  allowancesPaise: 750000,
  pfPaise: 180000, // ₹1,800
  esiPaise: 0,
  ptPaise: 20000, // ₹200
  tdsPaise: 0,
  workingDaysMode: "calendar_days" as const,
  weeklyOffDays: [0], // Sunday
  holidayDates: [] as string[],
  latePenaltyPerMarkPaise: 25000, // ₹250
  overtimeHourlyRatePaise: 30000, // ₹300/hr
};

function makeFullMonthAttendance(month: string, days: number) {
  return Array.from({ length: days }, (_, i) => ({
    date: `${month}-${String(i + 1).padStart(2, "0")}`,
    status: "PRESENT" as const,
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
    expect(res.netPayPaise).toBe(3000000 - 200000); // ₹28,000
  });

  it("handles 30-day month (Apr 2026) with half days and unpaid leave", () => {
    const records = makeFullMonthAttendance("2026-04", 30);
    // 2 half days (-1.0 day) + 2 unpaid leaves (-2.0 days) => 27 payable days
    records[2] = { date: "2026-04-03", status: "HALF_DAY" as never };
    records[3] = { date: "2026-04-04", status: "HALF_DAY" as never };
    records[4] = { date: "2026-04-05", status: "UNPAID_LEAVE" as never };
    records[5] = { date: "2026-04-06", status: "UNPAID_LEAVE" as never };

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-04",
      attendanceRecords: records,
    });

    expect(res.totalDaysInMonth).toBe(30);
    expect(res.payableDays).toBe(27);
    expect(res.grossEarnedPaise).toBe(2700000); // 27/30 * 30,000
    expect(res.netPayPaise).toBe(2500000);
  });

  it("handles 31-day month (Dec 2026) with mid-month joining", () => {
    // Joined Dec 16 => 16 days in employment window (Dec 16..31)
    const records = makeFullMonthAttendance("2026-12", 31);
    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-12",
      dateOfJoining: "2026-12-16",
      monthlyGrossPaise: 3100000, // ₹31,000 => ₹1,000/day
      basicPaise: 1550000,
      hraPaise: 775000,
      allowancesPaise: 775000,
      attendanceRecords: records,
    });

    expect(res.totalDaysInMonth).toBe(31);
    expect(res.payableDays).toBe(16);
    expect(res.grossEarnedPaise).toBe(1600000); // ₹16,000
  });

  it("applies overtime, bonus, late-mark penalty, and adjustments", () => {
    const records = makeFullMonthAttendance("2026-11", 30).map((r, i) => ({
      ...r,
      overtimeHours: i === 0 ? 3 : 0, // 3 hrs * ₹300 = ₹900
      lateMark: i === 1 || i === 2, // 2 late marks * ₹250 = ₹500
    }));

    const res = calculateEmployeePayroll({
      ...baseInput,
      month: "2026-11",
      attendanceRecords: records,
      adjustments: {
        bonusPaise: 500000, // ₹5,000
        advanceEmiPaise: 100000, // ₹1,000
      },
    });

    expect(res.overtimePaise).toBe(90000);
    expect(res.latePenaltyPaise).toBe(50000);
    expect(res.totalDeductionsPaise).toBe(180000 + 20000 + 100000 + 50000);
    expect(res.netPayPaise).toBe(3000000 + 90000 + 500000 - 350000);
  });
});
