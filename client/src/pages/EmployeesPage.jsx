import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Eye, AlertCircle, FileSpreadsheet, RotateCcw } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Select, StatusBadge, } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { WorkModeToggle } from "../components/work-mode-toggle";
import { useToast } from "../components/providers";
import { DEPARTMENTS, DEPARTMENT_ROLES, formatINR } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";
export default function EmployeesPage() {
    const qc = useQueryClient();
    const { toast } = useToast();
    const [togglingModeId, setTogglingModeId] = useState("");
    const [search, setSearch] = useState("");
    const deferredSearch = useDeferredValue(search);
    const [department, setDepartment] = useState("ALL");
    const [roleFilter, setRoleFilter] = useState("ALL");
    const [status, setStatus] = useState("ACTIVE");
    const [empTypeFilter, setEmpTypeFilter] = useState("ALL");
    const [workModeFilter, setWorkModeFilter] = useState("ALL");
    const [docsFilter, setDocsFilter] = useState("ALL");
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;
    useEffect(() => {
        setPage(1);
    }, [deferredSearch, department, roleFilter, status, empTypeFilter, workModeFilter, docsFilter]);
    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const isAdmin = meData?.user?.role === "ADMIN";
    const { data, isLoading } = useQuery({
        queryKey: ["employees", deferredSearch, department, status],
        queryFn: () => fetch(`/api/employees?search=${encodeURIComponent(deferredSearch)}&department=${encodeURIComponent(department)}&status=${encodeURIComponent(status)}`, { credentials: "include" }).then((r) => r.json()),
        placeholderData: keepPreviousData,
    });
    const rawEmployees = data?.employees || [];
    const departmentOptions = useMemo(() => {
        const legacy = rawEmployees.map((e) => e.employment?.department).filter((d) => d && !DEPARTMENTS.includes(d));
        return [...DEPARTMENTS, ...Array.from(new Set(legacy)).sort()];
    }, [rawEmployees]);
    const roleOptions = useMemo(() => {
        const base = department !== "ALL" && DEPARTMENT_ROLES[department]
            ? DEPARTMENT_ROLES[department]
            : Object.values(DEPARTMENT_ROLES).flat();
        const existing = rawEmployees
            .filter((e) => department === "ALL" || e.employment?.department === department)
            .map((e) => e.employment?.designation)
            .filter(Boolean);
        return Array.from(new Set([...base, ...existing]));
    }, [department, rawEmployees]);
    const employees = useMemo(() => rawEmployees.filter((e) => {
        if (roleFilter !== "ALL" && e.employment?.designation !== roleFilter)
            return false;
        if (empTypeFilter !== "ALL" && e.employment?.employmentType !== empTypeFilter)
            return false;
        if (workModeFilter !== "ALL") {
            const wm = e.employment?.workMode === "WFH" ? "WFH" : "OFFICE";
            if (wm !== workModeFilter)
                return false;
        }
        if (docsFilter === "COMPLETE" && (e.missingDocs?.length || 0) > 0)
            return false;
        if (docsFilter === "MISSING" && (e.missingDocs?.length || 0) === 0)
            return false;
        return true;
    }), [rawEmployees, roleFilter, empTypeFilter, workModeFilter, docsFilter]);
    const totalPages = Math.max(1, Math.ceil(employees.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedEmployees = employees.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    const hasActiveFilters = Boolean(search.trim()) || department !== "ALL" || roleFilter !== "ALL" || status !== "ACTIVE" || empTypeFilter !== "ALL" || workModeFilter !== "ALL" || docsFilter !== "ALL";
    function clearFilters() {
        setSearch("");
        setDepartment("ALL");
        setRoleFilter("ALL");
        setStatus("ACTIVE");
        setEmpTypeFilter("ALL");
        setWorkModeFilter("ALL");
        setDocsFilter("ALL");
    }
    async function toggleWorkMode(emp, nextIsWfh) {
        if (!isAdmin || togglingModeId)
            return;
        const nextMode = nextIsWfh ? "WFH" : "OFFICE";
        setTogglingModeId(emp._id);
        try {
            const res = await fetch(`/api/employees/${emp._id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ employment: { workMode: nextMode } }),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast(d.error || "Failed to update Work Mode", "error");
                return;
            }
            toast(`${emp.personal?.fullName || emp.employeeCode} set to ${nextMode === "WFH" ? "Work From Home (WFH)" : "Office"}`, "success");
            qc.invalidateQueries({ queryKey: ["employees"] });
            qc.invalidateQueries({ queryKey: ["employee-detail", emp._id] });
            qc.invalidateQueries({ queryKey: ["attendance"] });
            qc.invalidateQueries({ queryKey: ["bdm-report"] });
            qc.invalidateQueries({ queryKey: ["wfh-today"] });
            qc.invalidateQueries({ queryKey: ["employee-me"] });
        }
        catch {
            toast("Network error while updating Work Mode", "error");
        }
        finally {
            setTogglingModeId("");
        }
    }
    function handleExportExcel() {
        exportToExcel("employees-directory.xlsx", "Employees", [
            { header: "Emp ID", key: "employeeCode" },
            { header: "Branch", value: (e) => e.branch === "CHENNAI" ? "Chennai" : "Ahmedabad" },
            { header: "Full Name", value: (e) => e.personal?.fullName || "" },
            { header: "Email", value: (e) => e.personal?.email || "" },
            { header: "Phone", value: (e) => e.personal?.phone || "" },
            { header: "Department", value: (e) => e.employment?.department || "" },
            { header: "Designation", value: (e) => e.employment?.designation || "" },
            { header: "Work Mode", value: (e) => e.employment?.workMode === "WFH" ? "WFH" : "Office" },
            { header: "Date of Joining", value: (e) => e.employment?.dateOfJoining || "" },
            { header: "Monthly Gross (INR)", value: (e) => e.salaryStructure ? Number((e.salaryStructure.monthlyGrossPaise / 100).toFixed(2)) : 0 },
            { header: "Bank Name", value: (e) => e.bank?.bankName || "" },
            { header: "IFSC", value: (e) => e.bank?.ifsc || "" },
            { header: "Missing Docs", value: (e) => e.missingDocs?.length ? e.missingDocs.join(", ") : "Complete" },
            { header: "Status", key: "status" },
        ], employees);
    }
    return (<div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Employee Directory</h1>
          <p className="text-sm text-slate-500">
            View employee profiles, salary structures, document checklists, and exits.
          </p>
        </div>
        {isAdmin && (
          <Button variant="outline" onClick={handleExportExcel} disabled={!employees.length}>
            <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
          </Button>
        )}
      </div>

      <Card className="p-4 space-y-2.5">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
            <Input placeholder="Search by Emp ID, name, email, or designation..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10"/>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 xl:flex xl:items-center shrink-0">
            <Select value={department} onChange={(e) => { setDepartment(e.target.value); setRoleFilter("ALL"); }} className="xl:w-36">
              <option value="ALL">All Departments</option>
              {departmentOptions.map((d) => (<option key={d} value={d}>{d}</option>))}
            </Select>
            <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="xl:w-36">
              <option value="ALL">All Roles</option>
              {roleOptions.map((r) => (<option key={r} value={r}>{r}</option>))}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="xl:w-32">
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="EXITED">Exited</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
            <Select value={empTypeFilter} onChange={(e) => setEmpTypeFilter(e.target.value)} className="xl:w-32">
              <option value="ALL">All Types</option>
              <option value="FULL_TIME">Full Time</option>
              <option value="PART_TIME">Part Time</option>
              <option value="CONTRACT">Contract</option>
              <option value="INTERN">Intern</option>
            </Select>
            <Select value={workModeFilter} onChange={(e) => setWorkModeFilter(e.target.value)} className="xl:w-32">
              <option value="ALL">All Modes</option>
              <option value="OFFICE">Office</option>
              <option value="WFH">WFH</option>
            </Select>
            <Select value={docsFilter} onChange={(e) => setDocsFilter(e.target.value)} className="xl:w-36">
              <option value="ALL">All Docs</option>
              <option value="COMPLETE">Docs Complete</option>
              <option value="MISSING">Missing Docs</option>
            </Select>
          </div>
          {hasActiveFilters && (<Button type="button" size="sm" variant="outline" onClick={clearFilters} className="h-10 shrink-0 whitespace-nowrap">
              <RotateCcw className="w-3.5 h-3.5"/> Clear
            </Button>)}
        </div>
        {hasActiveFilters && (<p className="text-xs text-slate-500">
            Showing <strong className="text-slate-800 dark:text-slate-200">{employees.length}</strong> of{" "}
            <strong className="text-slate-800 dark:text-slate-200">{rawEmployees.length}</strong> employee(s)
          </p>)}
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">Emp ID</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Monthly Gross</th>
                <th className="px-4 py-3">Docs Checklist</th>
                <th className="px-4 py-3 whitespace-nowrap">Work Mode</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {isLoading ? (<tr>
                  <td colSpan={8}>
                    <BrandedLoader label="Loading employee directory..."/>
                  </td>
                </tr>) : paginatedEmployees.length === 0 ? (<tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No employees match your filters.
                  </td>
                </tr>) : (paginatedEmployees.map((e) => (<tr key={e._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        {e.employeeCode}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{e.personal.fullName}</div>
                        <div className="text-xs text-slate-500">{e.personal.email}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium flex items-center gap-1.5 flex-wrap">
                          <span>{e.employment.department}</span>
                          {e.employment?.workMode === "WFH" && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                              WFH
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500">{e.employment.designation}</div>
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {e.salaryStructure
                ? formatINR(e.salaryStructure.monthlyGrossPaise)
                : "-"}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {e.missingDocs && e.missingDocs.length > 0 ? (<span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                            <AlertCircle className="w-3.5 h-3.5"/> Missing:{" "}
                            {e.missingDocs.join(", ")}
                          </span>) : (<span className="text-emerald-600 font-medium">Complete</span>)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isAdmin ? (
                          <WorkModeToggle
                            compact
                            checked={e.employment?.workMode === "WFH"}
                            loading={togglingModeId === e._id}
                            onToggle={(nextIsWfh) => toggleWorkMode(e, nextIsWfh)}
                          />
                        ) : (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${e.employment?.workMode === "WFH"
                              ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                            {e.employment?.workMode === "WFH" ? "WFH" : "Office"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={e.status}/>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link to={`/employees/${e._id}`}>
                          <Button size="sm" variant="outline">
                            <Eye className="w-3.5 h-3.5"/> View
                          </Button>
                        </Link>
                      </td>
                    </tr>)))}
            </tbody>
          </table>
        </div>
        <Pagination page={safePage} totalItems={employees.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
      </Card>
    </div>);
}
