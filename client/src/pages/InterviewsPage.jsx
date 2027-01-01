import React, { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, ClipboardCheck, FileSpreadsheet, Mail, Play, RotateCcw, Search, Send, XCircle } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Label, Modal, Select, StatusBadge, Textarea } from "../components/ui/primitives";
import { DocumentPreviewSendModal } from "../components/document-preview-send-modal";
import { Pagination } from "../components/ui/pagination";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { useDebounce } from "../lib/use-debounce";
import { EMPTY_ARRAY, formatDateOnly } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";

const PAGE_SIZE = 15;

function toLocalDateStr(iso) {
    if (!iso)
        return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return "";
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const PIPELINE_STEPS = [
    { key: "screening", label: "Screening" },
    { key: "aptitude", label: "1. Aptitude" },
    { key: "hrRound", label: "2. HR Round" },
    { key: "managerRound", label: "3. Manager" },
    { key: "finalRound", label: "4. Final" },
];

const STAGE_LABELS = {
    LINK_SENT: "Link Sent (Awaiting Video)",
    SCREENING: "Screening",
    APTITUDE: "Round 1 · Aptitude",
    HR_ROUND: "Round 2 · HR Round",
    MANAGER_ROUND: "Round 3 · Manager Round",
    FINAL_ROUND: "Round 4 · Final Round",
    SELECTED: "Selected",
    REJECTED: "Rejected",
};

export default function InterviewsPage() {
    const qc = useQueryClient();
    const { toast } = useToast();

    const [stageFilter, setStageFilter] = useState("ALL");
    const [funnelFilter, setFunnelFilter] = useState("ALL");
    const [dayFilter, setDayFilter] = useState("");
    const [search, setSearch] = useState("");
    const debouncedSearch = useDebounce(search, 280);
    const [page, setPage] = useState(1);

    const [videoLead, setVideoLead] = useState(null);
    const [actionTarget, setActionTarget] = useState(null); // { lead, stage, decision }
    const [interviewDate, setInterviewDate] = useState("");
    const [interviewTime, setInterviewTime] = useState("");
    const [note, setNote] = useState("");
    const [autoSendAptitude, setAutoSendAptitude] = useState(true);
    const [saving, setSaving] = useState(false);

    const [joiningLead, setJoiningLead] = useState(null);
    const [joiningDate, setJoiningDate] = useState("");
    const [joiningSalary, setJoiningSalary] = useState({
        basicMonthly: "",
        hraMonthly: "",
        variableMonthly: "",
        otherAllowanceMonthly: "",
        ptMonthly: "200",
    });
    const [confirmJoiningStep, setConfirmJoiningStep] = useState(false);
    const [sendingOffer, setSendingOffer] = useState(false);
    const [sendingAptitudeIds, setSendingAptitudeIds] = useState(() => new Set());

    const savingRef = useRef(false);
    const sendingOfferRef = useRef(false);
    const sendingAptitudeRef = useRef(new Set());
    const activeActionIdRef = useRef(null);
    const activeJoiningIdRef = useRef(null);

    useEffect(() => {
        setPage(1);
    }, [stageFilter, funnelFilter, dayFilter, debouncedSearch]);

    async function sendAptitudeLink(lead) {
        const leadId = lead._id;
        if (sendingAptitudeRef.current.has(leadId))
            return;
        sendingAptitudeRef.current.add(leadId);
        setSendingAptitudeIds(new Set(sendingAptitudeRef.current));
        try {
            const res = await fetch(`/api/leads/${leadId}/send-aptitude-link`, {
                method: "POST",
                credentials: "include",
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to send aptitude exam link", "error");
                return;
            }
            try {
                if (d.aptitudeUrl)
                    await navigator.clipboard.writeText(d.aptitudeUrl);
            }
            catch {
                // Clipboard optional
            }
            toast(d.emailSent
                ? `Aptitude exam link emailed to ${lead.email} & copied!`
                : `Aptitude exam link copied! Share with ${lead.name}`, "success");
            qc.invalidateQueries({ queryKey: ["interviews-pipeline"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to send aptitude exam link", "error");
        }
        finally {
            sendingAptitudeRef.current.delete(leadId);
            setSendingAptitudeIds(new Set(sendingAptitudeRef.current));
        }
    }

    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const isAdmin = meData?.user?.role === "ADMIN";

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["interviews-pipeline", stageFilter, debouncedSearch],
        queryFn: ({ signal }) => apiJson(`/api/leads/interviews?stage=${encodeURIComponent(stageFilter)}&search=${encodeURIComponent(debouncedSearch)}`, { signal }),
        placeholderData: keepPreviousData,
    });

    const leads = data?.leads || EMPTY_ARRAY;
    const funnel = data?.funnel || {};

    function openDecisionModal(lead, stage, decision) {
        activeActionIdRef.current = lead._id;
        setActionTarget({ lead, stage, decision });
        setInterviewDate(lead.interviewDate || "");
        setInterviewTime(lead.interviewTime || "");
        setAutoSendAptitude(Boolean(lead.email));
        setNote("");
    }

    function closeDecisionModal() {
        if (saving)
            return;
        activeActionIdRef.current = null;
        setActionTarget(null);
    }

    function closeJoiningModal() {
        if (sendingOffer)
            return;
        activeJoiningIdRef.current = null;
        setConfirmJoiningStep(false);
        setJoiningLead(null);
    }

    async function submitDecision(e) {
        e.preventDefault();
        if (!actionTarget || savingRef.current || saving)
            return;
        const target = actionTarget;
        const targetId = target.lead._id;
        savingRef.current = true;
        setSaving(true);
        try {
            const sendAptitude = target.stage === "SCREENING" && target.decision === "SELECTED" && autoSendAptitude && Boolean(target.lead.email);
            const res = await fetch(`/api/leads/${targetId}/interview`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    stage: target.stage,
                    decision: target.decision,
                    interviewDate: target.stage === "SCREENING" && target.decision === "SELECTED" ? interviewDate : undefined,
                    interviewTime: target.stage === "SCREENING" && target.decision === "SELECTED" ? interviewTime : undefined,
                    sendAptitudeLink: sendAptitude,
                    note,
                }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update interview round", "error");
                return;
            }
            if (sendAptitude && d.aptitudeUrl) {
                try {
                    await navigator.clipboard.writeText(d.aptitudeUrl);
                }
                catch {
                    // Clipboard optional
                }
                toast(d.aptitudeEmailSent
                    ? `${target.lead.name} cleared Screening & Aptitude Test link emailed!`
                    : `${target.lead.name} cleared Screening & Aptitude link copied!`, "success");
            }
            else {
                toast(target.decision === "REJECTED"
                    ? `${target.lead.name} marked Rejected`
                    : `${target.lead.name} selected for next stage!`, target.decision === "REJECTED" ? "info" : "success");
            }
            if (activeActionIdRef.current === targetId) {
                activeActionIdRef.current = null;
                setActionTarget(null);
            }
            qc.invalidateQueries({ queryKey: ["interviews-pipeline"] });
            qc.invalidateQueries({ queryKey: ["hiring-leads"] });
            if (target.stage === "FINAL_ROUND" || target.decision === "REJECTED") {
                qc.invalidateQueries({ queryKey: ["dashboard"] });
            }
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to update interview round", "error");
        }
        finally {
            savingRef.current = false;
            setSaving(false);
        }
    }

    function handleRequestJoiningLetter(e) {
        e.preventDefault();
        if (!joiningLead)
            return;
        if (!joiningDate) {
            toast("Please select the Date of Joining", "error");
            return;
        }
        if (!joiningLead.email) {
            toast("Candidate email is missing — add candidate email before sending the joining letter", "error");
            return;
        }
        const grossM = (Number(joiningSalary.basicMonthly) || 0)
            + (Number(joiningSalary.hraMonthly) || 0)
            + (Number(joiningSalary.variableMonthly) || 0)
            + (Number(joiningSalary.otherAllowanceMonthly) || 0);
        if (grossM <= 0) {
            toast("Monthly gross salary must be greater than ₹0", "error");
            return;
        }
        setConfirmJoiningStep(true);
    }

    async function sendJoiningLetter(selectedBrand = "CORPORATE_MART") {
        if (!joiningLead || !joiningDate || sendingOfferRef.current || sendingOffer)
            return;
        const targetLead = joiningLead;
        const targetId = targetLead._id;
        sendingOfferRef.current = true;
        setSendingOffer(true);
        try {
            const res = await fetch(`/api/leads/${targetId}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    dateOfJoining: joiningDate,
                    finalStatus: "SELECTED",
                    sendOffer: true,
                    isJoiningLetter: true,
                    offerBrand: selectedBrand || "CORPORATE_MART",
                    joiningSalary: {
                        basicMonthly: Number(joiningSalary.basicMonthly) || 0,
                        hraMonthly: Number(joiningSalary.hraMonthly) || 0,
                        variableMonthly: Number(joiningSalary.variableMonthly) || 0,
                        otherAllowanceMonthly: Number(joiningSalary.otherAllowanceMonthly) || 0,
                        ptMonthly: Number(joiningSalary.ptMonthly) || 0,
                    },
                }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || `Failed to send joining letter (HTTP ${res.status})`, "error");
                return;
            }
            toast(d.offerEmailSent
                ? `Joining & Offer Letter emailed to ${targetLead.email}!`
                : `Joining date saved (${d.offerEmailError || "email skipped"})`, d.offerEmailSent ? "success" : "info");
            if (activeJoiningIdRef.current === targetId) {
                activeJoiningIdRef.current = null;
                setConfirmJoiningStep(false);
                setJoiningLead(null);
            }
            qc.invalidateQueries({ queryKey: ["interviews-pipeline"] });
            qc.invalidateQueries({ queryKey: ["hiring-leads"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to send joining letter", "error");
        }
        finally {
            sendingOfferRef.current = false;
            setSendingOffer(false);
        }
    }

    const isRejectedLead = (lead) => lead.pipelineStage === "REJECTED" || lead.finalStatus === "REJECTED";

    const activeRoundForLead = (lead) => {
        if (isRejectedLead(lead))
            return null;
        if (["SCREENING", "APTITUDE", "HR_ROUND", "MANAGER_ROUND", "FINAL_ROUND"].includes(lead.pipelineStage)) {
            return lead.pipelineStage;
        }
        if (lead.pipelineStage === "LINK_SENT" && lead.introVideoKey)
            return "SCREENING";
        return null;
    };

    const dayScopedLeads = useMemo(() => {
        if (!dayFilter)
            return leads;
        return leads.filter((l) => {
            const dates = [
                l.interviewDate || "",
                toLocalDateStr(l.introLinkSentAt),
                toLocalDateStr(l.introSubmittedAt),
                toLocalDateStr(l.updatedAt),
            ].filter(Boolean);
            return dates.some((d) => d === dayFilter);
        });
    }, [leads, dayFilter]);

    const filteredLeads = useMemo(() => {
        if (funnelFilter === "ALL")
            return dayScopedLeads;
        return dayScopedLeads.filter((l) => {
            if (funnelFilter === "SCREENING_GIVEN")
                return Boolean(l.introVideoKey) || ["SUBMITTED", "ACCEPTED", "REJECTED"].includes(l.screeningStatus);
            if (funnelFilter === "SCREENING_SELECTED")
                return l.rounds?.screening?.status === "SELECTED";
            if (funnelFilter === "APTITUDE_CLEARED")
                return l.rounds?.aptitude?.status === "SELECTED";
            if (funnelFilter === "HR_CLEARED")
                return l.rounds?.hrRound?.status === "SELECTED";
            if (funnelFilter === "MANAGER_CLEARED")
                return l.rounds?.managerRound?.status === "SELECTED";
            if (funnelFilter === "FINAL_SELECTED")
                return l.pipelineStage === "SELECTED" || l.rounds?.finalRound?.status === "SELECTED";
            if (funnelFilter === "REJECTED")
                return isRejectedLead(l);
            return true;
        });
    }, [dayScopedLeads, funnelFilter]);

    const totalPages = Math.max(1, Math.ceil(filteredLeads.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedLeads = filteredLeads.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    const isNarrowedFunnel = Boolean(dayFilter && (stageFilter !== "ALL" || debouncedSearch.trim()));
    const statsCards = useMemo(() => {
        const useLocalCounts = Boolean(dayFilter && !isNarrowedFunnel);
        const src = useLocalCounts ? dayScopedLeads : null;
        return [
            { key: "ALL", label: "Intro Link Sent", value: src ? src.filter((l) => l.pipelineStage !== "NONE" || l.screeningStatus !== "NOT_SENT").length : (funnel.linkSent ?? 0), color: "text-slate-800 dark:text-white", ring: "ring-slate-400/70" },
            { key: "SCREENING_GIVEN", label: "Screening Given", value: src ? src.filter((l) => Boolean(l.introVideoKey) || ["SUBMITTED", "ACCEPTED", "REJECTED"].includes(l.screeningStatus)).length : (funnel.screeningSubmitted ?? 0), color: "text-sky-600", ring: "ring-sky-500/70" },
            { key: "SCREENING_SELECTED", label: "Screening Selected", value: src ? src.filter((l) => l.rounds?.screening?.status === "SELECTED").length : (funnel.screeningSelected ?? 0), color: "text-indigo-600", ring: "ring-indigo-500/70" },
            { key: "APTITUDE_CLEARED", label: "Aptitude Cleared", value: src ? src.filter((l) => l.rounds?.aptitude?.status === "SELECTED").length : (funnel.aptitudeSelected ?? 0), color: "text-violet-600", ring: "ring-violet-500/70" },
            { key: "HR_CLEARED", label: "HR Cleared", value: src ? src.filter((l) => l.rounds?.hrRound?.status === "SELECTED").length : (funnel.hrSelected ?? 0), color: "text-amber-600", ring: "ring-amber-500/70" },
            { key: "MANAGER_CLEARED", label: "Manager Cleared", value: src ? src.filter((l) => l.rounds?.managerRound?.status === "SELECTED").length : (funnel.managerSelected ?? 0), color: "text-cyan-600", ring: "ring-cyan-500/70" },
            { key: "FINAL_SELECTED", label: "Final Selected", value: src ? src.filter((l) => l.pipelineStage === "SELECTED" || l.rounds?.finalRound?.status === "SELECTED").length : (funnel.finalSelected ?? 0), color: "text-emerald-600", ring: "ring-emerald-500/70" },
            { key: "REJECTED", label: "Rejected", value: src ? src.filter(isRejectedLead).length : (funnel.rejected ?? 0), color: "text-rose-600", ring: "ring-rose-500/70" },
        ];
    }, [funnel, dayFilter, dayScopedLeads, isNarrowedFunnel]);

    function handleExportExcel() {
        exportToExcel(`interviews-${stageFilter.toLowerCase()}${dayFilter ? `-${dayFilter}` : ""}.xlsx`, "Interviews", [
            { header: "Candidate Name", key: "name" },
            { header: "Phone", value: (l) => l.phone || "" },
            { header: "Email", value: (l) => l.email || "" },
            { header: "Role", value: (l) => l.interestedRole || "" },
            { header: "Pipeline Stage", value: (l) => String(l.pipelineStage || "NONE").replace(/_/g, " ") },
            { header: "Screening Status", value: (l) => String(l.screeningStatus || "NOT_SENT").replace(/_/g, " ") },
            { header: "Screening Round", value: (l) => l.rounds?.screening?.status || "PENDING" },
            { header: "Aptitude Round", value: (l) => l.rounds?.aptitude?.status || "PENDING" },
            { header: "Aptitude Score", value: (l) => (l.aptitudeTest?.score !== undefined && l.aptitudeTest?.score !== null ? `${l.aptitudeTest.score}/${l.aptitudeTest.total || 10}` : "") },
            { header: "HR Round", value: (l) => l.rounds?.hrRound?.status || "PENDING" },
            { header: "Manager Round", value: (l) => l.rounds?.managerRound?.status || "PENDING" },
            { header: "Final Round", value: (l) => l.rounds?.finalRound?.status || "PENDING" },
            { header: "Final Status", value: (l) => l.finalStatus || "PENDING" },
            { header: "Interview Date", value: (l) => l.interviewDate || "" },
            { header: "Interview Time", value: (l) => l.interviewTime || "" },
        ], filteredLeads);
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {isAdmin ? "Interview Pipeline Overview" : "Interviews & Video Screening"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isAdmin
                  ? "Track screening submissions, 4-round interview progress (Aptitude, HR, Manager, Final), and final selections."
                  : "Review candidate face introduction videos, schedule interviews, and update all 4 interview rounds through final selection & joining letter."}
            </p>
          </div>
          {isAdmin && (
            <Button variant="outline" onClick={handleExportExcel} disabled={!filteredLeads.length} className="shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
          {statsCards.map((s) => {
            const isActive = s.key === "REJECTED"
                ? stageFilter === "REJECTED"
                : (stageFilter !== "REJECTED" && funnelFilter === s.key);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => {
                    if (s.key === "REJECTED") {
                        setStageFilter((prev) => (prev === "REJECTED" ? "ALL" : "REJECTED"));
                        setFunnelFilter("ALL");
                    }
                    else {
                        if (stageFilter === "REJECTED")
                            setStageFilter("ALL");
                        setFunnelFilter((prev) => (s.key === "ALL" || prev === s.key ? "ALL" : s.key));
                    }
                }}
                className="text-left w-full"
              >
                <Card className={`p-4 cursor-pointer transition-all hover:shadow-md ${isActive ? `ring-2 ${s.ring}` : ""}`}>
                  <p className="text-xs font-semibold text-slate-500">{s.label}</p>
                  <p className={`text-2xl font-extrabold mt-1 ${s.color}`}>{s.value}</p>
                </Card>
              </button>
            );
          })}
        </div>

        {dayFilter && (
          <p className="text-xs text-slate-500 dark:text-slate-400 -mt-3">
            {isNarrowedFunnel
              ? `KPI cards show overall pipeline totals. List below is filtered to ${dayFilter} (${filteredLeads.length} matching).`
              : `KPI cards and list are scoped to ${dayFilter} (${dayScopedLeads.length} candidates).`}
          </p>
        )}

        <Card className="p-4">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
              <Input placeholder="Search candidate name, email, phone, or role..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10"/>
            </div>
            <Select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className="lg:w-48 shrink-0">
              <option value="ALL">All Stages</option>
              {Object.entries(STAGE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Input type="date" value={dayFilter} onChange={(e) => setDayFilter(e.target.value)} className="lg:w-44 shrink-0"/>
            {(search.trim() || stageFilter !== "ALL" || funnelFilter !== "ALL" || dayFilter) && (
              <Button type="button" size="sm" variant="outline" onClick={() => { setSearch(""); setStageFilter("ALL"); setFunnelFilter("ALL"); setDayFilter(""); }}>
                <RotateCcw className="w-3.5 h-3.5"/> Reset
              </Button>
            )}
          </div>
        </Card>

        {isLoading ? (
          <BrandedLoader label="Loading interview pipeline..."/>
        ) : isError ? (
          <Card className="p-10 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto"/>
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              {error?.message || "Failed to load interview pipeline."}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </Card>
        ) : filteredLeads.length === 0 ? (
          <Card className="p-10 text-center text-sm text-slate-500">
            No candidates match your filter. Adjust the day/month/stage filter or send an Intro Link from Hiring Leads.
          </Card>
        ) : (
          <div className="space-y-4">
            {paginatedLeads.map((lead) => {
                const currentRound = activeRoundForLead(lead);
                const sendingAptitude = sendingAptitudeIds.has(lead._id);
                return (
                  <Card key={lead._id} className="p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-slate-900 dark:text-white">{lead.name}</h2>
                          {lead.interestedRole && (
                            <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                              {lead.interestedRole}
                            </span>
                          )}
                          {lead.pipelineStage === "SELECTED" ? (
                            <StatusBadge status="APPROVED"/>
                          ) : isRejectedLead(lead) ? (
                            <StatusBadge status="REJECTED"/>
                          ) : (
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                lead.pipelineStage === "LINK_SENT"
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                  : lead.pipelineStage === "SCREENING"
                                  ? "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300"
                                  : "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${
                                lead.pipelineStage === "LINK_SENT" ? "bg-amber-500" : lead.pipelineStage === "SCREENING" ? "bg-purple-500" : "bg-sky-500"
                              }`}/>
                              {STAGE_LABELS[lead.pipelineStage] || (lead.pipelineStage === "NONE" ? "Direct / Lead" : lead.pipelineStage)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>{lead.phone} {lead.email ? `· ${lead.email}` : ""} {lead.interviewDate ? `· Interview: ${lead.interviewDate} ${lead.interviewTime || ""}` : ""}</span>
                          {lead.aptitudeTest?.submittedAt && (
                            <span className={`px-2 py-0.5 rounded-md font-semibold text-[11px] ${lead.aptitudeTest.passed
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"}`}>
                              Aptitude Exam: {lead.aptitudeTest.score}/{lead.aptitudeTest.total || 10} ({lead.aptitudeTest.passed ? "Pass" : "Fail"})
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {lead.introVideoUrl && (
                          <Button type="button" size="sm" variant="outline" onClick={() => setVideoLead(lead)}>
                            <Play className="w-3.5 h-3.5 text-sky-600"/> Watch Intro Video
                          </Button>
                        )}
                        {!isAdmin && lead.pipelineStage === "APTITUDE" && !lead.aptitudeTest?.submittedAt && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={sendingAptitude}
                            onClick={() => sendAptitudeLink(lead)}
                          >
                            <ClipboardCheck className="w-3.5 h-3.5 text-violet-600"/>
                            {sendingAptitude
                              ? "Sending..."
                              : lead.aptitudeTest?.linkSentAt
                              ? "Resend Aptitude Link"
                              : "Send Aptitude Link"}
                          </Button>
                        )}
                        {!isAdmin && currentRound && (
                          <>
                            <Button type="button" size="sm" onClick={() => openDecisionModal(lead, currentRound, "SELECTED")}>
                              <CheckCircle2 className="w-3.5 h-3.5"/> {currentRound === "SCREENING" ? "Pass Screening & Schedule" : "Pass & Move Next"}
                            </Button>
                            <Button type="button" size="sm" variant="danger" onClick={() => openDecisionModal(lead, currentRound, "REJECTED")}>
                              <XCircle className="w-3.5 h-3.5"/> Reject Candidate
                            </Button>
                          </>
                        )}
                        {!isAdmin && lead.pipelineStage === "SELECTED" && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                                activeJoiningIdRef.current = lead._id;
                                setConfirmJoiningStep(false);
                                setJoiningLead(lead);
                                setJoiningDate(lead.dateOfJoining || "");
                                const s = lead.joiningSalary || {};
                                setJoiningSalary({
                                    basicMonthly: s.basicMonthly ? String(s.basicMonthly) : "",
                                    hraMonthly: s.hraMonthly ? String(s.hraMonthly) : "",
                                    variableMonthly: s.variableMonthly ? String(s.variableMonthly) : "",
                                    otherAllowanceMonthly: s.otherAllowanceMonthly ? String(s.otherAllowanceMonthly) : "",
                                    ptMonthly: s.ptMonthly !== undefined && s.ptMonthly !== null ? String(s.ptMonthly) : "200",
                                });
                            }}
                          >
                            <Mail className="w-3.5 h-3.5"/> {lead.offerStatus === "SENT" ? "Resend Joining Letter" : "Send Joining Letter"}
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Lined Step-by-Step Pipeline Detail */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {PIPELINE_STEPS.map((st, idx) => {
                          const rInfo = lead.rounds?.[st.key] || {};
                          const status = rInfo.status || "PENDING";
                          const isSelected = status === "SELECTED";
                          const isRejected = status === "REJECTED";
                          return (
                            <div
                              key={st.key}
                              className={`rounded-xl border p-2.5 text-xs ${isSelected
                                  ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                                  : isRejected
                                      ? "border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30"
                                      : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"}`}
                            >
                              <div className="flex items-center justify-between gap-1 font-bold">
                                <span>{st.label}</span>
                                <span className={isSelected ? "text-emerald-600" : isRejected ? "text-rose-600" : "text-slate-400"}>
                                  {isSelected ? "✓ Selected" : isRejected ? "✕ Rejected" : idx === 0 && !lead.introVideoKey ? "Awaiting" : "Pending"}
                                </span>
                              </div>
                              {rInfo.note && <p className="text-[11px] text-slate-500 mt-1 truncate" title={rInfo.note}>{rInfo.note}</p>}
                            </div>
                          );
                      })}
                    </div>
                  </Card>
                );
            })}
            {filteredLeads.length > PAGE_SIZE && (
              <Card className="overflow-hidden">
                <Pagination page={safePage} totalItems={filteredLeads.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
              </Card>
            )}
          </div>
        )}

        {/* Watch Intro Video Modal */}
        <Modal open={Boolean(videoLead)} onClose={() => setVideoLead(null)} title={videoLead ? `Intro Video · ${videoLead.name}` : ""} maxWidth="max-w-2xl">
          {videoLead && (
            <div className="space-y-4">
              <video src={videoLead.introVideoUrl} controls className="w-full rounded-xl bg-black max-h-[60vh]"/>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>Submitted: {formatDateOnly(videoLead.introSubmittedAt)}</span>
                {!isAdmin && activeRoundForLead(videoLead) === "SCREENING" && (
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="danger" onClick={() => { const l = videoLead; setVideoLead(null); openDecisionModal(l, "SCREENING", "REJECTED"); }}>
                      Reject
                    </Button>
                    <Button type="button" size="sm" onClick={() => { const l = videoLead; setVideoLead(null); openDecisionModal(l, "SCREENING", "SELECTED"); }}>
                      Accept &amp; Schedule Interview
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </Modal>

        {/* Round Decision Modal */}
        <Modal open={Boolean(actionTarget)} onClose={closeDecisionModal} disableClose={saving} title={actionTarget ? `${actionTarget.decision === "REJECTED" ? "Reject" : "Select"} · ${actionTarget.lead.name}` : ""} maxWidth="max-w-md">
          {actionTarget && (
            <form onSubmit={submitDecision} className="space-y-4">
              {actionTarget.stage === "SCREENING" && actionTarget.decision === "SELECTED" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label required>Interview Date</Label>
                      <Input type="date" value={interviewDate} onChange={(e) => setInterviewDate(e.target.value)} required/>
                    </div>
                    <div>
                      <Label>Interview Time</Label>
                      <Input type="time" value={interviewTime} onChange={(e) => setInterviewTime(e.target.value)}/>
                    </div>
                  </div>
                  <label className={`flex items-center gap-2.5 p-3 rounded-xl border border-violet-200 dark:border-violet-800/60 bg-violet-50/70 dark:bg-violet-950/30 text-xs font-semibold text-violet-900 dark:text-violet-200 ${!actionTarget.lead?.email ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}>
                    <input
                      type="checkbox"
                      checked={Boolean(actionTarget.lead?.email) && autoSendAptitude}
                      disabled={!actionTarget.lead?.email || saving}
                      onChange={(e) => setAutoSendAptitude(e.target.checked)}
                      className="accent-violet-600 w-4 h-4 rounded"
                    />
                    <span>
                      {actionTarget.lead?.email
                        ? "Automatically email Round 1 Aptitude MCQ Test link (10 random questions) to candidate"
                        : "Candidate email missing — add email first to auto-send Aptitude MCQ Test link"}
                    </span>
                  </label>
                </div>
              )}
              <div>
                <Label>Remarks / Feedback (Optional)</Label>
                <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add screening or round remarks..."/>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={saving} onClick={closeDecisionModal}>Cancel</Button>
                <Button type="submit" variant={actionTarget.decision === "REJECTED" ? "danger" : "primary"} loading={saving}>
                  {saving ? "Saving..." : actionTarget.decision === "REJECTED" ? "Confirm Reject" : "Confirm Select"}
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Send Joining Letter Modal (Step 1: Enter Salary & DOJ) */}
        <Modal open={Boolean(joiningLead) && !confirmJoiningStep} onClose={closeJoiningModal} disableClose={sendingOffer} title={joiningLead ? `Send Appointment Letter · ${joiningLead.name}` : ""} maxWidth="max-w-lg">
          {joiningLead && (() => {
            const b = Number(joiningSalary.basicMonthly) || 0;
            const h = Number(joiningSalary.hraMonthly) || 0;
            const v = Number(joiningSalary.variableMonthly) || 0;
            const o = Number(joiningSalary.otherAllowanceMonthly) || 0;
            const pt = Number(joiningSalary.ptMonthly) || 0;
            const grossM = b + h + v + o;
            const netM = Math.max(0, grossM - pt);
            return (
              <form onSubmit={handleRequestJoiningLetter} className="space-y-4">
                <div>
                  <Label required>Date of Joining</Label>
                  <Input type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} required/>
                </div>
                {!joiningLead.email && (
                  <p className="text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2">
                    Candidate email is missing. Add an email address in Hiring Leads before sending the joining letter.
                  </p>
                )}
                <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50/70 dark:bg-slate-800/40">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Salary Components (Monthly ₹)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label required>Basic Salary (₹)</Label>
                      <Input type="number" min="0" placeholder="e.g. 10000" value={joiningSalary.basicMonthly} onChange={(e) => setJoiningSalary((p) => ({ ...p, basicMonthly: e.target.value }))} required/>
                    </div>
                    <div>
                      <Label>House Rent Allowance (₹)</Label>
                      <Input type="number" min="0" placeholder="e.g. 5000" value={joiningSalary.hraMonthly} onChange={(e) => setJoiningSalary((p) => ({ ...p, hraMonthly: e.target.value }))}/>
                    </div>
                    <div>
                      <Label>Bonus / Variable Pay (₹)</Label>
                      <Input type="number" min="0" placeholder="e.g. 5000" value={joiningSalary.variableMonthly} onChange={(e) => setJoiningSalary((p) => ({ ...p, variableMonthly: e.target.value }))}/>
                    </div>
                    <div>
                      <Label>Other Allowance (₹)</Label>
                      <Input type="number" min="0" placeholder="e.g. 10000" value={joiningSalary.otherAllowanceMonthly} onChange={(e) => setJoiningSalary((p) => ({ ...p, otherAllowanceMonthly: e.target.value }))}/>
                    </div>
                    <div className="sm:col-span-2">
                      <Label>Professional Tax (PT) Deduction (₹)</Label>
                      <Input type="number" min="0" placeholder="e.g. 200" value={joiningSalary.ptMonthly} onChange={(e) => setJoiningSalary((p) => ({ ...p, ptMonthly: e.target.value }))}/>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-xs">
                    <div>
                      <span className="text-slate-500">Gross Salary:</span>{" "}
                      <strong className="text-slate-900 dark:text-slate-100">₹{grossM.toLocaleString("en-IN")}/mo</strong>{" "}
                      <span className="text-slate-500">(₹{(grossM * 12).toLocaleString("en-IN")}/yr)</span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500">Net Payable:</span>{" "}
                      <strong className="text-emerald-700 dark:text-emerald-400">₹{netM.toLocaleString("en-IN")}/mo</strong>{" "}
                      <span className="text-slate-500">(₹{(netM * 12).toLocaleString("en-IN")}/yr)</span>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  Review the summary on the next step before emailing the Joining Letter PDF &amp; onboarding form link to <strong>{joiningLead.email || "candidate"}</strong>.
                </p>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeJoiningModal}>Cancel</Button>
                  <Button type="submit" disabled={!joiningLead.email || grossM <= 0}>
                    Preview Letter &amp; Send
                  </Button>
                </div>
              </form>
            );
          })()}
        </Modal>

        {/* Step 2: Mandatory Live PDF Preview Before Sending Appointment Letter */}
        <DocumentPreviewSendModal
          open={Boolean(joiningLead && confirmJoiningStep)}
          onClose={() => !sendingOffer && setConfirmJoiningStep(false)}
          title={`Preview Appointment Letter · ${joiningLead?.name || ""}`}
          recipientEmail={joiningLead?.email || ""}
          filename={`Appointment-Letter-${String(joiningLead?.name || "Candidate").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`}
          pdfRequest={joiningLead && confirmJoiningStep ? {
              url: `/api/leads/${joiningLead._id}/letter-preview`,
              method: "POST",
              body: {
                  role: joiningLead.interestedRole || "Team Member",
                  dateOfJoining: joiningDate,
                  isJoiningLetter: true,
                  joiningSalary: {
                      basicMonthly: Math.max(0, Number(joiningSalary.basicMonthly) || 0),
                      hraMonthly: Math.max(0, Number(joiningSalary.hraMonthly) || 0),
                      variableMonthly: Math.max(0, Number(joiningSalary.variableMonthly) || 0),
                      otherAllowanceMonthly: Math.max(0, Number(joiningSalary.otherAllowanceMonthly) || 0),
                      ptMonthly: Math.max(0, Number(joiningSalary.ptMonthly) || 0),
                  },
              },
          } : null}
          showBrandSelector
          confirmLabel="Confirm & Send Appointment Letter"
          sending={sendingOffer}
          onConfirmSend={sendJoiningLetter}
        />
      </div>
    );
}
