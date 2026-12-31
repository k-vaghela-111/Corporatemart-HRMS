import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Download, FileSpreadsheet, FileText, Mail, PhoneCall, Plus, RotateCcw, Search, Send, Trash2, Upload, UserCheck, Video } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, Select, StatusBadge, Textarea } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { useBranch, useToast } from "../components/providers";
import { exportToExcel } from "../lib/export-excel";
import { getTodayDate, JOB_ROLES } from "../lib/utils";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";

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
    const raw = lead?.selectionDate || lead?.createdAt;
    if (!raw)
        return "-";
    const d = new Date(raw);
    if (isNaN(d.getTime()))
        return String(raw).slice(0, 10);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

const PAGE_SIZE = 20;

export default function LeadsPage() {
    const qc = useQueryClient();
    const { toast } = useToast();
    const { branch } = useBranch();
    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const isAdmin = meData?.user?.role === "ADMIN";
    const [exporting, setExporting] = useState(false);

    const [search, setSearch] = useState("");
    const deferredSearch = useDeferredValue(search);
    const [leadTypeFilter, setLeadTypeFilter] = useState("ALL");
    const [callFilter, setCallFilter] = useState("ALL");
    const [roleFilter, setRoleFilter] = useState("ALL");
    const [finalFilter, setFinalFilter] = useState("ALL");
    const [scheduledOnly, setScheduledOnly] = useState(false);
    const [selectedDate, setSelectedDate] = useState("");
    const [page, setPage] = useState(1);

    const [addOpen, setAddOpen] = useState(false);
    const [newLead, setNewLead] = useState({ name: "", phone: "", email: "", city: "", experience: "", source: "", remarks: "" });
    const [addingLead, setAddingLead] = useState(false);

    const [importOpen, setImportOpen] = useState(false);
    const [importFile, setImportFile] = useState(null);
    const [importing, setImporting] = useState(false);

    const [offerOpen, setOfferOpen] = useState(false);
    const [offerTemplateText, setOfferTemplateText] = useState("");
    const [offerFileName, setOfferFileName] = useState("");
    const [hasUploadedPdf, setHasUploadedPdf] = useState(false);
    const [offerFile, setOfferFile] = useState(null);
    const [savingOfferTpl, setSavingOfferTpl] = useState(false);

    const [editLead, setEditLead] = useState(null);
    const [scheduleLead, setScheduleLead] = useState(null);
    const [scheduleDate, setScheduleDate] = useState("");
    const [scheduleTime, setScheduleTime] = useState("");
    const [savingSchedule, setSavingSchedule] = useState(false);
    const [editForm, setEditForm] = useState({
        interviewDate: "",
        interviewTime: "",
        finalStatus: "",
        dateOfJoining: "",
        interestedRole: "",
        remarks: "",
    });
    const [savingEdit, setSavingEdit] = useState(false);
    const [confirmSendOffer, setConfirmSendOffer] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [sendingIntroId, setSendingIntroId] = useState("");
    const [deletingLead, setDeletingLead] = useState(false);
    const [dailyCallsOpen, setDailyCallsOpen] = useState(false);
    const [dailyCallsDate, setDailyCallsDate] = useState(getTodayDate());

    useEffect(() => {
        setPage(1);
    }, [branch]);

    const { data, isLoading } = useQuery({
        queryKey: ["hiring-leads", branch, leadTypeFilter, callFilter, roleFilter, finalFilter, scheduledOnly, selectedDate, deferredSearch, page],
        queryFn: () => fetch(`/api/leads?leadType=${encodeURIComponent(leadTypeFilter)}&callStatus=${encodeURIComponent(callFilter)}&interestedRole=${encodeURIComponent(roleFilter)}&finalStatus=${encodeURIComponent(finalFilter)}&scheduledOnly=${scheduledOnly ? "1" : "0"}&date=${encodeURIComponent(selectedDate)}&search=${encodeURIComponent(deferredSearch)}&page=${page}&limit=${PAGE_SIZE}`, { credentials: "include" }).then((r) => r.json()),
        placeholderData: keepPreviousData,
    });

    useEffect(() => {
        if (data?.totalPages && page > data.totalPages) {
            setPage(data.totalPages);
        }
    }, [data?.totalPages, page]);

    const { data: dailyCallsData, isLoading: dailyCallsLoading } = useQuery({
        queryKey: ["leads-daily-calls", dailyCallsDate],
        queryFn: () => fetch(`/api/leads/daily-calls?date=${encodeURIComponent(dailyCallsDate)}`, { credentials: "include" }).then((r) => r.json()),
    });

    const leads = data?.leads || [];
    const totalLeads = data?.total ?? leads.length;
    const typeCounts = data?.counts || { all: totalLeads, masterData: 0, selectedCandidate: 0 };

    const stats = data?.stats || {
        total: leads.filter((l) => !["SELECTED", "REJECTED", "NOT_INTERESTED"].includes(l.finalStatus)).length,
        hot: leads.filter((l) => l.callStatus === "HOT").length,
        scheduled: leads.filter((l) => Boolean(l.interviewDate)).length,
        selected: leads.filter((l) => l.finalStatus === "SELECTED").length,
    };

    async function patchLead(id, payload, successMsg) {
        const res = await fetch(`/api/leads/${id}`, {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const d = await res.json().catch(() => ({}));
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
        qc.invalidateQueries({ queryKey: ["leads-daily-calls"] });
        qc.invalidateQueries({ queryKey: ["admin-calls"] });
        qc.invalidateQueries({ queryKey: ["dashboard"] });
        qc.invalidateQueries({ queryKey: ["dashboard-drilldown"] });
        return d;
    }

    function logLeadCall(lead) {
        patchLead(
            lead._id,
            { callStatus: lead.callStatus || "PENDING", logCall: true },
            `Call attempt #${(lead.callCount || 0) + 1} logged`
        );
    }

    async function handleAddLead(e) {
        e.preventDefault();
        setAddingLead(true);
        try {
            const res = await fetch("/api/leads", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(newLead),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast(d.error || "Failed to add lead", "error");
                return;
            }
            toast("Lead added to hiring pipeline", "success");
            setAddOpen(false);
            setNewLead({ name: "", phone: "", email: "", city: "", experience: "", source: "", remarks: "" });
            qc.invalidateQueries({ queryKey: ["hiring-leads"] });
        }
        finally {
            setAddingLead(false);
        }
    }

    async function handleImportExcel(e) {
        e.preventDefault();
        if (!importFile) {
            toast("Select an Excel (.xlsx/.xls) or CSV file first", "error");
            return;
        }
        setImporting(true);
        try {
            const fd = new FormData();
            fd.append("file", importFile);
            const res = await fetch("/api/leads/import", {
                method: "POST",
                credentials: "include",
                body: fd,
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast(d.error || "Import failed", "error");
                return;
            }
            toast(`Imported ${d.importedCount} lead(s)${d.skippedCount ? ` (${d.skippedCount} blank skipped)` : ""}`, "success");
            setImportOpen(false);
            setImportFile(null);
            qc.invalidateQueries({ queryKey: ["hiring-leads"] });
        }
        finally {
            setImporting(false);
        }
    }

    async function sendIntroLink(lead) {
        if (!lead.interestedRole) {
            toast("Please select the candidate's Interested Role first", "error");
            return;
        }
        setSendingIntroId(lead._id);
        try {
            const res = await fetch(`/api/leads/${lead._id}/send-intro-link`, {
                method: "POST",
                credentials: "include",
            });
            const d = await res.json().catch(() => ({}));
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
        finally {
            setSendingIntroId("");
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
        URL.revokeObjectURL(url);
    }

    async function openOfferSettings() {
        setOfferOpen(true);
        setOfferFile(null);
        const res = await fetch("/api/leads/offer-template", { credentials: "include" });
        const d = await res.json().catch(() => ({}));
        setOfferTemplateText(d.templateText || "");
        setOfferFileName(d.fileName || "");
        setHasUploadedPdf(Boolean(d.hasUploadedPdf));
    }

    async function saveOfferSettings(e) {
        e.preventDefault();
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
            const d = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast(d.error || "Failed to save offer letter template", "error");
                return;
            }
            setOfferTemplateText(d.templateText || "");
            setOfferFileName(d.fileName || "");
            setHasUploadedPdf(Boolean(d.hasUploadedPdf));
            setOfferFile(null);
            toast("Offer Letter template saved!", "success");
        }
        finally {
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
        if (!scheduleLead)
            return;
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
            setSavingSchedule(false);
        }
    }

    function openScheduleModal(lead) {
        setEditLead(lead);
        setEditForm({
            interviewDate: lead.interviewDate || "",
            interviewTime: lead.interviewTime || "",
            finalStatus: lead.finalStatus && lead.finalStatus !== "PENDING" ? lead.finalStatus : "",
            dateOfJoining: lead.dateOfJoining || "",
            interestedRole: lead.interestedRole || "",
            remarks: lead.remarks || "",
        });
    }

    async function saveScheduleModal(e) {
        e.preventDefault();
        if (!editLead)
            return;
        const dojEntered = Boolean(editForm.dateOfJoining && editForm.dateOfJoining !== editLead.dateOfJoining);
        const payload = { ...editForm, finalStatus: editForm.finalStatus || "PENDING" };
        if (dojEntered && editLead.email) {
            setConfirmSendOffer({ lead: editLead, payload: { ...payload, sendOffer: true } });
            return;
        }
        setSavingEdit(true);
        try {
            const d = await patchLead(editLead._id, { ...payload, sendOffer: false }, "Lead schedule & details updated");
            if (d)
                setEditLead(null);
        }
        finally {
            setSavingEdit(false);
        }
    }

    async function handleExportExcel() {
        setExporting(true);
        try {
            const url = `/api/leads?export=1&leadType=${encodeURIComponent(leadTypeFilter)}&callStatus=${encodeURIComponent(callFilter)}&interestedRole=${encodeURIComponent(roleFilter)}&finalStatus=${encodeURIComponent(finalFilter)}&scheduledOnly=${scheduledOnly ? "1" : "0"}&date=${encodeURIComponent(selectedDate)}&search=${encodeURIComponent(deferredSearch)}`;
            const res = await fetch(url, { credentials: "include" });
            const payload = await res.json().catch(() => ({}));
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
        finally {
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
              <PhoneCall className="w-4 h-4 text-indigo-600"/> Daily Call Log ({dailyCallsData?.totalCalls ?? 0})
            </Button>
            <Button variant="outline" size="sm" onClick={openOfferSettings} className="w-full sm:w-auto">
              <FileText className="w-4 h-4 text-sky-600"/> Offer Letter Template
            </Button>
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)} className="w-full sm:w-auto">
              <Upload className="w-4 h-4"/> Import Excel / CSV
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)} className="col-span-2 sm:col-span-1 w-full sm:w-auto">
              <Plus className="w-4 h-4"/> Add Candidate
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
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
            {(search.trim() || leadTypeFilter !== "ALL" || callFilter !== "ALL" || roleFilter !== "ALL" || finalFilter !== "ALL" || scheduledOnly || selectedDate) && (
              <Button type="button" size="sm" variant="outline" onClick={() => { setSearch(""); setLeadTypeFilter("ALL"); setCallFilter("ALL"); setRoleFilter("ALL"); setFinalFilter("ALL"); setScheduledOnly(false); setSelectedDate(""); setPage(1); }} className="h-10 shrink-0">
                <RotateCcw className="w-3.5 h-3.5"/> Clear
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Label className="mb-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Date:</Label>
            <Input type="date" value={selectedDate} onChange={(e) => { setSelectedDate(e.target.value); setPage(1); }} className="h-9 w-44 text-xs"/>
            <Button type="button" size="sm" variant="outline" onClick={() => { setSelectedDate(getTodayDate()); setPage(1); }} className="h-9 text-xs">
              Today
            </Button>
            {selectedDate ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => { setSelectedDate(""); setPage(1); }} className="h-9 text-xs text-slate-500">
                Show All Dates
              </Button>
            ) : (
              <span className="text-xs text-slate-400">Showing all dates</span>
            )}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
            {isLoading ? (
              <div className="p-4"><BrandedLoader label="Loading hiring leads..."/></div>
            ) : leads.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">
                No hiring leads found. Import an Excel/CSV file or click &quot;Add Lead&quot;.
              </p>
            ) : leads.map((lead) => (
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
                    {lead.email && <p className="text-xs text-sky-600 dark:text-sky-400 break-all">{lead.email}</p>}
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(lead)} title="Delete Lead" className="shrink-0">
                    <Trash2 className="w-4 h-4 text-rose-500"/>
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="mb-1 text-[10px]">Call Status</Label>
                    <Select
                      value={lead.callStatus || "PENDING"}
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
                      onChange={(e) => patchLead(lead._id, { interestedRole: e.target.value }, "Interested role updated")}
                      className="h-8 py-1 text-xs"
                    >
                      {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      {lead.interestedRole && !ROLE_OPTIONS.some((o) => o.value === lead.interestedRole) && (
                        <option value={lead.interestedRole}>{lead.interestedRole}</option>
                      )}
                    </Select>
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
                    <Button size="sm" variant="outline" loading={sendingIntroId === lead._id} onClick={() => sendIntroLink(lead)} title="Send / Copy Intro Video Link">
                      <Video className="w-3.5 h-3.5 text-indigo-600"/> {sendingIntroId === lead._id ? "Sending..." : lead.screeningStatus && lead.screeningStatus !== "NOT_SENT" ? "Intro Sent" : "Intro Link"}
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
                      value={lead.finalStatus && lead.finalStatus !== "PENDING" ? lead.finalStatus : ""}
                      onChange={(e) => patchLead(lead._id, { finalStatus: e.target.value || "PENDING" }, "Final status updated")}
                      className="h-8 py-1 text-xs"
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
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase text-slate-500 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3 whitespace-nowrap">Date</th>
                  <th className="px-4 py-3 whitespace-nowrap">Source</th>
                  <th className="px-4 py-3">Call Status</th>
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
                  <tr><td colSpan={10}><BrandedLoader label="Loading hiring leads..."/></td></tr>
                ) : leads.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-12 text-center text-slate-500">
                      No leads found. Click <strong>Import Excel / CSV</strong> or <strong>Add Lead</strong> to begin.
                    </td>
                  </tr>
                ) : leads.map((lead) => (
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
                      {lead.email && <p className="text-xs text-sky-600 dark:text-sky-400 truncate max-w-52">{lead.email}</p>}
                      {(lead.experience || lead.offerSalaryFix) && (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {[lead.experience, lead.offerSalaryFix ? `Offer: ${lead.offerSalaryFix}${lead.offerVariable ? ` + ${lead.offerVariable} var` : ""}` : ""].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      {lead.remarks && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-64" title={lead.remarks}>{lead.remarks}</p>}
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
                      <Select
                        value={lead.interestedRole || ""}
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
                        loading={sendingIntroId === lead._id}
                        onClick={() => sendIntroLink(lead)}
                        title="Send / Copy Face Intro Video Link"
                      >
                        <Video className="w-3.5 h-3.5 text-indigo-600"/> {sendingIntroId === lead._id ? "Sending..." : lead.screeningStatus && lead.screeningStatus !== "NOT_SENT" ? "Intro Sent" : "Intro Link"}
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
                        value={lead.finalStatus && lead.finalStatus !== "PENDING" ? lead.finalStatus : ""}
                        onChange={(e) => patchLead(lead._id, { finalStatus: e.target.value || "PENDING" }, "Final status updated")}
                        className="w-36 h-8 py-1 text-xs"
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

                    <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1">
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
                      <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(lead)} title="Delete Lead">
                        <Trash2 className="w-4 h-4 text-rose-500"/>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalItems={totalLeads} pageSize={PAGE_SIZE} onPageChange={setPage}/>
        </Card>

        {/* Add Lead Modal */}
        <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Hiring Lead">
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
              <Label>Notes / Remarks</Label>
              <Textarea rows={2} value={newLead.remarks} onChange={(e) => setNewLead((p) => ({ ...p, remarks: e.target.value }))}/>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={addingLead}>{addingLead ? "Adding..." : "Add Lead"}</Button>
            </div>
          </form>
        </Modal>

        {/* Import Excel / CSV Modal */}
        <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import Hiring Leads (Excel / CSV)">
          <form onSubmit={handleImportExcel} className="space-y-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
              <p className="font-semibold text-slate-800 dark:text-white">Supported Columns:</p>
              <p><code>Name</code> (required), <code>Phone</code>, <code>Email</code>, <code>City</code>, <code>Experience</code>, <code>Source</code>, <code>Remarks</code></p>
              <button type="button" onClick={downloadSampleCsv} className="inline-flex items-center gap-1 text-sky-600 hover:underline font-semibold cursor-pointer">
                <Download className="w-3.5 h-3.5"/> Download Sample CSV
              </button>
            </div>
            <div>
              <Label required>Select Excel (.xlsx, .xls) or CSV (.csv) File</Label>
              <Input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => setImportFile(e.target.files?.[0] || null)} required className="pt-1.5"/>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={importing}>{importing ? "Importing..." : "Import Leads"}</Button>
            </div>
          </form>
        </Modal>

        {/* Offer Letter Template Settings Modal */}
        <Modal open={offerOpen} onClose={() => setOfferOpen(false)} title="Offer Letter Template Settings (HR)" maxWidth="max-w-2xl">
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
              <Input type="file" accept=".pdf,.docx,.txt,.html,.htm" onChange={(e) => setOfferFile(e.target.files?.[0] || null)} className="pt-1.5"/>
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
                <Button type="button" variant="outline" onClick={() => setOfferOpen(false)}>Close</Button>
                <Button type="submit" disabled={savingOfferTpl}>{savingOfferTpl ? "Saving..." : "Save Offer Template"}</Button>
              </div>
            </div>
          </form>
        </Modal>

        {/* Simple Schedule Modal (Meeting Date & Time only) */}
        <Modal open={Boolean(scheduleLead)} onClose={() => setScheduleLead(null)} title={scheduleLead ? `Schedule Meeting · ${scheduleLead.name}` : ""} maxWidth="max-w-md">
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
                <Button type="button" variant="outline" onClick={() => setScheduleLead(null)}>Cancel</Button>
                <Button type="submit" disabled={savingSchedule}>
                  <CalendarClock className="w-3.5 h-3.5"/>
                  {savingSchedule ? "Saving..." : "Save Schedule"}
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Final Status & Joining Modal */}
        <Modal open={Boolean(editLead)} onClose={() => setEditLead(null)} title={editLead ? `Joining & Details · ${editLead.name}` : ""}>
          {editLead && (
            <form onSubmit={saveScheduleModal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2">
                <Label className="text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4"/> Date of Joining (Triggers Offer Letter + Onboarding Link)
                </Label>
                <Input type="date" value={editForm.dateOfJoining} onChange={(e) => setEditForm((p) => ({ ...p, dateOfJoining: e.target.value }))}/>
                {!editLead.email && (
                  <p className="text-[11px] text-amber-600">Note: Candidate email is missing — add email before sending offer letter.</p>
                )}
              </div>

              <div>
                <Label>HR Remarks</Label>
                <Textarea rows={2} value={editForm.remarks} onChange={(e) => setEditForm((p) => ({ ...p, remarks: e.target.value }))}/>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditLead(null)}>Cancel</Button>
                <Button type="submit" disabled={savingEdit}>
                  <Send className="w-3.5 h-3.5"/>
                  {savingEdit ? "Saving..." : "Save Details"}
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Confirm Send Offer Modal */}
        <ConfirmModal
          open={Boolean(confirmSendOffer)}
          onClose={() => setConfirmSendOffer(null)}
          title="Send Offer Letter & Onboarding Link?"
          message={`Send personalized Offer Letter PDF (with CorporateMart logo & ${confirmSendOffer?.lead?.name} swapped in) and the Digital Onboarding Form link to ${confirmSendOffer?.lead?.email}?`}
          confirmLabel="Save & Send Offer Mail"
          loading={savingEdit}
          onConfirm={async () => {
              if (!confirmSendOffer)
                  return;
              setSavingEdit(true);
              try {
                  const d = await patchLead(confirmSendOffer.lead._id, confirmSendOffer.payload);
                  if (d) {
                      setConfirmSendOffer(null);
                      setEditLead(null);
                  }
              }
              finally {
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
              if (!confirmDelete)
                  return;
              setDeletingLead(true);
              try {
                  const res = await fetch(`/api/leads/${confirmDelete._id}`, { method: "DELETE", credentials: "include" });
                  if (res.ok) {
                      toast("Lead removed", "info");
                      setConfirmDelete(null);
                      qc.invalidateQueries({ queryKey: ["hiring-leads"] });
                      qc.invalidateQueries({ queryKey: ["leads-daily-calls"] });
                  }
              }
              finally {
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

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2.5 text-center">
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
                    <th className="px-3 py-2.5">Time</th>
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
                  ) : !(dailyCallsData?.calls?.length) ? (
                    <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-500">No calls logged on {dailyCallsDate} yet.</td></tr>
                  ) : dailyCallsData.calls.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                      <td className="px-3 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                        {new Date(c.calledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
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
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums">{c.callCount}x</td>
                      <td className="px-3 py-2.5 text-slate-500">{c.calledByName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Modal>
      </div>
    );
}
