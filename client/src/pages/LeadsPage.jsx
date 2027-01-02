import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CalendarClock, Check, Download, FileSpreadsheet, FileText, Mail, Pencil, PhoneCall, Plus, RotateCcw, Search, Send, Trash2, Upload, UserCheck, Video } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, Select, StatusBadge, Textarea } from "../components/ui/primitives";
import { DocumentPreviewSendModal } from "../components/document-preview-send-modal";
import { Pagination } from "../components/ui/pagination";
import { BRANCH_OPTIONS, useBranch, useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { useDebounce } from "../lib/use-debounce";
import { exportToExcel } from "../lib/export-excel";
import { EMPTY_ARRAY, formatDateOnly, getTodayDate, JOB_ROLES } from "../lib/utils";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";

function useMediaQuery(query) {
    const [matches, setMatches] = useState(() => (typeof window !== "undefined" ? window.matchMedia(query).matches : false));
    useEffect(() => {
        if (typeof window === "undefined")
            return;
        const mql = window.matchMedia(query);
        const onChange = (ev) => setMatches(ev.matches);
        setMatches(mql.matches);
        if (mql.addEventListener) {
            mql.addEventListener("change", onChange);
            return () => mql.removeEventListener("change", onChange);
        }
        mql.addListener(onChange);
        return () => mql.removeListener(onChange);
    }, [query]);
    return matches;
}

function LeadRemarkCell({ leadId, value, disabled, onSave, compact = false }) {
    const [draft, setDraft] = useState(value || "");
    const syncedRef = useRef(value || "");
    useEffect(() => {
        const nextVal = value || "";
        if (nextVal !== syncedRef.current) {
            syncedRef.current = nextVal;
            setDraft(nextVal);
        }
    }, [value]);
    const isDirty = draft.trim() !== (value || "").trim();
    async function commit() {
        if (disabled || !isDirty)
            return;
        await onSave(leadId, { remarks: draft.trim() }, "Remark saved");
    }
    return (
      <div className={`flex items-center gap-1.5 ${compact ? "w-full" : "w-48"}`}>
        <Input
          type="text"
          value={draft}
          maxLength={1000}
          disabled={disabled}
          title={draft || "Add remark"}
          placeholder="Add remark..."
          aria-label="Lead remark"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
              if (e.key === "Enter") {
                  e.preventDefault();
                  commit();
              }
              else if (e.key === "Escape") {
                  setDraft(value || "");
              }
          }}
          className="h-8 px-2.5 py-1 text-xs"
        />
        {isDirty && (
          <button
            type="button"
            disabled={disabled}
            onClick={commit}
            title="Save remark"
            aria-label="Save remark"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Check className="w-3.5 h-3.5"/>
          </button>
        )}
      </div>
    );
}

const CALL_STATUS_OPTIONS = [
    { value: "PENDING", label: "Pending Call" },
    { value: "INTERESTED", label: "Interested" },
    { value: "NOT_INTERESTED", label: "Not Interested" },
    { value: "NOT_PICKUP", label: "Not Pick Up" },
    { value: "INTERVIEW_SCHEDULED", label: "Interview Scheduled" },
    { value: "INTERVIEW_RESCHEDULED", label: "Interview Re-scheduled" },
    { value: "COMPANY_DETAILS_SHARED", label: "Company Details Shared" },
    { value: "NOT_FIT", label: "Not Fit" },
    { value: "HOT", label: "Hot" },
    { value: "WARM", label: "Warm" },
    { value: "LOST", label: "Lost" },
];

const ROLE_OPTIONS = [
    { value: "", label: "-- Select Role --" },
    ...JOB_ROLES,
];

const FINAL_STATUS_OPTIONS = [
    { value: "", label: "Select Status" },
    { value: "SELECTED", label: "Selected" },
    { value: "REJECTED", label: "Rejected" },
    { value: "HOLD", label: "Hold" },
    { value: "NOT_INTERESTED", label: "Not Interested" },
];

const CALL_BADGE_CLS = {
    INTERESTED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    NOT_INTERESTED: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
    INTERVIEW_SCHEDULED: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
    INTERVIEW_RESCHEDULED: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
    COMPANY_DETAILS_SHARED: "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300",
    NOT_FIT: "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300",
    HOT: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
    WARM: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    LOST: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    NOT_PICKUP: "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
    PENDING: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
};

const LEAD_TYPE_TABS = [
    { value: "ALL", label: "All Leads" },
    { value: "MASTER_DATA", label: "master_data" },
    { value: "SELECTED_CANDIDATE", label: "selected_candidate" },
];

