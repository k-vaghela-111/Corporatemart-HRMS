import React, { useEffect, useMemo, useState } from "react";
import { Card } from "./ui/primitives";
import { Pagination } from "./ui/pagination";
import { EMPTY_ARRAY, getCurrentMonth, getDaysInMonth } from "../lib/utils";

const VALID_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const ATTENDANCE_STATUS_LABELS = {
    PRESENT: "Present",
    WFH: "WFH (Work From Home)",
    HALF_DAY: "Half Day",
    PAID_LEAVE: "Paid Leave",
    UNPAID_LEAVE: "Unpaid Leave",
    ABSENT: "Absent",
    WEEKLY_OFF: "Weekly Off",
    HOLIDAY: "Holiday",
};

export const ATTENDANCE_SHORT_CODE = {
    PRESENT: { code: "P", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300" },
    WFH: { code: "W", cls: "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300" },
    HALF_DAY: { code: "HD", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300" },
    PAID_LEAVE: { code: "PL", cls: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300" },
    UNPAID_LEAVE: { code: "UL", cls: "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300" },
    ABSENT: { code: "A", cls: "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300" },
    WEEKLY_OFF: { code: "WO", cls: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" },
    HOLIDAY: { code: "H", cls: "bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300" },
};

export const MonthlyAttendanceGrid = React.memo(function MonthlyAttendanceGrid({ month, employees = EMPTY_ARRAY, records = EMPTY_ARRAY, title = "Monthly Attendance Grid", emptyText = "No attendance records found for this filter.", pageSize = 10 }) {
    const safeMonth = VALID_MONTH_RE.test(String(month || "")) ? String(month) : getCurrentMonth();
    const [page, setPage] = useState(1);
    const empIdsKey = useMemo(
        () => employees.map((e) => String(e.employeeId || e._id || "")).join("|"),
        [employees]
    );
    useEffect(() => {
        setPage(1);
    }, [safeMonth, empIdsKey]);

    const days = useMemo(() => {
        const match = VALID_MONTH_RE.exec(safeMonth);
        const yy = Number(match[1]);
        const mm = Number(match[2]);
        const count = getDaysInMonth(safeMonth);
        return Array.from({ length: count }, (_, i) => {
            const day = i + 1;
            return {
                day,
                dStr: `${safeMonth}-${String(day).padStart(2, "0")}`,
                isSun: new Date(yy, mm - 1, day).getDay() === 0,
            };
        });
    }, [safeMonth]);

    const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(employees.length / pageSize)) : 1;
    const safePage = Math.min(page, totalPages);
    const visibleEmployees = pageSize > 0
        ? employees.slice((safePage - 1) * pageSize, safePage * pageSize)
        : employees;
    const recMap = useMemo(() => {
        const m = new Map();
        for (const r of records) {
            m.set(`${String(r.employeeId)}:${r.date}`, r);
        }
        return m;
    }, [records]);

    return (
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">{title}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Day-by-day attendance overview for {safeMonth}.</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {Object.entries(ATTENDANCE_SHORT_CODE).map(([key, meta]) => (
              <span key={key} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold ${meta.cls}`}>
                <span>{meta.code}</span>
                <span className="opacity-80 font-normal">{ATTENDANCE_STATUS_LABELS[key] || key.replace(/_/g, " ")}</span>
              </span>
            ))}
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-orange-100 text-orange-800 ring-1 ring-orange-400/70 dark:bg-orange-900/40 dark:text-orange-300">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0"/>
              <span className="opacity-90 font-normal">Late Coming</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-amber-100 text-amber-800 ring-1 ring-amber-400/70 dark:bg-amber-900/40 dark:text-amber-300">
              <span>EL</span>
              <span className="opacity-90 font-normal">Early Going</span>
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-3.5 py-2.5 text-left sticky left-0 z-10 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">Employee</th>
                {days.map(({ day, dStr, isSun }) => (
                  <th key={dStr} className={`px-1.5 py-2.5 text-center min-w-8 ${isSun ? "text-sky-600 dark:text-sky-400 font-bold" : ""}`}>
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {visibleEmployees.length === 0 ? (
                <tr>
                  <td colSpan={days.length + 1} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                    {emptyText}
                  </td>
                </tr>
              ) : visibleEmployees.map((emp) => {
                const empId = String(emp.employeeId || emp._id);
                const code = emp.employeeCode || "";
                const name = emp.fullName || emp.personal?.fullName || emp.employeeName || "";
                return (
                  <tr key={empId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-3.5 py-2.5 font-medium whitespace-nowrap sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100">
                      {code && <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mr-1.5">{code}</span>}
                      {name}
                    </td>
                    {days.map(({ dStr }) => {
                        const rec = recMap.get(`${empId}:${dStr}`);
                        const meta = rec ? ATTENDANCE_SHORT_CODE[rec.status] : null;
                        const isLate = Boolean(rec?.lateComing || rec?.lateMark);
                        const isEarly = Boolean(rec?.earlyGoing);
                        const ringCls = isLate ? "ring-1 ring-orange-500" : isEarly ? "ring-1 ring-amber-500" : "";
                        const tooltip = rec ? [
                            ATTENDANCE_STATUS_LABELS[rec.status] || rec.status,
                            rec.inTime ? `In: ${rec.inTime}` : "",
                            rec.outTime ? `Out: ${rec.outTime}` : "",
                            isLate ? "Late Coming" : "",
                            isEarly ? "Early Going" : "",
                        ].filter(Boolean).join(" · ") : "";
                        return (
                          <td key={dStr} className="p-1 text-center">
                            {meta ? (
                              <span title={tooltip} className={`inline-flex items-center justify-center gap-0.5 min-w-6 px-1 py-0.5 rounded text-[10px] font-bold ${meta.cls} ${ringCls}`}>
                                <span>{meta.code}</span>
                                {isLate && <span className="w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0" aria-label="Late Coming"/>}
                                {isEarly && <span className="text-[8.5px] leading-none text-amber-700 dark:text-amber-300">EL</span>}
                              </span>
                            ) : (
                              <span className="text-slate-300 dark:text-slate-600">-</span>
                            )}
                          </td>
                        );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {pageSize > 0 && <Pagination page={safePage} totalItems={employees.length} pageSize={pageSize} onPageChange={setPage}/>}
      </Card>
    );
});
