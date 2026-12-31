import React, { useDeferredValue, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    AlertCircle,
    Bug,
    CheckCircle2,
    Clock,
    ExternalLink,
    FileSpreadsheet,
    Image as ImageIcon,
    LifeBuoy,
    Plus,
    Search,
    Trash2,
} from "lucide-react";
import {
    BrandedLoader,
    Button,
    Card,
    ConfirmModal,
    Input,
    Label,
    Modal,
    Select,
    Textarea,
} from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { FileUpload } from "../components/ui/file-upload";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";
import { EMPTY_ARRAY } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

const PAGE_SIZE = 15;

function formatDateTimeSafe(iso) {
    if (!iso)
        return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

const CATEGORIES = [
    { value: "BUG", label: "Bug / Error" },
    { value: "UI_ISSUE", label: "UI / Display Issue" },
    { value: "DATA_ISSUE", label: "Wrong Data / Calculation" },
    { value: "ACCESS_ISSUE", label: "Login / Access Issue" },
    { value: "FEATURE_REQUEST", label: "Feature Request" },
    { value: "OTHER", label: "Other" },
];

const PRIORITIES = [
    { value: "LOW", label: "Low" },
    { value: "MEDIUM", label: "Medium" },
    { value: "HIGH", label: "High" },
    { value: "URGENT", label: "Urgent" },
];

const STATUSES = [
    { value: "OPEN", label: "Open" },
    { value: "IN_PROGRESS", label: "In Progress" },
    { value: "RESOLVED", label: "Resolved" },
    { value: "CLOSED", label: "Closed" },
];

const STATUS_STYLE = {
    OPEN: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
    IN_PROGRESS: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    RESOLVED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
    CLOSED: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const PRIORITY_STYLE = {
    LOW: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    MEDIUM: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    HIGH: "bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300",
    URGENT: "bg-rose-600 text-white",
};

const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]));
const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.value, s.label]));

const EMPTY_FORM = {
    title: "",
    category: "BUG",
    priority: "MEDIUM",
    pagePath: "",
    description: "",
    screenshotKey: "",
    screenshotName: "",
};

function fileUrl(key) {
    if (!key)
        return "";
    return `/api/files/${encodeURIComponent(key).replace(/%2F/g, "/")}`;
}

function isImageKey(key) {
    const lower = String(key || "").toLowerCase();
    return lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg");
}

