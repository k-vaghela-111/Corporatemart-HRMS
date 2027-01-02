import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
    ArrowRight,
    CalendarCheck,
    CalendarDays,
    CalendarPlus,
    Camera,
    FileText,
    IndianRupee,
    LayoutGrid,
    LifeBuoy,
    Megaphone,
    ScrollText,
    UserCircle,
} from "lucide-react";
import { BrandedLoader, Button, Card, StatusBadge } from "../components/ui/primitives";
import { apiJson } from "../lib/api";
import { EMPTY_ARRAY, formatINR } from "../lib/utils";

const ACCENT_MAP = {
    sky: { bar: "bg-sky-500", icon: "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400" },
    indigo: { bar: "bg-indigo-500", icon: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400" },
    emerald: { bar: "bg-emerald-500", icon: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400" },
    amber: { bar: "bg-amber-500", icon: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400" },
    rose: { bar: "bg-rose-500", icon: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400" },
};

function StatCard({ label, value, sub, icon: Icon, tone = "sky", to }) {
    const a = ACCENT_MAP[tone] || ACCENT_MAP.sky;
    const inner = (
      <Card className={`relative overflow-hidden p-5 h-full flex flex-col justify-between gap-3 ${to ? "hover:border-sky-300 dark:hover:border-sky-700 hover:shadow-md transition-all" : ""}`}>
        <div className={`absolute top-0 left-0 right-0 h-1 ${a.bar}`}/>
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
          <div className={`p-2 rounded-xl shrink-0 ${a.icon}`}>
            <Icon className="w-4 h-4"/>
          </div>
        </div>
        <div>
          <p className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-white truncate">{value}</p>
          {sub && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{sub}</p>}
        </div>
      </Card>
    );
    return to ? <Link to={to} className="block h-full">{inner}</Link> : inner;
}

export default function EmployeeDashboardPage() {
    const [activeSection, setActiveSection] = useState("overview");
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["employee-dashboard"],
        queryFn: ({ signal }) => apiJson("/api/dashboard/employee", { signal }),
    });

    if (isLoading) {
        return <BrandedLoader label="Loading your dashboard..."/>;
    }

    if (isError) {
        return (
          <Card className="p-8 text-center space-y-3 max-w-lg mx-auto my-8">
            <p className="text-base font-bold text-slate-900 dark:text-white">Failed to load dashboard</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {error?.message || "Could not fetch your dashboard summary. Please try again."}
            </p>
            <div className="pt-1">
              <Button type="button" onClick={() => refetch()}>Retry</Button>
            </div>
          </Card>
        );
    }

    const emp = data?.employee || {};
    const isChennaiBranch = emp.branch === "CHENNAI";
    const usesFaceAttendance = isChennaiBranch || emp.workMode === "WFH" || Boolean(emp.faceAttendanceRequired);
    const att = data?.attSummary || {};
    const leaves = data?.leaveSummary || {};
    const recentLeaves = data?.recentLeaves || EMPTY_ARRAY;
    const recentSlips = data?.recentSlips || EMPTY_ARRAY;
    const latestSlip = recentSlips[0] || null;
    const holidays = data?.upcomingHolidays || EMPTY_ARRAY;
    const announcements = data?.announcements || EMPTY_ARRAY;
    const tickets = data?.ticketSummary || {};
    const recentTickets = data?.recentTickets || EMPTY_ARRAY;

    const tabs = [
        { key: "overview", label: "Overview", icon: LayoutGrid },
        { key: "attendance", label: "Attendance", icon: CalendarCheck },
        { key: "leaves", label: "Leaves & Holidays", icon: CalendarDays, badge: leaves.pending || 0 },
        { key: "salary", label: "Salary Slips", icon: FileText },
        { key: "updates", label: "Updates & Support", icon: Megaphone, badge: (tickets.open || 0) + (tickets.inProgress || 0) },
    ];

    return (
      <div className="space-y-6">
        {/* Hero Header */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 text-white p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-sky-500/20 text-sky-300 ring-1 ring-inset ring-sky-400/30">
                  Employee Portal
                </span>
                {data?.currentMonth && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 text-slate-200 font-mono">
                    {data.currentMonth}
                  </span>
                )}
                {emp.employeeCode && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 text-slate-200 font-mono">
                    {emp.employeeCode}
                  </span>
                )}
                {isChennaiBranch ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-sky-500/25 text-sky-200 ring-1 ring-inset ring-sky-400/40">
                    Chennai Branch
                  </span>
                ) : emp.workMode === "WFH" && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-500/25 text-indigo-200 ring-1 ring-inset ring-indigo-400/40">
                    WFH
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Welcome back, {emp.name || "Team Member"}
              </h1>
              <p className="text-sm text-slate-300">
                {[emp.designation, emp.department].filter(Boolean).join(" · ") || "Self-Service Portal"}
                {emp.dateOfJoining ? ` · Joined ${emp.dateOfJoining}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              {usesFaceAttendance && (
                <Link to="/employee">
                  <Button size="sm" className="bg-emerald-500 hover:bg-emerald-400 text-white border-0">
                    <Camera className="w-4 h-4"/> Face Scan Attendance
                  </Button>
                </Link>
              )}
              <Link to="/employee/leaves">
                <Button variant="outline" size="sm" className="bg-white/10 text-white border-white/20 hover:bg-white/20">
                  <CalendarPlus className="w-4 h-4"/> Apply Leave
                </Button>
              </Link>
              <Link to="/tickets">
                <Button size="sm" className="bg-sky-500 hover:bg-sky-400 text-white border-0">
                  <LifeBuoy className="w-4 h-4"/> Raise Ticket
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Underline Section Tabs */}
        <div className="border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max">
            {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeSection === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveSection(tab.key)}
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

        {/* Overview */}
        {activeSection === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              <StatCard label="Attendance Rate" value={`${att.attendancePct ?? 0}%`} sub={`${att.present ?? 0} present · ${att.weeklyOff ?? 0} weekly off · ${att.marked ?? 0} total`} icon={CalendarCheck} tone="emerald" to="/employee"/>
              <StatCard label="Pending Leaves" value={leaves.pending ?? 0} sub={`${leaves.approved ?? 0} approved · ${leaves.rejected ?? 0} rejected`} icon={CalendarPlus} tone="amber" to="/employee/leaves"/>
              <StatCard label="Latest Salary" value={latestSlip ? formatINR(latestSlip.netPayPaise || 0) : "—"} sub={latestSlip ? `Month: ${latestSlip.month}` : "No slip released yet"} icon={IndianRupee} tone="sky" to="/employee/slips"/>
              <StatCard label="Next Holiday" value={holidays[0]?.date || "—"} sub={holidays[0]?.name || "No upcoming holiday"} icon={CalendarDays} tone="indigo" to="/employee/holidays"/>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <Card className="p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Quick Actions</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Link to="/employee" className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700 flex items-center justify-between text-sm font-semibold transition-colors">
                    <span className="flex items-center gap-2.5">
                      {usesFaceAttendance
                          ? <><Camera className="w-4 h-4 text-emerald-600"/> Face Scan Attendance</>
                          : <><CalendarCheck className="w-4 h-4 text-emerald-600"/> Attendance Report</>}
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-400"/>
                  </Link>
                  <Link to="/policies" className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700 flex items-center justify-between text-sm font-semibold transition-colors">
                    <span className="flex items-center gap-2.5"><ScrollText className="w-4 h-4 text-indigo-600"/> Policies ({data?.activePoliciesCount ?? 0})</span>
                    <ArrowRight className="w-4 h-4 text-slate-400"/>
                  </Link>
                  <Link to="/announcements" className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700 flex items-center justify-between text-sm font-semibold transition-colors">
                    <span className="flex items-center gap-2.5"><Megaphone className="w-4 h-4 text-sky-600"/> Announcements</span>
                    <ArrowRight className="w-4 h-4 text-slate-400"/>
                  </Link>
                  <Link to="/profile" className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700 flex items-center justify-between text-sm font-semibold transition-colors">
                    <span className="flex items-center gap-2.5"><UserCircle className="w-4 h-4 text-slate-600 dark:text-slate-300"/> My Profile</span>
                    <ArrowRight className="w-4 h-4 text-slate-400"/>
                  </Link>
                </div>
              </Card>

              <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Latest Announcement</h2>
                  <Link to="/announcements" className="text-xs font-semibold text-sky-600 hover:underline">View all →</Link>
                </div>
                {announcements.length === 0 ? (
                  <p className="text-sm text-slate-400 py-8 text-center">No active announcements right now.</p>
                ) : (
                  <div className="p-4 rounded-xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-800/50 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{announcements[0].title}</p>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-300">
                        {announcements[0].category}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{announcements[0].message}</p>
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        {/* Attendance */}
        {activeSection === "attendance" && (
          <Card className="p-6 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Attendance Breakdown ({data?.currentMonth})</h2>
                <p className="text-xs text-slate-500 mt-0.5">Summary of your marked days this month</p>
              </div>
              <Link to="/employee" className="text-xs font-semibold text-sky-600 hover:underline">Full report →</Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                ["Present", isChennaiBranch ? (att.present ?? 0) + (att.wfh ?? 0) : (att.present ?? 0), "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40"],
                ["Weekly Off", att.weeklyOff ?? 0, "text-violet-600 bg-violet-50 dark:bg-violet-950/40"],
                ["Holiday", att.holiday ?? 0, "text-purple-600 bg-purple-50 dark:bg-purple-950/40"],
                ...(!isChennaiBranch ? [["WFH", att.wfh ?? 0, "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40"]] : []),
                ["Half Day", att.halfDay ?? 0, "text-amber-600 bg-amber-50 dark:bg-amber-950/40"],
                ["Paid Leave", att.paidLeave ?? 0, "text-sky-600 bg-sky-50 dark:bg-sky-950/40"],
                ["Unpaid Leave", att.unpaidLeave ?? 0, "text-slate-600 bg-slate-100 dark:bg-slate-800/70"],
                ["Absent", att.absent ?? 0, "text-rose-600 bg-rose-50 dark:bg-rose-950/40"],
              ].map(([label, val, cls]) => (
                <div key={label} className={`rounded-xl p-5 text-center ${cls}`}>
                  <p className="text-3xl font-bold tabular-nums">{val}</p>
                  <p className="text-xs font-semibold mt-1">{label}</p>
                </div>
              ))}
            </div>
            <div>
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Monthly Attendance Score</span>
                <span className="font-bold tabular-nums text-emerald-600">{att.attendancePct ?? 0}%</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all" style={{ width: `${Math.min(100, att.attendancePct ?? 0)}%` }}/>
              </div>
            </div>
          </Card>
        )}

        {/* Leaves & Holidays */}
        {activeSection === "leaves" && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Recent Leave Requests</h2>
                <Link to="/employee/leaves" className="text-xs font-semibold text-sky-600 hover:underline">Manage →</Link>
              </div>
              {recentLeaves.length === 0 ? (
                <p className="text-sm text-slate-400 py-10 text-center">No leave requests submitted yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentLeaves.map((l) => (
                    <div key={l._id} className="py-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold">{l.leaveType || "Leave"} · {l.days} day{l.days === 1 ? "" : "s"}</p>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">{l.fromDate} → {l.toDate}</p>
                      </div>
                      <StatusBadge status={l.status}/>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Upcoming Company Holidays</h2>
                <Link to="/employee/holidays" className="text-xs font-semibold text-sky-600 hover:underline">Calendar →</Link>
              </div>
              {holidays.length === 0 ? (
                <p className="text-sm text-slate-400 py-10 text-center">No upcoming holidays configured.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {holidays.map((h) => (
                    <div key={h._id} className="py-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold">{h.name}</p>
                        {h.isOptional && <span className="text-[11px] font-semibold text-amber-600">Optional</span>}
                      </div>
                      <span className="text-xs font-mono font-bold px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {h.date}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {/* Salary Slips */}
        {activeSection === "salary" && (
          <Card className="p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Released Salary Slips</h2>
                <p className="text-xs text-slate-500 mt-0.5">Recent payslips available for download</p>
              </div>
              <Link to="/employee/slips" className="text-xs font-semibold text-sky-600 hover:underline">All slips →</Link>
            </div>
            {recentSlips.length === 0 ? (
              <p className="text-sm text-slate-400 py-10 text-center">No salary slips released yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {recentSlips.map((s) => (
                  <div key={s._id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                    <p className="text-xs font-bold uppercase text-slate-500">{s.month}</p>
                    <p className="text-2xl font-bold tabular-nums text-emerald-600 mt-2">{formatINR(s.netPayPaise || 0)}</p>
                    <p className="text-xs text-slate-400 mt-2">
                      {s.paymentDate ? `Paid ${s.paymentDate}` : s.paymentStatus || "PAID"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {/* Updates & Support */}
        {activeSection === "updates" && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Announcements</h2>
                <Link to="/announcements" className="text-xs font-semibold text-sky-600 hover:underline">View all →</Link>
              </div>
              {announcements.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">No active announcements.</p>
              ) : (
                <div className="space-y-3">
                  {announcements.map((a) => (
                    <div key={a._id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold">{a.title}</p>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 shrink-0">
                          {a.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{a.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Support Tickets &amp; Policies</h2>
                <Link to="/tickets" className="text-xs font-semibold text-sky-600 hover:underline">Raise ticket →</Link>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40">
                  <p className="text-xl font-bold text-rose-600">{tickets.open ?? 0}</p>
                  <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">Open</p>
                </div>
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40">
                  <p className="text-xl font-bold text-amber-600">{tickets.inProgress ?? 0}</p>
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">In Progress</p>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
                  <p className="text-xl font-bold text-emerald-600">{tickets.resolved ?? 0}</p>
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Resolved</p>
                </div>
              </div>
              {recentTickets.length > 0 && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentTickets.map((t) => (
                    <div key={t._id} className="py-3 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold truncate">{t.ticketNumber}: {t.title}</span>
                      <span className="font-bold uppercase text-[10px] text-slate-500 shrink-0">{t.status}</span>
                    </div>
                  ))}
                </div>
              )}
              <Link to="/policies" className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline pt-1">
                <ScrollText className="w-3.5 h-3.5"/> Browse {data?.activePoliciesCount ?? 0} Company Policies →
              </Link>
            </Card>
          </div>
        )}
      </div>
    );
}
