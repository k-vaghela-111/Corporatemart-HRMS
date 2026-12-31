import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, XCircle, AlertTriangle, FileText, ExternalLink, Loader2, User, ShieldCheck, GraduationCap, HeartPulse, Landmark, } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Label, Modal, Select, StatusBadge, Textarea, } from "../components/ui/primitives";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { DEPARTMENTS, DEPARTMENT_ROLES, JOB_ROLES, getTodayDate } from "../lib/utils";
function formatDateTimeSafe(iso) {
    if (!iso)
        return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}
export default function OnboardingDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const qc = useQueryClient();
    const { toast } = useToast();
    const [revealed, setRevealed] = useState({});
    const [revealingFields, setRevealingFields] = useState(() => new Set());
    const [openingDocs, setOpeningDocs] = useState(() => new Set());
    const [approveOpen, setApproveOpen] = useState(false);
    const [actionModal, setActionModal] = useState(null);
    const [remarks, setRemarks] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const submittingRef = useRef(false);
    const revealingRef = useRef(new Set());
    const openingDocsRef = useRef(new Set());
    const blobTimersRef = useRef([]);
    const [department, setDepartment] = useState("Sales");
    const [branch, setBranch] = useState("AHMEDABAD");
    const [designation, setDesignation] = useState("BDE");
    const [dateOfJoining, setDateOfJoining] = useState(getTodayDate());
    const [employmentType, setEmploymentType] = useState("FULL_TIME");
    const [reportingManager, setReportingManager] = useState("Vikram Mehta");
    const [basicRupees, setBasicRupees] = useState("");
    const [hraRupees, setHraRupees] = useState("");
    const [daRupees, setDaRupees] = useState("");
    const [allowancesRupees, setAllowancesRupees] = useState("");
    const [incentiveRupees, setIncentiveRupees] = useState("");
    const [weeklyIncentiveRupees, setWeeklyIncentiveRupees] = useState("");
    const [pf, setPf] = useState("");
    const [esi, setEsi] = useState("");
    const [pt, setPt] = useState("");
    const [tds, setTds] = useState("");
    const handleRupeeChange = (setter) => (e) => {
        const cleaned = e.target.value.replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
        setter(cleaned);
    };
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["onboarding-detail", id],
        queryFn: ({ signal }) => apiJson(`/api/onboarding/${id}`, { signal }),
        enabled: Boolean(id),
    });
    const sub = data?.submission;
    useEffect(() => {
        if (sub?._id) {
            setBranch(sub.branch === "CHENNAI" ? "CHENNAI" : "AHMEDABAD");
        }
    }, [sub?._id, sub?.branch]);
    useEffect(() => {
        return () => {
            for (const entry of blobTimersRef.current) {
                clearTimeout(entry.timer);
                URL.revokeObjectURL(entry.url);
            }
            blobTimersRef.current = [];
        };
    }, []);
    function openActionModal(action) {
        setRemarks("");
        setActionModal(action);
    }
    async function revealField(field) {
        if (revealingRef.current.has(field))
            return;
        revealingRef.current.add(field);
        setRevealingFields(new Set(revealingRef.current));
        try {
            const res = await fetch(`/api/onboarding/${id}/reveal`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ field }),
            });
            const d = await parseJsonSafe(res);
            if (res.ok) {
                setRevealed((p) => ({ ...p, [field]: d.value }));
                toast(`Revealed ${field} (recorded in audit log)`, "info");
            }
            else {
                toast(d.error || `Failed to reveal ${field}`, "error");
            }
        }
        catch (err) {
            toast(err instanceof Error ? err.message : `Failed to reveal ${field}`, "error");
        }
        finally {
            revealingRef.current.delete(field);
            setRevealingFields(new Set(revealingRef.current));
        }
    }
    async function handleApprove(e) {
        e.preventDefault();
        if (submittingRef.current || submitting)
            return;
        const monthlyGross = Number(basicRupees) + Number(hraRupees) + Number(daRupees) + Number(allowancesRupees) + Number(incentiveRupees);
        if (monthlyGross <= 0) {
            toast("Monthly gross salary must be greater than ₹0", "error");
            return;
        }
        submittingRef.current = true;
        setSubmitting(true);
        try {
            const res = await fetch(`/api/onboarding/${id}/review`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "APPROVE",
                    branch,
                    employment: {
                        department,
                        designation,
                        dateOfJoining,
                        employmentType,
                        reportingManager,
                    },
                    salary: {
                        monthlyGrossRupees: monthlyGross,
                        basicRupees: Number(basicRupees),
                        hraRupees: Number(hraRupees),
                        daRupees: Number(daRupees),
                        allowancesRupees: Number(allowancesRupees),
                        incentiveRupees: Number(incentiveRupees),
                        weeklyIncentiveRupees: Number(weeklyIncentiveRupees),
                        pfRupees: Number(pf),
                        esiRupees: Number(esi),
                        ptRupees: Number(pt),
                        tdsRupees: Number(tds),
                    },
                }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Approval failed", "error");
                return;
            }
            toast(`Approved ${d.employeeCode}! Portal login: ${d.portalLoginEmail} / ${d.tempPassword} (welcome email sent).`, "success");
            qc.invalidateQueries({ queryKey: ["onboarding-detail", id] });
            qc.invalidateQueries({ queryKey: ["onboarding-list"] });
            qc.invalidateQueries({ queryKey: ["employees"] });
            qc.invalidateQueries({ queryKey: ["dashboard"] });
            qc.invalidateQueries({ queryKey: ["active-popups"] });
            navigate(`/employees/${d.employeeId}`, {
                state: { issuedPortalCreds: { email: d.portalLoginEmail, tempPassword: d.tempPassword } },
            });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Approval failed", "error");
        }
        finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }
    async function handleOtherAction(e) {
        e.preventDefault();
        if (!actionModal || submittingRef.current || submitting)
            return;
        submittingRef.current = true;
        setSubmitting(true);
        try {
            const res = await fetch(`/api/onboarding/${id}/review`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: actionModal, remarks }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Action failed", "error");
                return;
            }
            toast(`Status updated to ${d.status}`, "success");
            setActionModal(null);
            setRemarks("");
            qc.invalidateQueries({ queryKey: ["onboarding-detail", id] });
            qc.invalidateQueries({ queryKey: ["onboarding-list"] });
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Action failed", "error");
        }
        finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }
    async function openDocument(key, fallbackUrl, label) {
        const lockKey = key || fallbackUrl || label;
        if (openingDocsRef.current.has(lockKey))
            return;
        const target = key ? `/api/files/${encodeURIComponent(key)}` : fallbackUrl;
        if (!target) {
            toast(`${label} is not available`, "error");
            return;
        }
        openingDocsRef.current.add(lockKey);
        setOpeningDocs(new Set(openingDocsRef.current));
        try {
            const res = await fetch(target, { credentials: "include" });
            if (!res.ok) {
                const err = await parseJsonSafe(res);
                toast(err.error || `${label} file not found`, "error");
                return;
            }
            const blob = await res.blob();
            const blobUrl = URL.createObjectURL(blob);
            const win = window.open(blobUrl, "_blank", "noopener,noreferrer");
            if (!win) {
                toast("Popup blocked by browser. Please allow popups to view documents.", "error");
            }
            const timer = setTimeout(() => {
                URL.revokeObjectURL(blobUrl);
                blobTimersRef.current = blobTimersRef.current.filter((e) => e.url !== blobUrl);
            }, 60_000);
            blobTimersRef.current.push({ url: blobUrl, timer });
        }
        catch {
            toast(`Unable to open ${label}`, "error");
        }
        finally {
            openingDocsRef.current.delete(lockKey);
            setOpeningDocs(new Set(openingDocsRef.current));
        }
    }
    if (isLoading)
        return <BrandedLoader label="Loading candidate profile..."/>;
    if (isError) {
        return (
          <Card className="p-10 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto"/>
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              {error?.status === 404 ? "Submission not found." : (error?.message || "Failed to load onboarding submission.")}
            </p>
            <div className="flex justify-center gap-2">
              <Link to="/onboarding">
                <Button type="button" size="sm" variant="outline">Back to Queue</Button>
              </Link>
              {error?.status !== 404 && (
                <Button type="button" size="sm" onClick={() => refetch()}>Retry</Button>
              )}
            </div>
          </Card>
        );
    }
    const urls = data?.signedUrls || {};
    const keys = data?.docKeys || {};
    if (!sub)
        return <p className="text-slate-500">Submission not found.</p>;
    const docs = [
        { label: "Aadhaar Document", category: "Identity", key: keys.aadhaar || sub.identity?.aadhaarFrontKey || sub.identity?.aadhaarBackKey, url: urls.aadhaar || urls.aadhaarFront || urls.aadhaarBack },
        { label: "PAN Document", category: "Identity", key: keys.panDoc || sub.identity?.panDocKey, url: urls.panDoc },
        { label: "Bank Account Proof PDF", category: "Bank Details", key: keys.cheque || sub.bank?.chequeKey, url: urls.cheque },
        { label: "Last Salary Slip", category: "Previous Employment", key: keys.lastSlip || sub.previousEmployment?.lastSlipKey, url: urls.lastSlip },
        { label: "Joining Letter (Last Company)", category: "Previous Employment", key: keys.joiningLetter || sub.previousEmployment?.joiningLetterKey, url: urls.joiningLetter },
        { label: "Experience / Relieving Letter", category: "Previous Employment", key: keys.experienceLetter || sub.previousEmployment?.experienceLetterKey, url: urls.experienceLetter },
        { label: "Qualification Certificate", category: "Education", key: keys.certificate || sub.education?.certificateKey, url: urls.certificate },
    ].filter((d) => Boolean(d.key || d.url));
    const lastSalRaw = sub.previousEmployment?.lastSalary;
    const lastSalFormatted = lastSalRaw && !Number.isNaN(Number(lastSalRaw))
        ? `₹${Number(lastSalRaw).toLocaleString("en-IN")}`
        : (lastSalRaw || "N/A");
    return (<div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/onboarding">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4"/> Back
          </Button>
        </Link>

        {sub.status !== "APPROVED" && (<div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => openActionModal("REQUEST_CORRECTION")}>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600"/> Request Correction
            </Button>
            <Button variant="danger" size="sm" onClick={() => openActionModal("REJECT")}>
              <XCircle className="w-3.5 h-3.5"/> Reject
            </Button>
            <Button size="sm" onClick={() => setApproveOpen(true)}>
              <CheckCircle2 className="w-3.5 h-3.5"/> Approve &amp; Onboard
            </Button>
          </div>)}
      </div>

      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          {urls.profilePhoto ? (<button type="button" onClick={() => openDocument(sub.profilePhotoKey, urls.profilePhoto, "Passport Size Photo")} title="Click to view full passport photo" className="w-24 h-32 rounded-2xl border-2 border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-900 cursor-pointer hover:ring-2 hover:ring-sky-500 transition-all">
              <img src={urls.profilePhoto} alt={sub.personal?.fullName || "Candidate"} className="w-full h-full object-cover object-top"/>
            </button>) : (<div className="w-24 h-32 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border-2 border-sky-200 dark:border-sky-800 flex items-center justify-center text-sky-700 dark:text-sky-300 font-bold text-3xl shrink-0">
              {sub.personal?.fullName?.charAt(0)?.toUpperCase() || "C"}
            </div>)}
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight">{sub.personal?.fullName || "Candidate"}</h1>
              <StatusBadge status={sub.status}/>
            </div>
            <p className="text-xs font-mono text-slate-500">
              {sub.referenceNo} · Submitted {formatDateTimeSafe(sub.createdAt)}
            </p>
          </div>
        </div>

        {sub.remarks && (<div className="mt-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            <span className="font-bold uppercase tracking-wide mr-1.5">Remarks:</span>
            {sub.remarks}
          </div>)}
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-6">
          <Card className="p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <User className="w-4 h-4 text-sky-600"/>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Personal &amp; Family Details
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-sm">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Email</p>
                <p className="font-medium break-all mt-0.5">{sub.personal?.email || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Phone</p>
                <p className="font-medium tabular-nums mt-0.5">{sub.personal?.phone || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Date of Birth</p>
                <p className="font-medium tabular-nums mt-0.5">{sub.personal?.dob || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Gender</p>
                <p className="font-medium mt-0.5">{sub.personal?.gender || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Father</p>
                <p className="font-medium mt-0.5">{sub.family?.fatherName || "—"}</p>
                {sub.family?.fatherPhone && (<p className="text-xs text-slate-500 tabular-nums">{sub.family.fatherPhone}</p>)}
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Mother</p>
                <p className="font-medium mt-0.5">{sub.family?.motherName || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Emergency Contact</p>
                <p className="font-medium mt-0.5">
                  {sub.personal?.emergencyContactName || "—"}
                  {sub.personal?.emergencyContactRelation ? ` (${sub.personal.emergencyContactRelation})` : ""}
                </p>
                {sub.personal?.emergencyContactPhone && (<p className="text-xs text-slate-500 tabular-nums">{sub.personal.emergencyContactPhone}</p>)}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Current Address</p>
                <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">{sub.personal?.currentAddress || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Permanent Address</p>
                <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">{sub.personal?.permanentAddress || "—"}</p>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <ShieldCheck className="w-4 h-4 text-sky-600"/>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                KYC Identity &amp; Bank Account
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Aadhaar Number</p>
                  <p className="font-mono font-semibold mt-0.5">
                    {revealed.aadhaar || sub.identity?.aadhaarMasked || "—"}
                  </p>
                </div>
                {!revealed.aadhaar && sub.identity?.aadhaarMasked && (<button type="button" disabled={revealingFields.has("aadhaar")} onClick={() => revealField("aadhaar")} className="text-xs font-semibold text-sky-600 hover:underline flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50">
                    {revealingFields.has("aadhaar") ? <Loader2 className="w-3.5 h-3.5 animate-spin"/> : <Eye className="w-3.5 h-3.5"/>} Reveal
                  </button>)}
              </div>

              <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">PAN Number</p>
                  <p className="font-mono font-semibold mt-0.5">
                    {revealed.pan || sub.identity?.panMasked || "—"}
                  </p>
                </div>
                {!revealed.pan && sub.identity?.panMasked && (<button type="button" disabled={revealingFields.has("pan")} onClick={() => revealField("pan")} className="text-xs font-semibold text-sky-600 hover:underline flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50">
                    {revealingFields.has("pan") ? <Loader2 className="w-3.5 h-3.5 animate-spin"/> : <Eye className="w-3.5 h-3.5"/>} Reveal
                  </button>)}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-slate-500"/>
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    {sub.bank?.bankName || "—"} {sub.bank?.branch ? `· ${sub.bank.branch}` : ""}
                  </span>
                </div>
                {!revealed.account && sub.bank?.accountMasked && (<button type="button" disabled={revealingFields.has("account")} onClick={() => revealField("account")} className="text-xs font-semibold text-sky-600 hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50">
                    {revealingFields.has("account") ? <Loader2 className="w-3.5 h-3.5 animate-spin"/> : <Eye className="w-3.5 h-3.5"/>} Reveal A/C
                  </button>)}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-[11px] text-slate-400">Account Holder</p>
                  <p className="font-medium">{sub.bank?.holderName || sub.personal?.fullName || "—"}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Account Number</p>
                  <p className="font-mono font-semibold">{revealed.account || sub.bank?.accountMasked || "—"}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">IFSC Code</p>
                  <p className="font-mono font-semibold">{sub.bank?.ifsc || "—"}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">PF / UAN No.</p>
                  <p className="font-mono font-semibold">{sub.previousEmployment?.uan || "N/A"}</p>
                </div>
              </div>
            </div>
          </Card>
        </div>

        <div className="xl:col-span-5 space-y-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <GraduationCap className="w-4 h-4 text-sky-600"/>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Education &amp; Previous Employment
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="col-span-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Highest Qualification</p>
                <p className="font-semibold mt-0.5">
                  {sub.education?.highestQualification || sub.previousEmployment?.highestQualification || "N/A"}
                </p>
                {sub.education?.institution && (<p className="text-xs text-slate-500 mt-0.5">
                    {sub.education.institution}
                    {sub.education.passingYear ? ` (${sub.education.passingYear})` : ""}
                    {sub.education.percentage ? ` · ${sub.education.percentage}` : ""}
                  </p>)}
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Last Company</p>
                <p className="font-medium mt-0.5">{sub.previousEmployment?.lastCompany || "Fresher / N/A"}</p>
                {sub.previousEmployment?.designation && (<p className="text-xs text-slate-500">{sub.previousEmployment.designation}</p>)}
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Last Salary</p>
                <p className="font-semibold tabular-nums mt-0.5">{lastSalFormatted}</p>
                {sub.previousEmployment?.uan && (<p className="text-xs font-mono text-slate-500">UAN: {sub.previousEmployment.uan}</p>)}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <HeartPulse className={`w-4 h-4 mt-0.5 shrink-0 ${sub.health?.status === "HAS_CONCERN" ? "text-amber-500" : "text-emerald-600"}`}/>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Health Declaration</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    {sub.health?.description || "No medical issues reported."}
                  </p>
                </div>
              </div>
              <StatusBadge status={sub.health?.status === "HAS_CONCERN" ? "CORRECTION_REQUESTED" : "APPROVED"}/>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-600"/>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Uploaded Documents ({docs.length})
                </h2>
              </div>
              <span className="text-[11px] text-slate-400">Click to open</span>
            </div>
            {docs.length === 0 ? (<p className="text-sm text-slate-500 py-4 text-center">No documents uploaded.</p>) : (<div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {docs.map((d) => {
                  const lockKey = d.key || d.url || d.label;
                  const busy = openingDocs.has(lockKey);
                  return (<button type="button" key={d.label} disabled={busy} onClick={() => openDocument(d.key, d.url, d.label)} className="w-full text-left flex items-center justify-between gap-2.5 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 hover:bg-sky-50/80 hover:border-sky-300 dark:hover:bg-slate-800/80 transition-all group cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-sky-600 flex items-center justify-center shrink-0">
                        {busy ? <Loader2 className="w-4 h-4 animate-spin"/> : <FileText className="w-4 h-4"/>}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-300 truncate">
                          {d.label}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">{d.category}</p>
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-600 shrink-0"/>
                  </button>);
                })}
              </div>)}
          </Card>
        </div>
      </div>

      <Modal open={approveOpen} onClose={() => !submitting && setApproveOpen(false)} disableClose={submitting} title="Approve & Complete Employment Details" maxWidth="max-w-3xl">
        <form onSubmit={handleApprove} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <Label required>Office Branch</Label>
              <Select value={branch} onChange={(e) => setBranch(e.target.value)} className="h-9">
                <option value="AHMEDABAD">Ahmedabad</option>
                <option value="CHENNAI">Chennai</option>
              </Select>
            </div>
            <div>
              <Label required>Department</Label>
              <Select value={department} onChange={(e) => {
                  const nextDept = e.target.value;
                  setDepartment(nextDept);
                  const nextRoles = DEPARTMENT_ROLES[nextDept] || [];
                  if (nextRoles.length > 0 && !nextRoles.includes(designation)) {
                      setDesignation(nextRoles[0]);
                  }
              }} className="h-9">
                {DEPARTMENTS.map((d) => (<option key={d} value={d}>{d}</option>))}
              </Select>
            </div>
            <div>
              <Label required>Role / Designation</Label>
              <Select value={designation} onChange={(e) => setDesignation(e.target.value)} className="h-9" required>
                <option value="">Select role...</option>
                {(DEPARTMENT_ROLES[department] || JOB_ROLES.map((r) => r.label)).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
                {designation && !(DEPARTMENT_ROLES[department] || []).includes(designation) && (
                  <option value={designation}>{designation}</option>
                )}
              </Select>
            </div>
            <div>
              <Label required>Date of Joining</Label>
              <Input type="date" value={dateOfJoining} onChange={(e) => setDateOfJoining(e.target.value)} className="h-9" required/>
            </div>
            <div>
              <Label required>Employment Type</Label>
              <Select value={employmentType} onChange={(e) => setEmploymentType(e.target.value)} className="h-9">
                <option value="FULL_TIME">Full Time</option>
                <option value="PART_TIME">Part Time</option>
                <option value="CONTRACT">Contract</option>
                <option value="INTERN">Intern</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label>Reporting Manager</Label>
              <Input value={reportingManager} onChange={(e) => setReportingManager(e.target.value)} className="h-9"/>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <Label required>Basic (₹)</Label>
              <Input type="text" inputMode="numeric" placeholder="0" value={basicRupees} onChange={handleRupeeChange(setBasicRupees)} className="h-9" required/>
            </div>
            <div>
              <Label>HRA (₹)</Label>
              <Input type="text" inputMode="numeric" placeholder="0" value={hraRupees} onChange={handleRupeeChange(setHraRupees)} className="h-9"/>
            </div>
            <div>
              <Label>DA (₹)</Label>
              <Input type="text" inputMode="numeric" placeholder="0" value={daRupees} onChange={handleRupeeChange(setDaRupees)} className="h-9"/>
            </div>
            <div>
              <Label>Allowances (₹)</Label>
              <Input type="text" inputMode="numeric" placeholder="0" value={allowancesRupees} onChange={handleRupeeChange(setAllowancesRupees)} className="h-9"/>
            </div>
            <div>
              <Label>{department === "Sales" ? "Monthly Inc. (₹)" : "Incentive (₹)"}</Label>
              <Input type="text" inputMode="numeric" placeholder="0" value={incentiveRupees} onChange={handleRupeeChange(setIncentiveRupees)} className="h-9"/>
            </div>
            <div>
              <Label>{department === "Sales" ? "Weekly Inc. (₹)" : "Weekly (₹/wk)"}</Label>
              <Input type="text" inputMode="numeric" placeholder="0" value={weeklyIncentiveRupees} onChange={handleRupeeChange(setWeeklyIncentiveRupees)} className="h-9"/>
            </div>
            <div>
              <Label>PF (₹)</Label>
              <Input type="text" inputMode="numeric" placeholder="0" value={pf} onChange={handleRupeeChange(setPf)} className="h-9"/>
            </div>
            <div>
              <Label>ESI (₹)</Label>
              <Input type="text" inputMode="numeric" placeholder="0" value={esi} onChange={handleRupeeChange(setEsi)} className="h-9"/>
            </div>
            <div>
              <Label>PT (₹)</Label>
              <Input type="text" inputMode="numeric" placeholder="0" value={pt} onChange={handleRupeeChange(setPt)} className="h-9"/>
            </div>
            <div>
              <Label>TDS (₹)</Label>
              <Input type="text" inputMode="numeric" placeholder="0" value={tds} onChange={handleRupeeChange(setTds)} className="h-9"/>
            </div>
          </div>
          {(() => {
            const monthlyGross = Number(basicRupees) + Number(hraRupees) + Number(daRupees) + Number(allowancesRupees) + Number(incentiveRupees);
            const totalDeductions = Number(pf) + Number(esi) + Number(pt) + Number(tds);
            const estNet = Math.max(0, monthlyGross - totalDeductions);
            return (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 px-3.5 py-2.5 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold tabular-nums">
                  <span>Monthly Gross: ₹{monthlyGross.toLocaleString("en-IN")} (Annual CTC: ₹{(monthlyGross * 12).toLocaleString("en-IN")})</span>
                  <span className="text-emerald-600">Est. Net: ₹{estNet.toLocaleString("en-IN")}/mo</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Approving will activate <strong>{sub.personal?.fullName || "this candidate"}</strong> and email portal credentials to <strong>{sub.personal?.email || "their email"}</strong>.
                </p>
              </div>
            );
          })()}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" disabled={submitting} onClick={() => setApproveOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {submitting ? "Activating..." : "Approve & Create Employee"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(actionModal)}
        onClose={() => !submitting && setActionModal(null)}
        disableClose={submitting}
        title={actionModal === "REJECT" ? "Reject Candidate Submission" : "Request Correction"}
      >
        <form onSubmit={handleOtherAction} className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {actionModal === "REJECT"
                ? `Provide a reason for rejecting ${sub.personal?.fullName || "this submission"}.`
                : `Specify what details or documents ${sub.personal?.fullName || "the candidate"} needs to correct.`}
          </p>
          <div>
            <Label required>Remarks</Label>
            <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} required/>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={() => setActionModal(null)}>
              Cancel
            </Button>
            <Button type="submit" variant={actionModal === "REJECT" ? "danger" : "primary"} loading={submitting}>
              {submitting ? "Saving..." : actionModal === "REJECT" ? "Confirm Reject" : "Send Correction Request"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>);
}
