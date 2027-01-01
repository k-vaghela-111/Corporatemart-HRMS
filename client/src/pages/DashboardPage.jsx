import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
    ArrowRight,
    BarChart3,
    Briefcase,
    Calendar,
    CalendarCheck,
    CalendarDays,
    CalendarPlus,
    CheckCircle2,
    Clock,
    Copy,
    ExternalLink,
    FileCheck,
    FileSpreadsheet,
    IndianRupee,
    Landmark,
    LayoutGrid,
    LifeBuoy,
    Megaphone,
    PhoneCall,
    ScrollText,
    Search,
    Settings,
    ShieldCheck,
    UserPlus,
    Users,
    XCircle,
} from "lucide-react";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
    LabelList,
    Legend,
} from "recharts";
import { BrandedLoader, Button, Card, Input, Modal, StatusBadge } from "../components/ui/primitives";
import { useBranch, useToast } from "../components/providers";
import { apiJson } from "../lib/api";
import { EMPTY_ARRAY, formatDateOnly, formatINR, getCurrentMonth } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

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
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-lg text-xs">
        <p className="font-bold text-slate-800 dark:text-slate-100 mb-1.5">{title}</p>
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-5 py-0.5">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }}/>
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {valueFormatter ? valueFormatter(entry.value) : entry.value}
            </span>
          </div>
        ))}
      </div>
    );
}

const ACCENT_MAP = {
    sky: { bar: "bg-sky-500", icon: "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400", text: "text-sky-600 dark:text-sky-400" },
    indigo: { bar: "bg-indigo-500", icon: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400", text: "text-indigo-600 dark:text-indigo-400" },
    emerald: { bar: "bg-emerald-500", icon: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400", text: "text-emerald-600 dark:text-emerald-400" },
    amber: { bar: "bg-amber-500", icon: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400", text: "text-amber-600 dark:text-amber-400" },
    rose: { bar: "bg-rose-500", icon: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400", text: "text-rose-600 dark:text-rose-400" },
    slate: { bar: "bg-slate-400", icon: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300", text: "text-slate-700 dark:text-slate-200" },
};

function HeroBanner({ roleLabel, title, subtitle, month, actions }) {
    return (
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 text-white p-6 sm:p-7 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-sky-500/20 text-sky-300 ring-1 ring-inset ring-sky-400/30">
                {roleLabel}
              </span>
              {month && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 text-slate-200 font-mono">
                  {month}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{title}</h1>
            <p className="text-sm text-slate-300 max-w-2xl">{subtitle}</p>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
        </div>
      </div>
    );
}

function SectionHeading({ icon: Icon, title, subtitle, actionTo, actionLabel }) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 shrink-0">
            <Icon className="w-4 h-4"/>
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{subtitle}</p>}
          </div>
        </div>
        {actionTo && (
          <Link to={actionTo} className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline shrink-0">
            {actionLabel || "View all"} <ArrowRight className="w-3.5 h-3.5"/>
          </Link>
        )}
      </div>
    );
}

function StatCard({ label, value, sub, icon: Icon, tone = "sky", to, onClick }) {
    const a = ACCENT_MAP[tone] || ACCENT_MAP.sky;
    const interactive = Boolean(to || onClick);
    const inner = (
      <Card className={`relative overflow-hidden p-5 h-full flex flex-col justify-between gap-3 ${interactive ? "hover:border-sky-300 dark:hover:border-sky-700 hover:shadow-md transition-all cursor-pointer" : ""}`}>
        <div className={`absolute top-0 left-0 right-0 h-1 ${a.bar}`}/>
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
          {Icon && (
            <div className={`p-2 rounded-xl shrink-0 ${a.icon}`}>
              <Icon className="w-4 h-4"/>
            </div>
          )}
        </div>
        <div>
          <p className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-white">{value}</p>
          {sub && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-snug flex items-center justify-between gap-2">
              <span>{sub}</span>
              {interactive && <span className={`font-semibold shrink-0 ${a.text}`}>View →</span>}
            </p>
          )}
        </div>
      </Card>
    );
    if (onClick) {
        return (
          <button type="button" onClick={onClick} className="block w-full h-full text-left">
            {inner}
          </button>
        );
    }
    return to ? <Link to={to} className="block h-full">{inner}</Link> : inner;
}

function SectionTabs({ tabs, active, onChange }) {
    return (
      <div className="border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = active === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onChange(tab.key)}
                  className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                    isActive
                        ? "border-sky-600 text-sky-700 dark:border-sky-400 dark:text-sky-300"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <Icon className="w-4 h-4"/>
                  {tab.label}
                  {typeof tab.badge === "number" && tab.badge > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
          })}
        </div>
      </div>
    );
}

function ProgressRow({ label, count, total, barColor = "bg-sky-500", sub, onClick }) {
    const pct = total > 0 ? Math.min(100, Math.round((count / total) * 100)) : 0;
    const content = (
      <div className={`space-y-1.5 ${onClick ? "p-2 -mx-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer" : ""}`}>
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200">{label}</span>
          <span className="font-bold tabular-nums text-slate-900 dark:text-white">
            {count} <span className="text-slate-400 font-normal">({pct}%{sub ? ` · ${sub}` : ""})</span>
          </span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div className={`h-full rounded-full ${barColor} transition-all`} style={{ width: `${pct}%` }}/>
        </div>
      </div>
    );
    return onClick ? (
      <button type="button" onClick={onClick} className="block w-full text-left">
        {content}
      </button>
    ) : content;
}

