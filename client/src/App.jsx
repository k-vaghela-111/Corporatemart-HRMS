import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Providers } from "./components/providers";
import { DashboardShell } from "./components/dashboard-shell";
import LoginPage from "./pages/LoginPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import JoinPage from "./pages/JoinPage";
import DashboardPage from "./pages/DashboardPage";
import OnboardingQueuePage from "./pages/OnboardingQueuePage";
import OnboardingDetailPage from "./pages/OnboardingDetailPage";
import EmployeesPage from "./pages/EmployeesPage";
import EmployeeProfilePage from "./pages/EmployeeProfilePage";
import AttendancePage from "./pages/AttendancePage";
import PayrollPage from "./pages/PayrollPage";
import AccountsPage from "./pages/AccountsPage";
import ReportsPage from "./pages/ReportsPage";
import AuditLogsPage from "./pages/AuditLogsPage";
import SettingsPage from "./pages/SettingsPage";
import { BrandedLoader } from "./components/ui/primitives";
function ProtectedRoute({ allowedRoles, children, }) {
    const { data, isLoading } = useQuery({
        queryKey: ["auth-me"],
        queryFn: async () => {
            const r = await fetch("/api/auth/me", { credentials: "include" });
            if (!r.ok)
                return null;
            return r.json();
        },
        retry: false,
    });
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
    const { data, isLoading } = useQuery({
        queryKey: ["auth-me"],
        queryFn: async () => {
            const r = await fetch("/api/auth/me", { credentials: "include" });
            if (!r.ok)
                return null;
            return r.json();
        },
        retry: false,
    });
    if (isLoading)
        return <BrandedLoader fullScreen label="Loading CorporateMart..."/>;
    if (!data?.user || !["ADMIN", "HR", "ACCOUNTS"].includes(data.user.role))
        return <Navigate to="/login" replace/>;
    return <Navigate to="/dashboard" replace/>;
}
export default function App() {
    return (<Providers>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />}/>
          <Route path="/login" element={<LoginPage />}/>
          <Route path="/reset-password" element={<ResetPasswordPage />}/>
          <Route path="/join" element={<JoinPage />}/>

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
      </BrowserRouter>
    </Providers>);
}
