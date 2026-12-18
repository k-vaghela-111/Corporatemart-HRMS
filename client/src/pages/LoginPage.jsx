import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Mail, ArrowRight } from "lucide-react";
import { Button, Card, Input, Label, Modal, PasswordInput } from "../components/ui/primitives";
import { useToast } from "../components/providers";
const DEMO_LOGINS = [
    { label: "Admin", email: "admin@demo.com", pass: "Admin@123" },
    { label: "HR", email: "hr@demo.com", pass: "Hr@123456" },
    { label: "Accounts", email: "accounts@demo.com", pass: "Accounts@123" },
];
export default function LoginPage() {
    const navigate = useNavigate();
    const qc = useQueryClient();
    const { toast } = useToast();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [forgotOpen, setForgotOpen] = useState(false);
    const [forgotEmail, setForgotEmail] = useState("");
    const { data: meData } = useQuery({
        queryKey: ["auth-me"],
        queryFn: async () => {
            const r = await fetch("/api/auth/me", { credentials: "include" });
            if (!r.ok)
                return null;
            return r.json();
        },
        retry: false,
    });
    useEffect(() => {
        if (meData?.user) {
            if (meData.user.role === "EMPLOYEE") {
                navigate("/employee", { replace: true });
            }
            else if (["ADMIN", "HR", "ACCOUNTS"].includes(meData.user.role)) {
                navigate("/dashboard", { replace: true });
            }
        }
    }, [meData, navigate]);
    async function performLogin(loginEmail, loginPassword) {
        setError("");
        setLoading(true);
        try {
            const res = await fetch("/api/auth/login", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: loginEmail, password: loginPassword }),
            });
            const rawText = await res.text();
            let data = {};
            try {
                data = rawText ? JSON.parse(rawText) : {};
            }
            catch {
                data = {};
            }
            if (!res.ok) {
                const msg = data.details ? `${data.error}: ${data.details}` : data.error;
                setError(msg || `Login failed (HTTP ${res.status})`);
                return;
            }
            qc.clear();
            qc.setQueryData(["auth-me"], { user: data.user });
            toast(`Welcome back, ${data.user.name}`, "success");
            navigate(data.user.role === "EMPLOYEE" ? "/employee" : "/dashboard", { replace: true });
        }
        catch {
            setError("Network error. Please try again.");
        }
        finally {
            setLoading(false);
        }
    }
    async function handleSubmit(e) {
        e.preventDefault();
        await performLogin(email, password);
    }
    async function handleForgot(e) {
        e.preventDefault();
        const res = await fetch("/api/auth/forgot-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: forgotEmail }),
        });
        const data = await res.json();
        toast(data.message || "Reset link sent", "success");
        setForgotOpen(false);
    }
    return (<div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#F8FAFC] dark:bg-[#0B1120] p-4">
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-96 w-[44rem] rounded-full bg-sky-400/15 blur-3xl dark:bg-sky-500/10"/>
      <div className="relative w-full max-w-md space-y-6">
        <div className="text-center">
          <img src="/corporate-mart-logo-dark.png" alt="CorporateMart" className="h-9 w-auto mx-auto mb-2.5 object-contain dark:hidden"/>
          <img src="/corporate-mart-logo.png" alt="CorporateMart" className="h-9 w-auto mx-auto mb-2.5 object-contain hidden dark:block"/>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Staff &amp; Employee Self-Service Portal
          </p>
        </div>

        <Card className="p-7 shadow-xl shadow-slate-900/5 dark:shadow-black/30">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (<div className="rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                {error}
              </div>)}

            <div>
              <Label required>Work Email</Label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5"/>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" className="pl-9" required/>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label className="mb-0" required>
                  Password
                </Label>
                <button type="button" onClick={() => setForgotOpen(true)} className="text-xs text-indigo-600 hover:underline">
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 z-10 pointer-events-none"/>
                <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="pl-9" required/>
              </div>
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
              <ArrowRight className="w-4 h-4"/>
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Quick Demo Logins (One-Click Sign In)
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {DEMO_LOGINS.map((d) => (<button key={d.label} type="button" disabled={loading} onClick={() => {
                setEmail(d.email);
                setPassword(d.pass);
                performLogin(d.email, d.pass);
            }} className="text-left px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:bg-sky-50/80 hover:border-sky-300 dark:hover:bg-sky-950/30 dark:hover:border-sky-700 transition-all cursor-pointer disabled:opacity-50">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{d.label}</p>
                  <p className="text-[10px] text-slate-500 truncate mt-0.5">{d.email}</p>
                </button>))}
            </div>
          </div>
        </Card>
      </div>

      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Reset Password">
        <form onSubmit={handleForgot} className="space-y-4">
          <p className="text-xs text-slate-500">
            Enter your registered email. In local dev mode, the reset link is
            printed to the server console and saved in dev-emails.
          </p>
          <div>
            <Label required>Email</Label>
            <Input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} required/>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Send Reset Link</Button>
          </div>
        </form>
      </Modal>
    </div>);
}
