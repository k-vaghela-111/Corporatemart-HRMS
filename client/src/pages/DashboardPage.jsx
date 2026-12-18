import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Users, UserPlus, CalendarCheck, IndianRupee, Copy, Check, FileCheck, Landmark, Clock, CheckCircle2, ArrowRight, ShieldCheck, Settings, } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LabelList, Legend, } from "recharts";
import { BrandedLoader, Button, Card, StatusBadge } from "../components/ui/primitives";
import { OnboardingQrModal } from "../components/onboarding-qr-modal";
import { useToast } from "../components/providers";
import { formatINR } from "../lib/utils";
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmtShortDate(mmdd) {
    const [m, d] = String(mmdd || "").split("-");
    const mIdx = Number(m) - 1;
    return mIdx >= 0 && mIdx < 12 ? `${d} ${MONTHS_SHORT[mIdx]}` : mmdd;
}
function fmtShortMonth(yyyymm) {
    const [y, m] = String(yyyymm || "").split("-");
    const mIdx = Number(m) - 1;
    return mIdx >= 0 && mIdx < 12 ? `${MONTHS_SHORT[mIdx]} ${y}` : yyyymm;
}
function fmtRupeesCompact(val) {
    const n = Number(val) || 0;
    if (n === 0)
        return "₹0";
    if (n >= 100000)
        return `₹${(n / 100000).toFixed(1).replace(/\.0$/, "")}L`;
    if (n >= 1000)
        return `₹${Math.round(n / 1000)}k`;
    return `₹${n}`;
}
function fmtRupeesExact(val) {
    return `₹${(Number(val) || 0).toLocaleString("en-IN")}`;
}
function FriendlyTooltip({ active, payload, label, labelFormatter, valueFormatter }) {
    if (!active || !payload?.length)
        return null;
    const title = labelFormatter ? labelFormatter(label) : label;
    return (<div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 shadow-lg text-xs">
      <p className="font-bold text-slate-800 dark:text-slate-100 mb-1">{title}</p>
      {payload.map((entry) => (<div key={entry.dataKey} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }}/>
            {entry.name}
          </span>
          <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
            {valueFormatter ? valueFormatter(entry.value) : entry.value}
          </span>
        </div>))}
    </div>);
}
const ADMIN_PIPELINE = [
    { key: "HR_DRAFT", label: "HR Draft" },
    { key: "SENT_TO_ACCOUNTS", label: "Sent to Accounts" },
    { key: "PARTIALLY_PAID", label: "Paid" },
    { key: "FULLY_PAID", label: "Slips Sent" },
];
const ACCOUNTS_PIPELINE = [
    { key: "SENT_TO_ACCOUNTS", label: "Received from HR" },
    { key: "UNDER_REVIEW", label: "Under Review" },
    { key: "FULLY_PAID", label: "Salary Paid" },
    { key: "RETURNED", label: "Returned to HR" },
];
export default function DashboardPage() {
    const { toast } = useToast();
    const [qrUrl, setQrUrl] = useState("");
    const [qrOpen, setQrOpen] = useState(false);
    const [copied, setCopied] = useState(false);
    const joinUrl = `${window.location.origin}/join`;
    const { data, isLoading } = useQuery({
        queryKey: ["dashboard"],
        queryFn: () => fetch("/api/dashboard", { credentials: "include" }).then((r) => r.json()),
    });
    const role = data?.role;
    useEffect(() => {
        if (qrOpen && !qrUrl && role && role !== "ACCOUNTS") {
            QRCode.toDataURL(joinUrl, { width: 360, margin: 1 }).then(setQrUrl);
        }
    }, [joinUrl, role, qrOpen, qrUrl]);
    if (isLoading) {
        return <BrandedLoader label="Loading dashboard insights..."/>;
    }
    const kpis = data?.kpis || {};
    const charts = data?.charts || {};
    const linkInfo = data?.onboardingLink || {};
    const pendingRuns = data?.pendingRuns || [];
    if (role === "ACCOUNTS") {
        const statusOrder = ["AWAITING_HR", "SENT_TO_ACCOUNTS", "UNDER_REVIEW", "PARTIALLY_PAID", "FULLY_PAID"];
        const currIdx = statusOrder.indexOf(kpis.currentRunStatus || "AWAITING_HR");
        return (<div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Accounts &amp; Payouts Overview ({kpis.currentMonth})
            </h1>
            <p className="text-sm text-slate-500">
              Verify employee bank proofs, disburse salaries, and return paid reports to HR.
            </p>
          </div>
          <Link to="/accounts">
            <Button>
              <Landmark className="w-4 h-4"/> Open Payouts Queue
              <ArrowRight className="w-4 h-4"/>
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Pending Payroll Runs</p>
              <p className="text-2xl font-bold tabular-nums mt-1">{kpis.pendingRunsCount ?? 0}</p>
              <Link to="/accounts" className="text-xs text-indigo-600 hover:underline mt-1 inline-block">
                {kpis.pendingRunsCount > 0 ? "Review & Pay →" : "All caught up ✓"}
              </Link>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600">
              <Clock className="w-5 h-5"/>
            </div>
          </Card>

          <Card className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Pending Payout Amount</p>
              <p className="text-2xl font-bold tabular-nums mt-1 text-amber-600">
                {formatINR(kpis.pendingPayoutPaise || 0)}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Awaiting transfer / UTR
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600">
              <IndianRupee className="w-5 h-5"/>
            </div>
          </Card>

          <Card className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Paid This Month</p>
              <p className="text-2xl font-bold tabular-nums mt-1 text-emerald-600">
                {formatINR(kpis.paidThisMonthPaise || 0)}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {kpis.paidEmployeesThisMonth ?? 0} / {kpis.totalEmployeesThisMonth ?? 0} employees paid
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600">
              <CheckCircle2 className="w-5 h-5"/>
            </div>
          </Card>

          <Card className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Returned to HR</p>
              <p className="text-2xl font-bold tabular-nums mt-1">{kpis.returnedRunsCount ?? 0}</p>
              <p className="text-xs text-slate-400 mt-1">
                Out of {kpis.totalReceivedRuns ?? 0} received runs
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600">
              <Landmark className="w-5 h-5"/>
            </div>
          </Card>
        </div>

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase text-slate-500">
              Accounts Payout Pipeline ({kpis.currentMonth})
            </h2>
            <StatusBadge status={kpis.currentRunReturned ? "FULLY_PAID" : (kpis.currentRunStatus || "AWAITING_HR")}/>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {ACCOUNTS_PIPELINE.map((step, i) => {
                const reached = (i === 0 && currIdx >= 1) ||
                    (i === 1 && currIdx >= 2) ||
                    (i === 2 && currIdx >= 4) ||
                    (i === 3 && Boolean(kpis.currentRunReturned));
                return (<div key={step.key} className={`p-3.5 rounded-xl border ${reached
                        ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                        : "border-slate-200 dark:border-slate-800"}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-bold text-slate-400">STAGE {i + 1}</span>
                    {reached && <FileCheck className="w-4 h-4 text-emerald-600"/>}
                  </div>
                  <p className="text-sm font-semibold">{step.label}</p>
                </div>);
            })}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold uppercase text-slate-500">
              Payroll Reports Awaiting Accounts Action
            </h2>
            <Link to="/reports" className="text-xs text-indigo-600 hover:underline">
              Financial Reports →
            </Link>
          </div>
          {pendingRuns.length === 0 ? (<div className="py-6 text-center text-sm text-slate-500 flex flex-col items-center gap-1.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-500"/>
              All received payroll reports have been paid and returned to HR.
            </div>) : (<div className="divide-y divide-slate-200 dark:divide-slate-800">
              {pendingRuns.map((pr) => (<div key={pr._id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm">{pr.month}</p>
                    <p className="text-xs text-slate-500">
                      {pr.paidCount} / {pr.employeeCount} paid · Total {formatINR(pr.totalNetPaise)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={pr.status}/>
                    <Link to="/accounts">
                      <Button size="sm">Process Payouts →</Button>
                    </Link>
                  </div>
                </div>))}
            </div>)}
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Monthly Salary Paid
                </h2>
                <p className="text-xs text-slate-500">Total net payout sent to employees each month</p>
              </div>
              {charts.payoutTrend?.length > 0 && (<span className="text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                  {fmtRupeesExact(charts.payoutTrend[charts.payoutTrend.length - 1].net)}
                </span>)}
            </div>
            {(charts.payoutTrend || []).length === 0 ? (<p className="h-56 flex items-center justify-center text-sm text-slate-400">No payouts recorded yet.</p>) : (<div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.payoutTrend} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
                    <XAxis dataKey="month" tickFormatter={fmtShortMonth} fontSize={11} axisLine={false} tickLine={false}/>
                    <YAxis tickFormatter={fmtRupeesCompact} fontSize={11} axisLine={false} tickLine={false} width={54}/>
                    <Tooltip content={<FriendlyTooltip labelFormatter={fmtShortMonth} valueFormatter={fmtRupeesExact}/>}/>
                    <Bar dataKey="net" name="Net Paid" fill="#0ea5e9" maxBarSize={56} radius={[8, 8, 0, 0]}>
                      <LabelList dataKey="net" position="top" formatter={fmtRupeesExact} fontSize={11} fill="#0369a1"/>
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>)}
          </Card>

          <Card className="p-5">
            <div className="mb-4">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Salary Cost by Department
              </h2>
              <p className="text-xs text-slate-500">Net payout breakdown across teams</p>
            </div>
            {(charts.departmentCost || []).length === 0 ? (<p className="h-56 flex items-center justify-center text-sm text-slate-400">No department cost data yet.</p>) : (<div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.departmentCost} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
                    <XAxis dataKey="department" fontSize={11} axisLine={false} tickLine={false}/>
                    <YAxis tickFormatter={fmtRupeesCompact} fontSize={11} axisLine={false} tickLine={false} width={54}/>
                    <Tooltip content={<FriendlyTooltip valueFormatter={fmtRupeesExact}/>}/>
                    <Bar dataKey="net" name="Net Payout" fill="#10b981" maxBarSize={56} radius={[8, 8, 0, 0]}>
                      <LabelList dataKey="net" position="top" formatter={fmtRupeesExact} fontSize={11} fill="#047857"/>
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>)}
          </Card>
        </div>
      </div>);
    }
    const statusOrder = [
        "NOT_STARTED",
        "HR_DRAFT",
        "SENT_TO_ACCOUNTS",
        "UNDER_REVIEW",
        "PARTIALLY_PAID",
        "FULLY_PAID",
    ];
    const currIdx = statusOrder.indexOf(kpis.currentRunStatus || "NOT_STARTED");
    return (<div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {role === "HR" ? `HR Overview (${kpis.currentMonth})` : `Company Overview (${kpis.currentMonth})`}
          </h1>
          <p className="text-sm text-slate-500">
            {role === "HR"
                ? "Approvals, attendance, payroll & slip dispatch."
                : "Company-wide headcount, attendance, and payroll status."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Pending Onboarding</p>
            <p className="text-2xl font-bold mt-1">{kpis.pendingOnboarding ?? 0}</p>
            <Link to="/onboarding" className="text-xs text-indigo-600 hover:underline mt-1 inline-block">
              Review queue →
            </Link>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600">
            <UserPlus className="w-5 h-5"/>
          </div>
        </Card>

        <Card className="p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Active Employees</p>
            <p className="text-2xl font-bold mt-1">{kpis.activeEmployees ?? 0}</p>
            <Link to="/employees" className="text-xs text-indigo-600 hover:underline mt-1 inline-block">
              New this mo: {kpis.newJoinersThisMonth ?? 0} →
            </Link>
          </div>
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600">
            <Users className="w-5 h-5"/>
          </div>
        </Card>

        <Card className="p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Today&apos;s Attendance</p>
            <p className="text-2xl font-bold mt-1">
              {kpis.todayPresent ?? 0}{" "}
              <span className="text-sm font-normal text-slate-400">Present</span>
            </p>
            <Link to={role === "HR" ? "/attendance" : "/bdm-report"} className="text-xs text-indigo-600 hover:underline mt-1 inline-block">
              {kpis.todayUnmarked > 0
                ? `${kpis.todayUnmarked} unmarked today →`
                : `Absent: ${kpis.todayAbsent ?? 0} · Leave: ${kpis.todayLeave ?? 0}`}
            </Link>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600">
            <CalendarCheck className="w-5 h-5"/>
          </div>
        </Card>

        <Card className="p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {role === "HR" ? "Payroll & Slips" : "This Month Payroll"}
            </p>
            <p className="text-2xl font-bold mt-1">
              {formatINR(kpis.payrollTotalPaise || 0)}
            </p>
            <Link to={role === "HR" ? "/payroll" : "/reports"} className="text-xs text-indigo-600 hover:underline mt-1 inline-block">
              {role === "HR"
                ? (kpis.slipsReadyToSendCount > 0
                    ? `${kpis.slipsReadyToSendCount} slip(s) ready to email →`
                    : `Slips sent: ${kpis.slipsSentCount ?? 0} →`)
                : `Paid: ${formatINR(kpis.paidAmountPaise || 0)} · Slips: ${kpis.slipsSentCount ?? 0}`}
            </Link>
          </div>
          <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600">
            <IndianRupee className="w-5 h-5"/>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase text-slate-500">
              Monthly Payroll Pipeline ({kpis.currentMonth})
            </h2>
            <StatusBadge status={kpis.currentRunStatus || "NOT_STARTED"}/>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {ADMIN_PIPELINE.map((step, i) => {
            const reached = (i === 0 && currIdx >= 1) ||
                (i === 1 && currIdx >= 2) ||
                (i === 2 && currIdx >= 4) ||
                (i === 3 && (kpis.slipsSentCount || 0) > 0);
            return (<div key={step.key} className={`p-3.5 rounded-xl border ${reached
                    ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                    : "border-slate-200 dark:border-slate-800"}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-bold text-slate-400">
                      STAGE {i + 1}
                    </span>
                    {reached && <FileCheck className="w-4 h-4 text-emerald-600"/>}
                  </div>
                  <p className="text-sm font-semibold">{step.label}</p>
                </div>);
        })}
          </div>
        </Card>

        <Card className="p-5 flex items-center justify-between gap-3">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase text-indigo-600">
                Candidate Join Link
              </span>
              <StatusBadge status={linkInfo.enabled ? "ACTIVE" : "INACTIVE"}/>
            </div>
            <p className="text-xs text-slate-500 truncate">{joinUrl}</p>
            <Button size="sm" onClick={async () => {
            try {
                await navigator.clipboard.writeText(joinUrl);
                setCopied(true);
                toast("Candidate onboarding link copied!", "success");
                setTimeout(() => setCopied(false), 2000);
            }
            catch {
                toast("Clipboard unavailable. Copy link manually: " + joinUrl, "error");
            }
        }}>
              {copied ? <Check className="w-3.5 h-3.5"/> : <Copy className="w-3.5 h-3.5"/>}
              Copy Link for Joiners
            </Button>
          </div>
          {qrUrl && (<button type="button" onClick={() => setQrOpen(true)} title="Open QR, Copy & Share on WhatsApp" className="shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-1 hover:ring-2 hover:ring-sky-500/40 transition-all cursor-pointer">
              <img src={qrUrl} alt="QR" className="w-20 h-20 rounded-lg"/>
            </button>)}
        </Card>
      </div>
      <OnboardingQrModal open={qrOpen} onClose={() => setQrOpen(false)} qrDataUrl={qrUrl} joinUrl={joinUrl} isActive={Boolean(linkInfo.enabled)}/>

      <div className={`grid grid-cols-1 ${role === "ADMIN" ? "lg:grid-cols-3" : "lg:grid-cols-2"} gap-6`}>
        <Card className="p-5">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Employees by Department
              </h2>
              <p className="text-xs text-slate-500">Active staff across teams</p>
            </div>
            <span className="text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              {kpis.activeEmployees ?? 0} Active
            </span>
          </div>
          {(charts.departmentHeadcount || []).length === 0 ? (<p className="h-56 flex items-center justify-center text-sm text-slate-400">No active employees yet.</p>) : (<div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.departmentHeadcount} margin={{ top: 20, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
                  <XAxis dataKey="department" fontSize={11} axisLine={false} tickLine={false}/>
                  <YAxis fontSize={11} allowDecimals={false} axisLine={false} tickLine={false}/>
                  <Tooltip content={<FriendlyTooltip valueFormatter={(v) => `${v} employee${v === 1 ? "" : "s"}`}/>}/>
                  <Bar dataKey="count" name="Employees" fill="#4f46e5" maxBarSize={52} radius={[8, 8, 0, 0]}>
                    <LabelList dataKey="count" position="top" fontSize={12} fontWeight={600} fill="#4338ca"/>
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>)}
        </Card>

        <Card className="p-5">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Daily Attendance (This Month)
            </h2>
            <p className="text-xs text-slate-500">Present, On Leave, and Absent per day</p>
          </div>
          {(charts.attendanceTrend || []).length === 0 ? (<p className="h-56 flex items-center justify-center text-sm text-slate-400">No attendance marked this month yet.</p>) : (<div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.attendanceTrend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
                  <XAxis dataKey="date" tickFormatter={fmtShortDate} fontSize={10} axisLine={false} tickLine={false}/>
                  <YAxis fontSize={11} allowDecimals={false} axisLine={false} tickLine={false}/>
                  <Tooltip content={<FriendlyTooltip labelFormatter={fmtShortDate}/>}/>
                  <Legend wrapperStyle={{ fontSize: "11px" }} iconType="circle" iconSize={8}/>
                  <Bar dataKey="present" name="Present" stackId="att" fill="#10b981" maxBarSize={20} radius={[4, 4, 0, 0]}/>
                  <Bar dataKey="leave" name="On Leave" stackId="att" fill="#f59e0b" maxBarSize={20}/>
                  <Bar dataKey="absent" name="Absent" stackId="att" fill="#f43f5e" maxBarSize={20}/>
                </BarChart>
              </ResponsiveContainer>
            </div>)}
        </Card>

        {role === "ADMIN" && (<Card className="p-5">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Monthly Salary Paid
                </h2>
                <p className="text-xs text-slate-500">Total net pay sent to staff</p>
              </div>
              {charts.salaryCostTrend?.length > 0 && (<span className="text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                  {fmtRupeesExact(charts.salaryCostTrend[charts.salaryCostTrend.length - 1].net)}
                </span>)}
            </div>
            {(charts.salaryCostTrend || []).length === 0 ? (<p className="h-56 flex items-center justify-center text-sm text-slate-400">No payroll runs yet.</p>) : (<div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.salaryCostTrend} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
                    <XAxis dataKey="month" tickFormatter={fmtShortMonth} fontSize={11} axisLine={false} tickLine={false}/>
                    <YAxis tickFormatter={fmtRupeesCompact} fontSize={11} axisLine={false} tickLine={false} width={50}/>
                    <Tooltip content={<FriendlyTooltip labelFormatter={fmtShortMonth} valueFormatter={fmtRupeesExact}/>}/>
                    <Bar dataKey="net" name="Net Salary" fill="#0ea5e9" maxBarSize={56} radius={[8, 8, 0, 0]}>
                      <LabelList dataKey="net" position="top" formatter={fmtRupeesExact} fontSize={11} fill="#0369a1"/>
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>)}
          </Card>)}
      </div>
    </div>);
}
