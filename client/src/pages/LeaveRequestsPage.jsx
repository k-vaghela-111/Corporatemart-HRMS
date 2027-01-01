import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, RotateCcw, Search } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, Select, StatusBadge } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { EMPTY_ARRAY, getCurrentMonth, getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

const PAGE_SIZE = 10;

function formatLeaveType(l) {
    if (!l)
        return "";
    return l.leaveType === "CUSTOM" && l.customLeaveType ? l.customLeaveType : l.leaveType;
}

export default function LeaveRequestsPage() {
    const qc = useQueryClient();
    const { toast } = useToast();

    const [viewMode, setViewMode] = useState("monthly");
    const [date, setDate] = useState(getTodayDate());
    const [month, setMonth] = useState(getCurrentMonth());
    const [search, setSearch] = useState("");
    const deferredSearch = useDeferredValue(search);
    const [typeFilter, setTypeFilter] = useState("ALL");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [page, setPage] = useState(1);

    const [approveModalLeave, setApproveModalLeave] = useState(null);
    const [approveMarkAs, setApproveMarkAs] = useState("PAID_LEAVE");
    const [approveRemarks, setApproveRemarks] = useState("");
    const [approvingLeave, setApprovingLeave] = useState(false);
    const [rejectingLeave, setRejectingLeave] = useState(false);
    const [rejectTarget, setRejectTarget] = useState(null);
    const reviewLockRef = useRef(false);

    useEffect(() => {
        setPage(1);
    }, [viewMode, date, month, deferredSearch, typeFilter, statusFilter]);

    const { data: leavesData, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["leaves"],
        queryFn: ({ signal }) => apiJson("/api/leaves", { signal }),
        placeholderData: keepPreviousData,
    });

    const allLeaves = leavesData?.leaves || EMPTY_ARRAY;

    const filteredLeaves = useMemo(() => {
        const monthStart = `${month}-01`;
        const monthEnd = `${month}-31`;
        return allLeaves.filter((l) => {
            if (viewMode === "daily") {
                if (l.fromDate > date || l.toDate < date)
                    return false;
            }
            else if (viewMode === "monthly") {
                if (l.toDate < monthStart || l.fromDate > monthEnd)
                    return false;
            }
            if (statusFilter !== "ALL" && l.status !== statusFilter)
                return false;
            if (typeFilter !== "ALL" && l.leaveType !== typeFilter)
                return false;
            if (deferredSearch.trim()) {
                const q = deferredSearch.trim().toLowerCase();
                if (!`${l.employeeId?.employeeCode || ""} ${l.employeeId?.personal?.fullName || ""} ${l.customLeaveType || ""} ${l.reason || ""}`.toLowerCase().includes(q))
                    return false;
            }
            return true;
        });
    }, [allLeaves, viewMode, date, month, statusFilter, typeFilter, deferredSearch]);

    const totalPages = Math.max(1, Math.ceil(filteredLeaves.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedLeaves = filteredLeaves.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    async function reviewLeave(id, status, markAs, remarks) {
        if (reviewLockRef.current)
            return false;
        reviewLockRef.current = true;
        try {
            const res = await fetch(`/api/leaves/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status, ...(markAs ? { markAs } : {}), ...(remarks ? { remarks } : {}) }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update leave request", "error");
                return false;
            }
            toast(status === "REJECTED"
                ? "Leave request rejected"
                : `Leave confirmed & marked as ${markAs === "PAID_LEAVE" ? "Paid Leave" : "Leave (Unpaid)"}`, status === "REJECTED" ? "info" : "success");
            qc.invalidateQueries({ queryKey: ["leaves"] });
            qc.invalidateQueries({ queryKey: ["attendance"] });
            qc.invalidateQueries({ queryKey: ["employee-dashboard"] });
            return true;
        }
        catch {
            toast("Network error while updating leave request", "error");
            return false;
        }
        finally {
            reviewLockRef.current = false;
        }
    }

    function exportLeavesExcel() {
        const label = viewMode === "daily" ? date : month;
        exportToExcel(`leave-requests-${label}.xlsx`, "Leave Requests", [
            { header: "Emp ID", value: (l) => l.employeeId?.employeeCode || "" },
            { header: "Employee Name", value: (l) => l.employeeId?.personal?.fullName || "" },
            { header: "Department", value: (l) => l.employeeId?.employment?.department || "" },
            { header: "Leave Type", value: (l) => formatLeaveType(l) },
            { header: "From Date", key: "fromDate" },
            { header: "To Date", key: "toDate" },
            { header: "Days", key: "days" },
            { header: "Reason", key: "reason" },
            { header: "Attendance Mark", value: (l) => l.approvedMarkAs === "PAID_LEAVE" ? "Paid Leave" : l.approvedMarkAs === "UNPAID_LEAVE" ? "Leave (Unpaid)" : "-" },
            { header: "Status", key: "status" },
        ], filteredLeaves);
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Leave Requests</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Review employee advance leave requests by day or month and mark confirmed dates as Paid Leave or Leave (Unpaid).
            </p>
          </div>
        </div>

        <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
          {[
              { id: "daily", label: "Daily Leave" },
              { id: "monthly", label: "Monthly Leave" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setViewMode(t.id)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${viewMode === t.id
                  ? "bg-sky-600 text-white shadow-sm shadow-sky-600/20"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80"}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <Card className="p-4">
          <div className="flex flex-col xl:flex-row xl:items-center gap-3">
            <div className="flex items-center gap-2.5 shrink-0">
              <Label className="mb-0 whitespace-nowrap">
                {viewMode === "daily" ? "Date" : "Month"}
              </Label>
              {viewMode === "daily" ? (
                <Input type="date" value={date} onChange={(e) => { if (e.target.value) setDate(e.target.value); }} className="w-44 shrink-0"/>
              ) : (
                <Input type="month" value={month} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} className="w-48 shrink-0"/>
              )}
            </div>
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
              <Input placeholder="Search Emp ID, name, or reason..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10"/>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 xl:flex xl:items-center shrink-0">
              <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="xl:w-36">
                <option value="ALL">All Types</option>
                <option value="CASUAL">Casual</option>
                <option value="SICK">Sick</option>
                <option value="EARNED">Earned</option>
                <option value="UNPAID">Unpaid</option>
                <option value="CUSTOM">Custom</option>
              </Select>
              <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="xl:w-36">
                <option value="ALL">All Status</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </Select>
            </div>
            {(search.trim() || typeFilter !== "ALL" || statusFilter !== "ALL") && (
              <Button type="button" size="sm" variant="outline" onClick={() => { setSearch(""); setTypeFilter("ALL"); setStatusFilter("ALL"); }} className="h-10 shrink-0">
                <RotateCcw className="w-3.5 h-3.5"/> Clear
              </Button>
            )}
          </div>
        </Card>

        {isError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40 px-4 py-3 text-xs flex items-center justify-between gap-2 text-rose-800 dark:text-rose-200">
            <span>{error?.message || "Failed to load leave requests."}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
          </div>
        )}

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase text-slate-500 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Type &amp; Reason</th>
                  <th className="px-4 py-3">Dates &amp; Days</th>
                  <th className="px-4 py-3">Attendance Mark</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {isLoading ? (
                  <tr><td colSpan={6}><BrandedLoader label="Loading leave requests..."/></td></tr>
                ) : isError && !leavesData ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500 space-y-2">
                      <p>{error?.message || "Unable to fetch leave requests."}</p>
                      <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
                    </td>
                  </tr>
                ) : paginatedLeaves.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No leave requests found for this {viewMode === "daily" ? "date" : "month"}.</td></tr>
                ) : paginatedLeaves.map((l) => {
                  const markLabel = l.approvedMarkAs === "UNPAID_LEAVE" ? "Leave (Unpaid)" : l.approvedMarkAs === "PAID_LEAVE" ? "Paid Leave" : "-";
                  return (
                    <tr key={l._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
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
                          {formatLeaveType(l)}
                        </span>
                        {l.reason && <p className="text-xs text-slate-500 mt-1 max-w-xs">{l.reason}</p>}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                        <div>{l.fromDate === l.toDate ? l.fromDate : `${l.fromDate} → ${l.toDate}`}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{l.days} day(s)</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {l.status === "APPROVED" ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {l.days === 0.5 ? "Half Day" : markLabel}
                          </span>
                        ) : (
                          <span className="text-slate-400">Pending HR selection</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5"><StatusBadge status={l.status}/></td>
                      <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                        {l.status === "PENDING" ? (
                          <>
                            <Button size="sm" onClick={() => {
                                setApproveModalLeave(l);
                                setApproveMarkAs(l.approvedMarkAs || (l.leaveType === "UNPAID" ? "UNPAID_LEAVE" : "PAID_LEAVE"));
                                setApproveRemarks("");
                            }}>
                              Confirm Leave
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => setRejectTarget(l)}>
                              Reject
                            </Button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">Reviewed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={safePage} totalItems={filteredLeaves.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
        </Card>

        <Modal open={Boolean(approveModalLeave)} onClose={() => { if (!approvingLeave) setApproveModalLeave(null); }} disableClose={approvingLeave} title="Confirm Leave Request">
          {approveModalLeave && (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs space-y-1">
                <p className="font-bold text-sm text-slate-800 dark:text-slate-100">
                  {approveModalLeave.employeeId?.personal?.fullName || "Employee"} ({approveModalLeave.employeeId?.employeeCode})
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  {formatLeaveType(approveModalLeave)} · {approveModalLeave.fromDate} to {approveModalLeave.toDate} ({approveModalLeave.days} day(s))
                </p>
                <p className="text-slate-500">Reason: {approveModalLeave.reason}</p>
              </div>
              <div>
                <Label required>Mark Attendance Dates As</Label>
                <Select value={approveMarkAs} onChange={(e) => setApproveMarkAs(e.target.value)}>
                  <option value="PAID_LEAVE">Paid Leave (No Salary Deduction)</option>
                  <option value="UNPAID_LEAVE">Leave / Unpaid Leave (Salary Deducted)</option>
                </Select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Once confirmed, attendance dates for this leave will be automatically marked.
                </p>
              </div>
              <div>
                <Label>Remarks (Optional)</Label>
                <Input value={approveRemarks} onChange={(e) => setApproveRemarks(e.target.value)} placeholder="Optional approval note"/>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" disabled={approvingLeave} onClick={() => setApproveModalLeave(null)}>Cancel</Button>
                <Button loading={approvingLeave} onClick={async () => {
                    setApprovingLeave(true);
                    try {
                        const ok = await reviewLeave(approveModalLeave._id, "APPROVED", approveMarkAs, approveRemarks);
                        if (ok)
                            setApproveModalLeave(null);
                    }
                    finally {
                        setApprovingLeave(false);
                    }
                }}>
                  {approvingLeave ? "Confirming..." : "Confirm Leave"}
                </Button>
              </div>
            </div>
          )}
        </Modal>

        <ConfirmModal
          open={Boolean(rejectTarget)}
          onClose={() => { if (!rejectingLeave) setRejectTarget(null); }}
          title="Reject Leave Request?"
          message={`Reject ${formatLeaveType(rejectTarget)} leave (${rejectTarget?.days} day(s)) for ${rejectTarget?.employeeId?.personal?.fullName || "employee"}?`}
          confirmLabel="Reject Leave"
          variant="danger"
          loading={rejectingLeave}
          onConfirm={async () => {
              if (!rejectTarget)
                  return;
              setRejectingLeave(true);
              try {
                  const ok = await reviewLeave(rejectTarget._id, "REJECTED");
                  if (ok)
                      setRejectTarget(null);
              }
              finally {
                  setRejectingLeave(false);
              }
          }}
        />
      </div>
    );
}
