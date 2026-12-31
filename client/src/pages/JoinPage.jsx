import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Lock, Edit3, AlertTriangle } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Select, Textarea, } from "../components/ui/primitives";
import { FileUpload } from "../components/ui/file-upload";
import { useToast } from "../components/providers";
import { parseJsonSafe } from "../lib/api";
import { getTodayDate } from "../lib/utils";
const DRAFT_KEY_PREFIX = "corporatemart_onboarding_draft_v2_";
function getDraftKey(inviteToken) {
    return `${DRAFT_KEY_PREFIX}${inviteToken || "default"}`;
}
function isPlainObject(val) {
    return Boolean(val) && typeof val === "object" && !Array.isArray(val);
}
function mergeSubmissionOntoInitial(raw) {
    if (!isPlainObject(raw))
        return INITIAL_STATE;
    return {
        ...INITIAL_STATE,
        referenceNo: typeof raw.referenceNo === "string" ? raw.referenceNo : "",
        honeypot: "",
        sameAsCurrent: Boolean(raw.sameAsCurrent),
        profilePhotoKey: typeof raw.profilePhotoKey === "string" ? raw.profilePhotoKey : "",
        declarationAccepted: Boolean(raw.declarationAccepted),
        personal: { ...INITIAL_STATE.personal, ...(isPlainObject(raw.personal) ? raw.personal : {}) },
        family: { ...INITIAL_STATE.family, ...(isPlainObject(raw.family) ? raw.family : {}) },
        education: { ...INITIAL_STATE.education, ...(isPlainObject(raw.education) ? raw.education : {}) },
        identity: { ...INITIAL_STATE.identity, ...(isPlainObject(raw.identity) ? raw.identity : {}) },
        bank: { ...INITIAL_STATE.bank, ...(isPlainObject(raw.bank) ? raw.bank : {}) },
        previousEmployment: { ...INITIAL_STATE.previousEmployment, ...(isPlainObject(raw.previousEmployment) ? raw.previousEmployment : {}) },
        health: { ...INITIAL_STATE.health, ...(isPlainObject(raw.health) ? raw.health : {}) },
    };
}
function isAtLeast18YearsOld(dobStr, todayStr) {
    const dob = new Date(`${dobStr}T00:00:00`);
    const today = new Date(`${todayStr}T00:00:00`);
    if (Number.isNaN(dob.getTime()) || Number.isNaN(today.getTime()))
        return false;
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
        age -= 1;
    }
    return age >= 18;
}
const STEPS = ["Personal", "Family", "Education", "Identity", "Bank", "Employment", "Health & Submit"];
const INITIAL_STATE = {
    referenceNo: "",
    honeypot: "",
    personal: {
        fullName: "",
        dob: "",
        gender: "Male",
        phone: "",
        email: "",
        emergencyContactName: "",
        emergencyContactRelation: "",
        emergencyContactPhone: "",
        currentAddress: "",
        permanentAddress: "",
    },
    sameAsCurrent: false,
    family: { fatherName: "", fatherPhone: "", motherName: "", spouseName: "" },
    education: {
        highestQualification: "",
        institution: "",
        passingYear: "",
        percentage: "",
        certificateKey: "",
    },
    identity: {
        aadhaarNumber: "",
        aadhaarFrontKey: "",
        aadhaarBackKey: "",
        panNumber: "",
        panDocKey: "",
    },
    bank: {
        holderName: "",
        bankName: "",
        accountNumber: "",
        confirmAccountNumber: "",
        ifsc: "",
        branch: "",
        chequeKey: "",
    },
    previousEmployment: {
        lastCompany: "",
        designation: "",
        lastSalary: "",
        lastSlipKey: "",
        joiningLetterKey: "",
        experienceLetterKey: "",
        uan: "",
    },
    health: {
        status: "FIT",
        description: "",
    },
    profilePhotoKey: "",
    declarationAccepted: false,
};
export default function JoinPage() {
    const { toast } = useToast();
    const inviteToken = new URLSearchParams(window.location.search).get("token") || "";
    const draftKey = getDraftKey(inviteToken);
    const [statusLoading, setStatusLoading] = useState(true);
    const [statusError, setStatusError] = useState("");
    const [statusAttempt, setStatusAttempt] = useState(0);
    const [enabled, setEnabled] = useState(true);
    const [inviteValid, setInviteValid] = useState(false);
    const [inviteReason, setInviteReason] = useState("");
    const [invitedEmail, setInvitedEmail] = useState("");
    const [passcodeRequired, setPasscodeRequired] = useState(false);
    const [passcodeVerified, setPasscodeVerified] = useState(false);
    const [passcode, setPasscode] = useState("");
    const [verifyingPasscode, setVerifyingPasscode] = useState(false);
    const [companyName, setCompanyName] = useState("Company");
    const [step, setStep] = useState(0);
    const [stepError, setStepError] = useState("");
    const [form, setForm] = useState(INITIAL_STATE);
    const [submitting, setSubmitting] = useState(false);
    const [submittedRef, setSubmittedRef] = useState("");
    const [correctionRemarks, setCorrectionRemarks] = useState("");
    const [lookupMode, setLookupMode] = useState(false);
    const [lookupRef, setLookupRef] = useState("");
    const [lookupPhone, setLookupPhone] = useState("");
    const [lookingUp, setLookingUp] = useState(false);
    const [pendingLookupData, setPendingLookupData] = useState(null);
    const [busyUploads, setBusyUploads] = useState({});
    const anyUploadBusy = Object.values(busyUploads).some(Boolean);
    const verifyRef = useRef(false);
    const lookupRefLock = useRef(false);
    const submittingRef = useRef(false);

    const makeBusyHandler = useCallback((field) => (busy) => {
        setBusyUploads((prev) => {
            if (Boolean(prev[field]) === busy)
                return prev;
            return { ...prev, [field]: busy };
        });
    }, []);

    useEffect(() => {
        let active = true;
        try {
            const saved = localStorage.getItem(draftKey);
            if (saved) {
                const candidate = JSON.parse(saved);
                if (isPlainObject(candidate)) {
                    setForm(mergeSubmissionOntoInitial(candidate));
                }
            }
        }
        catch {
            // Ignore storage errors
        }
        setStatusLoading(true);
        setStatusError("");
        fetch(`/api/onboarding/status?token=${encodeURIComponent(inviteToken)}`)
            .then(async (r) => {
                const d = await parseJsonSafe(r);
                if (!r.ok) {
                    throw new Error(d.error || `Failed to load onboarding status (HTTP ${r.status})`);
                }
                return d;
            })
            .then((d) => {
                if (!active)
                    return;
                setEnabled(d.enabled ?? true);
                setInviteValid(Boolean(d.inviteValid));
                setInviteReason(d.inviteReason || "This onboarding form can only be opened using the personal link sent to your email by HR.");
                setPasscodeRequired(Boolean(d.passcodeRequired));
                setPasscodeVerified(!d.passcodeRequired);
                setCompanyName(d.companyName || "Company");
                if (d.invitedCandidate) {
                    const ic = d.invitedCandidate;
                    const icEmail = String(ic.email || "").trim();
                    if (icEmail)
                        setInvitedEmail(icEmail);
                    setForm((prev) => {
                        const draftEmail = String(prev.personal?.email || "").trim().toLowerCase();
                        const mismatch = Boolean(icEmail && draftEmail && draftEmail !== icEmail.toLowerCase());
                        if (mismatch) {
                            try {
                                localStorage.removeItem(draftKey);
                            }
                            catch {
                                // Ignore storage errors
                            }
                            return {
                                ...INITIAL_STATE,
                                personal: {
                                    ...INITIAL_STATE.personal,
                                    fullName: ic.name || "",
                                    email: icEmail,
                                    phone: String(ic.phone || "").replace(/\D/g, "").slice(-10),
                                },
                            };
                        }
                        return {
                            ...prev,
                            personal: {
                                ...prev.personal,
                                fullName: prev.personal.fullName || ic.name || "",
                                email: icEmail || prev.personal.email || "",
                                phone: prev.personal.phone || String(ic.phone || "").replace(/\D/g, "").slice(-10),
                            },
                        };
                    });
                }
            })
            .catch((err) => {
                if (active) {
                    setStatusError(err instanceof Error ? err.message : "Unable to load onboarding form status.");
                }
            })
            .finally(() => {
                if (active)
                    setStatusLoading(false);
            });
        return () => { active = false; };
    }, [inviteToken, draftKey, statusAttempt]);
    useEffect(() => {
        if (stepError) {
            setStepError("");
        }
        if (submittedRef)
            return;
        const timer = setTimeout(() => {
            try {
                const safeDraft = {
                    ...form,
                    referenceNo: form.referenceNo || "",
                    identity: {
                        ...form.identity,
                        aadhaarNumber: "",
                        panNumber: "",
                    },
                    bank: {
                        ...form.bank,
                        accountNumber: "",
                        confirmAccountNumber: "",
                    },
                };
                localStorage.setItem(draftKey, JSON.stringify(safeDraft));
            }
            catch {
                // Ignore storage quota/access errors
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [form, submittedRef, draftKey]);
    async function verifyPasscode(e) {
        e.preventDefault();
        if (verifyRef.current || verifyingPasscode)
            return;
        verifyRef.current = true;
        setVerifyingPasscode(true);
        try {
            const res = await fetch("/api/onboarding/verify-passcode", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ passcode }),
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                toast(data.error || "Invalid passcode", "error");
                return;
            }
            setPasscodeVerified(true);
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to verify passcode", "error");
        }
        finally {
            verifyRef.current = false;
            setVerifyingPasscode(false);
        }
    }
    function applyLookupSubmission(submission) {
        const merged = mergeSubmissionOntoInitial(submission);
        setForm({
            ...merged,
            sameAsCurrent: Boolean(merged.personal.currentAddress && merged.personal.currentAddress === merged.personal.permanentAddress),
            declarationAccepted: false,
        });
        setCorrectionRemarks(submission.remarks || "");
        setLookupMode(false);
        setPendingLookupData(null);
        setStep(0);
        toast("Submission loaded for correction", "info");
    }
    function hasInProgressData() {
        return Boolean(form.personal.fullName || form.personal.phone || form.personal.currentAddress || form.identity.aadhaarFrontKey || form.bank.accountNumber);
    }
    async function handleLookup(e) {
        e.preventDefault();
        if (lookupRefLock.current || lookingUp)
            return;
        lookupRefLock.current = true;
        setLookingUp(true);
        try {
            const res = await fetch("/api/onboarding/lookup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ referenceNo: lookupRef.trim(), phone: lookupPhone.trim() }),
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                toast(data.error || "Submission not found", "error");
                return;
            }
            if (!data.submission) {
                toast("Submission data unavailable", "error");
                return;
            }
            if (hasInProgressData()) {
                setPendingLookupData(data.submission);
                return;
            }
            applyLookupSubmission(data.submission);
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Failed to lookup submission", "error");
        }
        finally {
            lookupRefLock.current = false;
            setLookingUp(false);
        }
    }
    function validateStep(currentStep) {
        if (currentStep === 0) {
            const p = form.personal;
            const today = getTodayDate();
            if (!form.profilePhotoKey)
                return "Please upload your passport size photo (JPG or PNG).";
            if (!p.fullName.trim() || p.fullName.trim().length < 2)
                return "Please enter your full name (minimum 2 characters).";
            if (!p.dob || !/^(19|20)\d{2}-\d{2}-\d{2}$/.test(p.dob) || p.dob >= today)
                return "Please enter a valid Date of Birth (4-digit year, not today or in future).";
            if (!isAtLeast18YearsOld(p.dob, today))
                return "Candidate must be at least 18 years old.";
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim()))
                return "Please enter a valid personal email address.";
            if (!/^[6-9]\d{9}$/.test(p.phone) || /^0+$/.test(p.phone))
                return "Enter a valid 10-digit Indian mobile number (starts with 6–9).";
            if (!p.emergencyContactName.trim() || p.emergencyContactName.trim().length < 2)
                return "Emergency contact name is required.";
            if (!p.emergencyContactRelation.trim() || p.emergencyContactRelation.trim().length < 2)
                return "Emergency contact relationship is required.";
            if (!/^\d{10}$/.test(p.emergencyContactPhone) || /^0+$/.test(p.emergencyContactPhone))
                return "Enter a valid 10-digit emergency contact phone number.";
            if (!p.currentAddress.trim() || p.currentAddress.trim().length < 5)
                return "Current address is required (minimum 5 characters).";
            if (!p.permanentAddress.trim() || p.permanentAddress.trim().length < 5)
                return "Permanent address is required (minimum 5 characters).";
        }
        if (currentStep === 1) {
            if (!form.family.fatherName.trim() || form.family.fatherName.trim().length < 2)
                return "Father's full name is required.";
            if (!/^\d{10}$/.test(form.family.fatherPhone || "") || /^0+$/.test(form.family.fatherPhone || ""))
                return "Enter a valid 10-digit phone number for father.";
            if (!form.family.motherName.trim() || form.family.motherName.trim().length < 2)
                return "Mother's full name is required.";
        }
        if (currentStep === 2) {
            if (!form.education.highestQualification.trim() || form.education.highestQualification.trim().length < 2)
                return "Highest qualification is required.";
            if (!form.education.institution.trim() || form.education.institution.trim().length < 2)
                return "College / University / Board name is required.";
            if (form.education.passingYear) {
                const yr = Number(form.education.passingYear);
                const maxYr = new Date().getFullYear() + 1;
                if (!/^\d{4}$/.test(form.education.passingYear) || yr < 1950 || yr > maxYr)
                    return `Passing year must be between 1950 and ${maxYr}.`;
            }
        }
        if (currentStep === 3) {
            if (!/^\d{12}$/.test(form.identity.aadhaarNumber))
                return "Aadhaar number must be exactly 12 digits.";
            if (!form.identity.aadhaarFrontKey)
                return "Please upload your Aadhaar document.";
            const panClean = (form.identity.panNumber || "").trim().toUpperCase();
            if (panClean && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(panClean))
                return "PAN must match format ABCDE1234F.";
        }
        if (currentStep === 4) {
            if (!form.bank.holderName.trim() || form.bank.holderName.trim().length < 2)
                return "Account holder name is required.";
            if (!form.bank.bankName.trim() || form.bank.bankName.trim().length < 2)
                return "Bank name is required.";
            if (!/^\d{9,18}$/.test(form.bank.accountNumber))
                return "Account number must be 9–18 digits.";
            if (form.bank.accountNumber !== form.bank.confirmAccountNumber)
                return "Account numbers do not match.";
            if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(form.bank.ifsc.toUpperCase()))
                return "Invalid IFSC code (e.g. HDFC0001234).";
            if (!form.bank.branch.trim() || form.bank.branch.trim().length < 2)
                return "Bank branch name is required.";
            if (!form.bank.chequeKey)
                return "Please upload bank account proof PDF (passbook or statement).";
            const uanClean = (form.previousEmployment.uan || "").trim();
            if (uanClean && !/^\d{12}$/.test(uanClean))
                return "UAN number must be exactly 12 digits (or left blank).";
        }
        if (currentStep === 6) {
            if (form.health.status === "HAS_CONCERN" && (!form.health.description || form.health.description.trim().length < 3))
                return "Please describe your health concern / medical condition.";
            if (!form.declarationAccepted)
                return "Please accept the declaration before submitting.";
        }
        return null;
    }
    function goToStep(targetIdx) {
        if (anyUploadBusy) {
            toast("Please wait for the active file upload to finish", "info");
            return;
        }
        if (targetIdx <= step) {
            setStepError("");
            setStep(targetIdx);
            return;
        }
        for (let s = step; s < targetIdx; s++) {
            const err = validateStep(s);
            if (err) {
                setStep(s);
                setStepError(err);
                toast(err, "error");
                return;
            }
        }
        setStepError("");
        setStep(targetIdx);
    }
    function handleNext() {
        if (anyUploadBusy) {
            toast("Please wait for the active file upload to finish", "info");
            return;
        }
        const err = validateStep(step);
        if (err) {
            setStepError(err);
            toast(err, "error");
            return;
        }
        setStepError("");
        setStep((s) => Math.min(STEPS.length - 1, s + 1));
    }
    async function handleSubmit(e) {
        e.preventDefault();
        if (step < STEPS.length - 1) {
            handleNext();
            return;
        }
        if (anyUploadBusy) {
            toast("Please wait for file uploads to finish before submitting", "error");
            return;
        }
        if (submittingRef.current || submitting)
            return;
        for (let s = 0; s < STEPS.length; s++) {
            const err = validateStep(s);
            if (err) {
                setStep(s);
                setStepError(err);
                toast(err, "error");
                return;
            }
        }
        submittingRef.current = true;
        setStepError("");
        setSubmitting(true);
        const urlBranch = new URLSearchParams(window.location.search).get("branch") || undefined;
        try {
            const res = await fetch("/api/onboarding/submit", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    passcode: passcodeRequired ? passcode : undefined,
                    honeypot: form.honeypot,
                    referenceNo: form.referenceNo,
                    onboardingToken: inviteToken || undefined,
                    branch: urlBranch,
                    personal: form.personal,
                    family: form.family,
                    education: form.education,
                    identity: {
                        ...form.identity,
                        panNumber: (form.identity.panNumber || "").trim().toUpperCase(),
                        panDocKey: form.identity.panDocKey || "",
                    },
                    bank: { ...form.bank, ifsc: form.bank.ifsc.toUpperCase() },
                    previousEmployment: form.previousEmployment,
                    health: form.health,
                    profilePhotoKey: form.profilePhotoKey,
                    declarationAccepted: true,
                }),
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                toast(data.error || "Submission failed", "error");
                return;
            }
            try {
                localStorage.removeItem(draftKey);
            }
            catch {
                // Ignore storage errors
            }
            setSubmittedRef(data.referenceNo);
            toast("Onboarding form submitted successfully!", "success");
        }
        catch (err) {
            toast(err instanceof Error ? err.message : "Submission failed", "error");
        }
        finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }
    if (statusLoading) {
        return <BrandedLoader fullScreen label="Loading onboarding form..."/>;
    }
    if (statusError) {
        return (<div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
        <Card className="max-w-md w-full p-8 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto"/>
          <h1 className="text-xl font-bold">Unable to Load Onboarding Form</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{statusError}</p>
          <Button type="button" onClick={() => setStatusAttempt((n) => n + 1)}>
            Retry
          </Button>
        </Card>
      </div>);
    }
    if (!enabled) {
        return (<div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
        <Card className="max-w-md w-full p-8 text-center space-y-3">
          <Lock className="w-10 h-10 text-amber-500 mx-auto"/>
          <h1 className="text-xl font-bold">Onboarding is Currently Closed</h1>
          <p className="text-sm text-slate-500">
            {companyName} is not accepting new onboarding submissions right now.
          </p>
        </Card>
      </div>);
    }
    if (!inviteValid && !form.referenceNo && !lookupMode && !submittedRef) {
        return (<div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
        <Card className="max-w-md w-full p-8 text-center space-y-4">
          <div className="flex justify-center">
            <img src="/corporate-mart-logo-dark.png" alt="CorporateMart" className="h-7 w-auto object-contain dark:hidden"/>
            <img src="/corporate-mart-logo.png" alt="CorporateMart" className="h-7 w-auto object-contain hidden dark:block"/>
          </div>
          <Lock className="w-10 h-10 text-sky-600 mx-auto"/>
          <h1 className="text-xl font-bold">Email Invitation Required</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {inviteReason || "This onboarding form can only be opened using the personal link sent to your email by HR."}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => setLookupMode(true)}>
            <Edit3 className="w-3.5 h-3.5"/> Edit Existing Correction
          </Button>
        </Card>
      </div>);
    }
    if (passcodeRequired && !passcodeVerified) {
        return (<div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
        <Card className="max-w-md w-full p-6 space-y-4">
          <div className="text-center">
            <Lock className="w-8 h-8 text-indigo-600 mx-auto mb-2"/>
            <h1 className="text-lg font-bold">{companyName} Onboarding</h1>
            <p className="text-xs text-slate-500 mt-1">
              Enter the joining passcode shared by HR to continue.
            </p>
          </div>
          <form onSubmit={verifyPasscode} className="space-y-3">
            <Input type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} placeholder="Enter company joining passcode" required/>
            <Button type="submit" className="w-full" loading={verifyingPasscode}>
              {verifyingPasscode ? "Unlocking..." : "Unlock Onboarding Form"}
            </Button>
          </form>
        </Card>
      </div>);
    }
    if (submittedRef) {
        return (<div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
        <Card className="max-w-lg w-full p-8 text-center space-y-4">
          <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto"/>
          <h1 className="text-2xl font-bold">Submission Received!</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Thank you for submitting your onboarding details to{" "}
            <strong>{companyName}</strong>.
          </p>
          <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 p-4">
            <p className="text-xs uppercase font-semibold text-indigo-600">
              Your Reference Number
            </p>
            <p className="text-2xl font-mono font-bold tracking-wider mt-1">
              {submittedRef}
            </p>
          </div>
          <p className="text-xs text-slate-400">
            Save this reference number for your records. You may safely close this page now.
          </p>
        </Card>
      </div>);
    }
    return (<div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <img src="/corporate-mart-logo-dark.png" alt="CorporateMart" className="h-7 w-auto mb-1.5 object-contain dark:hidden"/>
            <img src="/corporate-mart-logo.png" alt="CorporateMart" className="h-7 w-auto mb-1.5 object-contain hidden dark:block"/>
            <h1 className="text-2xl font-bold tracking-tight">
              New Joiner Onboarding
            </h1>
            <p className="text-sm text-slate-500">
              Draft auto-saves in your browser. All sensitive IDs are encrypted.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setLookupMode((p) => !p)}>
            <Edit3 className="w-3.5 h-3.5"/>
            {lookupMode ? "New Submission" : "Edit Correction"}
          </Button>
        </div>

        {correctionRemarks && (<div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"/>
            <div>
              <p className="text-sm font-semibold">
                Correction Requested ({form.referenceNo})
              </p>
              <p className="text-xs mt-0.5">{correctionRemarks}</p>
            </div>
          </div>)}

        {lookupMode ? (<Card className="p-6">
            <h2 className="text-base font-bold mb-2">Load Submission for Correction</h2>
            <form onSubmit={handleLookup} className="space-y-4">
              <div>
                <Label required>Reference Number</Label>
                <Input value={lookupRef} onChange={(e) => setLookupRef(e.target.value)} placeholder="ONB-2026-XXXXXX" required/>
              </div>
              <div>
                <Label required>Personal Phone Number</Label>
                <Input value={lookupPhone} onChange={(e) => setLookupPhone(e.target.value)} required/>
              </div>
              <Button type="submit" loading={lookingUp}>
                {lookingUp ? "Loading..." : "Load My Submission"}
              </Button>
            </form>
          </Card>) : (<>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {STEPS.map((label, idx) => (<button key={label} type="button" onClick={() => goToStep(idx)} className={`text-left px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${idx === step
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : idx < step
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
                        : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300"}`}>
                  <span className="block text-[10px] opacity-80">Step {idx + 1}</span>
                  {label}
                </button>))}
            </div>

            <Card className="p-6">
              <form
                onSubmit={handleSubmit}
                onKeyDown={(e) => {
                    if (e.key === "Enter" && step < STEPS.length - 1 && e.target.tagName !== "TEXTAREA") {
                        e.preventDefault();
                        handleNext();
                    }
                }}
                className="space-y-5"
              >
                {stepError && (<div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0"/>
                    <span>{stepError}</span>
                  </div>)}
                <input type="text" value={form.honeypot} onChange={(e) => setForm((p) => ({ ...p, honeypot: e.target.value }))} className="hidden" tabIndex={-1} autoComplete="off"/>

                {step === 0 && (<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <FileUpload label="Passport Size Photo" required accept="image/jpeg,image/png" value={form.profilePhotoKey} onBusyChange={makeBusyHandler("profilePhoto")} onChange={(k) => setForm((p) => ({ ...p, profilePhotoKey: k }))}/>
                    </div>
                    <div className="sm:col-span-2">
                      <Label required>Full Name</Label>
                      <Input value={form.personal.fullName} onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: { ...p.personal, fullName: e.target.value },
                }))}/>
                    </div>
                    <div>
                      <Label required>Date of Birth</Label>
                      <Input type="date" min="1940-01-01" max={getTodayDate()} value={form.personal.dob} onChange={(e) => {
                    let val = e.target.value;
                    const parts = val.split("-");
                    if (parts[0] && parts[0].length > 4) {
                        parts[0] = parts[0].slice(0, 4);
                        val = parts.join("-");
                    }
                    setForm((p) => ({
                        ...p,
                        personal: { ...p.personal, dob: val },
                    }));
                }}/>
                    </div>
                    <div>
                      <Label required>Gender</Label>
                      <Select value={form.personal.gender} onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: {
                        ...p.personal,
                        gender: e.target.value,
                    },
                }))}>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </Select>
                    </div>
                    <div>
                      <Label required>Personal Phone</Label>
                      <Input value={form.personal.phone} maxLength={10} placeholder="10-digit mobile" onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: { ...p.personal, phone: e.target.value.replace(/\D/g, "") },
                }))}/>
                    </div>
                    <div>
                      <Label required>Personal Email</Label>
                      <Input
                        type="email"
                        value={form.personal.email}
                        readOnly={Boolean(invitedEmail)}
                        className={invitedEmail ? "bg-slate-100 dark:bg-slate-800/80 cursor-not-allowed" : ""}
                        onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: { ...p.personal, email: e.target.value },
                }))}/>
                    </div>
                    <div>
                      <Label required>Emergency Contact Name</Label>
                      <Input value={form.personal.emergencyContactName} onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: {
                        ...p.personal,
                        emergencyContactName: e.target.value,
                    },
                }))}/>
                    </div>
                    <div>
                      <Label required>Emergency Relationship</Label>
                      <Input value={form.personal.emergencyContactRelation} onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: {
                        ...p.personal,
                        emergencyContactRelation: e.target.value,
                    },
                }))}/>
                    </div>
                    <div>
                      <Label required>Emergency Contact Phone</Label>
                      <Input value={form.personal.emergencyContactPhone} maxLength={10} placeholder="10-digit phone" onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: {
                        ...p.personal,
                        emergencyContactPhone: e.target.value.replace(/\D/g, ""),
                    },
                }))}/>
                    </div>
                    <div className="sm:col-span-2">
                      <Label required>Current Address</Label>
                      <Textarea rows={2} value={form.personal.currentAddress} onChange={(e) => {
                    const val = e.target.value;
                    setForm((p) => ({
                        ...p,
                        personal: {
                            ...p.personal,
                            currentAddress: val,
                            permanentAddress: p.sameAsCurrent
                                ? val
                                : p.personal.permanentAddress,
                        },
                    }));
                }}/>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between mb-1.5">
                        <Label className="mb-0" required>
                          Permanent Address
                        </Label>
                        <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                          <input type="checkbox" checked={form.sameAsCurrent} onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((p) => ({
                        ...p,
                        sameAsCurrent: checked,
                        personal: {
                            ...p.personal,
                            permanentAddress: checked
                                ? p.personal.currentAddress
                                : p.personal.permanentAddress,
                        },
                    }));
                }}/>
                          Same as current
                        </label>
                      </div>
                      <Textarea rows={2} value={form.personal.permanentAddress} disabled={form.sameAsCurrent} onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: {
                        ...p.personal,
                        permanentAddress: e.target.value,
                    },
                }))}/>
                    </div>
                  </div>)}

                {step === 1 && (<div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label required>Father&apos;s Full Name</Label>
                        <Input value={form.family.fatherName} onChange={(e) => setForm((p) => ({
                    ...p,
                    family: { ...p.family, fatherName: e.target.value },
                }))}/>
                      </div>
                      <div>
                        <Label required>Father&apos;s Phone Number</Label>
                        <Input value={form.family.fatherPhone || ""} maxLength={10} placeholder="10-digit mobile number" onChange={(e) => setForm((p) => ({
                    ...p,
                    family: { ...p.family, fatherPhone: e.target.value.replace(/\D/g, "") },
                }))}/>
                      </div>
                    </div>
                    <div>
                      <Label required>Mother&apos;s Full Name</Label>
                      <Input value={form.family.motherName} onChange={(e) => setForm((p) => ({
                    ...p,
                    family: { ...p.family, motherName: e.target.value },
                }))}/>
                    </div>
                    <div>
                      <Label>Spouse Name (Optional)</Label>
                      <Input value={form.family.spouseName} onChange={(e) => setForm((p) => ({
                    ...p,
                    family: { ...p.family, spouseName: e.target.value },
                }))}/>
                    </div>
                  </div>)}

                {step === 2 && (<div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label required>Highest Qualification</Label>
                        <Input value={form.education.highestQualification} placeholder="e.g. B.Tech / MBA / B.Com" onChange={(e) => setForm((p) => ({
                    ...p,
                    education: { ...p.education, highestQualification: e.target.value },
                }))}/>
                      </div>
                      <div>
                        <Label required>College / University / Board</Label>
                        <Input value={form.education.institution} placeholder="Institution name" onChange={(e) => setForm((p) => ({
                    ...p,
                    education: { ...p.education, institution: e.target.value },
                }))}/>
                      </div>
                      <div>
                        <Label>Year of Passing</Label>
                        <Input value={form.education.passingYear} placeholder="e.g. 2023" maxLength={4} onChange={(e) => setForm((p) => ({
                    ...p,
                    education: { ...p.education, passingYear: e.target.value.replace(/\D/g, "") },
                }))}/>
                      </div>
                      <div>
                        <Label>Percentage / CGPA</Label>
                        <Input value={form.education.percentage} placeholder="e.g. 78% or 8.2 CGPA" onChange={(e) => setForm((p) => ({
                    ...p,
                    education: { ...p.education, percentage: e.target.value },
                }))}/>
                      </div>
                    </div>
                    <FileUpload label="Qualification / Degree Certificate (Optional)" value={form.education.certificateKey} onBusyChange={makeBusyHandler("certificate")} onChange={(k) => setForm((p) => ({
                    ...p,
                    education: { ...p.education, certificateKey: k },
                }))}/>
                  </div>)}

                {step === 3 && (<div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label required>Aadhaar Number</Label>
                        <Input value={form.identity.aadhaarNumber} maxLength={12} onChange={(e) => setForm((p) => ({
                    ...p,
                    identity: {
                        ...p.identity,
                        aadhaarNumber: e.target.value.replace(/\D/g, ""),
                    },
                }))}/>
                      </div>
                      <div>
                        <Label>PAN Number (Optional)</Label>
                        <Input value={form.identity.panNumber} maxLength={10} onChange={(e) => setForm((p) => ({
                    ...p,
                    identity: {
                        ...p.identity,
                        panNumber: e.target.value.toUpperCase(),
                    },
                }))}/>
                      </div>
                    </div>
                    <FileUpload label="Aadhaar Document" required value={form.identity.aadhaarFrontKey} onBusyChange={makeBusyHandler("aadhaar")} onChange={(k) => setForm((p) => ({
                    ...p,
                    identity: { ...p.identity, aadhaarFrontKey: k },
                }))}/>
                    <FileUpload label="PAN Document (Optional)" value={form.identity.panDocKey} onBusyChange={makeBusyHandler("panDoc")} onChange={(k) => setForm((p) => ({
                    ...p,
                    identity: { ...p.identity, panDocKey: k },
                }))}/>
                  </div>)}

                {step === 4 && (<div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label required>Account Holder Name</Label>
                        <Input value={form.bank.holderName} onChange={(e) => setForm((p) => ({
                    ...p,
                    bank: { ...p.bank, holderName: e.target.value },
                }))}/>
                      </div>
                      <div>
                        <Label required>Bank Name</Label>
                        <Input value={form.bank.bankName} onChange={(e) => setForm((p) => ({
                    ...p,
                    bank: { ...p.bank, bankName: e.target.value },
                }))}/>
                      </div>
                      <div>
                        <Label required>Account Number</Label>
                        <Input value={form.bank.accountNumber} onChange={(e) => setForm((p) => ({
                    ...p,
                    bank: {
                        ...p.bank,
                        accountNumber: e.target.value.replace(/\D/g, ""),
                    },
                }))}/>
                      </div>
                      <div>
                        <Label required>Confirm Account Number</Label>
                        <Input value={form.bank.confirmAccountNumber} onChange={(e) => setForm((p) => ({
                    ...p,
                    bank: {
                        ...p.bank,
                        confirmAccountNumber: e.target.value.replace(/\D/g, ""),
                    },
                }))}/>
                      </div>
                      <div>
                        <Label required>IFSC Code</Label>
                        <Input value={form.bank.ifsc} maxLength={11} onChange={(e) => setForm((p) => ({
                    ...p,
                    bank: { ...p.bank, ifsc: e.target.value.toUpperCase() },
                }))}/>
                      </div>
                      <div>
                        <Label required>Branch</Label>
                        <Input value={form.bank.branch} onChange={(e) => setForm((p) => ({
                    ...p,
                    bank: { ...p.bank, branch: e.target.value },
                }))}/>
                      </div>
                    </div>
                    <FileUpload label="Bank Account Proof PDF (Passbook / Statement)" accept="application/pdf" required value={form.bank.chequeKey} onBusyChange={makeBusyHandler("cheque")} onChange={(k) => setForm((p) => ({ ...p, bank: { ...p.bank, chequeKey: k } }))}/>
                    <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        PF Details
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label>UAN No. (Universal Account Number)</Label>
                          <Input
                            value={form.previousEmployment.uan || ""}
                            maxLength={12}
                            placeholder="12-digit UAN (if applicable)"
                            onChange={(e) => setForm((p) => ({
                                ...p,
                                previousEmployment: {
                                    ...p.previousEmployment,
                                    uan: e.target.value.replace(/\D/g, ""),
                                },
                            }))}
                          />
                        </div>
                      </div>
                    </div>
                  </div>)}

                {step === 5 && (<div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label>Last Company</Label>
                        <Input value={form.previousEmployment.lastCompany} onChange={(e) => setForm((p) => ({
                    ...p,
                    previousEmployment: {
                        ...p.previousEmployment,
                        lastCompany: e.target.value,
                    },
                }))}/>
                      </div>
                      <div>
                        <Label>Last Designation</Label>
                        <Input value={form.previousEmployment.designation || ""} onChange={(e) => setForm((p) => ({
                    ...p,
                    previousEmployment: {
                        ...p.previousEmployment,
                        designation: e.target.value,
                    },
                }))}/>
                      </div>
                      <div className="sm:col-span-2">
                        <Label>Last Drawn Salary (Monthly / CTC)</Label>
                        <Input value={form.previousEmployment.lastSalary || ""} placeholder="e.g. ₹45,000 / month" onChange={(e) => setForm((p) => ({
                    ...p,
                    previousEmployment: {
                        ...p.previousEmployment,
                        lastSalary: e.target.value,
                    },
                }))}/>
                      </div>
                    </div>
                    <FileUpload label="Last Salary Slip" value={form.previousEmployment.lastSlipKey} onBusyChange={makeBusyHandler("lastSlip")} onChange={(k) => setForm((p) => ({
                    ...p,
                    previousEmployment: {
                        ...p.previousEmployment,
                        lastSlipKey: k,
                    },
                }))}/>
                    <FileUpload label="Joining Letter of Last Company" value={form.previousEmployment.joiningLetterKey} onBusyChange={makeBusyHandler("joiningLetter")} onChange={(k) => setForm((p) => ({
                    ...p,
                    previousEmployment: {
                        ...p.previousEmployment,
                        joiningLetterKey: k,
                    },
                }))}/>
                  </div>)}

                {step === 6 && (<div className="space-y-5">
                    <div className="space-y-3">
                      <Label required>Health & Medical Status</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer ${form.health.status === "FIT" ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30" : "border-slate-200 dark:border-slate-800"}`}>
                          <input type="radio" name="healthStatus" checked={form.health.status === "FIT"} onChange={() => setForm((p) => ({ ...p, health: { ...p.health, status: "FIT" } }))}/>
                          <span className="text-sm font-medium">Medically Fit (No disease / health concern)</span>
                        </label>
                        <label className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer ${form.health.status === "HAS_CONCERN" ? "border-amber-500 bg-amber-50/50 dark:bg-amber-950/30" : "border-slate-200 dark:border-slate-800"}`}>
                          <input type="radio" name="healthStatus" checked={form.health.status === "HAS_CONCERN"} onChange={() => setForm((p) => ({ ...p, health: { ...p.health, status: "HAS_CONCERN" } }))}/>
                          <span className="text-sm font-medium">Have a Disease / Health Concern</span>
                        </label>
                      </div>
                      <div>
                        <Label required={form.health.status === "HAS_CONCERN"}>
                          Health Details {form.health.status === "HAS_CONCERN" ? "(Please describe)" : "(Optional note)"}
                        </Label>
                        <Textarea rows={3} value={form.health.description} placeholder={form.health.status === "HAS_CONCERN" ? "Please describe any medical condition, allergy, or ongoing treatment..." : "Optional: any note or 'Fit'"} onChange={(e) => setForm((p) => ({ ...p, health: { ...p.health, description: e.target.value } }))}/>
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 border border-slate-200 dark:border-slate-700">
                      <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                        <input type="checkbox" className="mt-1" checked={form.declarationAccepted} onChange={(e) => setForm((p) => ({
                    ...p,
                    declarationAccepted: e.target.checked,
                }))}/>
                        <span>
                          I hereby declare that all submitted details and documents are true and accurate to the best of my knowledge.
                        </span>
                      </label>
                    </div>
                  </div>)}

                <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                  <Button type="button" variant="outline" onClick={() => {
                    setStepError("");
                    setStep((s) => Math.max(0, s - 1));
                }} disabled={step === 0}>
                    <ChevronLeft className="w-4 h-4"/> Previous
                  </Button>
                  {step < STEPS.length - 1 ? (<Button type="button" onClick={handleNext} disabled={anyUploadBusy}>
                      {anyUploadBusy ? "Uploading..." : <>Next <ChevronRight className="w-4 h-4"/></>}
                    </Button>) : (<Button type="submit" loading={submitting} disabled={anyUploadBusy}>
                      {anyUploadBusy ? "Uploading..." : submitting ? "Submitting..." : "Submit Onboarding Form"}
                    </Button>)}
                </div>
              </form>
            </Card>
          </>)}
      </div>
      <ConfirmModal
        open={Boolean(pendingLookupData)}
        onClose={() => setPendingLookupData(null)}
        onConfirm={() => pendingLookupData && applyLookupSubmission(pendingLookupData)}
        title="Overwrite Current Draft?"
        message="Loading your existing submission for correction will replace the unsaved form details currently entered in your browser. Continue?"
        confirmLabel="Load & Overwrite"
        variant="danger"
      />
    </div>);
}
