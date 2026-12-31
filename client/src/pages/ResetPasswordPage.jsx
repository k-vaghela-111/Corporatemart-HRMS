import React, { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button, Card, Label, PasswordInput } from "../components/ui/primitives";
import { useToast } from "../components/providers";
import { parseJsonSafe } from "../lib/api";
export default function ResetPasswordPage() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const { toast } = useToast();
    const token = params.get("token") || "";
    const [newPassword, setNewPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const submittingRef = useRef(false);
    async function handleSubmit(e) {
        e.preventDefault();
        if (!token || submittingRef.current)
            return;
        submittingRef.current = true;
        setLoading(true);
        try {
            const res = await fetch("/api/auth/reset-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, newPassword }),
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                toast(data.error || "Failed to reset password", "error");
                return;
            }
            toast("Password reset successful! Please sign in.", "success");
            navigate("/login");
        }
        catch {
            toast("Network error while resetting password. Please try again.", "error");
        }
        finally {
            submittingRef.current = false;
            setLoading(false);
        }
    }
    return (<div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <Card className="w-full max-w-md p-6">
        <h1 className="text-lg font-bold mb-4">Set New Password</h1>
        {!token && (<div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
            Missing or invalid password reset token. Please request a new reset link from the sign-in page.
          </div>)}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label required>New Password (min 6 chars)</Label>
            <PasswordInput value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={6} disabled={loading || !token} required/>
          </div>
          <Button type="submit" className="w-full" disabled={loading || !token} loading={loading}>
            {loading ? "Updating..." : "Reset Password"}
          </Button>
        </form>
      </Card>
    </div>);
}
