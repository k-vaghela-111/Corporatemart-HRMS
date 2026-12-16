import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button, Card, Input, Label } from "../components/ui/primitives";
import { useToast } from "../components/providers";
export default function ResetPasswordPage() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const { toast } = useToast();
    const token = params.get("token") || "";
    const [newPassword, setNewPassword] = useState("");
    const [loading, setLoading] = useState(false);
    async function handleSubmit(e) {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await fetch("/api/auth/reset-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, newPassword }),
            });
            const data = await res.json();
            if (!res.ok) {
                toast(data.error || "Failed to reset password", "error");
                return;
            }
            toast("Password reset successful! Please sign in.", "success");
            navigate("/login");
        }
        finally {
            setLoading(false);
        }
    }
    return (<div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <Card className="w-full max-w-md p-6">
        <h1 className="text-lg font-bold mb-4">Set New Password</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label required>New Password (min 6 chars)</Label>
            <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={6} required/>
          </div>
          <Button type="submit" className="w-full" disabled={loading || !token}>
            {loading ? "Updating..." : "Reset Password"}
          </Button>
        </form>
      </Card>
    </div>);
}