function PipelineCard({ title, subtitle, status, steps, reachedFn }) {
    return (
      <Card className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <StatusBadge status={status}/>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {steps.map((step, i) => {
              const reached = reachedFn(i);
              return (
                <div key={step.key} className={`p-4 rounded-xl border transition-colors ${
                  reached
                      ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                      : "border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/40"
                }`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${reached ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>
                      Stage {i + 1}
                    </span>
                    {reached ? (
                      <FileCheck className="w-4 h-4 text-emerald-600"/>
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-700"/>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{step.label}</p>
                </div>
              );
          })}
        </div>
      </Card>
    );
}

const ADMIN_PIPELINE = [
    { key: "HR_DRAFT", label: "HR Draft" },
    { key: "SENT_TO_ACCOUNTS", label: "Sent to Accounts" },
    { key: "PARTIALLY_PAID", label: "Salary Paid" },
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
    const { branch } = useBranch();
    const currentMonthVal = getCurrentMonth();
    const joinUrl = typeof window !== "undefined" ? `${window.location.origin}/join?branch=${encodeURIComponent(branch)}` : `/join?branch=${encodeURIComponent(branch)}`;
    const [activeSection, setActiveSection] = useState("overview");
    const [selectedMonth, setSelectedMonth] = useState(currentMonthVal);
    const [drillType, setDrillType] = useState(null);
    const [drillSearch, setDrillSearch] = useState("");
    const deferredDrillSearch = useDeferredValue(drillSearch);
    const [exportingDrill, setExportingDrill] = useState(false);
    const exportingDrillRef = useRef(false);
    const exportDrillTimerRef = useRef(null);

    useEffect(() => () => {
        if (exportDrillTimerRef.current)
            clearTimeout(exportDrillTimerRef.current);
    }, []);

    const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
        queryKey: ["dashboard", selectedMonth],
        queryFn: ({ signal }) => apiJson(`/api/dashboard?month=${encodeURIComponent(selectedMonth)}`, { signal }),
        placeholderData: keepPreviousData,
    });
    const { data: drillData, isLoading: drillLoading, isError: drillError, error: drillErrObj, isFetching: drillFetching, refetch: refetchDrill } = useQuery({
        queryKey: ["dashboard-drilldown", drillType, selectedMonth],
        queryFn: ({ signal }) => apiJson(`/api/dashboard/drilldown?type=${encodeURIComponent(drillType)}&month=${encodeURIComponent(selectedMonth)}`, { signal }),
        enabled: Boolean(drillType),
    });
    const openDrill = (type) => {
        setDrillSearch("");
        setDrillType(type);
    };
    const rawDrillRows = drillData?.rows ?? EMPTY_ARRAY;
    const filteredDrillRows = useMemo(() => {
        const q = deferredDrillSearch.trim().toLowerCase();
        if (!q)
            return rawDrillRows;
        return rawDrillRows.filter((r) => Object.values(r).some((v) => String(v || "").toLowerCase().includes(q)));
    }, [rawDrillRows, deferredDrillSearch]);

    async function handleCopyJoinUrl() {
        if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
            toast("Clipboard unavailable. Please copy the link manually.", "error");
            return;
        }
        try {
            await navigator.clipboard.writeText(joinUrl);
            toast("Onboarding form link copied!", "success");
        }
        catch {
            toast("Could not copy link. Please copy it manually.", "error");
        }
    }

    async function exportDrillExcel() {
        if (!filteredDrillRows.length || exportingDrillRef.current)
            return;
        exportingDrillRef.current = true;
        setExportingDrill(true);
        try {
            const cols = [
                { header: "Code / ID", value: (r) => r.code || "-" },
                { header: "Name / Title", value: (r) => r.name || "-" },
                { header: "Phone", value: (r) => r.phone || "-" },
                { header: "Email", value: (r) => r.email || "-" },
                { header: "Role / Dept", value: (r) => r.department ? `${r.department} / ${r.role || ""}` : (r.role || "-") },
                { header: "Status", value: (r) => r.status || "-" },
                { header: "Calls", value: (r) => (typeof r.calls === "number" ? r.calls : "") },
                { header: "Caller / By", value: (r) => r.caller || "-" },
                { header: "Date / Time", value: (r) => r.date || (r.inTime ? `In: ${r.inTime}${r.outTime && r.outTime !== "-" ? ` · Out: ${r.outTime}` : ""}` : "-") },
                { header: "Note", value: (r) => r.note || "" },
            ];
            await exportToExcel(`${drillData?.type || "dashboard"}-${selectedMonth}.xlsx`, "Data", cols, filteredDrillRows);
        }
        finally {
            if (exportDrillTimerRef.current)
                clearTimeout(exportDrillTimerRef.current);
            exportDrillTimerRef.current = setTimeout(() => {
                exportingDrillRef.current = false;
                setExportingDrill(false);
                exportDrillTimerRef.current = null;
            }, 350);
        }
    }

    if (isLoading) {
        return <BrandedLoader label="Loading dashboard insights..."/>;
    }

    if (isError && !data) {
        return (
          <Card className="p-10 text-center space-y-3 max-w-md mx-auto my-12">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Could not load dashboard</h2>
            <p className="text-sm text-rose-600 dark:text-rose-400">
              {error?.message || "Failed to fetch dashboard data."}
            </p>
            <Button type="button" size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
              {isFetching ? "Retrying..." : "Retry"}
            </Button>
          </Card>
        );
    }

    const role = data?.role;
    const kpis = data?.kpis || {};
    const charts = data?.charts || {};
    const pendingRuns = data?.pendingRuns || [];
    const recentRuns = data?.recentRuns || [];
    const upcomingHolidays = data?.upcomingHolidays || [];
    const recentPendingLeaves = data?.recentPendingLeaves || [];
    const recentTickets = data?.recentTickets || [];
    const calling = data?.callingDetails || {};
    const recentCalls = calling.recentCalls || [];

    // ACCOUNTS PORTAL
    if (role === "ACCOUNTS") {
        const statusOrder = ["AWAITING_HR", "SENT_TO_ACCOUNTS", "UNDER_REVIEW", "PARTIALLY_PAID", "FULLY_PAID"];
        const currIdx = statusOrder.indexOf(kpis.currentRunStatus || "AWAITING_HR");
        const paidPct = kpis.totalEmployeesThisMonth > 0
            ? Math.round(((kpis.paidEmployeesThisMonth || 0) / kpis.totalEmployeesThisMonth) * 100)
            : 0;
        const tabs = [
            { key: "overview", label: "Overview", icon: LayoutGrid },
            { key: "payouts", label: "Payroll Queue", icon: Landmark, badge: kpis.pendingRunsCount || 0 },
            { key: "analytics", label: "Financial Charts", icon: BarChart3 },
            { key: "resources", label: "Policies & Support", icon: ShieldCheck, badge: kpis.myOpenTicketsCount || 0 },
        ];

        return (
          <div className="space-y-6">
            <HeroBanner
              roleLabel="Accounts Portal"
              month={kpis.currentMonth}
              title="Accounts & Payouts Dashboard"
              subtitle="Track pending disbursements, verify payout pipelines, analyze department salary costs, and manage tickets."
              actions={
                <Link to="/accounts">
                  <Button className="bg-sky-500 hover:bg-sky-400 text-white border-0">
                    <Landmark className="w-4 h-4"/> Open Payouts Queue <ArrowRight className="w-4 h-4"/>
                  </Button>
                </Link>
              }
            />

            <SectionTabs tabs={tabs} active={activeSection} onChange={setActiveSection}/>

            {activeSection === "overview" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                  <StatCard label="Pending Runs" value={kpis.pendingRunsCount ?? 0} sub={kpis.pendingRunsCount > 0 ? "Awaiting action" : "All caught up"} icon={Clock} tone="amber" to="/accounts"/>
                  <StatCard label="Pending Payout" value={formatINR(kpis.pendingPayoutPaise || 0)} sub="Awaiting transfer / UTR" icon={IndianRupee} tone="rose"/>
                  <StatCard label="Paid This Month" value={formatINR(kpis.paidThisMonthPaise || 0)} sub={`${kpis.paidEmployeesThisMonth ?? 0} of ${kpis.totalEmployeesThisMonth ?? 0} employees paid`} icon={CheckCircle2} tone="emerald"/>
                  <StatCard label="Returned to HR" value={kpis.returnedRunsCount ?? 0} sub={`Out of ${kpis.totalReceivedRuns ?? 0} received runs`} icon={Landmark} tone="indigo"/>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                  <div className="xl:col-span-2">
                    <PipelineCard
                      title="Payout Processing Pipeline"
                      subtitle={`Cycle progress for ${kpis.currentMonth}`}
                      status={kpis.currentRunReturned ? "FULLY_PAID" : (kpis.currentRunStatus || "AWAITING_HR")}
                      steps={ACCOUNTS_PIPELINE}
                      reachedFn={(i) => (i === 0 && currIdx >= 1) || (i === 1 && currIdx >= 2) || (i === 2 && currIdx >= 4) || (i === 3 && Boolean(kpis.currentRunReturned))}
                    />
                  </div>

                  <Card className="p-6 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Disbursement Progress</h3>
                      <p className="text-xs text-slate-500 mt-0.5">Employee payment completion this month</p>
                    </div>
                    <div className="space-y-3">
                      <p className="text-4xl font-bold tabular-nums text-emerald-600">{paidPct}%</p>
                      <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all" style={{ width: `${paidPct}%` }}/>
                      </div>
                      <p className="text-xs text-slate-500">
                        {kpis.paidEmployeesThisMonth ?? 0} paid · {Math.max(0, (kpis.totalEmployeesThisMonth ?? 0) - (kpis.paidEmployeesThisMonth ?? 0))} remaining
                      </p>
                    </div>
                  </Card>
                </div>
              </div>
            )}

            {activeSection === "payouts" && (
              <div className="space-y-5">
                <SectionHeading icon={Landmark} title="Payroll Queue & History" subtitle="Runs awaiting disbursement and recent completed cycles" actionTo="/reports" actionLabel="Financial Reports"/>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <Card className="p-6">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Awaiting Accounts Action</h3>
                    {pendingRuns.length === 0 ? (
                      <div className="py-10 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
                        <CheckCircle2 className="w-7 h-7 text-emerald-500"/>
                        All received payroll reports have been paid and returned to HR.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {pendingRuns.map((pr) => (
                          <div key={pr._id} className="py-4 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="font-bold text-sm">{pr.month}</p>
                              <p className="text-xs text-slate-500 mt-0.5">{pr.paidCount} / {pr.employeeCount} paid · Total {formatINR(pr.totalNetPaise)}</p>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <StatusBadge status={pr.status}/>
                              <Link to="/accounts"><Button size="sm">Process →</Button></Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>

                  <Card className="p-6">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Recent Payroll Runs</h3>
                    {recentRuns.length === 0 ? (
                      <p className="py-10 text-center text-sm text-slate-400">No payroll runs received yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {recentRuns.map((r) => (
                          <div key={r._id} className="py-4 flex items-center justify-between gap-3">
                            <div>
                              <p className="font-bold text-sm">{r.month}</p>
                              <p className="text-xs text-slate-500 mt-0.5">{r.employeeCount} employees · {formatINR(r.totalNetPaise)}</p>
                            </div>
                            <StatusBadge status={r.status}/>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>
              </div>
            )}

            {activeSection === "analytics" && (
              <div className="space-y-5">
                <SectionHeading icon={BarChart3} title="Financial Trends & Cost Breakdown" subtitle="Monthly net payouts and department-wise salary cost"/>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <Card className="p-6">
                    <div className="mb-5">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Monthly Salary Paid</h3>
                      <p className="text-xs text-slate-500 mt-0.5">Total net payout sent to employees each month</p>
                    </div>
                    {(charts.payoutTrend || []).length === 0 ? (
                      <p className="h-72 flex items-center justify-center text-sm text-slate-400">No payouts recorded yet.</p>
                    ) : (
                      <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={charts.payoutTrend} margin={{ top: 24, right: 16, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
                            <XAxis dataKey="month" tickFormatter={fmtShortMonth} fontSize={12} axisLine={false} tickLine={false}/>
                            <YAxis tickFormatter={fmtRupeesCompact} fontSize={12} axisLine={false} tickLine={false} width={58}/>
                            <Tooltip content={<FriendlyTooltip labelFormatter={fmtShortMonth} valueFormatter={fmtRupeesExact}/>}/>
                            <Bar dataKey="net" name="Net Paid" fill="#0ea5e9" maxBarSize={56} radius={[8, 8, 0, 0]}>
                              <LabelList dataKey="net" position="top" formatter={fmtRupeesExact} fontSize={11} fill="#0369a1"/>
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </Card>

                  <Card className="p-6">
                    <div className="mb-5">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Salary Cost by Department</h3>
                      <p className="text-xs text-slate-500 mt-0.5">Net payout breakdown across teams</p>
                    </div>
                    {(charts.departmentCost || []).length === 0 ? (
                      <p className="h-72 flex items-center justify-center text-sm text-slate-400">No department cost data yet.</p>
                    ) : (
                      <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={charts.departmentCost} margin={{ top: 24, right: 16, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
                            <XAxis dataKey="department" fontSize={12} axisLine={false} tickLine={false}/>
                            <YAxis tickFormatter={fmtRupeesCompact} fontSize={12} axisLine={false} tickLine={false} width={58}/>
                            <Tooltip content={<FriendlyTooltip valueFormatter={fmtRupeesExact}/>}/>
                            <Bar dataKey="net" name="Net Payout" fill="#10b981" maxBarSize={56} radius={[8, 8, 0, 0]}>
                              <LabelList dataKey="net" position="top" formatter={fmtRupeesExact} fontSize={11} fill="#047857"/>
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </Card>
                </div>
              </div>
            )}

            {activeSection === "resources" && (
              <div className="space-y-5">
                <SectionHeading icon={ShieldCheck} title="Policies, Updates & Support" subtitle="Company guidelines, notices, holidays, and support tickets"/>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                  <StatCard label="Company Policies" value={kpis.activePoliciesCount ?? 0} sub="Active policies" icon={ScrollText} tone="indigo" to="/policies"/>
                  <StatCard label="Announcements" value={kpis.activeAnnouncementsCount ?? 0} sub="Active notices" icon={Megaphone} tone="sky" to="/announcements"/>
                  <StatCard label="My Tickets" value={kpis.myOpenTicketsCount ?? 0} sub="Open / in progress" icon={LifeBuoy} tone="rose" to="/tickets"/>
                  <StatCard label="Next Holiday" value={upcomingHolidays[0]?.date || "—"} sub={upcomingHolidays[0]?.name || "No upcoming holiday"} icon={CalendarDays} tone="emerald"/>
                </div>
              </div>
            )}
          </div>
        );
    }

    // ADMIN & HR PORTALS
    const statusOrder = ["NOT_STARTED", "HR_DRAFT", "SENT_TO_ACCOUNTS", "UNDER_REVIEW", "PARTIALLY_PAID", "FULLY_PAID"];
    const currIdx = statusOrder.indexOf(kpis.currentRunStatus || "NOT_STARTED");
    const openTicketsTotal = (kpis.openTicketsCount ?? 0) + (kpis.inProgressTicketsCount ?? 0);
    const totalLeadStatusCount = (calling.pending || 0) + (calling.hot || 0) + (calling.warm || 0) + (calling.interested || 0) + (calling.companyDetailsShared || 0) + (calling.notFit || 0) + (calling.interviewScheduled || 0) + (calling.interviewRescheduled || 0) + (calling.notPickup || 0) + (calling.notInterested || 0) + (calling.lost || 0);
    const payrollPct = kpis.payrollTotalPaise > 0
        ? Math.round(((kpis.paidAmountPaise || 0) / kpis.payrollTotalPaise) * 100)
        : 0;

    const tabs = [
        { key: "overview", label: "Overview", icon: LayoutGrid },
        { key: "workforce", label: "Workforce & Attendance", icon: Users, badge: kpis.pendingLeavesCount || 0 },
        { key: "hiring", label: "Hiring & Calls", icon: PhoneCall, badge: calling.callsToday || 0 },
        { key: "payroll", label: "Payroll", icon: IndianRupee },
        { key: "operations", label: "Operations & Support", icon: ShieldCheck, badge: role === "ADMIN" ? openTicketsTotal : 0 },
    ];

    return (
      <div className="space-y-6">
        <HeroBanner
          roleLabel={role === "HR" ? "HR Portal" : "Admin Portal"}
          month={kpis.currentMonth}
          title={role === "HR" ? "HR Operations Dashboard" : "Admin Executive Dashboard"}
          subtitle={role === "HR"
              ? "Structured section-wise overview of workforce, daily attendance, hiring calls, leaves, and payroll."
              : "Executive overview across employees, hiring & calling metrics, payroll cycles, policies, and support tickets."}
          actions={
            role === "ADMIN" ? (
              <>
                <Link to="/tickets">
                  <Button variant="outline" size="sm" className="bg-white/10 text-white border-white/20 hover:bg-white/20">
                    <LifeBuoy className="w-4 h-4"/> Tickets ({openTicketsTotal})
                  </Button>
                </Link>
                <Link to="/settings">
                  <Button size="sm" className="bg-sky-500 hover:bg-sky-400 text-white border-0">
                    <Settings className="w-4 h-4"/> Settings
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <Link to="/leave-requests">
                  <Button variant="outline" size="sm" className="bg-white/10 text-white border-white/20 hover:bg-white/20">
                    <CalendarPlus className="w-4 h-4"/> Leaves ({kpis.pendingLeavesCount ?? 0})
                  </Button>
                </Link>
                <Link to="/payroll">
                  <Button size="sm" className="bg-sky-500 hover:bg-sky-400 text-white border-0">
                    <IndianRupee className="w-4 h-4"/> Payroll Run
                  </Button>
                </Link>
              </>
            )
          }
        />

        <SectionTabs tabs={tabs} active={activeSection} onChange={setActiveSection}/>

        {/* OVERVIEW */}
        {activeSection === "overview" && (
          <div className="space-y-6">
            {(role === "HR" || role === "ADMIN") && (
              <Card className="p-5 border-sky-200/80 dark:border-sky-800/60 bg-gradient-to-r from-sky-50/80 via-white to-indigo-50/50 dark:from-sky-950/30 dark:via-slate-900 dark:to-indigo-950/20">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0"/>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Candidate Onboarding Form Link
                      </h3>
                      <StatusBadge status={data?.onboardingLink?.enabled === false ? "INACTIVE" : "ACTIVE"}/>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Share this link with selected candidates to fill out their onboarding details and upload documents.
                    </p>
                    <code className="inline-block mt-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-sky-700 dark:text-sky-300 break-all">
                      {joinUrl}
                    </code>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleCopyJoinUrl}
                    >
                      <Copy className="w-3.5 h-3.5"/> Copy Link
                    </Button>
                    <a
                      href={joinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5"/> Open Form
                    </a>
                  </div>
                </div>
              </Card>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">
              <StatCard label="Active Employees" value={kpis.activeEmployees ?? 0} sub={`${kpis.newJoinersThisMonth ?? 0} joined in ${kpis.currentMonth}`} icon={Users} tone="indigo" onClick={() => openDrill("active_employees")}/>
              <StatCard label="Present Today" value={kpis.todayPresent ?? 0} sub={kpis.todayUnmarked > 0 ? `${kpis.todayUnmarked} unmarked today` : `Absent: ${kpis.todayAbsent ?? 0} · Leave: ${kpis.todayLeave ?? 0}`} icon={CalendarCheck} tone="emerald" onClick={() => openDrill("present_today")}/>
              <StatCard label="Calls Today" value={calling.callsToday ?? 0} sub={`${(calling.interested ?? 0) + (calling.hot ?? 0)} interested / hot`} icon={PhoneCall} tone="sky" onClick={() => openDrill("calls_today")}/>
              <StatCard label="Final Selected" value={kpis.finalSelectedCandidates ?? 0} sub={selectedMonth === "ALL" ? "All time selected" : `Selected in ${selectedMonth}`} icon={CheckCircle2} tone="amber" onClick={() => openDrill("final_selected")}/>
              <StatCard label="Rejected" value={kpis.rejectedCandidates ?? 0} sub={selectedMonth === "ALL" ? "All time rejected" : `Rejected in ${selectedMonth}`} icon={XCircle} tone="rose" onClick={() => openDrill("rejected")}/>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <Card className="p-6 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Action Required</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Click any card to view exact records</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <button type="button" onClick={() => openDrill("pending_onboarding")} className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700 transition-colors cursor-pointer">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Pending Onboarding</p>
                    <p className="text-2xl font-bold tabular-nums text-amber-600 mt-1">{kpis.pendingOnboarding ?? 0}</p>
                    <p className="text-xs text-sky-600 font-semibold mt-1.5">View candidates →</p>
                  </button>
                  <button type="button" onClick={() => openDrill("pending_leaves")} className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors cursor-pointer">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Pending Leaves</p>
                    <p className="text-2xl font-bold tabular-nums text-indigo-600 mt-1">{kpis.pendingLeavesCount ?? 0}</p>
                    <p className="text-xs text-sky-600 font-semibold mt-1.5">View requests →</p>
                  </button>
                  <button type="button" onClick={() => openDrill("leads")} className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors cursor-pointer">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Total Leads ({selectedMonth === "ALL" ? "All" : selectedMonth})</p>
                    <p className="text-2xl font-bold tabular-nums text-emerald-600 mt-1">{kpis.totalLeads ?? 0}</p>
                    <p className="text-xs text-sky-600 font-semibold mt-1.5">View leads →</p>
                  </button>
                  <button type="button" onClick={() => openDrill("open_tickets")} className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-700 transition-colors cursor-pointer">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Open Tickets</p>
                    <p className="text-2xl font-bold tabular-nums text-rose-600 mt-1">{openTicketsTotal}</p>
                    <p className="text-xs text-sky-600 font-semibold mt-1.5">View tickets →</p>
                  </button>
                </div>
              </Card>

              <PipelineCard
                title="Monthly Payroll Progress"
                subtitle={`Workflow status for ${kpis.currentMonth}`}
                status={kpis.currentRunStatus || "NOT_STARTED"}
                steps={ADMIN_PIPELINE}
                reachedFn={(i) => (i === 0 && currIdx >= 1) || (i === 1 && currIdx >= 2) || (i === 2 && currIdx >= 4) || (i === 3 && (kpis.slipsSentCount || 0) > 0)}
              />
            </div>
          </div>
        )}

        {/* WORKFORCE & ATTENDANCE */}
        {activeSection === "workforce" && (
          <div className="space-y-6">
            <SectionHeading icon={Users} title="Workforce & Daily Attendance" subtitle="Department headcount, 14-day attendance trend, and pending leave requests" actionTo="/attendance" actionLabel="Open Attendance"/>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              <StatCard label="Active Employees" value={kpis.activeEmployees ?? 0} sub={`${kpis.inactiveEmployees ?? 0} inactive / exited`} icon={Users} tone="indigo" onClick={() => openDrill("active_employees")}/>
              <StatCard label="Present Today" value={kpis.todayPresent ?? 0} sub={`${kpis.todayMarked ?? 0} marked so far`} icon={CalendarCheck} tone="emerald" onClick={() => openDrill("present_today")}/>
              <StatCard label="Absent / Leave" value={(kpis.todayAbsent ?? 0) + (kpis.todayLeave ?? 0)} sub={`Absent: ${kpis.todayAbsent ?? 0} · Leave: ${kpis.todayLeave ?? 0}`} icon={Clock} tone="rose" onClick={() => openDrill("absent_leave_today")}/>
              <StatCard label="Pending Leaves" value={kpis.pendingLeavesCount ?? 0} sub="Awaiting approval" icon={CalendarPlus} tone="amber" onClick={() => openDrill("pending_leaves")}/>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <Card className="p-6">
                <div className="mb-5">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Employees by Department</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Active headcount distribution across teams</p>
                </div>
                {(charts.departmentHeadcount || []).length === 0 ? (
                  <p className="h-72 flex items-center justify-center text-sm text-slate-400">No active employees yet.</p>
                ) : (
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts.departmentHeadcount} margin={{ top: 24, right: 16, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
                        <XAxis dataKey="department" fontSize={12} axisLine={false} tickLine={false}/>
                        <YAxis fontSize={12} allowDecimals={false} axisLine={false} tickLine={false}/>
                        <Tooltip content={<FriendlyTooltip valueFormatter={(v) => `${v} employee${v === 1 ? "" : "s"}`}/>}/>
                        <Bar dataKey="count" name="Employees" fill="#4f46e5" maxBarSize={52} radius={[8, 8, 0, 0]}>
                          <LabelList dataKey="count" position="top" fontSize={12} fontWeight={600} fill="#4338ca"/>
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              <Card className="p-6">
                <div className="mb-5">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Daily Attendance Trend</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Present, On Leave, and Absent over the last 14 days</p>
                </div>
                {(charts.attendanceTrend || []).length === 0 ? (
                  <p className="h-72 flex items-center justify-center text-sm text-slate-400">No attendance marked this month yet.</p>
                ) : (
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts.attendanceTrend} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
                        <XAxis dataKey="date" tickFormatter={fmtShortDate} fontSize={11} axisLine={false} tickLine={false}/>
                        <YAxis fontSize={12} allowDecimals={false} axisLine={false} tickLine={false}/>
                        <Tooltip content={<FriendlyTooltip labelFormatter={fmtShortDate}/>}/>
                        <Legend wrapperStyle={{ fontSize: "12px" }} iconType="circle" iconSize={8}/>
                        <Bar dataKey="present" name="Present" stackId="att" fill="#10b981" maxBarSize={24} radius={[4, 4, 0, 0]}/>
                        <Bar dataKey="leave" name="On Leave" stackId="att" fill="#f59e0b" maxBarSize={24}/>
                        <Bar dataKey="absent" name="Absent" stackId="att" fill="#f43f5e" maxBarSize={24}/>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>
            </div>

            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Pending Leave Requests</h3>
                {role === "HR" && <Link to="/leave-requests" className="text-xs font-semibold text-sky-600 hover:underline">Manage all →</Link>}
              </div>
              {recentPendingLeaves.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">No pending leave requests right now.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentPendingLeaves.map((l) => (
                    <div key={l._id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-sm text-slate-900 dark:text-white">
                          {l.employeeName || "Employee"}
                          {l.employeeCode ? <span className="font-mono text-xs text-slate-400 font-normal ml-2">{l.employeeCode}</span> : null}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">{l.leaveType || "Leave"} · {l.fromDate} → {l.toDate} ({l.days} day{l.days === 1 ? "" : "s"})</p>
                      </div>
                      <StatusBadge status={l.status}/>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {/* HIRING & CALLS */}
        {activeSection === "hiring" && (
          <div className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <SectionHeading
                icon={PhoneCall}
                title={`Hiring & Calling Details (${selectedMonth === "ALL" ? "All Months" : fmtShortMonth(selectedMonth)})`}
                subtitle="Click any card or breakdown row below to inspect the exact candidate list"
              />
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400"/>
                  <input
                    type="month"
                    value={selectedMonth === "ALL" ? currentMonthVal : selectedMonth}
                    onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={selectedMonth === "ALL" ? "primary" : "outline"}
                  onClick={() => setSelectedMonth(selectedMonth === "ALL" ? currentMonthVal : "ALL")}
                >
                  {selectedMonth === "ALL" ? "Showing All Months" : "All Months"}
                </Button>
                {selectedMonth !== currentMonthVal && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedMonth(currentMonthVal)}>
                    This Month
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              <StatCard label="Total Leads" value={kpis.totalLeads ?? 0} sub={`${kpis.interviewsScheduled ?? 0} in interview`} icon={Briefcase} tone="slate" onClick={() => openDrill("leads")}/>
              <StatCard label="Called Candidates" value={calling.calledCandidatesCount ?? 0} sub={`${calling.totalCalls ?? 0} total call logs`} icon={PhoneCall} tone="indigo" onClick={() => openDrill("called_candidates")}/>
              <StatCard label="Calls Today" value={calling.callsToday ?? 0} sub="Logged today (IST)" icon={Clock} tone="sky" onClick={() => openDrill("calls_today")}/>
              <StatCard label="Interested / Hot" value={(calling.interested ?? 0) + (calling.hot ?? 0)} sub={`Interview set: ${kpis.interviewsScheduled ?? 0}`} icon={CheckCircle2} tone="emerald" onClick={() => openDrill("interested_hot")}/>
              <StatCard label="Final Selected" value={kpis.finalSelectedCandidates ?? 0} sub={`${kpis.newJoinersThisMonth ?? 0} joined this month`} icon={UserPlus} tone="amber" onClick={() => openDrill("final_selected")}/>
              <StatCard label="Rejected" value={kpis.rejectedCandidates ?? 0} sub={selectedMonth === "ALL" ? "All time rejected" : `Rejected in ${selectedMonth}`} icon={XCircle} tone="rose" onClick={() => openDrill("rejected")}/>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <Card className="p-6 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Call Outcome Breakdown</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Click any row to view matching candidates ({totalLeadStatusCount} leads)</p>
                </div>
                <div className="space-y-1.5 pt-1">
                  <ProgressRow label="Pending to Call" count={calling.pending ?? 0} total={totalLeadStatusCount} barColor="bg-slate-400" onClick={() => openDrill("pending_calls")}/>
                  <ProgressRow label="Interested / Hot" count={(calling.interested ?? 0) + (calling.hot ?? 0)} total={totalLeadStatusCount} barColor="bg-emerald-500" onClick={() => openDrill("interested_hot")}/>
                  <ProgressRow label="Warm Follow-up" count={calling.warm ?? 0} total={totalLeadStatusCount} barColor="bg-sky-500" onClick={() => openDrill("warm")}/>
                  <ProgressRow label="Company Details Shared" count={calling.companyDetailsShared ?? 0} total={totalLeadStatusCount} barColor="bg-teal-500" onClick={() => openDrill("company_details_shared")}/>
                  <ProgressRow label="Interview Scheduled" count={calling.interviewScheduled ?? 0} total={totalLeadStatusCount} barColor="bg-indigo-500" onClick={() => openDrill("interview_scheduled")}/>
                  <ProgressRow label="Interview Re-scheduled" count={calling.interviewRescheduled ?? 0} total={totalLeadStatusCount} barColor="bg-violet-500" onClick={() => openDrill("interview_rescheduled")}/>
                  <ProgressRow label="Not Pick Up" count={calling.notPickup ?? 0} total={totalLeadStatusCount} barColor="bg-amber-500" onClick={() => openDrill("not_pickup")}/>
                  <ProgressRow label="Not Fit" count={calling.notFit ?? 0} total={totalLeadStatusCount} barColor="bg-orange-500" onClick={() => openDrill("not_fit")}/>
                  <ProgressRow label="Not Interested / Lost" count={(calling.notInterested ?? 0) + (calling.lost ?? 0)} total={totalLeadStatusCount} barColor="bg-rose-500" onClick={() => openDrill("not_interested_lost")}/>
                </div>
              </Card>

              <Card className="p-6 xl:col-span-2">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Recent Call Logs</h3>
                  <Link to={role === "ADMIN" ? "/calls" : "/leads"} className="text-xs font-semibold text-sky-600 hover:underline">View all calls →</Link>
                </div>
                {recentCalls.length === 0 ? (
                  <p className="text-sm text-slate-400 py-10 text-center">No calls logged yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recentCalls.map((c) => (
                      <div key={c._id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-slate-900 dark:text-white">
                            {c.name} {c.phone ? <span className="font-mono text-xs text-slate-400 font-normal ml-1">· {c.phone}</span> : null}
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            By <strong className="text-slate-700 dark:text-slate-300">{c.calledByName}</strong>
                            {c.role ? ` · ${c.role}` : ""}
                            {c.note ? ` · "${c.note}"` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                            {String(c.status || "PENDING").replace(/_/g, " ")}
                          </span>
                          {c.calledAt && (
                            <span className="text-[11px] text-slate-400">{formatDateOnly(c.calledAt)}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        {/* PAYROLL */}
        {activeSection === "payroll" && (
          <div className="space-y-6">
            <SectionHeading icon={IndianRupee} title="Payroll & Compensation" subtitle={`Salary run status, payouts, and slip dispatch for ${kpis.currentMonth}`} actionTo={role === "HR" ? "/payroll" : "/reports"} actionLabel={role === "HR" ? "Open Payroll" : "View Reports"}/>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              <StatCard label="Total Payroll" value={formatINR(kpis.payrollTotalPaise || 0)} sub={`Cycle: ${kpis.currentMonth}`} icon={IndianRupee} tone="indigo"/>
              <StatCard label="Paid Amount" value={formatINR(kpis.paidAmountPaise || 0)} sub={`${payrollPct}% disbursed`} icon={CheckCircle2} tone="emerald"/>
              <StatCard label="Pending Amount" value={formatINR(kpis.pendingAmountPaise || 0)} sub="Remaining to disburse" icon={Clock} tone="amber"/>
              <StatCard label="Salary Slips" value={`${kpis.slipsSentCount ?? 0} Sent`} sub={`${kpis.slipsReadyToSendCount ?? 0} ready to email`} icon={FileCheck} tone="sky" to={role === "ADMIN" ? "/reports" : "/payroll"}/>
            </div>

            <PipelineCard
              title="Monthly Payroll Pipeline"
              subtitle={`End-to-end disbursement workflow for ${kpis.currentMonth}`}
              status={kpis.currentRunStatus || "NOT_STARTED"}
              steps={ADMIN_PIPELINE}
              reachedFn={(i) => (i === 0 && currIdx >= 1) || (i === 1 && currIdx >= 2) || (i === 2 && currIdx >= 4) || (i === 3 && (kpis.slipsSentCount || 0) > 0)}
            />

            {role === "ADMIN" && (
              <Card className="p-6">
                <div className="mb-5">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Monthly Salary Paid Trend</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Total net pay sent to staff across recent months</p>
                </div>
                {(charts.salaryCostTrend || []).length === 0 ? (
                  <p className="h-72 flex items-center justify-center text-sm text-slate-400">No payroll runs yet.</p>
                ) : (
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts.salaryCostTrend} margin={{ top: 24, right: 16, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
                        <XAxis dataKey="month" tickFormatter={fmtShortMonth} fontSize={12} axisLine={false} tickLine={false}/>
                        <YAxis tickFormatter={fmtRupeesCompact} fontSize={12} axisLine={false} tickLine={false} width={58}/>
                        <Tooltip content={<FriendlyTooltip labelFormatter={fmtShortMonth} valueFormatter={fmtRupeesExact}/>}/>
                        <Bar dataKey="net" name="Net Salary" fill="#0ea5e9" maxBarSize={56} radius={[8, 8, 0, 0]}>
                          <LabelList dataKey="net" position="top" formatter={fmtRupeesExact} fontSize={11} fill="#0369a1"/>
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>
            )}
          </div>
        )}

        {/* OPERATIONS & SUPPORT */}
        {activeSection === "operations" && (
          <div className="space-y-6">
            <SectionHeading icon={ShieldCheck} title="Operations, Governance & Support" subtitle="Policies, announcements, holidays, and support tickets"/>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              <StatCard label="Company Policies" value={kpis.activePoliciesCount ?? 0} sub="Active policies" icon={ScrollText} tone="indigo" to="/policies"/>
              <StatCard label="Announcements" value={kpis.activeAnnouncementsCount ?? 0} sub="Active notices" icon={Megaphone} tone="sky" to="/announcements"/>
              <StatCard label="Open Tickets" value={kpis.openTicketsCount ?? 0} sub={`${kpis.inProgressTicketsCount ?? 0} in progress`} icon={LifeBuoy} tone="rose" to="/tickets"/>
              <StatCard label="Upcoming Holidays" value={upcomingHolidays.length} sub={upcomingHolidays[0]?.name || "None upcoming"} icon={CalendarDays} tone="emerald" to="/holidays"/>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <Card className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Upcoming Holidays</h3>
                  <Link to="/holidays" className="text-xs font-semibold text-sky-600 hover:underline">Manage →</Link>
                </div>
                {upcomingHolidays.length === 0 ? (
                  <p className="text-sm text-slate-400 py-8 text-center">No upcoming holidays configured.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {upcomingHolidays.map((h) => (
                      <div key={h._id} className="py-3.5 flex items-center justify-between gap-3">
                        <span className="font-semibold text-sm">{h.name}</span>
                        <span className="font-mono text-xs font-bold px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">{h.date}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {role === "ADMIN" ? "Open Support Tickets" : "Support & Resources"}
                  </h3>
                  <Link to="/tickets" className="text-xs font-semibold text-sky-600 hover:underline">All tickets →</Link>
                </div>
                {role === "ADMIN" ? (
                  recentTickets.length === 0 ? (
                    <p className="text-sm text-slate-400 py-8 text-center">No open support tickets right now.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {recentTickets.map((t) => (
                        <div key={t._id} className="py-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-bold text-sm truncate">{t.ticketNumber}: {t.title}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{t.createdByName} ({t.createdByRole})</p>
                          </div>
                          <span className="text-[11px] font-bold uppercase px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 shrink-0">
                            {t.priority}
                          </span>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <p className="text-sm text-slate-500 py-6 leading-relaxed">
                    Use the <Link to="/tickets" className="text-sky-600 font-semibold hover:underline">Raise Ticket</Link> tab anytime to report an issue with a screenshot directly to the developer.
                  </p>
                )}
              </Card>
            </div>
          </div>
        )}

        {/* Clickable Drill-Down Modal */}
        <Modal
          open={Boolean(drillType)}
          onClose={() => setDrillType(null)}
          title={`${drillData?.title || "Loading details..."} (${filteredDrillRows.length})`}
          maxWidth="max-w-5xl"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-48">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none"/>
                <Input
                  value={drillSearch}
                  onChange={(e) => setDrillSearch(e.target.value)}
                  placeholder="Search name, phone, role, status, caller..."
                  className="pl-9"
                />
              </div>
              <span className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                {drillData?.month === "ALL" ? "All Months" : (drillData?.month || selectedMonth)}
              </span>
              <Button type="button" size="sm" variant="outline" onClick={exportDrillExcel} disabled={!filteredDrillRows.length || exportingDrill} loading={exportingDrill}>
                {!exportingDrill && <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600"/>} Export Excel
              </Button>
            </div>

            <div className="overflow-x-auto max-h-[60vh] rounded-xl border border-slate-200 dark:border-slate-800">
              {drillLoading ? (
                <BrandedLoader label="Loading records..."/>
              ) : drillError ? (
                <div className="py-12 text-center space-y-3 px-4">
                  <p className="text-sm text-rose-600 dark:text-rose-400">
                    {drillErrObj?.message || "Failed to load records."}
                  </p>
                  <Button type="button" size="sm" variant="outline" disabled={drillFetching} onClick={() => refetchDrill()}>
                    {drillFetching ? "Retrying..." : "Retry"}
                  </Button>
                </div>
              ) : filteredDrillRows.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No records found for this filter.</p>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 uppercase text-slate-500 sticky top-0">
                    <tr>
                      <th className="px-3.5 py-2.5">Name / Title</th>
                      <th className="px-3.5 py-2.5">Contact / ID</th>
                      <th className="px-3.5 py-2.5">Role / Dept</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5">Details / Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredDrillRows.map((r) => (
                      <tr key={r._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                        <td className="px-3.5 py-3 font-semibold text-slate-900 dark:text-white">
                          <div>{r.name}</div>
                          {r.note && <div className="text-[11px] font-normal text-slate-500 truncate max-w-xs">&ldquo;{r.note}&rdquo;</div>}
                        </td>
                        <td className="px-3.5 py-3 font-mono text-slate-600 dark:text-slate-300">
                          <div>{r.code || r.phone || "-"}</div>
                          {r.email && <div className="text-[10px] font-sans text-slate-400">{r.email}</div>}
                        </td>
                        <td className="px-3.5 py-3">
                          <div>{r.role || "-"}</div>
                          {r.department && <div className="text-[10px] text-slate-400">{r.department}</div>}
                        </td>
                        <td className="px-3.5 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${
                              r.status === "REJECTED"
                                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                          }`}>
                            {String(r.status || "-").replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-slate-500 whitespace-nowrap">
                          <div>{r.date || (r.inTime ? `In: ${r.inTime}${r.outTime && r.outTime !== "-" ? ` · Out: ${r.outTime}` : ""}` : "-")}</div>
                          {r.caller && <div className="text-[10px] text-slate-400">By {r.caller}</div>}
                          {typeof r.calls === "number" && r.calls > 0 && <div className="text-[10px] text-slate-400">{r.calls} call{r.calls === 1 ? "" : "s"}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </Modal>
      </div>
    );
}