export default function TicketsPage() {
    const qc = useQueryClient();
    const { toast } = useToast();

    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const isAdmin = meData?.user?.role === "ADMIN";

    const [search, setSearch] = useState("");
    const deferredSearch = useDeferredValue(search);
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [page, setPage] = useState(1);
    const [createOpen, setCreateOpen] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [submitting, setSubmitting] = useState(false);
    const [screenshotBusy, setScreenshotBusy] = useState(false);

    const [selectedTicket, setSelectedTicket] = useState(null);
    const [editStatus, setEditStatus] = useState("OPEN");
    const [editPriority, setEditPriority] = useState("MEDIUM");
    const [editNote, setEditNote] = useState("");
    const [updating, setUpdating] = useState(false);

    const [confirmDelete, setConfirmDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const submittingRef = useRef(false);
    const updatingRef = useRef(false);
    const deletingRef = useRef(false);
    const activeIdRef = useRef(null);

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["tickets"],
        queryFn: ({ signal }) => apiJson("/api/tickets", { signal }),
    });

    const tickets = data?.tickets || EMPTY_ARRAY;

    const stats = useMemo(() => ({
        total: tickets.length,
        open: tickets.filter((t) => t.status === "OPEN").length,
        inProgress: tickets.filter((t) => t.status === "IN_PROGRESS").length,
        resolved: tickets.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED").length,
    }), [tickets]);

    const filteredTickets = useMemo(() => {
        const q = deferredSearch.trim().toLowerCase();
        return tickets.filter((t) => {
            if (statusFilter !== "ALL" && t.status !== statusFilter)
                return false;
            if (!q)
                return true;
            return `${t.ticketNumber || ""} ${t.title || ""} ${t.description || ""} ${t.category || ""} ${t.pagePath || ""} ${t.createdByName || ""} ${t.createdByRole || ""}`
                .toLowerCase()
                .includes(q);
        });
    }, [tickets, deferredSearch, statusFilter]);
    const totalPages = Math.max(1, Math.ceil(filteredTickets.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedTickets = filteredTickets.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    function openDetail(ticket) {
        activeIdRef.current = ticket?._id || null;
        setSelectedTicket(ticket);
        setEditStatus(ticket.status || "OPEN");
        setEditPriority(ticket.priority || "MEDIUM");
        setEditNote(ticket.resolutionNote || "");
    }

    function closeDetail() {
        if (updating)
            return;
        activeIdRef.current = null;
        setSelectedTicket(null);
    }

    async function handleCreate(e) {
        e.preventDefault();
        if (submittingRef.current || submitting || screenshotBusy)
            return;
        if (!form.title.trim() || !form.description.trim()) {
            toast("Subject and description are required", "error");
            return;
        }
        submittingRef.current = true;
        setSubmitting(true);
        try {
            const res = await fetch("/api/tickets", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    title: form.title.trim(),
                    category: form.category,
                    priority: form.priority,
                    pagePath: form.pagePath.trim(),
                    description: form.description.trim(),
                    screenshotKey: form.screenshotKey,
                    screenshotName: form.screenshotName || (form.screenshotKey ? form.screenshotKey.split("/").pop() : ""),
                }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to raise ticket", "error");
                return;
            }
            toast(`Ticket ${d.ticket?.ticketNumber || ""} submitted to developer`, "success");
            setForm(EMPTY_FORM);
            setCreateOpen(false);
            qc.invalidateQueries({ queryKey: ["tickets"] });
            qc.invalidateQueries({ queryKey: ["notifications"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to raise ticket", "error");
        }
        finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }

    async function handleUpdateTicket(e) {
        e.preventDefault();
        if (!selectedTicket || updatingRef.current || updating)
            return;
        const targetId = selectedTicket._id;
        updatingRef.current = true;
        setUpdating(true);
        try {
            const res = await fetch(`/api/tickets/${targetId}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    status: editStatus,
                    priority: editPriority,
                    resolutionNote: editNote.trim(),
                }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update ticket", "error");
                return;
            }
            toast("Ticket updated", "success");
            if (d.ticket?._id && d.ticket._id === activeIdRef.current) {
                setSelectedTicket(d.ticket);
            }
            qc.invalidateQueries({ queryKey: ["tickets"] });
            qc.invalidateQueries({ queryKey: ["notifications"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to update ticket", "error");
        }
        finally {
            updatingRef.current = false;
            setUpdating(false);
        }
    }

    async function handleDelete() {
        if (!confirmDelete || deletingRef.current || deleting)
            return;
        deletingRef.current = true;
        setDeleting(true);
        try {
            const res = await fetch(`/api/tickets/${confirmDelete._id}`, {
                method: "DELETE",
                credentials: "include",
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to delete ticket", "error");
                return;
            }
            toast("Ticket deleted", "success");
            if (selectedTicket?._id === confirmDelete._id) {
                activeIdRef.current = null;
                setSelectedTicket(null);
            }
            setConfirmDelete(null);
            qc.invalidateQueries({ queryKey: ["tickets"] });
            qc.invalidateQueries({ queryKey: ["notifications"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to delete ticket", "error");
        }
        finally {
            deletingRef.current = false;
            setDeleting(false);
        }
    }

    if (isLoading) {
        return <BrandedLoader label="Loading support tickets..."/>;
    }

    if (isError) {
        return (
          <Card className="p-10 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto"/>
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              {error?.message || "Failed to load support tickets."}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </Card>
        );
    }

    function handleExportExcel() {
        exportToExcel("support-tickets.xlsx", "Support Tickets", [
            { header: "Ticket #", key: "ticketNumber" },
            { header: "Subject", key: "title" },
            { header: "Category", key: "category" },
            { header: "Priority", key: "priority" },
            { header: "Status", key: "status" },
            { header: "Raised By", key: "createdByName" },
            { header: "Role", key: "createdByRole" },
            { header: "Page", value: (t) => t.pagePath || "" },
            { header: "Description", key: "description" },
            { header: "Resolution Note", value: (t) => t.resolutionNote || "" },
            { header: "Created At", value: (t) => formatDateTimeSafe(t.createdAt) },
        ], filteredTickets);
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <LifeBuoy className="w-5 h-5"/>
              </span>
              {isAdmin ? "Support & Developer Tickets" : "Raise Ticket"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {isAdmin
                  ? "View and resolve issues raised from all portals, including uploaded screenshots."
                  : "Report a bug or issue directly to the developer and attach a screenshot if helpful."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {isAdmin && (
              <Button type="button" variant="outline" onClick={handleExportExcel} disabled={!filteredTickets.length}>
                <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
              </Button>
            )}
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4"/> Raise Ticket
            </Button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <Bug className="w-4 h-4"/>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Tickets</p>
              <p className="text-xl font-bold text-slate-900 dark:text-white">{stats.total}</p>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
              <AlertCircle className="w-4 h-4"/>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Open</p>
              <p className="text-xl font-bold text-rose-600 dark:text-rose-400">{stats.open}</p>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <Clock className="w-4 h-4"/>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">In Progress</p>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{stats.inProgress}</p>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4"/>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Resolved</p>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{stats.resolved}</p>
            </div>
          </Card>
        </div>

        {/* Filters */}
        <Card className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"/>
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search by ticket ID, subject, page, or user..."
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="w-44">
            <option value="ALL">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </Select>
        </Card>

        {/* Ticket List */}
        {filteredTickets.length === 0 ? (
          <Card className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
              <LifeBuoy className="w-6 h-6"/>
            </div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No tickets found
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {search || statusFilter !== "ALL"
                  ? "Try clearing your search or status filter."
                  : "If you face any problem or error, click Raise Ticket to report it to the developer."}
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {paginatedTickets.map((t) => (
              <Card
                key={t._id}
                className="p-4 sm:p-5 hover:shadow-md transition-shadow flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  {t.screenshotKey && isImageKey(t.screenshotKey) ? (
                    <button
                      type="button"
                      onClick={() => openDetail(t)}
                      className="w-14 h-14 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer hover:opacity-90"
                      title="View screenshot"
                    >
                      <img
                        src={fileUrl(t.screenshotKey)}
                        alt={t.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                      <Bug className="w-5 h-5"/>
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {t.ticketNumber}
                      </span>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${STATUS_STYLE[t.status] || STATUS_STYLE.OPEN}`}>
                        {STATUS_LABEL[t.status] || t.status}
                      </span>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${PRIORITY_STYLE[t.priority] || PRIORITY_STYLE.MEDIUM}`}>
                        {t.priority}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {CATEGORY_LABEL[t.category] || t.category}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openDetail(t)}
                      className="text-left block w-full cursor-pointer group"
                    >
                      <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors truncate">
                        {t.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {t.description}
                      </p>
                    </button>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                      {isAdmin && (
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {t.createdByName} ({t.createdByRole})
                        </span>
                      )}
                      {t.pagePath && <span>Page: {t.pagePath}</span>}
                      <span>{formatDateTimeSafe(t.createdAt)}</span>
                      {t.screenshotKey && (
                        <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-semibold">
                          <ImageIcon className="w-3 h-3"/> Screenshot attached
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button type="button" variant="outline" onClick={() => openDetail(t)} className="h-8 px-3 text-xs">
                    {isAdmin ? "Manage" : "View Details"}
                  </Button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(t)}
                      disabled={deleting}
                      title="Delete ticket"
                      className="inline-flex items-center justify-center h-8 w-8 rounded-xl border border-rose-200/80 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5"/>
                    </button>
                  )}
                </div>
              </Card>
            ))}
            {filteredTickets.length > PAGE_SIZE && (
              <Card className="overflow-hidden">
                <Pagination page={safePage} totalItems={filteredTickets.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
              </Card>
            )}
          </div>
        )}

        {/* Raise Ticket Modal */}
        <Modal
          open={createOpen}
          onClose={() => !submitting && !screenshotBusy && setCreateOpen(false)}
          disableClose={submitting || screenshotBusy}
          title="Raise a Support Ticket"
          maxWidth="max-w-xl"
        >
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <Label required>Issue Subject</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Salary slip download button not working"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Category</Label>
                <Select
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Priority</Label>
                <Select
                  value={form.priority}
                  onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                >
                  {PRIORITIES.map((pr) => (
                    <option key={pr.value} value={pr.value}>{pr.label}</option>
                  ))}
                </Select>
              </div>
            </div>

            <div>
              <Label>Affected Page / Tab (Optional)</Label>
              <Input
                value={form.pagePath}
                onChange={(e) => setForm((p) => ({ ...p, pagePath: e.target.value }))}
                placeholder="e.g. Payroll Run, Attendance, Salary Slips"
              />
            </div>

            <div>
              <Label required>Describe the Problem</Label>
              <Textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Explain what happened, what you expected, and any steps to reproduce the issue..."
                required
              />
            </div>

            <div className="space-y-2">
              <FileUpload
                label="Upload Screenshot (Optional)"
                folder="tickets"
                accept="image/png,image/jpeg,application/pdf"
                value={form.screenshotKey}
                onBusyChange={setScreenshotBusy}
                onChange={(key) => setForm((p) => ({
                    ...p,
                    screenshotKey: key,
                    screenshotName: key ? key.split("/").pop() : "",
                }))}
              />
              {form.screenshotKey && isImageKey(form.screenshotKey) && (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2">
                  <img
                    src={fileUrl(form.screenshotKey)}
                    alt="Uploaded screenshot preview"
                    loading="lazy"
                    className="max-h-48 w-auto mx-auto rounded-lg object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, screenshotKey: "", screenshotName: "" }))}
                    className="mt-2 block mx-auto text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove screenshot
                  </button>
                </div>
              )}
              {form.screenshotKey && !isImageKey(form.screenshotKey) && (
                <div className="text-right">
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, screenshotKey: "", screenshotName: "" }))}
                    className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove attachment
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={submitting || screenshotBusy}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting} disabled={screenshotBusy}>
                {screenshotBusy ? "Uploading file..." : submitting ? "Submitting..." : "Submit Ticket"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* View / Manage Ticket Modal */}
        <Modal
          open={Boolean(selectedTicket)}
          onClose={closeDetail}
          disableClose={updating}
          title={selectedTicket ? `${selectedTicket.ticketNumber} — ${selectedTicket.title}` : "Ticket Details"}
          maxWidth="max-w-2xl"
        >
          {selectedTicket && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`font-bold uppercase px-2.5 py-0.5 rounded-full ${STATUS_STYLE[selectedTicket.status] || STATUS_STYLE.OPEN}`}>
                  {STATUS_LABEL[selectedTicket.status] || selectedTicket.status}
                </span>
                <span className={`font-bold uppercase px-2.5 py-0.5 rounded-full ${PRIORITY_STYLE[selectedTicket.priority] || PRIORITY_STYLE.MEDIUM}`}>
                  {selectedTicket.priority}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold">
                  {CATEGORY_LABEL[selectedTicket.category] || selectedTicket.category}
                </span>
                {selectedTicket.pagePath && (
                  <span className="text-slate-500 dark:text-slate-400">
                    Page: <strong className="text-slate-700 dark:text-slate-200">{selectedTicket.pagePath}</strong>
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-500 dark:text-slate-400">
                Raised by <strong className="text-slate-700 dark:text-slate-200">{selectedTicket.createdByName}</strong>{" "}
                ({selectedTicket.createdByRole})
                {selectedTicket.createdByEmail ? ` · ${selectedTicket.createdByEmail}` : ""}
                {` · ${formatDateTimeSafe(selectedTicket.createdAt)}`}
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Description</p>
                <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                  {selectedTicket.description}
                </p>
              </div>

              {selectedTicket.screenshotKey && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Attached Screenshot / File</p>
                    <a
                      href={fileUrl(selectedTicket.screenshotKey)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      Open Full Size <ExternalLink className="w-3 h-3"/>
                    </a>
                  </div>
                  {isImageKey(selectedTicket.screenshotKey) ? (
                    <a
                      href={fileUrl(selectedTicket.screenshotKey)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 p-2"
                    >
                      <img
                        src={fileUrl(selectedTicket.screenshotKey)}
                        alt="Ticket screenshot"
                        loading="lazy"
                        className="max-h-72 w-auto mx-auto rounded-lg object-contain"
                      />
                    </a>
                  ) : (
                    <a
                      href={fileUrl(selectedTicket.screenshotKey)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30"
                    >
                      <ImageIcon className="w-4 h-4"/> {selectedTicket.screenshotName || "View attachment"}
                    </a>
                  )}
                </div>
              )}

              {!isAdmin && selectedTicket.resolutionNote && (
                <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-1">
                    Developer / Admin Response
                  </p>
                  <p className="text-sm text-emerald-900 dark:text-emerald-100 whitespace-pre-line leading-relaxed">
                    {selectedTicket.resolutionNote}
                  </p>
                </div>
              )}

              {isAdmin && (
                <form onSubmit={handleUpdateTicket} className="space-y-3.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Developer / Admin Update
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Status</Label>
                      <Select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                        {STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <Label>Priority</Label>
                      <Select value={editPriority} onChange={(e) => setEditPriority(e.target.value)}>
                        {PRIORITIES.map((p) => (
                          <option key={p.value} value={p.value}>{p.label}</option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label>Resolution / Developer Note</Label>
                    <Textarea
                      rows={3}
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder="Add fix details or response for the user..."
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={closeDetail} disabled={updating}>
                      Cancel
                    </Button>
                    <Button type="submit" loading={updating}>
                      {updating ? "Saving..." : "Save Update"}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </Modal>

        <ConfirmModal
          open={Boolean(confirmDelete)}
          onClose={() => setConfirmDelete(null)}
          onConfirm={handleDelete}
          title="Delete Ticket"
          message={`Are you sure you want to delete ticket "${confirmDelete?.ticketNumber}"?`}
          confirmLabel="Delete"
          variant="danger"
          loading={deleting}
        />
      </div>
    );
}
