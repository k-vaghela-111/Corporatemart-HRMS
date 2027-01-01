import React, { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Select, StatusBadge, Textarea } from "../components/ui/primitives";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { EMPTY_ARRAY, getTodayDate } from "../lib/utils";

function calcDaysBetween(fromStr, toStr) {
    if (!fromStr || !toStr || toStr < fromStr)
        return 1;
    const diff = (new Date(`${toStr}T00:00:00Z`) - new Date(`${fromStr}T00:00:00Z`)) / 86_400_000;
    return Math.max(1, Math.round(diff) + 1);
}

function formatLeaveType(l) {
    if (!l)
        return "";
    return l.leaveType === "CUSTOM" && l.customLeaveType ? l.customLeaveType : l.leaveType;
}

export default function EmployeeLeavesPage() {
    const qc = useQueryClient();
    const { toast } = useToast();
    const [leaveType, setLeaveType] = useState("CASUAL");
    const [customLeaveType, setCustomLeaveType] = useState("");
    const [fromDate, setFromDate] = useState(getTodayDate());
    const [toDate, setToDate] = useState(getTodayDate());
    const [days, setDays] = useState(1);
    const [reason, setReason] = useState("");
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const submitLockRef = useRef(false);

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["leaves"],
        queryFn: ({ signal }) => apiJson("/api/leaves", { signal }),
    });

    const leaves = data?.leaves || EMPTY_ARRAY;
    const expectedSpan = calcDaysBetween(fromDate, toDate);
    const numericDays = Number(days);
    const isHalfDaySingle = expectedSpan === 1 && numericDays === 0.5;
    const hasDaysMismatch = Number.isFinite(numericDays) && numericDays > 0 && numericDays !== expectedSpan && !isHalfDaySingle;

    function handleDatesChange(nextFrom, nextTo) {
        setFromDate(nextFrom);
        setToDate(nextTo);
        if (nextFrom && nextTo && nextTo >= nextFrom) {
            setDays(calcDaysBetween(nextFrom, nextTo));
        }
    }

    function handleFormSubmit(e) {
        e.preventDefault();
        if (leaveType === "CUSTOM" && customLeaveType.trim().length < 2) {
            toast("Please enter a custom leave type", "error");
            return;
        }
        if (!fromDate || !toDate || toDate < fromDate) {
            toast("To date cannot be earlier than From date", "error");
            return;
        }
        if (!Number.isFinite(numericDays) || numericDays <= 0) {
            toast("Total days must be greater than 0", "error");
            return;
        }
        setConfirmOpen(true);
    }

    async function executeSubmitLeave() {
        if (submitLockRef.current)
            return;
        submitLockRef.current = true;
        setSubmitting(true);
        try {
            const res = await fetch("/api/leaves", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    leaveType,
                    customLeaveType: leaveType === "CUSTOM" ? customLeaveType.trim() : "",
                    fromDate,
                    toDate,
                    days: Number(days),
                    reason,
                }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to submit leave request", "error");
                return;
            }
            toast("Advance leave request submitted to HR & Admin!", "success");
            setConfirmOpen(false);
            setCustomLeaveType("");
            setReason("");
            qc.invalidateQueries({ queryKey: ["leaves"] });
            qc.invalidateQueries({ queryKey: ["bdm-report"] });
            qc.invalidateQueries({ queryKey: ["employee-dashboard"] });
        }
        catch {
            toast("Network error while submitting leave request", "error");
        }
        finally {
            submitLockRef.current = false;
            setSubmitting(false);
        }
    }

    if (isLoading) {
        return <BrandedLoader label="Loading leave requests..."/>;
    }

    if (isError && !data) {
        return (
          <Card className="p-8 text-center space-y-3 max-w-lg mx-auto my-8">
            <p className="text-base font-bold text-slate-900 dark:text-white">Failed to load leave requests</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {error?.message || "Unable to fetch your leave history. Please try again."}
            </p>
            <div className="pt-1">
              <Button type="button" onClick={() => refetch()}>Retry</Button>
            </div>
          </Card>
        );
    }

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Advance Leave Requests</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Apply for advance or planned leave and track HR confirmation &amp; attendance mark status.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <CalendarPlus className="w-4 h-4 text-sky-600"/>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Request Advance Leave
              </h2>
            </div>
            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <Label required>Leave Type</Label>
                <Select value={leaveType} onChange={(e) => { setLeaveType(e.target.value); if (e.target.value !== "CUSTOM") setCustomLeaveType(""); }}>
                  <option value="CASUAL">Casual Leave</option>
                  <option value="SICK">Sick Leave</option>
                  <option value="EARNED">Earned Leave</option>
                  <option value="UNPAID">Unpaid Leave (LWP)</option>
                  <option value="CUSTOM">Custom Leave Type</option>
                </Select>
              </div>
              {leaveType === "CUSTOM" && (
                <div>
                  <Label required>Custom Leave Type</Label>
                  <Input
                    value={customLeaveType}
                    onChange={(e) => setCustomLeaveType(e.target.value)}
                    placeholder="e.g. Emergency, Marriage, Bereavement..."
                    maxLength={60}
                    minLength={2}
                    required
                  />
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label required>From Date</Label>
                  <Input type="date" value={fromDate} onChange={(e) => handleDatesChange(e.target.value, toDate < e.target.value ? e.target.value : toDate)} required/>
                </div>
                <div>
                  <Label required>To Date</Label>
                  <Input type="date" value={toDate} min={fromDate} onChange={(e) => handleDatesChange(fromDate, e.target.value)} required/>
                </div>
              </div>
              <div>
                <Label required>Total Days (use 0.5 for Half Day)</Label>
                <Input type="number" step={0.5} min={0.5} value={days} onChange={(e) => setDays(Number(e.target.value))} required/>
                {hasDaysMismatch && (
                  <p className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    Warning: Selected date span is {expectedSpan} day(s), but total days is set to {numericDays}.
                  </p>
                )}
              </div>
              <div>
                <Label required>Reason</Label>
                <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain your leave plan..." required minLength={3}/>
              </div>
              <Button type="submit" className="w-full">
                Submit Advance Leave Request
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-2 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                My Leave History ({leaves.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase text-slate-500 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Dates</th>
                    <th className="px-4 py-3">Days</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Marked As</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {leaves.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No leave requests submitted yet.</td></tr>
                  ) : leaves.map((l) => (
                    <tr key={l._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                      <td className="px-4 py-3 font-semibold text-xs">{formatLeaveType(l)}</td>
                      <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                        {l.fromDate === l.toDate ? l.fromDate : `${l.fromDate} → ${l.toDate}`}
                      </td>
                      <td className="px-4 py-3 tabular-nums font-semibold">{l.days}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{l.reason}</td>
                      <td className="px-4 py-3 text-xs">
                        {l.status === "APPROVED" && l.approvedMarkAs ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {l.days === 0.5 ? "Half Day" : l.approvedMarkAs === "PAID_LEAVE" ? "Paid Leave" : "Leave (Unpaid)"}
                          </span>
                        ) : (
                          <span className="text-slate-400">Awaiting HR</span>
                        )}
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={l.status}/></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <ConfirmModal
          open={confirmOpen}
          onClose={() => { if (!submitting) setConfirmOpen(false); }}
          title="Confirm Advance Leave Request"
          message={`Submit ${leaveType === "CUSTOM" ? customLeaveType.trim() || "Custom" : leaveType} leave request from ${fromDate} to ${toDate} (${days} day(s)) to HR for approval?${hasDaysMismatch ? ` Note: date span is ${expectedSpan} day(s).` : ""}`}
          confirmLabel="Submit Leave"
          loading={submitting}
          onConfirm={executeSubmitLeave}
        />
      </div>
    );
}
