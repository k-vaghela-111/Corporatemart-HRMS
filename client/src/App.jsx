import React, { Component, Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Providers } from "./components/providers";
import { DashboardShell } from "./components/dashboard-shell";
import { BrandedLoader } from "./components/ui/primitives";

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
    return useQuery({
        queryKey: ["auth-me"],
        queryFn: async () => {
            const r = await fetch("/api/auth/me", { credentials: "include" });
            if (r.status === 401) {
                const ref = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
                if (ref.status === 401 || ref.status === 403)
                    return null;
                if (!ref.ok)
                    throw new Error(`Auth refresh failed (HTTP ${ref.status})`);
                return ref.json();
            }
            if (r.status === 403)
                return null;
            if (!r.ok)
                throw new Error(`Session check failed (HTTP ${r.status})`);
            return r.json();
        },
        retry: 2,
        retryDelay: 800,
        staleTime: 60_000,
    });
}

function ProtectedRoute({ allowedRoles, children }) {
    const { data, isLoading, isError, refetch } = useAuthMe();
    if (isLoading) {
        return <BrandedLoader fullScreen label="Verifying your session..."/>;
    }
    if (isError && !data) {
        return (<div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] p-6 text-center">
          <div className="max-w-sm w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-3">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Connection issue</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">Could not verify your session right now. Your login is still saved.</p>
            <button type="button" onClick={() => refetch()} className="inline-flex items-center justify-center rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer">
              Retry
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

function RootRedirect() {
    const { data, isLoading, isError, refetch } = useAuthMe();
    if (isLoading)
        return <BrandedLoader fullScreen label="Loading CorporateMart..."/>;
    if (isError && !data) {
        return (<div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] p-6 text-center">
          <div className="max-w-sm w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-3">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Server temporarily unreachable</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">Your session is still saved. Please retry in a moment.</p>
            <button type="button" onClick={() => refetch()} className="inline-flex items-center justify-center rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer">
              Retry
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
    render() {
        if (this.state.hasError) {
            return (<div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] p-6 text-center">
              <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-3">
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">Something went wrong</h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">{this.state.message}</p>
                <button type="button" onClick={() => window.location.reload()} className="inline-flex items-center justify-center rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer">
                  Reload Page
                </button>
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
              <Route path="/dashboard" element={<ProtectedRoute allowedRoles={["ADMIN", "HR", "ACCOUNTS"]}>
                    <DashboardPage />
                  </ProtectedRoute>}/>
              <Route path="/calls" element={<ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AdminCallsPage />
                  </ProtectedRoute>}/>
              <Route path="/interviews" element={<ProtectedRoute allowedRoles={["ADMIN", "HR"]}>
                    <InterviewsPage />
                  </ProtectedRoute>}/>
              <Route path="/onboarding" element={<ProtectedRoute allowedRoles={["ADMIN", "HR"]}>
                    <OnboardingQueuePage />
                  </ProtectedRoute>}/>
              <Route path="/leads" element={<ProtectedRoute allowedRoles={["ADMIN", "HR"]}>
                    <LeadsPage />
                  </ProtectedRoute>}/>
              <Route path="/onboarding/:id" element={<ProtectedRoute allowedRoles={["ADMIN", "HR"]}>
                    <OnboardingDetailPage />
                  </ProtectedRoute>}/>
              <Route path="/employees" element={<ProtectedRoute allowedRoles={["ADMIN", "HR"]}>
                    <EmployeesPage />
                  </ProtectedRoute>}/>
              <Route path="/employees/:id" element={<ProtectedRoute allowedRoles={["ADMIN", "HR"]}>
                    <EmployeeProfilePage />
                  </ProtectedRoute>}/>
              <Route path="/attendance" element={<ProtectedRoute allowedRoles={["ADMIN", "HR"]}>
                    <AttendancePage />
                  </ProtectedRoute>}/>
              <Route path="/leave-requests" element={<ProtectedRoute allowedRoles={["HR"]}>
                    <LeaveRequestsPage />
                  </ProtectedRoute>}/>
              <Route path="/holidays" element={<ProtectedRoute allowedRoles={["ADMIN", "HR"]}>
                    <HolidaysPage />
                  </ProtectedRoute>}/>
              <Route path="/bdm-report" element={<ProtectedRoute allowedRoles={["ADMIN"]}>
                    <BdmAttendanceReportPage />
                  </ProtectedRoute>}/>
              <Route path="/employee/dashboard" element={<ProtectedRoute allowedRoles={["EMPLOYEE"]}>
                    <EmployeeDashboardPage />
                  </ProtectedRoute>}/>
              <Route path="/employee" element={<ProtectedRoute allowedRoles={["EMPLOYEE"]}>
                    <BdmAttendanceReportPage />
                  </ProtectedRoute>}/>
              <Route path="/employee/leaves" element={<ProtectedRoute allowedRoles={["EMPLOYEE"]}>
                    <EmployeeLeavesPage />
                  </ProtectedRoute>}/>
              <Route path="/employee/holidays" element={<ProtectedRoute allowedRoles={["EMPLOYEE"]}>
                    <EmployeeHolidaysPage />
                  </ProtectedRoute>}/>
              <Route path="/employee/slips" element={<ProtectedRoute allowedRoles={["EMPLOYEE"]}>
                    <EmployeeSlipsPage />
                  </ProtectedRoute>}/>
              <Route path="/payroll" element={<ProtectedRoute allowedRoles={["ADMIN", "HR"]}>
                    <PayrollPage />
                  </ProtectedRoute>}/>
              <Route path="/accounts" element={<ProtectedRoute allowedRoles={["ADMIN", "ACCOUNTS"]}>
                    <AccountsPage />
                  </ProtectedRoute>}/>
              <Route path="/reports" element={<ProtectedRoute allowedRoles={["ADMIN", "HR", "ACCOUNTS"]}>
                    <ReportsPage />
                  </ProtectedRoute>}/>
              <Route path="/audit-logs" element={<ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AuditLogsPage />
                  </ProtectedRoute>}/>
              <Route path="/settings" element={<ProtectedRoute allowedRoles={["ADMIN"]}>
                    <SettingsPage />
                  </ProtectedRoute>}/>
              <Route path="/announcements" element={<ProtectedRoute allowedRoles={ALL_ROLES}>
                    <AnnouncementsPage />
                  </ProtectedRoute>}/>
              <Route path="/policies" element={<ProtectedRoute allowedRoles={ALL_ROLES}>
                    <PoliciesPage />
                  </ProtectedRoute>}/>
              <Route path="/tickets" element={<ProtectedRoute allowedRoles={ALL_ROLES}>
                    <TicketsPage />
                  </ProtectedRoute>}/>
              <Route path="/profile" element={<ProtectedRoute allowedRoles={ALL_ROLES}>
                    <ProfilePage />
                  </ProtectedRoute>}/>
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
      </AppErrorBoundary>
    </Providers>);
}
