import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, RotateCcw, Search, CalendarDays, CheckCircle2, XCircle, Laptop, Plane, Clock, AlertCircle, LogOut, Camera, MapPin, ShieldCheck } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Select, StatusBadge } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { MonthlyAttendanceGrid } from "../components/monthly-attendance-grid";
import { WfhFacePunchModal, WfhPunchDetailsModal } from "../components/wfh-face-punch";
import { useBranch, useToast } from "../components/providers";
import { apiJson } from "../lib/api";
import { useDebounce } from "../lib/use-debounce";
import { DEPARTMENTS, EMPTY_ARRAY, getCurrentMonth, getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";

const IST_CLOCK_FORMATTER = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
});

function getISTClockLabel() {
    return IST_CLOCK_FORMATTER.format(new Date());
}

function IstClock() {
    const [clock, setClock] = useState(getISTClockLabel);
    useEffect(() => {
        const timer = setInterval(() => setClock(getISTClockLabel()), 1000);
        return () => clearInterval(timer);
    }, []);
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 tabular-nums">
        <Clock className="w-3 h-3"/> {clock} IST
      </span>
    );
}

export default function BdmAttendanceReportPage() {
    const qc = useQueryClient();
    const { toast } = useToast();
    const { branch } = useBranch();
    const [month, setMonth] = useState(getCurrentMonth());
    const [department, setDepartment] = useState("ALL");
    const [search, setSearch] = useState("");
    const debouncedSearch = useDebounce(search, 280);
    const deferredSearch = useDeferredValue(search);
    const [logFilter, setLogFilter] = useState("ALL");
    const [dateFilter, setDateFilter] = useState("");
    const [dayDashDate, setDayDashDate] = useState(getTodayDate());
    const [logPage, setLogPage] = useState(1);
    const [punchModalType, setPunchModalType] = useState(null);
    const [wfhDetailRec, setWfhDetailRec] = useState(null);
    const [exporting, setExporting] = useState(false);
    const exportLockRef = useRef(false);
    const LOG_PAGE_SIZE = 10;
    const initDateRef = useRef(false);

    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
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
        queryFn: ({ signal }) => apiJson("/api/employees/me", { signal }),
        enabled: isEmployee,
    });

    const { data: wfhData } = useQuery({
        queryKey: ["wfh-today"],
        queryFn: ({ signal }) => apiJson("/api/attendance/wfh-today", { signal }),
        enabled: isEmployee,
    });

    const empProfile = profileData?.employee;
    const isChennaiView = isEmployee
        ? (wfhData?.branch === "CHENNAI" || empProfile?.branch === "CHENNAI")
        : branch === "CHENNAI";
    const isWfhEmployee = isEmployee && (isChennaiView || Boolean(wfhData?.faceAttendanceRequired) || wfhData?.workMode === "WFH");
    const wfhTodayRec = wfhData?.record || null;

    const { data: reportData, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["bdm-report", month, department, isEmployee ? "" : debouncedSearch],
        queryFn: ({ signal }) => apiJson(`/api/attendance/bdm-report?month=${encodeURIComponent(month)}&department=${encodeURIComponent(department)}${!isEmployee && debouncedSearch.trim() ? `&search=${encodeURIComponent(debouncedSearch.trim())}` : ""}`, { signal }),
        enabled: Boolean(user),
        placeholderData: keepPreviousData,
    });

    const allRows = reportData?.rows || EMPTY_ARRAY;
    const allDailyLogs = reportData?.dailyLogs || EMPTY_ARRAY;
    const rows = useMemo(() => {
        const q = deferredSearch.trim().toLowerCase();
        if (!q || isEmployee)
            return allRows;
        return allRows.filter((r) => `${r.employeeCode} ${r.fullName} ${r.department || ""}`.toLowerCase().includes(q));
    }, [allRows, deferredSearch, isEmployee]);
    const dailyLogs = useMemo(() => {
        const q = deferredSearch.trim().toLowerCase();
        if (!q || isEmployee)
            return allDailyLogs;
        const allowedIds = new Set(rows.map((r) => String(r.employeeId)));
        return allDailyLogs.filter((l) => allowedIds.has(String(l.employeeId)));
    }, [allDailyLogs, rows, deferredSearch, isEmployee]);

    const departments = useMemo(() => Array.from(new Set([...DEPARTMENTS, ...allRows.map((r) => r.department).filter(Boolean)])).sort(), [allRows]);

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

    const dayWiseSummary = useMemo(() => {
        if (isEmployee)
            return EMPTY_ARRAY;
        const map = new Map();
        for (const l of allDailyLogs) {
            if (!map.has(l.date)) {
                map.set(l.date, { date: l.date, present: 0, absent: 0, wfh: 0, leave: 0, halfDay: 0, late: 0, early: 0 });
            }
            const b = map.get(l.date);
            if (l.status === "PRESENT") b.present++;
            else if (l.status === "ABSENT") b.absent++;
            else if (l.status === "WFH") b.wfh++;
            else if (l.status === "PAID_LEAVE" || l.status === "UNPAID_LEAVE") b.leave++;
            else if (l.status === "HALF_DAY") b.halfDay++;
            if (l.lateComing) b.late++;
            if (l.earlyGoing) b.early++;
        }
        return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
    }, [allDailyLogs, isEmployee]);

    const selectedDayStats = useMemo(() => {
        return dayWiseSummary.find((d) => d.date === dayDashDate) || {
            date: dayDashDate,
            present: 0,
            absent: 0,
            wfh: 0,
            leave: 0,
            halfDay: 0,
            late: 0,
            early: 0,
        };
    }, [dayWiseSummary, dayDashDate]);

    const spotlightEmployee = !isEmployee && rows.length === 1 && (deferredSearch.trim() || department !== "ALL") ? rows[0] : null;
    const spotlightLogs = useMemo(() => {
        if (!spotlightEmployee)
            return [];
        return dailyLogs.filter((l) => String(l.employeeId) === String(spotlightEmployee.employeeId));
    }, [spotlightEmployee, dailyLogs]);

    async function handleExportExcel() {
        if (exportLockRef.current)
            return;
        if (!isEmployee && !rows.length)
            return;
        exportLockRef.current = true;
        setExporting(true);
        try {
            if (isEmployee) {
                await Promise.resolve(exportToExcel(`my-bdm-attendance-${month}.xlsx`, `Attendance ${month}`, [
                    { header: "Date", key: "date" },
                    { header: "Status", key: "status" },
                    { header: "Late Coming", value: (r) => (r.lateComing ? "Yes" : "No") },
                    { header: "Early Going", value: (r) => (r.earlyGoing ? "Yes" : "No") },
                    { header: "Remarks", key: "remarks" },
                ], filteredLogs));
            }
            else {
                await Promise.resolve(exportToExcel(`bdm-attendance-report-${month}.xlsx`, `BDM Report ${month}`, [
                    { header: "Emp ID", key: "employeeCode" },
                    { header: "Employee Name", key: "fullName" },
                    { header: "Department", key: "department" },
                    { header: "Present", value: (r) => isChennaiView ? (r.presentDays || 0) + (r.wfhDays || 0) : (r.presentDays || 0) },
                    ...(!isChennaiView ? [{ header: "WFH", key: "wfhDays" }] : []),
                    { header: "Half-Day", key: "halfDays" },
                    { header: "Leave", key: "leaveDays" },
                    { header: "Absent", key: "absentDays" },
                    { header: "Late Coming", key: "lateComingCount" },
                    { header: "Early Going", key: "earlyGoingCount" },
                ], rows));
            }
        }
        catch {
            toast("Failed to export attendance report Excel file", "error");
        }
        finally {
            exportLockRef.current = false;
            setExporting(false);
        }
    }

    const showWfhColumn = isWfhEmployee || filteredLogs.some((l) => l.wfhCheckIn || l.wfhCheckOut);

    if (isLoading) {
        return <BrandedLoader label="Loading BDM attendance report..."/>;
    }

    if (isError && !reportData) {
        return (
          <Card className="p-8 text-center space-y-3 max-w-lg mx-auto my-8">
            <p className="text-base font-bold text-slate-900 dark:text-white">Failed to load attendance report</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {error?.message || "Unable to fetch attendance data. Please try again."}
            </p>
            <div className="pt-1">
              <Button type="button" onClick={() => refetch()}>Retry</Button>
            </div>
          </Card>
        );
    }

    return (
      <div className="space-y-6">
        {isError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40 px-4 py-3 text-xs flex items-center justify-between gap-2 text-rose-800 dark:text-rose-200">
            <span>{error?.message || "Failed to refresh attendance report."}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
          </div>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex flex-wrap items-center gap-2">
              <span>{isEmployee ? "My Attendance Dashboard" : "Employee Attendance Dashboard"}</span>
              {isWfhEmployee && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {isChennaiView ? "Chennai Branch" : "WFH"}
                </span>
              )}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isEmployee && empProfile
                  ? `${empProfile.employeeCode} · ${empProfile.employment?.department} (${empProfile.employment?.designation}) · Shift 09:30 – 18:30 (9 hrs · Grace 09:45)`
                  : isChennaiView
                      ? "View day-wise attendance summary, monthly calendar, Chennai Branch face punches, half-days, late marks, and early going."
                      : "View day-wise attendance summary, monthly calendar, work-from-home, half-days, late marks, and early going."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Input type="month" value={month} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} className="w-full sm:w-44"/>
            {!isEmployee && (
              <Button variant="outline" size="sm" loading={exporting} onClick={handleExportExcel} disabled={!rows.length || exporting}>
                <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
              </Button>
            )}
          </div>
        </div>

        {isWfhEmployee && (
          <Card className="p-5 sm:p-6 border-2 border-indigo-200/80 dark:border-indigo-800/70 bg-gradient-to-br from-white via-indigo-50/30 to-sky-50/40 dark:from-slate-900 dark:via-indigo-950/20 dark:to-sky-950/20 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                    <Camera className="w-3 h-3"/> {isChennaiView ? "Chennai Branch Face-Scan Attendance" : "WFH Face-Scan Attendance"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {wfhData?.today || getTodayDate()}
                  </span>
                  <IstClock/>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0"/>
                  Shift <strong>09:30 – 18:30</strong> · Grace up to <strong>09:45</strong> · Min <strong>9 hrs</strong> · Live face scan &amp; GPS required for both In &amp; Out.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!wfhData?.locked && !wfhTodayRec?.inTime && (
                  <Button onClick={() => setPunchModalType("IN")} className="bg-emerald-600 hover:bg-emerald-500 text-white">
                    <Camera className="w-4 h-4"/> Face Scan Check-In
                  </Button>
                )}
                {!wfhData?.locked && wfhTodayRec?.inTime && !wfhTodayRec?.outTime && (
                  <Button onClick={() => setPunchModalType("OUT")} className="bg-sky-600 hover:bg-sky-500 text-white">
                    <Camera className="w-4 h-4"/> Face Scan Check-Out
                  </Button>
                )}
                {wfhTodayRec?.inTime && wfhTodayRec?.outTime && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4"/> Today&apos;s {isChennaiView ? "Chennai Branch" : "WFH"} Attendance Complete
                  </span>
                )}
                {(wfhTodayRec?.wfhCheckIn || wfhTodayRec?.wfhCheckOut) && (
                  <Button variant="outline" size="sm" onClick={() => setWfhDetailRec({ ...wfhTodayRec, employeeName: empProfile?.personal?.fullName || user?.name })}>
                    <MapPin className="w-3.5 h-3.5 text-sky-600"/> View Face &amp; Map
                  </Button>
                )}
              </div>
            </div>

            {wfhData?.locked && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0"/>
                <span>{wfhData.lockReason || "Attendance is currently locked."}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Today&apos;s Check-In</span>
                  <div className="flex items-center gap-1.5">
                    {wfhTodayRec?.lateMark && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">Late Mark</span>
                    )}
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {wfhTodayRec?.inTime || "--:--"}
                    </span>
                  </div>
                </div>
                {wfhTodayRec?.wfhCheckIn ? (
                  <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5"/>
                    <span className="line-clamp-2">
                      {wfhTodayRec.wfhCheckIn.locationLabel || `${wfhTodayRec.wfhCheckIn.lat?.toFixed(5)}, ${wfhTodayRec.wfhCheckIn.lng?.toFixed(5)}`}
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-slate-400">
                    {wfhTodayRec?.inTime ? `Recorded without ${isChennaiView ? "Chennai Branch" : "WFH"} face scan.` : "Not checked in yet."}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Today&apos;s Check-Out</span>
                  <div className="flex items-center gap-1.5">
                    {wfhTodayRec?.earlyGoing && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300">Early Leaving</span>
                    )}
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {wfhTodayRec?.outTime || "--:--"}
                    </span>
                  </div>
                </div>
                {wfhTodayRec?.wfhCheckOut ? (
                  <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5"/>
                    <span className="line-clamp-2">
                      {wfhTodayRec.wfhCheckOut.locationLabel || `${wfhTodayRec.wfhCheckOut.lat?.toFixed(5)}, ${wfhTodayRec.wfhCheckOut.lng?.toFixed(5)}`}
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-slate-400">
                    {wfhTodayRec?.outTime ? `Recorded without ${isChennaiView ? "Chennai Branch" : "WFH"} face scan.` : wfhTodayRec?.inTime ? "Pending check-out after shift completion." : "Check in first to enable check-out."}
                  </p>
                )}
              </div>
            </div>
          </Card>
        )}

        {!isEmployee && (
          <Card className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-sky-600"/> Day-Wise Attendance Dashboard
                </h2>
                <p className="text-xs text-slate-500">
                  Daily summary for <strong>{dayDashDate}</strong> and day-by-day breakdown for {month}.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={dayDashDate}
                  onChange={(e) => {
                      const val = e.target.value;
                      if (val) {
                          setDayDashDate(val);
                          if (val.slice(0, 7) !== month)
                              setMonth(val.slice(0, 7));
                      }
                  }}
                  className="w-44"
                />
                <Button type="button" size="sm" variant="outline" onClick={() => { const t = getTodayDate(); setDayDashDate(t); setMonth(t.slice(0, 7)); }}>
                  Today
                </Button>
              </div>
            </div>

            <div className={`grid grid-cols-2 sm:grid-cols-4 ${isChennaiView ? "lg:grid-cols-6" : "lg:grid-cols-7"} gap-3`}>
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Present</p>
                  <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1">{isChennaiView ? selectedDayStats.present + selectedDayStats.wfh : selectedDayStats.present}</p>
                </div>
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0"/>
              </div>
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">Absent</p>
                  <p className="text-2xl font-extrabold text-rose-700 dark:text-rose-300 mt-1">{selectedDayStats.absent}</p>
                </div>
                <XCircle className="w-5 h-5 text-rose-600 shrink-0"/>
              </div>
              {!isChennaiView && (
                <div className="rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">WFH</p>
                    <p className="text-2xl font-extrabold text-sky-700 dark:text-sky-300 mt-1">{selectedDayStats.wfh}</p>
                  </div>
                  <Laptop className="w-5 h-5 text-sky-600 shrink-0"/>
                </div>
              )}
              <div className="rounded-xl border border-violet-200 dark:border-violet-900/60 bg-violet-50/70 dark:bg-violet-950/30 p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">Leave</p>
                  <p className="text-2xl font-extrabold text-violet-700 dark:text-violet-300 mt-1">{selectedDayStats.leave}</p>
                </div>
                <Plane className="w-5 h-5 text-violet-600 shrink-0"/>
              </div>
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Half-Day</p>
                  <p className="text-2xl font-extrabold text-amber-700 dark:text-amber-300 mt-1">{selectedDayStats.halfDay}</p>
                </div>
                <Clock className="w-5 h-5 text-amber-600 shrink-0"/>
              </div>
              <div className="rounded-xl border border-orange-200 dark:border-orange-900/60 bg-orange-50/70 dark:bg-orange-950/30 p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-orange-700 dark:text-orange-300">Late</p>
                  <p className="text-2xl font-extrabold text-orange-700 dark:text-orange-300 mt-1">{selectedDayStats.late}</p>
                </div>
                <AlertCircle className="w-5 h-5 text-orange-600 shrink-0"/>
              </div>
              <div className="rounded-xl border border-yellow-200 dark:border-yellow-900/60 bg-yellow-50/70 dark:bg-yellow-950/30 p-3.5 flex items-center justify-between gap-2 col-span-2 sm:col-span-1">
                <div>
                  <p className="text-[11px] font-semibold text-yellow-700 dark:text-yellow-300">Early Going</p>
                  <p className="text-2xl font-extrabold text-yellow-700 dark:text-yellow-300 mt-1">{selectedDayStats.early}</p>
                </div>
                <LogOut className="w-5 h-5 text-yellow-600 shrink-0"/>
              </div>
            </div>
          </Card>
        )}

        {!isEmployee && (
          <Card className="p-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
                <Input placeholder="Search employee by Emp ID, name, or team..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10"/>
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

        {spotlightEmployee && (
          <Card className="p-6 space-y-5 border-2 border-sky-200 dark:border-sky-800/80 shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              {spotlightEmployee.profilePhotoUrl ? (
                <img
                  src={spotlightEmployee.profilePhotoUrl}
                  alt={spotlightEmployee.fullName}
                  className="w-20 h-24 rounded-2xl object-cover object-top border-2 border-slate-200 dark:border-slate-700 shadow-sm shrink-0"
                />
              ) : (
                <div className="w-20 h-24 rounded-2xl bg-sky-100 dark:bg-sky-950/60 border-2 border-sky-200 dark:border-sky-800 flex items-center justify-center text-sky-700 dark:text-sky-300 font-bold text-2xl shrink-0">
                  {spotlightEmployee.fullName?.charAt(0)?.toUpperCase() || "E"}
                </div>
              )}
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">{spotlightEmployee.fullName}</h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    {spotlightEmployee.employeeCode}
                  </span>
                  {(spotlightEmployee.branch === "CHENNAI" || spotlightEmployee.workMode === "WFH") && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {spotlightEmployee.branch === "CHENNAI" ? "Chennai Branch" : "WFH"}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
                  {spotlightEmployee.designation} · {spotlightEmployee.department}
                </p>
                <p className="text-xs text-slate-500">
                  {spotlightEmployee.email ? `${spotlightEmployee.email} · ` : ""}
                  {spotlightEmployee.dateOfJoining ? `Joined: ${spotlightEmployee.dateOfJoining}` : ""}
                  {" · "}Leave Balance: Casual <strong>{spotlightEmployee.leaveBalances?.casual ?? 0}</strong> · Sick <strong>{spotlightEmployee.leaveBalances?.sick ?? 0}</strong> · Earned <strong>{spotlightEmployee.leaveBalances?.earned ?? 0}</strong>
                </p>
              </div>
            </div>

            <div className={`grid grid-cols-2 sm:grid-cols-4 ${spotlightEmployee.branch === "CHENNAI" ? "lg:grid-cols-6" : "lg:grid-cols-7"} gap-3`}>
              {[
                  { label: "Present", val: spotlightEmployee.branch === "CHENNAI" ? (spotlightEmployee.presentDays || 0) + (spotlightEmployee.wfhDays || 0) : spotlightEmployee.presentDays, cls: "text-emerald-600" },
                  ...(spotlightEmployee.branch !== "CHENNAI" ? [{ label: "WFH", val: spotlightEmployee.wfhDays, cls: "text-sky-600" }] : []),
                  { label: "Half-Day", val: spotlightEmployee.halfDays, cls: "text-amber-600" },
                  { label: "Leave", val: spotlightEmployee.leaveDays, cls: "text-violet-600" },
                  { label: "Absent", val: spotlightEmployee.absentDays, cls: "text-rose-600" },
                  { label: "Late Coming", val: spotlightEmployee.lateComingCount, cls: "text-orange-600" },
                  { label: "Early Going", val: spotlightEmployee.earlyGoingCount, cls: "text-amber-700" },
              ].map((m) => (
                <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5">
                  <p className="text-[11px] font-bold uppercase text-slate-500">{m.label}</p>
                  <p className={`text-2xl font-extrabold mt-1 ${m.cls}`}>{m.val ?? 0}</p>
                </div>
              ))}
            </div>

            {spotlightLogs.length > 0 && (
              <div className="overflow-x-auto max-h-64 border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 uppercase text-slate-500 sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Flags</th>
                      <th className="px-3 py-2">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {spotlightLogs.map((l) => (
                      <tr key={l._id}>
                        <td className="px-3 py-2 font-mono font-semibold">{l.date}</td>
                        <td className="px-3 py-2"><StatusBadge status={l.status}/></td>
                        <td className="px-3 py-2">
                          {l.lateComing && <span className="mr-1 px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 font-bold">Late</span>}
                          {l.earlyGoing && <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">Early</span>}
                          {!l.lateComing && !l.earlyGoing && <span className="text-slate-400">On Track</span>}
                        </td>
                        <td className="px-3 py-2 text-slate-500">{l.remarks || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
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
                Tracks late coming, early going, {isChennaiView ? "Chennai Branch face punches" : "WFH"}, half-days, and leaves.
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
                    ...(!isChennaiView ? [{ id: "WFH", label: "WFH" }] : []),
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
                  <th className="px-4 py-3 whitespace-nowrap">In Time</th>
                  <th className="px-4 py-3 whitespace-nowrap">Out Time</th>
                  <th className="px-4 py-3">Flags</th>
                  {showWfhColumn && <th className="px-4 py-3 whitespace-nowrap">Face / Map</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {paginatedLogs.length === 0 ? (
                  <tr>
                    <td colSpan={(isEmployee ? 5 : 6) + (showWfhColumn ? 1 : 0)} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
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
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
                      {l.inTime || <span className="text-slate-400">-</span>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
                      {l.outTime || <span className="text-slate-400">-</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {l.lateComing && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300">Late Coming</span>}
                        {l.earlyGoing && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">Early Going</span>}
                        {!l.lateComing && !l.earlyGoing && (
                          <span className="text-xs text-slate-400">On Track</span>
                        )}
                      </div>
                    </td>
                    {showWfhColumn && (
                      <td className="px-4 py-3 whitespace-nowrap">
                        {(l.wfhCheckIn || l.wfhCheckOut) ? (
                          <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setWfhDetailRec(l)}>
                            <Camera className="w-3.5 h-3.5 text-indigo-600"/> View
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={safeLogPage} totalItems={filteredLogs.length} pageSize={LOG_PAGE_SIZE} onPageChange={setLogPage}/>
        </Card>
        )}

        <WfhFacePunchModal
          open={Boolean(punchModalType)}
          type={punchModalType || "IN"}
          isChennai={isChennaiView}
          onClose={() => setPunchModalType(null)}
          onSuccess={(d) => {
              const label = d.type === "OUT" ? "Checked out" : "Checked in";
              const flags = [d.lateMark ? "Late Mark" : "", d.earlyGoing ? "Early Leaving" : ""].filter(Boolean).join(", ");
              toast(`${label} at ${d.time} IST${flags ? ` (${flags})` : ""}`, flags ? "info" : "success");
              setPunchModalType(null);
              qc.invalidateQueries({ queryKey: ["wfh-today"] });
              qc.invalidateQueries({ queryKey: ["bdm-report"] });
              qc.invalidateQueries({ queryKey: ["employee-dashboard"] });
          }}
        />

        <WfhPunchDetailsModal
          record={wfhDetailRec}
          isChennai={isChennaiView || wfhDetailRec?.branch === "CHENNAI"}
          employeeName={wfhDetailRec?.employeeName || empProfile?.personal?.fullName || user?.name}
          onClose={() => setWfhDetailRec(null)}
        />
      </div>
    );
}
