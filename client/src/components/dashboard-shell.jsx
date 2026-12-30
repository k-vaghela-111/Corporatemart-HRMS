import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, UserPlus, Users, CalendarCheck, Calculator, Landmark, BarChart3, ShieldCheck, Settings, Bell, Moon, Sun, LogOut, Mail, Menu, X, CalendarDays, CalendarPlus, FileText, ClipboardList, Cake, Sparkles, UserCircle, Megaphone, Briefcase, PhoneCall, Video, ScrollText, LifeBuoy, RefreshCw, MapPin } from "lucide-react";
import { BRANCH_OPTIONS, useBranch, useTheme, useToast } from "./providers";
import { Button, Modal } from "./ui/primitives";
import { getTodayDate } from "../lib/utils";
const NAV_ITEMS = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, roles: ["ADMIN", "HR", "ACCOUNTS"] },
    { label: "Dashboard", href: "/employee/dashboard", icon: LayoutDashboard, roles: ["EMPLOYEE"] },
    { label: "Calls", href: "/calls", icon: PhoneCall, roles: ["ADMIN"] },
    { label: "Leads", href: "/leads", icon: Briefcase, roles: ["ADMIN", "HR"] },
    { label: "Interviews", href: "/interviews", icon: Video, roles: ["ADMIN", "HR"] },
    { label: "Onboarding Queue", href: "/onboarding", icon: UserPlus, roles: ["ADMIN", "HR"] },
    { label: "Employees", href: "/employees", icon: Users, roles: ["ADMIN", "HR"] },
    { label: "Attendance", href: "/attendance", icon: CalendarCheck, roles: ["ADMIN", "HR"] },
    { label: "Leave Requests", href: "/leave-requests", icon: CalendarPlus, roles: ["HR"] },
    { label: "Holidays", href: "/holidays", icon: CalendarDays, roles: ["ADMIN", "HR"] },
    { label: "Payroll Run", href: "/payroll", icon: Calculator, roles: ["HR"] },
    { label: "Payouts & Bank Info", href: "/accounts", icon: Landmark, roles: ["ACCOUNTS"] },
    { label: "Reports", href: "/reports", icon: BarChart3, roles: ["ADMIN", "HR", "ACCOUNTS"] },
    { label: "Announcements", href: "/announcements", icon: Megaphone, roles: ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"] },
    { label: "Policies", href: "/policies", icon: ScrollText, roles: ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"] },
    { label: "Raise Ticket", href: "/tickets", icon: LifeBuoy, roles: ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"] },
    { label: "Audit Logs", href: "/audit-logs", icon: ShieldCheck, roles: ["ADMIN"] },
    { label: "Settings", href: "/settings", icon: Settings, roles: ["ADMIN"] },
    { label: "BDM & Attendance", href: "/employee", icon: CalendarCheck, roles: ["EMPLOYEE"] },
    { label: "Advance Leave", href: "/employee/leaves", icon: CalendarPlus, roles: ["EMPLOYEE"] },
    { label: "Holiday Calendar", href: "/employee/holidays", icon: CalendarDays, roles: ["EMPLOYEE"] },
    { label: "Salary Slips", href: "/employee/slips", icon: FileText, roles: ["EMPLOYEE"] },
    { label: "My Profile", href: "/profile", icon: UserCircle, roles: ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"] },
];
export function DashboardShell() {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const qc = useQueryClient();
    const { theme, toggleTheme } = useTheme();
    const { branch, setBranch } = useBranch();
    const { toast } = useToast();
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const [mailOpen, setMailOpen] = useState(false);
    const [bdayPopupOpen, setBdayPopupOpen] = useState(false);
    const [refreshingAll, setRefreshingAll] = useState(false);
    async function handleGlobalRefresh() {
        if (refreshingAll)
            return;
        setRefreshingAll(true);
        try {
            await qc.invalidateQueries({ refetchType: "active" });
            toast("Refreshed latest data", "success");
        }
        catch {
            toast("Failed to refresh data", "error");
        }
        finally {
            setTimeout(() => setRefreshingAll(false), 400);
        }
    }
    const { data: meData } = useQuery({
        queryKey: ["auth-me"],
        queryFn: async () => {
            const r = await fetch("/api/auth/me", { credentials: "include" });
            if (!r.ok)
                throw new Error("Unauthenticated");
            return r.json();
        },
    });
    const user = meData?.user;
    const showBranchSwitcher = Boolean(user && ["ADMIN", "HR", "ACCOUNTS"].includes(user.role));
    const isBirthdayToday = Boolean(user?.isBirthdayToday);
    useEffect(() => {
        const root = document.documentElement;
        if (isBirthdayToday) {
            root.classList.add("birthday-theme");
            if (user?.userId) {
                const key = `cm_bday_closed_${user.userId}_${getTodayDate()}`;
                if (sessionStorage.getItem(key) !== "1") {
                    setBdayPopupOpen(true);
                }
            }
        }
        else {
            root.classList.remove("birthday-theme");
            setBdayPopupOpen(false);
        }
        return () => {
            root.classList.remove("birthday-theme");
        };
    }, [isBirthdayToday, user?.userId]);
    function closeBirthdayPopup() {
        setBdayPopupOpen(false);
        if (user?.userId) {
            sessionStorage.setItem(`cm_bday_closed_${user.userId}_${getTodayDate()}`, "1");
        }
    }
    const { data: notifData } = useQuery({
        queryKey: ["notifications"],
        queryFn: async () => {
            const r = await fetch("/api/notifications", { credentials: "include" });
            if (!r.ok)
                return { notifications: [], unreadCount: 0 };
            return r.json();
        },
        enabled: Boolean(user),
        staleTime: 120_000,
        refetchInterval: 180_000,
        refetchIntervalInBackground: false,
    });
    const { data: devMailsData, refetch: refetchDevMails } = useQuery({
        queryKey: ["dev-emails"],
        queryFn: async () => {
            const r = await fetch("/api/dev-emails", { credentials: "include" });
            if (!r.ok)
                return { emails: [] };
            return r.json();
        },
        enabled: mailOpen,
    });
    const { data: activePopupsData } = useQuery({
        queryKey: ["active-popups"],
        queryFn: async () => {
            const r = await fetch("/api/popups/active", { credentials: "include" });
            if (!r.ok)
                return { announcements: [], teamBirthdays: [] };
            return r.json();
        },
        enabled: Boolean(user),
        staleTime: 120_000,
        refetchInterval: 180_000,
        refetchIntervalInBackground: false,
    });
    const [teamBdayClosed, setTeamBdayClosed] = useState(false);
    const popupDate = activePopupsData?.date || getTodayDate();
    const teamBirthdays = activePopupsData?.teamBirthdays || [];
    const activeAnnouncements = activePopupsData?.announcements || [];
    const showTeamBdayPopup = Boolean(
        user &&
        !bdayPopupOpen &&
        teamBirthdays.length > 0 &&
        !teamBdayClosed &&
        typeof window !== "undefined" &&
        sessionStorage.getItem(`cm_team_bday_${user.userId}_${popupDate}`) !== "1"
    );
    const currentAnnouncement = !bdayPopupOpen && !showTeamBdayPopup && activeAnnouncements.length > 0
        ? activeAnnouncements[0]
        : null;
    function closeTeamBirthdayPopup() {
        setTeamBdayClosed(true);
        if (user?.userId) {
            sessionStorage.setItem(`cm_team_bday_${user.userId}_${popupDate}`, "1");
        }
    }
    async function dismissAnnouncement(id) {
        qc.setQueryData(["active-popups"], (old) => {
            if (!old)
                return old;
            return {
                ...old,
                announcements: (old.announcements || []).filter((a) => a._id !== id),
            };
        });
        await fetch(`/api/popups/${id}/dismiss`, { method: "POST", credentials: "include" }).catch(() => null);
    }
    const visibleNav = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));
    const currentNav = visibleNav.find((item) => pathname === item.href || (item.href !== "/employee" && pathname.startsWith(item.href + "/")));
    async function handleLogout() {
        document.documentElement.classList.remove("birthday-theme");
        if (user?.userId) {
            sessionStorage.removeItem(`cm_bday_closed_${user.userId}_${getTodayDate()}`);
            sessionStorage.removeItem(`cm_team_bday_${user.userId}_${popupDate}`);
        }
        await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
        qc.clear();
        navigate("/login");
    }
    async function markNotificationsRead() {
        await fetch("/api/notifications", { method: "PATCH", credentials: "include" });
        qc.invalidateQueries({ queryKey: ["notifications"] });
    }
    return (<div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120]">
      {sidebarOpen && (<div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)}/>)}

      <aside className={`birthday-sidebar fixed inset-y-0 left-0 z-50 w-64 bg-[#0F172A] border-r border-slate-800/80 text-slate-100 flex flex-col transition-transform duration-200 lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800/80">
          <Link to={user?.role === "EMPLOYEE" ? "/employee/dashboard" : "/dashboard"} className="flex flex-col gap-1.5">
            <img src="/corporate-mart-logo.png" alt="CorporateMart" className="h-7 w-auto object-contain object-left"/>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-400/90">
              HR &amp; Payroll Suite
            </p>
          </Link>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400 hover:text-white">
            <X className="w-5 h-5"/>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== "/employee" && pathname.startsWith(item.href + "/"));
            return (<Link key={item.href} to={item.href} onClick={() => setSidebarOpen(false)} className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${active
                    ? (isBirthdayToday ? "birthday-nav-active shadow-xs" : "bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-400/30 shadow-xs")
                    : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"}`}>
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-sky-400" : ""}`}/>
                {item.label}
              </Link>);
        })}
        </nav>

        {user && (<div className="p-4 border-t border-slate-800">
            <Link to="/profile" onClick={() => setSidebarOpen(false)} className="flex items-center gap-3 mb-3 p-1.5 -mx-1.5 rounded-xl hover:bg-slate-800/70 transition-colors">
              {user.profilePhotoUrl ? (
                <img
                  src={user.profilePhotoUrl}
                  alt={user.name}
                  className="w-11 h-11 rounded-xl object-cover object-top border border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 font-bold text-base shrink-0">
                  {user.name?.charAt(0) || "U"}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">{user.name}</p>
                <p className="text-xs text-indigo-300 font-semibold">{user.role} &middot; Profile</p>
              </div>
            </Link>
            <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-sm shadow-rose-950/30 transition-colors cursor-pointer">
              <LogOut className="w-3.5 h-3.5"/> Sign Out
            </button>
          </div>)}
      </aside>

      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 min-h-screen">
        <header className="birthday-topbar sticky top-0 z-30 h-16 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-3 sm:px-4 lg:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 -ml-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0" aria-label="Open menu">
              <Menu className="w-5 h-5"/>
            </button>
            <div className={`items-center gap-2 min-w-0 ${showBranchSwitcher ? "hidden md:flex" : "flex"}`}>
              <h1 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 truncate">
                {currentNav?.label || "CorporateMart"}
              </h1>
            </div>
            {showBranchSwitcher && (
              <div
                role="tablist"
                aria-label="Select office branch"
                className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 shrink-0"
              >
                <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 ml-1.5 mr-0.5 shrink-0 hidden sm:block"/>
                {BRANCH_OPTIONS.map((opt) => {
                  const active = branch === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setBranch(opt.value)}
                      className={`px-2.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${active
                        ? "bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs ring-1 ring-slate-200/80 dark:ring-slate-700"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isBirthdayToday && (<button type="button" onClick={() => setBdayPopupOpen(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-300/80 bg-amber-50/90 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-200 text-xs font-semibold shadow-2xs hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors cursor-pointer">
                <Cake className="w-3.5 h-3.5 text-rose-500 dark:text-amber-400"/>
                <span className="hidden sm:inline">Happy Birthday, {user?.name?.split(" ")[0]}</span>
              </button>)}
            {user?.role === "HR" && (<button onClick={() => {
                setMailOpen(true);
                refetchDevMails();
            }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                <Mail className="w-3.5 h-3.5 text-sky-600"/>
                <span className="hidden sm:inline">Sent Emails</span>
              </button>)}

            <button
              type="button"
              onClick={handleGlobalRefresh}
              disabled={refreshingAll}
              title="Refresh all data"
              aria-label="Refresh all data"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-sky-600 dark:text-sky-400 ${refreshingAll ? "animate-spin" : ""}`}/>
              <span className="hidden sm:inline">{refreshingAll ? "Refreshing..." : "Refresh"}</span>
            </button>

            <button onClick={toggleTheme} title="Toggle theme" aria-label="Toggle theme" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer">
              {theme === "dark" ? <Sun className="w-4 h-4"/> : <Moon className="w-4 h-4"/>}
            </button>

            <div className="relative">
              <button onClick={() => {
            setNotifOpen((p) => !p);
            if (!notifOpen && notifData?.unreadCount > 0) {
                markNotificationsRead();
            }
        }} className="relative p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300">
                <Bell className="w-4 h-4"/>
                {(notifData?.unreadCount || 0) > 0 && (<span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500"/>)}
              </button>

              {notifOpen && (<div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-80 max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase text-slate-500">
                      Notifications
                    </span>
                    <button onClick={() => setNotifOpen(false)} className="text-xs text-indigo-600 hover:underline">
                      Close
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-2">
                    {notifData?.notifications?.length ? (notifData.notifications.map((n) => (<div key={n._id} onClick={() => {
                    setNotifOpen(false);
                    if (n.link)
                        navigate(n.link);
                }} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                            <p className="text-xs font-semibold">{n.title}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {n.message}
                            </p>
                          </div>))) : (<p className="text-xs text-slate-400 py-4 text-center">
                        No notifications yet
                      </p>)}
                  </div>
                </div>)}
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 lg:p-6 xl:p-8 max-w-[1440px] 2xl:max-w-[1600px] w-full mx-auto min-w-0">
          <div key={pathname} className="animate-page min-w-0">
            <Outlet />
          </div>
        </main>
      </div>

      <Modal open={mailOpen} onClose={() => setMailOpen(false)} title="Sent Emails Outbox (Dev Driver)" maxWidth="max-w-2xl">
        <div className="space-y-3">
          {devMailsData?.emails?.length ? (devMailsData.emails.map((m) => (<div key={m.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{m.subject}</span>
                    <span className="text-xs text-slate-400">
                      {new Date(m.sentAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-0.5">
                    To: {m.to}
                  </p>
                  <iframe
                    title={m.subject || "Email preview"}
                    sandbox=""
                    srcDoc={m.html || ""}
                    className="mt-2 w-full h-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
                  />
                  {m.attachments && m.attachments.length > 0 && (<div className="mt-2 flex flex-wrap gap-2">
                      {m.attachments.map((att) => (<a key={att} href={`/api/dev-emails/attachment/${encodeURIComponent(att)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-lg hover:underline">
                          Open Attachment: {att}
                        </a>))}
                    </div>)}
                </div>))) : (<p className="text-sm text-slate-500 text-center py-8">
              No dev emails dispatched yet.
            </p>)}
        </div>
      </Modal>

      {bdayPopupOpen && isBirthdayToday && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm overflow-y-auto"
          onClick={(e) => {
              if (e.target === e.currentTarget)
                  closeBirthdayPopup();
          }}
        >
          <div className="relative w-full max-w-lg my-auto rounded-3xl overflow-hidden border border-amber-200/80 dark:border-amber-500/30 bg-white dark:bg-slate-900 shadow-2xl">
            <button
              type="button"
              onClick={closeBirthdayPopup}
              aria-label="Close birthday greeting"
              title="Close"
              className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-white/20 hover:bg-white/35 text-white flex items-center justify-center transition-colors cursor-pointer ring-1 ring-white/30"
            >
              <X className="w-5 h-5"/>
            </button>

            <div className="relative overflow-hidden bg-gradient-to-br from-amber-500 via-rose-500 to-indigo-600 px-8 pt-9 pb-8 text-center text-white">
              <div className="pointer-events-none absolute -top-10 -left-10 w-36 h-36 rounded-full bg-white/15 blur-2xl"/>
              <div className="pointer-events-none absolute -bottom-10 -right-10 w-40 h-40 rounded-full bg-amber-300/25 blur-2xl"/>
              <img src="/corporate-mart-logo.png" alt={user?.companyName || "CorporateMart"} className="relative h-6 w-auto mx-auto mb-5 opacity-95 object-contain"/>
              <div className="relative inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur-xs mb-3.5 shadow-lg">
                <Cake className="w-7 h-7 text-white"/>
              </div>
              <div className="relative flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-amber-100 mb-1.5">
                <Sparkles className="w-3.5 h-3.5"/> Birthday Wishes <Sparkles className="w-3.5 h-3.5"/>
              </div>
              <h2 className="relative text-2xl sm:text-[26px] font-extrabold tracking-tight leading-tight">
                Happy Birthday, {user?.name}!
              </h2>
            </div>

            <div className="p-7 text-center space-y-5">
              <div className="rounded-2xl bg-amber-50/70 dark:bg-slate-800/60 border border-amber-200/70 dark:border-slate-700/80 px-5 py-4">
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  Warmest wishes from everyone at{" "}
                  <strong className="text-slate-900 dark:text-white">{user?.companyName || "CorporateMart"}</strong>!
                  May the year ahead bring you great health, happiness, and success. Thank you for being an invaluable part of our team.
                </p>
              </div>
              <Button
                type="button"
                onClick={closeBirthdayPopup}
                className="w-full h-11 bg-gradient-to-r from-amber-500 via-rose-500 to-indigo-600 hover:opacity-95 text-white border-0 shadow-md shadow-rose-500/20"
              >
                Thank You &amp; Continue
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showTeamBdayPopup && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[115] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm overflow-y-auto"
          onClick={(e) => {
              if (e.target === e.currentTarget)
                  closeTeamBirthdayPopup();
          }}
        >
          <div className="relative w-full max-w-lg my-auto rounded-3xl overflow-hidden border border-pink-200/80 dark:border-pink-500/30 bg-white dark:bg-slate-900 shadow-2xl">
            <button
              type="button"
              onClick={closeTeamBirthdayPopup}
              aria-label="Close team birthday alert"
              title="Close"
              className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-white/20 hover:bg-white/35 text-white flex items-center justify-center transition-colors cursor-pointer ring-1 ring-white/30"
            >
              <X className="w-5 h-5"/>
            </button>
            <div className="bg-gradient-to-br from-pink-500 via-rose-500 to-amber-500 px-7 pt-8 pb-6 text-center text-white">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white/20 ring-1 ring-white/30 mb-3">
                <Cake className="w-6 h-6 text-white"/>
              </div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-100">Team Birthday Today</p>
              <h2 className="text-2xl font-extrabold mt-1">
                {teamBirthdays.length === 1 ? `Happy Birthday, ${teamBirthdays[0].name}!` : "Birthday Celebrations Today!"}
              </h2>
            </div>
            <div className="p-6 space-y-4">
              <div className="space-y-2.5 max-h-60 overflow-y-auto">
                {teamBirthdays.map((b) => (
                  <div key={b.id} className="flex items-center gap-3 p-3 rounded-2xl bg-pink-50/70 dark:bg-slate-800/70 border border-pink-200/70 dark:border-slate-700">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-500 to-amber-500 text-white font-bold flex items-center justify-center shrink-0">
                      {b.name?.charAt(0)?.toUpperCase() || "B"}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{b.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{b.subtitle}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-center text-slate-600 dark:text-slate-300">
                Today is {teamBirthdays.map((b) => b.name).join(" & ")}&apos;s birthday! Don&apos;t forget to send your warm wishes.
              </p>
              <Button type="button" onClick={closeTeamBirthdayPopup} className="w-full h-10 bg-gradient-to-r from-pink-500 to-amber-500 text-white border-0">
                Got It
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {currentAnnouncement && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm overflow-y-auto"
          onClick={(e) => {
              if (e.target === e.currentTarget)
                  dismissAnnouncement(currentAnnouncement._id);
          }}
        >
          <div className="relative w-full max-w-lg my-auto rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl">
            <button
              type="button"
              onClick={() => dismissAnnouncement(currentAnnouncement._id)}
              aria-label="Close announcement"
              title="Close"
              className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-white/20 hover:bg-white/35 text-white flex items-center justify-center transition-colors cursor-pointer ring-1 ring-white/30"
            >
              <X className="w-5 h-5"/>
            </button>
            <div className={`px-7 pt-8 pb-6 text-center text-white ${
                currentAnnouncement.category === "NEW_JOINER"
                    ? "bg-gradient-to-br from-sky-600 via-indigo-600 to-violet-600"
                    : currentAnnouncement.category === "URGENT"
                        ? "bg-gradient-to-br from-rose-600 via-red-600 to-orange-500"
                        : currentAnnouncement.category === "PICNIC"
                            ? "bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-600"
                            : "bg-gradient-to-br from-sky-600 via-blue-600 to-indigo-700"
            }`}>
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white/20 ring-1 ring-white/30 mb-3">
                {currentAnnouncement.category === "NEW_JOINER" ? <UserPlus className="w-6 h-6 text-white"/> : <Megaphone className="w-6 h-6 text-white"/>}
              </div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-sky-100">
                {currentAnnouncement.category === "NEW_JOINER"
                    ? "New Team Member"
                    : currentAnnouncement.category.replace("_", " ")}
              </p>
              <h2 className="text-2xl font-extrabold mt-1 leading-tight">{currentAnnouncement.title}</h2>
              {currentAnnouncement.eventDate && (
                <p className="text-xs text-white/90 mt-1.5 font-medium">{currentAnnouncement.eventDate}</p>
              )}
            </div>
            <div className="p-6 space-y-4">
              {currentAnnouncement.category === "NEW_JOINER" && currentAnnouncement.meta?.designation && (
                <div className="rounded-2xl bg-sky-50 dark:bg-slate-800/70 border border-sky-200/70 dark:border-slate-700 px-4 py-3 text-center">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Role &amp; Department</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {currentAnnouncement.meta.designation} &middot; {currentAnnouncement.meta.department}
                  </p>
                </div>
              )}
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line text-center">
                {currentAnnouncement.message}
              </p>
              <Button
                type="button"
                onClick={() => dismissAnnouncement(currentAnnouncement._id)}
                className="w-full h-10"
              >
                {currentAnnouncement.category === "NEW_JOINER" ? "Welcome to the Team!" : "Acknowledge & Close"}
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>);
}
