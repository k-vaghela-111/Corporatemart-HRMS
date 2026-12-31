import React, { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    UserCircle,
    Mail,
    Phone,
    Calendar,
    ShieldCheck,
    KeyRound,
    Briefcase,
    MapPin,
    Save,
    Camera,
    Loader2,
    Users,
    GraduationCap,
    Landmark,
    FileText,
    Upload,
} from "lucide-react";
import {
    BrandedLoader,
    Button,
    Card,
    ConfirmModal,
    Input,
    Label,
    Modal,
    PasswordInput,
    Select,
    StatusBadge,
    Textarea,
} from "../components/ui/primitives";
import { FileUpload } from "../components/ui/file-upload";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { formatDateOnly } from "../lib/utils";

const EMPLOYEE_DOC_DEFS = [
    { field: "profilePhoto", label: "Profile Photo (JPG/PNG)", folder: "avatars", accept: "image/jpeg,image/png" },
    { field: "aadhaar", label: "Aadhaar Front", folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
    { field: "aadhaarBack", label: "Aadhaar Back", folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
    { field: "panDoc", label: "PAN Document", folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
    { field: "cheque", label: "Bank Account Proof PDF", folder: "onboarding", accept: "application/pdf", acceptPdfOnly: true },
    { field: "certificate", label: "Qualification Certificate", folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
    { field: "lastSlip", label: "Last Salary Slip", folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
    { field: "joiningLetter", label: "Joining Letter (Last Company)", folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
    { field: "experienceLetter", label: "Experience / Relieving Letter", folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
];

export default function ProfilePage() {
    const qc = useQueryClient();
    const { toast } = useToast();

    const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
        queryKey: ["auth-profile"],
        queryFn: ({ signal }) => apiJson("/api/auth/profile", { signal }),
    });

    const profile = data?.profile;
    const emp = profile?.employee;

    const dirtyRef = useRef(false);
    const initializedForRef = useRef("");
    const photoBlobUrlRef = useRef("");
    const uploadingPhotoRef = useRef(false);
    const uploadingDocFieldsRef = useRef(new Set());
    const savingDocsRef = useRef(false);
    const savingProfileRef = useRef(false);
    const savingPwdRef = useRef(false);
    const markDirty = () => { dirtyRef.current = true; };

    useEffect(() => () => {
        if (photoBlobUrlRef.current) {
            URL.revokeObjectURL(photoBlobUrlRef.current);
            photoBlobUrlRef.current = "";
        }
    }, []);

    function revokePhotoBlob() {
        if (photoBlobUrlRef.current) {
            URL.revokeObjectURL(photoBlobUrlRef.current);
            photoBlobUrlRef.current = "";
        }
    }

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [dob, setDob] = useState("");
    const [gender, setGender] = useState("Male");
    const [currentAddress, setCurrentAddress] = useState("");
    const [permanentAddress, setPermanentAddress] = useState("");
    const [emergencyContactName, setEmergencyContactName] = useState("");
    const [emergencyContactRelation, setEmergencyContactRelation] = useState("");
    const [emergencyContactPhone, setEmergencyContactPhone] = useState("");

    const [fatherName, setFatherName] = useState("");
    const [fatherPhone, setFatherPhone] = useState("");
    const [motherName, setMotherName] = useState("");
    const [spouseName, setSpouseName] = useState("");

    const [highestQualification, setHighestQualification] = useState("");
    const [institution, setInstitution] = useState("");
    const [passingYear, setPassingYear] = useState("");
    const [percentage, setPercentage] = useState("");
    const [uan, setUan] = useState("");
    const [lastSalary, setLastSalary] = useState("");
    const [healthStatus, setHealthStatus] = useState("FIT");
    const [healthDescription, setHealthDescription] = useState("");

    const [aadhaarNumber, setAadhaarNumber] = useState("");
    const [panNumber, setPanNumber] = useState("");
    const [bankHolderName, setBankHolderName] = useState("");
    const [bankName, setBankName] = useState("");
    const [bankAccountNumber, setBankAccountNumber] = useState("");
    const [bankIfsc, setBankIfsc] = useState("");
    const [bankBranch, setBankBranch] = useState("");

    const [profilePhotoPreview, setProfilePhotoPreview] = useState("");
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [uploadingFields, setUploadingFields] = useState(() => new Set());
    const [docsOpen, setDocsOpen] = useState(false);
    const [docEdits, setDocEdits] = useState({});
    const [docsBusyFields, setDocsBusyFields] = useState(() => new Set());
    const [savingDocs, setSavingDocs] = useState(false);

    const [savingProfile, setSavingProfile] = useState(false);
    const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [savingPwd, setSavingPwd] = useState(false);

    const hasModalUploadBusy = docsBusyFields.size > 0;

    useEffect(() => {
        if (!profile)
            return;
        const userKey = String(profile._id || profile.userId || profile.email || "me");
        if (initializedForRef.current === userKey && dirtyRef.current)
            return;
        initializedForRef.current = userKey;
        setName(profile.name || "");
        setEmail(profile.email || "");
        setPhone(profile.phone || "");
        setDob(profile.dob || "");
        if (!photoBlobUrlRef.current) {
            setProfilePhotoPreview(profile.profilePhotoUrl || "");
        }
        if (profile.employee) {
            const e = profile.employee;
            setGender(e.gender || "Male");
            setCurrentAddress(e.currentAddress || "");
            setPermanentAddress(e.permanentAddress || "");
            setEmergencyContactName(e.emergencyContactName || "");
            setEmergencyContactRelation(e.emergencyContactRelation || "");
            setEmergencyContactPhone(e.emergencyContactPhone || "");
            setFatherName(e.family?.fatherName || "");
            setFatherPhone(e.family?.fatherPhone || "");
            setMotherName(e.family?.motherName || "");
            setSpouseName(e.family?.spouseName || "");
            setHighestQualification(e.education?.highestQualification || e.documents?.highestQualification || "");
            setInstitution(e.education?.institution || "");
            setPassingYear(e.education?.passingYear || "");
            setPercentage(e.education?.percentage || "");
            setUan(e.documents?.uan || "");
            setLastSalary(e.documents?.lastSalary || "");
            setHealthStatus(e.health?.status || "FIT");
            setHealthDescription(e.health?.description || "");
            setBankHolderName(e.bank?.holderName || "");
            setBankName(e.bank?.bankName || "");
            setBankIfsc(e.bank?.ifsc || "");
            setBankBranch(e.bank?.branch || "");
            setAadhaarNumber("");
            setPanNumber("");
            setBankAccountNumber("");
        }
    }, [profile]);

    async function handlePhotoUpload(e) {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file || uploadingPhotoRef.current)
            return;
        if (file.size > 5 * 1024 * 1024) {
            toast("Photo exceeds 5 MB limit", "error");
            return;
        }
        if (!["image/jpeg", "image/jpg", "image/png"].includes(file.type)) {
            toast("Only JPG and PNG images are allowed", "error");
            return;
        }
        uploadingPhotoRef.current = true;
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
            const upData = await parseJsonSafe(upRes);
            if (!upRes.ok || !upData.key) {
                toast(upData.error || "Failed to upload photo", "error");
                return;
            }
            const patchRes = await fetch("/api/auth/profile", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    profilePhotoKey: upData.key,
                    ...(emp ? { docKeys: { profilePhoto: upData.key } } : {}),
                }),
            });
            const patchData = await parseJsonSafe(patchRes);
            if (!patchRes.ok) {
                toast(patchData.error || "Failed to save profile photo", "error");
                return;
            }
            if (patchData.user) {
                qc.setQueryData(["auth-me"], { user: patchData.user });
            }
            revokePhotoBlob();
            const blobUrl = URL.createObjectURL(file);
            photoBlobUrlRef.current = blobUrl;
            setProfilePhotoPreview(blobUrl);
            qc.invalidateQueries({ queryKey: ["auth-profile"] });
            qc.invalidateQueries({ queryKey: ["auth-me"] });
            qc.invalidateQueries({ queryKey: ["employee-me"] });
            toast("Profile picture updated!", "success");
        }
        catch {
            toast("Network error while uploading photo. Please try again.", "error");
        }
        finally {
            uploadingPhotoRef.current = false;
            setUploadingPhoto(false);
        }
    }

    async function uploadSingleDoc(field, file, label, opts = {}) {
        if (!file || uploadingDocFieldsRef.current.has(field))
            return;
        if (file.size > 5 * 1024 * 1024) {
            toast(`${label} exceeds 5 MB limit`, "error");
            return;
        }
        const allowed = opts.acceptPdfOnly
            ? ["application/pdf"]
            : opts.folder === "avatars"
                ? ["image/jpeg", "image/jpg", "image/png"]
                : ["application/pdf", "image/jpeg", "image/jpg", "image/png"];
        if (!allowed.includes(file.type)) {
            toast(opts.acceptPdfOnly
                ? `${label} must be a PDF file`
                : opts.folder === "avatars"
                    ? `${label} must be JPG or PNG`
                    : `${label} must be PDF, JPG, or PNG`, "error");
            return;
        }
        uploadingDocFieldsRef.current.add(field);
        setUploadingFields((prev) => {
            const next = new Set(prev);
            next.add(field);
            return next;
        });
        try {
            const fd = new FormData();
            fd.append("folder", opts.folder || "onboarding");
            fd.append("file", file);
            const upRes = await fetch("/api/files/upload", {
                method: "POST",
                credentials: "include",
                body: fd,
            });
            const upData = await parseJsonSafe(upRes);
            if (!upRes.ok || !upData.key) {
                toast(upData.error || `Failed to upload ${label}`, "error");
                return;
            }
            const patchRes = await fetch("/api/auth/profile", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ docKeys: { [field]: upData.key } }),
            });
            const patchData = await parseJsonSafe(patchRes);
            if (!patchRes.ok) {
                toast(patchData.error || `Failed to save ${label}`, "error");
                return;
            }
            if (field === "profilePhoto" && patchData.user) {
                qc.setQueryData(["auth-me"], { user: patchData.user });
                revokePhotoBlob();
                const blobUrl = URL.createObjectURL(file);
                photoBlobUrlRef.current = blobUrl;
                setProfilePhotoPreview(blobUrl);
            }
            qc.invalidateQueries({ queryKey: ["auth-profile"] });
            qc.invalidateQueries({ queryKey: ["auth-me"] });
            qc.invalidateQueries({ queryKey: ["employee-me"] });
            toast(`${label} updated!`, "success");
        }
        catch {
            toast(`Network error while uploading ${label}. Please try again.`, "error");
        }
        finally {
            uploadingDocFieldsRef.current.delete(field);
            setUploadingFields((prev) => {
                const next = new Set(prev);
                next.delete(field);
                return next;
            });
        }
    }

    function openEditDocs() {
        const k = emp?.docKeys || {};
        setDocsBusyFields(new Set());
        setDocEdits({
            profilePhoto: k.profilePhoto || "",
            aadhaar: k.aadhaar || "",
            aadhaarBack: k.aadhaarBack || "",
            panDoc: k.panDoc || "",
            cheque: k.cheque || "",
            certificate: k.certificate || "",
            lastSlip: k.lastSlip || "",
            joiningLetter: k.joiningLetter || "",
            experienceLetter: k.experienceLetter || "",
        });
        setDocsOpen(true);
    }

    async function handleSaveAllDocs(e) {
        e.preventDefault();
        if (savingDocsRef.current || hasModalUploadBusy)
            return;
        savingDocsRef.current = true;
        setSavingDocs(true);
        try {
            const payload = {};
            for (const [k, v] of Object.entries(docEdits)) {
                if (v)
                    payload[k] = v;
            }
            const res = await fetch("/api/auth/profile", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ docKeys: payload }),
            });
            const out = await parseJsonSafe(res);
            if (!res.ok) {
                toast(out.error || "Failed to update documents", "error");
                return;
            }
            if (out.user) {
                qc.setQueryData(["auth-me"], { user: out.user });
            }
            qc.invalidateQueries({ queryKey: ["auth-profile"] });
            qc.invalidateQueries({ queryKey: ["auth-me"] });
            qc.invalidateQueries({ queryKey: ["employee-me"] });
            setDocsOpen(false);
            toast("Documents updated successfully!", "success");
        }
        catch {
            toast("Network error while saving documents. Please try again.", "error");
        }
        finally {
            savingDocsRef.current = false;
            setSavingDocs(false);
        }
    }

    function openDocUrl(url, label) {
        if (!url) {
            toast(`${label} is not uploaded yet`, "error");
            return;
        }
        window.open(url, "_blank", "noopener,noreferrer");
    }

    async function handleSaveProfile() {
        if (savingProfileRef.current)
            return;
        savingProfileRef.current = true;
        setSavingProfile(true);
        try {
            const body = {
                name: name.trim(),
                email: email.trim(),
                phone: phone.trim(),
                dob: dob.trim(),
            };
            if (emp) {
                body.gender = gender;
                body.currentAddress = currentAddress.trim();
                body.permanentAddress = permanentAddress.trim();
                body.emergencyContactName = emergencyContactName.trim();
                body.emergencyContactRelation = emergencyContactRelation.trim();
                body.emergencyContactPhone = emergencyContactPhone.trim();
                body.family = {
                    fatherName: fatherName.trim(),
                    fatherPhone: fatherPhone.trim(),
                    motherName: motherName.trim(),
                    spouseName: spouseName.trim(),
                };
                body.education = {
                    highestQualification: highestQualification.trim(),
                    institution: institution.trim(),
                    passingYear: passingYear.trim(),
                    percentage: percentage.trim(),
                };
                body.health = {
                    status: healthStatus,
                    description: healthDescription.trim(),
                };
                body.documents = {
                    uan: uan.trim(),
                    lastSalary: lastSalary.trim(),
                    highestQualification: highestQualification.trim(),
                };
                const identity = {};
                if (aadhaarNumber.trim())
                    identity.aadhaarNumber = aadhaarNumber.trim();
                if (panNumber.trim())
                    identity.panNumber = panNumber.trim().toUpperCase();
                if (Object.keys(identity).length > 0)
                    body.identity = identity;

                const bank = {
                    holderName: bankHolderName.trim(),
                    bankName: bankName.trim(),
                    ifsc: bankIfsc.trim().toUpperCase(),
                    branch: bankBranch.trim(),
                };
                if (bankAccountNumber.trim())
                    bank.accountNumber = bankAccountNumber.trim();
                body.bank = bank;
            }
            const res = await fetch("/api/auth/profile", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            const out = await parseJsonSafe(res);
            if (!res.ok) {
                toast(out.error || "Failed to update profile", "error");
                return;
            }
            if (out.user) {
                qc.setQueryData(["auth-me"], { user: out.user });
            }
            dirtyRef.current = false;
            setAadhaarNumber("");
            setPanNumber("");
            setBankAccountNumber("");
            qc.invalidateQueries({ queryKey: ["auth-profile"] });
            qc.invalidateQueries({ queryKey: ["employee-me"] });
            toast("Profile details updated successfully", "success");
        }
        catch {
            toast("Network error while saving profile. Please try again.", "error");
        }
        finally {
            savingProfileRef.current = false;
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
        if (savingPwdRef.current)
            return;
        if (newPassword !== confirmPassword) {
            toast("New password and confirm password do not match", "error");
            return;
        }
        savingPwdRef.current = true;
        setSavingPwd(true);
        try {
            const res = await fetch("/api/auth/change-password", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ currentPassword, newPassword }),
            });
            const out = await parseJsonSafe(res);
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
        catch {
            toast("Network error while updating password. Please try again.", "error");
        }
        finally {
            savingPwdRef.current = false;
            setSavingPwd(false);
        }
    }

    if (isLoading) {
        return <BrandedLoader label="Loading your profile..."/>;
    }

    if (isError && !profile) {
        return (
          <Card className="p-10 text-center space-y-3 max-w-md mx-auto my-12">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Could not load profile</h2>
            <p className="text-sm text-rose-600 dark:text-rose-400">
              {error?.message || "Failed to load your profile right now."}
            </p>
            <Button type="button" size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
              {isFetching ? "Retrying..." : "Retry"}
            </Button>
          </Card>
        );
    }

    if (!profile) {
        return <BrandedLoader label="Loading your profile..."/>;
    }

    const docKeys = emp?.docKeys || {};
    const docUrls = emp?.docUrls || {};

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">My Profile &amp; Documents</h1>
            <p className="text-sm text-slate-500">
              {emp
                  ? "Update your personal details, family, education, bank & KYC info, upload all documents, and manage your password."
                  : "View your account details, update contact information, and manage your login password."}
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
                  Last login: <strong className="text-slate-700 dark:text-slate-200">{formatDateOnly(profile.lastLoginAt)}</strong>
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

              <form onSubmit={onSubmitProfile} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label required>Full Name</Label>
                    <Input value={name} onChange={(e) => { markDirty(); setName(e.target.value); }} placeholder="Your full name" required/>
                  </div>
                  <div>
                    <Label required>Login Email</Label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none"/>
                      <Input type="email" value={email} onChange={(e) => { markDirty(); setEmail(e.target.value); }} placeholder="name@company.com" className="pl-9" required/>
                    </div>
                  </div>
                  <div>
                    <Label>Phone Number</Label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none"/>
                      <Input type="tel" value={phone} onChange={(e) => { markDirty(); setPhone(e.target.value); }} placeholder="10-digit mobile number" className="pl-9"/>
                    </div>
                  </div>
                  <div>
                    <Label>Date of Birth</Label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none"/>
                      <Input type="date" value={dob} onChange={(e) => { markDirty(); setDob(e.target.value); }} className="pl-9"/>
                    </div>
                  </div>
                  {emp && (
                    <div>
                      <Label>Gender</Label>
                      <Select value={gender} onChange={(e) => { markDirty(); setGender(e.target.value); }}>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </Select>
                    </div>
                  )}
                </div>

                {emp && (
                  <>
                    <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <MapPin className="w-3.5 h-3.5 text-sky-600"/>
                        Address &amp; Emergency Contact
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label>Current Address</Label>
                          <Textarea rows={2} value={currentAddress} onChange={(e) => { markDirty(); setCurrentAddress(e.target.value); }} placeholder="Current residential address"/>
                        </div>
                        <div>
                          <Label>Permanent Address</Label>
                          <Textarea rows={2} value={permanentAddress} onChange={(e) => { markDirty(); setPermanentAddress(e.target.value); }} placeholder="Permanent address"/>
                        </div>
                        <div>
                          <Label>Emergency Contact Name</Label>
                          <Input value={emergencyContactName} onChange={(e) => { markDirty(); setEmergencyContactName(e.target.value); }} placeholder="Contact person name"/>
                        </div>
                        <div>
                          <Label>Emergency Relation</Label>
                          <Input value={emergencyContactRelation} onChange={(e) => { markDirty(); setEmergencyContactRelation(e.target.value); }} placeholder="e.g. Father / Spouse"/>
                        </div>
                        <div className="sm:col-span-2">
                          <Label>Emergency Contact Phone</Label>
                          <Input type="tel" value={emergencyContactPhone} onChange={(e) => { markDirty(); setEmergencyContactPhone(e.target.value); }} placeholder="Emergency phone number"/>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <Users className="w-3.5 h-3.5 text-sky-600"/>
                        Family Details
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label>Father&apos;s Name</Label>
                          <Input value={fatherName} onChange={(e) => { markDirty(); setFatherName(e.target.value); }} placeholder="Father's full name"/>
                        </div>
                        <div>
                          <Label>Father&apos;s Phone</Label>
                          <Input type="tel" value={fatherPhone} onChange={(e) => { markDirty(); setFatherPhone(e.target.value); }} placeholder="Father's mobile number"/>
                        </div>
                        <div>
                          <Label>Mother&apos;s Name</Label>
                          <Input value={motherName} onChange={(e) => { markDirty(); setMotherName(e.target.value); }} placeholder="Mother's full name"/>
                        </div>
                        <div>
                          <Label>Spouse Name</Label>
                          <Input value={spouseName} onChange={(e) => { markDirty(); setSpouseName(e.target.value); }} placeholder="Optional"/>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <GraduationCap className="w-3.5 h-3.5 text-sky-600"/>
                        Education, Health &amp; Previous Job
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label>Highest Qualification</Label>
                          <Input value={highestQualification} onChange={(e) => { markDirty(); setHighestQualification(e.target.value); }} placeholder="e.g. BBA / B.Tech"/>
                        </div>
                        <div>
                          <Label>Institution / University</Label>
                          <Input value={institution} onChange={(e) => { markDirty(); setInstitution(e.target.value); }} placeholder="College / University name"/>
                        </div>
                        <div>
                          <Label>Passing Year</Label>
                          <Input value={passingYear} onChange={(e) => { markDirty(); setPassingYear(e.target.value); }} placeholder="e.g. 2023"/>
                        </div>
                        <div>
                          <Label>Percentage / CGPA</Label>
                          <Input value={percentage} onChange={(e) => { markDirty(); setPercentage(e.target.value); }} placeholder="e.g. 74% / 7.8"/>
                        </div>
                        <div>
                          <Label>UAN</Label>
                          <Input value={uan} onChange={(e) => { markDirty(); setUan(e.target.value); }} placeholder="Optional UAN number"/>
                        </div>
                        <div>
                          <Label>Last Salary</Label>
                          <Input value={lastSalary} onChange={(e) => { markDirty(); setLastSalary(e.target.value); }} placeholder="Optional previous salary"/>
                        </div>
                        <div>
                          <Label>Health Status</Label>
                          <Select value={healthStatus} onChange={(e) => { markDirty(); setHealthStatus(e.target.value); }}>
                            <option value="FIT">Fit</option>
                            <option value="HAS_CONCERN">Has Concern</option>
                          </Select>
                        </div>
                        <div>
                          <Label>Health Description</Label>
                          <Input value={healthDescription} onChange={(e) => { markDirty(); setHealthDescription(e.target.value); }} placeholder="Optional notes"/>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                          <Landmark className="w-3.5 h-3.5 text-sky-600"/>
                          Identity (KYC) &amp; Bank Details
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Leave Aadhaar, PAN, or Bank Account Number blank to keep your existing saved value.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label>New Aadhaar Number (12 digits)</Label>
                          <Input
                            value={aadhaarNumber}
                            onChange={(e) => { markDirty(); setAadhaarNumber(e.target.value.replace(/\D/g, "")); }}
                            placeholder={emp.identity?.aadhaarMasked || "12 digits"}
                            maxLength={12}
                            className="font-mono"
                          />
                        </div>
                        <div>
                          <Label>New PAN Number</Label>
                          <Input
                            value={panNumber}
                            onChange={(e) => { markDirty(); setPanNumber(e.target.value.toUpperCase()); }}
                            placeholder={emp.identity?.panMasked || "ABCDE1234F"}
                            maxLength={10}
                            className="font-mono"
                          />
                        </div>
                        <div>
                          <Label>Account Holder Name</Label>
                          <Input value={bankHolderName} onChange={(e) => { markDirty(); setBankHolderName(e.target.value); }}/>
                        </div>
                        <div>
                          <Label>Bank Name</Label>
                          <Input value={bankName} onChange={(e) => { markDirty(); setBankName(e.target.value); }}/>
                        </div>
                        <div>
                          <Label>New Account Number</Label>
                          <Input
                            value={bankAccountNumber}
                            onChange={(e) => { markDirty(); setBankAccountNumber(e.target.value.replace(/\D/g, "")); }}
                            placeholder={emp.bank?.accountMasked || "9-18 digits"}
                            maxLength={18}
                            className="font-mono"
                          />
                        </div>
                        <div>
                          <Label>IFSC Code</Label>
                          <Input
                            value={bankIfsc}
                            onChange={(e) => { markDirty(); setBankIfsc(e.target.value.toUpperCase()); }}
                            placeholder="HDFC0001234"
                            maxLength={11}
                            className="font-mono"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Label>Bank Branch</Label>
                          <Input value={bankBranch} onChange={(e) => { markDirty(); setBankBranch(e.target.value); }} placeholder="Branch name"/>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                <div className="pt-2 flex justify-end">
                  <Button type="submit" disabled={savingProfile} loading={savingProfile}>
                    {!savingProfile && <Save className="w-4 h-4"/>}
                    {savingProfile ? "Saving..." : "Save Profile Changes"}
                  </Button>
                </div>
              </form>
            </Card>

            {emp && (
              <Card className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-sky-600"/>
                    <div>
                      <h3 className="text-base font-bold">My Documents &amp; Uploads</h3>
                      <p className="text-xs text-slate-500">Upload or replace your KYC, bank, education, and employment documents (PDF, JPG, PNG · max 5 MB).</p>
                    </div>
                  </div>
                  <Button size="sm" variant="outline" onClick={openEditDocs}>
                    <Upload className="w-3.5 h-3.5"/> Upload / Update All
                  </Button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                  {EMPLOYEE_DOC_DEFS.map((doc) => {
                      const key = docKeys[doc.field] || "";
                      const url = docUrls[doc.field] || "";
                      const hasDoc = Boolean(key || url);
                      const busy = uploadingFields.has(doc.field);
                      return (
                        <div key={doc.field} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 text-xs bg-white dark:bg-slate-900">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-slate-700 dark:text-slate-200">{doc.label}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${hasDoc
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"}`}>
                              {hasDoc ? "Uploaded" : "Pending"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {hasDoc && (
                              <button type="button" onClick={() => openDocUrl(url, doc.label)} className="font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer">
                                Open ↗
                              </button>
                            )}
                            <label className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${busy
                                ? "opacity-60 cursor-wait border-slate-200 text-slate-500"
                                : "cursor-pointer border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"}`}>
                              {busy ? <Loader2 className="w-3 h-3 animate-spin"/> : <Upload className="w-3 h-3 text-sky-600"/>}
                              <span>{busy ? "Uploading..." : hasDoc ? "Replace" : "Upload"}</span>
                              <input
                                type="file"
                                accept={doc.accept}
                                disabled={busy}
                                className="hidden"
                                onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = "";
                                    uploadSingleDoc(doc.field, f, doc.label, { folder: doc.folder, acceptPdfOnly: doc.acceptPdfOnly });
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      );
                  })}
                </div>
              </Card>
            )}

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
                <Button type="submit" className="w-full" disabled={savingPwd} loading={savingPwd}>
                  {!savingPwd && <KeyRound className="w-4 h-4"/>}
                  {savingPwd ? "Updating..." : "Update Password"}
                </Button>
              </form>
            </Card>
          </div>
        </div>

        {emp && (
          <Modal
            open={docsOpen}
            disableClose={savingDocs || hasModalUploadBusy}
            onClose={() => { if (!savingDocs && !hasModalUploadBusy) setDocsOpen(false); }}
            title="Update All Documents"
            maxWidth="max-w-lg"
          >
            <form onSubmit={handleSaveAllDocs} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
              {EMPLOYEE_DOC_DEFS.map((doc) => (
                <FileUpload
                  key={doc.field}
                  label={doc.label}
                  folder={doc.folder}
                  accept={doc.accept}
                  value={docEdits[doc.field] || ""}
                  onBusyChange={(isBusy) => setDocsBusyFields((prev) => {
                      const next = new Set(prev);
                      if (isBusy)
                          next.add(doc.field);
                      else
                          next.delete(doc.field);
                      return next;
                  })}
                  onChange={(k) => setDocEdits((p) => ({ ...p, [doc.field]: k }))}
                />
              ))}
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" disabled={savingDocs || hasModalUploadBusy} onClick={() => setDocsOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={savingDocs || hasModalUploadBusy} loading={savingDocs}>
                  {savingDocs ? "Saving..." : hasModalUploadBusy ? "Uploading..." : "Save Documents"}
                </Button>
              </div>
            </form>
          </Modal>
        )}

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
