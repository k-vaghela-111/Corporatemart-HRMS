import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, RotateCcw, Search, AlertTriangle } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Select, StatusBadge } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { MonthlyAttendanceGrid } from "../components/monthly-attendance-grid";
import { getCurrentMonth, getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

export default function BdmAttendanceReportPage() {
    const [month, setMonth] = useState(getCurrentMonth());
    const [department, setDepartment] = useState("ALL");
    const [search, setSearch] = useState("");
    const deferredSearch = useDeferredValue(search);
    const [logFilter, setLogFilter] = useState("ALL");
    const [dateFilter, setDateFilter] = useState("");
    const [logPage, setLogPage] = useState(1);
    const LOG_PAGE_SIZE = 10;
    const initDateRef = useRef(false);

    const { data: meData } = useQuery({
        queryKey: ["auth-me"],
        queryFn: () => fetch("/api/auth/me", { credentials: "include" }).then((r) => r.json()),
    });
    const user = meData?.user;
    const isEmployee = user?.role === "EMPLOYEE";

    useEffect(() => {
        if (!user || initDateRef.current)
            return;
        initDateRef.current = true;
        if (user.role !== "EMPLOYEE") {
            setDateFilter(getTodayDate());
        }
    }, [user]);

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
        if (dateFilter && l.date !== dateFilter)
            return false;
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
    }), [dailyLogs, logFilter, dateFilter]);

    useEffect(() => {
        setLogPage(1);
    }, [month, department, deferredSearch, logFilter, dateFilter]);

    const logTotalPages = Math.max(1, Math.ceil(filteredLogs.length / LOG_PAGE_SIZE));
    const safeLogPage = Math.min(logPage, logTotalPages);
    const paginatedLogs = filteredLogs.slice((safeLogPage - 1) * LOG_PAGE_SIZE, safeLogPage * LOG_PAGE_SIZE);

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
                  : "Track monthly attendance calendar, daily logs, WFH, half-days, and exceptions."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-full sm:w-44"/>
            <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={!rows.length}>
              <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
            </Button>
          </div>
        </div>

        {!isEmployee && (
          <Card className="p-4">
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
          </Card>
        )}

        <MonthlyAttendanceGrid
          month={month}
          employees={isEmployee ? (empProfile ? [{ employeeId: empProfile._id, employeeCode: empProfile.employeeCode, fullName: empProfile.personal?.fullName || user?.name }] : rows) : rows}
          records={dailyLogs}
          title={`Monthly Attendance Calendar (${month})`}
        />

        {isEmployee && (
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
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <Input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDateFilter(val);
                    if (val && val.slice(0, 7) !== month) {
                        setMonth(val.slice(0, 7));
                    }
                  }}
                  className="w-40 h-8 text-xs"
                  title="Filter by date"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDateFilter((prev) => (prev ? "" : getTodayDate()))}
                  className="h-8 text-xs px-2.5 whitespace-nowrap"
                >
                  {dateFilter ? "All Dates" : "Today"}
                </Button>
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
                {paginatedLogs.length === 0 ? (
                  <tr>
                    <td colSpan={isEmployee ? 3 : 4} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                      No attendance logs found for this filter in {month}.
                    </td>
                  </tr>
                ) : paginatedLogs.map((l) => (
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
          <Pagination page={safeLogPage} totalItems={filteredLogs.length} pageSize={LOG_PAGE_SIZE} onPageChange={setLogPage}/>
        </Card>
        )}
      </div>
    );
}
