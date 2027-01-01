import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calculator, Send, Edit, AlertTriangle, CheckCircle2, Mail, Download, ExternalLink, FileSpreadsheet, Search, RotateCcw, Eye } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, Select, StatusBadge, } from "../components/ui/primitives";
import { DocumentPreviewSendModal } from "../components/document-preview-send-modal";
import { Pagination } from "../components/ui/pagination";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { DEPARTMENTS, EMPTY_ARRAY, formatINR, getCurrentMonth } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

const PAGE_SIZE = 15;

export default function PayrollPage() {
    const qc = useQueryClient();
    const { toast } = useToast();
    const [month, setMonth] = useState(getCurrentMonth());
    const [calculating, setCalculating] = useState(false);
    const [sending, setSending] = useState(false);
    const [confirmSend, setConfirmSend] = useState(false);
    const [batchSending, setBatchSending] = useState(false);
    const [sendingItemId, setSendingItemId] = useState("");
    const [savingAdjustment, setSavingAdjustment] = useState(false);
    const [confirmAction, setConfirmAction] = useState(null);
    const [editItem, setEditItem] = useState(null);
    const [viewItem, setViewItem] = useState(null);
    const [bonusRupees, setBonusRupees] = useState(0);
    const [incentivesRupees, setIncentivesRupees] = useState(0);
    const [reimbursementsRupees, setReimbursementsRupees] = useState(0);
    const [advanceEmiRupees, setAdvanceEmiRupees] = useState(0);
    const [otherDeductionsRupees, setOtherDeductionsRupees] = useState(0);
    const [remark, setRemark] = useState("");
    const [search, setSearch] = useState("");
    const deferredSearch = useDeferredValue(search);
    const [department, setDepartment] = useState("ALL");
    const [payFilter, setPayFilter] = useState("ALL");
    const [slipFilter, setSlipFilter] = useState("ALL");
    const [page, setPage] = useState(1);
    const calcLockRef = useRef(false);
    const sendAccountsLockRef = useRef(false);
    const adjustLockRef = useRef(false);
    const slipSendLockRef = useRef(false);
    const openSlipLockRef = useRef(new Set());

    useEffect(() => {
        setPage(1);
    }, [month, deferredSearch, department, payFilter, slipFilter]);

    const { data: runsData, isLoading: runsLoading, isError: runsError, error: runsErrorObj, refetch: refetchRuns } = useQuery({
        queryKey: ["payroll-runs"],
        queryFn: ({ signal }) => apiJson("/api/payroll", { signal }),
        placeholderData: keepPreviousData,
    });
    const allRuns = runsData?.runs || EMPTY_ARRAY;
    const monthRuns = useMemo(() => allRuns.filter((r) => r.month === month), [allRuns, month]);
    const activeRunMeta = useMemo(() => monthRuns.find((r) => r.status === "HR_DRAFT") || monthRuns[0], [monthRuns]);
    const { data: runDetail, isLoading: detailLoading, isError: detailError, error: detailErrorObj, refetch: refetchDetail } = useQuery({
        queryKey: ["payroll-run", activeRunMeta?._id],
        queryFn: ({ signal }) => apiJson(`/api/payroll/${encodeURIComponent(activeRunMeta._id)}`, { signal }),
        enabled: Boolean(activeRunMeta?._id),
        placeholderData: keepPreviousData,
    });
    const run = runDetail?.run || activeRunMeta;
    const items = runDetail?.items || EMPTY_ARRAY;
    const filteredItems = useMemo(() => items.filter((item) => {
        if (department !== "ALL" && item.department !== department)
            return false;
        if (payFilter !== "ALL" && item.paymentStatus !== payFilter)
            return false;
        if (slipFilter !== "ALL" && (item.slipStatus || "NOT_GENERATED") !== slipFilter)
            return false;
        if (deferredSearch.trim()) {
            const q = deferredSearch.trim().toLowerCase();
            if (!`${item.employeeCode} ${item.employeeName} ${item.department || ""} ${item.designation || ""} ${item.utrReference || ""}`.toLowerCase().includes(q))
                return false;
        }
        return true;
    }), [items, department, payFilter, slipFilter, deferredSearch]);
    const filteredNetTotal = useMemo(() => filteredItems.reduce((acc, i) => acc + (i.netPayPaise || 0), 0), [filteredItems]);
    const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedItems = filteredItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    const hasActiveFilters = Boolean(search.trim()) || department !== "ALL" || payFilter !== "ALL" || slipFilter !== "ALL";
    function clearFilters() {
        setSearch("");
        setDepartment("ALL");
        setPayFilter("ALL");
        setSlipFilter("ALL");
    }
    const departments = useMemo(() => Array.from(new Set([...DEPARTMENTS, ...items.map((i) => i.department).filter(Boolean)])).sort(), [items]);
    const toRs = (p) => Number(((Number(p) || 0) / 100).toFixed(2));
    function exportPayrollExcel() {
        exportToExcel(`payroll-${month}.xlsx`, `Payroll ${month}`, [
            { header: "Emp ID", key: "employeeCode" },
            { header: "Employee Name", key: "employeeName" },
            { header: "Department", key: "department" },
            { header: "Designation", key: "designation" },
            { header: "Payable Days", value: (i) => `${i.payableDays} / ${i.workingDaysBasis || i.totalDaysInMonth}` },
            { header: "Gross Earned (INR)", value: (i) => toRs(i.grossEarnedPaise) },
            { header: "Additions (INR)", value: (i) => toRs(i.overtimePaise + i.bonusPaise + i.incentivesPaise + i.reimbursementsPaise) },
            { header: "Deductions (INR)", value: (i) => toRs(i.totalDeductionsPaise) },
            { header: "Net Pay (INR)", value: (i) => toRs(i.netPayPaise) },
            { header: "Payment Status", key: "paymentStatus" },
            { header: "Slip Status", key: "slipStatus" },
            { header: "UTR / Reference", value: (i) => i.utrReference || "" },
        ], filteredItems);
    }
    const isDraft = !run || run.status === "HR_DRAFT";
    const pendingSlipItems = useMemo(() => items.filter((i) => i.paymentStatus === "PAID" && i.sentBackToHr && i.slipStatus !== "SENT"), [items]);
    const allSlipsDispatched = useMemo(() => items.length > 0 && items.every((i) => i.paymentStatus === "PAID" && i.sentBackToHr && i.slipStatus === "SENT"), [items]);
    const currentStage = useMemo(() => (!run
        ? 0
        : run.status === "HR_DRAFT"
            ? 1
            : !items.some((i) => i.paymentStatus === "PAID" && i.sentBackToHr)
                ? 2
                : pendingSlipItems.length > 0
                    ? 3
                    : allSlipsDispatched ? 4 : 3), [run, items, pendingSlipItems.length, allSlipsDispatched]);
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
    async function sendSingleSlip(itemId, selectedBrand = "CORPORATE_MART") {
        if (slipSendLockRef.current)
            return false;
        slipSendLockRef.current = true;
        setSendingItemId(itemId);
        try {
            const res = await fetch(`/api/slips/${itemId}/send`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ brand: selectedBrand || "CORPORATE_MART" }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || `Failed to generate & send slip (HTTP ${res.status})`, "error");
                return false;
            }
            toast("Salary slip auto-generated & emailed to employee!", "success");
            qc.invalidateQueries({ queryKey: ["payroll-run", run._id] });
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
            qc.invalidateQueries({ queryKey: ["dev-emails"] });
            return true;
        }
        catch {
            toast("Unable to reach server while sending salary slip", "error");
            return false;
        }
        finally {
            slipSendLockRef.current = false;
            setSendingItemId("");
        }
    }
    async function sendAllSlips(retryFailed = false) {
        if (!run?._id || slipSendLockRef.current)
            return false;
        slipSendLockRef.current = true;
        setBatchSending(true);
        try {
            let hasMore = true;
            let loops = 0;
            let totalSentNow = 0;
            let totalFailedNow = 0;
            let lastErrors = [];
            let abortedWithError = false;
            const attemptedIds = new Set();
            while (hasMore && loops < 30) {
                loops++;
                const res = await fetch("/api/slips/send-batch", {
                    method: "POST",
                    credentials: "include",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        runId: run._id,
                        retryFailed,
                        excludeIds: Array.from(attemptedIds),
                    }),
                });
                const d = await parseJsonSafe(res);
                if (!res.ok) {
                    abortedWithError = true;
                    toast(d.error || `Batch send failed (HTTP ${res.status})`, "error");
                    break;
                }
                if (Array.isArray(d.attemptedIds)) {
                    for (const aid of d.attemptedIds)
                        attemptedIds.add(String(aid));
                }
                totalSentNow += d.sentNow || 0;
                totalFailedNow += d.failedNow || 0;
                if (Array.isArray(d.batchJob?.errors) && d.batchJob.errors.length > 0) {
                    lastErrors = d.batchJob.errors;
                }
                hasMore = Boolean(d.hasMore) && (Array.isArray(d.attemptedIds) ? d.attemptedIds.length > 0 : false);
            }
            qc.invalidateQueries({ queryKey: ["payroll-run", run._id] });
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
            qc.invalidateQueries({ queryKey: ["dev-emails"] });
            if (loops >= 30 && hasMore) {
                toast(`Stopped after 30 batches (${totalSentNow} sent, ${totalFailedNow} failed). More slips remain — click again to continue.`, "info");
            }
            else if (totalSentNow > 0 && totalFailedNow === 0) {
                toast(`Auto-generated & emailed ${totalSentNow} salary slip(s) to paid employee(s)!`, "success");
            }
            else if (totalSentNow > 0 && totalFailedNow > 0) {
                toast(`Sent ${totalSentNow} slip(s), but ${totalFailedNow} failed: ${lastErrors[0]?.error || "Check email config"}`, "error");
            }
            else if (totalFailedNow > 0) {
                toast(lastErrors[0]?.error || "Failed to generate & send salary slip(s)", "error");
            }
            else if (!abortedWithError) {
                toast("No pending salary slips were sent (0 sent, 0 failed).", "info");
            }
            return true;
        }
        catch {
            toast("Unable to reach server while sending salary slips", "error");
            return false;
        }
        finally {
            slipSendLockRef.current = false;
            setBatchSending(false);
        }
    }
    async function handleCalculate() {
        if (calcLockRef.current)
            return false;
        calcLockRef.current = true;
        setCalculating(true);
        try {
            const res = await fetch("/api/payroll/calculate", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ month }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Calculation failed", "error");
                return false;
            }
            toast(`Payroll calculated for ${month}`, "success");
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
            qc.invalidateQueries({ queryKey: ["payroll-run"] });
            return true;
        }
        catch {
            toast("Network error while calculating payroll", "error");
            return false;
        }
        finally {
            calcLockRef.current = false;
            setCalculating(false);
        }
    }
    async function handleSaveAdjustment(e) {
        e.preventDefault();
        if (!editItem || !run || adjustLockRef.current)
            return;
        adjustLockRef.current = true;
        setSavingAdjustment(true);
        try {
            const res = await fetch(`/api/payroll/${run._id}/items/${editItem._id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    bonusRupees: Number(bonusRupees),
                    incentivesRupees: Number(incentivesRupees),
                    reimbursementsRupees: Number(reimbursementsRupees),
                    advanceEmiRupees: Number(advanceEmiRupees),
                    otherDeductionsRupees: Number(otherDeductionsRupees),
                    adjustmentRemark: remark,
                }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to adjust", "error");
                return;
            }
            toast("Adjustment saved", "success");
            setEditItem(null);
            qc.invalidateQueries({ queryKey: ["payroll-run", run._id] });
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
        }
        catch {
            toast("Network error while saving adjustment", "error");
        }
        finally {
            adjustLockRef.current = false;
            setSavingAdjustment(false);
        }
    }
    async function handleSendToAccounts() {
        if (!run || sendAccountsLockRef.current)
            return;
        sendAccountsLockRef.current = true;
        setSending(true);
        try {
            const res = await fetch(`/api/payroll/${run._id}/send-to-accounts`, {
                method: "POST",
                credentials: "include",
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to send", "error");
                return;
            }
            toast("Payroll report sent to Accounts!", "success");
            setConfirmSend(false);
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
            qc.invalidateQueries({ queryKey: ["payroll-run", run._id] });
        }
        catch {
            toast("Network error while sending payroll to Accounts", "error");
        }
        finally {
            sendAccountsLockRef.current = false;
            setSending(false);
        }
    }
    return (<div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Monthly Payroll Calculation</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Auto-calculate salaries from attendance &amp; personal salary structure, review, and send to Accounts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Input type="month" value={month} onChange={(e) => {
                if (e.target.value) {
                    setMonth(e.target.value);
                    clearFilters();
                }
            }} className="w-full sm:w-44 shrink-0"/>
          {isDraft && (<Button onClick={() => run ? setConfirmAction({ type: "RECALCULATE" }) : handleCalculate()} disabled={calculating} className="whitespace-nowrap">
              <Calculator className="w-4 h-4"/>
              {calculating ? "Calculating..." : "Calculate Payroll"}
            </Button>)}
          {run && run.status === "HR_DRAFT" && items.length > 0 && (<Button className="bg-emerald-600 hover:bg-emerald-700 whitespace-nowrap shadow-sm shadow-emerald-600/20" onClick={() => setConfirmSend(true)}>
              <Send className="w-4 h-4"/> Send to Accounts
            </Button>)}
          {pendingSlipItems.length > 0 && (<Button className="bg-indigo-600 hover:bg-indigo-700 whitespace-nowrap" loading={batchSending} disabled={batchSending || Boolean(sendingItemId)} onClick={() => setConfirmAction({ type: "SEND_ALL_SLIPS" })}>
              <Mail className="w-4 h-4"/>
              {batchSending ? "Generating & Sending..." : "Generate & Send All Slips"}
            </Button>)}
        </div>
      </div>

      {(runsError || detailError) && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40 px-4 py-3 text-xs flex items-center justify-between gap-2 text-rose-800 dark:text-rose-200">
          <span>{runsErrorObj?.message || detailErrorObj?.message || "Failed to load payroll data."}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => { refetchRuns(); if (activeRunMeta?._id) refetchDetail(); }}>Retry</Button>
        </div>
      )}

      {runsLoading || (activeRunMeta && detailLoading) ? (<BrandedLoader label="Loading payroll calculation..."/>) : (runsError && !runsData) ? (<Card className="p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Unable to load payroll runs.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => refetchRuns()}>Retry</Button>
        </Card>) : (<>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[
            { step: 1, label: "Calculate Draft" },
            { step: 2, label: "Send to Accounts" },
            { step: 3, label: "Accounts Pays & Returns" },
            { step: 4, label: "Slips Sent" },
        ].map((st) => {
            const done = currentStage >= st.step;
            return (<div key={st.step} className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors ${done
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
                    : "border-slate-200/80 bg-white text-slate-400 dark:border-slate-800 dark:bg-slate-900"}`}>
              <span className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 ${done ? "bg-emerald-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-500"}`}>
                {st.step}
              </span>
              {st.label}
            </div>);
        })}
      </div>

      {pendingSlipItems.length > 0 && (<div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0"/>
            <span><strong>{pendingSlipItems.length}</strong> paid employee(s) ready for salary slip email.</span>
          </div>
          <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 shrink-0" loading={batchSending} disabled={batchSending || Boolean(sendingItemId)} onClick={() => setConfirmAction({ type: "SEND_ALL_SLIPS" })}>
            <Mail className="w-3.5 h-3.5"/> {batchSending ? "Sending..." : "Send All Slips"}
          </Button>
        </div>)}

      {run?.returnRemarks && run.status === "HR_DRAFT" && (<div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 p-3.5 flex items-start gap-2.5 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"/>
          <div>
            <p className="font-semibold">Returned by Accounts</p>
            <p className="mt-0.5">{run.returnRemarks}</p>
          </div>
        </div>)}

      {run && (<div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-5">
            <p className="text-xs font-medium text-slate-500">Status</p>
            <div className="mt-2"><StatusBadge status={run.status}/></div>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-medium text-slate-500">Employees</p>
            <p className="text-2xl font-bold tracking-tight tabular-nums mt-1">{run.employeeCount}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Gross</p>
            <p className="text-2xl font-bold tracking-tight tabular-nums mt-1">{formatINR(run.totalGrossPaise)}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Net Payable</p>
            <p className="text-2xl font-bold tracking-tight tabular-nums text-emerald-600 mt-1">{formatINR(run.totalNetPaise)}</p>
          </Card>
        </div>)}

      {items.length > 0 && (<Card className="p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
              <Input placeholder="Filter by Emp ID, name, designation, or UTR..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10"/>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:flex lg:items-center shrink-0">
              <Select value={department} onChange={(e) => setDepartment(e.target.value)} className="lg:w-44">
                <option value="ALL">All Departments</option>
                {departments.map((d) => (<option key={d} value={d}>{d}</option>))}
              </Select>
              <Select value={payFilter} onChange={(e) => setPayFilter(e.target.value)} className="lg:w-40">
                <option value="ALL">All Payment</option>
                <option value="PAID">Paid</option>
                <option value="UNPAID">Unpaid</option>
              </Select>
              <Select value={slipFilter} onChange={(e) => setSlipFilter(e.target.value)} className="lg:w-44">
                <option value="ALL">All Slip Status</option>
                <option value="NOT_GENERATED">Not Generated</option>
                <option value="GENERATED">Generated</option>
                <option value="SENT">Sent</option>
                <option value="FAILED">Failed</option>
              </Select>
            </div>
            {hasActiveFilters && (<Button type="button" variant="outline" size="sm" onClick={clearFilters} className="h-10 shrink-0 whitespace-nowrap">
                <RotateCcw className="w-3.5 h-3.5"/> Clear
              </Button>)}
          </div>
          {hasActiveFilters && (<div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800">
              <span>
                Showing <strong className="text-slate-800 dark:text-slate-200">{filteredItems.length}</strong> of{" "}
                <strong className="text-slate-800 dark:text-slate-200">{items.length}</strong> employee(s)
              </span>
              <span>
                Filtered Net Total:{" "}
                <strong className="text-emerald-600 tabular-nums">
                  {formatINR(filteredNetTotal)}
                </strong>
              </span>
            </div>)}
        </Card>)}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3.5">Employee</th>
                <th className="px-4 py-3.5">Payable Days</th>
                <th className="px-4 py-3.5">Gross Earned</th>
                <th className="px-4 py-3.5">Additions</th>
                <th className="px-4 py-3.5">Deductions</th>
                <th className="px-4 py-3.5">Net Pay</th>
                <th className="px-4 py-3.5">Payment / Slip</th>
                <th className="px-4 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {paginatedItems.length === 0 ? (<tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500 space-y-2">
                    <p>{items.length === 0 ? `No payroll calculated for ${month} yet.` : "No payroll items match your filters."}</p>
                    {items.length > 0 && hasActiveFilters && (<Button type="button" size="sm" variant="outline" onClick={clearFilters}>
                        <RotateCcw className="w-3.5 h-3.5"/> Clear Filters
                      </Button>)}
                  </td>
                </tr>) : (paginatedItems.map((item) => {
            const additions = item.overtimePaise +
                item.bonusPaise +
                item.incentivesPaise +
                item.reimbursementsPaise;
            return (<tr key={item._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{item.employeeName}</div>
                        <div className="text-xs text-slate-500">{item.employeeCode} · {item.department}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-mono text-xs font-semibold tabular-nums">{item.payableDays} / {item.workingDaysBasis || item.totalDaysInMonth}</span>
                        {(item.paidLeaveDays > 0 || item.halfDays > 0 || item.penaltyHalfDays > 0) && (<div className="text-[11px] text-slate-400 mt-0.5">
                            {[
                                item.paidLeaveDays > 0 ? `${item.paidLeaveDays} Paid Leave` : "",
                                item.halfDays > 0 ? `${item.halfDays} Half Day` : "",
                                item.penaltyHalfDays > 0 ? `${item.penaltyHalfDays} Penalty HD` : "",
                            ].filter(Boolean).join(" · ")}
                          </div>)}
                      </td>
                      <td className="px-4 py-3.5 tabular-nums font-medium">{formatINR(item.grossEarnedPaise)}</td>
                      <td className="px-4 py-3.5 text-emerald-600 tabular-nums font-medium">+{formatINR(additions)}</td>
                      <td className="px-4 py-3.5 text-rose-600 tabular-nums font-medium">-{formatINR(item.totalDeductionsPaise)}</td>
                      <td className="px-4 py-3.5 font-bold tabular-nums text-slate-900 dark:text-white">{formatINR(item.netPayPaise)}</td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={item.paymentStatus}/>
                          <StatusBadge status={item.slipStatus || "NOT_GENERATED"}/>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button size="sm" variant="ghost" title="View Salary Breakdown" onClick={() => setViewItem(item)}>
                            <Eye className="w-3.5 h-3.5"/> Breakdown
                          </Button>
                          {isDraft ? (<Button size="sm" variant="outline" onClick={() => {
                        setEditItem(item);
                        setBonusRupees(item.bonusPaise / 100);
                        setIncentivesRupees(item.incentivesPaise / 100);
                        setReimbursementsRupees(item.reimbursementsPaise / 100);
                        setAdvanceEmiRupees(item.advanceEmiPaise / 100);
                        setOtherDeductionsRupees(item.otherDeductionsPaise / 100);
                        setRemark(item.adjustmentRemark || "");
                    }}>
                              <Edit className="w-3.5 h-3.5"/> Adjust
                            </Button>) : item.paymentStatus === "PAID" && item.sentBackToHr ? (<>
                              {item.slipStatus === "SENT" ? (<>
                                  <Button size="sm" variant="outline" title="Open PDF in New Tab" onClick={() => openSlipFile(item, false)}>
                                    <ExternalLink className="w-3.5 h-3.5"/> Open Slip
                                  </Button>
                                  <Button size="sm" variant="outline" title="Download PDF" onClick={() => openSlipFile(item, true)}>
                                    <Download className="w-3.5 h-3.5"/>
                                  </Button>
                                </>) : (<Button size="sm" disabled={sendingItemId === item._id || batchSending} onClick={() => setConfirmAction({ type: "SEND_SINGLE_SLIP", item })}>
                                  <Mail className="w-3.5 h-3.5"/> {sendingItemId === item._id ? "Sending..." : "Send Slip"}
                                </Button>)}
                            </>) : (<span className="text-xs text-slate-400">
                              {item.paymentStatus === "PAID" ? "Awaiting Accounts Send Back" : "Pending Accounts"}
                            </span>)}
                        </div>
                      </td>
                    </tr>);
        }))}
            </tbody>
          </table>
        </div>
        <Pagination page={safePage} totalItems={filteredItems.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
      </Card>
      </>)}

      <Modal open={Boolean(viewItem)} onClose={() => setViewItem(null)} title={`Salary Breakdown · ${viewItem?.employeeName || ""}`} maxWidth="max-w-xl">
        {viewItem && (<div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{viewItem.employeeName} ({viewItem.employeeCode})</p>
                <p className="text-xs text-slate-500">{viewItem.department} · {viewItem.designation}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Payable Days</p>
                <p className="font-mono font-bold tabular-nums">{viewItem.payableDays} / {viewItem.workingDaysBasis || viewItem.totalDaysInMonth}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
              <div><span className="text-slate-500">Present / WFH:</span> <strong>{(viewItem.presentDays || 0) + (viewItem.wfhDays || 0)}</strong></div>
              <div><span className="text-slate-500">Paid Leave:</span> <strong className="text-emerald-600">{viewItem.paidLeaveDays || 0}</strong></div>
              <div><span className="text-slate-500">Half Days:</span> <strong className="text-amber-600">{viewItem.halfDays || 0}</strong></div>
              <div><span className="text-slate-500">Absent / Unpaid:</span> <strong className="text-rose-600">{(viewItem.absentDays || 0) + (viewItem.unpaidLeaveDays || 0)}</strong></div>
              {(viewItem.lateMarks > 0 || viewItem.earlyGoingDays > 0 || viewItem.penaltyHalfDays > 0) && (
                <div className="col-span-2 sm:col-span-4 pt-1.5 mt-1 border-t border-slate-200 dark:border-slate-700/70 flex flex-wrap gap-x-4 gap-y-1">
                  <span><span className="text-slate-500">Late Marks (&gt;09:45):</span> <strong className="text-amber-600">{viewItem.lateMarks || 0}</strong></span>
                  <span><span className="text-slate-500">Short Hours (&lt;9h):</span> <strong className="text-orange-600">{viewItem.earlyGoingDays || 0}</strong></span>
                  <span><span className="text-slate-500">Penalty Half Days:</span> <strong className="text-rose-600">{viewItem.penaltyHalfDays || 0}</strong></span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 mb-2">Earnings (Prorated)</p>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Basic</span><span className="tabular-nums font-medium">{formatINR(viewItem.basicEarnedPaise)}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">HRA</span><span className="tabular-nums font-medium">{formatINR(viewItem.hraEarnedPaise)}</span></div>
                {((viewItem.variableEarnedPaise || viewItem.daEarnedPaise || 0) > 0) && <div className="flex justify-between text-xs"><span className="text-slate-500">Variable Pay</span><span className="tabular-nums font-medium">{formatINR(viewItem.variableEarnedPaise || viewItem.daEarnedPaise || 0)}</span></div>}
                <div className="flex justify-between text-xs"><span className="text-slate-500">Allowances</span><span className="tabular-nums font-medium">{formatINR(viewItem.allowancesEarnedPaise)}</span></div>
                {(viewItem.incentiveEarnedPaise > 0) && <div className="flex justify-between text-xs"><span className="text-slate-500">Monthly / Sales Incentive</span><span className="tabular-nums font-medium">{formatINR(viewItem.incentiveEarnedPaise)}</span></div>}
                {(viewItem.weeklyIncentiveEarnedPaise > 0) && <div className="flex justify-between text-xs"><span className="text-slate-500">Weekly Sales Incentive</span><span className="tabular-nums font-medium">{formatINR(viewItem.weeklyIncentiveEarnedPaise)}</span></div>}
                {(viewItem.bonusPaise + viewItem.incentivesPaise + viewItem.reimbursementsPaise + viewItem.overtimePaise > 0) && (
                  <div className="flex justify-between text-xs text-emerald-600 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span>Bonus / Adjustments</span>
                    <span className="tabular-nums font-semibold">+{formatINR(viewItem.bonusPaise + viewItem.incentivesPaise + viewItem.reimbursementsPaise + viewItem.overtimePaise)}</span>
                  </div>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600 mb-2">Deductions</p>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Provident Fund (PF)</span><span className="tabular-nums font-medium">{formatINR(viewItem.pfPaise)}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">ESI</span><span className="tabular-nums font-medium">{formatINR(viewItem.esiPaise)}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Professional Tax (PT)</span><span className="tabular-nums font-medium">{formatINR(viewItem.ptPaise)}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">TDS</span><span className="tabular-nums font-medium">{formatINR(viewItem.tdsPaise)}</span></div>
                {(viewItem.latePenaltyPaise > 0) && <div className="flex justify-between text-xs text-rose-600"><span>Late Mark Penalty ({viewItem.lateMarks})</span><span className="tabular-nums font-medium">{formatINR(viewItem.latePenaltyPaise)}</span></div>}
                {(viewItem.advanceEmiPaise + viewItem.otherDeductionsPaise > 0) && (
                  <div className="flex justify-between text-xs text-rose-600">
                    <span>EMI / Other Deductions</span>
                    <span className="tabular-nums font-medium">{formatINR(viewItem.advanceEmiPaise + viewItem.otherDeductionsPaise)}</span>
                  </div>
                )}
              </div>
            </div>
            {viewItem.adjustmentRemark && (<p className="text-xs text-slate-500 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
                <strong>Adjustment Remark:</strong> {viewItem.adjustmentRemark}
              </p>)}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs uppercase font-bold text-slate-500">Net Payable</span>
              <span className="text-xl font-bold text-emerald-600 tabular-nums">{formatINR(viewItem.netPayPaise)}</span>
            </div>
          </div>)}
      </Modal>

      <Modal open={Boolean(editItem)} onClose={() => { if (!savingAdjustment) setEditItem(null); }} disableClose={savingAdjustment} title={`Adjust Payroll · ${editItem?.employeeName}`}>
        <form onSubmit={handleSaveAdjustment} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Bonus (₹)</Label><Input type="number" value={bonusRupees} onChange={(e) => setBonusRupees(Number(e.target.value))} min={0}/></div>
            <div><Label>Incentives (₹)</Label><Input type="number" value={incentivesRupees} onChange={(e) => setIncentivesRupees(Number(e.target.value))} min={0}/></div>
            <div><Label>Reimbursements (₹)</Label><Input type="number" value={reimbursementsRupees} onChange={(e) => setReimbursementsRupees(Number(e.target.value))} min={0}/></div>
            <div><Label>Advance EMI (₹)</Label><Input type="number" value={advanceEmiRupees} onChange={(e) => setAdvanceEmiRupees(Number(e.target.value))} min={0}/></div>
            <div className="col-span-2"><Label>Other Deductions (₹)</Label><Input type="number" value={otherDeductionsRupees} onChange={(e) => setOtherDeductionsRupees(Number(e.target.value))} min={0}/></div>
          </div>
          <div>
            <Label required>Mandatory Adjustment Remark</Label>
            <Input value={remark} onChange={(e) => setRemark(e.target.value)} required minLength={3}/>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={savingAdjustment} onClick={() => setEditItem(null)}>Cancel</Button>
            <Button type="submit" loading={savingAdjustment} disabled={savingAdjustment}>{savingAdjustment ? "Saving..." : "Save Adjustment"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={confirmSend} onClose={() => { if (!sending) setConfirmSend(false); }} disableClose={sending} title="Send Payroll Report to Accounts">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"/>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Sending <strong>{month}</strong> payroll ({items.length} employees, Net:{" "}
              <strong>{formatINR(run?.totalNetPaise || 0)}</strong>) to Accounts locks HR editing and attendance for {month}.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={sending} onClick={() => setConfirmSend(false)}>Cancel</Button>
            <Button onClick={handleSendToAccounts} loading={sending} disabled={sending} className="bg-emerald-600 hover:bg-emerald-700">
              {sending ? "Sending..." : "Confirm & Send"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Mandatory PDF Preview Before Sending Single Salary Slip */}
      <DocumentPreviewSendModal
        open={confirmAction?.type === "SEND_SINGLE_SLIP" && Boolean(confirmAction?.item)}
        onClose={() => !sendingItemId && setConfirmAction(null)}
        title={`Preview Salary Slip · ${confirmAction?.item?.employeeName || ""}`}
        recipientEmail={confirmAction?.item?.employeeEmail || ""}
        filename={`Payslip-${confirmAction?.item?.employeeCode || "EMP"}-${confirmAction?.item?.month || month}.pdf`}
        pdfUrl={confirmAction?.type === "SEND_SINGLE_SLIP" && confirmAction?.item
            ? `/api/slips/${confirmAction.item._id}/download?view=1`
            : ""}
        showBrandSelector
        confirmLabel="Confirm & Send Salary Slip"
        sending={Boolean(sendingItemId)}
        onConfirmSend={async (selectedBrand) => {
            if (!confirmAction?.item)
                return;
            const ok = await sendSingleSlip(confirmAction.item._id, selectedBrand);
            if (ok)
                setConfirmAction(null);
        }}
      />

      <ConfirmModal
        open={Boolean(confirmAction && confirmAction.type !== "SEND_SINGLE_SLIP")}
        onClose={() => {
            if (calculating || batchSending || Boolean(sendingItemId))
                return;
            setConfirmAction(null);
        }}
        title={confirmAction?.type === "RECALCULATE"
            ? "Recalculate Payroll Draft"
            : "Generate & Email All Salary Slips"}
        message={confirmAction?.type === "RECALCULATE"
            ? `Recalculate ${month} payroll from current attendance? Existing bonus and deduction adjustments will be preserved.`
            : `Generate official PDF salary slips and email them to all ${pendingSlipItems.length} paid employee(s)? (Tip: click Send on an individual row to preview its PDF first.)`}
        confirmLabel={confirmAction?.type === "RECALCULATE" ? "Recalculate" : "Generate & Send"}
        loading={calculating || batchSending || Boolean(sendingItemId)}
        onConfirm={async () => {
            const act = confirmAction;
            let ok = false;
            if (act?.type === "RECALCULATE") {
                ok = await handleCalculate();
            }
            else if (act?.type === "SEND_ALL_SLIPS") {
                ok = await sendAllSlips(true);
            }
            if (ok)
                setConfirmAction(null);
        }}
      />
    </div>);
}
