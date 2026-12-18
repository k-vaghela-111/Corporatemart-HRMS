import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserCircle, Mail, Phone, Calendar, ShieldCheck, KeyRound, Briefcase, MapPin, Save, Camera, Loader2 } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, PasswordInput, StatusBadge, Textarea } from "../components/ui/primitives";
import { useToast } from "../components/providers";

export default function ProfilePage() {
    const qc = useQueryClient();
    const { toast } = useToast();

    const { data, isLoading } = useQuery({
        queryKey: ["auth-profile"],
        queryFn: async () => {
            const res = await fetch("/api/auth/profile", { credentials: "include" });
            if (!res.ok)
                throw new Error("Failed to load profile");
            return res.json();
        },
    });

    const profile = data?.profile;
    const emp = profile?.employee;

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [dob, setDob] = useState("");
    const [currentAddress, setCurrentAddress] = useState("");
    const [permanentAddress, setPermanentAddress] = useState("");
    const [emergencyContactName, setEmergencyContactName] = useState("");
    const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
    const [profilePhotoPreview, setProfilePhotoPreview] = useState("");
    const [uploadingPhoto, setUploadingPhoto] = useState(false);

    const [savingProfile, setSavingProfile] = useState(false);
    const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [savingPwd, setSavingPwd] = useState(false);

    useEffect(() => {
        if (!profile)
            return;
        setName(profile.name || "");
        setEmail(profile.email || "");
        setPhone(profile.phone || "");
        setDob(profile.dob || "");
        setProfilePhotoPreview(profile.profilePhotoUrl || "");
        if (profile.employee) {
            setCurrentAddress(profile.employee.currentAddress || "");
            setPermanentAddress(profile.employee.permanentAddress || "");
            setEmergencyContactName(profile.employee.emergencyContactName || "");
            setEmergencyContactPhone(profile.employee.emergencyContactPhone || "");
        }
    }, [profile]);

    async function handlePhotoUpload(e) {
        const file = e.target.files?.[0];
        if (!file)
            return;
        if (file.size > 5 * 1024 * 1024) {
            toast("Photo exceeds 5 MB limit", "error");
            return;
        }
        if (!["image/jpeg", "image/jpg", "image/png"].includes(file.type)) {
            toast("Only JPG and PNG images are allowed", "error");
            return;
        }
        setUploadingPhoto(true);
        try {
            const fd = new FormData();
            fd.append("folder", "avatars");
            fd.append("file", file);
            const upRes = await fetch("/api/files/upload", {
                method: "POST",
                credentials: "include",
                body: fd,
            });
            const upData = await upRes.json().catch(() => ({}));
            if (!upRes.ok || !upData.key) {
                toast(upData.error || "Failed to upload photo", "error");
                return;
            }
            const patchRes = await fetch("/api/auth/profile", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: (name || profile?.name || "").trim(),
                    email: (email || profile?.email || "").trim(),
                    phone: (phone || profile?.phone || "").trim(),
                    dob: (dob || profile?.dob || "").trim(),
                    profilePhotoKey: upData.key,
                }),
            });
            const patchData = await patchRes.json().catch(() => ({}));
            if (!patchRes.ok) {
                toast(patchData.error || "Failed to save profile photo", "error");
                return;
            }
            if (patchData.user) {
                qc.setQueryData(["auth-me"], { user: patchData.user });
            }
            setProfilePhotoPreview(URL.createObjectURL(file));
            qc.invalidateQueries({ queryKey: ["auth-profile"] });
            qc.invalidateQueries({ queryKey: ["auth-me"] });
            qc.invalidateQueries({ queryKey: ["employee-me"] });
            toast("Profile picture updated!", "success");
        }
        finally {
            setUploadingPhoto(false);
            e.target.value = "";
        }
    }

    async function handleSaveProfile() {
        setSavingProfile(true);
        try {
            const body = {
                name: name.trim(),
                email: email.trim(),
                phone: phone.trim(),
                dob: dob.trim(),
            };
            if (emp) {
                body.currentAddress = currentAddress.trim();
                body.permanentAddress = permanentAddress.trim();
                body.emergencyContactName = emergencyContactName.trim();
                body.emergencyContactPhone = emergencyContactPhone.trim();
            }
            const res = await fetch("/api/auth/profile", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            const out = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast(out.error || "Failed to update profile", "error");
                return;
            }
            if (out.user) {
                qc.setQueryData(["auth-me"], { user: out.user });
            }
            qc.invalidateQueries({ queryKey: ["auth-profile"] });
            qc.invalidateQueries({ queryKey: ["employee-me"] });
            toast("Profile details updated successfully", "success");
        }
        finally {
            setSavingProfile(false);
            setConfirmSaveOpen(false);
        }
    }

    function onSubmitProfile(e) {
        e.preventDefault();
        if (!name.trim() || !email.trim()) {
            toast("Name and work email are required", "error");
            return;
        }
        setConfirmSaveOpen(true);
    }

    async function handleChangePassword(e) {
        e.preventDefault();
        if (newPassword !== confirmPassword) {
            toast("New password and confirm password do not match", "error");
            return;
        }
        setSavingPwd(true);
        try {
            const res = await fetch("/api/auth/change-password", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ currentPassword, newPassword }),
            });
            const out = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast(out.error || "Failed to change password", "error");
                return;
            }
            toast("Password updated successfully", "success");
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            qc.invalidateQueries({ queryKey: ["auth-profile"] });
        }
        finally {
            setSavingPwd(false);
        }
    }

    if (isLoading || !profile) {
        return <BrandedLoader label="Loading your profile..."/>;
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">My Profile &amp; Security</h1>
            <p className="text-sm text-slate-500">
              View your account details, update contact information, and manage your login password.
            </p>
          </div>
          <StatusBadge status={profile.role}/>
        </div>

        <Card className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                {profilePhotoPreview ? (
                  <img
                    src={profilePhotoPreview}
                    alt={profile.name}
                    className="w-16 h-16 rounded-2xl object-cover object-top border border-slate-200 dark:border-slate-700 shadow-sm"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-600 dark:text-sky-400 font-bold text-xl">
                    {profile.name?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                )}
                <label
                  title="Set / Change Profile Picture"
                  className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-sky-600 hover:bg-sky-700 text-white flex items-center justify-center shadow-md cursor-pointer transition-colors"
                >
                  {uploadingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin"/> : <Camera className="w-3.5 h-3.5"/>}
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">{profile.name}</h2>
                  {emp?.employeeCode && (
                    <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {emp.employeeCode}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400 truncate">{profile.email}</p>
                {emp && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {emp.designation} &middot; {emp.department}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <StatusBadge status={profile.isActive ? "ACTIVE" : "INACTIVE"}/>
              {profile.lastLoginAt && (
                <span>
                  Last login: <strong className="text-slate-700 dark:text-slate-200">{new Date(profile.lastLoginAt).toLocaleString()}</strong>
                </span>
              )}
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card className="p-5 sm:p-6">
              <div className="flex items-center gap-2 mb-5">
                <UserCircle className="w-5 h-5 text-sky-600"/>
                <h3 className="text-base font-bold">Personal &amp; Contact Details</h3>
              </div>

              <form onSubmit={onSubmitProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label required>Full Name</Label>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" required/>
                  </div>
                  <div>
                    <Label required>Login Email</Label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none"/>
                      <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" className="pl-9" required/>
                    </div>
                  </div>
                  <div>
                    <Label>Phone Number</Label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none"/>
                      <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile number" className="pl-9"/>
                    </div>
                  </div>
                  <div>
                    <Label>Date of Birth</Label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none"/>
                      <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="pl-9"/>
                    </div>
                  </div>
                </div>

                {emp && (
                  <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <MapPin className="w-3.5 h-3.5 text-sky-600"/>
                      Address &amp; Emergency Contact
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label>Current Address</Label>
                        <Textarea rows={2} value={currentAddress} onChange={(e) => setCurrentAddress(e.target.value)} placeholder="Current residential address"/>
                      </div>
                      <div>
                        <Label>Permanent Address</Label>
                        <Textarea rows={2} value={permanentAddress} onChange={(e) => setPermanentAddress(e.target.value)} placeholder="Permanent address"/>
                      </div>
                      <div>
                        <Label>Emergency Contact Name</Label>
                        <Input value={emergencyContactName} onChange={(e) => setEmergencyContactName(e.target.value)} placeholder="Contact person name"/>
                      </div>
                      <div>
                        <Label>Emergency Contact Phone</Label>
                        <Input type="tel" value={emergencyContactPhone} onChange={(e) => setEmergencyContactPhone(e.target.value)} placeholder="Emergency phone number"/>
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-2 flex justify-end">
                  <Button type="submit" disabled={savingProfile}>
                    <Save className="w-4 h-4"/>
                    {savingProfile ? "Saving..." : "Save Profile Changes"}
                  </Button>
                </div>
              </form>
            </Card>

            {emp && (
              <Card className="p-5 sm:p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Briefcase className="w-5 h-5 text-sky-600"/>
                  <h3 className="text-base font-bold">Employment Summary</h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Employee ID</p>
                    <p className="font-semibold font-mono mt-0.5">{emp.employeeCode}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Department</p>
                    <p className="font-semibold mt-0.5">{emp.department || "-"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Designation</p>
                    <p className="font-semibold mt-0.5">{emp.designation || "-"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Joining Date</p>
                    <p className="font-semibold mt-0.5">{emp.dateOfJoining || "-"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Employment Type</p>
                    <p className="font-semibold mt-0.5">{emp.employmentType?.replace("_", " ") || "-"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Reporting Manager</p>
                    <p className="font-semibold mt-0.5">{emp.reportingManager || "-"}</p>
                  </div>
                </div>
              </Card>
            )}
          </div>

          <div className="space-y-6">
            <Card className="p-5 sm:p-6">
              <div className="flex items-center gap-2 mb-4">
                <ShieldCheck className="w-5 h-5 text-emerald-600"/>
                <h3 className="text-base font-bold">Password &amp; Security</h3>
              </div>
              <div className="mb-5 pb-4 border-b border-slate-200/80 dark:border-slate-800">
                <Label>Saved Current Password</Label>
                {profile.currentPassword ? (
                  <PasswordInput value={profile.currentPassword} readOnly className="bg-slate-50 dark:bg-slate-900 font-mono"/>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sign out and sign back in (or update your password below) to display your saved current password here.
                  </p>
                )}
              </div>
              <p className="text-xs text-slate-500 mb-4">
                Update your login password below. Use the eye icon to verify before saving.
              </p>
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <Label required>Current Password</Label>
                  <PasswordInput value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Enter current password" required/>
                </div>
                <div>
                  <Label required>New Password (min 6 chars)</Label>
                  <PasswordInput value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Enter new password" minLength={6} required/>
                </div>
                <div>
                  <Label required>Confirm New Password</Label>
                  <PasswordInput value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter new password" minLength={6} required/>
                  {confirmPassword && newPassword !== confirmPassword && (
                    <p className="text-xs text-rose-600 mt-1">Passwords do not match</p>
                  )}
                </div>
                <Button type="submit" className="w-full" disabled={savingPwd}>
                  <KeyRound className="w-4 h-4"/>
                  {savingPwd ? "Updating..." : "Update Password"}
                </Button>
              </form>
            </Card>
          </div>
        </div>

        <ConfirmModal
          open={confirmSaveOpen}
          onClose={() => setConfirmSaveOpen(false)}
          onConfirm={handleSaveProfile}
          loading={savingProfile}
          title="Save Profile Changes?"
          message={`Update your profile information (${email})? Your login email and notification contact details will reflect these changes immediately.`}
          confirmLabel="Yes, Save Profile"
        />
      </div>
    );
}