const LEAD_TYPE_BADGE = {
    MASTER_DATA: { label: "master_data", cls: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
    SELECTED_CANDIDATE: { label: "selected_candidate", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300" },
};

const SOURCE_BADGE_CLS = {
    APNA: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300",
    LINKEDIN: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
    WORKINDIA: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
    REFRENCE: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
    REFERENCE: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
    META: "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
    INDEED: "bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300",
};

function getSourceBadgeCls(source) {
    const up = String(source || "").trim().toUpperCase();
    for (const key of Object.keys(SOURCE_BADGE_CLS)) {
        if (up.includes(key))
            return SOURCE_BADGE_CLS[key];
    }
    return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

function formatLeadDate(lead) {
    if (lead?.selectionDate) {
        const s = String(lead.selectionDate).trim();
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
        if (m) {
            const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
            return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
        }
        const d = new Date(s);
        if (!isNaN(d.getTime()))
            return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
        return s.slice(0, 10);
    }
    const raw = lead?.createdAt;
    if (!raw)
        return "-";
    const d = new Date(raw);
    if (isNaN(d.getTime()))
        return String(raw).slice(0, 10);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

const PAGE_SIZE = 20;

export default function LeadsPage() {
    const location = useLocation();
    const qc = useQueryClient();
    const { toast } = useToast();
    const { branch, setBranch } = useBranch();
    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const isAdmin = meData?.user?.role === "ADMIN";
    const [exporting, setExporting] = useState(false);

    const [search, setSearch] = useState("");
    const debouncedSearch = useDebounce(search, 280);
    const isDesktop = useMediaQuery("(min-width: 768px)");
    const [leadTypeFilter, setLeadTypeFilter] = useState("ALL");
    const [callFilter, setCallFilter] = useState("ALL");
    const [roleFilter, setRoleFilter] = useState("ALL");
    const [finalFilter, setFinalFilter] = useState("ALL");
    const [scheduledOnly, setScheduledOnly] = useState(false);
    const [selectedDate, setSelectedDate] = useState(() => {
        const val = new URLSearchParams(location.search).get("interviewDate") || "";
        return /^\d{4}-\d{2}-\d{2}$/.test(val) ? "" : getTodayDate();
    });
    const [interviewDateFilter, setInterviewDateFilter] = useState(() => {
        const val = new URLSearchParams(location.search).get("interviewDate") || "";
        return /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : "";
    });
    const lastLocationKeyRef = useRef(location.key);
    useEffect(() => {
        if (lastLocationKeyRef.current === location.key)
            return;
        lastLocationKeyRef.current = location.key;
        const val = new URLSearchParams(location.search).get("interviewDate") || "";
        if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
            setInterviewDateFilter(val);
            setSelectedDate("");
            setPage(1);
        }
    }, [location.key, location.search]);
    const [page, setPage] = useState(1);

    const [addOpen, setAddOpen] = useState(false);
    const [addBranch, setAddBranch] = useState(branch);
    const [newLead, setNewLead] = useState({ name: "", phone: "", email: "", city: "", experience: "", source: "", remarks: "" });
    const [addingLead, setAddingLead] = useState(false);

    const [importOpen, setImportOpen] = useState(false);
    const [importBranch, setImportBranch] = useState(branch);
    const [importFile, setImportFile] = useState(null);
    const [importRowEstimate, setImportRowEstimate] = useState(null);
    const [confirmImportOpen, setConfirmImportOpen] = useState(false);
    const [importing, setImporting] = useState(false);
    const importInputRef = useRef(null);

    const [offerOpen, setOfferOpen] = useState(false);
    const [offerTemplateText, setOfferTemplateText] = useState("");
    const [offerFileName, setOfferFileName] = useState("");
    const [hasUploadedPdf, setHasUploadedPdf] = useState(false);
    const [offerFile, setOfferFile] = useState(null);
    const [offerSettingsLoading, setOfferSettingsLoading] = useState(false);
    const [offerSettingsError, setOfferSettingsError] = useState("");
    const [savingOfferTpl, setSavingOfferTpl] = useState(false);
    const offerFileInputRef = useRef(null);

    const [editLead, setEditLead] = useState(null);
    const [scheduleLead, setScheduleLead] = useState(null);
    const [scheduleDate, setScheduleDate] = useState("");
    const [scheduleTime, setScheduleTime] = useState("");
    const [savingSchedule, setSavingSchedule] = useState(false);
    const [editForm, setEditForm] = useState({
        email: "",
        phone: "",
        interviewDate: "",
        interviewTime: "",
        finalStatus: "",
        dateOfJoining: "",
        interestedRole: "",
        remarks: "",
        joiningSalary: {
            basicMonthly: 0,
            hraMonthly: 0,
            variableMonthly: 0,
            otherAllowanceMonthly: 0,
            ptMonthly: 200,
        },
    });
    const [savingEdit, setSavingEdit] = useState(false);
    const [confirmSendOffer, setConfirmSendOffer] = useState(null);
    const [confirmFinalChange, setConfirmFinalChange] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [sendingIntroIds, setSendingIntroIds] = useState(() => new Set());
    const [patchingIds, setPatchingIds] = useState(() => new Set());
    const [deletingLead, setDeletingLead] = useState(false);
    const [dailyCallsOpen, setDailyCallsOpen] = useState(false);
    const [dailyCallsDate, setDailyCallsDate] = useState(getTodayDate());

    const addingLeadRef = useRef(false);
    const importingRef = useRef(false);
    const savingOfferTplRef = useRef(false);
    const savingScheduleRef = useRef(false);
    const savingEditRef = useRef(false);
    const deletingLeadRef = useRef(false);
    const exportingRef = useRef(false);
    const sendingIntroRef = useRef(new Set());
    const patchingRef = useRef(new Set());
    const csvRevokeTimersRef = useRef([]);

    useEffect(() => {
        setPage(1);
    }, [branch]);

    useEffect(() => {
        return () => {
            for (const entry of csvRevokeTimersRef.current) {
                clearTimeout(entry.timer);
                URL.revokeObjectURL(entry.url);
            }
            csvRevokeTimersRef.current = [];
        };
    }, []);

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["hiring-leads", branch, leadTypeFilter, callFilter, roleFilter, finalFilter, scheduledOnly, selectedDate, interviewDateFilter, debouncedSearch, page],
        queryFn: ({ signal }) => apiJson(`/api/leads?leadType=${encodeURIComponent(leadTypeFilter)}&callStatus=${encodeURIComponent(callFilter)}&interestedRole=${encodeURIComponent(roleFilter)}&finalStatus=${encodeURIComponent(finalFilter)}&scheduledOnly=${scheduledOnly ? "1" : "0"}&date=${encodeURIComponent(selectedDate)}&interviewDate=${encodeURIComponent(interviewDateFilter)}&search=${encodeURIComponent(debouncedSearch)}&page=${page}&limit=${PAGE_SIZE}`, { signal }),
        placeholderData: keepPreviousData,
    });

    useEffect(() => {
        if (data?.totalPages && page > data.totalPages) {
            setPage(data.totalPages);
        }
    }, [data?.totalPages, page]);

    const { data: dailyCallsData, isLoading: dailyCallsLoading, isError: dailyCallsError, error: dailyCallsErr, refetch: refetchDailyCalls } = useQuery({
        queryKey: ["leads-daily-calls", dailyCallsDate],
        queryFn: ({ signal }) => apiJson(`/api/leads/daily-calls?date=${encodeURIComponent(dailyCallsDate)}`, { signal }),
        enabled: dailyCallsOpen,
        placeholderData: keepPreviousData,
    });

    const leads = data?.leads || EMPTY_ARRAY;
    const totalLeads = data?.total ?? leads.length;
    const typeCounts = data?.counts || { all: totalLeads, masterData: 0, selectedCandidate: 0 };

    const stats = data?.stats || {
        total: leads.filter((l) => !["SELECTED", "REJECTED", "NOT_INTERESTED"].includes(l.finalStatus)).length,
        hot: leads.filter((l) => l.callStatus === "HOT").length,
        scheduled: leads.filter((l) => Boolean(l.interviewDate)).length,
        selected: leads.filter((l) => l.finalStatus === "SELECTED").length,
        rejected: leads.filter((l) => l.finalStatus === "REJECTED" || l.pipelineStage === "REJECTED").length,
    };

    async function patchLead(id, payload, successMsg, fetchExtras = {}) {
        if (patchingRef.current.has(id))
            return null;
        patchingRef.current.add(id);
        setPatchingIds(new Set(patchingRef.current));
        try {
            const res = await fetch(`/api/leads/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
                ...fetchExtras,
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update lead", "error");
                return null;
            }
            if (d.offerEmailSent) {
                toast(`Offer letter & onboarding link emailed to ${d.lead?.email}!`, "success");
            }
            else if (d.offerEmailError) {
                toast(`Saved, but email failed: ${d.offerEmailError}`, "error");
            }
            else if (successMsg) {
                toast(successMsg, "success");
            }
            qc.invalidateQueries({ queryKey: ["hiring-leads"] });
            if (payload.logCall || payload.callStatus !== undefined) {
                qc.invalidateQueries({ queryKey: ["leads-daily-calls"] });
                qc.invalidateQueries({ queryKey: ["admin-calls"] });
            }
            if (payload.finalStatus !== undefined || payload.interviewDate !== undefined || payload.sendOffer) {
                qc.invalidateQueries({ queryKey: ["interviews-pipeline"] });
            }
            if (payload.finalStatus === "SELECTED" || payload.finalStatus === "REJECTED" || payload.sendOffer) {
                qc.invalidateQueries({ queryKey: ["dashboard"] });
            }
            return d;
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to update lead", "error");
            return null;
        }
        finally {
            patchingRef.current.delete(id);
            setPatchingIds(new Set(patchingRef.current));
        }
    }

    function logLeadCall(lead) {
        patchLead(
            lead._id,
            { callStatus: lead.callStatus || "PENDING", logCall: true },
            `Call attempt #${(lead.callCount || 0) + 1} logged`,
            { keepalive: true }
        );
    }

    function handleInlineFinalStatus(lead, nextValue) {
        const normalized = nextValue || "PENDING";
        const current = lead.finalStatus || "PENDING";
        if (normalized === current)
            return;
        if (normalized === "REJECTED" || normalized === "SELECTED") {
            setConfirmFinalChange({ lead, finalStatus: normalized });
            return;
        }
        patchLead(lead._id, { finalStatus: normalized }, "Final status updated");
    }

    function resetImportModal() {
        setImportOpen(false);
        setConfirmImportOpen(false);
        setImportFile(null);
        setImportRowEstimate(null);
        if (importInputRef.current)
            importInputRef.current.value = "";
    }

    function closeOfferModal() {
        if (savingOfferTpl)
            return;
        setOfferOpen(false);
        setOfferFile(null);
        if (offerFileInputRef.current)
            offerFileInputRef.current.value = "";
    }

    function revealNewLeads(targetBranch) {
        setLeadTypeFilter("ALL");
        setCallFilter("ALL");
        setRoleFilter("ALL");
        setFinalFilter("ALL");
        setScheduledOnly(false);
        setSearch("");
        setInterviewDateFilter("");
        setSelectedDate(getTodayDate());
        setPage(1);
        if (targetBranch && targetBranch !== branch) {
            setBranch(targetBranch);
        }
        else {
            qc.invalidateQueries({ queryKey: ["hiring-leads"] });
        }
    }

    async function handleAddLead(e) {
        e.preventDefault();
        if (addingLeadRef.current || addingLead)
            return;
        addingLeadRef.current = true;
        setAddingLead(true);
        try {
            const targetBranch = addBranch || branch;
            const res = await fetch("/api/leads", {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    "X-Branch": targetBranch,
                },
                body: JSON.stringify({ ...newLead, branch: targetBranch }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to add lead", "error");
                return;
            }
            const branchLabel = BRANCH_OPTIONS.find((b) => b.value === targetBranch)?.label || targetBranch;
            toast(`Lead added to ${branchLabel} hiring pipeline`, "success");
            setAddOpen(false);
            setNewLead({ name: "", phone: "", email: "", city: "", experience: "", source: "", remarks: "" });
            revealNewLeads(targetBranch);
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to add lead", "error");
        }
        finally {
            addingLeadRef.current = false;
            setAddingLead(false);
        }
    }

    function handleRequestImport(e) {
        e.preventDefault();
        if (!importFile) {
            toast("Select an Excel (.xlsx/.xls) or CSV file first", "error");
            return;
        }
        setConfirmImportOpen(true);
    }

    async function handleImportExcel() {
        if (!importFile || importingRef.current || importing)
            return;
        importingRef.current = true;
        setImporting(true);
        try {
            const targetBranch = importBranch || branch;
            const fd = new FormData();
            fd.append("file", importFile);
            fd.append("branch", targetBranch);
            const res = await fetch("/api/leads/import", {
                method: "POST",
                credentials: "include",
                headers: { "X-Branch": targetBranch },
                body: fd,
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Import failed", "error");
                setConfirmImportOpen(false);
                setImportFile(null);
                setImportRowEstimate(null);
                if (importInputRef.current)
                    importInputRef.current.value = "";
                return;
            }
            const branchLabel = BRANCH_OPTIONS.find((b) => b.value === targetBranch)?.label || targetBranch;
            toast(`Imported ${d.importedCount} lead(s) to ${branchLabel}${d.skippedCount ? ` (${d.skippedCount} blank skipped)` : ""}`, "success");
            resetImportModal();
            revealNewLeads(targetBranch);
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Import failed", "error");
            setConfirmImportOpen(false);
            setImportFile(null);
            setImportRowEstimate(null);
            if (importInputRef.current)
                importInputRef.current.value = "";
        }
        finally {
            importingRef.current = false;
            setImporting(false);
        }
    }

    async function sendIntroLink(lead) {
        if (!lead.interestedRole) {
            toast("Please select the candidate's Interested Role first", "error");
            return;
        }
        const leadId = lead._id;
        if (sendingIntroRef.current.has(leadId))
            return;
        sendingIntroRef.current.add(leadId);
        setSendingIntroIds(new Set(sendingIntroRef.current));
        try {
            const res = await fetch(`/api/leads/${leadId}/send-intro-link`, {
                method: "POST",
                credentials: "include",
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to generate intro link", "error");
                return;
            }
            try {
                if (d.introUrl)
                    await navigator.clipboard.writeText(d.introUrl);
            }
            catch {
                // Clipboard optional
            }
            if (d.emailSent) {
                toast(`Intro video link emailed to ${lead.email} & copied!`, "success");
            }
            else if (d.emailError) {
                toast(`Intro link copied, but email failed: ${d.emailError}`, "error");
            }
            else {
                toast(`Intro link copied! Add candidate email to auto-send (${lead.name}).`, "info");
            }
            qc.invalidateQueries({ queryKey: ["hiring-leads"] });
            qc.invalidateQueries({ queryKey: ["interviews-pipeline"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to generate intro link", "error");
        }
        finally {
            sendingIntroRef.current.delete(leadId);
            setSendingIntroIds(new Set(sendingIntroRef.current));
        }
    }

    function downloadSampleCsv() {
        const csv = [
            "Name,Phone,Email,City,Experience,Source,Remarks",
            "Rohan Verma,9876543210,rohan@example.com,Ahmedabad,2 Years Sales,Naukri,Good communication",
            "Sneha Patel,9825012345,sneha@example.com,Surat,3 Years BDM,LinkedIn,Immediate joiner",
        ].join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "hiring-leads-sample.csv";
        a.click();
        const timer = setTimeout(() => {
            URL.revokeObjectURL(url);
            csvRevokeTimersRef.current = csvRevokeTimersRef.current.filter((e) => e.url !== url);
        }, 5000);
        csvRevokeTimersRef.current.push({ url, timer });
    }

    async function openOfferSettings() {
        setOfferOpen(true);
        setOfferFile(null);
        if (offerFileInputRef.current)
            offerFileInputRef.current.value = "";
        setOfferSettingsError("");
        setOfferSettingsLoading(true);
        try {
            const res = await fetch("/api/leads/offer-template", { credentials: "include" });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                throw new Error(d.error || `Failed to load offer template (HTTP ${res.status})`);
            }
            setOfferTemplateText(d.templateText || "");
            setOfferFileName(d.fileName || "");
            setHasUploadedPdf(Boolean(d.hasUploadedPdf));
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : "Failed to load offer letter template";
            setOfferSettingsError(msg);
            toast(msg, "error");
        }
        finally {
            setOfferSettingsLoading(false);
        }
    }

    async function saveOfferSettings(e) {
        e.preventDefault();
        if (savingOfferTplRef.current || savingOfferTpl)
            return;
        if (offerSettingsError) {
            toast("Reload the current offer template before saving", "error");
            return;
        }
        if (!offerFile && !offerTemplateText.trim()) {
            toast("Please enter template text or upload an offer letter file", "error");
            return;
        }
        savingOfferTplRef.current = true;
        setSavingOfferTpl(true);
        try {
            let res;
            if (offerFile) {
                const fd = new FormData();
                fd.append("file", offerFile);
                res = await fetch("/api/leads/offer-template", {
                    method: "POST",
                    credentials: "include",
                    body: fd,
                });
            }
            else {
                res = await fetch("/api/leads/offer-template", {
                    method: "POST",
                    credentials: "include",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ templateText: offerTemplateText }),
                });
            }
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to save offer letter template", "error");
                return;
            }
            setOfferTemplateText(d.templateText || "");
            setOfferFileName(d.fileName || "");
            setHasUploadedPdf(Boolean(d.hasUploadedPdf));
            setOfferFile(null);
            if (offerFileInputRef.current)
                offerFileInputRef.current.value = "";
            toast("Offer Letter template saved!", "success");
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to save offer letter template", "error");
        }
        finally {
            savingOfferTplRef.current = false;
            setSavingOfferTpl(false);
        }
    }

    function openScheduleOnly(lead) {
        setScheduleLead(lead);
        setScheduleDate(lead.interviewDate || "");
        setScheduleTime(lead.interviewTime || "");
    }

    async function saveScheduleOnly(e) {
        e.preventDefault();
        if (!scheduleLead || savingScheduleRef.current || savingSchedule)
            return;
        savingScheduleRef.current = true;
        setSavingSchedule(true);
        try {
            const d = await patchLead(
                scheduleLead._id,
                { interviewDate: scheduleDate, interviewTime: scheduleTime, sendOffer: false },
                "Meeting scheduled"
            );
            if (d)
                setScheduleLead(null);
        }
        finally {
            savingScheduleRef.current = false;
            setSavingSchedule(false);
        }
    }

    function openScheduleModal(lead) {
        const sal = lead.joiningSalary || {};
        setEditLead(lead);
        setEditForm({
            email: lead.email || "",
            phone: lead.phone || "",
            interviewDate: lead.interviewDate || "",
            interviewTime: lead.interviewTime || "",
            finalStatus: lead.finalStatus && lead.finalStatus !== "PENDING" ? lead.finalStatus : "",
            dateOfJoining: lead.dateOfJoining || "",
            interestedRole: lead.interestedRole || "",
            remarks: lead.remarks || "",
            joiningSalary: {
                basicMonthly: Number(sal.basicMonthly) || 0,
                hraMonthly: Number(sal.hraMonthly) || 0,
                variableMonthly: Number(sal.variableMonthly) || 0,
                otherAllowanceMonthly: Number(sal.otherAllowanceMonthly) || 0,
                ptMonthly: sal.ptMonthly !== undefined && sal.ptMonthly !== null ? Number(sal.ptMonthly) : 200,
            },
        });
    }

    async function saveScheduleModal(e) {
        e.preventDefault();
        if (!editLead || savingEditRef.current || savingEdit)
            return;
        const cleanEmail = String(editForm.email || "").trim().toLowerCase();
        if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            toast("Please enter a valid email address", "error");
            return;
        }
        const dojEntered = Boolean(editForm.dateOfJoining && editForm.dateOfJoining !== editLead.dateOfJoining);
        const sal = editForm.joiningSalary || {};
        const cleanSalary = {
            basicMonthly: Math.max(0, Number(sal.basicMonthly) || 0),
            hraMonthly: Math.max(0, Number(sal.hraMonthly) || 0),
            variableMonthly: Math.max(0, Number(sal.variableMonthly) || 0),
            otherAllowanceMonthly: Math.max(0, Number(sal.otherAllowanceMonthly) || 0),
            ptMonthly: Math.max(0, Number(sal.ptMonthly) || 0),
        };
        const payload = {
            ...editForm,
            email: cleanEmail,
            phone: String(editForm.phone || "").trim(),
            joiningSalary: cleanSalary,
            isJoiningLetter: false,
            finalStatus: editForm.finalStatus || "PENDING",
        };
        if (dojEntered && cleanEmail) {
            setConfirmSendOffer({ lead: { ...editLead, email: cleanEmail }, payload: { ...payload, sendOffer: true } });
            return;
        }
        savingEditRef.current = true;
        setSavingEdit(true);
        try {
            const d = await patchLead(editLead._id, { ...payload, sendOffer: false }, "Lead schedule & details updated");
            if (d)
                setEditLead(null);
        }
        finally {
            savingEditRef.current = false;
            setSavingEdit(false);
        }
    }

    async function handleExportExcel() {
        if (exportingRef.current || exporting)
            return;
        exportingRef.current = true;
        setExporting(true);
        try {
            const url = `/api/leads?export=1&leadType=${encodeURIComponent(leadTypeFilter)}&callStatus=${encodeURIComponent(callFilter)}&interestedRole=${encodeURIComponent(roleFilter)}&finalStatus=${encodeURIComponent(finalFilter)}&scheduledOnly=${scheduledOnly ? "1" : "0"}&date=${encodeURIComponent(selectedDate)}&interviewDate=${encodeURIComponent(interviewDateFilter)}&search=${encodeURIComponent(debouncedSearch)}`;
            const res = await fetch(url, { credentials: "include" });
            const payload = await parseJsonSafe(res);
            if (!res.ok) {
                toast(payload.error || "Failed to export leads", "error");
                return;
            }
            const rows = payload.leads || [];
            if (!rows.length) {
                toast("No leads match the current filters to export", "info");
                return;
            }
            exportToExcel("hiring-leads.xlsx", "Hiring Leads", [
                { header: "Name", key: "name" },
                { header: "Phone", key: "phone" },
                { header: "Email", key: "email" },
                { header: "City", key: "city" },
                { header: "Experience", key: "experience" },
                { header: "Source", key: "source" },
                { header: "Date", key: "leadDate" },
                { header: "Call Status", key: "callStatus" },
                { header: "Interested Role", key: "interestedRole" },
                { header: "Interview Date", key: "interviewDate" },
                { header: "Interview Time", key: "interviewTime" },
                { header: "Final Status", key: "finalStatus" },
                { header: "Date of Joining", key: "dateOfJoining" },
                { header: "Offer Status", key: "offerStatus" },
                { header: "Remarks", key: "remarks" },
            ], rows.map((l) => ({ ...l, leadDate: formatLeadDate(l) })));
            toast(`Exported ${rows.length} lead(s) to Excel`, "success");
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to export leads", "error");
        }
        finally {
            exportingRef.current = false;
            setExporting(false);
        }
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Hiring Leads &amp; Calling</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Add or import candidate leads, log calls, choose their interested role, send Face Intro Video links, and schedule interviews.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full lg:w-auto">
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={handleExportExcel} loading={exporting} disabled={totalLeads === 0} className="w-full sm:w-auto">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> {exporting ? "Exporting..." : "Export Excel"}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setDailyCallsOpen(true)} className="w-full sm:w-auto">
              <PhoneCall className="w-4 h-4 text-indigo-600"/> Daily Call Log{dailyCallsData?.totalCalls !== undefined ? ` (${dailyCallsData.totalCalls})` : ""}
            </Button>
            <Button variant="outline" size="sm" onClick={openOfferSettings} className="w-full sm:w-auto">
              <FileText className="w-4 h-4 text-sky-600"/> Offer Letter Template
            </Button>
            <Button variant="outline" size="sm" onClick={() => { setImportBranch(branch); setImportOpen(true); }} className="w-full sm:w-auto">
              <Upload className="w-4 h-4"/> Import Excel / CSV
            </Button>
            <Button size="sm" onClick={() => { setAddBranch(branch); setAddOpen(true); }} className="col-span-2 sm:col-span-1 w-full sm:w-auto">
              <Plus className="w-4 h-4"/> Add Candidate
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <button
            type="button"
            onClick={() => { setCallFilter("ALL"); setFinalFilter("ALL"); setScheduledOnly(false); setPage(1); }}
            className="text-left w-full"
          >
            <Card className={`p-4 cursor-pointer transition-all hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600 ${callFilter === "ALL" && finalFilter === "ALL" && !scheduledOnly ? "ring-2 ring-slate-400/60" : ""}`}>
              <p className="text-xs font-semibold text-slate-500">Active Leads</p>
              <p className="text-2xl font-extrabold mt-1">{stats.total}</p>
            </Card>
          </button>
          <button
            type="button"
            onClick={() => { setCallFilter((v) => v === "HOT" ? "ALL" : "HOT"); setFinalFilter("ALL"); setScheduledOnly(false); setPage(1); }}
            className="text-left w-full"
          >
            <Card className={`p-4 cursor-pointer transition-all hover:shadow-md hover:border-rose-300 dark:hover:border-rose-700 ${callFilter === "HOT" ? "ring-2 ring-rose-500/70 bg-rose-50/40 dark:bg-rose-950/20" : ""}`}>
              <p className="text-xs font-semibold text-rose-600">Hot Leads</p>
              <p className="text-2xl font-extrabold mt-1">{stats.hot}</p>
            </Card>
          </button>
          <button
            type="button"
            onClick={() => { setScheduledOnly((v) => !v); setCallFilter("ALL"); setFinalFilter("ALL"); setPage(1); }}
            className="text-left w-full"
          >
            <Card className={`p-4 cursor-pointer transition-all hover:shadow-md hover:border-sky-300 dark:hover:border-sky-700 ${scheduledOnly ? "ring-2 ring-sky-500/70 bg-sky-50/40 dark:bg-sky-950/20" : ""}`}>
              <p className="text-xs font-semibold text-sky-600">Interviews Scheduled</p>
              <p className="text-2xl font-extrabold mt-1">{stats.scheduled}</p>
            </Card>
          </button>
          <button
            type="button"
            onClick={() => { setFinalFilter((v) => v === "SELECTED" ? "ALL" : "SELECTED"); setCallFilter("ALL"); setScheduledOnly(false); setPage(1); }}
            className="text-left w-full"
          >
            <Card className={`p-4 cursor-pointer transition-all hover:shadow-md hover:border-emerald-300 dark:hover:border-emerald-700 ${finalFilter === "SELECTED" ? "ring-2 ring-emerald-500/70 bg-emerald-50/40 dark:bg-emerald-950/20" : ""}`}>
              <p className="text-xs font-semibold text-emerald-600">Final Selected</p>
              <p className="text-2xl font-extrabold mt-1">{stats.selected}</p>
            </Card>
          </button>
          <button
            type="button"
            onClick={() => { setFinalFilter((v) => v === "REJECTED" ? "ALL" : "REJECTED"); setCallFilter("ALL"); setScheduledOnly(false); setPage(1); }}
            className="text-left w-full"
          >
            <Card className={`p-4 cursor-pointer transition-all hover:shadow-md hover:border-rose-300 dark:hover:border-rose-700 ${finalFilter === "REJECTED" ? "ring-2 ring-rose-500/70 bg-rose-50/40 dark:bg-rose-950/20" : ""}`}>
              <p className="text-xs font-semibold text-rose-600">Rejected</p>
              <p className="text-2xl font-extrabold mt-1 text-rose-600">{stats.rejected ?? 0}</p>
            </Card>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {LEAD_TYPE_TABS.map((tab) => {
              const count = tab.value === "ALL" ? typeCounts.all : tab.value === "MASTER_DATA" ? typeCounts.masterData : typeCounts.selectedCandidate;
              const active = leadTypeFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => { setLeadTypeFilter(tab.value); setPage(1); }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${active
                      ? tab.value === "SELECTED_CANDIDATE"
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                          : "bg-sky-600 text-white border-sky-600 shadow-sm"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70"}`}
                >
                  <span>{tab.label}</span>
                  <span className={`px-1.5 py-0.5 rounded-md text-[11px] tabular-nums ${active ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`}>
                    {count.toLocaleString("en-IN")}
                  </span>
                </button>
              );
          })}
        </div>

        <Card className="p-4">
          <div className="flex flex-col xl:flex-row xl:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
              <Input placeholder="Search name, phone, email, city, role, or source..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="pl-10"/>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 xl:flex xl:items-center shrink-0">
              <Select value={leadTypeFilter} onChange={(e) => { setLeadTypeFilter(e.target.value); setPage(1); }} className="xl:w-44">
                <option value="ALL">All Datasets</option>
                <option value="MASTER_DATA">master_data</option>
                <option value="SELECTED_CANDIDATE">selected_candidate</option>
              </Select>
              <Select value={callFilter} onChange={(e) => { setCallFilter(e.target.value); if (e.target.value !== "ALL") setScheduledOnly(false); setPage(1); }} className="xl:w-48">
                <option value="ALL">All Call Status</option>
                {CALL_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
              <Select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} className="xl:w-36">
                <option value="ALL">All Roles</option>
                {ROLE_OPTIONS.filter((r) => r.value).map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </Select>
              <Select value={finalFilter} onChange={(e) => { setFinalFilter(e.target.value); setPage(1); }} className="xl:w-40">
                <option value="ALL">All Final Status</option>
                {FINAL_STATUS_OPTIONS.filter((o) => o.value).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </div>
            {(search.trim() || leadTypeFilter !== "ALL" || callFilter !== "ALL" || roleFilter !== "ALL" || finalFilter !== "ALL" || scheduledOnly || selectedDate || interviewDateFilter) && (
              <Button type="button" size="sm" variant="outline" onClick={() => { setSearch(""); setLeadTypeFilter("ALL"); setCallFilter("ALL"); setRoleFilter("ALL"); setFinalFilter("ALL"); setScheduledOnly(false); setSelectedDate(""); setInterviewDateFilter(""); setPage(1); }} className="h-10 shrink-0">
                <RotateCcw className="w-3.5 h-3.5"/> Clear
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <Label className="mb-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Lead Date:</Label>
              <Input type="date" aria-label="Filter by lead date" value={selectedDate} onChange={(e) => { setSelectedDate(e.target.value); setPage(1); }} className="h-9 w-40 text-xs"/>
              <Button type="button" size="sm" variant={selectedDate === getTodayDate() ? "primary" : "outline"} onClick={() => { setSelectedDate(getTodayDate()); setPage(1); }} className="h-9 text-xs">
                Today
              </Button>
              {selectedDate && (
                <Button type="button" size="sm" variant="ghost" onClick={() => { setSelectedDate(""); setPage(1); }} className="h-9 text-xs text-slate-500">
                  All
                </Button>
              )}
            </div>
            <span className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true"/>
            <div className="flex flex-wrap items-center gap-2">
              <Label className="mb-0 text-xs font-semibold text-sky-600 dark:text-sky-400">Interview Date:</Label>
              <Input type="date" aria-label="Filter by interview date" value={interviewDateFilter} onChange={(e) => { setInterviewDateFilter(e.target.value); setPage(1); }} className="h-9 w-40 text-xs"/>
              <Button type="button" size="sm" variant={interviewDateFilter === getTodayDate() ? "primary" : "outline"} onClick={() => { setInterviewDateFilter(getTodayDate()); setPage(1); }} className="h-9 text-xs">
                Today
              </Button>
              {interviewDateFilter ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => { setInterviewDateFilter(""); setPage(1); }} className="h-9 text-xs text-slate-500">
                  All Interviews
                </Button>
              ) : (
                <span className="text-xs text-slate-400">All interview dates</span>
              )}
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden">
          {!isDesktop && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {isLoading ? (
              <div className="p-4"><BrandedLoader label="Loading hiring leads..."/></div>
            ) : isError ? (
              <div className="p-10 text-center space-y-3">
                <AlertCircle className="w-7 h-7 text-rose-500 mx-auto"/>
                <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">{error?.message || "Failed to load hiring leads."}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
              </div>
            ) : leads.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">
                {selectedDate
                  ? `No hiring leads found for ${selectedDate}. Click "All" to view earlier leads, or import Excel / CSV.`
                  : "No hiring leads found. Import an Excel/CSV file or click \"Add Candidate\"."}
              </p>
            ) : leads.map((lead) => {
              const rowBusy = patchingIds.has(lead._id);
              const sendingIntro = sendingIntroIds.has(lead._id);
              return (
              <div key={lead._id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{lead.name}</span>
                      {lead.leadType && LEAD_TYPE_BADGE[lead.leadType] && (
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${LEAD_TYPE_BADGE[lead.leadType].cls}`}>
                          {LEAD_TYPE_BADGE[lead.leadType].label}
                        </span>
                      )}
                      {lead.candidateOutcome && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          {lead.candidateOutcome}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {[lead.phone, lead.city, lead.experience].filter(Boolean).join(" · ") || "No contact info"}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                      {lead.source && (
                        <span className={`px-1.5 py-0.5 rounded font-semibold ${getSourceBadgeCls(lead.source)}`}>
                          {lead.source}
                        </span>
                      )}
                      <span className="text-slate-500 dark:text-slate-400 font-mono">{formatLeadDate(lead)}</span>
                    </div>
                    {lead.email ? (
                      <p className="text-xs text-sky-600 dark:text-sky-400 break-all">{lead.email}</p>
                    ) : (
                      <button type="button" onClick={() => openScheduleModal(lead)} className="text-xs text-amber-600 dark:text-amber-400 hover:underline font-medium cursor-pointer mt-0.5">
                        + Add Email
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => openScheduleModal(lead)} title="Edit Lead Email & Details">
                      <Pencil className="w-4 h-4 text-sky-600"/>
                    </Button>
                    <Button size="sm" variant="ghost" disabled={deletingLead} onClick={() => setConfirmDelete(lead)} title="Delete Lead">
                      <Trash2 className="w-4 h-4 text-rose-500"/>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="mb-1 text-[10px]">Call Status</Label>
                    <Select
                      value={lead.callStatus || "PENDING"}
                      disabled={rowBusy}
                      onChange={(e) => patchLead(lead._id, { callStatus: e.target.value }, "Call status updated")}
                      className={`h-8 py-1 text-xs font-semibold ${CALL_BADGE_CLS[lead.callStatus || "PENDING"] || ""}`}
                    >
                      {CALL_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </Select>
                  </div>
                  <div>
                    <Label className="mb-1 text-[10px]">Interested Role</Label>
                    <Select
                      value={lead.interestedRole || ""}
                      disabled={rowBusy}
                      onChange={(e) => patchLead(lead._id, { interestedRole: e.target.value }, "Interested role updated")}
                      className="h-8 py-1 text-xs"
                    >
                      {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      {lead.interestedRole && !ROLE_OPTIONS.some((o) => o.value === lead.interestedRole) && (
                        <option value={lead.interestedRole}>{lead.interestedRole}</option>
                      )}
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <Label className="mb-1 text-[10px]">Remark</Label>
                    <LeadRemarkCell compact leadId={lead._id} value={lead.remarks} disabled={rowBusy} onSave={patchLead}/>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {lead.phone && (
                      <a
                        href={`tel:${String(lead.phone).replace(/[^\d+]/g, "")}`}
                        onClick={() => logLeadCall(lead)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 font-semibold"
                      >
                        <PhoneCall className="w-3.5 h-3.5"/> Call
                      </a>
                    )}
                    <Button size="sm" variant="outline" loading={sendingIntro} onClick={() => sendIntroLink(lead)} title="Send / Copy Intro Video Link">
                      <Video className="w-3.5 h-3.5 text-indigo-600"/> {sendingIntro ? "Sending..." : lead.screeningStatus && lead.screeningStatus !== "NOT_SENT" ? "Intro Sent" : "Intro Link"}
                    </Button>
                    {(lead.callCount || 0) > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold tabular-nums">
                        Called {lead.callCount}x
                      </span>
                    )}
                  </div>
                  <button type="button" onClick={() => openScheduleOnly(lead)} className="inline-flex items-center gap-1 text-sky-600 font-semibold cursor-pointer">
                    <CalendarClock className="w-3.5 h-3.5"/>
                    {lead.interviewDate ? `${lead.interviewDate}${lead.interviewTime ? ` · ${lead.interviewTime}` : ""}` : "Schedule"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 items-end pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <Label className="mb-1 text-[10px]">Final Status</Label>
                    <Select
                      value={lead.finalStatus && lead.finalStatus !== "PENDING" ? lead.finalStatus : (lead.pipelineStage === "REJECTED" ? "REJECTED" : "")}
                      disabled={rowBusy}
                      onChange={(e) => handleInlineFinalStatus(lead, e.target.value)}
                      className={`h-8 py-1 text-xs ${(lead.finalStatus === "REJECTED" || lead.pipelineStage === "REJECTED") ? "font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-200 dark:border-rose-800" : ""}`}
                    >
                      {FINAL_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </Select>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <button type="button" onClick={() => openScheduleModal(lead)} className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer">
                      {lead.dateOfJoining ? `DOJ: ${lead.dateOfJoining}` : "+ Set Joining Date"}
                    </button>
                    {lead.dateOfJoining && lead.email && (
                      <Button size="sm" variant="outline" onClick={() => setConfirmSendOffer({ lead, payload: { sendOffer: true } })}>
                        <Mail className="w-3.5 h-3.5 text-sky-600"/> {lead.offerStatus === "SENT" ? "Resend" : "Offer"}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              );
            })}
          </div>
          )}

          {isDesktop && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase text-slate-500 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3 whitespace-nowrap">Date</th>
                  <th className="px-4 py-3 whitespace-nowrap">Source</th>
                  <th className="px-4 py-3">Call Status</th>
                  <th className="px-4 py-3">Remark</th>
                  <th className="px-4 py-3">Interested Role</th>
                  <th className="px-4 py-3">Intro Video</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Final Status</th>
                  <th className="px-4 py-3">Joining &amp; Offer</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {isLoading ? (
                  <tr><td colSpan={11}><BrandedLoader label="Loading hiring leads..."/></td></tr>
                ) : isError ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <AlertCircle className="w-6 h-6 text-rose-500"/>
                        <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">{error?.message || "Failed to load hiring leads."}</p>
                        <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
                      </div>
                    </td>
                  </tr>
                ) : leads.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-12 text-center text-slate-500">
                      {selectedDate ? (
                        <>No leads found for <strong>{selectedDate}</strong>. Click <strong>All</strong> to view earlier leads, or use <strong>Import Excel / CSV</strong> / <strong>Add Candidate</strong>.</>
                      ) : (
                        <>No leads found. Click <strong>Import Excel / CSV</strong> or <strong>Add Candidate</strong> to begin.</>
                      )}
                    </td>
                  </tr>
                ) : leads.map((lead) => {
                  const rowBusy = patchingIds.has(lead._id);
                  const sendingIntro = sendingIntroIds.has(lead._id);
                  return (
                  <tr key={lead._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                    <td className="px-4 py-3.5 min-w-52">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-bold text-slate-900 dark:text-white">{lead.name}</p>
                        {lead.leadType && LEAD_TYPE_BADGE[lead.leadType] && (
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${LEAD_TYPE_BADGE[lead.leadType].cls}`}>
                            {LEAD_TYPE_BADGE[lead.leadType].label}
                          </span>
                        )}
                        {lead.candidateOutcome && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            {lead.candidateOutcome}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span>{lead.phone || "No phone"} {lead.city ? `· ${lead.city}` : ""}</span>
                        {lead.phone && (
                          <a
                            href={`tel:${String(lead.phone).replace(/[^\d+]/g, "")}`}
                            onClick={() => logLeadCall(lead)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 font-semibold hover:bg-emerald-100"
                            title={`Call ${lead.phone}`}
                          >
                            <PhoneCall className="w-3 h-3"/> Call
                          </a>
                        )}
                      </p>
                      {lead.email ? (
                        <p className="text-xs text-sky-600 dark:text-sky-400 truncate max-w-52">{lead.email}</p>
                      ) : (
                        <button type="button" onClick={() => openScheduleModal(lead)} className="text-xs text-amber-600 dark:text-amber-400 hover:underline font-medium cursor-pointer">
                          + Add Email
                        </button>
                      )}
                      {(lead.experience || lead.offerSalaryFix) && (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {[lead.experience, lead.offerSalaryFix ? `Offer: ${lead.offerSalaryFix}${lead.offerVariable ? ` + ${lead.offerVariable} var` : ""}` : ""].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatLeadDate(lead)}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {lead.source ? (
                        <span className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold ${getSourceBadgeCls(lead.source)}`}>
                          {lead.source}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="space-y-1.5">
                        <Select
                          value={lead.callStatus || "PENDING"}
                          disabled={rowBusy}
                          onChange={(e) => patchLead(lead._id, { callStatus: e.target.value }, "Call status updated")}
                          className={`w-44 h-8 py-1 text-xs font-semibold ${CALL_BADGE_CLS[lead.callStatus || "PENDING"] || ""}`}
                        >
                          {CALL_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </Select>
                        {(lead.callCount || 0) > 0 && (
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold tabular-nums">
                              Called {lead.callCount}x
                            </span>
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <LeadRemarkCell leadId={lead._id} value={lead.remarks} disabled={rowBusy} onSave={patchLead}/>
                    </td>

                    <td className="px-4 py-3.5">
                      <Select
                        value={lead.interestedRole || ""}
                        disabled={rowBusy}
                        onChange={(e) => patchLead(lead._id, { interestedRole: e.target.value }, "Interested role updated")}
                        className="w-36 h-8 py-1 text-xs"
                      >
                        {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      {lead.interestedRole && !ROLE_OPTIONS.some((o) => o.value === lead.interestedRole) && (
                        <option value={lead.interestedRole}>{lead.interestedRole}</option>
                      )}
                      </Select>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        loading={sendingIntro}
                        onClick={() => sendIntroLink(lead)}
                        title="Send / Copy Face Intro Video Link"
                      >
                        <Video className="w-3.5 h-3.5 text-indigo-600"/> {sendingIntro ? "Sending..." : lead.screeningStatus && lead.screeningStatus !== "NOT_SENT" ? "Intro Sent" : "Intro Link"}
                      </Button>
                    </td>

                    <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                      {lead.interviewDate ? (
                        <button type="button" onClick={() => openScheduleOnly(lead)} className="text-left hover:underline cursor-pointer">
                          <div className="font-mono font-semibold text-slate-800 dark:text-slate-100">{lead.interviewDate}</div>
                          {lead.interviewTime && <div className="text-slate-500">{lead.interviewTime}</div>}
                        </button>
                      ) : (
                        <button type="button" onClick={() => openScheduleOnly(lead)} className="inline-flex items-center gap-1 text-sky-600 hover:underline font-medium cursor-pointer">
                          <CalendarClock className="w-3.5 h-3.5"/> Schedule
                        </button>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <Select
                        value={lead.finalStatus && lead.finalStatus !== "PENDING" ? lead.finalStatus : (lead.pipelineStage === "REJECTED" ? "REJECTED" : "")}
                        disabled={rowBusy}
                        onChange={(e) => handleInlineFinalStatus(lead, e.target.value)}
                        className={`w-36 h-8 py-1 text-xs ${(lead.finalStatus === "REJECTED" || lead.pipelineStage === "REJECTED") ? "font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-200 dark:border-rose-800" : ""}`}
                      >
                        {FINAL_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </Select>
                    </td>

                    <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                      <div className="space-y-1">
                        {lead.dateOfJoining ? (
                          <button type="button" onClick={() => openScheduleModal(lead)} className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer block">
                            DOJ: {lead.dateOfJoining}
                          </button>
                        ) : (
                          <button type="button" onClick={() => openScheduleModal(lead)} className="text-slate-500 hover:text-sky-600 hover:underline cursor-pointer block">
                            + Set Joining Date
                          </button>
                        )}
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={lead.offerStatus || "NOT_SENT"}/>
                          {lead.dateOfJoining && (
                            <a href={`/api/leads/${lead._id}/offer-pdf`} target="_blank" rel="noopener noreferrer" className="text-sky-600 hover:underline font-medium">
                              PDF
                            </a>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openScheduleModal(lead)}
                          title="Edit Lead Email & Details"
                        >
                          <Pencil className="w-3.5 h-3.5 text-sky-600"/>
                          Edit
                        </Button>
                        {lead.dateOfJoining && lead.email && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setConfirmSendOffer({ lead, payload: { sendOffer: true } })}
                            title={lead.offerStatus === "SENT" ? "Resend Offer Letter & Onboarding Link" : "Send Offer Letter & Onboarding Link"}
                          >
                            <Mail className="w-3.5 h-3.5 text-sky-600"/>
                            {lead.offerStatus === "SENT" ? "Resend" : "Send Offer"}
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" disabled={deletingLead} onClick={() => setConfirmDelete(lead)} title="Delete Lead">
                          <Trash2 className="w-4 h-4 text-rose-500"/>
                        </Button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
          <Pagination page={page} totalItems={totalLeads} pageSize={PAGE_SIZE} onPageChange={setPage}/>
        </Card>

        {/* Add Lead Modal */}
        <Modal open={addOpen} onClose={() => !addingLead && setAddOpen(false)} disableClose={addingLead} title="Add Hiring Lead">
          <form onSubmit={handleAddLead} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label required>Candidate Name</Label>
                <Input value={newLead.name} onChange={(e) => setNewLead((p) => ({ ...p, name: e.target.value }))} required/>
              </div>
              <div>
                <Label>Phone Number</Label>
                <Input value={newLead.phone} onChange={(e) => setNewLead((p) => ({ ...p, phone: e.target.value }))}/>
              </div>
              <div>
                <Label>Email Address</Label>
                <Input type="email" value={newLead.email} onChange={(e) => setNewLead((p) => ({ ...p, email: e.target.value }))}/>
              </div>
              <div>
                <Label>City / Location</Label>
                <Input value={newLead.city} onChange={(e) => setNewLead((p) => ({ ...p, city: e.target.value }))}/>
              </div>
              <div>
                <Label>Experience / Background</Label>
                <Input value={newLead.experience} onChange={(e) => setNewLead((p) => ({ ...p, experience: e.target.value }))} placeholder="e.g. 2 yrs Sales"/>
              </div>
              <div>
                <Label>Lead Source</Label>
                <Input value={newLead.source} onChange={(e) => setNewLead((p) => ({ ...p, source: e.target.value }))} placeholder="e.g. Naukri / LinkedIn"/>
              </div>
            </div>
              <div>
                <Label>Branch</Label>
                <Select value={addBranch} onChange={(e) => setAddBranch(e.target.value)}>
                  {BRANCH_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Notes / Remarks</Label>
                <Textarea rows={2} value={newLead.remarks} onChange={(e) => setNewLead((p) => ({ ...p, remarks: e.target.value }))}/>
              </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" disabled={addingLead} onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" loading={addingLead}>{addingLead ? "Adding..." : "Add Lead"}</Button>
            </div>
          </form>
        </Modal>

        {/* Import Excel / CSV Modal */}
        <Modal open={importOpen} onClose={() => !importing && resetImportModal()} disableClose={importing} title="Import Hiring Leads (Excel / CSV)">
          <form onSubmit={handleRequestImport} className="space-y-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
              <p className="font-semibold text-slate-800 dark:text-white">Supported Columns:</p>
              <p><code>Name</code> (required), <code>Phone</code>, <code>Email</code>, <code>City</code>, <code>Experience</code>, <code>Source</code>, <code>Remarks</code></p>
              <button type="button" onClick={downloadSampleCsv} className="inline-flex items-center gap-1 text-sky-600 hover:underline font-semibold cursor-pointer">
                <Download className="w-3.5 h-3.5"/> Download Sample CSV
              </button>
            </div>
            <div>
              <Label required>Branch</Label>
              <Select value={importBranch} onChange={(e) => setImportBranch(e.target.value)}>
                {BRANCH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label required>Select Excel (.xlsx, .xls) or CSV (.csv) File</Label>
              <Input
                ref={importInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={async (e) => {
                    const file = e.target.files?.[0] || null;
                    setImportFile(file);
                    setImportRowEstimate(null);
                    if (file && file.name.toLowerCase().endsWith(".csv")) {
                        try {
                            const text = await file.text();
                            const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
                            setImportRowEstimate(Math.max(0, lines.length - 1));
                        }
                        catch {
                            setImportRowEstimate(null);
                        }
                    }
                }}
                required
                className="pt-1.5"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={importing} onClick={resetImportModal}>Cancel</Button>
              <Button type="submit" disabled={!importFile || importing}>Review &amp; Import</Button>
            </div>
          </form>
        </Modal>

        {/* Confirm Bulk Import Modal */}
        <ConfirmModal
          open={confirmImportOpen}
          onClose={() => setConfirmImportOpen(false)}
          onConfirm={handleImportExcel}
          title="Confirm Bulk Lead Import"
          message={importFile
            ? `Import leads from "${importFile.name}" into ${BRANCH_OPTIONS.find((b) => b.value === importBranch)?.label || importBranch} (${Math.max(1, Math.round(importFile.size / 1024))} KB${importRowEstimate !== null ? `, ~${importRowEstimate} data row(s)` : ""})? Blank rows will be skipped.`
            : "Proceed with importing leads?"}
          confirmLabel="Start Import"
          loading={importing}
        />

        {/* Offer Letter Template Settings Modal */}
        <Modal open={offerOpen} onClose={closeOfferModal} disableClose={savingOfferTpl} title="Offer Letter Template Settings (HR)" maxWidth="max-w-2xl">
          {offerSettingsLoading ? (
            <BrandedLoader label="Loading offer letter template..."/>
          ) : offerSettingsError ? (
            <div className="py-6 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-rose-500 mx-auto"/>
              <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{offerSettingsError}</p>
              <p className="text-xs text-slate-500">Saving is disabled to prevent overwriting the live template with blank content.</p>
              <div className="flex justify-center gap-2 pt-1">
                <Button type="button" variant="outline" onClick={closeOfferModal}>Close</Button>
                <Button type="button" onClick={openOfferSettings}>Retry Load</Button>
              </div>
            </div>
          ) : (
          <form onSubmit={saveOfferSettings} className="space-y-4">
            <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800 p-3.5 text-xs text-slate-700 dark:text-slate-200 space-y-1">
              <p className="font-bold text-sky-800 dark:text-sky-300">Automatic Name &amp; Joining Date Swap</p>
              <p>
                Use placeholders like <code>{"{{NAME}}"}</code>, <code>{"{{ROLE}}"}</code>, <code>{"{{DATE_OF_JOINING}}"}</code>, and <code>{"{{COMPANY_NAME}}"}</code>.
                When HR fills a candidate&apos;s Date of Joining, the Offer Letter PDF (with CorporateMart logo) + Onboarding Form link are automatically emailed.
              </p>
              {offerFileName && (
                <p className="pt-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                  Active Uploaded File: {offerFileName} {hasUploadedPdf ? "(Attached as PDF Annexure)" : "(Extracted into template)"}
                </p>
              )}
            </div>

            <div>
              <Label>Upload Offer Letter File (.docx, .txt, .html, or .pdf)</Label>
              <Input ref={offerFileInputRef} type="file" accept=".pdf,.docx,.txt,.html,.htm" onChange={(e) => setOfferFile(e.target.files?.[0] || null)} className="pt-1.5"/>
              <p className="text-[11px] text-slate-500 mt-1">
                Uploading a <code>.docx</code>, <code>.txt</code>, or <code>.html</code> extracts your text so <code>{"{{NAME}}"}</code> swaps automatically inside the CorporateMart PDF.
              </p>
            </div>

            <div>
              <Label>Offer Letter Body Template</Label>
              <Textarea rows={10} value={offerTemplateText} onChange={(e) => setOfferTemplateText(e.target.value)} className="font-mono text-xs"/>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <a href="/api/leads/offer-template/preview" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 hover:underline">
                <FileText className="w-4 h-4"/> Preview Sample Offer PDF
              </a>
              <div className="flex gap-2">
                <Button type="button" variant="outline" disabled={savingOfferTpl} onClick={closeOfferModal}>Close</Button>
                <Button type="submit" loading={savingOfferTpl} disabled={Boolean(offerSettingsError) || (!offerFile && !offerTemplateText.trim())}>{savingOfferTpl ? "Saving..." : "Save Offer Template"}</Button>
              </div>
            </div>
          </form>
          )}
        </Modal>

        {/* Simple Schedule Modal (Meeting Date & Time only) */}
        <Modal open={Boolean(scheduleLead)} onClose={() => !savingSchedule && setScheduleLead(null)} disableClose={savingSchedule} title={scheduleLead ? `Schedule Meeting · ${scheduleLead.name}` : ""} maxWidth="max-w-md">
          {scheduleLead && (
            <form onSubmit={saveScheduleOnly} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label required>Meeting Date</Label>
                  <Input type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} required/>
                </div>
                <div>
                  <Label>Meeting Time</Label>
                  <Input type="time" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)}/>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={savingSchedule} onClick={() => setScheduleLead(null)}>Cancel</Button>
                <Button type="submit" loading={savingSchedule}>
                  <CalendarClock className="w-3.5 h-3.5"/>
                  {savingSchedule ? "Saving..." : "Save Schedule"}
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Final Status & Joining Modal */}
        <Modal open={Boolean(editLead)} onClose={() => !savingEdit && setEditLead(null)} disableClose={savingEdit} title={editLead ? `Edit Lead & Details · ${editLead.name}` : ""}>
          {editLead && (
            <form onSubmit={saveScheduleModal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Candidate Email</Label>
                  <Input
                    type="email"
                    placeholder="name@gmail.com"
                    value={editForm.email}
                    onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Phone Number</Label>
                  <Input
                    type="text"
                    placeholder="9876543210"
                    value={editForm.phone}
                    onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Interested Role</Label>
                  <Select value={editForm.interestedRole} onChange={(e) => setEditForm((p) => ({ ...p, interestedRole: e.target.value }))}>
                    {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    {editForm.interestedRole && !ROLE_OPTIONS.some((o) => o.value === editForm.interestedRole) && (
                      <option value={editForm.interestedRole}>{editForm.interestedRole}</option>
                    )}
                  </Select>
                </div>
                <div>
                  <Label>Final Status</Label>
                  <Select value={editForm.finalStatus} onChange={(e) => setEditForm((p) => ({ ...p, finalStatus: e.target.value }))}>
                    {FINAL_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                </div>
                <div>
                  <Label>Interview Date</Label>
                  <Input type="date" value={editForm.interviewDate} onChange={(e) => setEditForm((p) => ({ ...p, interviewDate: e.target.value }))}/>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-3">
                <Label className="text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 mb-0">
                  <UserCheck className="w-4 h-4"/> Date of Joining (Triggers Offer Letter + Onboarding Link)
                </Label>
                <Input type="date" value={editForm.dateOfJoining} onChange={(e) => setEditForm((p) => ({ ...p, dateOfJoining: e.target.value }))}/>
                {!String(editForm.email || "").trim() && (
                  <p className="text-[11px] text-amber-600">Note: Candidate email is missing — add email above before sending offer letter.</p>
                )}
                <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-800/50 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    Salary Structure (Monthly ₹ — included in Offer Letter PDF)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div>
                      <Label className="text-[10px]">Basic Salary</Label>
                      <Input type="number" min={0} value={editForm.joiningSalary?.basicMonthly ?? 0} onChange={(e) => setEditForm((p) => ({ ...p, joiningSalary: { ...p.joiningSalary, basicMonthly: e.target.value } }))}/>
                    </div>
                    <div>
                      <Label className="text-[10px]">HRA</Label>
                      <Input type="number" min={0} value={editForm.joiningSalary?.hraMonthly ?? 0} onChange={(e) => setEditForm((p) => ({ ...p, joiningSalary: { ...p.joiningSalary, hraMonthly: e.target.value } }))}/>
                    </div>
                    <div>
                      <Label className="text-[10px]">Bonus / Variable</Label>
                      <Input type="number" min={0} value={editForm.joiningSalary?.variableMonthly ?? 0} onChange={(e) => setEditForm((p) => ({ ...p, joiningSalary: { ...p.joiningSalary, variableMonthly: e.target.value } }))}/>
                    </div>
                    <div>
                      <Label className="text-[10px]">Other Allowance</Label>
                      <Input type="number" min={0} value={editForm.joiningSalary?.otherAllowanceMonthly ?? 0} onChange={(e) => setEditForm((p) => ({ ...p, joiningSalary: { ...p.joiningSalary, otherAllowanceMonthly: e.target.value } }))}/>
                    </div>
                    <div>
                      <Label className="text-[10px]">PT Deduction</Label>
                      <Input type="number" min={0} value={editForm.joiningSalary?.ptMonthly ?? 200} onChange={(e) => setEditForm((p) => ({ ...p, joiningSalary: { ...p.joiningSalary, ptMonthly: e.target.value } }))}/>
                    </div>
                  </div>
                  {(() => {
                      const s = editForm.joiningSalary || {};
                      const grossM = (Number(s.basicMonthly) || 0) + (Number(s.hraMonthly) || 0) + (Number(s.variableMonthly) || 0) + (Number(s.otherAllowanceMonthly) || 0);
                      const netM = Math.max(0, grossM - (Number(s.ptMonthly) || 0));
                      return grossM > 0 ? (
                        <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold pt-1 text-slate-700 dark:text-slate-200 tabular-nums">
                          <span>Gross: ₹{grossM.toLocaleString("en-IN")}/mo (CTC: ₹{(grossM * 12).toLocaleString("en-IN")}/yr)</span>
                          <span className="text-emerald-700 dark:text-emerald-400">Net: ₹{netM.toLocaleString("en-IN")}/mo</span>
                        </div>
                      ) : null;
                  })()}
                </div>
              </div>

              <div>
                <Label>HR Remarks</Label>
                <Textarea rows={2} value={editForm.remarks} onChange={(e) => setEditForm((p) => ({ ...p, remarks: e.target.value }))}/>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={savingEdit} onClick={() => setEditLead(null)}>Cancel</Button>
                <Button type="submit" loading={savingEdit}>
                  <Send className="w-3.5 h-3.5"/>
                  {savingEdit ? "Saving..." : "Save Details"}
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Confirm Inline Final Status Switch */}
        <ConfirmModal
          open={Boolean(confirmFinalChange)}
          onClose={() => setConfirmFinalChange(null)}
          title={confirmFinalChange?.finalStatus === "REJECTED" ? "Mark Lead as Rejected?" : "Mark Lead as Selected?"}
          message={`Change final status for "${confirmFinalChange?.lead?.name}" to ${confirmFinalChange?.finalStatus}?`}
          confirmLabel={confirmFinalChange?.finalStatus === "REJECTED" ? "Confirm Reject" : "Confirm Select"}
          variant={confirmFinalChange?.finalStatus === "REJECTED" ? "danger" : "primary"}
          loading={Boolean(confirmFinalChange && patchingIds.has(confirmFinalChange.lead._id))}
          onConfirm={async () => {
              if (!confirmFinalChange)
                  return;
              const { lead, finalStatus } = confirmFinalChange;
              const d = await patchLead(lead._id, { finalStatus }, "Final status updated");
              if (d)
                  setConfirmFinalChange(null);
          }}
        />

        {/* Preview & Confirm Send Offer Letter Modal */}
        <DocumentPreviewSendModal
          open={Boolean(confirmSendOffer)}
          onClose={() => setConfirmSendOffer(null)}
          title={`Preview Offer Letter · ${confirmSendOffer?.lead?.name || ""}`}
          recipientEmail={confirmSendOffer?.payload?.email || confirmSendOffer?.lead?.email || ""}
          filename={`Offer-Letter-${String(confirmSendOffer?.lead?.name || "Candidate").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`}
          pdfRequest={confirmSendOffer ? {
              url: `/api/leads/${confirmSendOffer.lead._id}/letter-preview`,
              method: "POST",
              body: {
                  role: confirmSendOffer.payload?.interestedRole || confirmSendOffer.lead.interestedRole || "",
                  dateOfJoining: confirmSendOffer.payload?.dateOfJoining || confirmSendOffer.lead.dateOfJoining || "",
                  joiningSalary: confirmSendOffer.payload?.joiningSalary || confirmSendOffer.lead.joiningSalary || undefined,
                  isJoiningLetter: false,
              },
          } : null}
          showBrandSelector
          confirmLabel="Confirm & Send Offer Letter"
          sending={savingEdit}
          onConfirmSend={async (selectedBrand) => {
              if (!confirmSendOffer || savingEditRef.current || savingEdit)
                  return;
              savingEditRef.current = true;
              setSavingEdit(true);
              try {
                  const d = await patchLead(confirmSendOffer.lead._id, {
                      ...confirmSendOffer.payload,
                      offerBrand: selectedBrand || "CORPORATE_MART",
                  });
                  if (d) {
                      setConfirmSendOffer(null);
                      setEditLead(null);
                  }
              }
              finally {
                  savingEditRef.current = false;
                  setSavingEdit(false);
              }
          }}
        />

        {/* Confirm Delete Lead Modal */}
        <ConfirmModal
          open={Boolean(confirmDelete)}
          onClose={() => setConfirmDelete(null)}
          title="Delete Hiring Lead?"
          message={`Remove "${confirmDelete?.name}" from the hiring leads list?`}
          confirmLabel="Delete"
          variant="danger"
          loading={deletingLead}
          onConfirm={async () => {
              if (!confirmDelete || deletingLeadRef.current || deletingLead)
                  return;
              deletingLeadRef.current = true;
              setDeletingLead(true);
              try {
                  const res = await fetch(`/api/leads/${confirmDelete._id}`, { method: "DELETE", credentials: "include" });
                  const d = await parseJsonSafe(res);
                  if (!res.ok) {
                      toast(d.error || "Failed to delete lead", "error");
                      return;
                  }
                  toast("Lead removed", "info");
                  setConfirmDelete(null);
                  qc.invalidateQueries({ queryKey: ["hiring-leads"] });
                  qc.invalidateQueries({ queryKey: ["leads-daily-calls"] });
              }
              catch (err) {
                  toast(err instanceof Error ? err.message : "Failed to delete lead", "error");
              }
              finally {
                  deletingLeadRef.current = false;
                  setDeletingLead(false);
              }
          }}
        />

        {/* Daily Calls Log Modal */}
        <Modal open={dailyCallsOpen} onClose={() => setDailyCallsOpen(false)} title="Daily Calls Report" maxWidth="max-w-3xl">
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Label className="mb-0 whitespace-nowrap">Date</Label>
                <Input type="date" value={dailyCallsDate} onChange={(e) => setDailyCallsDate(e.target.value || getTodayDate())} className="w-full sm:w-44 h-9 text-xs"/>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 text-center">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <p className="text-[11px] text-slate-500 font-semibold">Total Calls</p>
                <p className="text-lg font-extrabold tabular-nums">{dailyCallsData?.totalCalls ?? 0}</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <p className="text-[11px] text-slate-500 font-semibold">Candidates</p>
                <p className="text-lg font-extrabold tabular-nums">{dailyCallsData?.uniqueLeads ?? 0}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-2.5">
                <p className="text-[11px] text-emerald-600 font-semibold">Interested</p>
                <p className="text-lg font-extrabold text-emerald-600 tabular-nums">{dailyCallsData?.breakdown?.INTERESTED ?? 0}</p>
              </div>
              <div className="rounded-xl bg-sky-50 dark:bg-sky-950/30 p-2.5">
                <p className="text-[11px] text-sky-600 font-semibold">Scheduled</p>
                <p className="text-lg font-extrabold text-sky-600 tabular-nums">{dailyCallsData?.breakdown?.INTERVIEW_SCHEDULED ?? 0}</p>
              </div>
              <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/30 p-2.5">
                <p className="text-[11px] text-indigo-600 font-semibold">Re-scheduled</p>
                <p className="text-lg font-extrabold text-indigo-600 tabular-nums">{dailyCallsData?.breakdown?.INTERVIEW_RESCHEDULED ?? 0}</p>
              </div>
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 p-2.5">
                <p className="text-[11px] text-rose-600 font-semibold">Hot</p>
                <p className="text-lg font-extrabold text-rose-600 tabular-nums">{dailyCallsData?.breakdown?.HOT ?? 0}</p>
              </div>
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 p-2.5">
                <p className="text-[11px] text-amber-600 font-semibold">Warm</p>
                <p className="text-lg font-extrabold text-amber-600 tabular-nums">{dailyCallsData?.breakdown?.WARM ?? 0}</p>
              </div>
              <div className="rounded-xl bg-purple-50 dark:bg-purple-950/30 p-2.5">
                <p className="text-[11px] text-purple-600 font-semibold">Not Pick Up</p>
                <p className="text-lg font-extrabold text-purple-600 tabular-nums">{dailyCallsData?.breakdown?.NOT_PICKUP ?? 0}</p>
              </div>
              <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-2.5">
                <p className="text-[11px] text-slate-600 dark:text-slate-300 font-semibold">Not Int. / Lost</p>
                <p className="text-lg font-extrabold tabular-nums">{(dailyCallsData?.breakdown?.NOT_INTERESTED ?? 0) + (dailyCallsData?.breakdown?.LOST ?? 0)}</p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-80 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                  <tr>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Candidate</th>
                    <th className="px-3 py-2.5">Role</th>
                    <th className="px-3 py-2.5">Outcome</th>
                    <th className="px-3 py-2.5 text-center">Attempts</th>
                    <th className="px-3 py-2.5">Called By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {dailyCallsLoading ? (
                    <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-500">Loading daily calls...</td></tr>
                  ) : dailyCallsError ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center">
                        <div className="flex flex-col items-center gap-2">
                          <p className="text-rose-600 dark:text-rose-400 font-medium">{dailyCallsErr?.message || "Failed to load daily calls."}</p>
                          <Button type="button" size="sm" variant="outline" onClick={() => refetchDailyCalls()}>Retry</Button>
                        </div>
                      </td>
                    </tr>
                  ) : !(dailyCallsData?.calls?.length) ? (
                    <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-500">No calls logged on {dailyCallsDate} yet.</td></tr>
                  ) : dailyCallsData.calls.map((c) => {
                    const calledDate = formatDateOnly(c.calledAt);
                    return (
                    <tr key={c._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                      <td className="px-3 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                        {calledDate}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{c.name}</div>
                        <div className="text-slate-500">{c.phone || c.email || "-"}</div>
                      </td>
                      <td className="px-3 py-2.5">{c.interestedRole || "-"}</td>
                      <td className="px-3 py-2.5">
                        <span className={`px-2 py-0.5 rounded-md font-semibold ${CALL_BADGE_CLS[c.status] || "bg-slate-100 text-slate-700"}`}>
                          {CALL_STATUS_OPTIONS.find((o) => o.value === c.status)?.label || c.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums">{c.callCount ?? 0}x</td>
                      <td className="px-3 py-2.5 text-slate-500">{c.calledByName || "-"}</td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </Modal>
      </div>
    );
}
