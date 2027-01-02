import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Mail, ArrowRight } from "lucide-react";
import { Button, Card, Input, Label, Modal, PasswordInput } from "../components/ui/primitives";
import { useTheme, useToast } from "../components/providers";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";
import { parseJsonSafe } from "../lib/api";
export default function LoginPage() {
    const navigate = useNavigate();
    const qc = useQueryClient();
    const { theme } = useTheme();
    const { toast } = useToast();
    const [email, setEmail] = useState(() => {
        try {
            return localStorage.getItem("cm_remember_email") || "";
        }
        catch {
            return "";
        }
    });
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const loginRef = useRef(false);
    const [error, setError] = useState("");
    const [forgotOpen, setForgotOpen] = useState(false);
    const [forgotEmail, setForgotEmail] = useState("");
    const [forgotLoading, setForgotLoading] = useState(false);
    const forgotRef = useRef(false);
    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    useEffect(() => {
        if (meData?.user) {
            if (meData.user.role === "EMPLOYEE") {
                navigate("/employee/dashboard", { replace: true });
            }
            else if (["ADMIN", "HR", "ACCOUNTS"].includes(meData.user.role)) {
                navigate("/dashboard", { replace: true });
            }
        }
    }, [meData, navigate]);
    function closeForgotModal() {
        if (forgotLoading || forgotRef.current)
            return;
        setForgotOpen(false);
        setForgotEmail("");
    }
    async function performLogin(loginEmail, loginPassword) {
        if (loginRef.current)
            return;
        loginRef.current = true;
        setError("");
        setLoading(true);
        try {
            const res = await fetch("/api/auth/login", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: loginEmail, password: loginPassword, rememberMe: true }),
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                const msg = data.details ? `${data.error}: ${data.details}` : data.error;
                setError(msg || `Login failed (HTTP ${res.status})`);
                return;
            }
            try {
                localStorage.setItem("cm_remember_email", loginEmail.trim().toLowerCase());
            }
            catch {
                // ignore storage quota errors
            }
            if (typeof window !== "undefined" && window.PasswordCredential && navigator.credentials?.store) {
                try {
                    const cred = new window.PasswordCredential({
                        id: loginEmail.trim().toLowerCase(),
                        password: loginPassword,
                        name: data.user?.name || loginEmail.trim(),
                    });
                    navigator.credentials.store(cred).catch(() => null);
                }
                catch {
                    // optional browser password store
                }
            }
            await qc.cancelQueries({ queryKey: ["auth-me"] });
            qc.clear();
            qc.setQueryData(["auth-me"], { user: data.user });
            toast(`Welcome back, ${data.user.name}`, "success");
            navigate(data.user.role === "EMPLOYEE" ? "/employee/dashboard" : "/dashboard", { replace: true });
        }
        catch {
            setError("Network error. Please try again.");
        }
        finally {
            loginRef.current = false;
            setLoading(false);
        }
    }
    async function handleSubmit(e) {
        e.preventDefault();
        await performLogin(email, password);
    }
    async function handleForgot(e) {
        e.preventDefault();
        if (forgotRef.current)
            return;
        forgotRef.current = true;
        setForgotLoading(true);
        try {
            const res = await fetch("/api/auth/forgot-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: forgotEmail }),
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                toast(data.error || "Failed to send reset link", "error");
                return;
            }
            toast(data.message || "Reset link sent", "success");
            setForgotOpen(false);
            setForgotEmail("");
        }
        catch {
            toast("Network error. Please try again.", "error");
        }
        finally {
            forgotRef.current = false;
            setForgotLoading(false);
        }
    }
    return (<div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#F8FAFC] dark:bg-[#0B1120] p-4">
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-96 w-[44rem] rounded-full bg-sky-400/15 blur-3xl dark:bg-sky-500/10"/>
      <div className="relative w-full max-w-md space-y-6">
        <div className="text-center">
          <img
            src={theme === "dark" ? "/corporate-mart-logo.png" : "/corporate-mart-logo-dark.png"}
            alt="CorporateMart"
            width={217}
            height={36}
            fetchPriority="high"
            decoding="async"
            className="h-9 w-auto mx-auto mb-2.5 object-contain"
          />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Staff &amp; Employee Self-Service Portal
          </p>
        </div>

        <Card className="p-7 shadow-xl shadow-slate-900/5 dark:shadow-black/30">
          <form onSubmit={handleSubmit} method="post" autoComplete="on" className="space-y-4">
            {error && (<div className="rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                {error}
              </div>)}

            <div>
              <Label htmlFor="login-email" required>Work Email</Label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5"/>
                <Input id="login-email" name="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" className="pl-9" required/>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label htmlFor="login-password" className="mb-0" required>
                  Password
                </Label>
                <button type="button" onClick={() => setForgotOpen(true)} className="text-xs text-indigo-600 hover:underline">
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 z-10 pointer-events-none"/>
                <PasswordInput id="login-password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="pl-9" required/>
              </div>
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
              <ArrowRight className="w-4 h-4"/>
            </Button>
          </form>
        </Card>
      </div>

      <Modal open={forgotOpen} onClose={closeForgotModal} disableClose={forgotLoading} title="Reset Password">
        <form onSubmit={handleForgot} className="space-y-4">
          <p className="text-xs text-slate-500">
            Enter your registered email. In local dev mode, the reset link is
            printed to the server console and saved in dev-emails.
          </p>
          <div>
            <Label required>Email</Label>
            <Input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} disabled={forgotLoading} required/>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={closeForgotModal} disabled={forgotLoading}>
              Cancel
            </Button>
            <Button type="submit" loading={forgotLoading} disabled={forgotLoading}>
              {forgotLoading ? "Sending..." : "Send Reset Link"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>);
}
