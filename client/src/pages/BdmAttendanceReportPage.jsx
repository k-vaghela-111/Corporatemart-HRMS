import React, { useDeferredValue, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, RotateCcw, Search, AlertTriangle } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Select, StatusBadge } from "../components/ui/primitives";
import { getCurrentMonth } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

export default function BdmAttendanceReportPage() {
    const [month, setMonth] = useState(getCurrentMonth());
    const [department, setDepartment] = useState("ALL");
    const [search, setSearch] = useState("");
    const deferredSearch = useDeferredValue(search);
    const [logFilter, setLogFilter] = useState("ALL");

    const { data: meData } = useQuery({
        queryKey: ["auth-me"],
        queryFn: () => fetch("/api/auth/me", { credentials: "include" }).then((r) => r.json()),
    });
    const user = meData?.user;
    const isEmployee = user?.role === "EMPLOYEE";

    const { data: profileData } = useQuery({
        queryKey: ["employee-me"],
        queryFn: () => fetch("/api/employees/me", { credentials: "include" }).then((r) => r.json()),
        enabled: isEmployee,
    });

    const { data: reportData, isLoading } = useQuery({
        queryKey: ["bdm-report", month, department, deferredSearch],
        queryFn: () => fetch(`/api/attendance/bdm-report?month=${encodeURIComponent(month)}&department=${encodeURIComponent(department)}&search=${encodeURIComponent(deferredSearch)}`, { credentials: "include" }).then((r) => r.json()),
        enabled: Boolean(user),
    });

    const rows = reportData?.rows || [];
    const dailyLogs = reportData?.dailyLogs || [];
    const empProfile = profileData?.employee;

    const departments = useMemo(() => Array.from(new Set(rows.map((r) => r.department).filter(Boolean))).sort(), [rows]);

    const filteredLogs = useMemo(() => dailyLogs.filter((l) => {
        if (logFilter === "LATE")
            return l.lateComing;
        if (logFilter === "EARLY")
            return l.earlyGoing;
        if (logFilter === "WFH")
            return l.status === "WFH";
        if (logFilter === "HALF_DAY")
            return l.status === "HALF_DAY";
        if (logFilter === "LEAVE")
            return l.status === "PAID_LEAVE" || l.status === "UNPAID_LEAVE";
        return true;
    }), [dailyLogs, logFilter]);

    function handleExportExcel() {
        if (isEmployee) {
            exportToExcel(`my-bdm-attendance-${month}.xlsx`, `Attendance ${month}`, [
                { header: "Date", key: "date" },
                { header: "Status", key: "status" },
                { header: "Late Coming", value: (r) => (r.lateComing ? "Yes" : "No") },
                { header: "Early Going", value: (r) => (r.earlyGoing ? "Yes" : "No") },
                { header: "Remarks", key: "remarks" },
            ], filteredLogs);
        }
        else {
            exportToExcel(`bdm-attendance-report-${month}.xlsx`, `BDM Report ${month}`, [
                { header: "Emp ID", key: "employeeCode" },
                { header: "Employee Name", key: "fullName" },
                { header: "Department", key: "department" },
                { header: "Present", key: "presentDays" },
                { header: "WFH", key: "wfhDays" },
                { header: "Half-Day", key: "halfDays" },
                { header: "Leave", key: "leaveDays" },
                { header: "Absent", key: "absentDays" },
                { header: "Late Coming", key: "lateComingCount" },
                { header: "Early Going", key: "earlyGoingCount" },
            ], rows);
        }
    }

    const totalKpis = rows.reduce(
        (acc, r) => ({
            present: acc.present + r.presentDays,
            wfh: acc.wfh + r.wfhDays,
            halfDay: acc.halfDay + r.halfDays,
            leave: acc.leave + r.leaveDays,
            absent: acc.absent + r.absentDays,
            late: acc.late + r.lateComingCount,
            early: acc.early + r.earlyGoingCount,
        }),
        { present: 0, wfh: 0, halfDay: 0, leave: 0, absent: 0, late: 0, early: 0 }
    );

    if (isLoading) {
        return <BrandedLoader label="Loading BDM attendance report..."/>;
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {isEmployee ? "My BDM Attendance Dashboard" : "BDM Attendance Report Dashboard"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isEmployee && empProfile
                  ? `${empProfile.employeeCode} · ${empProfile.employment?.department} (${empProfile.employment?.designation}) · Shift 09:30 – 18:30`
                  : "Track leaves, half-days, WFH, late coming, and early going across all departments."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44"/>
            <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={!rows.length}>
              <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
              { label: "Present", value: totalKpis.present, cls: "text-emerald-600" },
              { label: "WFH", value: totalKpis.wfh, cls: "text-sky-600" },
              { label: "Half-Day", value: totalKpis.halfDay, cls: "text-amber-600" },
              { label: "Leave", value: totalKpis.leave, cls: "text-indigo-600" },
              { label: "Absent", value: totalKpis.absent, cls: "text-rose-600" },
              { label: "Late Coming", value: totalKpis.late, cls: "text-orange-600" },
              { label: "Early Going", value: totalKpis.early, cls: "text-amber-700 dark:text-amber-400" },
          ].map((k) => (
            <Card key={k.label} className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{k.label}</p>
              <p className={`text-2xl font-bold tabular-nums mt-1 ${k.cls}`}>{k.value}</p>
            </Card>
          ))}
        </div>

        {!isEmployee && (
          <Card className="p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
                <Input placeholder="Filter by Emp ID, name, or team..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10"/>
              </div>
              <Select value={department} onChange={(e) => setDepartment(e.target.value)} className="sm:w-48">
                <option value="ALL">All Teams / Departments</option>
                {departments.map((d) => <option key={d} value={d}>{d}</option>)}
              </Select>
              {(search || department !== "ALL") && (
                <Button size="sm" variant="outline" onClick={() => { setSearch(""); setDepartment("ALL"); }}>
                  <RotateCcw className="w-3.5 h-3.5"/> Clear
                </Button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase text-slate-500 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-3 py-3 text-center">Present</th>
                    <th className="px-3 py-3 text-center">WFH</th>
                    <th className="px-3 py-3 text-center">Half-Day</th>
                    <th className="px-3 py-3 text-center">Leave</th>
                    <th className="px-3 py-3 text-center">Absent</th>
                    <th className="px-3 py-3 text-center">Late Coming</th>
                    <th className="px-3 py-3 text-center">Early Going</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {rows.length === 0 ? (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500">No active employees found.</td></tr>
                  ) : rows.map((r) => (
                    <tr key={r.employeeId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                      <td className="px-4 py-3">
                        <div className="font-semibold">{r.fullName}</div>
                        <div className="text-xs text-slate-500">{r.employeeCode} · {r.department}</div>
                      </td>
                      <td className="px-3 py-3 text-center font-semibold text-emerald-600 tabular-nums">{r.presentDays}</td>
                      <td className="px-3 py-3 text-center font-semibold text-sky-600 tabular-nums">{r.wfhDays}</td>
                      <td className="px-3 py-3 text-center font-semibold text-amber-600 tabular-nums">{r.halfDays}</td>
                      <td className="px-3 py-3 text-center font-semibold text-indigo-600 tabular-nums">{r.leaveDays}</td>
                      <td className="px-3 py-3 text-center font-semibold text-rose-600 tabular-nums">{r.absentDays}</td>
                      <td className="px-3 py-3 text-center font-semibold text-orange-600 tabular-nums">{r.lateComingCount}</td>
                      <td className="px-3 py-3 text-center font-semibold text-amber-700 dark:text-amber-400 tabular-nums">{r.earlyGoingCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        <Card className="overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Daily Attendance &amp; Exception Log ({filteredLogs.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tracks late coming, early going, WFH, half-days, and leaves.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                  { id: "ALL", label: "All" },
                  { id: "LATE", label: "Late Coming" },
                  { id: "EARLY", label: "Early Going" },
                  { id: "WFH", label: "WFH" },
                  { id: "HALF_DAY", label: "Half-Day" },
                  { id: "LEAVE", label: "Leaves" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLogFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${logFilter === f.id
                      ? "bg-sky-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase text-slate-500 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  {!isEmployee && <th className="px-4 py-3">Employee</th>}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={isEmployee ? 3 : 4} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                      No attendance logs found for this filter in {month}.
                    </td>
                  </tr>
                ) : filteredLogs.map((l) => (
                  <tr key={l._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{l.date}</td>
                    {!isEmployee && (
                      <td className="px-4 py-3">
                        <div className="font-medium">{l.employeeName}</div>
                        <div className="text-xs text-slate-500">{l.employeeCode} · {l.department}</div>
                      </td>
                    )}
                    <td className="px-4 py-3"><StatusBadge status={l.status}/></td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {l.lateComing && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300">Late Coming</span>}
                        {l.earlyGoing && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">Early Going</span>}
                        {!l.lateComing && !l.earlyGoing && (
                          <span className="text-xs text-slate-400">On Track</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
}
