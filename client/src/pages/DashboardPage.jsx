import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
    ArrowRight,
    BarChart3,
    Briefcase,
    CalendarCheck,
    CalendarDays,
    CalendarPlus,
    CheckCircle2,
    Clock,
    FileCheck,
    IndianRupee,
    Landmark,
    LayoutGrid,
    LifeBuoy,
    Megaphone,
    PhoneCall,
    ScrollText,
    Settings,
    ShieldCheck,
    UserPlus,
    Users,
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
import { BrandedLoader, Button, Card, StatusBadge } from "../components/ui/primitives";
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

function SectionHeading({ icon: Icon, title, subtitle, actionTo, actionLabel }) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 shrink-0">
            <Icon className="w-4 h-4"/>
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">{title}</h2>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{subtitle}</p>
            )}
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

function StatCard({ label, value, sub, icon: Icon, tone = "sky", to }) {
    const tones = {
        sky: "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400",
        indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400",
        emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
        amber: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400",
        rose: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400",
        violet: "bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400",
        slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    };
    const inner = (
      <Card className={`p-6 h-full flex items-start justify-between gap-4 ${to ? "hover:border-sky-300 dark:hover:border-sky-700 hover:shadow-md transition-all" : ""}`}>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
          <p className="text-3xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-white mt-2">{value}</p>
          {sub && <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">{sub}</p>}
        </div>
        {Icon && (
          <div className={`p-3 rounded-2xl shrink-0 ${tones[tone] || tones.sky}`}>
            <Icon className="w-5 h-5"/>
          </div>
        )}
      </Card>
    );
    return to ? <Link to={to} className="block h-full">{inner}</Link> : inner;
}

function SectionTabs({ tabs, active, onChange }) {
    return (
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = active === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onChange(tab.key)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all cursor-pointer border ${
                  isActive
                      ? "bg-slate-900 text-white border-slate-900 shadow-sm dark:bg-sky-600 dark:border-sky-600"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="w-4 h-4"/>
                {tab.label}
                {typeof tab.badge === "number" && tab.badge > 0 && (
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    isActive ? "bg-white/20 text-white" : "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
        })}
      </div>
    );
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
    const [activeSection, setActiveSection] = useState("overview");
    const { data, isLoading } = useQuery({
        queryKey: ["dashboard"],
        queryFn: () => fetch("/api/dashboard", { credentials: "include" }).then((r) => r.json()),
    });

    const role = data?.role;
    if (isLoading) {
        return <BrandedLoader label="Loading dashboard insights..."/>;
    }

    const kpis = data?.kpis || {};
    const charts = data?.charts || {};
    const pendingRuns = data?.pendingRuns || [];
    const recentRuns = data?.recentRuns || [];
    const upcomingHolidays = data?.upcomingHolidays || [];
    const recentPendingLeaves = data?.recentPendingLeaves || [];
    const recentTickets = data?.recentTickets || [];
    const calling = data?.callingDetails || {};
    const recentCalls = calling.recentCalls || [];

    // ACCOUNTS DASHBOARD
    if (role === "ACCOUNTS") {
        const statusOrder = ["AWAITING_HR", "SENT_TO_ACCOUNTS", "UNDER_REVIEW", "PARTIALLY_PAID", "FULLY_PAID"];
        const currIdx = statusOrder.indexOf(kpis.currentRunStatus || "AWAITING_HR");
        const tabs = [
            { key: "overview", label: "Overview", icon: LayoutGrid },
            { key: "payouts", label: "Payroll Queue", icon: Landmark, badge: kpis.pendingRunsCount || 0 },
            { key: "analytics", label: "Financial Charts", icon: BarChart3 },
            { key: "resources", label: "Policies & Support", icon: ShieldCheck, badge: kpis.myOpenTicketsCount || 0 },
        ];
        const show = (key) => activeSection === key;

        return (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Accounts Dashboard
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Monthly payouts, payroll queue, and financial overview for {kpis.currentMonth}.
                </p>
              </div>
              <Link to="/accounts">
                <Button>
                  <Landmark className="w-4 h-4"/> Open Payouts Queue <ArrowRight className="w-4 h-4"/>
                </Button>
              </Link>
            </div>

            <SectionTabs tabs={tabs} active={activeSection} onChange={setActiveSection}/>

            {show("overview") && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                  <StatCard label="Pending Runs" value={kpis.pendingRunsCount ?? 0} sub={kpis.pendingRunsCount > 0 ? "Awaiting action" : "All caught up"} icon={Clock} tone="amber" to="/accounts"/>
                  <StatCard label="Pending Payout" value={formatINR(kpis.pendingPayoutPaise || 0)} sub="Awaiting transfer / UTR" icon={IndianRupee} tone="rose"/>
                  <StatCard label="Paid This Month" value={formatINR(kpis.paidThisMonthPaise || 0)} sub={`${kpis.paidEmployeesThisMonth ?? 0} / ${kpis.totalEmployeesThisMonth ?? 0} employees paid`} icon={CheckCircle2} tone="emerald"/>
                  <StatCard label="Returned to HR" value={kpis.returnedRunsCount ?? 0} sub={`Out of ${kpis.totalReceivedRuns ?? 0} received runs`} icon={Landmark} tone="indigo"/>
                </div>

                <Card className="p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">Payout Pipeline</h2>
                      <p className="text-xs text-slate-500 mt-0.5">Current cycle progress for {kpis.currentMonth}</p>
                    </div>
                    <StatusBadge status={kpis.currentRunReturned ? "FULLY_PAID" : (kpis.currentRunStatus || "AWAITING_HR")}/>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {ACCOUNTS_PIPELINE.map((step, i) => {
                        const reached = (i === 0 && currIdx >= 1) ||
                            (i === 1 && currIdx >= 2) ||
                            (i === 2 && currIdx >= 4) ||
                            (i === 3 && Boolean(kpis.currentRunReturned));
                        return (
                          <div key={step.key} className={`p-4 rounded-2xl border ${reached
                              ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                              : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40"}`}>
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Stage {i + 1}</span>
                              {reached && <FileCheck className="w-4 h-4 text-emerald-600"/>}
                            </div>
                            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{step.label}</p>
                          </div>
                        );
                    })}
                  </div>
                </Card>
              </div>
            )}

            {show("payouts") && (
              <div className="space-y-6">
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

            {show("analytics") && (
              <div className="space-y-6">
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

            {show("resources") && (
              <div className="space-y-6">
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

    // ADMIN & HR DASHBOARDS (Spacious Section Tabs)
    const statusOrder = [
        "NOT_STARTED",
        "HR_DRAFT",
        "SENT_TO_ACCOUNTS",
        "UNDER_REVIEW",
        "PARTIALLY_PAID",
        "FULLY_PAID",
    ];
    const currIdx = statusOrder.indexOf(kpis.currentRunStatus || "NOT_STARTED");
    const openTicketsTotal = (kpis.openTicketsCount ?? 0) + (kpis.inProgressTicketsCount ?? 0);

    const tabs = [
        { key: "overview", label: "Overview", icon: LayoutGrid },
        { key: "workforce", label: "Workforce & Attendance", icon: Users, badge: kpis.pendingLeavesCount || 0 },
        { key: "hiring", label: "Hiring & Calls", icon: PhoneCall, badge: calling.callsToday || 0 },
        { key: "payroll", label: "Payroll", icon: IndianRupee },
        { key: "operations", label: "Operations & Support", icon: ShieldCheck, badge: role === "ADMIN" ? openTicketsTotal : 0 },
    ];
    const show = (key) => activeSection === key;

    return (
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {role === "HR" ? "HR Operations Dashboard" : "Admin Executive Dashboard"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Clean section-wise summary for {kpis.currentMonth}. Switch tabs to inspect detailed metrics.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {role === "ADMIN" ? (
              <>
                <Link to="/tickets"><Button variant="outline" size="sm"><LifeBuoy className="w-4 h-4"/> Tickets ({openTicketsTotal})</Button></Link>
                <Link to="/settings"><Button size="sm"><Settings className="w-4 h-4"/> Settings</Button></Link>
              </>
            ) : (
              <>
                <Link to="/leave-requests"><Button variant="outline" size="sm"><CalendarPlus className="w-4 h-4"/> Leaves ({kpis.pendingLeavesCount ?? 0})</Button></Link>
                <Link to="/payroll"><Button size="sm"><IndianRupee className="w-4 h-4"/> Payroll Run</Button></Link>
              </>
            )}
          </div>
        </div>

        <SectionTabs tabs={tabs} active={activeSection} onChange={setActiveSection}/>

        {/* TAB 1: OVERVIEW */}
        {show("overview") && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              <StatCard
                label="Active Employees"
                value={kpis.activeEmployees ?? 0}
                sub={`${kpis.newJoinersThisMonth ?? 0} new joiners this month`}
                icon={Users}
                tone="indigo"
                to="/employees"
              />
              <StatCard
                label="Today's Present"
                value={kpis.todayPresent ?? 0}
                sub={kpis.todayUnmarked > 0 ? `${kpis.todayUnmarked} unmarked today` : `Absent: ${kpis.todayAbsent ?? 0} · Leave: ${kpis.todayLeave ?? 0}`}
                icon={CalendarCheck}
                tone="emerald"
                to={role === "HR" ? "/attendance" : "/bdm-report"}
              />
              <StatCard
                label="Calls Today"
                value={calling.callsToday ?? 0}
                sub={`${(calling.interested ?? 0) + (calling.hot ?? 0)} interested / hot`}
                icon={PhoneCall}
                tone="sky"
                to={role === "ADMIN" ? "/calls" : "/leads"}
              />
              <StatCard
                label="This Month Payroll"
                value={formatINR(kpis.payrollTotalPaise || 0)}
                sub={`Paid: ${formatINR(kpis.paidAmountPaise || 0)}`}
                icon={IndianRupee}
                tone="amber"
                to={role === "HR" ? "/payroll" : "/reports"}
              />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <Card className="p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">Action Required</h2>
                    <p className="text-xs text-slate-500 mt-0.5">Pending reviews and queues needing attention</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Link to="/onboarding" className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700 transition-colors">
                    <p className="text-xs font-semibold text-slate-500">Pending Onboarding</p>
                    <p className="text-2xl font-bold tabular-nums text-amber-600 mt-1">{kpis.pendingOnboarding ?? 0}</p>
                    <p className="text-xs text-sky-600 font-semibold mt-2">Review queue →</p>
                  </Link>
                  <Link to={role === "HR" ? "/leave-requests" : "/bdm-report"} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors">
                    <p className="text-xs font-semibold text-slate-500">Pending Leaves</p>
                    <p className="text-2xl font-bold tabular-nums text-indigo-600 mt-1">{kpis.pendingLeavesCount ?? 0}</p>
                    <p className="text-xs text-sky-600 font-semibold mt-2">{role === "HR" ? "Approve / reject →" : "View attendance →"}</p>
                  </Link>
                  <Link to="/interviews" className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors">
                    <p className="text-xs font-semibold text-slate-500">Final Selected</p>
                    <p className="text-2xl font-bold tabular-nums text-emerald-600 mt-1">{kpis.finalSelectedCandidates ?? 0}</p>
                    <p className="text-xs text-sky-600 font-semibold mt-2">Interview pipeline →</p>
                  </Link>
                  <Link to="/tickets" className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-700 transition-colors">
                    <p className="text-xs font-semibold text-slate-500">Open Tickets</p>
                    <p className="text-2xl font-bold tabular-nums text-rose-600 mt-1">{openTicketsTotal}</p>
                    <p className="text-xs text-sky-600 font-semibold mt-2">View tickets →</p>
                  </Link>
                </div>
              </Card>

              <Card className="p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">Payroll Progress</h2>
                    <p className="text-xs text-slate-500 mt-0.5">Monthly cycle status for {kpis.currentMonth}</p>
                  </div>
                  <StatusBadge status={kpis.currentRunStatus || "NOT_STARTED"}/>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {ADMIN_PIPELINE.map((step, i) => {
                      const reached = (i === 0 && currIdx >= 1) ||
                          (i === 1 && currIdx >= 2) ||
                          (i === 2 && currIdx >= 4) ||
                          (i === 3 && (kpis.slipsSentCount || 0) > 0);
                      return (
                        <div key={step.key} className={`p-4 rounded-2xl border ${reached
                            ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40"}`}>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[11px] font-bold uppercase text-slate-400">Stage {i + 1}</span>
                            {reached && <FileCheck className="w-4 h-4 text-emerald-600"/>}
                          </div>
                          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{step.label}</p>
                        </div>
                      );
                  })}
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* TAB 2: WORKFORCE & ATTENDANCE */}
        {show("workforce") && (
          <div className="space-y-8">
            <SectionHeading icon={Users} title="Workforce & Daily Attendance" subtitle="Headcount, attendance trends, and pending leave approvals" actionTo={role === "HR" ? "/attendance" : "/bdm-report"} actionLabel="Open Attendance"/>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              <StatCard label="Active Employees" value={kpis.activeEmployees ?? 0} sub={`${kpis.inactiveEmployees ?? 0} inactive`} icon={Users} tone="indigo" to="/employees"/>
              <StatCard label="Present Today" value={kpis.todayPresent ?? 0} sub={`${kpis.todayMarked ?? 0} marked so far`} icon={CalendarCheck} tone="emerald"/>
              <StatCard label="Absent / Leave" value={(kpis.todayAbsent ?? 0) + (kpis.todayLeave ?? 0)} sub={`Absent: ${kpis.todayAbsent ?? 0} · Leave: ${kpis.todayLeave ?? 0}`} icon={Clock} tone="rose"/>
              <StatCard label="Pending Leaves" value={kpis.pendingLeavesCount ?? 0} sub="Awaiting review" icon={CalendarPlus} tone="amber" to={role === "HR" ? "/leave-requests" : "/bdm-report"}/>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <Card className="p-6">
                <div className="mb-5">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Employees by Department</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Active staff distribution across teams</p>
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
                        <p className="font-bold text-sm text-slate-900 dark:text-white">{l.employeeName || "Employee"}</p>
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

        {/* TAB 3: HIRING & CALLS */}
        {show("hiring") && (
          <div className="space-y-8">
            <SectionHeading icon={PhoneCall} title="Hiring & Calling Details" subtitle="Leads pipeline, interview stages, daily call stats, and recent calls" actionTo={role === "ADMIN" ? "/calls" : "/leads"} actionLabel={role === "ADMIN" ? "Open Calls" : "Open Leads"}/>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              <StatCard label="Total Hiring Leads" value={kpis.totalLeads ?? 0} sub={`${kpis.interviewsScheduled ?? 0} in interview / exam`} icon={Briefcase} tone="slate" to="/interviews"/>
              <StatCard label="Calls Today" value={calling.callsToday ?? 0} sub={`${calling.totalCalls ?? 0} total calls logged`} icon={PhoneCall} tone="sky" to={role === "ADMIN" ? "/calls" : "/leads"}/>
              <StatCard label="Interested / Hot" value={(calling.interested ?? 0) + (calling.hot ?? 0)} sub={`Warm: ${calling.warm ?? 0} · Interview Set: ${calling.interviewScheduled ?? 0}`} icon={CheckCircle2} tone="emerald"/>
              <StatCard label="Final Selected" value={kpis.finalSelectedCandidates ?? 0} sub={`${kpis.pendingOnboarding ?? 0} pending onboarding`} icon={UserPlus} tone="indigo" to="/onboarding"/>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase text-slate-500">Pending to Call</p>
                <p className="text-2xl font-bold tabular-nums mt-2 text-slate-800 dark:text-white">{calling.pending ?? 0}</p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase text-slate-500">Not Pick Up</p>
                <p className="text-2xl font-bold tabular-nums mt-2 text-amber-600">{calling.notPickup ?? 0}</p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase text-slate-500">Not Interested / Lost</p>
                <p className="text-2xl font-bold tabular-nums mt-2 text-rose-600">{(calling.notInterested ?? 0) + (calling.lost ?? 0)}</p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase text-slate-500">New Joiners ({kpis.currentMonth})</p>
                <p className="text-2xl font-bold tabular-nums mt-2 text-emerald-600">{kpis.newJoinersThisMonth ?? 0}</p>
              </Card>
            </div>

            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Recent Call Logs</h3>
                <Link to={role === "ADMIN" ? "/calls" : "/leads"} className="text-xs font-semibold text-sky-600 hover:underline">View all calls →</Link>
              </div>
              {recentCalls.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">No calls logged yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentCalls.map((c) => (
                    <div key={c._id} className="py-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-slate-900 dark:text-white">
                          {c.name} {c.phone ? <span className="font-mono text-xs text-slate-400 font-normal ml-1">· {c.phone}</span> : null}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          Called by <strong className="text-slate-700 dark:text-slate-300">{c.calledByName}</strong>
                          {c.role ? ` · ${c.role}` : ""}
                          {c.note ? ` · "${c.note}"` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                          {String(c.status || "PENDING").replace(/_/g, " ")}
                        </span>
                        {c.calledAt && (
                          <span className="text-xs text-slate-400">{new Date(c.calledAt).toLocaleString()}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {/* TAB 4: PAYROLL */}
        {show("payroll") && (
          <div className="space-y-8">
            <SectionHeading icon={IndianRupee} title="Payroll & Compensation" subtitle={`Salary run status, payouts, and slip dispatch for ${kpis.currentMonth}`} actionTo={role === "HR" ? "/payroll" : "/reports"} actionLabel={role === "HR" ? "Open Payroll" : "View Reports"}/>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              <StatCard label="Total Payroll" value={formatINR(kpis.payrollTotalPaise || 0)} sub={`Cycle: ${kpis.currentMonth}`} icon={IndianRupee} tone="indigo"/>
              <StatCard label="Paid Amount" value={formatINR(kpis.paidAmountPaise || 0)} sub="Disbursed by Accounts" icon={CheckCircle2} tone="emerald"/>
              <StatCard label="Pending Amount" value={formatINR(kpis.pendingAmountPaise || 0)} sub="Remaining to disburse" icon={Clock} tone="amber"/>
              <StatCard label="Salary Slips" value={`${kpis.slipsSentCount ?? 0} Sent`} sub={`${kpis.slipsReadyToSendCount ?? 0} ready to email`} icon={FileCheck} tone="sky" to="/payroll"/>
            </div>

            <Card className="p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Monthly Payroll Pipeline</h3>
                <StatusBadge status={kpis.currentRunStatus || "NOT_STARTED"}/>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {ADMIN_PIPELINE.map((step, i) => {
                    const reached = (i === 0 && currIdx >= 1) ||
                        (i === 1 && currIdx >= 2) ||
                        (i === 2 && currIdx >= 4) ||
                        (i === 3 && (kpis.slipsSentCount || 0) > 0);
                    return (
                      <div key={step.key} className={`p-5 rounded-2xl border ${reached
                          ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40"}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-bold uppercase text-slate-400">Stage {i + 1}</span>
                          {reached && <FileCheck className="w-4 h-4 text-emerald-600"/>}
                        </div>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{step.label}</p>
                      </div>
                    );
                })}
              </div>
            </Card>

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

        {/* TAB 5: OPERATIONS & SUPPORT */}
        {show("operations") && (
          <div className="space-y-8">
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
                  <p className="text-sm text-slate-500 py-6">
                    Use the <Link to="/tickets" className="text-sky-600 font-semibold hover:underline">Raise Ticket</Link> tab anytime to report an issue with a screenshot to the developer.
                  </p>
                )}
              </Card>
            </div>
          </div>
        )}
      </div>
    );
}
