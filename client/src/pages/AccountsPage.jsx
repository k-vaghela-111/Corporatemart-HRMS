import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle, Download, ExternalLink, FileText, RotateCcw, Send, FileSpreadsheet, Eye, Search, } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, Select, StatusBadge, Textarea, } from "../components/ui/primitives";
import { useToast } from "../components/providers";
import { DEPARTMENTS, formatINR, getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";
export default function AccountsPage() {
    const qc = useQueryClient();
    const { toast } = useToast();
    const [selectedRunId, setSelectedRunId] = useState("");
    const [showHistory, setShowHistory] = useState(false);
    const [selectedIds, setSelectedIds] = useState([]);
    const [revealedAccts, setRevealedAccts] = useState({});
    const [payModalOpen, setPayModalOpen] = useState(false);
    const [payTargetIds, setPayTargetIds] = useState([]);
    const [paymentDate, setPaymentDate] = useState(getTodayDate());
    const [paymentMode, setPaymentMode] = useState("BANK_TRANSFER");
    const [utrReference, setUtrReference] = useState("");
    const [paying, setPaying] = useState(false);
    const [returnOpen, setReturnOpen] = useState(false);
    const [returnRemarks, setReturnRemarks] = useState("");
    const [batchSending, setBatchSending] = useState(false);
    const [confirmAction, setConfirmAction] = useState(null);
    const [search, setSearch] = useState("");
    const [department, setDepartment] = useState("ALL");
    const [payFilter, setPayFilter] = useState("ALL");
    const [returnFilter, setReturnFilter] = useState("ALL");
    const { data: runsData, isLoading: runsLoading } = useQuery({
        queryKey: ["payroll-runs"],
        queryFn: () => fetch("/api/payroll", { credentials: "include" }).then((r) => r.json()),
    });
    const receivedRuns = (runsData?.runs || []).filter((r) => r.status !== "HR_DRAFT");
    const pendingRuns = receivedRuns.filter((r) => r.status !== "FULLY_PAID" || !r.paidDetailsSentToHrAt || (r.unsentPaidCount || 0) > 0);
    const completedRuns = receivedRuns.filter((r) => r.status === "FULLY_PAID" && Boolean(r.paidDetailsSentToHrAt) && (r.unsentPaidCount || 0) === 0);
    const visibleRuns = showHistory ? receivedRuns : pendingRuns;
    const activeRunId = visibleRuns.some((r) => r._id === selectedRunId)
        ? selectedRunId
        : (visibleRuns[0]?._id || "");
    const { data: runDetail, isLoading: detailLoading, refetch } = useQuery({
        queryKey: ["payroll-run", activeRunId],
        queryFn: () => fetch(`/api/payroll/${activeRunId}`, { credentials: "include" }).then((r) => r.json()),
        enabled: Boolean(activeRunId),
    });
    const run = runDetail?.run;
    const items = runDetail?.items || [];
    const hasPaidItems = items.some((i) => i.paymentStatus === "PAID");
    const unsentPaidItems = items.filter((i) => i.paymentStatus === "PAID" && !i.sentBackToHr);
    const unpaidItems = items.filter((i) => i.paymentStatus === "UNPAID");
    const departments = Array.from(new Set([...DEPARTMENTS, ...items.map((i) => i.department).filter(Boolean)])).sort();
    const filteredItems = items.filter((item) => {
        if (department !== "ALL" && item.department !== department)
            return false;
        if (payFilter !== "ALL" && item.paymentStatus !== payFilter)
            return false;
        if (returnFilter === "RETURNED" && !item.sentBackToHr)
            return false;
        if (returnFilter === "NOT_RETURNED" && item.sentBackToHr)
            return false;
        if (search.trim()) {
            const q = search.trim().toLowerCase();
            if (!`${item.employeeCode} ${item.employeeName} ${item.department || ""} ${item.utrReference || ""} ${item.bank?.bankName || ""}`.toLowerCase().includes(q))
                return false;
        }
        return true;
    });
    const hasActiveFilters = Boolean(search.trim()) || department !== "ALL" || payFilter !== "ALL" || returnFilter !== "ALL";
    function clearFilters() {
        setSearch("");
        setDepartment("ALL");
        setPayFilter("ALL");
        setReturnFilter("ALL");
    }
    function exportAccountsExcel() {
        if (!run)
            return;
        exportToExcel(`payouts-${run.month}.xlsx`, `Payouts ${run.month}`, [
            { header: "Emp ID", key: "employeeCode" },
            { header: "Employee Name", key: "employeeName" },
            { header: "Department", key: "department" },
            { header: "Bank Name", value: (i) => i.bank?.bankName || "" },
            { header: "Branch", value: (i) => i.bank?.branch || "" },
            { header: "IFSC", value: (i) => i.bank?.ifsc || "" },
            { header: "Account No (Masked)", value: (i) => i.bank?.accountMasked || "" },
            { header: "Net Salary (INR)", value: (i) => Number(((Number(i.netPayPaise) || 0) / 100).toFixed(2)) },
            { header: "Payment Status", key: "paymentStatus" },
            { header: "Payment Date", value: (i) => i.paymentDate || "" },
            { header: "Payment Mode", value: (i) => i.paymentMode || "" },
            { header: "UTR / Reference", value: (i) => i.utrReference || "" },
            { header: "Returned to HR", value: (i) => i.sentBackToHr ? "Yes" : "No" },
        ], filteredItems);
    }
    async function openSlipFile(item, download = false) {
        try {
            const res = await fetch(`/api/slips/${item._id}/download${download ? "" : "?view=1"}`, {
                credentials: "include",
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                toast(err.error || "Failed to load salary slip", "error");
                return;
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            if (download) {
                const a = document.createElement("a");
                a.href = url;
                a.download = `Payslip-${item.employeeCode}-${item.month}.pdf`;
                document.body.appendChild(a);
                a.click();
                a.remove();
            }
            else {
                window.open(url, "_blank", "noopener,noreferrer");
            }
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
        }
        catch {
            toast("Unable to open salary slip PDF", "error");
        }
    }
    async function openBankProof(bank) {
        const chequeUrl = bank?.chequeUrl || "";
        const chequeKey = typeof bank === "string" ? bank : (bank?.chequeKey || "");
        if (chequeUrl) {
            window.open(chequeUrl, "_blank", "noopener,noreferrer");
            return;
        }
        if (!chequeKey)
            return;
        try {
            const res = await fetch(`/api/files/${encodeURIComponent(chequeKey)}`, {
                credentials: "include",
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                toast(err.error || "Bank account proof document not found", "error");
                return;
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            window.open(url, "_blank", "noopener,noreferrer");
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
        }
        catch {
            toast("Unable to open bank account PDF", "error");
        }
    }
    async function revealAccount(empId) {
        const res = await fetch(`/api/employees/${empId}/reveal`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ field: "account" }),
        });
        const d = await res.json().catch(() => ({}));
        if (res.ok) {
            setRevealedAccts((p) => ({ ...p, [empId]: d.value }));
            toast("Bank account revealed (logged in audit log)", "info");
        }
        else {
            toast(d.error || "Failed to reveal bank account", "error");
        }
    }
    async function verifySelected() {
        if (!selectedIds.length || !activeRunId)
            return;
        const res = await fetch(`/api/accounts/${activeRunId}/verify`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ itemIds: selectedIds }),
        });
        if (res.ok) {
            toast("Selected rows verified", "success");
            setSelectedIds([]);
            refetch();
        }
        else {
            const d = await res.json().catch(() => ({}));
            toast(d.error || "Failed to verify selected rows", "error");
        }
    }
    async function handleMarkPaid(e) {
        e.preventDefault();
        if (!activeRunId || !payTargetIds.length)
            return;
        setPaying(true);
        try {
            const res = await fetch(`/api/accounts/${activeRunId}/mark-paid`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ itemIds: payTargetIds, paymentDate, paymentMode, utrReference }),
            });
            const d = await res.json();
            if (!res.ok) {
                toast(d.error || "Payment failed", "error");
                return;
            }
            toast(`Marked ${d.paidCount} employee(s) PAID! Click "Send Paid Details Back to HR" when ready.`, "success");
            setPayModalOpen(false);
            setUtrReference("");
            setSelectedIds([]);
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
            refetch();
        }
        finally {
            setPaying(false);
        }
    }
    async function handleReturnToHr(e) {
        e.preventDefault();
        setBatchSending(true);
        try {
            const res = await fetch(`/api/payroll/${activeRunId}/return-to-hr`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ remarks: returnRemarks }),
            });
            const d = await res.json();
            if (!res.ok) {
                toast(d.error || "Failed to return", "error");
                return;
            }
            toast("Payroll returned to HR", "info");
            setReturnOpen(false);
            setReturnRemarks("");
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
        }
        finally {
            setBatchSending(false);
        }
    }
    async function sendPaidDetailsToHr() {
        if (!activeRunId)
            return;
        setBatchSending(true);
        try {
            const res = await fetch(`/api/accounts/${activeRunId}/send-to-hr`, {
                method: "POST",
                credentials: "include",
            });
            const d = await res.json();
            if (!res.ok) {
                toast(d.error || "Failed to send details to HR", "error");
                return;
            }
            toast(`Sent ${d.paidCount} paid employee details back to HR for salary slip dispatch!`, "success");
            setSelectedRunId("");
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
            refetch();
        }
        finally {
            setBatchSending(false);
        }
    }
    return (<div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Accounts Payouts</h1>
          <p className="text-sm text-slate-500">
            Verify received payroll reports, process payments, and send paid details back to HR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {completedRuns.length > 0 && (<Button size="sm" variant="outline" onClick={() => setShowHistory((p) => !p)}>
              {showHistory ? `Hide Returned History` : `Returned History (${completedRuns.length})`}
            </Button>)}
          {visibleRuns.length > 0 && (<Select value={activeRunId} onChange={(e) => {
                    setSelectedRunId(e.target.value);
                    setSelectedIds([]);
                    clearFilters();
                }} className="sm:w-56">
              {visibleRuns.map((r) => (<option key={r._id} value={r._id}>
                  {r.month} · {r.employeeCount} emp ({r.paidDetailsSentToHrAt && r.status === "FULLY_PAID" ? "Returned to HR" : r.status.replace(/_/g, " ")})
                </option>))}
            </Select>)}
        </div>
      </div>

      {runsLoading || (activeRunId && detailLoading) ? (<BrandedLoader label="Loading payout queue..."/>) : !run ? (<Card className="p-10 text-center space-y-2">
          <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto"/>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {completedRuns.length > 0
                ? "All caught up! All paid payroll runs have been returned to HR."
                : "No payroll reports have been sent by HR yet."}
          </p>
        </Card>) : (<>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-5">
              <p className="text-xs font-medium text-slate-500">Run Status ({run.month})</p>
              <div className="mt-2"><StatusBadge status={run.status}/></div>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-slate-500">Total Net Payout</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums mt-1">{formatINR(run.totalNetPaise)}</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-slate-500">Paid / Total</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums mt-1">
                {items.filter((i) => i.paymentStatus === "PAID").length} / {items.length}
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-slate-500">Returned to HR</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-sky-600 mt-1">
                {items.filter((i) => i.sentBackToHr).length} /{" "}
                {items.filter((i) => i.paymentStatus === "PAID").length}
              </p>
            </Card>
          </div>

          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={selectedIds.length === 0} onClick={() => setConfirmAction({ type: "VERIFY" })}>
                <CheckCircle className="w-3.5 h-3.5"/> Verify Selected ({selectedIds.length})
              </Button>
              <Button size="sm" disabled={selectedIds.filter((id) => unpaidItems.some((u) => u._id === id)).length === 0} onClick={() => {
                setPayTargetIds(selectedIds.filter((id) => unpaidItems.some((u) => u._id === id)));
                setPayModalOpen(true);
            }}>
                Mark Selected Paid
              </Button>
              {unpaidItems.length > 0 && (<Button size="sm" className="bg-sky-600 hover:bg-sky-700" onClick={() => {
                    setPayTargetIds(unpaidItems.map((u) => u._id));
                    setPayModalOpen(true);
                }}>
                  Pay All Unpaid ({unpaidItems.length})
                </Button>)}
              {!hasPaidItems && (<Button size="sm" variant="danger" onClick={() => setReturnOpen(true)}>
                  <RotateCcw className="w-3.5 h-3.5"/> Return to HR
                </Button>)}
            </div>

            <div className="flex flex-wrap gap-2">
              {unsentPaidItems.length > 0 ? (<Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" disabled={batchSending} onClick={() => setConfirmAction({ type: "SEND_TO_HR" })}>
                  <Send className="w-3.5 h-3.5"/>
                  {batchSending ? "Sending to HR..." : "Send Paid Details Back to HR"}
                </Button>) : hasPaidItems && unpaidItems.length === 0 ? (<span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-lg">
                  <CheckCircle className="w-3.5 h-3.5"/> Returned to HR
                </span>) : null}
            </div>
          </Card>

          <Card className="p-4 space-y-2.5">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
                <Input placeholder="Filter by Emp ID, name, bank, or UTR..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10"/>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:flex lg:items-center shrink-0">
                <Select value={department} onChange={(e) => setDepartment(e.target.value)} className="lg:w-44">
                  <option value="ALL">All Departments</option>
                  {departments.map((d) => (<option key={d} value={d}>{d}</option>))}
                </Select>
                <Select value={payFilter} onChange={(e) => setPayFilter(e.target.value)} className="lg:w-38">
                  <option value="ALL">All Payment</option>
                  <option value="UNPAID">Unpaid</option>
                  <option value="PAID">Paid</option>
                </Select>
                <Select value={returnFilter} onChange={(e) => setReturnFilter(e.target.value)} className="lg:w-44">
                  <option value="ALL">All HR Status</option>
                  <option value="NOT_RETURNED">Not Returned to HR</option>
                  <option value="RETURNED">Returned to HR</option>
                </Select>
              </div>
              {hasActiveFilters && (<Button type="button" size="sm" variant="outline" onClick={clearFilters} className="h-10 shrink-0 whitespace-nowrap">
                  <RotateCcw className="w-3.5 h-3.5"/> Clear
                </Button>)}
            </div>
            {hasActiveFilters && (<p className="text-xs text-slate-500">
                Showing <strong className="text-slate-800 dark:text-slate-200">{filteredItems.length}</strong> of{" "}
                <strong className="text-slate-800 dark:text-slate-200">{items.length}</strong> employee(s)
              </p>)}
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">
                      <input type="checkbox" checked={filteredItems.length > 0 && filteredItems.every((i) => selectedIds.includes(i._id))} onChange={(e) => setSelectedIds(e.target.checked ? filteredItems.map((i) => i._id) : [])}/>
                    </th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Bank Details</th>
                    <th className="px-4 py-3">Net Salary</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Slip Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredItems.length === 0 ? (<tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No employees match your filter.
                      </td>
                    </tr>) : filteredItems.map((item) => (<tr key={item._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors">
                      <td className="px-4 py-3">
                        <input type="checkbox" checked={selectedIds.includes(item._id)} onChange={(e) => setSelectedIds((prev) => e.target.checked ? [...prev, item._id] : prev.filter((x) => x !== item._id))}/>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{item.employeeName}</div>
                        <div className="text-xs text-slate-500">{item.employeeCode} · {item.department}</div>
                      </td>
                      <td className="px-4 py-3 text-xs space-y-1">
                        <div className="font-medium">
                          {item.bank?.bankName} · {item.bank?.ifsc}
                          {item.bank?.branch ? ` (${item.bank.branch})` : ""}
                        </div>
                        <div className="font-mono flex items-center gap-1.5">
                          {revealedAccts[item.employeeId] || item.bank?.accountMasked}
                          {!revealedAccts[item.employeeId] && (<button type="button" onClick={() => revealAccount(item.employeeId)} className="text-indigo-600 hover:underline inline-flex items-center gap-0.5">
                              <Eye className="w-3 h-3"/> Reveal
                            </button>)}
                        </div>
                        {item.bank?.chequeKey && (<button type="button" onClick={() => openBankProof(item.bank)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                            <FileText className="w-3 h-3"/> View Bank Proof PDF
                          </button>)}
                      </td>
                      <td className="px-4 py-3 font-bold">{formatINR(item.netPayPaise)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={item.paymentStatus}/>
                        {item.utrReference && (<div className="text-[11px] font-mono text-slate-500 mt-0.5">{item.utrReference}</div>)}
                        {item.sentBackToHr && (<div className="text-[10px] font-semibold text-emerald-600 mt-0.5">Sent to HR</div>)}
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={item.slipStatus}/></td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {item.paymentStatus === "UNPAID" ? (<Button size="sm" onClick={() => {
                        setPayTargetIds([item._id]);
                        setPayModalOpen(true);
                    }}>
                              Mark Paid
                            </Button>) : item.slipFileKey ? (<div className="flex items-center gap-1">
                              <Button size="sm" variant="outline" title="Open PDF" onClick={() => openSlipFile(item, false)}>
                                <ExternalLink className="w-3.5 h-3.5"/> Open
                              </Button>
                              <Button size="sm" variant="outline" title="Download PDF" onClick={() => openSlipFile(item, true)}>
                                <Download className="w-3.5 h-3.5"/>
                              </Button>
                            </div>) : (<span className="text-xs text-slate-400">
                              {item.sentBackToHr ? "Sent Back to HR" : "Ready to Send to HR"}
                            </span>)}
                        </div>
                      </td>
                    </tr>))}
                </tbody>
              </table>
            </div>
          </Card>
        </>)}

      <Modal open={payModalOpen} onClose={() => setPayModalOpen(false)} title={`Mark ${payTargetIds.length} Employee(s) as Paid`}>
        <form onSubmit={handleMarkPaid} className="space-y-4">
          <div><Label required>Payment Date</Label><Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} required/></div>
          <div>
            <Label required>Payment Mode</Label>
            <Select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
              <option value="BANK_TRANSFER">Bank Transfer (NEFT / IMPS)</option>
              <option value="UPI">UPI</option>
              <option value="CHEQUE">Cheque</option>
            </Select>
          </div>
          <div><Label required>UTR / Transaction Reference</Label><Input value={utrReference} onChange={(e) => setUtrReference(e.target.value)} required minLength={3}/></div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={paying} onClick={() => setPayModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={paying}>{paying ? "Processing..." : "Confirm Payment"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={returnOpen} onClose={() => setReturnOpen(false)} title="Return Payroll to HR">
        <form onSubmit={handleReturnToHr} className="space-y-4">
          <div><Label required>Reason / Remarks for HR</Label><Textarea rows={3} value={returnRemarks} onChange={(e) => setReturnRemarks(e.target.value)} required/></div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={batchSending} onClick={() => setReturnOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={batchSending}>{batchSending ? "Returning..." : "Return to HR"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.type === "SEND_TO_HR" ? "Send Paid Details Back to HR" : "Verify Selected Employees"}
        message={confirmAction?.type === "SEND_TO_HR"
            ? `Send ${unsentPaidItems.length} paid employee record(s) back to HR so they can generate & email salary slips?`
            : `Mark ${selectedIds.length} selected employee(s) as verified by Accounts?`}
        confirmLabel={confirmAction?.type === "SEND_TO_HR" ? "Send Back to HR" : "Confirm Verify"}
        loading={batchSending}
        onConfirm={async () => {
            const type = confirmAction?.type;
            setConfirmAction(null);
            if (type === "VERIFY") {
                await verifySelected();
            }
            else if (type === "SEND_TO_HR") {
                await sendPaidDetailsToHr();
            }
        }}
      />
    </div>);
}
