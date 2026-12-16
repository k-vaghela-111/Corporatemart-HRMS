import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Save, UserPlus, Building2, Users } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Label, Modal, Select, StatusBadge, } from "../components/ui/primitives";
import { FileUpload } from "../components/ui/file-upload";
import { useToast } from "../components/providers";

export default function SettingsPage() {
    const qc = useQueryClient();
    const { toast } = useToast();
    const { data: settingsData, isLoading: settingsLoading } = useQuery({
        queryKey: ["settings"],
        queryFn: () => fetch("/api/settings", { credentials: "include" }).then((r) => r.json()),
    });
    const { data: usersData, isLoading: usersLoading } = useQuery({
        queryKey: ["users"],
        queryFn: () => fetch("/api/users", { credentials: "include" }).then((r) => r.json()),
    });
    const [companyName, setCompanyName] = useState("");
    const [companyAddress, setCompanyAddress] = useState("");
    const [companyEmail, setCompanyEmail] = useState("");
    const [companyLogoKey, setCompanyLogoKey] = useState("");
    const [saving, setSaving] = useState(false);
    const [userOpen, setUserOpen] = useState(false);
    const [uName, setUName] = useState("");
    const [uEmail, setUEmail] = useState("");
    const [uPass, setUPass] = useState("");
    const [uRole, setURole] = useState("HR");
    const [creatingUser, setCreatingUser] = useState(false);
    const [userSearch, setUserSearch] = useState("");
    const [userRoleFilter, setUserRoleFilter] = useState("ALL");
    const [userStatusFilter, setUserStatusFilter] = useState("ALL");

    useEffect(() => {
        const s = settingsData?.settings;
        if (s) {
            setCompanyName(s.companyName || "");
            setCompanyAddress(s.companyAddress || "");
            setCompanyEmail(s.companyEmail || "");
            setCompanyLogoKey(s.companyLogoKey || "");
        }
    }, [settingsData]);

    async function saveSettings(e) {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await fetch("/api/settings", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    companyName,
                    companyAddress,
                    companyEmail,
                    companyLogoKey,
                }),
            });
            const d = await res.json();
            if (!res.ok) {
                toast(d.error || "Failed to save settings", "error");
                return;
            }
            toast("Company settings saved!", "success");
            qc.invalidateQueries({ queryKey: ["settings"] });
        }
        finally {
            setSaving(false);
        }
    }

    async function createUser(e) {
        e.preventDefault();
        setCreatingUser(true);
        try {
            const res = await fetch("/api/users", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: uName, email: uEmail, password: uPass, role: uRole }),
            });
            const d = await res.json();
            if (!res.ok) {
                toast(d.error || "Failed to create user", "error");
                return;
            }
            toast("Staff user created!", "success");
            setUserOpen(false);
            setUName("");
            setUEmail("");
            setUPass("");
            qc.invalidateQueries({ queryKey: ["users"] });
        }
        finally {
            setCreatingUser(false);
        }
    }

    async function toggleUser(id, isActive) {
        const res = await fetch(`/api/users/${id}`, {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isActive }),
        });
        if (res.ok) {
            toast(`User ${isActive ? "enabled" : "disabled"}`, "success");
            qc.invalidateQueries({ queryKey: ["users"] });
        }
    }

    if (settingsLoading && usersLoading) {
        return <BrandedLoader label="Loading company settings..."/>;
    }

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Company &amp; Access Settings</h1>
          <p className="text-sm text-slate-500">
            Manage company profile details and staff portal accounts (Admin, HR, Accounts).
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-5 p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Building2 className="w-4 h-4 text-sky-600"/>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Company Profile
              </h2>
            </div>
            <form onSubmit={saveSettings} className="space-y-4">
              <div>
                <Label required>Company Name</Label>
                <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} required/>
              </div>
              <div>
                <Label>Company Address</Label>
                <Input value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)}/>
              </div>
              <div>
                <Label>HR Email</Label>
                <Input type="email" value={companyEmail} onChange={(e) => setCompanyEmail(e.target.value)}/>
              </div>
              <FileUpload
                label="Custom Company Logo (optional for PDF Slips)"
                folder="company"
                accept="image/png,image/jpeg"
                value={companyLogoKey}
                onChange={setCompanyLogoKey}
              />
              <Button type="submit" disabled={saving} className="w-full">
                <Save className="w-4 h-4"/>
                {saving ? "Saving..." : "Save Company Settings"}
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-7 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-600"/>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Staff User Accounts
                </h2>
              </div>
              <Button size="sm" onClick={() => setUserOpen(true)}>
                <UserPlus className="w-3.5 h-3.5"/> Add Staff User
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              <Input placeholder="Search name or email..." value={userSearch} onChange={(e) => setUserSearch(e.target.value)} className="flex-1 min-w-44 py-1.5 text-xs"/>
              <Select value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)} className="w-36 py-1.5 text-xs">
                <option value="ALL">All Roles</option>
                <option value="ADMIN">Admin</option>
                <option value="HR">HR</option>
                <option value="ACCOUNTS">Accounts</option>
              </Select>
              <Select value={userStatusFilter} onChange={(e) => setUserStatusFilter(e.target.value)} className="w-36 py-1.5 text-xs">
                <option value="ALL">All Status</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Disabled</option>
              </Select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 pr-3">Name</th>
                    <th className="py-2.5 pr-3">Email</th>
                    <th className="py-2.5 pr-3">Role</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(usersData?.users || []).filter((u) => {
                    if (userRoleFilter !== "ALL" && u.role !== userRoleFilter)
                        return false;
                    if (userStatusFilter === "ACTIVE" && !u.isActive)
                        return false;
                    if (userStatusFilter === "INACTIVE" && u.isActive)
                        return false;
                    if (userSearch.trim()) {
                        const q = userSearch.trim().toLowerCase();
                        if (!`${u.name} ${u.email}`.toLowerCase().includes(q))
                            return false;
                    }
                    return true;
                }).map((u) => (
                    <tr key={u._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                      <td className="py-3 pr-3 font-medium">{u.name}</td>
                      <td className="py-3 pr-3 text-slate-500">{u.email}</td>
                      <td className="py-3 pr-3 font-bold text-xs text-slate-700 dark:text-slate-300">{u.role}</td>
                      <td className="py-3 pr-3">
                        <StatusBadge status={u.isActive ? "ACTIVE" : "INACTIVE"}/>
                      </td>
                      <td className="py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => toggleUser(u._id, !u.isActive)}>
                          {u.isActive ? "Disable" : "Enable"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <Modal open={userOpen} onClose={() => setUserOpen(false)} title="Create Staff User">
          <form onSubmit={createUser} className="space-y-4">
            <div>
              <Label required>Full Name</Label>
              <Input value={uName} onChange={(e) => setUName(e.target.value)} required/>
            </div>
            <div>
              <Label required>Email</Label>
              <Input type="email" value={uEmail} onChange={(e) => setUEmail(e.target.value)} required/>
            </div>
            <div>
              <Label required>Role</Label>
              <Select value={uRole} onChange={(e) => setURole(e.target.value)}>
                <option value="HR">HR</option>
                <option value="ACCOUNTS">Accounts</option>
                <option value="ADMIN">Admin</option>
              </Select>
            </div>
            <div>
              <Label required>Initial Password</Label>
              <Input type="password" value={uPass} onChange={(e) => setUPass(e.target.value)} minLength={6} required/>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setUserOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creatingUser}>
                {creatingUser ? "Creating..." : "Create User"}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    );
}
