import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, Lock, Edit3, AlertTriangle, PenTool, } from "lucide-react";
import { Button, Card, Input, Label, Select, Textarea, } from "../components/ui/primitives";
import { FileUpload } from "../components/ui/file-upload";
import { useToast } from "../components/providers";
const DRAFT_KEY = "corporatemart_onboarding_draft_v2";
const STEPS = ["Personal", "Family", "Education", "Identity", "Bank", "Employment", "Health & Submit"];
const INITIAL_STATE = {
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
        bloodGroup: "O+",
        maritalStatus: "Single",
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
    declarationAccepted: false,
};
export default function JoinPage() {
    const { toast } = useToast();
    const [statusLoading, setStatusLoading] = useState(true);
    const [enabled, setEnabled] = useState(true);
    const [passcodeRequired, setPasscodeRequired] = useState(false);
    const [passcodeVerified, setPasscodeVerified] = useState(false);
    const [passcode, setPasscode] = useState("");
    const [companyName, setCompanyName] = useState("Company");
    const [step, setStep] = useState(0);
    const [form, setForm] = useState(INITIAL_STATE);
    const [submitting, setSubmitting] = useState(false);
    const [submittedRef, setSubmittedRef] = useState("");
    const [correctionRemarks, setCorrectionRemarks] = useState("");
    const [lookupMode, setLookupMode] = useState(false);
    const [lookupRef, setLookupRef] = useState("");
    const [lookupPhone, setLookupPhone] = useState("");
    const canvasRef = useRef(null);
    const drawingRef = useRef(false);
    useEffect(() => {
        fetch("/api/onboarding/status")
            .then((r) => r.json())
            .then((d) => {
            setEnabled(d.enabled ?? true);
            setPasscodeRequired(Boolean(d.passcodeRequired));
            setPasscodeVerified(!d.passcodeRequired);
            setCompanyName(d.companyName || "Company");
        })
            .finally(() => setStatusLoading(false));
        const saved = localStorage.getItem(DRAFT_KEY);
        if (saved) {
            try {
                setForm((prev) => ({ ...prev, ...JSON.parse(saved) }));
            }
            catch {
                // Ignore
            }
        }
    }, []);
    useEffect(() => {
        if (!submittedRef) {
            localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
        }
    }, [form, submittedRef]);
    async function verifyPasscode(e) {
        e.preventDefault();
        const res = await fetch("/api/onboarding/verify-passcode", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ passcode }),
        });
        const data = await res.json();
        if (!res.ok) {
            toast(data.error || "Invalid passcode", "error");
            return;
        }
        setPasscodeVerified(true);
    }
    async function handleLookup(e) {
        e.preventDefault();
        const res = await fetch("/api/onboarding/lookup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ referenceNo: lookupRef, phone: lookupPhone }),
        });
        const data = await res.json();
        if (!res.ok) {
            toast(data.error || "Submission not found", "error");
            return;
        }
        setForm((prev) => ({
            ...prev,
            ...data.submission,
            sameAsCurrent: data.submission.personal.currentAddress ===
                data.submission.personal.permanentAddress,
            declarationAccepted: false,
        }));
        setCorrectionRemarks(data.submission.remarks || "");
        setLookupMode(false);
        setStep(0);
        toast("Submission loaded for correction", "info");
    }
    function validateStep(currentStep) {
        if (currentStep === 0) {
            const p = form.personal;
            if (!p.fullName.trim() || !p.dob || !p.email.trim())
                return "Please fill full name, DOB, and email.";
            if (!/^[6-9]\d{9}$/.test(p.phone))
                return "Enter a valid 10-digit Indian mobile number.";
            if (!p.emergencyContactName || !/^\d{10}$/.test(p.emergencyContactPhone))
                return "Enter valid emergency contact details (10-digit phone).";
            if (!p.currentAddress.trim() || !p.permanentAddress.trim())
                return "Both current and permanent addresses are required.";
        }
        if (currentStep === 1) {
            if (!form.family.fatherName.trim() || !form.family.motherName.trim())
                return "Father's and Mother's names are required.";
        }
        if (currentStep === 2) {
            if (!/^\d{12}$/.test(form.identity.aadhaarNumber))
                return "Aadhaar must be exactly 12 digits.";
            if (!form.identity.aadhaarFrontKey)
                return "Please upload Aadhaar front document.";
            if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(form.identity.panNumber.toUpperCase()))
                return "PAN must match format ABCDE1234F.";
            if (!form.identity.panDocKey)
                return "Please upload PAN document.";
        }
        if (currentStep === 3) {
            if (!form.bank.holderName || !form.bank.bankName || !form.bank.branch)
                return "Please fill bank holder name, bank name, and branch.";
            if (!/^\d{9,18}$/.test(form.bank.accountNumber))
                return "Account number must be 9-18 digits.";
            if (form.bank.accountNumber !== form.bank.confirmAccountNumber)
                return "Account numbers do not match.";
            if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(form.bank.ifsc.toUpperCase()))
                return "Invalid IFSC code (e.g. HDFC0001234).";
            if (!form.bank.chequeKey)
                return "Please upload bank account proof PDF (passbook or statement).";
        }
        if (currentStep === 4) {
            if (!form.previousEmployment.highestQualification.trim())
                return "Highest qualification is required.";
            if (!form.previousEmployment.certificateKey)
                return "Please upload qualification certificate.";
        }
        return null;
    }
    function handleNext() {
        setStep((s) => Math.min(STEPS.length - 1, s + 1));
    }
    async function handleSubmit(e) {
        e.preventDefault();
        if (!form.declarationAccepted) {
            toast("Please accept the declaration", "error");
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch("/api/onboarding/submit", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    passcode: passcodeRequired ? passcode : undefined,
                    honeypot: form.honeypot,
                    referenceNo: form.referenceNo,
                    personal: form.personal,
                    family: form.family,
                    education: form.education,
                    identity: { ...form.identity, panNumber: form.identity.panNumber.toUpperCase() },
                    bank: { ...form.bank, ifsc: form.bank.ifsc.toUpperCase() },
                    previousEmployment: form.previousEmployment,
                    health: form.health,
                    declarationAccepted: true,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                toast(data.error || "Submission failed", "error");
                return;
            }
            localStorage.removeItem(DRAFT_KEY);
            setSubmittedRef(data.referenceNo);
            toast("Onboarding form submitted successfully!", "success");
        }
        finally {
            setSubmitting(false);
        }
    }
    function startDraw(e) {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        const ctx = canvas.getContext("2d");
        if (!ctx)
            return;
        drawingRef.current = true;
        const rect = canvas.getBoundingClientRect();
        ctx.beginPath();
        ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    }
    function moveDraw(e) {
        if (!drawingRef.current || !canvasRef.current)
            return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx)
            return;
        const rect = canvas.getBoundingClientRect();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#1e293b";
        ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
        ctx.stroke();
    }
    function endDraw() {
        if (!drawingRef.current || !canvasRef.current)
            return;
        drawingRef.current = false;
        setForm((p) => ({
            ...p,
            signatureType: "DRAWN",
            signatureValue: canvasRef.current.toDataURL("image/png"),
        }));
    }
    if (statusLoading) {
        return (<div className="min-h-screen flex items-center justify-center">
        <p className="text-sm text-slate-500">Loading onboarding portal...</p>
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
            <Button type="submit" className="w-full">
              Unlock Onboarding Form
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
              <Button type="submit">Load My Submission</Button>
            </form>
          </Card>) : (<>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {STEPS.map((label, idx) => (<button key={label} type="button" onClick={() => setStep(idx)} className={`text-left px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${idx === step
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : idx < step
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
                        : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300"}`}>
                  <span className="block text-[10px] opacity-80">Step {idx + 1}</span>
                  {label}
                </button>))}
            </div>

            <Card className="p-6">
              <form onSubmit={handleSubmit} className="space-y-5">
                <input type="text" value={form.honeypot} onChange={(e) => setForm((p) => ({ ...p, honeypot: e.target.value }))} className="hidden" tabIndex={-1} autoComplete="off"/>

                {step === 0 && (<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <Label required>Full Name</Label>
                      <Input value={form.personal.fullName} onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: { ...p.personal, fullName: e.target.value },
                }))}/>
                    </div>
                    <div>
                      <Label required>Date of Birth</Label>
                      <Input type="date" value={form.personal.dob} onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: { ...p.personal, dob: e.target.value },
                }))}/>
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
                      <Input value={form.personal.phone} maxLength={10} onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: { ...p.personal, phone: e.target.value },
                }))}/>
                    </div>
                    <div>
                      <Label required>Personal Email</Label>
                      <Input type="email" value={form.personal.email} onChange={(e) => setForm((p) => ({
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
                      <Input value={form.personal.emergencyContactPhone} maxLength={10} onChange={(e) => setForm((p) => ({
                    ...p,
                    personal: {
                        ...p.personal,
                        emergencyContactPhone: e.target.value,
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
                    <FileUpload label="Qualification / Degree Certificate" required value={form.education.certificateKey} onChange={(k) => setForm((p) => ({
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
                        <Label required>PAN Number</Label>
                        <Input value={form.identity.panNumber} maxLength={10} onChange={(e) => setForm((p) => ({
                    ...p,
                    identity: {
                        ...p.identity,
                        panNumber: e.target.value.toUpperCase(),
                    },
                }))}/>
                      </div>
                    </div>
                    <FileUpload label="Aadhaar Front" required value={form.identity.aadhaarFrontKey} onChange={(k) => setForm((p) => ({
                    ...p,
                    identity: { ...p.identity, aadhaarFrontKey: k },
                }))}/>
                    <FileUpload label="PAN Document" required value={form.identity.panDocKey} onChange={(k) => setForm((p) => ({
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
                    <FileUpload label="Bank Account Proof PDF (Passbook / Statement)" accept="application/pdf" required value={form.bank.chequeKey} onChange={(k) => setForm((p) => ({ ...p, bank: { ...p.bank, chequeKey: k } }))}/>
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
                    <FileUpload label="Last Salary Slip" value={form.previousEmployment.lastSlipKey} onChange={(k) => setForm((p) => ({
                    ...p,
                    previousEmployment: {
                        ...p.previousEmployment,
                        lastSlipKey: k,
                    },
                }))}/>
                    <FileUpload label="Joining Letter of Last Company" value={form.previousEmployment.joiningLetterKey} onChange={(k) => setForm((p) => ({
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
                  <Button type="button" variant="outline" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
                    <ChevronLeft className="w-4 h-4"/> Previous
                  </Button>
                  {step < STEPS.length - 1 ? (<Button type="button" onClick={handleNext}>
                      Next <ChevronRight className="w-4 h-4"/>
                    </Button>) : (<Button type="submit" disabled={submitting}>
                      {submitting ? "Submitting..." : "Submit Onboarding Form"}
                    </Button>)}
                </div>
              </form>
            </Card>
          </>)}
      </div>
    </div>);
}
