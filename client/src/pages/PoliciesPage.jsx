import React, { useDeferredValue, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    AlertCircle,
    BookOpen,
    Briefcase,
    CalendarClock,
    ExternalLink,
    FileSpreadsheet,
    FileText,
    Loader2,
    Pencil,
    Plus,
    Power,
    ScrollText,
    Search,
    Shield,
    Trash2,
    Trophy,
    Users,
    Wallet,
    HeartHandshake,
    Scale,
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
import { BRANCH_OPTIONS, useBranch, useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";
import { EMPTY_ARRAY, getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

const PAGE_SIZE = 12;

function formatDateSafe(iso) {
    if (!iso)
        return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

const CATEGORIES = [
    { value: "GENERAL", label: "General Policy" },
    { value: "LEAVE", label: "Leave Policy" },
    { value: "ATTENDANCE", label: "Attendance & Timing" },
    { value: "PAYROLL", label: "Payroll & Expense" },
    { value: "INCENTIVE", label: "Incentive Policy" },
    { value: "CONDUCT", label: "Code of Conduct" },
    { value: "WORKPLACE", label: "Workplace & Safety" },
    { value: "IT_SECURITY", label: "IT & Data Security" },
    { value: "BENEFITS", label: "Benefits & Perks" },
];

const ALL_ROLES = [
    { value: "EMPLOYEE", label: "Employees" },
    { value: "HR", label: "HR" },
    { value: "ACCOUNTS", label: "Accounts" },
    { value: "ADMIN", label: "Admin" },
];

const CATEGORY_THEME = {
    GENERAL: {
        label: "General Policy",
        icon: ScrollText,
        bar: "from-sky-500 via-blue-600 to-indigo-600",
        badge: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
        iconBox: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
    },
    LEAVE: {
        label: "Leave Policy",
        icon: CalendarClock,
        bar: "from-emerald-500 via-teal-500 to-cyan-500",
        badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
        iconBox: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
    },
    ATTENDANCE: {
        label: "Attendance & Timing",
        icon: Briefcase,
        bar: "from-indigo-500 via-blue-500 to-sky-500",
        badge: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300",
        iconBox: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
    },
    PAYROLL: {
        label: "Payroll & Expense",
        icon: Wallet,
        bar: "from-amber-500 via-orange-500 to-yellow-500",
        badge: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
        iconBox: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
    },
    INCENTIVE: {
        label: "Incentive Policy",
        icon: Trophy,
        bar: "from-emerald-500 via-sky-500 to-indigo-500",
        badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
        iconBox: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
    },
    CONDUCT: {
        label: "Code of Conduct",
        icon: Scale,
        bar: "from-violet-500 via-purple-500 to-fuchsia-500",
        badge: "bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-300",
        iconBox: "bg-violet-500/15 text-violet-600 dark:text-violet-300",
    },
    WORKPLACE: {
        label: "Workplace & Safety",
        icon: Users,
        bar: "from-teal-500 via-emerald-500 to-green-500",
        badge: "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
        iconBox: "bg-teal-500/15 text-teal-600 dark:text-teal-300",
    },
    IT_SECURITY: {
        label: "IT & Data Security",
        icon: Shield,
        bar: "from-rose-500 via-red-500 to-orange-500",
        badge: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
        iconBox: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
    },
    BENEFITS: {
        label: "Benefits & Perks",
        icon: HeartHandshake,
        bar: "from-pink-500 via-rose-500 to-amber-500",
        badge: "bg-pink-100 text-pink-800 dark:bg-pink-950/70 dark:text-pink-300",
        iconBox: "bg-pink-500/15 text-pink-600 dark:text-pink-300",
    },
};

const EMPTY_FORM = {
    branch: "AHMEDABAD",
    title: "",
    category: "GENERAL",
    version: "1.0",
    effectiveDate: getTodayDate(),
    summary: "",
    content: "",
    attachmentKey: "",
    attachmentName: "",
    targetRoles: ["EMPLOYEE", "HR", "ACCOUNTS", "ADMIN"],
};

function fileUrl(key) {
    if (!key)
        return "";
    return `/api/files/${encodeURIComponent(key).replace(/%2F/g, "/")}`;
}

export default function PoliciesPage() {
    const qc = useQueryClient();
    const { toast } = useToast();
    const { branch, branchLabel } = useBranch();

    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const role = meData?.user?.role;
    const isEmployee = role === "EMPLOYEE";
    const canManage = role === "ADMIN" || role === "HR";

    const [search, setSearch] = useState("");
    const deferredSearch = useDeferredValue(search);
    const [catFilter, setCatFilter] = useState("ALL");
    const [page, setPage] = useState(1);
    const [selectedPolicy, setSelectedPolicy] = useState(null);
    const [formOpen, setFormOpen] = useState(false);
    const [editingPolicy, setEditingPolicy] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [submitting, setSubmitting] = useState(false);
    const [attachmentBusy, setAttachmentBusy] = useState(false);
    const [togglingIds, setTogglingIds] = useState(() => new Set());
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const submittingRef = useRef(false);
    const deletingRef = useRef(false);
    const togglingRef = useRef(new Set());

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["policies", isEmployee ? "self" : branch],
        queryFn: ({ signal }) => apiJson("/api/policies", { signal }),
    });

    const policies = data?.policies || EMPTY_ARRAY;
    const activeBranch = data?.branch || branch;
    const activeBranchLabel = activeBranch === "CHENNAI" ? "Chennai" : "Ahmedabad";

    const filteredPolicies = useMemo(() => {
        const q = deferredSearch.trim().toLowerCase();
        return policies.filter((p) => {
            if (catFilter !== "ALL" && p.category !== catFilter)
                return false;
            if (!q)
                return true;
            return `${p.title || ""} ${p.summary || ""} ${p.content || ""} ${p.category || ""} ${p.version || ""}`
                .toLowerCase()
                .includes(q);
        });
    }, [policies, deferredSearch, catFilter]);
    const totalPages = Math.max(1, Math.ceil(filteredPolicies.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedPolicies = filteredPolicies.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    function openCreateModal() {
        setEditingPolicy(null);
        setAttachmentBusy(false);
        setForm({ ...EMPTY_FORM, branch: activeBranch, effectiveDate: getTodayDate() });
        setFormOpen(true);
    }

    function openEditModal(policy) {
        setEditingPolicy(policy);
        setAttachmentBusy(false);
        setForm({
            branch: policy.branch === "CHENNAI" ? "CHENNAI" : "AHMEDABAD",
            title: policy.title || "",
            category: policy.category || "GENERAL",
            version: policy.version || "1.0",
            effectiveDate: policy.effectiveDate || "",
            summary: policy.summary || "",
            content: policy.content || "",
            attachmentKey: policy.attachmentKey || "",
            attachmentName: policy.attachmentName || "",
            targetRoles: Array.isArray(policy.targetRoles) && policy.targetRoles.length > 0
                ? policy.targetRoles
                : ["EMPLOYEE", "HR", "ACCOUNTS", "ADMIN"],
        });
        setFormOpen(true);
    }

    function toggleRole(r) {
        setForm((prev) => ({
            ...prev,
            targetRoles: prev.targetRoles.includes(r)
                ? prev.targetRoles.filter((item) => item !== r)
                : [...prev.targetRoles, r],
        }));
    }

    async function handleSave(e) {
        e.preventDefault();
        if (submittingRef.current || submitting || attachmentBusy)
            return;
        if (!form.title.trim() || !form.content.trim()) {
            toast("Title and policy content are required", "error");
            return;
        }
        if (form.targetRoles.length === 0) {
            toast("Select at least one target portal", "error");
            return;
        }
        submittingRef.current = true;
        setSubmitting(true);
        try {
            const url = editingPolicy ? `/api/policies/${editingPolicy._id}` : "/api/policies";
            const method = editingPolicy ? "PATCH" : "POST";
            const res = await fetch(url, {
                method,
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    branch: form.branch === "CHENNAI" ? "CHENNAI" : "AHMEDABAD",
                    title: form.title.trim(),
                    category: form.category,
                    version: form.version.trim() || "1.0",
                    effectiveDate: form.effectiveDate,
                    summary: form.summary.trim(),
                    content: form.content.trim(),
                    attachmentKey: form.attachmentKey,
                    attachmentName: form.attachmentName || (form.attachmentKey ? form.attachmentKey.split("/").pop() : ""),
                    targetRoles: form.targetRoles,
                }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to save policy", "error");
                return;
            }
            const savedBranchLabel = form.branch === "CHENNAI" ? "Chennai" : "Ahmedabad";
            toast(editingPolicy ? `Policy updated (${savedBranchLabel})` : `Policy published for ${savedBranchLabel}`, "success");
            setFormOpen(false);
            setEditingPolicy(null);
            qc.invalidateQueries({ queryKey: ["policies"] });
            qc.invalidateQueries({ queryKey: ["dashboard"] });
            qc.invalidateQueries({ queryKey: ["employee-dashboard"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to save policy", "error");
        }
        finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }

    async function toggleActive(policy) {
        const id = policy._id;
        if (togglingRef.current.has(id))
            return;
        togglingRef.current.add(id);
        setTogglingIds(new Set(togglingRef.current));
        try {
            const res = await fetch(`/api/policies/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ isActive: !policy.isActive }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update policy status", "error");
                return;
            }
            toast(policy.isActive ? "Policy hidden from portals" : "Policy activated", "success");
            qc.invalidateQueries({ queryKey: ["policies"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to update policy status", "error");
        }
        finally {
            togglingRef.current.delete(id);
            setTogglingIds(new Set(togglingRef.current));
        }
    }

    async function handleDelete() {
        if (!confirmDelete || deletingRef.current || deleting)
            return;
        deletingRef.current = true;
        setDeleting(true);
        try {
            const res = await fetch(`/api/policies/${confirmDelete._id}`, {
                method: "DELETE",
                credentials: "include",
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to delete policy", "error");
                return;
            }
            toast("Policy deleted", "success");
            if (selectedPolicy?._id === confirmDelete._id) {
                setSelectedPolicy(null);
            }
            setConfirmDelete(null);
            qc.invalidateQueries({ queryKey: ["policies"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to delete policy", "error");
        }
        finally {
            deletingRef.current = false;
            setDeleting(false);
        }
    }

    if (isLoading) {
        return <BrandedLoader label="Loading company policies..."/>;
    }

    if (isError) {
        return (
          <Card className="p-10 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto"/>
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              {error?.message || "Failed to load company policies."}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </Card>
        );
    }

    const activeCount = policies.filter((p) => p.isActive).length;

    function handleExportExcel() {
        exportToExcel(`company-policies-${activeBranch.toLowerCase()}.xlsx`, "Policies", [
            { header: "Branch", value: (p) => (p.branch === "CHENNAI" ? "Chennai" : "Ahmedabad") },
            { header: "Title", key: "title" },
            { header: "Category", key: "category" },
            { header: "Version", value: (p) => p.version || "1.0" },
            { header: "Effective Date", value: (p) => p.effectiveDate || "" },
            { header: "Visible To", value: (p) => (p.targetRoles || []).join(", ") },
            { header: "Status", value: (p) => (p.isActive ? "ACTIVE" : "INACTIVE") },
            { header: "Summary", value: (p) => p.summary || "" },
            { header: "Published By", value: (p) => p.createdByName || "Admin" },
        ], filteredPolicies);
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <ScrollText className="w-5 h-5"/>
              </span>
              Company Policies
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {canManage
                  ? `Publish, update, and manage official company policies for the ${branchLabel} branch.`
                  : `Review official ${activeBranchLabel} branch policies, guidelines, and downloadable documents.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {role === "ADMIN" && (
              <Button type="button" variant="outline" onClick={handleExportExcel} disabled={!filteredPolicies.length}>
                <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
              </Button>
            )}
            {canManage && (
              <Button type="button" onClick={openCreateModal}>
                <Plus className="w-4 h-4"/> Add Policy
              </Button>
            )}
          </div>
        </div>

        <Card className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"/>
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search policies by title, category, or keyword..."
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={catFilter} onChange={(e) => { setCatFilter(e.target.value); setPage(1); }} className="w-48">
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </Select>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
              {canManage ? `${activeCount} Active / ${policies.length} Total` : `${filteredPolicies.length} Policies`}
            </span>
          </div>
        </Card>

        {filteredPolicies.length === 0 ? (
          <Card className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
              <BookOpen className="w-6 h-6"/>
            </div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No policies found
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {search || catFilter !== "ALL"
                  ? "Try clearing your search or selecting a different category."
                  : canManage
                      ? "Click Add Policy to publish your first company policy for the team."
                      : "Company policies published by Admin or HR will appear here."}
            </p>
          </Card>
        ) : (
          <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {paginatedPolicies.map((policy) => {
              const theme = CATEGORY_THEME[policy.category] || CATEGORY_THEME.GENERAL;
              const Icon = theme.icon;
              const isToggling = togglingIds.has(policy._id);
              return (
                <Card
                  key={policy._id}
                  className={`overflow-hidden flex flex-col transition-shadow hover:shadow-md ${policy.isActive ? "" : "opacity-75"}`}
                >
                  <div className={`h-1.5 bg-gradient-to-r ${theme.bar}`}/>
                  <div className="p-5 flex-1 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`p-2 rounded-xl shrink-0 ${theme.iconBox}`}>
                          <Icon className="w-4 h-4"/>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold truncate ${theme.badge}`}>
                          {theme.label}
                        </span>
                      </div>
                      {!policy.isActive && canManage && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400 shrink-0">
                          Inactive
                        </span>
                      )}
                    </div>

                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                        {policy.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-3 leading-relaxed">
                        {policy.summary || policy.content}
                      </p>
                    </div>

                    <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">
                          v{policy.version || "1.0"}
                        </span>
                        {policy.effectiveDate && (
                          <span>Effective: {policy.effectiveDate}</span>
                        )}
                      </div>

                      {canManage && (
                        <div className="flex flex-wrap gap-1">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              policy.branch === "CHENNAI"
                                  ? "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                                  : "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                          }`}>
                            {policy.branch === "CHENNAI" ? "Chennai" : "Ahmedabad"}
                          </span>
                          {(policy.targetRoles || []).map((r) => (
                            <span
                              key={r}
                              className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setSelectedPolicy(policy)}
                          className="h-8 px-3 text-xs flex-1"
                        >
                          <BookOpen className="w-3.5 h-3.5"/> View Policy
                        </Button>
                        {policy.attachmentKey && (
                          <a
                            href={fileUrl(policy.attachmentKey)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open attached document"
                            className="inline-flex items-center justify-center h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 transition-colors shrink-0"
                          >
                            <FileText className="w-3.5 h-3.5"/>
                          </a>
                        )}
                      </div>

                      {canManage && (
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(policy)}
                              title="Edit policy"
                              className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                            >
                              <Pencil className="w-3 h-3"/> Edit
                            </button>
                            <button
                              type="button"
                              disabled={isToggling}
                              onClick={() => toggleActive(policy)}
                              title={policy.isActive ? "Deactivate policy" : "Activate policy"}
                              className={`inline-flex items-center gap-1 px-2.5 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shrink-0 ${
                                policy.isActive
                                    ? "text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                    : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                              }`}
                            >
                              {isToggling ? <Loader2 className="w-3 h-3 animate-spin"/> : <Power className="w-3 h-3"/>}
                              {policy.isActive ? "Active" : "Paused"}
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => setConfirmDelete(policy)}
                            title="Delete policy"
                            className="inline-flex items-center justify-center h-7 w-7 rounded-lg border border-rose-200/80 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5"/>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
          {filteredPolicies.length > PAGE_SIZE && (
            <Card className="overflow-hidden">
              <Pagination page={safePage} totalItems={filteredPolicies.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
            </Card>
          )}
          </>
        )}

        {/* View Policy Modal */}
        <Modal
          open={Boolean(selectedPolicy)}
          onClose={() => setSelectedPolicy(null)}
          title={selectedPolicy?.title || "Policy Details"}
          maxWidth="max-w-2xl"
        >
          {selectedPolicy && (() => {
            const theme = CATEGORY_THEME[selectedPolicy.category] || CATEGORY_THEME.GENERAL;
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`px-2.5 py-0.5 rounded-full font-bold ${theme.badge}`}>
                    {theme.label}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full font-bold ${
                      selectedPolicy.branch === "CHENNAI"
                          ? "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                          : "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                  }`}>
                    {selectedPolicy.branch === "CHENNAI" ? "Chennai" : "Ahmedabad"} Branch
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    Version {selectedPolicy.version || "1.0"}
                  </span>
                  {selectedPolicy.effectiveDate && (
                    <span className="text-slate-500 dark:text-slate-400">
                      Effective: {selectedPolicy.effectiveDate}
                    </span>
                  )}
                </div>

                {selectedPolicy.summary && (
                  <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-800/50">
                    <p className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300 mb-1">Summary</p>
                    <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {selectedPolicy.summary}
                    </p>
                  </div>
                )}

                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-4">
                  <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                    {selectedPolicy.content}
                  </p>
                </div>

                {selectedPolicy.attachmentKey && (
                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-sky-600 shrink-0"/>
                      <span className="text-sm font-medium truncate">
                        {selectedPolicy.attachmentName || selectedPolicy.attachmentKey.split("/").pop()}
                      </span>
                    </div>
                    <a
                      href={fileUrl(selectedPolicy.attachmentKey)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shrink-0 transition-colors"
                    >
                      Open Document <ExternalLink className="w-3.5 h-3.5"/>
                    </a>
                  </div>
                )}

                <p className="text-[11px] text-slate-400">
                  Published by {selectedPolicy.createdByName || "Admin"}
                  {selectedPolicy.updatedAt ? ` · Last updated ${formatDateSafe(selectedPolicy.updatedAt)}` : ""}
                </p>
              </div>
            );
          })()}
        </Modal>

        {/* Create / Edit Policy Modal */}
        <Modal
          open={formOpen}
          onClose={() => !submitting && !attachmentBusy && setFormOpen(false)}
          disableClose={submitting || attachmentBusy}
          title={editingPolicy ? "Edit Policy" : "Add Company Policy"}
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Label required>Policy Title</Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Leave & Attendance Policy"
                  required
                />
              </div>
              <div>
                <Label required>Branch</Label>
                <Select
                  value={form.branch}
                  onChange={(e) => setForm((p) => ({ ...p, branch: e.target.value }))}
                >
                  {BRANCH_OPTIONS.map((b) => (
                    <option key={b.value} value={b.value}>{b.label}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label required>Category</Label>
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
                <Label>Version</Label>
                <Input
                  value={form.version}
                  onChange={(e) => setForm((p) => ({ ...p, version: e.target.value }))}
                  placeholder="1.0"
                />
              </div>
              <div>
                <Label>Effective Date</Label>
                <Input
                  type="date"
                  value={form.effectiveDate}
                  onChange={(e) => setForm((p) => ({ ...p, effectiveDate: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <Label>Short Summary</Label>
              <Input
                value={form.summary}
                onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
                placeholder="Brief one-line overview shown on the policy card"
                maxLength={400}
              />
            </div>

            <div>
              <Label required>Policy Content</Label>
              <Textarea
                rows={7}
                value={form.content}
                onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                placeholder="Write the complete policy terms, guidelines, and rules..."
                required
              />
            </div>

            <div>
              <Label>Visible To Portals</Label>
              <div className="flex flex-wrap gap-2">
                {ALL_ROLES.map((r) => {
                  const active = form.targetRoles.includes(r.value);
                  return (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => toggleRole(r.value)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                            ? "bg-sky-600 text-white border-sky-600"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <FileUpload
              label="Policy Document Attachment (Optional)"
              folder="policies"
              value={form.attachmentKey}
              onBusyChange={setAttachmentBusy}
              onChange={(key) => setForm((p) => ({
                ...p,
                attachmentKey: key,
                attachmentName: key ? key.split("/").pop() : "",
              }))}
            />
            {form.attachmentKey && (
              <div className="-mt-2 text-right">
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, attachmentKey: "", attachmentName: "" }))}
                  className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Remove attachment
                </button>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={submitting || attachmentBusy}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting} disabled={attachmentBusy}>
                {attachmentBusy ? "Uploading file..." : submitting ? "Saving..." : editingPolicy ? "Save Changes" : "Publish Policy"}
              </Button>
            </div>
          </form>
        </Modal>

        <ConfirmModal
          open={Boolean(confirmDelete)}
          onClose={() => setConfirmDelete(null)}
          onConfirm={handleDelete}
          title="Delete Policy"
          message={`Are you sure you want to delete "${confirmDelete?.title}"? It will be removed from all portals.`}
          confirmLabel="Delete"
          variant="danger"
          loading={deleting}
        />
      </div>
    );
}
