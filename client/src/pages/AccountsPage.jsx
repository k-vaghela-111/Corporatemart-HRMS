import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle, Download, ExternalLink, FileText, RotateCcw, Send, FileSpreadsheet, Eye, Search, } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, Select, StatusBadge, Textarea, } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { DEPARTMENTS, EMPTY_ARRAY, formatINR, getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

const PAGE_SIZE = 15;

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
    const [verifying, setVerifying] = useState(false);
    const [returning, setReturning] = useState(false);
    const [returnOpen, setReturnOpen] = useState(false);
    const [returnRemarks, setReturnRemarks] = useState("");
    const [batchSending, setBatchSending] = useState(false);
    const [confirmAction, setConfirmAction] = useState(null);
    const [search, setSearch] = useState("");
    const deferredSearch = useDeferredValue(search);
    const [department, setDepartment] = useState("ALL");
    const [payFilter, setPayFilter] = useState("ALL");
    const [returnFilter, setReturnFilter] = useState("ALL");
    const [page, setPage] = useState(1);
    const revealLockRef = useRef(new Set());
    const openSlipLockRef = useRef(new Set());
    const openProofLockRef = useRef(new Set());
    const verifyLockRef = useRef(false);
    const payLockRef = useRef(false);
    const returnLockRef = useRef(false);
    const sendHrLockRef = useRef(false);

    const { data: runsData, isLoading: runsLoading, isError: runsError, error: runsErrorObj, refetch: refetchRuns } = useQuery({
        queryKey: ["payroll-runs"],
        queryFn: ({ signal }) => apiJson("/api/payroll", { signal }),
        placeholderData: keepPreviousData,
    });
    const allRuns = runsData?.runs || EMPTY_ARRAY;
    const receivedRuns = useMemo(() => allRuns.filter((r) => r.status !== "HR_DRAFT"), [allRuns]);
    const pendingRuns = useMemo(() => receivedRuns.filter((r) => r.status !== "FULLY_PAID" || !r.paidDetailsSentToHrAt || (r.unsentPaidCount || 0) > 0), [receivedRuns]);
    const completedRuns = useMemo(() => receivedRuns.filter((r) => r.status === "FULLY_PAID" && Boolean(r.paidDetailsSentToHrAt) && (r.unsentPaidCount || 0) === 0), [receivedRuns]);
    const visibleRuns = showHistory ? receivedRuns : pendingRuns;
    const activeRunId = visibleRuns.some((r) => r._id === selectedRunId)
        ? selectedRunId
        : (visibleRuns[0]?._id || "");
    const { data: runDetail, isLoading: detailLoading, isError: detailError, error: detailErrorObj, refetch } = useQuery({
        queryKey: ["payroll-run", activeRunId],
        queryFn: ({ signal }) => apiJson(`/api/payroll/${encodeURIComponent(activeRunId)}`, { signal }),
        enabled: Boolean(activeRunId),
        placeholderData: keepPreviousData,
    });
    const run = runDetail?.run;
    const items = runDetail?.items || EMPTY_ARRAY;
    const paidItemsCount = useMemo(() => items.filter((i) => i.paymentStatus === "PAID").length, [items]);
    const returnedItemsCount = useMemo(() => items.filter((i) => i.sentBackToHr).length, [items]);
    const hasPaidItems = paidItemsCount > 0;
    const unsentPaidItems = useMemo(() => items.filter((i) => i.paymentStatus === "PAID" && !i.sentBackToHr), [items]);
    const unpaidItems = useMemo(() => items.filter((i) => i.paymentStatus === "UNPAID"), [items]);
    const unpaidIdSet = useMemo(() => new Set(unpaidItems.map((u) => u._id)), [unpaidItems]);
    const selectedUnpaidIds = useMemo(() => selectedIds.filter((id) => unpaidIdSet.has(id)), [selectedIds, unpaidIdSet]);
    const departments = useMemo(() => Array.from(new Set([...DEPARTMENTS, ...items.map((i) => i.department).filter(Boolean)])).sort(), [items]);
    const filteredItems = useMemo(() => items.filter((item) => {
        if (department !== "ALL" && item.department !== department)
            return false;
        if (payFilter !== "ALL" && item.paymentStatus !== payFilter)
            return false;
        if (returnFilter === "RETURNED" && !item.sentBackToHr)
            return false;
        if (returnFilter === "NOT_RETURNED" && item.sentBackToHr)
            return false;
        if (deferredSearch.trim()) {
            const q = deferredSearch.trim().toLowerCase();
            if (!`${item.employeeCode} ${item.employeeName} ${item.department || ""} ${item.utrReference || ""} ${item.bank?.bankName || ""}`.toLowerCase().includes(q))
                return false;
        }
        return true;
    }), [items, department, payFilter, returnFilter, deferredSearch]);
    const selectableFilteredIds = useMemo(() => filteredItems.filter((i) => i.paymentStatus === "UNPAID").map((i) => i._id), [filteredItems]);
    const payTargetItems = useMemo(() => {
        const set = new Set(payTargetIds);
        return items.filter((i) => set.has(i._id));
    }, [items, payTargetIds]);
    const payTargetTotalPaise = useMemo(() => payTargetItems.reduce((sum, i) => sum + (Number(i.netPayPaise) || 0), 0), [payTargetItems]);
    const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedItems = filteredItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    useEffect(() => {
        setPage(1);
    }, [activeRunId, showHistory, deferredSearch, department, payFilter, returnFilter]);
    useEffect(() => {
        setRevealedAccts({});
        setSelectedIds([]);
    }, [activeRunId]);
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
        const slipId = String(item._id);
        if (openSlipLockRef.current.has(slipId))
            return;
        openSlipLockRef.current.add(slipId);
        try {
            const res = await fetch(`/api/slips/${slipId}/download${download ? "" : "?view=1"}`, {
                credentials: "include",
            });
            if (!res.ok) {
                const err = await parseJsonSafe(res);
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
        finally {
            openSlipLockRef.current.delete(slipId);
        }
    }
    async function openBankProof(bank) {
        const chequeUrl = bank?.chequeUrl || "";
        const chequeKey = typeof bank === "string" ? bank : (bank?.chequeKey || "");
        if (chequeUrl) {
            window.open(chequeUrl, "_blank", "noopener,noreferrer");
            return;
        }
        if (!chequeKey || openProofLockRef.current.has(chequeKey))
            return;
        openProofLockRef.current.add(chequeKey);
        try {
            const res = await fetch(`/api/files/${encodeURIComponent(chequeKey)}`, {
                credentials: "include",
            });
            if (!res.ok) {
                const err = await parseJsonSafe(res);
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
        finally {
            openProofLockRef.current.delete(chequeKey);
        }
    }
    async function revealAccount(empId) {
        const key = String(empId);
        if (revealLockRef.current.has(key))
            return;
        revealLockRef.current.add(key);
        try {
            const res = await fetch(`/api/employees/${empId}/reveal`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ field: "account" }),
            });
            const d = await parseJsonSafe(res);
            if (res.ok) {
                setRevealedAccts((p) => ({ ...p, [empId]: d.value }));
                toast("Bank account revealed (logged in audit log)", "info");
            }
            else {
                toast(d.error || "Failed to reveal bank account", "error");
            }
        }
        catch {
            toast("Network error while revealing bank account", "error");
        }
        finally {
            revealLockRef.current.delete(key);
        }
    }
    async function verifySelected() {
        if (!selectedUnpaidIds.length || !activeRunId || verifyLockRef.current)
            return false;
        verifyLockRef.current = true;
        setVerifying(true);
        try {
            const res = await fetch(`/api/accounts/${activeRunId}/verify`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ itemIds: selectedUnpaidIds }),
            });
            if (res.ok) {
                toast("Selected rows verified", "success");
                setSelectedIds([]);
                refetch();
                return true;
            }
            const d = await parseJsonSafe(res);
            toast(d.error || "Failed to verify selected rows", "error");
            return false;
        }
        catch {
            toast("Network error while verifying selected rows", "error");
            return false;
        }
        finally {
            verifyLockRef.current = false;
            setVerifying(false);
        }
    }
    async function handleMarkPaid(e) {
        e.preventDefault();
        if (!activeRunId || !payTargetIds.length || payLockRef.current)
            return;
        payLockRef.current = true;
        setPaying(true);
        try {
            const res = await fetch(`/api/accounts/${activeRunId}/mark-paid`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ itemIds: payTargetIds, paymentDate, paymentMode, utrReference }),
            });
            const d = await parseJsonSafe(res);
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
        catch {
            toast("Network error while recording payment", "error");
        }
        finally {
            payLockRef.current = false;
            setPaying(false);
        }
    }
    async function handleReturnToHr(e) {
        e.preventDefault();
        if (!activeRunId || returnLockRef.current)
            return;
        returnLockRef.current = true;
        setReturning(true);
        try {
            const res = await fetch(`/api/payroll/${activeRunId}/return-to-hr`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ remarks: returnRemarks }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to return", "error");
                return;
            }
            toast("Payroll returned to HR", "info");
            setReturnOpen(false);
            setReturnRemarks("");
            setRevealedAccts({});
            setSelectedIds([]);
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
        }
        catch {
            toast("Network error while returning payroll to HR", "error");
        }
        finally {
            returnLockRef.current = false;
            setReturning(false);
        }
    }
    async function sendPaidDetailsToHr() {
        if (!activeRunId || sendHrLockRef.current)
            return false;
        sendHrLockRef.current = true;
        setBatchSending(true);
        try {
            const res = await fetch(`/api/accounts/${activeRunId}/send-to-hr`, {
                method: "POST",
                credentials: "include",
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to send details to HR", "error");
                return false;
            }
            toast(`Sent ${d.paidCount} paid employee details back to HR for salary slip dispatch!`, "success");
            setSelectedIds([]);
            setRevealedAccts({});
            setSelectedRunId("");
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
            refetch();
            return true;
        }
        catch {
            toast("Network error while sending paid details to HR", "error");
            return false;
        }
        finally {
            sendHrLockRef.current = false;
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
          {completedRuns.length > 0 && (<Button size="sm" variant="outline" onClick={() => { setShowHistory((p) => !p); setSelectedIds([]); setRevealedAccts({}); }}>
              {showHistory ? `Hide Returned History` : `Returned History (${completedRuns.length})`}
            </Button>)}
          {visibleRuns.length > 0 && (<Select value={activeRunId} onChange={(e) => {
                    setSelectedRunId(e.target.value);
                    setSelectedIds([]);
                    setRevealedAccts({});
                    clearFilters();
                }} className="sm:w-56">
              {visibleRuns.map((r) => (<option key={r._id} value={r._id}>
                  {r.month} · {r.employeeCount} emp ({r.paidDetailsSentToHrAt && r.status === "FULLY_PAID" ? "Returned to HR" : r.status.replace(/_/g, " ")})
                </option>))}
            </Select>)}
        </div>
      </div>

      {(runsError || detailError) && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40 px-4 py-3 text-xs flex items-center justify-between gap-2 text-rose-800 dark:text-rose-200">
          <span>{runsErrorObj?.message || detailErrorObj?.message || "Failed to load payout data."}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => { refetchRuns(); if (activeRunId) refetch(); }}>Retry</Button>
        </div>
      )}

      {runsLoading || (activeRunId && detailLoading) ? (<BrandedLoader label="Loading payout queue..."/>) : (runsError && !runsData) ? (<Card className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Unable to load payout runs.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => refetchRuns()}>Retry</Button>
        </Card>) : !run ? (<Card className="p-10 text-center space-y-2">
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
                {paidItemsCount} / {items.length}
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-slate-500">Returned to HR</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-sky-600 mt-1">
                {returnedItemsCount} / {paidItemsCount}
              </p>
            </Card>
          </div>

          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={selectedUnpaidIds.length === 0 || verifying} onClick={() => setConfirmAction({ type: "VERIFY" })}>
                <CheckCircle className="w-3.5 h-3.5"/> Verify Selected ({selectedUnpaidIds.length})
              </Button>
              <Button size="sm" disabled={selectedUnpaidIds.length === 0} onClick={() => {
                setPayTargetIds(selectedUnpaidIds);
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
                      <input type="checkbox" aria-label="Select all unpaid employees in view" disabled={selectableFilteredIds.length === 0} checked={selectableFilteredIds.length > 0 && selectableFilteredIds.every((id) => selectedUnpaidIds.includes(id))} onChange={(e) => setSelectedIds(e.target.checked ? selectableFilteredIds : [])} className="cursor-pointer disabled:cursor-not-allowed"/>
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
                  {paginatedItems.length === 0 ? (<tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No employees match your filter.
                      </td>
                    </tr>) : paginatedItems.map((item) => (<tr key={item._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors">
                      <td className="px-4 py-3">
                        <input type="checkbox" aria-label={`Select ${item.employeeName}`} disabled={item.paymentStatus === "PAID"} title={item.paymentStatus === "PAID" ? "Already paid" : `Select ${item.employeeName}`} checked={item.paymentStatus !== "PAID" && selectedUnpaidIds.includes(item._id)} onChange={(e) => setSelectedIds((prev) => e.target.checked ? [...prev, item._id] : prev.filter((x) => x !== item._id))} className="cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"/>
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
            <Pagination page={safePage} totalItems={filteredItems.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
          </Card>
        </>)}

      <Modal open={payModalOpen} onClose={() => { if (!paying) setPayModalOpen(false); }} disableClose={paying} title={`Mark ${payTargetItems.length} Employee(s) as Paid`}>
        <form onSubmit={handleMarkPaid} className="space-y-4">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {payTargetItems.length} employee(s) selected
              </span>
              <span className="text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                Total Payout: {formatINR(payTargetTotalPaise)}
              </span>
            </div>
            {payTargetItems.length > 0 && (
              <ul className="space-y-1 max-h-28 overflow-y-auto pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50 text-slate-600 dark:text-slate-300">
                {payTargetItems.slice(0, 5).map((item) => (
                  <li key={item._id} className="flex items-center justify-between gap-2">
                    <span className="truncate">{item.employeeCode} · {item.employeeName}</span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">{formatINR(item.netPayPaise)}</span>
                  </li>
                ))}
                {payTargetItems.length > 5 && (
                  <li className="text-[11px] text-slate-500 italic">
                    +{payTargetItems.length - 5} more employee(s)
                  </li>
                )}
              </ul>
            )}
          </div>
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
            <Button type="submit" loading={paying} disabled={paying || payTargetItems.length === 0}>{paying ? "Processing..." : "Confirm Payment"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={returnOpen} onClose={() => { if (!returning) setReturnOpen(false); }} disableClose={returning} title="Return Payroll to HR">
        <form onSubmit={handleReturnToHr} className="space-y-4">
          <div><Label required>Reason / Remarks for HR</Label><Textarea rows={3} value={returnRemarks} onChange={(e) => setReturnRemarks(e.target.value)} required/></div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={returning} onClick={() => setReturnOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={returning} disabled={returning}>{returning ? "Returning..." : "Return to HR"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => {
            if (verifying || batchSending)
                return;
            setConfirmAction(null);
        }}
        title={confirmAction?.type === "SEND_TO_HR" ? "Send Paid Details Back to HR" : "Verify Selected Employees"}
        message={confirmAction?.type === "SEND_TO_HR"
            ? `Send ${unsentPaidItems.length} paid employee record(s) back to HR so they can generate & email salary slips?`
            : `Mark ${selectedUnpaidIds.length} selected employee(s) as verified by Accounts?`}
        confirmLabel={confirmAction?.type === "SEND_TO_HR" ? "Send Back to HR" : "Confirm Verify"}
        loading={verifying || batchSending}
        onConfirm={async () => {
            const type = confirmAction?.type;
            let ok = false;
            if (type === "VERIFY") {
                ok = await verifySelected();
            }
            else if (type === "SEND_TO_HR") {
                ok = await sendPaidDetailsToHr();
            }
            if (ok)
                setConfirmAction(null);
        }}
      />
    </div>);
}
