import React, { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertCircle, CalendarClock, FileSpreadsheet, PhoneCall, PhoneMissed, RotateCcw, Search, ThumbsDown, ThumbsUp, Video } from "lucide-react";
import { BrandedLoader, Button, Card, Input } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { apiJson } from "../lib/api";
import { useDebounce } from "../lib/use-debounce";
import { EMPTY_ARRAY, getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

function formatDateTimeSafe(iso) {
    if (!iso)
        return "-";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "-" : d.toLocaleString();
}

const CALL_BADGE = {
    INTERESTED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    HOT: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    WARM: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    NOT_INTERESTED: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
    LOST: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
    NOT_PICKUP: "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
    INTERVIEW_SCHEDULED: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
    INTERVIEW_RESCHEDULED: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
    COMPANY_DETAILS_SHARED: "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300",
    NOT_FIT: "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300",
    PENDING: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

export default function AdminCallsPage() {
    const [date, setDate] = useState(getTodayDate());
    const [search, setSearch] = useState("");
    const debouncedSearch = useDebounce(search, 280);
    const [widgetFilter, setWidgetFilter] = useState("ALL");
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 15;

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["admin-calls", date, debouncedSearch],
        queryFn: ({ signal }) => apiJson(`/api/leads/calls-overview?date=${encodeURIComponent(date)}&search=${encodeURIComponent(debouncedSearch)}`, { signal }),
        placeholderData: keepPreviousData,
    });

    const summary = data?.summary || {};
    const allCalls = data?.calls || EMPTY_ARRAY;
    const calls = useMemo(() => allCalls.filter((c) => {
        const st = c.currentCallStatus || c.status || "PENDING";
        if (widgetFilter === "INTERESTED")
            return st === "INTERESTED" || st === "HOT" || st === "WARM";
        if (widgetFilter === "NOT_INTERESTED")
            return st === "NOT_INTERESTED" || st === "LOST";
        if (widgetFilter === "NOT_PICKUP")
            return st === "NOT_PICKUP";
        if (widgetFilter === "SCREENING_SENT")
            return Boolean(c.screeningStatus && c.screeningStatus !== "NOT_SENT");
        if (widgetFilter === "INTERVIEW_SCHEDULED")
            return st === "INTERVIEW_SCHEDULED" || st === "INTERVIEW_RESCHEDULED" || Boolean(c.interviewDate);
        return true;
    }), [allCalls, widgetFilter]);
    const totalPages = Math.max(1, Math.ceil(calls.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginated = calls.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    const toggleWidgetFilter = (key) => {
        setWidgetFilter((prev) => (prev === key ? "ALL" : key));
        setPage(1);
    };

    function handleExportExcel() {
        exportToExcel(`hr-calls-${date}.xlsx`, "HR Calls", [
            { header: "Date & Time", value: (c) => formatDateTimeSafe(c.calledAt) },
            { header: "Candidate Name", key: "name" },
            { header: "Phone", value: (c) => c.phone || "" },
            { header: "Email", value: (c) => c.email || "" },
            { header: "Role", value: (c) => c.interestedRole || "" },
            { header: "Call Status", value: (c) => String(c.status || "PENDING").replace(/_/g, " ") },
            { header: "Calls Count", value: (c) => c.callCount ?? 1 },
            { header: "Screening Status", value: (c) => (c.screeningStatus && c.screeningStatus !== "NOT_SENT" ? String(c.screeningStatus).replace(/_/g, " ") : "Not Sent") },
            { header: "Interview Date", value: (c) => c.interviewDate || "" },
            { header: "Interview Time", value: (c) => c.interviewTime || "" },
            { header: "Called By", value: (c) => c.calledByName || "" },
            { header: "Note", value: (c) => c.note || "" },
        ], calls);
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">HR Calling Report</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Monitor daily HR calls, candidate interest, missed calls, screening links sent, and scheduled interviews.
            </p>
          </div>
          <Button variant="outline" onClick={handleExportExcel} disabled={!calls.length} className="shrink-0">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
          </Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <button type="button" onClick={() => { setWidgetFilter("ALL"); setPage(1); }} className="text-left w-full">
            <Card className={`p-4 flex items-center justify-between cursor-pointer transition-all hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 ${widgetFilter === "ALL" ? "ring-2 ring-indigo-500/70 bg-indigo-50/40 dark:bg-indigo-950/20" : ""}`}>
              <div>
                <p className="text-xs font-semibold text-slate-500">Total Calls</p>
                <p className="text-2xl font-extrabold mt-1">{summary.totalCalls ?? 0}</p>
              </div>
              <PhoneCall className="w-6 h-6 text-indigo-500 shrink-0"/>
            </Card>
          </button>
          <button type="button" onClick={() => toggleWidgetFilter("INTERESTED")} className="text-left w-full">
            <Card className={`p-4 flex items-center justify-between cursor-pointer transition-all hover:shadow-md hover:border-emerald-300 dark:hover:border-emerald-700 ${widgetFilter === "INTERESTED" ? "ring-2 ring-emerald-500/70 bg-emerald-50/40 dark:bg-emerald-950/20" : ""}`}>
              <div>
                <p className="text-xs font-semibold text-emerald-600">Interested</p>
                <p className="text-2xl font-extrabold mt-1 text-emerald-600">{summary.interested ?? 0}</p>
              </div>
              <ThumbsUp className="w-6 h-6 text-emerald-500 shrink-0"/>
            </Card>
          </button>
          <button type="button" onClick={() => toggleWidgetFilter("NOT_INTERESTED")} className="text-left w-full">
            <Card className={`p-4 flex items-center justify-between cursor-pointer transition-all hover:shadow-md hover:border-rose-300 dark:hover:border-rose-700 ${widgetFilter === "NOT_INTERESTED" ? "ring-2 ring-rose-500/70 bg-rose-50/40 dark:bg-rose-950/20" : ""}`}>
              <div>
                <p className="text-xs font-semibold text-rose-600">Not Interested</p>
                <p className="text-2xl font-extrabold mt-1 text-rose-600">{summary.notInterested ?? 0}</p>
              </div>
              <ThumbsDown className="w-6 h-6 text-rose-500 shrink-0"/>
            </Card>
          </button>
          <button type="button" onClick={() => toggleWidgetFilter("NOT_PICKUP")} className="text-left w-full">
            <Card className={`p-4 flex items-center justify-between cursor-pointer transition-all hover:shadow-md hover:border-purple-300 dark:hover:border-purple-700 ${widgetFilter === "NOT_PICKUP" ? "ring-2 ring-purple-500/70 bg-purple-50/40 dark:bg-purple-950/20" : ""}`}>
              <div>
                <p className="text-xs font-semibold text-purple-600">Not Picked Up</p>
                <p className="text-2xl font-extrabold mt-1 text-purple-600">{summary.notPickup ?? 0}</p>
              </div>
              <PhoneMissed className="w-6 h-6 text-purple-500 shrink-0"/>
            </Card>
          </button>
          <button type="button" onClick={() => toggleWidgetFilter("SCREENING_SENT")} className="text-left w-full">
            <Card className={`p-4 flex items-center justify-between cursor-pointer transition-all hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 ${widgetFilter === "SCREENING_SENT" ? "ring-2 ring-indigo-500/70 bg-indigo-50/40 dark:bg-indigo-950/20" : ""}`}>
              <div>
                <p className="text-xs font-semibold text-indigo-600">Screening Link Sent</p>
                <p className="text-2xl font-extrabold mt-1 text-indigo-600">{summary.screeningLinkSent ?? 0}</p>
              </div>
              <Video className="w-6 h-6 text-indigo-500 shrink-0"/>
            </Card>
          </button>
          <button type="button" onClick={() => toggleWidgetFilter("INTERVIEW_SCHEDULED")} className="text-left w-full">
            <Card className={`p-4 flex items-center justify-between cursor-pointer transition-all hover:shadow-md hover:border-sky-300 dark:hover:border-sky-700 ${widgetFilter === "INTERVIEW_SCHEDULED" ? "ring-2 ring-sky-500/70 bg-sky-50/40 dark:bg-sky-950/20" : ""}`}>
              <div>
                <p className="text-xs font-semibold text-sky-600">Interview Scheduled</p>
                <p className="text-2xl font-extrabold mt-1 text-sky-600">{summary.interviewScheduled ?? 0}</p>
              </div>
              <CalendarClock className="w-6 h-6 text-sky-500 shrink-0"/>
            </Card>
          </button>
        </div>

        <Card className="p-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
              <Input placeholder="Search candidate name, phone, email, or role..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="pl-10"/>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input type="date" value={date === "ALL" ? "" : date} onChange={(e) => { setDate(e.target.value || "ALL"); setPage(1); }} className="w-44"/>
              <Button type="button" size="sm" variant="outline" onClick={() => { setDate((d) => d === getTodayDate() ? "ALL" : getTodayDate()); setPage(1); }}>
                {date === getTodayDate() ? "All Dates" : "Today"}
              </Button>
              {(date !== "ALL" || search.trim() || widgetFilter !== "ALL") && (
                <Button type="button" size="sm" variant="outline" onClick={() => { setDate("ALL"); setSearch(""); setWidgetFilter("ALL"); setPage(1); }}>
                  <RotateCcw className="w-3.5 h-3.5"/> Reset
                </Button>
              )}
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Call Status</th>
                  <th className="px-4 py-3">Calls</th>
                  <th className="px-4 py-3">Screening Link</th>
                  <th className="px-4 py-3">Interview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {isLoading ? (
                  <tr><td colSpan={7}><BrandedLoader label="Loading calls..."/></td></tr>
                ) : isError ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <AlertCircle className="w-6 h-6 text-rose-500"/>
                        <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">
                          {error?.message || "Failed to load HR call records."}
                        </p>
                        <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
                          Retry
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : paginated.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No call records found.</td></tr>
                ) : (
                  paginated.map((c) => {
                      const statusKey = c.status || "PENDING";
                      const linkSent = c.screeningStatus && c.screeningStatus !== "NOT_SENT";
                      return (
                        <tr key={c._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 text-xs font-mono whitespace-nowrap">
                            {formatDateTimeSafe(c.calledAt)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold">{c.name || "—"}</div>
                            <div className="text-xs text-slate-500">{c.phone || ""} {c.email ? `· ${c.email}` : ""}</div>
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">{c.interestedRole || "-"}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold ${CALL_BADGE[statusKey] || CALL_BADGE.PENDING}`}>
                              {String(statusKey).replace(/_/g, " ")}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-bold">{c.callCount ?? 0}x</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold ${linkSent
                                ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"}`}>
                              {linkSent ? String(c.screeningStatus).replace(/_/g, " ") : "Not Sent"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {c.interviewDate ? `${c.interviewDate} ${c.interviewTime || ""}` : "-"}
                          </td>
                        </tr>
                      );
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={safePage} totalItems={calls.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
        </Card>
      </div>
    );
}
