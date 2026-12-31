import React, { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, AlertTriangle, Calendar, Clock, FileSpreadsheet, Megaphone, PartyPopper, Power, Send, Sparkles, Trash2, Trees, UserPlus, Users, Utensils } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Select, StatusBadge, Textarea } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";
import { EMPTY_ARRAY, getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

const PAGE_SIZE = 10;

function formatDateTimeSafe(iso) {
    if (!iso)
        return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

const CATEGORIES = [
    { value: "DINNER", label: "Team Dinner" },
    { value: "PICNIC", label: "Picnic / Outing" },
    { value: "MEETING", label: "Meeting / Townhall" },
    { value: "CELEBRATION", label: "Celebration / Event" },
    { value: "URGENT", label: "Urgent Notice" },
    { value: "GENERAL", label: "General Announcement" },
];

const ALL_ROLES = [
    { value: "EMPLOYEE", label: "Employees" },
    { value: "HR", label: "HR" },
    { value: "ACCOUNTS", label: "Accounts" },
    { value: "ADMIN", label: "Admin" },
];

const CATEGORY_THEME = {
    PICNIC: {
        label: "Picnic & Outing",
        icon: Trees,
        bar: "from-emerald-500 via-teal-500 to-sky-500",
        badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
        iconBox: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
        callout: "bg-emerald-50/60 border-emerald-200/70 dark:bg-emerald-950/20 dark:border-emerald-800/50",
    },
    DINNER: {
        label: "Team Dinner",
        icon: Utensils,
        bar: "from-amber-500 via-orange-500 to-rose-500",
        badge: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
        iconBox: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
        callout: "bg-amber-50/60 border-amber-200/70 dark:bg-amber-950/20 dark:border-amber-800/50",
    },
    CELEBRATION: {
        label: "Celebration",
        icon: PartyPopper,
        bar: "from-pink-500 via-rose-500 to-violet-500",
        badge: "bg-pink-100 text-pink-800 dark:bg-pink-950/70 dark:text-pink-300",
        iconBox: "bg-pink-500/15 text-pink-600 dark:text-pink-300",
        callout: "bg-pink-50/60 border-pink-200/70 dark:bg-pink-950/20 dark:border-pink-800/50",
    },
    NEW_JOINER: {
        label: "New Team Member",
        icon: UserPlus,
        bar: "from-sky-500 via-indigo-500 to-violet-500",
        badge: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300",
        iconBox: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
        callout: "bg-indigo-50/60 border-indigo-200/70 dark:bg-indigo-950/20 dark:border-indigo-800/50",
    },
    MEETING: {
        label: "Meeting / Townhall",
        icon: Users,
        bar: "from-blue-500 via-sky-500 to-cyan-500",
        badge: "bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300",
        iconBox: "bg-blue-500/15 text-blue-600 dark:text-blue-300",
        callout: "bg-blue-50/60 border-blue-200/70 dark:bg-blue-950/20 dark:border-blue-800/50",
    },
    URGENT: {
        label: "Urgent Notice",
        icon: AlertTriangle,
        bar: "from-rose-600 via-red-500 to-orange-500",
        badge: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
        iconBox: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
        callout: "bg-rose-50/60 border-rose-200/70 dark:bg-rose-950/20 dark:border-rose-800/50",
    },
    GENERAL: {
        label: "Announcement",
        icon: Megaphone,
        bar: "from-sky-500 via-blue-600 to-indigo-600",
        badge: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
        iconBox: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
        callout: "bg-slate-50 border-slate-200/80 dark:bg-slate-800/50 dark:border-slate-700/70",
    },
};

export default function AnnouncementsPage() {
    const qc = useQueryClient();
    const { toast } = useToast();

    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const isAdmin = meData?.user?.role === "ADMIN";

    const [title, setTitle] = useState("");
    const [category, setCategory] = useState("DINNER");
    const [eventFromDate, setEventFromDate] = useState(getTodayDate());
    const [eventToDate, setEventToDate] = useState(getTodayDate());
    const [eventStartTime, setEventStartTime] = useState("");
    const [eventEndTime, setEventEndTime] = useState("");
    const [message, setMessage] = useState("");
    const [targetRoles, setTargetRoles] = useState(["EMPLOYEE", "HR", "ACCOUNTS", "ADMIN"]);
    const [expiresInDays, setExpiresInDays] = useState(3);
    const [submitting, setSubmitting] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [togglingIds, setTogglingIds] = useState(() => new Set());
    const [catFilter, setCatFilter] = useState("ALL");
    const [page, setPage] = useState(1);
    const submittingRef = useRef(false);
    const deletingRef = useRef(false);
    const togglingRef = useRef(new Set());

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["admin-announcements"],
        queryFn: ({ signal }) => apiJson("/api/popups", { signal }),
    });

    const announcements = data?.announcements || EMPTY_ARRAY;
    const filteredAnnouncements = useMemo(() => (catFilter === "ALL"
        ? announcements
        : announcements.filter((a) => a.category === catFilter)), [announcements, catFilter]);
    const totalPages = Math.max(1, Math.ceil(filteredAnnouncements.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedAnnouncements = filteredAnnouncements.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    function toggleRole(role) {
        setTargetRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));
    }

    async function handleCreate(e) {
        e.preventDefault();
        if (submittingRef.current || submitting)
            return;
        if (targetRoles.length === 0) {
            toast("Select at least one target role", "error");
            return;
        }
        if (eventFromDate && eventToDate && eventToDate < eventFromDate) {
            toast("To Date cannot be earlier than From Date", "error");
            return;
        }
        if (eventStartTime && eventEndTime && (!eventFromDate || !eventToDate || eventFromDate === eventToDate) && eventEndTime < eventStartTime) {
            toast("End Time cannot be earlier than Start Time", "error");
            return;
        }
        const parsedDays = Number(expiresInDays);
        if (!Number.isFinite(parsedDays) || parsedDays < 0 || parsedDays > 90) {
            toast("Popup auto-expire days must be between 0 and 90", "error");
            return;
        }
        submittingRef.current = true;
        setSubmitting(true);
        try {
            const res = await fetch("/api/popups", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    title,
                    category,
                    eventFromDate,
                    eventToDate,
                    eventStartTime,
                    eventEndTime,
                    message,
                    targetRoles,
                    expiresInDays: Math.floor(parsedDays),
                }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to publish popup announcement", "error");
                return;
            }
            toast("Popup announcement published to selected portals!", "success");
            setTitle("");
            setEventStartTime("");
            setEventEndTime("");
            setMessage("");
            qc.invalidateQueries({ queryKey: ["admin-announcements"] });
            qc.invalidateQueries({ queryKey: ["active-popups"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to publish popup announcement", "error");
        }
        finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }

    async function toggleActive(item) {
        const id = item._id;
        if (togglingRef.current.has(id))
            return;
        togglingRef.current.add(id);
        setTogglingIds(new Set(togglingRef.current));
        try {
            const res = await fetch(`/api/popups/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ isActive: !item.isActive }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update popup status", "error");
                return;
            }
            toast(item.isActive ? "Popup paused" : "Popup activated", "info");
            qc.invalidateQueries({ queryKey: ["admin-announcements"] });
            qc.invalidateQueries({ queryKey: ["active-popups"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to update popup status", "error");
        }
        finally {
            togglingRef.current.delete(id);
            setTogglingIds(new Set(togglingRef.current));
        }
    }

    async function deletePopup(id) {
        if (deletingRef.current || deleting)
            return;
        deletingRef.current = true;
        setDeleting(true);
        try {
            const res = await fetch(`/api/popups/${id}`, {
                method: "DELETE",
                credentials: "include",
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to delete popup", "error");
                return;
            }
            toast("Popup removed", "info");
            setConfirmDelete(null);
            qc.invalidateQueries({ queryKey: ["admin-announcements"] });
            qc.invalidateQueries({ queryKey: ["active-popups"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to delete popup", "error");
        }
        finally {
            deletingRef.current = false;
            setDeleting(false);
        }
    }

    return (
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-2xl border border-sky-200/70 dark:border-sky-800/60 bg-gradient-to-r from-sky-50 via-indigo-50/70 to-amber-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/40 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-sky-600 text-white flex items-center justify-center shadow-md shadow-sky-600/20 shrink-0">
                <Sparkles className="w-5 h-5"/>
              </div>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {isAdmin ? "Announcements & Screen Popups" : "Company Announcements"}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  {isAdmin
                    ? "Broadcast instant screen popups for dinners, picnics, meetings, or company notices across Employee, HR, Accounts, and Admin portals."
                    : "Stay updated with upcoming team events, picnics, dinners, new joiners, and official updates."}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isAdmin && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!filteredAnnouncements.length}
                  onClick={() => exportToExcel("announcements.xlsx", "Announcements", [
                      { header: "Title", key: "title" },
                      { header: "Category", key: "category" },
                      { header: "Event Date", value: (a) => a.eventDate || "" },
                      { header: "Target Roles", value: (a) => (a.targetRoles || []).join(", ") },
                      { header: "Status", value: (a) => (a.isActive ? "ACTIVE" : "INACTIVE") },
                      { header: "Message", key: "message" },
                      { header: "Created By", value: (a) => a.createdByName || "Admin" },
                      { header: "Created At", value: (a) => (a.createdAt ? new Date(a.createdAt).toLocaleString() : "") },
                  ], filteredAnnouncements)}
                  className="bg-white/90 dark:bg-slate-800/90"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
                </Button>
              )}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs">
                <Megaphone className="w-3.5 h-3.5 text-sky-600"/>
                {announcements.length} {announcements.length === 1 ? "Announcement" : "Announcements"}
              </div>
            </div>
          </div>
        </div>

        <div className={`grid grid-cols-1 ${isAdmin ? "lg:grid-cols-3" : ""} gap-6 items-start`}>
          {isAdmin && (
            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <Megaphone className="w-4 h-4 text-sky-600"/>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Create Popup Announcement
                </h2>
              </div>

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <Label required>Popup Title</Label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Team Dinner Tonight" required/>
                </div>

                <div>
                  <Label required>Category</Label>
                  <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </Select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label>From Date</Label>
                    <Input
                      type="date"
                      value={eventFromDate}
                      onChange={(e) => {
                          const v = e.target.value;
                          setEventFromDate(v);
                          if (eventToDate < v)
                              setEventToDate(v);
                      }}
                    />
                  </div>
                  <div>
                    <Label>To Date</Label>
                    <Input type="date" value={eventToDate} min={eventFromDate} onChange={(e) => setEventToDate(e.target.value)}/>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label>Start Time</Label>
                    <Input type="time" value={eventStartTime} onChange={(e) => setEventStartTime(e.target.value)}/>
                  </div>
                  <div>
                    <Label>End Time</Label>
                    <Input type="time" value={eventEndTime} onChange={(e) => setEventEndTime(e.target.value)}/>
                  </div>
                </div>

                <div>
                  <Label required>Announcement Message</Label>
                  <Textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Share venue, schedule, or instructions..." required minLength={3}/>
                </div>

                <div>
                  <Label required>Show Popup To</Label>
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    {ALL_ROLES.map((r) => {
                      const checked = targetRoles.includes(r.value);
                      return (
                        <label key={r.value} className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${checked ? "border-sky-500 bg-sky-50/70 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-600" : "border-slate-200 dark:border-slate-800 text-slate-500"}`}>
                          <input type="checkbox" checked={checked} onChange={() => toggleRole(r.value)} className="rounded text-sky-600"/>
                          {r.label}
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <Label>Popup Auto-Expire (Days)</Label>
                  <Input type="number" min={0} max={90} value={expiresInDays} onChange={(e) => setExpiresInDays(Number(e.target.value))}/>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Automatically hides this popup after N days (e.g. <code>1</code> = today only, <code>3</code> = 3 days, <code>0</code> = stays active until paused).
                  </p>
                </div>

                <Button type="submit" className="w-full" loading={submitting}>
                  <Send className="w-4 h-4"/>
                  {submitting ? "Publishing..." : "Publish Screen Popup"}
                </Button>
              </form>
            </Card>
          )}

          <div className={`${isAdmin ? "lg:col-span-2" : ""} space-y-4`}>
            <div className="flex flex-wrap items-center gap-2">
              {["ALL", "PICNIC", "DINNER", "CELEBRATION", "MEETING", "NEW_JOINER", "URGENT", "GENERAL"].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => { setCatFilter(cat); setPage(1); }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${catFilter === cat
                      ? "bg-sky-600 text-white shadow-sm shadow-sky-600/20"
                      : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
                >
                  {cat === "ALL" ? "All Updates" : (CATEGORY_THEME[cat]?.label || cat)}
                </button>
              ))}
            </div>

            {isLoading ? (
              <BrandedLoader label="Loading announcements..."/>
            ) : isError ? (
              <Card className="p-10 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-rose-500 mx-auto"/>
                <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
                  {error?.message || "Failed to load announcements."}
                </p>
                <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
                  Retry
                </Button>
              </Card>
            ) : filteredAnnouncements.length === 0 ? (
              <Card className="p-12 text-center">
                <Megaphone className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3"/>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {isAdmin ? "No announcements in this category yet." : "No active announcements right now."}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {isAdmin ? "Publish a new popup announcement from the form." : "Check back later for upcoming events and company news."}
                </p>
              </Card>
            ) : (
              <>
              <div className={`grid grid-cols-1 ${isAdmin ? "" : "md:grid-cols-2"} gap-4`}>
                {paginatedAnnouncements.map((a) => {
                  const theme = CATEGORY_THEME[a.category] || CATEGORY_THEME.GENERAL;
                  const CatIcon = theme.icon;
                  const isToggling = togglingIds.has(a._id);
                  return (
                    <Card key={a._id} className="overflow-hidden flex flex-col hover:shadow-md transition-shadow">
                      <div className={`h-1.5 w-full bg-gradient-to-r ${theme.bar}`}/>
                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${theme.iconBox}`}>
                                <CatIcon className="w-5 h-5"/>
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${theme.badge}`}>
                                    {theme.label}
                                  </span>
                                  {isAdmin && <StatusBadge status={a.isActive ? "ACTIVE" : "INACTIVE"}/>}
                                </div>
                                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1 leading-snug">
                                  {a.title}
                                </h3>
                              </div>
                            </div>

                            {isAdmin && (
                              <div className="flex items-center gap-2.5 shrink-0">
                                <Button size="sm" variant="outline" loading={isToggling} onClick={() => toggleActive(a)} title={a.isActive ? "Pause popup" : "Activate popup"}>
                                  {!isToggling && <Power className={`w-3.5 h-3.5 ${a.isActive ? "text-emerald-600" : "text-slate-400"}`}/>}
                                  {a.isActive ? "Active" : "Paused"}
                                </Button>
                                <span className="h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true"/>
                                <Button size="sm" variant="ghost" disabled={deleting} onClick={() => setConfirmDelete(a)} title="Delete announcement">
                                  <Trash2 className="w-4 h-4 text-rose-500"/>
                                </Button>
                              </div>
                            )}
                          </div>

                          {a.eventDate && (
                            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-800/60 text-xs font-bold text-sky-800 dark:text-sky-200">
                              <Calendar className="w-3.5 h-3.5 text-sky-600 shrink-0"/>
                              <span>{a.eventDate}</span>
                            </div>
                          )}

                          <div className={`rounded-xl border p-3.5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line ${theme.callout}`}>
                            {a.message}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                          <div className="flex flex-wrap items-center gap-3">
                            <span>Posted by <strong className="text-slate-700 dark:text-slate-200">{a.createdByName || "Admin"}</strong></span>
                            {isAdmin && (
                              <>
                                <span className="inline-flex items-center gap-1">
                                  <Users className="w-3 h-3"/> {(a.targetRoles || []).join(", ")}
                                </span>
                                <span>Dismissed: {a.dismissedCount || 0}</span>
                              </>
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3"/> {formatDateTimeSafe(a.createdAt)}
                          </span>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
              {filteredAnnouncements.length > PAGE_SIZE && (
                <Card className="overflow-hidden">
                  <Pagination page={safePage} totalItems={filteredAnnouncements.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
                </Card>
              )}
              </>
            )}
          </div>
        </div>

        <ConfirmModal
          open={Boolean(confirmDelete)}
          onClose={() => setConfirmDelete(null)}
          onConfirm={() => confirmDelete && deletePopup(confirmDelete._id)}
          title="Delete Announcement Popup?"
          message={`Remove "${confirmDelete?.title}"? Users who haven't seen it yet will no longer see this popup.`}
          confirmLabel="Delete"
          variant="danger"
          loading={deleting}
        />
      </div>
    );
}
