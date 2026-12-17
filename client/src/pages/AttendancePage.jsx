import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckSquare, Download, FileSpreadsheet, Lock, Search, Unlock, Upload, Plus, Trash2, RotateCcw } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, Select, StatusBadge, } from "../components/ui/primitives";
import { useToast } from "../components/providers";
import { getCurrentMonth, getDaysInMonth, getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";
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
    const [leaveEmpId, setLeaveEmpId] = useState("");
    const [leaveType, setLeaveType] = useState("CASUAL");
    const [fromDate, setFromDate] = useState(getTodayDate());
    const [toDate, setToDate] = useState(getTodayDate());
    const [leaveDays, setLeaveDays] = useState(1);
    const [leaveReason, setLeaveReason] = useState("");
    const [holDate, setHolDate] = useState("");
    const [holName, setHolName] = useState("");
    const [empSearch, setEmpSearch] = useState("");
    const [deptFilter, setDeptFilter] = useState("ALL");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [leaveSearch, setLeaveSearch] = useState("");
    const [leaveStatusFilter, setLeaveStatusFilter] = useState("ALL");
    const [leaveTypeFilter, setLeaveTypeFilter] = useState("ALL");
    const [holYear, setHolYear] = useState(getTodayDate().slice(0, 4));
    const [holSearch, setHolSearch] = useState("");
    const [confirmAction, setConfirmAction] = useState(null);
    const { data: meData } = useQuery({
        queryKey: ["auth-me"],
        queryFn: () => fetch("/api/auth/me", { credentials: "include" }).then((r) => r.json()),
    });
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
    const { data: leavesData, isLoading: leavesLoading } = useQuery({
        queryKey: ["leaves"],
        queryFn: () => fetch("/api/leaves", { credentials: "include" }).then((r) => r.json()),
        enabled: tab === "leaves",
    });
    const { data: holidaysData, isLoading: holidaysLoading } = useQuery({
        queryKey: ["holidays", holYear],
        queryFn: () => fetch(`/api/holidays?year=${holYear}`, { credentials: "include" }).then((r) => r.json()),
        enabled: tab === "holidays",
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
    const attDepartments = useMemo(() => Array.from(new Set(employees.map((e) => e.employment?.department).filter(Boolean))), [employees]);
    const filteredEmployees = useMemo(() => employees.filter((emp) => {
        if (deptFilter !== "ALL" && emp.employment?.department !== deptFilter)
            return false;
        if (tab === "daily" && statusFilter !== "ALL") {
            const st = recMap.get(emp._id)?.status || "UNMARKED";
            if (st !== statusFilter)
                return false;
        }
        if (empSearch.trim()) {
            const q = empSearch.trim().toLowerCase();
            if (!`${emp.employeeCode} ${emp.personal?.fullName} ${emp.employment?.department}`.toLowerCase().includes(q))
                return false;
        }
        return true;
    }), [employees, deptFilter, tab, statusFilter, recMap, empSearch]);
    const allLeaves = leavesData?.leaves || [];
    const filteredLeaves = allLeaves.filter((l) => {
        if (leaveStatusFilter !== "ALL" && l.status !== leaveStatusFilter)
            return false;
        if (leaveTypeFilter !== "ALL" && l.leaveType !== leaveTypeFilter)
            return false;
        if (leaveSearch.trim()) {
            const q = leaveSearch.trim().toLowerCase();
            if (!`${l.employeeId?.employeeCode || ""} ${l.employeeId?.personal?.fullName || ""} ${l.reason || ""}`.toLowerCase().includes(q))
                return false;
        }
        return true;
    });
    function exportAttendanceExcel() {
        if (tab === "daily") {
            exportToExcel(`attendance-${date}.xlsx`, `Attendance ${date}`, [
                { header: "Emp ID", key: "employeeCode" },
                { header: "Name", value: (e) => e.personal?.fullName || "" },
                { header: "Department", value: (e) => e.employment?.department || "" },
                { header: "Date", value: () => date },
                { header: "Status", value: (e) => STATUS_LABELS[recMap.get(e._id)?.status] || "Unmarked" },
                { header: "Late Mark", value: (e) => recMap.get(e._id)?.lateMark ? "Yes" : "No" },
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
    function exportLeavesExcel() {
        exportToExcel(`leaves-${activeMonth}.xlsx`, "Leaves", [
            { header: "Emp ID", value: (l) => l.employeeId?.employeeCode || "" },
            { header: "Employee Name", value: (l) => l.employeeId?.personal?.fullName || "" },
            { header: "Department", value: (l) => l.employeeId?.employment?.department || "" },
            { header: "Leave Type", key: "leaveType" },
            { header: "From Date", key: "fromDate" },
            { header: "To Date", key: "toDate" },
            { header: "Days", key: "days" },
            { header: "Reason", key: "reason" },
            { header: "Status", key: "status" },
        ], filteredLeaves);
    }
    async function markSingle(employeeId, payload) {
        const key = ["attendance", date, "daily"];
        const prev = qc.getQueryData(key);
        qc.setQueryData(key, (old) => {
            if (!old)
                return old;
            const existing = (old.records || []).filter((r) => String(r.employeeId) !== String(employeeId));
            return {
                ...old,
                records: [...existing, { employeeId, date, status: payload.status, lateMark: Boolean(payload.lateMark) }],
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
            toast(`Saved: ${STATUS_LABELS[payload.status] || payload.status}${payload.lateMark ? " (Late Mark)" : ""}`, "success");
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
        toast(`Imported ${d.imported} rows`, "success");
        setImportOpen(false);
        setCsvText("");
        qc.invalidateQueries({ queryKey: ["attendance"] });
    }
    async function applyLeave(e) {
        e.preventDefault();
        const res = await fetch("/api/leaves", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                employeeId: leaveEmpId,
                leaveType,
                fromDate,
                toDate,
                days: Number(leaveDays),
                reason: leaveReason,
            }),
        });
        const d = await res.json();
        if (!res.ok) {
            toast(d.error || "Failed", "error");
            return;
        }
        toast("Leave applied", "success");
        setLeaveReason("");
        qc.invalidateQueries({ queryKey: ["leaves"] });
    }
    async function reviewLeave(id, status) {
        const res = await fetch(`/api/leaves/${id}`, {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status }),
        });
        if (res.ok) {
            toast(`Leave ${status.toLowerCase()}`, "success");
            qc.invalidateQueries({ queryKey: ["leaves"] });
            qc.invalidateQueries({ queryKey: ["attendance"] });
        }
    }
    async function addHoliday(e) {
        e.preventDefault();
        const res = await fetch("/api/holidays", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ date: holDate, name: holName }),
        });
        if (res.ok) {
            toast("Holiday added", "success");
            setHolDate("");
            setHolName("");
            qc.invalidateQueries({ queryKey: ["holidays"] });
        }
    }
    const daysCount = getDaysInMonth(activeMonth);
    return (<div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Attendance & Leaves</h1>
            {isLocked && (<span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                <Lock className="w-3 h-3"/> {activeMonth} Locked
              </span>)}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Fixed shift 09:30–18:30 · Daily attendance, monthly grid, leaves & holidays.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tab === "leaves" ? (<Button variant="outline" size="sm" disabled={!filteredLeaves.length} onClick={exportLeavesExcel}>
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600"/> Export Excel
            </Button>) : (tab === "daily" || tab === "grid") && (<Button variant="outline" size="sm" disabled={!filteredEmployees.length} onClick={exportAttendanceExcel}>
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600"/> Export Excel
            </Button>)}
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
            { id: "leaves", label: "Leaves" },
            { id: "holidays", label: "Holidays" },
        ].map((t) => (<button key={t.id} onClick={() => setTab(t.id)} className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${tab === t.id
                ? "bg-sky-600 text-white shadow-sm shadow-sky-600/20"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80"}`}>
            {t.label}
          </button>))}
      </div>

      {tab === "daily" && (<div className="space-y-4">
          <Card className="p-4 space-y-3">
            <div className="flex flex-col xl:flex-row xl:items-center gap-3">
              <div className="flex items-center gap-2.5 shrink-0">
                <Label className="mb-0 whitespace-nowrap">Date</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44 shrink-0" title="Attendance date"/>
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
                    <th className="px-4 py-3">Late Mark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {attLoading ? (<tr>
                      <td colSpan={5}>
                        <BrandedLoader label="Loading attendance sheet..."/>
                      </td>
                    </tr>) : filteredEmployees.length === 0 ? (<tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                        No employees match your filters.
                      </td>
                    </tr>) : filteredEmployees.map((emp) => {
                const rec = recMap.get(emp._id);
                const status = rec?.status || "";
                const isEmpLocked = isLocked || lockedEmpSet.has(String(emp._id));
                const rowDisabled = isEmpLocked || isDateBlockedForHR;
                return (<tr key={emp._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold">{emp.employeeCode}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium">{emp.personal.fullName}</span>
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
                        lateMark: Boolean(rec?.lateMark),
                    })} className="w-52 h-9 py-1.5 text-xs">
                            <option value="" disabled>-- Select Status --</option>
                            {STATUS_OPTIONS.map((s) => (<option key={s} value={s}>{STATUS_LABELS[s] || s.replace(/_/g, " ")}</option>))}
                          </Select>
                        </td>
                        <td className="px-4 py-2.5">
                          <label className={`inline-flex items-center justify-center select-none ${rowDisabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                            <input type="checkbox" aria-label="Late mark" disabled={rowDisabled} checked={Boolean(rec?.lateMark)} onChange={(e) => markSingle(emp._id, {
                        status: status || "PRESENT",
                        lateMark: e.target.checked,
                    })} className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer disabled:cursor-not-allowed"/>
                          </label>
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
            <div className="flex flex-wrap items-center gap-3">
              <Label className="mb-0">Month</Label>
              <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-48 shrink-0"/>
              <Input placeholder="Search Emp ID / Name..." value={empSearch} onChange={(e) => setEmpSearch(e.target.value)} className="w-52"/>
              <Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="w-44">
                <option value="ALL">All Departments</option>
                {attDepartments.map((d) => (<option key={d} value={d}>{d}</option>))}
              </Select>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {Object.entries(SHORT_CODE).map(([key, meta]) => (<span key={key} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold ${meta.cls}`}>
                  <span>{meta.code}</span>
                  <span className="opacity-80 font-normal">{STATUS_LABELS[key] || key.replace(/_/g, " ")}</span>
                </span>))}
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
                    return (<td key={i} className="p-1 text-center">
                          {meta ? (<span className={`inline-block w-6 py-0.5 rounded text-[10px] font-bold ${meta.cls}`}>
                              {meta.code}
                            </span>) : (<span className="text-slate-300 dark:text-slate-600">-</span>)}
                        </td>);
                })}
                  </tr>))}
              </tbody>
            </table>
          </Card>
        </div>)}

      {tab === "leaves" && (<div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <Card className="p-6 space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Apply Leave (HR)</h2>
            </div>
            <form onSubmit={applyLeave} className="space-y-3.5">
              <div>
                <Label required>Employee</Label>
                <Select value={leaveEmpId} onChange={(e) => setLeaveEmpId(e.target.value)} required>
                  <option value="">Select employee...</option>
                  {employees.map((e) => (<option key={e._id} value={e._id}>{e.employeeCode} - {e.personal.fullName}</option>))}
                </Select>
              </div>
              <div>
                <Label required>Leave Type</Label>
                <Select value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
                  <option value="CASUAL">Casual Leave</option>
                  <option value="SICK">Sick Leave</option>
                  <option value="EARNED">Earned Leave</option>
                  <option value="UNPAID">Unpaid Leave</option>
                </Select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label required>From</Label>
                  <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} required/>
                </div>
                <div>
                  <Label required>To</Label>
                  <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} required/>
                </div>
              </div>
              <div>
                <Label required>Days</Label>
                <Input type="number" step={0.5} min={0.5} value={leaveDays} onChange={(e) => setLeaveDays(Number(e.target.value))} required/>
              </div>
              <div>
                <Label required>Reason</Label>
                <Input value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} placeholder="e.g. Medical checkup" required/>
              </div>
              <Button type="submit" className="w-full">Submit Leave</Button>
            </form>
          </Card>

          <Card className="lg:col-span-2 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Leave Applications ({filteredLeaves.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <Input placeholder="Search name/reason..." value={leaveSearch} onChange={(e) => setLeaveSearch(e.target.value)} className="w-40 h-8 py-1 text-xs"/>
                <Select value={leaveTypeFilter} onChange={(e) => setLeaveTypeFilter(e.target.value)} className="w-32 h-8 py-1 text-xs">
                  <option value="ALL">All Types</option>
                  <option value="CASUAL">Casual</option>
                  <option value="SICK">Sick</option>
                  <option value="EARNED">Earned</option>
                  <option value="UNPAID">Unpaid</option>
                </Select>
                <Select value={leaveStatusFilter} onChange={(e) => setLeaveStatusFilter(e.target.value)} className="w-32 h-8 py-1 text-xs">
                  <option value="ALL">All Status</option>
                  <option value="PENDING">Pending</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REJECTED">Rejected</option>
                </Select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase text-slate-500 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Type &amp; Reason</th>
                    <th className="px-4 py-3">Dates</th>
                    <th className="px-4 py-3">Days</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {leavesLoading ? (<tr>
                      <td colSpan={6}><BrandedLoader label="Loading leaves..."/></td>
                    </tr>) : filteredLeaves.length === 0 ? (<tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">No leave applications match your filter.</td>
                    </tr>) : (filteredLeaves.map((l) => (<tr key={l._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">
                            {l.employeeId?.personal?.fullName || "-"}
                          </div>
                          <div className="text-xs font-mono text-slate-400">
                            {l.employeeId?.employeeCode}
                            {l.employeeId?.employment?.department ? ` · ${l.employeeId.employment.department}` : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            {l.leaveType}
                          </span>
                          {l.reason && (<p className="text-xs text-slate-500 mt-1 max-w-xs">{l.reason}</p>)}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {l.fromDate === l.toDate ? l.fromDate : `${l.fromDate} → ${l.toDate}`}
                        </td>
                        <td className="px-4 py-3.5 font-semibold tabular-nums">{l.days}</td>
                        <td className="px-4 py-3.5"><StatusBadge status={l.status}/></td>
                        <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                          {l.status === "PENDING" ? (<>
                              <Button size="sm" onClick={() => setConfirmAction({ type: "REVIEW_LEAVE", leave: l, status: "APPROVED" })}>Approve</Button>
                              <Button size="sm" variant="danger" onClick={() => setConfirmAction({ type: "REVIEW_LEAVE", leave: l, status: "REJECTED" })}>Reject</Button>
                            </>) : (<span className="text-xs text-slate-400">Reviewed</span>)}
                        </td>
                      </tr>)))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>)}

      {tab === "holidays" && (<div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          <Card className="p-6 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-3">Add Holiday</h2>
            <form onSubmit={addHoliday} className="space-y-3.5">
              <div>
                <Label required>Date</Label>
                <Input type="date" value={holDate} onChange={(e) => setHolDate(e.target.value)} required/>
              </div>
              <div>
                <Label required>Name</Label>
                <Input value={holName} onChange={(e) => setHolName(e.target.value)} placeholder="e.g. Republic Day" required/>
              </div>
              <Button type="submit" className="w-full"><Plus className="w-4 h-4"/> Add Holiday</Button>
            </form>
          </Card>
          <Card className="md:col-span-2 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 mb-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Company Holidays ({(holidaysData?.holidays || []).filter((h) => !holSearch.trim() || `${h.name} ${h.date}`.toLowerCase().includes(holSearch.trim().toLowerCase())).length})
              </h2>
              <div className="flex items-center gap-2">
                <Input placeholder="Search holiday..." value={holSearch} onChange={(e) => setHolSearch(e.target.value)} className="w-40 h-8 py-1 text-xs"/>
                <Select value={holYear} onChange={(e) => setHolYear(e.target.value)} className="w-28 h-8 py-1 text-xs">
                  {["2025", "2026", "2027"].map((y) => (<option key={y} value={y}>{y}</option>))}
                </Select>
              </div>
            </div>
            {holidaysLoading ? (<BrandedLoader label="Loading holidays..."/>) : (holidaysData?.holidays || []).filter((h) => !holSearch.trim() || `${h.name} ${h.date}`.toLowerCase().includes(holSearch.trim().toLowerCase())).length === 0 ? (<p className="py-8 text-center text-sm text-slate-500">No holidays found for {holYear}.</p>) : (<div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(holidaysData?.holidays || []).filter((h) => !holSearch.trim() || `${h.name} ${h.date}`.toLowerCase().includes(holSearch.trim().toLowerCase())).map((h) => (<div key={h._id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-sm">{h.name}</p>
                      <p className="text-xs font-mono text-slate-500 tabular-nums">{h.date}</p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmAction({ type: "DELETE_HOLIDAY", holiday: h })}>
                      <Trash2 className="w-4 h-4 text-rose-500"/>
                    </Button>
                  </div>))}
              </div>)}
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
            <Button variant="outline" onClick={() => setUnlockOpen(false)}>Cancel</Button>
            <Button variant="danger" disabled={!unlockReason.trim()} onClick={() => toggleLock(false)}>Unlock</Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.type === "MARK_ALL_PRESENT"
            ? "Mark All Employees Present"
            : confirmAction?.type === "LOCK_MONTH"
                ? `Lock Attendance (${activeMonth})`
                : confirmAction?.type === "REVIEW_LEAVE"
                    ? `${confirmAction?.status === "APPROVED" ? "Approve" : "Reject"} Leave Request`
                    : "Delete Holiday"}
        message={confirmAction?.type === "MARK_ALL_PRESENT"
            ? `Mark all eligible active employees as Present for ${date}? Locked employees will be skipped.`
            : confirmAction?.type === "LOCK_MONTH"
                ? `Lock all attendance edits for ${activeMonth}? HR will not be able to modify ${activeMonth} attendance until unlocked by Admin.`
                : confirmAction?.type === "REVIEW_LEAVE"
                    ? `${confirmAction?.status === "APPROVED" ? "Approve" : "Reject"} ${confirmAction?.leave?.leaveType} leave (${confirmAction?.leave?.days} day(s)) for ${confirmAction?.leave?.employeeId?.personal?.fullName || "employee"}?`
                    : `Remove company holiday "${confirmAction?.holiday?.name}" (${confirmAction?.holiday?.date})?`}
        confirmLabel={confirmAction?.type === "DELETE_HOLIDAY"
            ? "Delete Holiday"
            : confirmAction?.type === "REVIEW_LEAVE" && confirmAction?.status === "REJECTED"
                ? "Reject Leave"
                : "Confirm"}
        variant={confirmAction?.type === "DELETE_HOLIDAY" || (confirmAction?.type === "REVIEW_LEAVE" && confirmAction?.status === "REJECTED") ? "danger" : "primary"}
        onConfirm={async () => {
            const act = confirmAction;
            setConfirmAction(null);
            if (act?.type === "MARK_ALL_PRESENT") {
                await handleBulk("MARK_ALL_PRESENT");
            }
            else if (act?.type === "LOCK_MONTH") {
                await toggleLock(true);
            }
            else if (act?.type === "REVIEW_LEAVE" && act.leave) {
                await reviewLeave(act.leave._id, act.status);
            }
            else if (act?.type === "DELETE_HOLIDAY" && act.holiday) {
                await fetch(`/api/holidays/${act.holiday._id}`, { method: "DELETE", credentials: "include" });
                toast("Holiday removed", "info");
                qc.invalidateQueries({ queryKey: ["holidays"] });
            }
        }}
      />
    </div>);
}
