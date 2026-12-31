import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, CheckSquare, FileSpreadsheet, Lock, RefreshCw, Search, Unlock, Upload, RotateCcw } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, Select } from "../components/ui/primitives";
import { WfhPunchDetailsModal } from "../components/wfh-face-punch";
import { useToast } from "../components/providers";
import { DEPARTMENTS, getCurrentMonth, getDaysInMonth, getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";
const STATUS_OPTIONS = [
    "PRESENT",
    "WFH",
    "HALF_DAY",
    "PAID_LEAVE",
    "UNPAID_LEAVE",
    "ABSENT",
    "WEEKLY_OFF",
    "HOLIDAY",
];
const STATUS_LABELS = {
    PRESENT: "Present",
    WFH: "WFH (Work From Home)",
    HALF_DAY: "Half Day",
    PAID_LEAVE: "Paid Leave",
    UNPAID_LEAVE: "Unpaid Leave",
    ABSENT: "Absent",
    WEEKLY_OFF: "Weekly Off",
    HOLIDAY: "Holiday",
};
const SHORT_CODE = {
    PRESENT: { code: "P", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300" },
    WFH: { code: "W", cls: "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300" },
    HALF_DAY: { code: "HD", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300" },
    PAID_LEAVE: { code: "PL", cls: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300" },
    UNPAID_LEAVE: { code: "UL", cls: "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300" },
    ABSENT: { code: "A", cls: "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300" },
    WEEKLY_OFF: { code: "WO", cls: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" },
    HOLIDAY: { code: "H", cls: "bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300" },
};
function calcTotalMinutes(inTime, outTime) {
    const parse = (t) => {
        const m = String(t || "").trim().match(/^(\d{1,2}):(\d{2})$/);
        if (!m)
            return null;
        return Number(m[1]) * 60 + Number(m[2]);
    };
    const a = parse(inTime);
    const b = parse(outTime);
    if (a === null || b === null || b <= a)
        return null;
    return b - a;
}
function getISTNowParts() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hour12: false,
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return {
        dateStr: `${map.year}-${map.month}-${map.day}`,
        hour: Number(map.hour) % 24,
    };
}
function isPunchOutMissed(recordDate, inTime, outTime) {
    if (!inTime || String(outTime || "").trim())
        return false;
    const ist = getISTNowParts();
    if (recordDate < ist.dateStr)
        return true;
    if (recordDate === ist.dateStr && ist.hour >= 20)
        return true;
    return false;
}
function formatTotalHours(inTime, outTime) {
    const mins = calcTotalMinutes(inTime, outTime);
    if (mins === null)
        return "";
    return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}
export default function AttendancePage() {
    const qc = useQueryClient();
    const { toast } = useToast();
    const [tab, setTab] = useState("daily");
    const [date, setDate] = useState(getTodayDate());
    const [month, setMonth] = useState(getCurrentMonth());
    const [importOpen, setImportOpen] = useState(false);
    const [csvText, setCsvText] = useState("");
    const [unlockOpen, setUnlockOpen] = useState(false);
    const [unlockTargetEmp, setUnlockTargetEmp] = useState(null);
    const [unlockReason, setUnlockReason] = useState("");
    const [empSearch, setEmpSearch] = useState("");
    const [deptFilter, setDeptFilter] = useState("ALL");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [confirmAction, setConfirmAction] = useState(null);
    const [syncingPg, setSyncingPg] = useState(false);
    const [wfhViewTarget, setWfhViewTarget] = useState(null);

    async function syncPagarGuru() {
        setSyncingPg(true);
        try {
            const monthDays = getDaysInMonth(activeMonth);
            const body = tab === "daily"
                ? { date }
                : { fromDate: `${activeMonth}-01`, endDate: `${activeMonth}-${String(monthDays).padStart(2, "0")}` };
            const res = await fetch("/api/integrations/pagarguru/sync", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast(d.error || "PagarGuru sync failed", "error");
                return;
            }
            const failedNote = d.failedEmployees?.length ? ` (${d.failedEmployees.length} failed)` : "";
            const partialNote = d.partial ? ` — partial sync (${d.processedEmployees}/${d.matchedEmployees} employees before timeout)` : "";
            toast(`PagarGuru synced ${d.syncedRecords ?? 0} record(s) across ${d.matchedEmployees ?? 0} employee(s)${failedNote}${partialNote}!`, (failedNote || partialNote) ? "info" : "success");
            qc.invalidateQueries({ queryKey: ["attendance"] });
        }
        catch (err) {
            toast(err?.message || "Network error during PagarGuru sync", "error");
        }
        finally {
            setSyncingPg(false);
        }
    }
    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const isAdmin = meData?.user?.role === "ADMIN";
    const isHR = meData?.user?.role === "HR";
    const today = getTodayDate();
    const isDateBlockedForHR = isHR && date !== today;
    const activeMonth = tab === "daily" ? date.slice(0, 7) : month;
    const { data: attData, isLoading: attLoading } = useQuery({
        queryKey: ["attendance", tab === "daily" ? date : activeMonth, tab],
        queryFn: () => fetch(tab === "daily"
            ? `/api/attendance?date=${date}`
            : `/api/attendance?month=${activeMonth}`, { credentials: "include" }).then((r) => r.json()),
    });
    const employees = attData?.employees || [];
    const records = attData?.records || [];
    const isLocked = Boolean(attData?.isLocked);
    const lockedEmpSet = useMemo(() => new Set((attData?.lockedEmployeeIds || []).map(String)), [attData?.lockedEmployeeIds]);
    const cannotEditDaily = isLocked || isDateBlockedForHR;
    const recMap = useMemo(() => {
        const m = new Map();
        for (const r of records) {
            const key = tab === "daily" ? String(r.employeeId) : `${r.employeeId}:${r.date}`;
            m.set(key, r);
        }
        return m;
    }, [records, tab]);
    const attDepartments = useMemo(() => Array.from(new Set([...DEPARTMENTS, ...employees.map((e) => e.employment?.department).filter(Boolean)])).sort(), [employees]);
    const filteredEmployees = useMemo(() => employees.filter((emp) => {
        if (deptFilter !== "ALL" && emp.employment?.department !== deptFilter)
            return false;
        if (tab === "daily" && statusFilter !== "ALL") {
            const rec = recMap.get(emp._id);
            if (statusFilter === "EARLY_GOING") {
                if (!rec?.earlyGoing)
                    return false;
            }
            else if (statusFilter === "PUNCH_OUT_MISS") {
                if (!isPunchOutMissed(date, rec?.inTime, rec?.outTime))
                    return false;
            }
            else if (statusFilter === "LATE_MARK") {
                if (!rec?.lateMark)
                    return false;
            }
            else {
                const st = rec?.status || "UNMARKED";
                if (st !== statusFilter)
                    return false;
            }
        }
        if (empSearch.trim()) {
            const q = empSearch.trim().toLowerCase();
            if (!`${emp.employeeCode} ${emp.personal?.fullName} ${emp.employment?.department}`.toLowerCase().includes(q))
                return false;
        }
        return true;
    }), [employees, deptFilter, tab, statusFilter, recMap, empSearch]);
    function exportAttendanceExcel() {
        if (tab === "daily") {
            exportToExcel(`attendance-${date}.xlsx`, `Attendance ${date}`, [
                { header: "Emp ID", key: "employeeCode" },
                { header: "Name", value: (e) => e.personal?.fullName || "" },
                { header: "Department", value: (e) => e.employment?.department || "" },
                { header: "Work Mode", value: (e) => e.employment?.workMode === "WFH" ? "WFH" : "Office" },
                { header: "Date", value: () => date },
                { header: "Status", value: (e) => STATUS_LABELS[recMap.get(e._id)?.status] || "Unmarked" },
                { header: "In Time", value: (e) => recMap.get(e._id)?.inTime || "" },
                { header: "Out Time", value: (e) => recMap.get(e._id)?.outTime || "" },
                { header: "Total Hours", value: (e) => formatTotalHours(recMap.get(e._id)?.inTime, recMap.get(e._id)?.outTime) },
                { header: "Late Mark", value: (e) => recMap.get(e._id)?.lateMark ? "Yes" : "No" },
                { header: "Early Leaving", value: (e) => recMap.get(e._id)?.earlyGoing ? "Yes" : "No" },
                { header: "WFH Check-In Location", value: (e) => recMap.get(e._id)?.wfhCheckIn?.locationLabel || "" },
                { header: "WFH Check-Out Location", value: (e) => recMap.get(e._id)?.wfhCheckOut?.locationLabel || "" },
            ], filteredEmployees);
            return;
        }
        const dayCols = Array.from({ length: daysCount }, (_, i) => {
            const dStr = `${month}-${String(i + 1).padStart(2, "0")}`;
            return {
                header: String(i + 1),
                value: (emp) => SHORT_CODE[recMap.get(`${emp._id}:${dStr}`)?.status]?.code || "-",
            };
        });
        exportToExcel(`attendance-grid-${month}.xlsx`, `Attendance ${month}`, [
            { header: "Emp ID", key: "employeeCode" },
            { header: "Name", value: (e) => e.personal?.fullName || "" },
            { header: "Department", value: (e) => e.employment?.department || "" },
            ...dayCols,
        ], filteredEmployees);
    }
    async function markSingle(employeeId, payload) {
        const key = ["attendance", date, "daily"];
        const prev = qc.getQueryData(key);
        qc.setQueryData(key, (old) => {
            if (!old)
                return old;
            const prevRec = (old.records || []).find((r) => String(r.employeeId) === String(employeeId));
            const existing = (old.records || []).filter((r) => String(r.employeeId) !== String(employeeId));
            return {
                ...old,
                records: [
                    ...existing,
                    {
                        employeeId,
                        date,
                        status: payload.status,
                        inTime: payload.inTime !== undefined ? payload.inTime : (prevRec?.inTime || ""),
                        outTime: payload.outTime !== undefined ? payload.outTime : (prevRec?.outTime || ""),
                        lateMark: Boolean(payload.lateMark),
                        earlyGoing: Boolean(payload.earlyGoing),
                        wfhCheckIn: prevRec?.wfhCheckIn || null,
                        wfhCheckOut: prevRec?.wfhCheckOut || null,
                    },
                ],
            };
        });
        try {
            const res = await fetch("/api/attendance", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ employeeId, date, ...payload }),
            });
            const d = await res.json();
            if (!res.ok) {
                if (prev)
                    qc.setQueryData(key, prev);
                toast(d.error || "Failed to update attendance", "error");
                return;
            }
            const flags = [
                payload.lateMark ? "Late Mark" : "",
                payload.earlyGoing ? "Early Leaving" : "",
            ].filter(Boolean).join(", ");
            toast(`Saved: ${STATUS_LABELS[payload.status] || payload.status}${flags ? ` (${flags})` : ""}`, "success");
            qc.invalidateQueries({ queryKey: ["attendance"] });
        }
        catch {
            if (prev)
                qc.setQueryData(key, prev);
            toast("Network error updating attendance", "error");
        }
    }
    async function handleBulk(action) {
        const res = await fetch("/api/attendance/bulk", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action, date }),
        });
        const d = await res.json();
        if (!res.ok) {
            toast(d.error || "Bulk action failed", "error");
            return;
        }
        toast(d.skippedLocked > 0
            ? `Updated ${d.count} record(s) (${d.skippedLocked} payroll-locked skipped)`
            : `Updated ${d.count} records`, "success");
        qc.invalidateQueries({ queryKey: ["attendance"] });
    }
    async function toggleLock(lock) {
        if (!lock && unlockTargetEmp) {
            const res = await fetch("/api/attendance/unlock-employee", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    employeeId: unlockTargetEmp._id,
                    month: activeMonth,
                    reason: unlockReason,
                }),
            });
            const d = await res.json();
            if (!res.ok) {
                toast(d.error || "Failed to unlock employee", "error");
                return;
            }
            toast(`Unlocked attendance for ${unlockTargetEmp.personal?.fullName || unlockTargetEmp.employeeCode}`, "success");
            setUnlockOpen(false);
            setUnlockTargetEmp(null);
            setUnlockReason("");
            qc.invalidateQueries({ queryKey: ["attendance"] });
            return;
        }
        const res = await fetch("/api/attendance/lock", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ month: activeMonth, lock, reason: lock ? undefined : unlockReason }),
        });
        const d = await res.json();
        if (!res.ok) {
            toast(d.error || "Failed", "error");
            return;
        }
        toast(lock ? `Locked ${activeMonth}` : `Unlocked ${activeMonth}`, "success");
        setUnlockOpen(false);
        setUnlockReason("");
        qc.invalidateQueries({ queryKey: ["attendance"] });
    }
    async function handleCsvImport(e) {
        e.preventDefault();
        const res = await fetch("/api/attendance/import", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ csvText }),
        });
        const d = await res.json();
        if (!res.ok) {
            toast(d.error || "Import failed", "error");
            return;
        }
        if (d.errors?.length) {
            toast(`Imported ${d.imported} rows (${d.errors.length} skipped: ${d.errors[0]})`, "info");
        }
        else {
            toast(`Imported ${d.imported} rows`, "success");
        }
        setImportOpen(false);
        setCsvText("");
        qc.invalidateQueries({ queryKey: ["attendance"] });
    }
    const daysCount = getDaysInMonth(activeMonth);
    return (<div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Attendance</h1>
            {isLocked && (<span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                <Lock className="w-3 h-3"/> {activeMonth} Locked
              </span>)}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Shift 09:30–18:30 (9 hrs, grace till 09:45) · 3 late marks or 3 short-hour days (&lt;9h) = 1 half day.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" loading={syncingPg} onClick={syncPagarGuru}>
            <RefreshCw className="w-3.5 h-3.5 text-sky-600"/> {syncingPg ? "Syncing..." : "Sync PagarGuru"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="w-3.5 h-3.5"/> Import CSV
          </Button>
          {isAdmin && (!isLocked ? (<Button variant="outline" size="sm" onClick={() => setConfirmAction({ type: "LOCK_MONTH" })}>
              <Lock className="w-3.5 h-3.5"/> Lock {activeMonth}
            </Button>) : (<Button variant="danger" size="sm" onClick={() => setUnlockOpen(true)}>
                <Unlock className="w-3.5 h-3.5"/> Unlock Month
              </Button>))}
        </div>
      </div>

      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
        {[
            { id: "daily", label: "Daily Sheet" },
            { id: "grid", label: "Monthly Grid" },
        ].map((t) => (<button key={t.id} onClick={() => setTab(t.id)} className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${tab === t.id
                ? "bg-sky-600 text-white shadow-sm shadow-sky-600/20"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80"}`}>
            {t.label}
          </button>))}
      </div>

      {tab === "daily" && (<div className="space-y-4">
          <Card className="p-4 space-y-3">
            <div className="flex flex-col xl:flex-row xl:items-center gap-3">
              <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
                <Label className="mb-0 whitespace-nowrap">Date</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="flex-1 sm:w-44 shrink-0" title="Attendance date"/>
              </div>
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
                <Input placeholder="Filter by Emp ID or employee name..." value={empSearch} onChange={(e) => setEmpSearch(e.target.value)} className="pl-10"/>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 lg:flex lg:items-center shrink-0">
                <Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="lg:w-40">
                  <option value="ALL">All Departments</option>
                  {attDepartments.map((d) => (<option key={d} value={d}>{d}</option>))}
                </Select>
                <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="lg:w-44">
                  <option value="ALL">All Statuses</option>
                  <option value="UNMARKED">Unmarked</option>
                  <option value="LATE_MARK">Late Mark</option>
                  <option value="EARLY_GOING">Early Leaving (&lt;9h)</option>
                  <option value="PUNCH_OUT_MISS">Punch-Out Miss</option>
                  {STATUS_OPTIONS.map((s) => (<option key={s} value={s}>{STATUS_LABELS[s] || s}</option>))}
                </Select>
              </div>
              {(empSearch.trim() || deptFilter !== "ALL" || statusFilter !== "ALL") && (<Button type="button" size="sm" variant="outline" onClick={() => {
                    setEmpSearch("");
                    setDeptFilter("ALL");
                    setStatusFilter("ALL");
                }} className="h-10 shrink-0 whitespace-nowrap">
                  <RotateCcw className="w-3.5 h-3.5"/> Clear
                </Button>)}
              <Button size="sm" disabled={cannotEditDaily} onClick={() => setConfirmAction({ type: "MARK_ALL_PRESENT" })} className="h-10 shrink-0 whitespace-nowrap">
                <CheckSquare className="w-3.5 h-3.5"/> Mark All Present
              </Button>
            </div>
            {(empSearch.trim() || deptFilter !== "ALL" || statusFilter !== "ALL") && (<p className="text-xs text-slate-500">
                Showing <strong className="text-slate-800 dark:text-slate-200">{filteredEmployees.length}</strong> of{" "}
                <strong className="text-slate-800 dark:text-slate-200">{employees.length}</strong> employee(s)
              </p>)}
          </Card>

          {isLocked && (<div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 px-4 py-3 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0"/>
                <span>
                  {activeMonth} is locked. {isAdmin ? "Click Unlock Month to edit." : "Only Admin can unlock this month."}
                </span>
              </div>
              {isAdmin && (<Button size="sm" variant="danger" onClick={() => setUnlockOpen(true)}>
                  <Unlock className="w-3.5 h-3.5"/> Unlock Month
                </Button>)}
            </div>)}

          {!isLocked && isDateBlockedForHR && (<div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 px-4 py-3 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0"/>
                <span>Read-only: HR can only edit today&apos;s attendance ({today}).</span>
              </div>
              <Button size="sm" variant="outline" onClick={() => setDate(today)}>
                Jump to Today
              </Button>
            </div>)}

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase text-slate-500 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Emp ID</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 whitespace-nowrap">In Time</th>
                    <th className="px-4 py-3 whitespace-nowrap">Out Time</th>
                    <th className="px-4 py-3 whitespace-nowrap">Total Hours</th>
                    <th className="px-4 py-3">Late Mark</th>
                    <th className="px-4 py-3">Early Leaving</th>
                    <th className="px-4 py-3 whitespace-nowrap">Punch-Out Miss</th>
                    <th className="px-4 py-3 whitespace-nowrap">WFH Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {attLoading ? (<tr>
                      <td colSpan={11}>
                        <BrandedLoader label="Loading attendance sheet..."/>
                      </td>
                    </tr>) : filteredEmployees.length === 0 ? (<tr>
                      <td colSpan={11} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                        No employees match your filters.
                      </td>
                    </tr>) : filteredEmployees.map((emp) => {
                const rec = recMap.get(emp._id);
                const status = rec?.status || "";
                const inTimeVal = rec?.inTime || "";
                const outTimeVal = rec?.outTime || "";
                const totalMins = calcTotalMinutes(inTimeVal, outTimeVal);
                const totalHoursLabel = formatTotalHours(inTimeVal, outTimeVal);
                const isEmpLocked = isLocked || lockedEmpSet.has(String(emp._id));
                const rowDisabled = isEmpLocked || isDateBlockedForHR;
                return (<tr key={emp._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold">{emp.employeeCode}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium">{emp.personal.fullName}</span>
                            {emp.employment?.workMode === "WFH" && (<span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                WFH
                              </span>)}
                            {isEmpLocked && (<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                                <Lock className="w-2.5 h-2.5"/> Payroll Locked
                              </span>)}
                            {isEmpLocked && !isLocked && isAdmin && (<button type="button" onClick={() => {
                        setUnlockTargetEmp(emp);
                        setUnlockOpen(true);
                    }} className="text-[11px] font-semibold text-sky-600 hover:underline">
                                Unlock
                              </button>)}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">{emp.employment.department}</td>
                        <td className="px-4 py-2.5">
                          <Select value={status} disabled={rowDisabled} onChange={(e) => markSingle(emp._id, {
                        status: e.target.value,
                        inTime: inTimeVal,
                        outTime: outTimeVal,
                        lateMark: Boolean(rec?.lateMark),
                        earlyGoing: Boolean(rec?.earlyGoing),
                    })} className="w-48 h-9 py-1.5 text-xs">
                            <option value="" disabled>-- Select Status --</option>
                            {STATUS_OPTIONS.map((s) => (<option key={s} value={s}>{STATUS_LABELS[s] || s.replace(/_/g, " ")}</option>))}
                          </Select>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
                          {inTimeVal || <span className="text-slate-400">-</span>}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
                          {outTimeVal || <span className="text-slate-400">-</span>}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {totalHoursLabel ? (
                            <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-semibold font-mono tabular-nums ${totalMins >= 540
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"}`}>
                              {totalHoursLabel}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <label title="Late mark (in-time after 09:45)" className={`inline-flex items-center gap-1.5 select-none ${rowDisabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                            <input type="checkbox" aria-label="Late mark" disabled={rowDisabled} checked={Boolean(rec?.lateMark)} onChange={(e) => markSingle(emp._id, {
                        status: status || "PRESENT",
                        lateMark: e.target.checked,
                        earlyGoing: Boolean(rec?.earlyGoing),
                    })} className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer disabled:cursor-not-allowed"/>
                            {rec?.lateMark && (<span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">Late</span>)}
                          </label>
                        </td>
                        <td className="px-4 py-2.5">
                          <label title="Short hours (<9 hrs worked)" className={`inline-flex items-center gap-1.5 select-none ${rowDisabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                            <input type="checkbox" aria-label="Early leaving" disabled={rowDisabled} checked={Boolean(rec?.earlyGoing)} onChange={(e) => markSingle(emp._id, {
                        status: status || "PRESENT",
                        lateMark: Boolean(rec?.lateMark),
                        earlyGoing: e.target.checked,
                    })} className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500 cursor-pointer disabled:cursor-not-allowed"/>
                            {rec?.earlyGoing && (<span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300">Early Leaving</span>)}
                          </label>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {isPunchOutMissed(date, inTimeVal, outTimeVal) ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                              Punch-Out Miss
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {(rec?.wfhCheckIn || rec?.wfhCheckOut) ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setWfhViewTarget({
                                  record: { ...rec, totalHours: totalHoursLabel },
                                  employeeName: emp.personal?.fullName || emp.employeeCode,
                              })}
                            >
                              <Camera className="w-3.5 h-3.5 text-indigo-600"/> Face / Map
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                      </tr>);
            })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>)}

      {tab === "grid" && (<div className="space-y-4">
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              <Label className="mb-0">Month</Label>
              <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-full sm:w-48 shrink-0"/>
              <Input placeholder="Search Emp ID / Name..." value={empSearch} onChange={(e) => setEmpSearch(e.target.value)} className="w-full sm:w-52"/>
              <Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="w-full sm:w-44">
                <option value="ALL">All Departments</option>
                {attDepartments.map((d) => (<option key={d} value={d}>{d}</option>))}
              </Select>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {Object.entries(SHORT_CODE).map(([key, meta]) => (<span key={key} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold ${meta.cls}`}>
                  <span>{meta.code}</span>
                  <span className="opacity-80 font-normal">{STATUS_LABELS[key] || key.replace(/_/g, " ")}</span>
                </span>))}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                <span>•</span>
                <span className="opacity-80 font-normal">Late Mark</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300">
                <span>EL</span>
                <span className="opacity-80 font-normal">Early Leaving</span>
              </span>
            </div>
          </Card>
          <Card className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-3.5 py-2.5 text-left sticky left-0 z-10 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">Employee</th>
                  {Array.from({ length: daysCount }, (_, i) => {
                    const [yy, mm] = month.split("-").map(Number);
                    const isSun = new Date(yy, mm - 1, i + 1).getDay() === 0;
                    return (<th key={i} className={`px-1.5 py-2.5 text-center min-w-8 ${isSun ? "text-sky-600 dark:text-sky-400 font-bold" : ""}`}>{i + 1}</th>);
                })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredEmployees.length === 0 ? (<tr>
                    <td colSpan={daysCount + 1} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                      No active employees found for this filter.
                    </td>
                  </tr>) : filteredEmployees.map((emp) => (<tr key={emp._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-3.5 py-2.5 font-medium whitespace-nowrap sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100">
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mr-1.5">{emp.employeeCode}</span>
                      {emp.personal.fullName}
                    </td>
                    {Array.from({ length: daysCount }, (_, i) => {
                    const dStr = `${month}-${String(i + 1).padStart(2, "0")}`;
                    const rec = recMap.get(`${emp._id}:${dStr}`);
                    const meta = rec ? SHORT_CODE[rec.status] : null;
                    const flags = [
                        rec?.lateMark ? "Late Mark" : "",
                        rec?.earlyGoing ? "Early Leaving" : "",
                    ].filter(Boolean).join(", ");
                    const hrs = formatTotalHours(rec?.inTime, rec?.outTime);
                    const timeMeta = rec?.inTime || rec?.outTime
                        ? ` · ${rec?.inTime || "--:--"}–${rec?.outTime || "--:--"}${hrs ? ` (${hrs})` : ""}`
                        : "";
                    const tip = rec ? `${STATUS_LABELS[rec.status] || rec.status}${timeMeta}${flags ? ` (${flags})` : ""}` : "";
                    return (<td key={i} className="p-1 text-center">
                          {meta ? (<span title={tip} className={`inline-flex items-center justify-center min-w-6 px-1 py-0.5 rounded text-[10px] font-bold ${meta.cls} ${rec?.earlyGoing ? "ring-1 ring-orange-500" : rec?.lateMark ? "ring-1 ring-amber-500" : ""}`}>
                              {meta.code}{rec?.earlyGoing ? "·EL" : rec?.lateMark ? "•" : ""}
                            </span>) : (<span className="text-slate-300 dark:text-slate-600">-</span>)}
                        </td>);
                })}
                  </tr>))}
              </tbody>
            </table>
          </Card>
        </div>)}

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import Attendance CSV">
        <form onSubmit={handleCsvImport} className="space-y-4">
          <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs font-mono" placeholder={"EmployeeCode,Date,Status\nEMP-0001,2026-12-10,PRESENT"} required/>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button type="submit">Import</Button>
          </div>
        </form>
      </Modal>

      <Modal open={unlockOpen} onClose={() => {
            setUnlockOpen(false);
            setUnlockTargetEmp(null);
        }} title={unlockTargetEmp ? `Unlock ${unlockTargetEmp.personal?.fullName} (${activeMonth})` : `Unlock ${activeMonth}`}>
        <div className="space-y-4">
          <Input value={unlockReason} onChange={(e) => setUnlockReason(e.target.value)} placeholder="Reason for unlocking"/>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setUnlockOpen(false); setUnlockTargetEmp(null); setUnlockReason(""); }}>Cancel</Button>
            <Button variant="danger" disabled={!unlockReason.trim()} onClick={() => toggleLock(false)}>Unlock</Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.type === "MARK_ALL_PRESENT" ? "Mark All Employees Present" : `Lock Attendance (${activeMonth})`}
        message={confirmAction?.type === "MARK_ALL_PRESENT"
            ? `Mark all eligible active employees as Present for ${date}? Locked employees will be skipped.`
            : `Lock all attendance edits for ${activeMonth}? HR will not be able to modify ${activeMonth} attendance until unlocked by Admin.`}
        confirmLabel="Confirm"
        variant="primary"
        onConfirm={async () => {
            const act = confirmAction;
            setConfirmAction(null);
            if (act?.type === "MARK_ALL_PRESENT") {
                await handleBulk("MARK_ALL_PRESENT");
            }
            else if (act?.type === "LOCK_MONTH") {
                await toggleLock(true);
            }
        }}
      />
      <WfhPunchDetailsModal
        record={wfhViewTarget?.record || null}
        employeeName={wfhViewTarget?.employeeName || ""}
        onClose={() => setWfhViewTarget(null)}
      />
    </div>);
}
