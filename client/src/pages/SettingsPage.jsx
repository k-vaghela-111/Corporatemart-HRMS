import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Save, UserPlus, Building2, Users, FileSpreadsheet } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, Select, StatusBadge, } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { FileUpload } from "../components/ui/file-upload";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { EMPTY_ARRAY } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

export default function SettingsPage() {
    const qc = useQueryClient();
    const { toast } = useToast();
    const { data: settingsData, isLoading: settingsLoading, isError: settingsError, error: settingsErrObj, isFetching: settingsFetching, refetch: refetchSettings } = useQuery({
        queryKey: ["settings"],
        queryFn: ({ signal }) => apiJson("/api/settings", { signal }),
    });
    const { data: usersData, isLoading: usersLoading, isError: usersError, error: usersErrObj, isFetching: usersFetching, refetch: refetchUsers } = useQuery({
        queryKey: ["users"],
        queryFn: ({ signal }) => apiJson("/api/users", { signal }),
    });
    const [companyName, setCompanyName] = useState("");
    const [companyAddress, setCompanyAddress] = useState("");
    const [companyEmail, setCompanyEmail] = useState("");
    const [companyLogoKey, setCompanyLogoKey] = useState("");
    const [logoBusy, setLogoBusy] = useState(false);
    const settingsDirtyRef = useRef(false);
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    const [userOpen, setUserOpen] = useState(false);
    const [uName, setUName] = useState("");
    const [uEmail, setUEmail] = useState("");
    const [uPass, setUPass] = useState("");
    const [uRole, setURole] = useState("HR");
    const [uDob, setUDob] = useState("");
    const [uPhone, setUPhone] = useState("");
    const [creatingUser, setCreatingUser] = useState(false);
    const creatingUserRef = useRef(false);
    const [editUser, setEditUser] = useState(null);
    const [editUserDob, setEditUserDob] = useState("");
    const [editUserPhone, setEditUserPhone] = useState("");
    const [savingUserEdit, setSavingUserEdit] = useState(false);
    const savingUserEditRef = useRef(false);
    const [removingUser, setRemovingUser] = useState(false);
    const removingUserRef = useRef(false);
    const [userSearch, setUserSearch] = useState("");
    const [userRoleFilter, setUserRoleFilter] = useState("ALL");
    const [userStatusFilter, setUserStatusFilter] = useState("ALL");
    const [userPage, setUserPage] = useState(1);
    const USER_PAGE_SIZE = 5;
    useEffect(() => {
        setUserPage(1);
    }, [userSearch, userRoleFilter, userStatusFilter]);
    const rawUsers = usersData?.users ?? EMPTY_ARRAY;
    const filteredUsers = useMemo(() => {
        const q = userSearch.trim().toLowerCase();
        return rawUsers.filter((u) => {
            if (userRoleFilter !== "ALL" && u.role !== userRoleFilter)
                return false;
            if (userStatusFilter === "ACTIVE" && !u.isActive)
                return false;
            if (userStatusFilter === "INACTIVE" && u.isActive)
                return false;
            if (q && !`${u.name} ${u.email}`.toLowerCase().includes(q))
                return false;
            return true;
        });
    }, [rawUsers, userRoleFilter, userStatusFilter, userSearch]);
    const userTotalPages = Math.max(1, Math.ceil(filteredUsers.length / USER_PAGE_SIZE));
    const safeUserPage = Math.min(userPage, userTotalPages);
    const paginatedUsers = filteredUsers.slice((safeUserPage - 1) * USER_PAGE_SIZE, safeUserPage * USER_PAGE_SIZE);
    const [confirmAction, setConfirmAction] = useState(null);

    useEffect(() => {
        const s = settingsData?.settings;
        if (s && !settingsDirtyRef.current) {
            setCompanyName(s.companyName || "");
            setCompanyAddress(s.companyAddress || "");
            setCompanyEmail(s.companyEmail || "");
            setCompanyLogoKey(s.companyLogoKey || "");
        }
    }, [settingsData]);

    function saveSettings(e) {
        e.preventDefault();
        if (logoBusy)
            return;
        setConfirmAction({ type: "SAVE_SETTINGS" });
    }

    async function executeSaveSettings() {
        if (savingRef.current)
            return;
        savingRef.current = true;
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
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to save settings", "error");
                return;
            }
            settingsDirtyRef.current = false;
            toast("Company settings saved!", "success");
            setConfirmAction(null);
            qc.invalidateQueries({ queryKey: ["settings"] });
        }
        catch {
            toast("Network error while saving settings. Please try again.", "error");
        }
        finally {
            savingRef.current = false;
            setSaving(false);
        }
    }

    async function createUser(e) {
        e.preventDefault();
        if (creatingUserRef.current)
            return;
        creatingUserRef.current = true;
        setCreatingUser(true);
        try {
            const res = await fetch("/api/users", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: uName, email: uEmail, password: uPass, role: uRole, dob: uDob || undefined, phone: uPhone || undefined }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to create user", "error");
                return;
            }
            toast("Staff user created!", "success");
            setUserOpen(false);
            setUName("");
            setUEmail("");
            setUPass("");
            setUDob("");
            setUPhone("");
            qc.invalidateQueries({ queryKey: ["users"] });
        }
        catch {
            toast("Network error while creating user. Please try again.", "error");
        }
        finally {
            creatingUserRef.current = false;
            setCreatingUser(false);
        }
    }

    async function removeUser(id) {
        if (removingUserRef.current)
            return;
        removingUserRef.current = true;
        setRemovingUser(true);
        try {
            const res = await fetch(`/api/users/${id}`, {
                method: "DELETE",
                credentials: "include",
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to remove user", "error");
                return;
            }
            toast("Removed from company successfully", "success");
            setConfirmAction(null);
            qc.invalidateQueries({ queryKey: ["users"] });
            qc.invalidateQueries({ queryKey: ["employees"] });
            qc.invalidateQueries({ queryKey: ["dashboard"] });
        }
        catch {
            toast("Network error while removing user. Please try again.", "error");
        }
        finally {
            removingUserRef.current = false;
            setRemovingUser(false);
        }
    }

    async function saveUserEdit(e) {
        e.preventDefault();
        if (!editUser || savingUserEditRef.current)
            return;
        savingUserEditRef.current = true;
        setSavingUserEdit(true);
        try {
            const res = await fetch(`/api/users/${editUser._id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ dob: editUserDob, phone: editUserPhone }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update user", "error");
                return;
            }
            toast("Staff profile updated!", "success");
            setEditUser(null);
            qc.invalidateQueries({ queryKey: ["users"] });
            qc.invalidateQueries({ queryKey: ["auth-me"] });
        }
        catch {
            toast("Network error while updating user. Please try again.", "error");
        }
        finally {
            savingUserEditRef.current = false;
            setSavingUserEdit(false);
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
            {settingsError && !settingsData ? (
              <div className="py-6 text-center space-y-3">
                <p className="text-sm text-rose-600 dark:text-rose-400">
                  {settingsErrObj?.message || "Failed to load company settings."}
                </p>
                <Button type="button" size="sm" variant="outline" disabled={settingsFetching} onClick={() => refetchSettings()}>
                  {settingsFetching ? "Retrying..." : "Retry"}
                </Button>
              </div>
            ) : (
            <form onSubmit={saveSettings} className="space-y-4">
              <div>
                <Label required>Company Name</Label>
                <Input value={companyName} onChange={(e) => { settingsDirtyRef.current = true; setCompanyName(e.target.value); }} required/>
              </div>
              <div>
                <Label>Company Address</Label>
                <Input value={companyAddress} onChange={(e) => { settingsDirtyRef.current = true; setCompanyAddress(e.target.value); }}/>
              </div>
              <div>
                <Label>HR Email</Label>
                <Input type="email" value={companyEmail} onChange={(e) => { settingsDirtyRef.current = true; setCompanyEmail(e.target.value); }}/>
              </div>
              <FileUpload
                label="Custom Company Logo (optional for PDF Slips)"
                folder="company"
                accept="image/png,image/jpeg"
                value={companyLogoKey}
                onBusyChange={setLogoBusy}
                onChange={(k) => { settingsDirtyRef.current = true; setCompanyLogoKey(k); }}
              />
              <Button type="submit" disabled={saving || logoBusy} loading={saving} className="w-full">
                {!saving && <Save className="w-4 h-4"/>}
                {saving ? "Saving..." : logoBusy ? "Uploading logo..." : "Save Company Settings"}
              </Button>
            </form>
            )}
          </Card>

          <Card className="lg:col-span-7 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-600"/>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Staff User Accounts
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!filteredUsers.length}
                  onClick={() => exportToExcel("staff-users.xlsx", "Staff Users", [
                      { header: "Name", key: "name" },
                      { header: "Email", key: "email" },
                      { header: "Role", key: "role" },
                      { header: "Phone", value: (u) => u.phone || "" },
                      { header: "DOB", value: (u) => u.dob || "" },
                      { header: "Status", value: (u) => (u.isActive ? "ACTIVE" : "DISABLED") },
                  ], filteredUsers)}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600"/> Export Excel
                </Button>
                <Button type="button" size="sm" onClick={() => setUserOpen(true)}>
                  <UserPlus className="w-3.5 h-3.5"/> Add Staff User
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Input placeholder="Search name or email..." value={userSearch} onChange={(e) => setUserSearch(e.target.value)} className="flex-1 min-w-0 w-full sm:min-w-44 py-1.5 text-xs"/>
              <Select value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)} className="w-full sm:w-36 py-1.5 text-xs">
                <option value="ALL">All Roles</option>
                <option value="ADMIN">Admin</option>
                <option value="HR">HR</option>
                <option value="ACCOUNTS">Accounts</option>
              </Select>
              <Select value={userStatusFilter} onChange={(e) => setUserStatusFilter(e.target.value)} className="w-full sm:w-36 py-1.5 text-xs">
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
                  {usersError && !usersData ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center space-y-3">
                        <p className="text-sm text-rose-600 dark:text-rose-400">
                          {usersErrObj?.message || "Failed to load staff users."}
                        </p>
                        <Button type="button" size="sm" variant="outline" disabled={usersFetching} onClick={() => refetchUsers()}>
                          {usersFetching ? "Retrying..." : "Retry"}
                        </Button>
                      </td>
                    </tr>
                  ) : paginatedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                        No staff users match your filters.
                      </td>
                    </tr>
                  ) : paginatedUsers.map((u) => (
                    <tr key={u._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                      <td className="py-3 pr-3 font-medium">
                        <div>{u.name}</div>
                        {(u.dob || u.phone) && (<div className="text-[11px] text-slate-400">
                            {u.dob ? `DOB: ${u.dob}` : ""}{u.dob && u.phone ? " · " : ""}{u.phone || ""}
                          </div>)}
                      </td>
                      <td className="py-3 pr-3 text-slate-500">{u.email}</td>
                      <td className="py-3 pr-3 font-bold text-xs text-slate-700 dark:text-slate-300">{u.role}</td>
                      <td className="py-3 pr-3">
                        <StatusBadge status={u.isActive ? "ACTIVE" : "INACTIVE"}/>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <Button type="button" size="sm" variant="ghost" onClick={() => {
                          setEditUser(u);
                          setEditUserDob(u.dob || "");
                          setEditUserPhone(u.phone || "");
                      }}>
                            DOB / Phone
                          </Button>
                          <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true"/>
                          <Button type="button" size="sm" variant="danger" onClick={() => setConfirmAction({ type: "REMOVE_USER", user: u })}>
                            Remove
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={safeUserPage} totalItems={filteredUsers.length} pageSize={USER_PAGE_SIZE} onPageChange={setUserPage}/>
          </Card>
        </div>

        <Modal open={userOpen} onClose={() => { if (!creatingUser) setUserOpen(false); }} disableClose={creatingUser} title="Create Staff User">
          <form onSubmit={createUser} className="space-y-4">
            <div>
              <Label required>Full Name</Label>
              <Input value={uName} onChange={(e) => setUName(e.target.value)} disabled={creatingUser} required/>
            </div>
            <div>
              <Label required>Email</Label>
              <Input type="email" value={uEmail} onChange={(e) => setUEmail(e.target.value)} disabled={creatingUser} required/>
            </div>
            <div>
              <Label required>Role</Label>
              <Select value={uRole} onChange={(e) => setURole(e.target.value)} disabled={creatingUser}>
                <option value="HR">HR</option>
                <option value="ACCOUNTS">Accounts</option>
                <option value="ADMIN">Admin</option>
              </Select>
            </div>
            <div>
              <Label required>Initial Password</Label>
              <Input type="password" value={uPass} onChange={(e) => setUPass(e.target.value)} minLength={6} disabled={creatingUser} required/>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Date of Birth (Optional)</Label>
                <Input type="date" value={uDob} onChange={(e) => setUDob(e.target.value)} disabled={creatingUser}/>
              </div>
              <div>
                <Label>WhatsApp / Phone (Optional)</Label>
                <Input type="tel" value={uPhone} onChange={(e) => setUPhone(e.target.value)} placeholder="10-digit mobile" disabled={creatingUser}/>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={creatingUser} onClick={() => setUserOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creatingUser} loading={creatingUser}>
                {creatingUser ? "Creating..." : "Create User"}
              </Button>
            </div>
          </form>
        </Modal>

        <Modal open={Boolean(editUser)} onClose={() => { if (!savingUserEdit) setEditUser(null); }} disableClose={savingUserEdit} title={`Edit Staff Birthday & Phone · ${editUser?.name || ""}`} maxWidth="max-w-md">
          <form onSubmit={saveUserEdit} className="space-y-4">
            <div>
              <Label>Date of Birth (for Birthday Wishes &amp; Theme)</Label>
              <Input type="date" value={editUserDob} onChange={(e) => setEditUserDob(e.target.value)} disabled={savingUserEdit}/>
            </div>
            <div>
              <Label>WhatsApp / Phone</Label>
              <Input type="tel" value={editUserPhone} onChange={(e) => setEditUserPhone(e.target.value)} placeholder="10-digit mobile" disabled={savingUserEdit}/>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={savingUserEdit} onClick={() => setEditUser(null)}>Cancel</Button>
              <Button type="submit" disabled={savingUserEdit} loading={savingUserEdit}>
                {savingUserEdit ? "Saving..." : "Save"}
              </Button>
            </div>
          </form>
        </Modal>

        <ConfirmModal
          open={Boolean(confirmAction)}
          onClose={() => { if (!saving && !removingUser) setConfirmAction(null); }}
          title={confirmAction?.type === "SAVE_SETTINGS"
              ? "Save Company Settings"
              : "Remove from Company"}
          message={confirmAction?.type === "SAVE_SETTINGS"
              ? "Update company name, address, HR email, and logo across the portal and generated salary slips?"
              : `Are you sure you want to remove ${confirmAction?.user?.name} (${confirmAction?.user?.role}) from the company? Their portal access will be revoked and any linked employee record will be removed from the active directory.`}
          confirmLabel={confirmAction?.type === "SAVE_SETTINGS" ? "Save Settings" : "Remove"}
          variant={confirmAction?.type === "REMOVE_USER" ? "danger" : "primary"}
          loading={saving || removingUser}
          onConfirm={async () => {
              if (confirmAction?.type === "SAVE_SETTINGS") {
                  await executeSaveSettings();
              }
              else if (confirmAction?.type === "REMOVE_USER" && confirmAction.user) {
                  await removeUser(confirmAction.user._id);
              }
          }}
        />
      </div>
    );
}
