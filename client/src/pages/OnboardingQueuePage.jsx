import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertCircle, Search, Eye, FileSpreadsheet, RotateCcw } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Select, StatusBadge, } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { apiJson } from "../lib/api";
import { useDebounce } from "../lib/use-debounce";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";
import { exportToExcel } from "../lib/export-excel";
import { EMPTY_ARRAY, getTodayDate } from "../lib/utils";
const PAGE_SIZE = 15;
function toLocalDateStr(iso) {
    if (!iso)
        return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return "";
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function formatDateSafe(iso) {
    if (!iso)
        return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}
export default function OnboardingQueuePage() {
    const [status, setStatus] = useState("ALL");
    const [search, setSearch] = useState("");
    const debouncedSearch = useDebounce(search, 280);
    const [dateFilter, setDateFilter] = useState("");
    const [page, setPage] = useState(1);
    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const isAdmin = meData?.user?.role === "ADMIN";
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["onboarding-list", status, debouncedSearch],
        queryFn: ({ signal }) => apiJson(`/api/onboarding?status=${encodeURIComponent(status)}&search=${encodeURIComponent(debouncedSearch)}`, { signal }),
        placeholderData: keepPreviousData,
    });
    const rawSubmissions = data?.submissions || EMPTY_ARRAY;
    const submissions = useMemo(() => (dateFilter
        ? rawSubmissions.filter((s) => toLocalDateStr(s.createdAt) === dateFilter)
        : rawSubmissions), [rawSubmissions, dateFilter]);
    const totalPages = Math.max(1, Math.ceil(submissions.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginated = submissions.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    function handleExportExcel() {
        exportToExcel("onboarding-queue.xlsx", "Onboarding", [
            { header: "Ref #", key: "referenceNo" },
            { header: "Candidate Name", value: (s) => s.personal?.fullName || "" },
            { header: "Email", value: (s) => s.personal?.email || "" },
            { header: "Phone", value: (s) => s.personal?.phone || "" },
            { header: "Qualification", value: (s) => s.education?.highestQualification || s.previousEmployment?.highestQualification || "" },
            { header: "Aadhaar (Masked)", value: (s) => s.identity?.aadhaarMasked || "" },
            { header: "PAN (Masked)", value: (s) => s.identity?.panMasked || "" },
            { header: "Status", key: "status" },
            { header: "Submitted Date", value: (s) => formatDateSafe(s.createdAt) },
        ], submissions);
    }
    return (<div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Candidate Onboarding Queue
          </h1>
          <p className="text-sm text-slate-500">
            Review external candidate submissions before activating employee profiles.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Button size="sm" variant="outline" onClick={handleExportExcel} disabled={!submissions.length}>
              <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
            </Button>
          )}
        </div>
      </div>

      <Card className="p-4 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
            <Input placeholder="Search by ref #, name, email, or phone..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="pl-10"/>
          </div>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="lg:w-48 shrink-0">
            <option value="ALL">All Statuses</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="CORRECTION_REQUESTED">Correction Requested</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </Select>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Input type="date" value={dateFilter} onChange={(e) => { setDateFilter(e.target.value); setPage(1); }} className="w-full sm:w-44 shrink-0" title="Filter by submission date"/>
            <Button type="button" size="sm" variant="outline" onClick={() => { setDateFilter((prev) => prev ? "" : getTodayDate()); setPage(1); }} className="h-10 whitespace-nowrap">
              {dateFilter ? "Show All Dates" : "Today Only"}
            </Button>
            {(search.trim() || status !== "ALL" || dateFilter !== "") && (<Button type="button" size="sm" variant="outline" onClick={() => {
                    setSearch("");
                    setStatus("ALL");
                    setDateFilter("");
                    setPage(1);
                }} className="h-10 whitespace-nowrap">
                <RotateCcw className="w-3.5 h-3.5"/> Reset
              </Button>)}
          </div>
        </div>
        {dateFilter && rawSubmissions.length > submissions.length && (<div className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl px-3 py-2">
            <span>
              Filtered to <strong>{dateFilter}</strong> ({submissions.length} shown).{" "}
              <strong>{rawSubmissions.length - submissions.length}</strong> submission(s) found on other dates.
            </span>
            <button type="button" onClick={() => { setDateFilter(""); setPage(1); }} className="font-semibold underline hover:no-underline shrink-0 ml-2">
              Show All Dates ({rawSubmissions.length})
            </button>
          </div>)}
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">Ref #</th>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Masked IDs</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {isLoading ? (<tr>
                  <td colSpan={7}>
                    <BrandedLoader label="Loading onboarding queue..."/>
                  </td>
                </tr>) : isError ? (<tr>
                  <td colSpan={7} className="px-4 py-10 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <AlertCircle className="w-6 h-6 text-rose-500"/>
                      <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">
                        {error?.message || "Failed to load onboarding submissions."}
                      </p>
                      <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
                        Retry
                      </Button>
                    </div>
                  </td>
                </tr>) : paginated.length === 0 ? (<tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    No onboarding submissions found.
                  </td>
                </tr>) : (paginated.map((s) => (<tr key={s._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        {s.referenceNo || "—"}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          {s.profilePhotoUrl ? (<img src={s.profilePhotoUrl} alt={s.personal?.fullName || "Candidate"} loading="lazy" className="w-10 h-10 rounded-xl object-cover object-top border border-slate-200 dark:border-slate-700 shadow-sm shrink-0"/>) : (<div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 flex items-center justify-center font-bold text-xs border border-sky-200/70 dark:border-sky-800/60 shrink-0">
                              {(s.personal?.fullName || "?").trim().charAt(0).toUpperCase()}
                            </div>)}
                          <span className="font-semibold text-slate-900 dark:text-white truncate">{s.personal?.fullName || "—"}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        <div>{s.personal?.email || "—"}</div>
                        <div>{s.personal?.phone || "—"}</div>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-slate-500">
                        <div>AAD: {s.identity?.aadhaarMasked || "—"}</div>
                        <div>PAN: {s.identity?.panMasked || "—"}</div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={s.status}/>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateSafe(s.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link to={`/onboarding/${s._id}`}>
                          <Button size="sm" variant="outline">
                            <Eye className="w-3.5 h-3.5"/> Review
                          </Button>
                        </Link>
                      </td>
                    </tr>)))}
            </tbody>
          </table>
        </div>
        <Pagination page={safePage} totalItems={submissions.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
      </Card>
    </div>);
}
