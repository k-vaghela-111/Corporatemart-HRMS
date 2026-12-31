import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
    AlertCircle,
    Briefcase,
    CalendarClock,
    Clock,
    Loader2,
    Mail,
    MapPin,
    PhoneCall,
    RefreshCw,
    UserRound,
} from "lucide-react";
import { Button, Input, Modal, StatusBadge } from "./ui/primitives";
import { apiJson } from "../lib/api";
import { EMPTY_ARRAY, getTodayDate } from "../lib/utils";

function addDaysToDateStr(dateStr, days) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
    if (!m)
        return getTodayDate();
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().slice(0, 10);
}

const CALL_BADGE = {
    INTERVIEW_SCHEDULED: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
    INTERVIEW_RESCHEDULED: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
    INTERESTED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    HOT: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
    WARM: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    NOT_PICKUP: "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
    PENDING: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const STAGE_LABELS = {
    NONE: "Direct / Lead",
    LINK_SENT: "Link Sent (Awaiting Video)",
    SCREENING: "Screening",
    APTITUDE: "Aptitude",
    HR_ROUND: "HR Round",
    MANAGER_ROUND: "Manager Round",
    FINAL_ROUND: "Final Round",
    SELECTED: "Selected",
    REJECTED: "Rejected",
};

export function TodayInterviewsPopup({ user, branch, blockedByOtherPopup = false }) {
    const navigate = useNavigate();
    const enabled = Boolean(user && (user.role === "HR" || user.role === "ADMIN"));
    const today = getTodayDate();
    const tomorrow = addDaysToDateStr(today, 1);

    const [open, setOpen] = useState(false);
    const [selectedDate, setSelectedDate] = useState(today);
    const [autoCheckedKey, setAutoCheckedKey] = useState("");

    const storageKey = user?.userId ? `cm_hr_interviews_${user.userId}_${branch || "AHMEDABAD"}_${today}` : "";

    const { data: todayData } = useQuery({
        queryKey: ["today-interviews", branch, today],
        queryFn: ({ signal }) => apiJson(`/api/leads/interviews-by-date?date=${encodeURIComponent(today)}`, { signal }),
        enabled,
        staleTime: 60_000,
        refetchInterval: 180_000,
        refetchIntervalInBackground: false,
    });

    const todayCount = todayData?.count ?? 0;

    useEffect(() => {
        if (!enabled || !storageKey || blockedByOtherPopup || !todayData)
            return;
        if (autoCheckedKey === storageKey)
            return;
        let dismissed = false;
        try {
            dismissed = sessionStorage.getItem(storageKey) === "1";
        }
        catch {
            dismissed = false;
        }
        setAutoCheckedKey(storageKey);
        if (todayCount > 0 && !dismissed) {
            setSelectedDate(today);
            setOpen(true);
        }
    }, [enabled, storageKey, blockedByOtherPopup, todayData, todayCount, autoCheckedKey]);

    const {
        data: modalData,
        isLoading: modalLoading,
        isFetching: modalFetching,
        isError: modalError,
        error: modalErrObj,
        refetch: refetchModal,
    } = useQuery({
        queryKey: ["interviews-by-date", branch, selectedDate],
        queryFn: ({ signal }) => apiJson(`/api/leads/interviews-by-date?date=${encodeURIComponent(selectedDate)}`, { signal }),
        enabled: enabled && open,
        placeholderData: keepPreviousData,
    });

    if (!enabled)
        return null;

    const list = modalData?.interviews || EMPTY_ARRAY;
    const isTodaySelected = selectedDate === today;

    function handleClose() {
        setOpen(false);
        if (storageKey && todayCount > 0) {
            try {
                sessionStorage.setItem(storageKey, "1");
            }
            catch {
                // ignore storage errors
            }
        }
    }

    function openManual() {
        setSelectedDate(today);
        setOpen(true);
    }

    function goToLeads() {
        handleClose();
        navigate(`/leads?interviewDate=${encodeURIComponent(selectedDate)}`);
    }

    function goToInterviews() {
        handleClose();
        navigate("/interviews");
    }

    return (
      <>
        <button
          type="button"
          onClick={openManual}
          title={todayCount > 0 ? `${todayCount} interview(s) scheduled today` : "View interviews by date"}
          aria-label="Today's interviews"
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${todayCount > 0
              ? "border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200 dark:hover:bg-sky-900/60"
              : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
        >
          <CalendarClock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0"/>
          <span className="hidden md:inline">Interviews</span>
          {todayCount > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-sky-600 text-white text-[10px] font-bold tabular-nums">
              {todayCount}
            </span>
          )}
        </button>

        <Modal
          open={open}
          onClose={handleClose}
          title={isTodaySelected ? `Today's Interviews · ${selectedDate}` : `Scheduled Interviews · ${selectedDate}`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="date"
                  aria-label="Filter interviews by date"
                  value={selectedDate}
                  onChange={(e) => {
                      if (e.target.value)
                          setSelectedDate(e.target.value);
                  }}
                  className="h-8 w-40 text-xs"
                />
                <Button type="button" size="sm" variant={selectedDate === today ? "primary" : "outline"} className="h-8 px-2.5 text-xs" onClick={() => setSelectedDate(today)}>
                  Today
                </Button>
                <Button type="button" size="sm" variant={selectedDate === tomorrow ? "primary" : "outline"} className="h-8 px-2.5 text-xs" onClick={() => setSelectedDate(tomorrow)}>
                  Tomorrow
                </Button>
              </div>
              <div className="flex items-center gap-2">
                {modalFetching && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600"/>}
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300 tabular-nums">
                  {list.length} Interview{list.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>

            {modalLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-sky-600"/>
                <p className="text-xs font-medium">Loading scheduled interviews...</p>
              </div>
            ) : modalError ? (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
                <AlertCircle className="w-7 h-7 text-rose-500"/>
                <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">{modalErrObj?.message || "Failed to load interviews."}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => refetchModal()}>
                  <RefreshCw className="w-3.5 h-3.5"/> Retry
                </Button>
              </div>
            ) : list.length === 0 ? (
              <div className="py-10 text-center space-y-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
                <CalendarClock className="w-7 h-7 text-slate-400 mx-auto"/>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  No interviews scheduled on {selectedDate}
                </p>
                <p className="text-xs text-slate-500">Use the date picker above to check another date.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
                {list.map((person) => {
                    const callStatus = person.callStatus || "PENDING";
                    const stageLabel = STAGE_LABELS[person.pipelineStage || "NONE"] || person.pipelineStage;
                    return (
                      <div key={person._id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 shadow-2xs">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 shrink-0">
                                <UserRound className="w-4 h-4"/>
                              </span>
                              <p className="font-bold text-sm text-slate-900 dark:text-white">{person.name}</p>
                              {person.interestedRole && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                  <Briefcase className="w-3 h-3"/> {person.interestedRole}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-mono">
                              <Clock className="w-3 h-3"/> {person.interviewTime || "Time TBD"}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${CALL_BADGE[callStatus] || CALL_BADGE.PENDING}`}>
                              {String(callStatus).replace(/_/g, " ")}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                          {person.phone && (
                            <a href={`tel:${String(person.phone).replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline">
                              <PhoneCall className="w-3.5 h-3.5 shrink-0"/> {person.phone}
                            </a>
                          )}
                          {person.email && (
                            <p className="inline-flex items-center gap-1.5 truncate">
                              <Mail className="w-3.5 h-3.5 text-sky-600 shrink-0"/>
                              <span className="truncate">{person.email}</span>
                            </p>
                          )}
                          {person.city && (
                            <p className="inline-flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0"/> {person.city}
                            </p>
                          )}
                          <p className="text-slate-500 dark:text-slate-400">
                            Stage: <strong className="text-slate-700 dark:text-slate-200">{stageLabel}</strong>
                            {person.experience ? ` · ${person.experience}` : ""}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                          {person.remarks ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-md" title={person.remarks}>
                              Remark: <span className="text-slate-700 dark:text-slate-200">{person.remarks}</span>
                            </p>
                          ) : (
                            <span className="text-[11px] text-slate-400">No remark added</span>
                          )}
                          {person.finalStatus && person.finalStatus !== "PENDING" && (
                            <StatusBadge status={person.finalStatus}/>
                          )}
                        </div>
                      </div>
                    );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={goToLeads}>
                  Filter in Leads
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={goToInterviews}>
                  Open Interviews
                </Button>
              </div>
              <Button type="button" size="sm" onClick={handleClose}>
                Got It
              </Button>
            </div>
          </div>
        </Modal>
      </>
    );
}
