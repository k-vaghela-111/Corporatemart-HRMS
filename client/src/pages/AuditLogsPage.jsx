import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, FileSpreadsheet, RotateCcw } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Select, StatusBadge } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { apiJson } from "../lib/api";
import { useDebounce } from "../lib/use-debounce";
import { EMPTY_ARRAY } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

const IST_DATE_FMT = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});

const IST_DATETIME_FMT = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
});

function toISTDateStr(iso) {
    if (!iso)
        return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return "";
    return IST_DATE_FMT.format(d);
}

function formatISTDateTime(iso) {
    if (!iso)
        return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return String(iso);
    return IST_DATETIME_FMT.format(d);
}

const PAGE_SIZE = 20;

export default function AuditLogsPage() {
    const [search, setSearch] = useState("");
    const debouncedSearch = useDebounce(search, 280);
    const [roleFilter, setRoleFilter] = useState("ALL");
    const [actionFilter, setActionFilter] = useState("ALL");
    const [entityFilter, setEntityFilter] = useState("ALL");
    const [dateFilter, setDateFilter] = useState("");
    const [page, setPage] = useState(1);

    useEffect(() => {
        setPage(1);
    }, [debouncedSearch, roleFilter, actionFilter, entityFilter, dateFilter]);

    const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
        queryKey: ["audit-logs", debouncedSearch],
        queryFn: ({ signal }) => apiJson(`/api/audit-logs?search=${encodeURIComponent(debouncedSearch)}`, { signal }),
        placeholderData: keepPreviousData,
    });

    const rawLogs = data?.logs ?? EMPTY_ARRAY;
    const distinctActions = useMemo(
        () => Array.from(new Set(rawLogs.map((l) => l.action).filter(Boolean))).sort(),
        [rawLogs]
    );
    const distinctEntities = useMemo(
        () => Array.from(new Set(rawLogs.map((l) => l.entityType).filter(Boolean))).sort(),
        [rawLogs]
    );
    const logs = useMemo(() => rawLogs.filter((l) => {
        if (roleFilter !== "ALL" && l.actorRole !== roleFilter)
            return false;
        if (actionFilter !== "ALL" && l.action !== actionFilter)
            return false;
        if (entityFilter !== "ALL" && l.entityType !== entityFilter)
            return false;
        if (dateFilter && toISTDateStr(l.createdAt) !== dateFilter)
            return false;
        return true;
    }), [rawLogs, roleFilter, actionFilter, entityFilter, dateFilter]);

    const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedLogs = logs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    const hasActiveFilters = Boolean(search.trim()) || roleFilter !== "ALL" || actionFilter !== "ALL" || entityFilter !== "ALL" || Boolean(dateFilter);
    function clearFilters() {
        setSearch("");
        setRoleFilter("ALL");
        setActionFilter("ALL");
        setEntityFilter("ALL");
        setDateFilter("");
    }

    function exportExcel() {
        if (!logs.length)
            return;
        exportToExcel("audit-logs.xlsx", "Audit Logs", [
            { header: "Timestamp (IST)", value: (l) => formatISTDateTime(l.createdAt) },
            { header: "Actor", key: "actorName" },
            { header: "Role", key: "actorRole" },
            { header: "Action", key: "action" },
            { header: "Entity Type", key: "entityType" },
            { header: "Entity ID", key: "entityId" },
            { header: "Details", value: (l) => JSON.stringify(l.details || {}) },
        ], logs);
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Audit Logs</h1>
            <p className="text-sm text-slate-500">
              Immutable trail of sensitive field reveals, payroll runs, payouts, and user changes (IST).
            </p>
          </div>
          <Button variant="outline" onClick={exportExcel} disabled={!logs.length}>
            <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
          </Button>
        </div>

        <Card className="p-4 space-y-2.5">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
              <Input
                placeholder="Search by actor, action, or entity..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-2.5 shrink-0">
              <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="lg:w-36">
                <option value="ALL">All Roles</option>
                <option value="ADMIN">Admin</option>
                <option value="HR">HR</option>
                <option value="ACCOUNTS">Accounts</option>
                <option value="SYSTEM">System</option>
              </Select>
              <Select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="lg:w-48">
                <option value="ALL">All Actions</option>
                {distinctActions.map((act) => (
                  <option key={act} value={act}>{act.replace(/_/g, " ")}</option>
                ))}
              </Select>
              <Select value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)} className="lg:w-40">
                <option value="ALL">All Entities</option>
                {distinctEntities.map((ent) => (
                  <option key={ent} value={ent}>{ent}</option>
                ))}
              </Select>
              <Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="lg:w-44"/>
            </div>
            {hasActiveFilters && (<Button type="button" size="sm" variant="outline" onClick={clearFilters} className="h-10 shrink-0 whitespace-nowrap">
                <RotateCcw className="w-3.5 h-3.5"/> Clear
              </Button>)}
          </div>
          {hasActiveFilters && (<p className="text-xs text-slate-500">
              Showing <strong className="text-slate-800 dark:text-slate-200">{logs.length}</strong> of{" "}
              <strong className="text-slate-800 dark:text-slate-200">{rawLogs.length}</strong> audit entries
            </p>)}
        </Card>

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Timestamp (IST)</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {isLoading ? (
                  <tr>
                    <td colSpan={5}><BrandedLoader label="Loading audit trail..."/></td>
                  </tr>
                ) : isError ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center space-y-3">
                      <p className="text-sm text-rose-600 dark:text-rose-400">
                        {error?.message || "Failed to load audit logs."}
                      </p>
                      <Button type="button" size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
                        {isFetching ? "Retrying..." : "Retry"}
                      </Button>
                    </td>
                  </tr>
                ) : paginatedLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                      No audit log entries match your filters.
                    </td>
                  </tr>
                ) : (
                  paginatedLogs.map((l) => {
                    const detailEntries = Object.entries(l.details || {}).filter(([, v]) => v !== undefined && v !== null && v !== "");
                    return (
                      <tr key={l._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                        <td className="px-4 py-3 text-xs font-mono text-slate-500 whitespace-nowrap tabular-nums">
                          {formatISTDateTime(l.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-medium">{l.actorName}</span>{" "}
                          <span className="text-xs text-slate-400">({l.actorRole})</span>
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={l.action}/></td>
                        <td className="px-4 py-3 text-xs font-mono">
                          {l.entityType} {l.entityId ? `· ${String(l.entityId).slice(-6)}` : ""}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 max-w-sm">
                          {detailEntries.length > 0
                            ? detailEntries.map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ")
                            : "—"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={safePage} totalItems={logs.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
        </Card>
      </div>
    );
}
