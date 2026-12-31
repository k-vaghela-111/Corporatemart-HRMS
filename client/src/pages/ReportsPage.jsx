import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Search, RotateCcw } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Select, StatusBadge } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { ATTENDANCE_SHORT_CODE, MonthlyAttendanceGrid } from "../components/monthly-attendance-grid";
import { DEPARTMENTS, EMPTY_ARRAY, formatINR, getCurrentMonth, getDaysInMonth } from "../lib/utils";
import { apiJson } from "../lib/api";
import { exportToExcel } from "../lib/export-excel";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";

export default function ReportsPage() {
    const [type, setType] = useState("payroll_register");
    const [month, setMonth] = useState(getCurrentMonth());
    const [search, setSearch] = useState("");
    const [department, setDepartment] = useState("ALL");
    const [payStatusFilter, setPayStatusFilter] = useState("ALL");
    const [page, setPage] = useState(1);
    const [exporting, setExporting] = useState(false);
    const exportingRef = useRef(false);
    const exportTimerRef = useRef(null);
    const PAGE_SIZE = 10;

    useEffect(() => () => {
        if (exportTimerRef.current)
            clearTimeout(exportTimerRef.current);
    }, []);

    useEffect(() => {
        setPage(1);
    }, [type, month, search, department, payStatusFilter]);

    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const isAccounts = meData?.user?.role === "ACCOUNTS";
    const isAdmin = meData?.user?.role === "ADMIN";

    const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
        queryKey: ["reports", type, month],
        queryFn: ({ signal }) => apiJson(`/api/reports?type=${encodeURIComponent(type)}&month=${encodeURIComponent(month)}`, { signal }),
        enabled: type !== "monthly_grid",
        placeholderData: keepPreviousData,
    });

    const { data: gridAttData, isLoading: gridAttLoading, isError: gridAttError, error: gridAttErrObj, isFetching: gridAttFetching, refetch: refetchGridAtt } = useQuery({
        queryKey: ["reports-monthly-grid", month],
        queryFn: ({ signal }) => apiJson(`/api/attendance?month=${encodeURIComponent(month)}`, { signal }),
        enabled: type === "monthly_grid",
        placeholderData: keepPreviousData,
    });

    const { data: gridEmpData, isLoading: gridEmpLoading, isError: gridEmpError, error: gridEmpErrObj, isFetching: gridEmpFetching, refetch: refetchGridEmp } = useQuery({
        queryKey: ["reports-monthly-grid-emps"],
        queryFn: ({ signal }) => apiJson("/api/employees?status=ACTIVE", { signal }),
        enabled: type === "monthly_grid",
        placeholderData: keepPreviousData,
    });

    const rawRows = data?.rows ?? EMPTY_ARRAY;
    const rawGridEmployees = gridEmpData?.employees ?? EMPTY_ARRAY;
    const gridRecords = gridAttData?.records ?? EMPTY_ARRAY;
    const q = search.trim().toLowerCase();

    const filteredRows = useMemo(() => rawRows.filter((r) => {
        if (department !== "ALL" && r.department && r.department !== department)
            return false;
        if (type === "payroll_register" && payStatusFilter !== "ALL" && r.paymentStatus !== payStatusFilter)
            return false;
        if (!q)
            return true;
        return [r.employeeCode, r.employeeName, r.department]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q));
    }), [rawRows, department, type, payStatusFilter, q]);

    const filteredGridEmployees = useMemo(() => rawGridEmployees.filter((e) => {
        if (department !== "ALL" && e.employment?.department !== department)
            return false;
        if (!q)
            return true;
        return [e.employeeCode, e.personal?.fullName, e.employment?.department]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q));
    }), [rawGridEmployees, department, q]);

    const dynamicDepts = useMemo(() => Array.from(new Set([
        ...DEPARTMENTS,
        ...rawRows.map((r) => r.department).filter(Boolean),
        ...rawGridEmployees.map((e) => e.employment?.department).filter(Boolean),
    ])).sort(), [rawRows, rawGridEmployees]);

    const toRs = (p) => Number(((Number(p) || 0) / 100).toFixed(2));

    async function handleExportExcel() {
        if (exportingRef.current)
            return;
        exportingRef.current = true;
        setExporting(true);
        try {
            if (type === "payroll_register") {
                await exportToExcel(`payroll-register-${month}.xlsx`, "Payroll Register", [
                    { header: "Emp ID", key: "employeeCode" },
                    { header: "Employee Name", key: "employeeName" },
                    { header: "Department", key: "department" },
                    { header: "Payable Days", key: "payableDays" },
                    { header: "Gross Earned (INR)", value: (r) => toRs(r.grossEarnedPaise) },
                    { header: "Deductions (INR)", value: (r) => toRs(r.totalDeductionsPaise) },
                    { header: "Net Pay (INR)", value: (r) => toRs(r.netPayPaise) },
                    { header: "Payment Status", key: "paymentStatus" },
                    { header: "UTR / Ref", value: (r) => r.utrReference || "" },
                ], filteredRows);
                return;
            }
            if (type === "department_cost") {
                await exportToExcel(`department-cost-${month}.xlsx`, "Department Cost", [
                    { header: "Department", key: "department" },
                    { header: "Employees", key: "employees" },
                    { header: "Gross (INR)", value: (r) => toRs(r.grossPaise) },
                    { header: "Deductions (INR)", value: (r) => toRs(r.deductionsPaise) },
                    { header: "Net Cost (INR)", value: (r) => toRs(r.netPaise) },
                ], filteredRows);
                return;
            }
            if (type === "statutory_summary") {
                await exportToExcel(`statutory-summary-${month}.xlsx`, "Statutory Deductions", [
                    { header: "Emp ID", key: "employeeCode" },
                    { header: "Employee Name", key: "employeeName" },
                    { header: "Department", key: "department" },
                    { header: "PF (INR)", value: (r) => toRs(r.pfPaise) },
                    { header: "ESI (INR)", value: (r) => toRs(r.esiPaise) },
                    { header: "PT (INR)", value: (r) => toRs(r.ptPaise) },
                    { header: "TDS (INR)", value: (r) => toRs(r.tdsPaise) },
                ], filteredRows);
                return;
            }
            if (type === "attendance_summary") {
                await exportToExcel(`attendance-summary-${month}.xlsx`, "Attendance Summary", [
                    { header: "Emp ID", key: "employeeCode" },
                    { header: "Employee Name", key: "employeeName" },
                    { header: "Department", key: "department" },
                    { header: "Present", key: "PRESENT" },
                    { header: "Work From Home (WFH)", key: "WFH" },
                    { header: "Half Day", key: "HALF_DAY" },
                    { header: "Paid Leave", key: "PAID_LEAVE" },
                    { header: "Unpaid Leave", key: "UNPAID_LEAVE" },
                    { header: "Weekly Off", key: "WEEKLY_OFF" },
                    { header: "Holiday", key: "HOLIDAY" },
                    { header: "Absent", key: "ABSENT" },
                ], filteredRows);
                return;
            }
            if (type === "monthly_grid") {
                const daysCount = getDaysInMonth(month);
                const recMap = new Map(gridRecords.map((r) => [`${String(r.employeeId)}:${r.date}`, r.status]));
                const cols = [
                    { header: "Emp ID", key: "employeeCode" },
                    { header: "Employee Name", value: (e) => e.personal?.fullName || "" },
                    { header: "Department", value: (e) => e.employment?.department || "" },
                    ...Array.from({ length: daysCount }, (_, i) => {
                        const dStr = `${month}-${String(i + 1).padStart(2, "0")}`;
                        return {
                            header: String(i + 1),
                            value: (e) => {
                                const st = recMap.get(`${e._id}:${dStr}`);
                                return st ? (ATTENDANCE_SHORT_CODE[st]?.code || st) : "-";
                            },
                        };
                    }),
                ];
                await exportToExcel(`monthly-attendance-grid-${month}.xlsx`, `Grid ${month}`, cols, filteredGridEmployees);
            }
        }
        finally {
            if (exportTimerRef.current)
                clearTimeout(exportTimerRef.current);
            exportTimerRef.current = setTimeout(() => {
                exportingRef.current = false;
                setExporting(false);
                exportTimerRef.current = null;
            }, 350);
        }
    }

    const canExport = type === "monthly_grid"
        ? filteredGridEmployees.length > 0
        : filteredRows.length > 0;
    const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    const hasActiveFilters = Boolean(search.trim()) || department !== "ALL" || (type === "payroll_register" && payStatusFilter !== "ALL");
    function clearFilters() {
        setSearch("");
        setDepartment("ALL");
        setPayStatusFilter("ALL");
    }

    const shownCount = type === "monthly_grid" ? filteredGridEmployees.length : filteredRows.length;
    const totalCount = type === "monthly_grid" ? rawGridEmployees.length : rawRows.length;
    const gridHasError = gridAttError || gridEmpError;
    const gridRetrying = gridAttFetching || gridEmpFetching;

    return (<div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
          <p className="text-sm text-slate-500">
            {isAdmin ? "Filter and export payroll, department cost, statutory, and attendance reports to Excel." : "Filter and view payroll, department cost, and statutory reports."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Select value={type} onChange={(e) => {
                setType(e.target.value);
                clearFilters();
            }} className="w-full sm:w-52">
            <option value="payroll_register">Payroll Register</option>
            <option value="department_cost">Department Cost</option>
            <option value="statutory_summary">PF / ESI / PT / TDS</option>
            {!isAccounts && (<>
                <option value="attendance_summary">Attendance Summary</option>
                <option value="monthly_grid">Monthly Attendance Grid</option>
              </>)}
          </Select>
          <Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="w-full sm:w-44 shrink-0"/>
          {isAdmin && (
            <Button variant="outline" onClick={handleExportExcel} disabled={!canExport || exporting} loading={exporting} className="whitespace-nowrap">
              {!exporting && <FileSpreadsheet className="w-4 h-4 text-emerald-600"/>} Export Excel
            </Button>
          )}
        </div>
      </div>

      <Card className="p-4 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none"/>
            <Input placeholder="Filter by Emp ID, name, or department..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10"/>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 lg:flex lg:items-center shrink-0">
            <Select value={department} onChange={(e) => setDepartment(e.target.value)} className="lg:w-44">
              <option value="ALL">All Departments</option>
              {dynamicDepts.map((d) => (<option key={d} value={d}>{d}</option>))}
            </Select>
            {type === "payroll_register" && (<Select value={payStatusFilter} onChange={(e) => setPayStatusFilter(e.target.value)} className="lg:w-40">
                <option value="ALL">All Payment</option>
                <option value="PAID">Paid</option>
                <option value="UNPAID">Unpaid</option>
              </Select>)}
          </div>
          {hasActiveFilters && (<Button type="button" size="sm" variant="outline" onClick={clearFilters} className="h-10 shrink-0 whitespace-nowrap">
              <RotateCcw className="w-3.5 h-3.5"/> Clear
            </Button>)}
        </div>
        {hasActiveFilters && (<p className="text-xs text-slate-500">
            Showing <strong className="text-slate-800 dark:text-slate-200">{shownCount}</strong> of{" "}
            <strong className="text-slate-800 dark:text-slate-200">{totalCount}</strong> {type === "monthly_grid" ? "employee(s)" : "row(s)"}
          </p>)}
      </Card>

      {type === "monthly_grid" ? (
        (gridAttLoading || gridEmpLoading) ? (
          <Card className="overflow-hidden"><BrandedLoader label="Loading monthly attendance grid..."/></Card>
        ) : gridHasError ? (
          <Card className="p-10 text-center space-y-3">
            <p className="text-sm text-rose-600 dark:text-rose-400">
              {gridAttErrObj?.message || gridEmpErrObj?.message || "Failed to load monthly attendance grid."}
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={gridRetrying}
              onClick={() => {
                  if (gridAttError)
                      refetchGridAtt();
                  if (gridEmpError)
                      refetchGridEmp();
              }}
            >
              {gridRetrying ? "Retrying..." : "Retry"}
            </Button>
          </Card>
        ) : (
          <MonthlyAttendanceGrid
            month={month}
            employees={filteredGridEmployees}
            records={gridRecords}
            title={`Monthly Attendance Grid (${month})`}
          />
        )
      ) : (
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          {isLoading ? (<BrandedLoader label="Generating report..."/>) : isError ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-rose-600 dark:text-rose-400">
                {error?.message || "Failed to load report."}
              </p>
              <Button type="button" size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
                {isFetching ? "Retrying..." : "Retry"}
              </Button>
            </div>
          ) : filteredRows.length === 0 ? (<p className="p-10 text-center text-sm text-slate-500">No data available for {month}.</p>) : (<table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  {type === "payroll_register" && (<><th className="px-4 py-3">Emp ID</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Days</th><th className="px-4 py-3">Gross</th><th className="px-4 py-3">Deductions</th><th className="px-4 py-3">Net Pay</th><th className="px-4 py-3">Status</th></>)}
                  {type === "department_cost" && (<><th className="px-4 py-3">Department</th><th className="px-4 py-3">Employees</th><th className="px-4 py-3">Gross</th><th className="px-4 py-3">Deductions</th><th className="px-4 py-3">Net Cost</th></>)}
                  {type === "statutory_summary" && (<><th className="px-4 py-3">Emp ID</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">PF</th><th className="px-4 py-3">ESI</th><th className="px-4 py-3">PT</th><th className="px-4 py-3">TDS</th></>)}
                  {type === "attendance_summary" && (<><th className="px-4 py-3">Emp ID</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Present</th><th className="px-4 py-3" title="Work From Home">WFH</th><th className="px-4 py-3">Half Day</th><th className="px-4 py-3">Paid Leave</th><th className="px-4 py-3">Unpaid Leave</th><th className="px-4 py-3">Weekly Off</th><th className="px-4 py-3">Holiday</th><th className="px-4 py-3">Absent</th></>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {paginatedRows.map((r, idx) => {
                    const rowKey = type === "department_cost"
                        ? (r.department || `dept-${idx}`)
                        : (r.employeeId || r.employeeCode || `${r.employeeName || "row"}-${idx}`);
                    return (<tr key={rowKey} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                    {type === "payroll_register" && (<><td className="px-4 py-3 font-mono text-xs">{String(r.employeeCode)}</td><td className="px-4 py-3 font-medium">{String(r.employeeName)}</td><td className="px-4 py-3 tabular-nums">{String(r.payableDays)}</td><td className="px-4 py-3 tabular-nums">{formatINR(Number(r.grossEarnedPaise))}</td><td className="px-4 py-3 tabular-nums">{formatINR(Number(r.totalDeductionsPaise))}</td><td className="px-4 py-3 font-bold tabular-nums">{formatINR(Number(r.netPayPaise))}</td><td className="px-4 py-3"><StatusBadge status={String(r.paymentStatus)}/></td></>)}
                    {type === "department_cost" && (<><td className="px-4 py-3 font-medium">{String(r.department)}</td><td className="px-4 py-3 tabular-nums">{String(r.employees)}</td><td className="px-4 py-3 tabular-nums">{formatINR(Number(r.grossPaise))}</td><td className="px-4 py-3 tabular-nums">{formatINR(Number(r.deductionsPaise))}</td><td className="px-4 py-3 font-bold tabular-nums">{formatINR(Number(r.netPaise))}</td></>)}
                    {type === "statutory_summary" && (<><td className="px-4 py-3 font-mono text-xs">{String(r.employeeCode)}</td><td className="px-4 py-3 font-medium">{String(r.employeeName)}</td><td className="px-4 py-3 tabular-nums">{formatINR(Number(r.pfPaise))}</td><td className="px-4 py-3 tabular-nums">{formatINR(Number(r.esiPaise))}</td><td className="px-4 py-3 tabular-nums">{formatINR(Number(r.ptPaise))}</td><td className="px-4 py-3 tabular-nums">{formatINR(Number(r.tdsPaise))}</td></>)}
                    {type === "attendance_summary" && (<><td className="px-4 py-3 font-mono text-xs">{String(r.employeeCode)}</td><td className="px-4 py-3 font-medium">{String(r.employeeName)}</td><td className="px-4 py-3 tabular-nums">{String(r.PRESENT ?? 0)}</td><td className="px-4 py-3 tabular-nums">{String(r.WFH ?? 0)}</td><td className="px-4 py-3 tabular-nums">{String(r.HALF_DAY ?? 0)}</td><td className="px-4 py-3 tabular-nums">{String(r.PAID_LEAVE ?? 0)}</td><td className="px-4 py-3 tabular-nums">{String(r.UNPAID_LEAVE ?? 0)}</td><td className="px-4 py-3 tabular-nums">{String(r.WEEKLY_OFF ?? 0)}</td><td className="px-4 py-3 tabular-nums">{String(r.HOLIDAY ?? 0)}</td><td className="px-4 py-3 tabular-nums">{String(r.ABSENT ?? 0)}</td></>)}
                  </tr>);
                })}
              </tbody>
            </table>)}
        </div>
        <Pagination page={safePage} totalItems={filteredRows.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
      </Card>
      )}
    </div>);
}
