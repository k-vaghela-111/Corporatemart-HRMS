import React, { Component, Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Providers } from "./components/providers";
import { BrandedLoader } from "./components/ui/primitives";
import { AUTH_ME_QUERY_OPTIONS } from "./lib/auth-query";

const DashboardShell = lazy(() => import("./components/dashboard-shell").then((m) => ({ default: m.DashboardShell })));

const LoginPage = lazy(() => import("./pages/LoginPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const JoinPage = lazy(() => import("./pages/JoinPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const OnboardingQueuePage = lazy(() => import("./pages/OnboardingQueuePage"));
const OnboardingDetailPage = lazy(() => import("./pages/OnboardingDetailPage"));
const EmployeesPage = lazy(() => import("./pages/EmployeesPage"));
const EmployeeProfilePage = lazy(() => import("./pages/EmployeeProfilePage"));
const AttendancePage = lazy(() => import("./pages/AttendancePage"));
const PayrollPage = lazy(() => import("./pages/PayrollPage"));
const AccountsPage = lazy(() => import("./pages/AccountsPage"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const AuditLogsPage = lazy(() => import("./pages/AuditLogsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const BdmAttendanceReportPage = lazy(() => import("./pages/BdmAttendanceReportPage"));
const EmployeeLeavesPage = lazy(() => import("./pages/EmployeeLeavesPage"));
const EmployeeHolidaysPage = lazy(() => import("./pages/EmployeeHolidaysPage"));
const EmployeeSlipsPage = lazy(() => import("./pages/EmployeeSlipsPage"));
const AnnouncementsPage = lazy(() => import("./pages/AnnouncementsPage"));
const PoliciesPage = lazy(() => import("./pages/PoliciesPage"));
const TicketsPage = lazy(() => import("./pages/TicketsPage"));
const EmployeeDashboardPage = lazy(() => import("./pages/EmployeeDashboardPage"));
const LeadsPage = lazy(() => import("./pages/LeadsPage"));
const InterviewsPage = lazy(() => import("./pages/InterviewsPage"));
const AdminCallsPage = lazy(() => import("./pages/AdminCallsPage"));
const IntroVideoPage = lazy(() => import("./pages/IntroVideoPage"));
const AptitudeExamPage = lazy(() => import("./pages/AptitudeExamPage"));
const LeaveRequestsPage = lazy(() => import("./pages/LeaveRequestsPage"));
const HolidaysPage = lazy(() => import("./pages/HolidaysPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));

const ALL_ROLES = ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"];
function defaultHomeForRole(role) {
    return role === "EMPLOYEE" ? "/employee/dashboard" : "/dashboard";
}

function useAuthMe() {
    return useQuery(AUTH_ME_QUERY_OPTIONS);
}

function ProtectedRoute({ allowedRoles, children }) {
    const { data, isLoading, isError, isFetching, refetch } = useAuthMe();
    if (isLoading) {
        return <BrandedLoader fullScreen label="Verifying your session..."/>;
    }
    if (isError && !data) {
        return (<div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] p-6 text-center">
          <div className="max-w-sm w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-3">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Connection issue</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">Could not verify your session right now. Your login is still saved.</p>
            <button type="button" disabled={isFetching} onClick={() => refetch()} className="inline-flex items-center justify-center rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer">
              {isFetching ? "Retrying..." : "Retry"}
            </button>
          </div>
        </div>);
    }
    const user = data?.user;
    if (!user || !ALL_ROLES.includes(user.role)) {
        return <Navigate to="/login" replace/>;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
        return <Navigate to={defaultHomeForRole(user.role)} replace/>;
    }
    return <>{children}</>;
}

function RoleGate({ allowedRoles, children }) {
    const { data } = useAuthMe();
    const user = data?.user;
    if (!user || !ALL_ROLES.includes(user.role)) {
        return <Navigate to="/login" replace/>;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
        return <Navigate to={defaultHomeForRole(user.role)} replace/>;
    }
    return <>{children}</>;
}

function DeveloperGate({ children }) {
    const { data } = useAuthMe();
    const user = data?.user;
    if (!user || !ALL_ROLES.includes(user.role)) {
        return <Navigate to="/login" replace/>;
    }
    if (!user.isDeveloper) {
        return <Navigate to={defaultHomeForRole(user.role)} replace/>;
    }
    return <>{children}</>;
}

function RootRedirect() {
    const { data, isLoading, isError, isFetching, refetch } = useAuthMe();
    if (isLoading)
        return <BrandedLoader fullScreen label="Loading CorporateMart..."/>;
    if (isError && !data) {
        return (<div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] p-6 text-center">
          <div className="max-w-sm w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-3">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Server temporarily unreachable</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">Your session is still saved. Please retry in a moment.</p>
            <button type="button" disabled={isFetching} onClick={() => refetch()} className="inline-flex items-center justify-center rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer">
              {isFetching ? "Retrying..." : "Retry"}
            </button>
          </div>
        </div>);
    }
    if (!data?.user || !ALL_ROLES.includes(data.user.role))
        return <Navigate to="/login" replace/>;
    return <Navigate to={defaultHomeForRole(data.user.role)} replace/>;
}

class AppErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, message: "" };
    }
    static getDerivedStateFromError(error) {
        return { hasError: true, message: error?.message || "Unexpected application error" };
    }
    componentDidCatch(error, errorInfo) {
        console.error("[AppErrorBoundary]", error, errorInfo);
    }
    render() {
        if (this.state.hasError) {
            return (<div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] p-6 text-center">
              <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4">
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">Something went wrong</h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">{this.state.message}</p>
                <div className="flex items-center justify-center gap-2.5">
                  <button type="button" onClick={() => window.location.assign("/")} className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer">
                    Go Home
                  </button>
                  <button type="button" onClick={() => window.location.reload()} className="inline-flex items-center justify-center rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer">
                    Reload Page
                  </button>
                </div>
              </div>
            </div>);
        }
        return this.props.children;
    }
}

export default function App() {
    return (<Providers>
      <AppErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<BrandedLoader fullScreen label="Loading CorporateMart..."/>}>
          <Routes>
            <Route path="/" element={<RootRedirect />}/>
            <Route path="/login" element={<LoginPage />}/>
            <Route path="/reset-password" element={<ResetPasswordPage />}/>
            <Route path="/join" element={<JoinPage />}/>
            <Route path="/join/*" element={<JoinPage />}/>
            <Route path="/intro/:token" element={<IntroVideoPage />}/>
            <Route path="/intro/:token/*" element={<IntroVideoPage />}/>
            <Route path="/aptitude/:token" element={<AptitudeExamPage />}/>
            <Route path="/aptitude/:token/*" element={<AptitudeExamPage />}/>

            <Route element={<ProtectedRoute>
                  <DashboardShell />
                </ProtectedRoute>}>
              <Route path="/dashboard" element={<RoleGate allowedRoles={["ADMIN", "HR", "ACCOUNTS"]}>
                    <DashboardPage />
                  </RoleGate>}/>
              <Route path="/calls" element={<RoleGate allowedRoles={["ADMIN"]}>
                    <AdminCallsPage />
                  </RoleGate>}/>
              <Route path="/interviews" element={<RoleGate allowedRoles={["ADMIN", "HR"]}>
                    <InterviewsPage />
                  </RoleGate>}/>
              <Route path="/onboarding" element={<RoleGate allowedRoles={["ADMIN", "HR"]}>
                    <OnboardingQueuePage />
                  </RoleGate>}/>
              <Route path="/leads" element={<RoleGate allowedRoles={["ADMIN", "HR"]}>
                    <LeadsPage />
                  </RoleGate>}/>
              <Route path="/onboarding/:id" element={<RoleGate allowedRoles={["ADMIN", "HR"]}>
                    <OnboardingDetailPage />
                  </RoleGate>}/>
              <Route path="/employees" element={<RoleGate allowedRoles={["ADMIN", "HR"]}>
                    <EmployeesPage />
                  </RoleGate>}/>
              <Route path="/employees/:id" element={<RoleGate allowedRoles={["ADMIN", "HR"]}>
                    <EmployeeProfilePage />
                  </RoleGate>}/>
              <Route path="/attendance" element={<RoleGate allowedRoles={["ADMIN", "HR"]}>
                    <AttendancePage />
                  </RoleGate>}/>
              <Route path="/leave-requests" element={<RoleGate allowedRoles={["HR"]}>
                    <LeaveRequestsPage />
                  </RoleGate>}/>
              <Route path="/holidays" element={<RoleGate allowedRoles={["ADMIN", "HR"]}>
                    <HolidaysPage />
                  </RoleGate>}/>
              <Route path="/bdm-report" element={<RoleGate allowedRoles={["ADMIN"]}>
                    <BdmAttendanceReportPage />
                  </RoleGate>}/>
              <Route path="/employee/dashboard" element={<RoleGate allowedRoles={["EMPLOYEE"]}>
                    <EmployeeDashboardPage />
                  </RoleGate>}/>
              <Route path="/employee" element={<RoleGate allowedRoles={["EMPLOYEE"]}>
                    <BdmAttendanceReportPage />
                  </RoleGate>}/>
              <Route path="/employee/leaves" element={<RoleGate allowedRoles={["EMPLOYEE"]}>
                    <EmployeeLeavesPage />
                  </RoleGate>}/>
              <Route path="/employee/holidays" element={<RoleGate allowedRoles={["EMPLOYEE"]}>
                    <EmployeeHolidaysPage />
                  </RoleGate>}/>
              <Route path="/employee/slips" element={<RoleGate allowedRoles={["EMPLOYEE"]}>
                    <EmployeeSlipsPage />
                  </RoleGate>}/>
              <Route path="/payroll" element={<RoleGate allowedRoles={["ADMIN", "HR"]}>
                    <PayrollPage />
                  </RoleGate>}/>
              <Route path="/accounts" element={<RoleGate allowedRoles={["ADMIN", "ACCOUNTS"]}>
                    <AccountsPage />
                  </RoleGate>}/>
              <Route path="/reports" element={<RoleGate allowedRoles={["ADMIN", "HR", "ACCOUNTS"]}>
                    <ReportsPage />
                  </RoleGate>}/>
              <Route path="/audit-logs" element={<RoleGate allowedRoles={["ADMIN"]}>
                    <AuditLogsPage />
                  </RoleGate>}/>
              <Route path="/settings" element={<RoleGate allowedRoles={["ADMIN"]}>
                    <SettingsPage />
                  </RoleGate>}/>
              <Route path="/announcements" element={<AnnouncementsPage />}/>
              <Route path="/policies" element={<PoliciesPage />}/>
              <Route path="/tickets" element={<TicketsPage />}/>
              <Route path="/dev-tickets" element={<DeveloperGate>
                    <TicketsPage devMode/>
                  </DeveloperGate>}/>
              <Route path="/profile" element={<ProfilePage />}/>
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
      </AppErrorBoundary>
    </Providers>);
}
