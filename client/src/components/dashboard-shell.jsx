import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, UserPlus, Users, CalendarCheck, Calculator, Landmark, BarChart3, ShieldCheck, Settings, Bell, Moon, Sun, LogOut, Mail, KeyRound, Menu, X, CalendarDays, CalendarPlus, FileText, ClipboardList, Cake, Sparkles } from "lucide-react";
import { useTheme, useToast } from "./providers";
import { Button, Input, Label, Modal } from "./ui/primitives";
import { getTodayDate } from "../lib/utils";
const NAV_ITEMS = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, roles: ["ADMIN", "HR", "ACCOUNTS"] },
    { label: "Onboarding Queue", href: "/onboarding", icon: UserPlus, roles: ["ADMIN", "HR"] },
    { label: "Employees", href: "/employees", icon: Users, roles: ["ADMIN", "HR"] },
    { label: "Attendance & Leaves", href: "/attendance", icon: CalendarCheck, roles: ["ADMIN", "HR"] },
    { label: "BDM Attendance Report", href: "/bdm-report", icon: ClipboardList, roles: ["ADMIN"] },
    { label: "Payroll Run", href: "/payroll", icon: Calculator, roles: ["ADMIN", "HR"] },
    { label: "Payouts & Bank Info", href: "/accounts", icon: Landmark, roles: ["ADMIN", "ACCOUNTS"] },
    { label: "Reports", href: "/reports", icon: BarChart3, roles: ["ADMIN", "HR", "ACCOUNTS"] },
    { label: "Audit Logs", href: "/audit-logs", icon: ShieldCheck, roles: ["ADMIN"] },
    { label: "Settings", href: "/settings", icon: Settings, roles: ["ADMIN"] },
    { label: "BDM & Attendance", href: "/employee", icon: CalendarCheck, roles: ["EMPLOYEE"] },
    { label: "Advance Leave", href: "/employee/leaves", icon: CalendarPlus, roles: ["EMPLOYEE"] },
    { label: "Holiday Calendar", href: "/employee/holidays", icon: CalendarDays, roles: ["EMPLOYEE"] },
    { label: "Salary Slips", href: "/employee/slips", icon: FileText, roles: ["EMPLOYEE"] },
];
export function DashboardShell() {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const qc = useQueryClient();
    const { theme, toggleTheme } = useTheme();
    const { toast } = useToast();
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const [mailOpen, setMailOpen] = useState(false);
    const [pwdOpen, setPwdOpen] = useState(false);
    const [bdayPopupOpen, setBdayPopupOpen] = useState(false);
    const [currPwd, setCurrPwd] = useState("");
    const [newPwd, setNewPwd] = useState("");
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
        refetchInterval: 60_000,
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
    const visibleNav = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));
    const currentNav = visibleNav.find((item) => pathname === item.href || pathname.startsWith(item.href + "/"));
    async function handleLogout() {
        document.documentElement.classList.remove("birthday-theme");
        if (user?.userId) {
            sessionStorage.removeItem(`cm_bday_closed_${user.userId}_${getTodayDate()}`);
        }
        await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
        qc.clear();
        navigate("/login");
    }
    async function markNotificationsRead() {
        await fetch("/api/notifications", { method: "PATCH", credentials: "include" });
        qc.invalidateQueries({ queryKey: ["notifications"] });
    }
    async function handleChangePassword(e) {
        e.preventDefault();
        const res = await fetch("/api/auth/change-password", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ currentPassword: currPwd, newPassword: newPwd }),
        });
        const data = await res.json();
        if (!res.ok) {
            toast(data.error || "Failed to change password", "error");
            return;
        }
        toast("Password updated successfully", "success");
        setPwdOpen(false);
        setCurrPwd("");
        setNewPwd("");
    }
    return (<div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120]">
      {sidebarOpen && (<div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)}/>)}

      <aside className={`birthday-sidebar fixed inset-y-0 left-0 z-50 w-64 bg-[#0F172A] border-r border-slate-800/80 text-slate-100 flex flex-col transition-transform duration-200 lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800/80">
          <Link to={user?.role === "EMPLOYEE" ? "/employee" : "/dashboard"} className="flex flex-col gap-1.5">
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
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (<Link key={item.href} to={item.href} onClick={() => setSidebarOpen(false)} className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${active
                    ? (isBirthdayToday ? "birthday-nav-active shadow-xs" : "bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-400/30 shadow-xs")
                    : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"}`}>
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-sky-400" : ""}`}/>
                {item.label}
              </Link>);
        })}
        </nav>

        {user && (<div className="p-4 border-t border-slate-800">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-full bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 font-bold text-sm">
                {user.name?.charAt(0) || "U"}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">{user.name}</p>
                <p className="text-xs text-indigo-300 font-semibold">{user.role}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setPwdOpen(true)} className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300">
                <KeyRound className="w-3.5 h-3.5"/> Password
              </button>
              <button onClick={handleLogout} className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/80 text-xs text-slate-300 hover:text-white transition-colors">
                <LogOut className="w-3.5 h-3.5"/> Sign Out
              </button>
            </div>
          </div>)}
      </aside>

      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 min-h-screen">
        <header className="birthday-topbar sticky top-0 z-30 h-16 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-4 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
              <Menu className="w-5 h-5"/>
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <h1 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {currentNav?.label || "CorporateMart"}
              </h1>
            </div>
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

            <button onClick={toggleTheme} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300">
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

              {notifOpen && (<div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-3 z-50">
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

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
          <div key={pathname} className="animate-page">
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
                  <div className="mt-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg" dangerouslySetInnerHTML={{ __html: m.html }}/>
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

      <Modal open={pwdOpen} onClose={() => setPwdOpen(false)} title="Change Password">
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <Label required>Current Password</Label>
            <Input type="password" value={currPwd} onChange={(e) => setCurrPwd(e.target.value)} required/>
          </div>
          <div>
            <Label required>New Password (min 6 chars)</Label>
            <Input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} minLength={6} required/>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPwdOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Update Password</Button>
          </div>
        </form>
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
    </div>);
}
