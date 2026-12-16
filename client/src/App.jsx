import React, { Suspense, lazy } from "react";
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

function useAuthMe() {
    return useQuery({
        queryKey: ["auth-me"],
        queryFn: async () => {
            const r = await fetch("/api/auth/me", { credentials: "include" });
            if (!r.ok)
                return null;
            return r.json();
        },
        retry: false,
        staleTime: 60_000,
    });
}

function ProtectedRoute({ allowedRoles, children }) {
    const { data, isLoading } = useAuthMe();
    if (isLoading) {
        return <BrandedLoader fullScreen label="Verifying your session..."/>;
    }
    const user = data?.user;
    if (!user || !["ADMIN", "HR", "ACCOUNTS"].includes(user.role)) {
        return <Navigate to="/login" replace/>;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
        return <Navigate to="/dashboard" replace/>;
    }
    return <>{children}</>;
}

function RootRedirect() {
    const { data, isLoading } = useAuthMe();
    if (isLoading)
        return <BrandedLoader fullScreen label="Loading CorporateMart..."/>;
    if (!data?.user || !["ADMIN", "HR", "ACCOUNTS"].includes(data.user.role))
        return <Navigate to="/login" replace/>;
    return <Navigate to="/dashboard" replace/>;
}

export default function App() {
    return (<Providers>
      <BrowserRouter>
        <Suspense fallback={<BrandedLoader fullScreen label="Loading CorporateMart..."/>}>
          <Routes>
            <Route path="/" element={<RootRedirect />}/>
            <Route path="/login" element={<LoginPage />}/>
            <Route path="/reset-password" element={<ResetPasswordPage />}/>
            <Route path="/join" element={<JoinPage />}/>
            <Route path="/join/*" element={<JoinPage />}/>

            <Route element={<ProtectedRoute>
                  <DashboardShell />
                </ProtectedRoute>}>
              <Route path="/dashboard" element={<ProtectedRoute allowedRoles={["ADMIN", "HR", "ACCOUNTS"]}>
                    <DashboardPage />
                  </ProtectedRoute>}/>
              <Route path="/onboarding" element={<ProtectedRoute allowedRoles={["ADMIN", "HR"]}>
                    <OnboardingQueuePage />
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
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </Providers>);
}
