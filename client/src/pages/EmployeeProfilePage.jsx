import React, { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Edit3, ExternalLink, Eye, KeyRound, UserX } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, StatusBadge, Textarea, } from "../components/ui/primitives";
import { FileUpload } from "../components/ui/file-upload";
import { useToast } from "../components/providers";
import { formatINR, getTodayDate } from "../lib/utils";
export default function EmployeeProfilePage() {
    const { id } = useParams();
    const location = useLocation();
    const qc = useQueryClient();
    const { toast } = useToast();
    const [revealed, setRevealed] = useState({});
    const [confirmAction, setConfirmAction] = useState(null);
    const [issuedCreds, setIssuedCreds] = useState(() => location.state?.issuedPortalCreds || null);
    const [issuingLogin, setIssuingLogin] = useState(false);
    const [exitOpen, setExitOpen] = useState(false);
    const [resignationDate, setResignationDate] = useState(getTodayDate());
    const [lastWorkingDay, setLastWorkingDay] = useState(getTodayDate());
    const [settlementAmount, setSettlementAmount] = useState(0);
    const [exitRemarks, setExitRemarks] = useState("");
    const [salOpen, setSalOpen] = useState(false);
    const [savingSal, setSavingSal] = useState(false);
    const [sBasic, setSBasic] = useState(0);
    const [sHra, setSHra] = useState(0);
    const [sDa, setSDa] = useState(0);
    const [sAllowances, setSAllowances] = useState(0);
    const [sIncentive, setSIncentive] = useState(0);
    const [sWeeklyIncentive, setSWeeklyIncentive] = useState(0);
    const [sPf, setSPf] = useState(1800);
    const [sEsi, setSEsi] = useState(0);
    const [sPt, setSPt] = useState(200);
    const [sTds, setSTds] = useState(0);
    const [docsOpen, setDocsOpen] = useState(false);
    const [docEdits, setDocEdits] = useState({});
    const [savingDocs, setSavingDocs] = useState(false);
    const { data, isLoading } = useQuery({
        queryKey: ["employee-detail", id],
        queryFn: () => fetch(`/api/employees/${id}`, { credentials: "include" }).then((r) => r.json()),
    });
    async function reveal(field) {
        const res = await fetch(`/api/employees/${id}/reveal`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ field }),
        });
        const d = await res.json();
        if (res.ok) {
            setRevealed((p) => ({ ...p, [field]: d.value }));
            toast(`Revealed ${field} (audit logged)`, "info");
        }
    }
    async function handleExit(e) {
        e.preventDefault();
        const res = await fetch(`/api/employees/${id}/exit`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                resignationDate,
                lastWorkingDay,
                settlementAmountRupees: Number(settlementAmount),
                exitRemarks,
            }),
        });
        const d = await res.json();
        if (!res.ok) {
            toast(d.error || "Exit failed", "error");
            return;
        }
        toast("Employee marked EXITED", "success");
        setExitOpen(false);
        qc.invalidateQueries({ queryKey: ["employee-detail", id] });
    }
    async function openSlipFile(item, download = false) {
        try {
            const res = await fetch(`/api/slips/${item._id}/download${download ? "" : "?view=1"}`, {
                credentials: "include",
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                toast(err.error || "Failed to load salary slip", "error");
                return;
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            if (download) {
                const a = document.createElement("a");
                a.href = url;
                a.download = `Payslip-${item.employeeCode || emp?.employeeCode}-${item.month}.pdf`;
                document.body.appendChild(a);
                a.click();
                a.remove();
            }
            else {
                window.open(url, "_blank", "noopener,noreferrer");
            }
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
        }
        catch {
            toast("Unable to open salary slip PDF", "error");
        }
    }
    async function openDocFile(key, fallbackUrl, label) {
        const target = key ? `/api/files/${encodeURIComponent(key)}` : fallbackUrl;
        if (!target) {
            toast(`${label} is not uploaded`, "error");
            return;
        }
        try {
            const res = await fetch(target, { credentials: "include" });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                toast(err.error || `${label} file not found in storage`, "error");
                return;
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            window.open(url, "_blank", "noopener,noreferrer");
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
        }
        catch {
            toast(`Unable to open ${label}`, "error");
        }
    }
    if (isLoading)
        return <BrandedLoader label="Loading employee profile..."/>;
    const emp = data?.employee;
    const sal = data?.salaryStructure;
    const slips = data?.payrollHistory || [];
    const urls = data?.docUrls || {};
    const keys = data?.docKeys || {};
    function openEditSalary() {
        const toR = (p) => Math.round((Number(p) || 0) / 100);
        setSBasic(toR(sal?.basicPaise));
        setSHra(toR(sal?.hraPaise));
        setSDa(toR(sal?.daPaise));
        setSAllowances(toR(sal?.allowancesPaise));
        setSIncentive(toR(sal?.incentivePaise));
        setSWeeklyIncentive(toR(sal?.weeklyIncentivePaise));
        setSPf(toR(sal?.pfPaise ?? 180000));
        setSEsi(toR(sal?.esiPaise));
        setSPt(toR(sal?.ptPaise ?? 20000));
        setSTds(toR(sal?.tdsPaise));
        setSalOpen(true);
    }
    function openEditDocs() {
        setDocEdits({
            aadhaar: keys.aadhaar || "",
            panDoc: keys.panDoc || "",
            cheque: keys.cheque || "",
            certificate: keys.certificate || "",
            lastSlip: keys.lastSlip || "",
            joiningLetter: keys.joiningLetter || "",
            experienceLetter: keys.experienceLetter || "",
        });
        setDocsOpen(true);
    }
    function handleSaveDocs(e) {
        e.preventDefault();
        setConfirmAction({ type: "SAVE_DOCS" });
    }
    async function executeSaveDocs() {
        setSavingDocs(true);
        try {
            const res = await fetch(`/api/employees/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ docKeys: docEdits }),
            });
            const d = await res.json();
            if (!res.ok) {
                toast(d.error || "Failed to update documents", "error");
                return;
            }
            toast("Employee documents updated!", "success");
            setConfirmAction(null);
            setDocsOpen(false);
            qc.invalidateQueries({ queryKey: ["employee-detail", id] });
            qc.invalidateQueries({ queryKey: ["employees"] });
        }
        finally {
            setSavingDocs(false);
        }
    }
    function handleSaveSalary(e) {
        e.preventDefault();
        const gross = Number(sBasic) + Number(sHra) + Number(sDa) + Number(sAllowances) + Number(sIncentive);
        if (gross <= 0 && Number(sWeeklyIncentive) <= 0) {
            toast("Total gross salary must be greater than ₹0", "error");
            return;
        }
        setConfirmAction({ type: "SAVE_SALARY", gross });
    }
    async function executeSaveSalary() {
        const gross = Number(sBasic) + Number(sHra) + Number(sDa) + Number(sAllowances) + Number(sIncentive);
        setSavingSal(true);
        try {
            const res = await fetch(`/api/employees/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    salary: {
                        monthlyGrossRupees: gross,
                        basicRupees: Number(sBasic),
                        hraRupees: Number(sHra),
                        daRupees: Number(sDa),
                        allowancesRupees: Number(sAllowances),
                        incentiveRupees: Number(sIncentive),
                        weeklyIncentiveRupees: Number(sWeeklyIncentive),
                        pfRupees: Number(sPf),
                        esiRupees: Number(sEsi),
                        ptRupees: Number(sPt),
                        tdsRupees: Number(sTds),
                    },
                }),
            });
            const d = await res.json();
            if (!res.ok) {
                toast(d.error || "Failed to update salary structure", "error");
                return;
            }
            toast("Personal salary structure saved!", "success");
            setConfirmAction(null);
            setSalOpen(false);
            qc.invalidateQueries({ queryKey: ["employee-detail", id] });
            qc.invalidateQueries({ queryKey: ["employees"] });
        }
        finally {
            setSavingSal(false);
        }
    }
        if (emp.status === "ACTIVE") {
            // keep normal render flow
        }
    const computedSalGross = Number(sBasic) + Number(sHra) + Number(sDa) + Number(sAllowances) + Number(sIncentive);
    const computedSalDed = Number(sPf) + Number(sEsi) + Number(sPt) + Number(sTds);
    async function executeIssueLogin() {
        setIssuingLogin(true);
        try {
            const res = await fetch(`/api/employees/${id}/portal-login`, {
                method: "POST",
                credentials: "include",
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast(d.error || "Failed to issue portal login", "error");
                return;
            }
            setIssuedCreds({ email: d.email, tempPassword: d.tempPassword });
            setConfirmAction(null);
            toast("Employee portal login issued & emailed!", "success");
            qc.invalidateQueries({ queryKey: ["employee-detail", id] });
            qc.invalidateQueries({ queryKey: ["dev-emails"] });
        }
        finally {
            setIssuingLogin(false);
        }
    }
    if (!emp)
        return <p className="text-slate-500">Employee not found.</p>;
    return (<div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/employees">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4"/> Back to Employees
          </Button>
        </Link>

        {emp.status === "ACTIVE" && (<div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirmAction({ type: "ISSUE_LOGIN" })}>
              <KeyRound className="w-4 h-4 text-sky-600"/> {data?.portalUser ? "Reset Portal Login" : "Create Portal Login"}
            </Button>
            <Button variant="danger" size="sm" onClick={() => setExitOpen(true)}>
              <UserX className="w-4 h-4"/> Process Exit / F&amp;F
            </Button>
          </div>)}
      </div>

      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          {data?.docUrls?.profilePhoto ? (
            <div className="w-24 h-32 rounded-2xl border-2 border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-900">
              <img
                src={data.docUrls.profilePhoto}
                alt={emp.personal.fullName}
                className="w-full h-full object-cover object-top"
              />
            </div>
          ) : (
            <div className="w-24 h-32 rounded-2xl bg-sky-500/10 border-2 border-sky-500/20 flex items-center justify-center text-sky-600 dark:text-sky-400 font-bold text-3xl shrink-0">
              {emp.personal.fullName?.charAt(0)?.toUpperCase() || "E"}
            </div>
          )}
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight">{emp.personal.fullName}</h1>
              <StatusBadge status={emp.status}/>
            </div>
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {emp.employment.designation} &middot; {emp.employment.department}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>Emp ID: <strong className="font-mono text-slate-700 dark:text-slate-200">{emp.employeeCode}</strong></span>
              <span>Joined: <strong className="text-slate-700 dark:text-slate-200">{emp.employment.dateOfJoining}</strong></span>
              <span>Type: <strong className="text-slate-700 dark:text-slate-200">{emp.employment.employmentType?.replace(/_/g, " ") || "-"}</strong></span>
            </div>
          </div>
        </div>
      </Card>

      {issuedCreds && (<div className="rounded-xl border border-sky-200 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 text-sky-900 dark:text-sky-200">
          <div>
            <strong>Employee Portal Credentials:</strong> Email <code className="font-mono font-bold">{issuedCreds.email}</code> · Temporary Password <code className="font-mono font-bold">{issuedCreds.tempPassword}</code>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => {
            navigator.clipboard.writeText(`Portal: ${window.location.origin}/login\nEmail: ${issuedCreds.email}\nPassword: ${issuedCreds.tempPassword}`);
            toast("Login credentials copied!", "success");
        }}>
            Copy Credentials
          </Button>
        </div>)}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-4 sm:p-5 space-y-5 lg:col-span-2 min-w-0">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Personal &amp; Contact Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-400">Full Name</p>
                <p className="font-medium">{emp.personal.fullName || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Email</p>
                <p className="font-medium break-all">{emp.personal.email || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Phone</p>
                <p className="font-medium">{emp.personal.phone || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Date of Birth</p>
                <p className="font-medium">{emp.personal.dob || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Gender</p>
                <p className="font-medium">{emp.personal.gender || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Emergency Contact</p>
                <p className="font-medium">
                  {emp.personal.emergencyContactName
                    ? `${emp.personal.emergencyContactName}${emp.personal.emergencyContactRelation ? ` (${emp.personal.emergencyContactRelation})` : ""}`
                    : "-"}
                </p>
                {emp.personal.emergencyContactPhone && (
                  <p className="text-xs text-slate-500">{emp.personal.emergencyContactPhone}</p>
                )}
              </div>
              <div className="col-span-2 sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <p className="text-xs text-slate-400">Current Address</p>
                  <p className="font-medium">{emp.personal.currentAddress || "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Permanent Address</p>
                  <p className="font-medium">{emp.personal.permanentAddress || "-"}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Employment, Family &amp; Education
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-400">Department &amp; Role</p>
                <p className="font-medium">{emp.employment.department} · {emp.employment.designation}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Employment Type</p>
                <p className="font-medium">{emp.employment.employmentType?.replace(/_/g, " ") || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Reporting Manager</p>
                <p className="font-medium">{emp.employment.reportingManager || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Father&apos;s Name</p>
                <p className="font-medium">{emp.family?.fatherName || "-"}</p>
                {emp.family?.fatherPhone && (
                  <p className="text-xs text-slate-500">{emp.family.fatherPhone}</p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-400">Mother&apos;s Name</p>
                <p className="font-medium">{emp.family?.motherName || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Spouse Name</p>
                <p className="font-medium">{emp.family?.spouseName || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Qualification</p>
                <p className="font-medium">{emp.education?.highestQualification || emp.documents?.highestQualification || "-"}</p>
                {emp.education?.institution && (
                  <p className="text-xs text-slate-500">{emp.education.institution}{emp.education.passingYear ? ` (${emp.education.passingYear})` : ""}</p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-400">Health Status</p>
                <p className="font-medium">{emp.health?.status === "HAS_CONCERN" ? "Has Concern" : "Fit"}</p>
                {emp.health?.description && (
                  <p className="text-xs text-slate-500">{emp.health.description}</p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-400">UAN / Last Salary</p>
                <p className="font-medium">
                  {emp.documents?.uan || "-"}
                  {emp.documents?.lastSalary ? ` · ${emp.documents.lastSalary}` : ""}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Identity &amp; Bank Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-400">Aadhaar</p>
                <p className="font-mono font-medium">
                  {revealed.aadhaar || emp.identity.aadhaarMasked || "-"}
                </p>
                {!revealed.aadhaar && emp.identity.aadhaarMasked && (<button onClick={() => reveal("aadhaar")} className="text-xs text-indigo-600 hover:underline flex items-center gap-1">
                    <Eye className="w-3 h-3"/> Reveal
                  </button>)}
              </div>
              <div>
                <p className="text-xs text-slate-400">PAN</p>
                <p className="font-mono font-medium">
                  {revealed.pan || emp.identity.panMasked || "-"}
                </p>
                {!revealed.pan && emp.identity.panMasked && (<button onClick={() => reveal("pan")} className="text-xs text-indigo-600 hover:underline flex items-center gap-1">
                    <Eye className="w-3 h-3"/> Reveal
                  </button>)}
              </div>
              <div>
                <p className="text-xs text-slate-400">Account Holder</p>
                <p className="font-medium">{emp.bank?.holderName || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Bank ({emp.bank?.bankName || "-"})</p>
                <p className="font-mono font-medium">
                  {revealed.account || emp.bank?.accountMasked || "-"}
                </p>
                {!revealed.account && emp.bank?.accountMasked && (<button onClick={() => reveal("account")} className="text-xs text-indigo-600 hover:underline flex items-center gap-1">
                    <Eye className="w-3 h-3"/> Reveal
                  </button>)}
              </div>
              <div>
                <p className="text-xs text-slate-400">IFSC Code</p>
                <p className="font-mono font-medium">{emp.bank?.ifsc || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Branch</p>
                <p className="font-medium">{emp.bank?.branch || "-"}</p>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold uppercase text-slate-400">
                Uploaded Documents (Click to Open)
              </p>
              <Button size="sm" variant="outline" onClick={openEditDocs}>
                Update Docs
              </Button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              {[
            ["Aadhaar Document", keys.aadhaar || emp.identity?.aadhaarFrontKey || emp.identity?.aadhaarBackKey, urls.aadhaar],
            ["PAN Document", keys.panDoc || emp.identity?.panDocKey, urls.panDoc],
            ["Bank Account Proof PDF", keys.cheque || emp.bank?.chequeKey, urls.cheque],
            ["Last Salary Slip", keys.lastSlip || emp.documents?.lastSlipKey, urls.lastSlip],
            ["Joining Letter (Last Company)", keys.joiningLetter || emp.documents?.joiningLetterKey, urls.joiningLetter],
            ["Experience Letter", keys.experienceLetter || emp.documents?.experienceLetterKey, urls.experienceLetter],
            ["Qualification Certificate", keys.certificate || emp.documents?.certificateKey, urls.certificate],
        ].filter(([, key, url]) => Boolean(key || url)).map(([label, key, url]) => (<button type="button" key={label} onClick={() => openDocFile(key, url, label)} className="w-full text-left flex items-center justify-between px-3 py-2.5 text-xs bg-white dark:bg-slate-900 hover:bg-sky-50/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{label}</span>
                    <span className="font-semibold text-sky-600 dark:text-sky-400">Open ↗</span>
                  </button>))}
            </div>
          </div>
        </Card>

        <Card className="p-5 space-y-3 h-fit">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Personal Salary Structure
            </h2>
            <Button size="sm" variant="outline" onClick={openEditSalary}>
              <Edit3 className="w-3.5 h-3.5"/> {sal ? "Edit" : "Set Salary"}
            </Button>
          </div>
          {sal ? (<div className="space-y-2 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">Basic</span>
                <span>{formatINR(sal.basicPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">HRA</span>
                <span>{formatINR(sal.hraPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">DA (Dearness Allowance)</span>
                <span>{formatINR(sal.daPaise || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Other Allowances</span>
                <span>{formatINR(sal.allowancesPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {emp.employment?.department === "Sales" ? "Monthly Sales Incentive" : "Monthly Incentive"}
                </span>
                <span className="text-emerald-600 font-medium">{formatINR(sal.incentivePaise || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {emp.employment?.department === "Sales" ? "Weekly Sales Incentive (/wk)" : "Weekly Incentive (/wk)"}
                </span>
                <span className="text-emerald-600 font-medium">{formatINR(sal.weeklyIncentivePaise || 0)}</span>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-2 flex justify-between font-bold">
                <span>Monthly Gross</span>
                <span>{formatINR(sal.monthlyGrossPaise)}</span>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1 text-xs text-rose-600">
                <div className="flex justify-between">
                  <span>PF / ESI</span>
                  <span>-{formatINR((sal.pfPaise || 0) + (sal.esiPaise || 0))}</span>
                </div>
                <div className="flex justify-between">
                  <span>PT / TDS</span>
                  <span>-{formatINR((sal.ptPaise || 0) + (sal.tdsPaise || 0))}</span>
                </div>
              </div>
            </div>) : (<p className="text-xs text-slate-500">No salary structure set yet.</p>)}
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-bold uppercase text-slate-500 mb-3">
          Salary History & Payslips
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2">Month</th>
                <th className="py-2">Payable Days</th>
                <th className="py-2">Gross Earned</th>
                <th className="py-2">Net Paid</th>
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Payslip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {slips.map((s) => (<tr key={s._id}>
                    <td className="py-2.5 font-mono font-semibold">{s.month}</td>
                    <td className="py-2.5">
                      {s.payableDays} / {s.workingDaysBasis || s.totalDaysInMonth}
                    </td>
                    <td className="py-2.5">{formatINR(s.grossEarnedPaise)}</td>
                    <td className="py-2.5 font-bold">{formatINR(s.netPayPaise)}</td>
                    <td className="py-2.5">
                      <StatusBadge status={s.paymentStatus}/>
                    </td>
                    <td className="py-2.5 text-right">
                      {s.paymentStatus === "PAID" && (<div className="inline-flex items-center gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => openSlipFile(s, false)}>
                            <ExternalLink className="w-3.5 h-3.5"/> Open
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openSlipFile(s, true)}>
                            <Download className="w-3.5 h-3.5"/> PDF
                          </Button>
                        </div>)}
                    </td>
                  </tr>))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={salOpen} onClose={() => setSalOpen(false)} title={`Personal Salary Structure · ${emp.personal.fullName}`} maxWidth="max-w-xl">
        <form onSubmit={handleSaveSalary} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div><Label required>Basic (₹)</Label><Input type="number" min={0} value={sBasic} onChange={(e) => setSBasic(Number(e.target.value))} required/></div>
            <div><Label>HRA (₹)</Label><Input type="number" min={0} value={sHra} onChange={(e) => setSHra(Number(e.target.value))}/></div>
            <div><Label>DA (₹)</Label><Input type="number" min={0} value={sDa} onChange={(e) => setSDa(Number(e.target.value))}/></div>
            <div><Label>Allowances (₹)</Label><Input type="number" min={0} value={sAllowances} onChange={(e) => setSAllowances(Number(e.target.value))}/></div>
            <div>
              <Label>{emp.employment?.department === "Sales" ? "Monthly Sales Incentive (₹)" : "Monthly Incentive (₹)"}</Label>
              <Input type="number" min={0} value={sIncentive} onChange={(e) => setSIncentive(Number(e.target.value))}/>
            </div>
            <div>
              <Label>{emp.employment?.department === "Sales" ? "Weekly Sales Incentive (₹/wk)" : "Weekly Incentive (₹/wk)"}</Label>
              <Input type="number" min={0} value={sWeeklyIncentive} onChange={(e) => setSWeeklyIncentive(Number(e.target.value))}/>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div><Label>PF (₹)</Label><Input type="number" min={0} value={sPf} onChange={(e) => setSPf(Number(e.target.value))}/></div>
            <div><Label>ESI (₹)</Label><Input type="number" min={0} value={sEsi} onChange={(e) => setSEsi(Number(e.target.value))}/></div>
            <div><Label>PT (₹)</Label><Input type="number" min={0} value={sPt} onChange={(e) => setSPt(Number(e.target.value))}/></div>
            <div><Label>TDS (₹)</Label><Input type="number" min={0} value={sTds} onChange={(e) => setSTds(Number(e.target.value))}/></div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between text-xs font-semibold tabular-nums">
            <span>Monthly Gross: ₹{computedSalGross.toLocaleString("en-IN")}</span>
            <span className="text-emerald-600">Est. Net: ₹{Math.max(0, computedSalGross - computedSalDed).toLocaleString("en-IN")}</span>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={savingSal}>{savingSal ? "Saving..." : "Save Salary Structure"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={docsOpen} onClose={() => setDocsOpen(false)} title={`Update Documents · ${emp.personal.fullName}`} maxWidth="max-w-lg">
        <form onSubmit={handleSaveDocs} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <FileUpload label="Aadhaar Document" value={docEdits.aadhaar || ""} onChange={(k) => setDocEdits((p) => ({ ...p, aadhaar: k }))}/>
          <FileUpload label="PAN Document" value={docEdits.panDoc || ""} onChange={(k) => setDocEdits((p) => ({ ...p, panDoc: k }))}/>
          <FileUpload label="Bank Account Proof PDF" accept="application/pdf" value={docEdits.cheque || ""} onChange={(k) => setDocEdits((p) => ({ ...p, cheque: k }))}/>
          <FileUpload label="Qualification Certificate (Optional)" value={docEdits.certificate || ""} onChange={(k) => setDocEdits((p) => ({ ...p, certificate: k }))}/>
          <FileUpload label="Last Salary Slip (Optional)" value={docEdits.lastSlip || ""} onChange={(k) => setDocEdits((p) => ({ ...p, lastSlip: k }))}/>
          <FileUpload label="Joining Letter (Last Company, Optional)" value={docEdits.joiningLetter || ""} onChange={(k) => setDocEdits((p) => ({ ...p, joiningLetter: k }))}/>
          <FileUpload label="Experience / Relieving Letter (Optional)" value={docEdits.experienceLetter || ""} onChange={(k) => setDocEdits((p) => ({ ...p, experienceLetter: k }))}/>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDocsOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={savingDocs}>{savingDocs ? "Saving..." : "Save Documents"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={exitOpen} onClose={() => setExitOpen(false)} title="Process Employee Exit & F&F Settlement">
        <form onSubmit={handleExit} className="space-y-4">
          <div>
            <Label required>Resignation Date</Label>
            <Input type="date" value={resignationDate} onChange={(e) => setResignationDate(e.target.value)} required/>
          </div>
          <div>
            <Label required>Last Working Day</Label>
            <Input type="date" value={lastWorkingDay} onChange={(e) => setLastWorkingDay(e.target.value)} required/>
          </div>
          <div>
            <Label required>Full & Final Settlement Amount (₹)</Label>
            <Input type="number" value={settlementAmount} onChange={(e) => setSettlementAmount(Number(e.target.value))} min={0} required/>
          </div>
          <div>
            <Label>Exit Remarks</Label>
            <Textarea rows={2} value={exitRemarks} onChange={(e) => setExitRemarks(e.target.value)}/>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setExitOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Confirm Exit
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.type === "SAVE_DOCS"
            ? "Confirm Document Update"
            : confirmAction?.type === "ISSUE_LOGIN"
                ? (data?.portalUser ? "Reset Employee Portal Login" : "Create Employee Portal Login")
                : "Confirm Salary Structure Update"}
        message={confirmAction?.type === "SAVE_DOCS"
            ? `Save the updated documents for ${emp.personal.fullName} (${emp.employeeCode})?`
            : confirmAction?.type === "ISSUE_LOGIN"
                ? `Generate a new temporary portal password for ${emp.personal.fullName} and email it to ${emp.personal.email}?`
                : `Save the updated monthly salary structure (Gross: ${formatINR((confirmAction?.gross || 0) * 100)}) for ${emp.personal.fullName}?`}
        confirmLabel={confirmAction?.type === "ISSUE_LOGIN" ? "Generate & Email Login" : "Confirm & Save"}
        loading={savingDocs || savingSal || issuingLogin}
        onConfirm={async () => {
            if (confirmAction?.type === "SAVE_DOCS") {
                await executeSaveDocs();
            }
            else if (confirmAction?.type === "SAVE_SALARY") {
                await executeSaveSalary();
            }
            else if (confirmAction?.type === "ISSUE_LOGIN") {
                await executeIssueLogin();
            }
        }}
      />
    </div>);
}
