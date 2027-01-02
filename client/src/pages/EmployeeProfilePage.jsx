import React, { useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, Download, Edit3, ExternalLink, Eye, KeyRound, Loader2, Upload, UserX } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Modal, Select, StatusBadge, Textarea, } from "../components/ui/primitives";
import { FileUpload } from "../components/ui/file-upload";
import { WorkModeToggle } from "../components/work-mode-toggle";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { DEPARTMENTS, DEPARTMENT_ROLES, EMPTY_ARRAY, formatINR, getTodayDate } from "../lib/utils";
import { AUTH_ME_QUERY_OPTIONS } from "../lib/auth-query";
export default function EmployeeProfilePage() {
    const { id } = useParams();
    const location = useLocation();
    const qc = useQueryClient();
    const { toast } = useToast();
    const { data: meData } = useQuery(AUTH_ME_QUERY_OPTIONS);
    const isAdmin = meData?.user?.role === "ADMIN";
    const [revealed, setRevealed] = useState({});
    const [confirmAction, setConfirmAction] = useState(null);
    const [issuedCreds, setIssuedCreds] = useState(() => location.state?.issuedPortalCreds || null);
    const [issuingLogin, setIssuingLogin] = useState(false);
    const [exitOpen, setExitOpen] = useState(false);
    const [exitStep, setExitStep] = useState("form");
    const [exiting, setExiting] = useState(false);
    const [resignationDate, setResignationDate] = useState(getTodayDate());
    const [lastWorkingDay, setLastWorkingDay] = useState(getTodayDate());
    const [settlementAmount, setSettlementAmount] = useState(0);
    const [exitRemarks, setExitRemarks] = useState("");
    const [salOpen, setSalOpen] = useState(false);
    const [savingSal, setSavingSal] = useState(false);
    const [sBasic, setSBasic] = useState(0);
    const [sHra, setSHra] = useState(0);
    const [sVariable, setSVariable] = useState(0);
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
    const [docsUploadBusyCount, setDocsUploadBusyCount] = useState(0);
    const [uploadingFields, setUploadingFields] = useState(() => new Set());
    const [personalOpen, setPersonalOpen] = useState(false);
    const [personalForm, setPersonalForm] = useState({});
    const [personalPhotoBusy, setPersonalPhotoBusy] = useState(false);
    const [savingPersonal, setSavingPersonal] = useState(false);
    const [workOpen, setWorkOpen] = useState(false);
    const [workForm, setWorkForm] = useState({});
    const [savingWork, setSavingWork] = useState(false);
    const [togglingWorkMode, setTogglingWorkMode] = useState(false);
    const [idBankOpen, setIdBankOpen] = useState(false);
    const [idBankForm, setIdBankForm] = useState({});
    const [savingIdBank, setSavingIdBank] = useState(false);
    const revealLockRef = useRef(new Set());
    const openDocLockRef = useRef(new Set());
    const openSlipLockRef = useRef(new Set());
    const uploadLockRef = useRef(new Set());
    const exitLockRef = useRef(false);
    const personalLockRef = useRef(false);
    const workLockRef = useRef(false);
    const workModeLockRef = useRef(false);
    const idBankLockRef = useRef(false);
    const docsLockRef = useRef(false);
    const salLockRef = useRef(false);
    const loginLockRef = useRef(false);
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["employee-detail", id],
        queryFn: ({ signal }) => apiJson(`/api/employees/${encodeURIComponent(id)}`, { signal }),
    });
    async function reveal(field) {
        if (revealLockRef.current.has(field))
            return;
        revealLockRef.current.add(field);
        try {
            const res = await fetch(`/api/employees/${id}/reveal`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ field }),
            });
            const d = await parseJsonSafe(res);
            if (res.ok) {
                setRevealed((p) => ({ ...p, [field]: d.value }));
                toast(`Revealed ${field} (audit logged)`, "info");
            }
            else {
                toast(d.error || `Failed to reveal ${field}`, "error");
            }
        }
        catch {
            toast(`Network error while revealing ${field}`, "error");
        }
        finally {
            revealLockRef.current.delete(field);
        }
    }
    function handleExitReview(e) {
        e.preventDefault();
        if (!resignationDate || !lastWorkingDay) {
            toast("Resignation date and last working day are required", "error");
            return;
        }
        if (lastWorkingDay < resignationDate) {
            toast("Last working day cannot be earlier than resignation date", "error");
            return;
        }
        const amt = Number(settlementAmount);
        if (!Number.isFinite(amt) || amt < 0) {
            toast("Enter a valid F&F settlement amount (0 or higher)", "error");
            return;
        }
        setExitStep("confirm");
    }
    async function executeExit() {
        if (exitLockRef.current)
            return;
        exitLockRef.current = true;
        setExiting(true);
        try {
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
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Exit failed", "error");
                return;
            }
            toast("Employee marked EXITED", "success");
            setExitOpen(false);
            setExitStep("form");
            qc.invalidateQueries({ queryKey: ["employee-detail", id] });
            qc.invalidateQueries({ queryKey: ["employees"] });
            qc.invalidateQueries({ queryKey: ["dashboard"] });
            qc.invalidateQueries({ queryKey: ["attendance"] });
            qc.invalidateQueries({ queryKey: ["payroll-runs"] });
        }
        catch {
            toast("Network error while processing exit", "error");
        }
        finally {
            exitLockRef.current = false;
            setExiting(false);
        }
    }
    async function openSlipFile(item, download = false) {
        const slipId = String(item._id);
        if (openSlipLockRef.current.has(slipId))
            return;
        openSlipLockRef.current.add(slipId);
        try {
            const res = await fetch(`/api/slips/${slipId}/download${download ? "" : "?view=1"}`, {
                credentials: "include",
            });
            if (!res.ok) {
                const err = await parseJsonSafe(res);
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
        finally {
            openSlipLockRef.current.delete(slipId);
        }
    }
    async function openDocFile(key, fallbackUrl, label) {
        const target = key ? `/api/files/${encodeURIComponent(key)}` : fallbackUrl;
        if (!target) {
            toast(`${label} is not uploaded`, "error");
            return;
        }
        if (openDocLockRef.current.has(target))
            return;
        openDocLockRef.current.add(target);
        try {
            const res = await fetch(target, { credentials: "include" });
            if (!res.ok) {
                const err = await parseJsonSafe(res);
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
        finally {
            openDocLockRef.current.delete(target);
        }
    }
    if (isLoading)
        return <BrandedLoader label="Loading employee profile..."/>;
    if (isError && error?.status !== 404) {
        return (
          <Card className="p-8 text-center space-y-3 max-w-lg mx-auto my-8">
            <p className="text-base font-bold text-slate-900 dark:text-white">Failed to load employee profile</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {error?.message || "Unable to fetch employee details. Please try again."}
            </p>
            <div className="flex justify-center gap-2 pt-1">
              <Link to="/employees"><Button type="button" variant="outline">Back to Directory</Button></Link>
              <Button type="button" onClick={() => refetch()}>Retry</Button>
            </div>
          </Card>
        );
    }
    const emp = data?.employee;
    const sal = data?.salaryStructure;
    const slips = data?.payrollHistory || EMPTY_ARRAY;
    const urls = data?.docUrls || {};
    const keys = data?.docKeys || {};
    function openEditSalary() {
        const toR = (p) => Math.round((Number(p) || 0) / 100);
        setSBasic(toR(sal?.basicPaise));
        setSHra(toR(sal?.hraPaise));
        setSVariable(toR(sal?.variablePaise ?? sal?.daPaise));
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
            profilePhoto: keys.profilePhoto || "",
            aadhaar: keys.aadhaar || "",
            aadhaarBack: keys.aadhaarBack || "",
            panDoc: keys.panDoc || "",
            cheque: keys.cheque || "",
            certificate: keys.certificate || "",
            lastSlip: keys.lastSlip || "",
            joiningLetter: keys.joiningLetter || "",
            experienceLetter: keys.experienceLetter || "",
        });
        setDocsOpen(true);
    }
    function openEditPersonal() {
        setPersonalForm({
            fullName: emp.personal?.fullName || "",
            email: emp.personal?.email || "",
            phone: emp.personal?.phone || "",
            dob: emp.personal?.dob || "",
            gender: emp.personal?.gender || "Male",
            emergencyContactName: emp.personal?.emergencyContactName || "",
            emergencyContactRelation: emp.personal?.emergencyContactRelation || "",
            emergencyContactPhone: emp.personal?.emergencyContactPhone || "",
            currentAddress: emp.personal?.currentAddress || "",
            permanentAddress: emp.personal?.permanentAddress || "",
            profilePhotoKey: emp.personal?.profilePhotoKey || "",
        });
        setPersonalOpen(true);
    }
    async function savePersonalDetails(e) {
        e.preventDefault();
        if (personalLockRef.current || personalPhotoBusy)
            return;
        personalLockRef.current = true;
        setSavingPersonal(true);
        try {
            const res = await fetch(`/api/employees/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ personal: personalForm }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update personal details", "error");
                return;
            }
            toast("Personal & contact details updated!", "success");
            setPersonalOpen(false);
            qc.invalidateQueries({ queryKey: ["employee-detail", id] });
            qc.invalidateQueries({ queryKey: ["employees"] });
        }
        catch {
            toast("Network error while updating personal details", "error");
        }
        finally {
            personalLockRef.current = false;
            setSavingPersonal(false);
        }
    }
    async function handleToggleWorkMode(nextIsWfh) {
        if (!isAdmin || workModeLockRef.current || !emp)
            return;
        const nextMode = nextIsWfh ? "WFH" : "OFFICE";
        workModeLockRef.current = true;
        setTogglingWorkMode(true);
        try {
            const res = await fetch(`/api/employees/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ employment: { workMode: nextMode } }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update Work Mode", "error");
                return;
            }
            toast(`Work Mode switched to ${nextMode === "WFH" ? "Work From Home (WFH)" : "Office"}`, "success");
            setConfirmAction(null);
            qc.invalidateQueries({ queryKey: ["employee-detail", id] });
            qc.invalidateQueries({ queryKey: ["employees"] });
            qc.invalidateQueries({ queryKey: ["attendance"] });
            qc.invalidateQueries({ queryKey: ["bdm-report"] });
            qc.invalidateQueries({ queryKey: ["wfh-today"] });
            qc.invalidateQueries({ queryKey: ["employee-me"] });
        }
        catch {
            toast("Network error while updating Work Mode", "error");
        }
        finally {
            workModeLockRef.current = false;
            setTogglingWorkMode(false);
        }
    }
    function openEditWork() {
        setWorkForm({
            branch: emp.branch === "CHENNAI" ? "CHENNAI" : "AHMEDABAD",
            department: emp.employment?.department || "",
            designation: emp.employment?.designation || "",
            dateOfJoining: emp.employment?.dateOfJoining || "",
            employmentType: emp.employment?.employmentType || "FULL_TIME",
            workMode: emp.employment?.workMode === "WFH" ? "WFH" : "OFFICE",
            reportingManager: emp.employment?.reportingManager || "",
            fatherName: emp.family?.fatherName || "",
            fatherPhone: emp.family?.fatherPhone || "",
            motherName: emp.family?.motherName || "",
            spouseName: emp.family?.spouseName || "",
            highestQualification: emp.education?.highestQualification || emp.documents?.highestQualification || "",
            institution: emp.education?.institution || "",
            passingYear: emp.education?.passingYear || "",
            percentage: emp.education?.percentage || "",
            healthStatus: emp.health?.status || "FIT",
            healthDescription: emp.health?.description || "",
            uan: emp.documents?.uan || "",
            lastSalary: emp.documents?.lastSalary || "",
        });
        setWorkOpen(true);
    }
    async function saveWorkDetails(e) {
        e.preventDefault();
        if (workLockRef.current)
            return;
        workLockRef.current = true;
        setSavingWork(true);
        try {
            const payload = {
                branch: workForm.branch === "CHENNAI" ? "CHENNAI" : "AHMEDABAD",
                employment: {
                    department: workForm.department,
                    designation: workForm.designation,
                    employmentType: workForm.employmentType,
                    reportingManager: workForm.reportingManager,
                    ...(isAdmin ? { workMode: workForm.workMode === "WFH" ? "WFH" : "OFFICE" } : {}),
                    ...(workForm.dateOfJoining ? { dateOfJoining: workForm.dateOfJoining } : {}),
                },
                family: {
                    fatherName: workForm.fatherName,
                    fatherPhone: workForm.fatherPhone,
                    motherName: workForm.motherName,
                    spouseName: workForm.spouseName,
                },
                education: {
                    highestQualification: workForm.highestQualification,
                    institution: workForm.institution,
                    passingYear: workForm.passingYear,
                    percentage: workForm.percentage,
                },
                health: {
                    status: workForm.healthStatus,
                    description: workForm.healthDescription,
                },
                documents: {
                    uan: workForm.uan,
                    lastSalary: workForm.lastSalary,
                    highestQualification: workForm.highestQualification,
                },
            };
            const res = await fetch(`/api/employees/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update employment, family & education details", "error");
                return;
            }
            toast("Employment, family & education details updated!", "success");
            setWorkOpen(false);
            qc.invalidateQueries({ queryKey: ["employee-detail", id] });
            qc.invalidateQueries({ queryKey: ["employees"] });
            qc.invalidateQueries({ queryKey: ["attendance"] });
            qc.invalidateQueries({ queryKey: ["wfh-today"] });
            qc.invalidateQueries({ queryKey: ["employee-me"] });
        }
        catch {
            toast("Network error while updating employment details", "error");
        }
        finally {
            workLockRef.current = false;
            setSavingWork(false);
        }
    }
    function openEditIdBank() {
        setIdBankForm({
            aadhaarNumber: "",
            panNumber: "",
            holderName: emp.bank?.holderName || "",
            bankName: emp.bank?.bankName || "",
            accountNumber: "",
            ifsc: emp.bank?.ifsc || "",
            branch: emp.bank?.branch || "",
        });
        setIdBankOpen(true);
    }
    async function saveIdBankDetails(e) {
        e.preventDefault();
        if (idBankLockRef.current)
            return;
        idBankLockRef.current = true;
        setSavingIdBank(true);
        try {
            const payload = {
                identity: {
                    ...(idBankForm.aadhaarNumber?.trim() ? { aadhaarNumber: idBankForm.aadhaarNumber.trim() } : {}),
                    ...(idBankForm.panNumber?.trim() ? { panNumber: idBankForm.panNumber.trim().toUpperCase() } : {}),
                },
                bank: {
                    holderName: idBankForm.holderName,
                    bankName: idBankForm.bankName,
                    ifsc: idBankForm.ifsc?.trim().toUpperCase() || "",
                    branch: idBankForm.branch,
                    ...(idBankForm.accountNumber?.trim() ? { accountNumber: idBankForm.accountNumber.trim() } : {}),
                },
            };
            const res = await fetch(`/api/employees/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                toast(d.error || "Failed to update identity & bank details", "error");
                return;
            }
            toast("Identity & bank details updated!", "success");
            setRevealed({});
            setIdBankOpen(false);
            qc.invalidateQueries({ queryKey: ["employee-detail", id] });
            qc.invalidateQueries({ queryKey: ["employees"] });
        }
        catch {
            toast("Network error while updating identity & bank details", "error");
        }
        finally {
            idBankLockRef.current = false;
            setSavingIdBank(false);
        }
    }
    async function uploadSingleDoc(docField, file, label, { folder = "onboarding", acceptPdfOnly = false } = {}) {
        if (!file || uploadLockRef.current.has(docField))
            return;
        if (file.size > 5 * 1024 * 1024) {
            toast(`${label} exceeds 5 MB limit`, "error");
            return;
        }
        const allowed = folder === "avatars"
            ? ["image/jpeg", "image/jpg", "image/png"]
            : acceptPdfOnly
                ? ["application/pdf"]
                : ["application/pdf", "image/jpeg", "image/jpg", "image/png"];
        if (!allowed.includes(file.type)) {
            toast(folder === "avatars"
                ? "Profile photo must be JPG or PNG"
                : acceptPdfOnly
                    ? "Bank proof must be a PDF file"
                    : "Only PDF, JPG, and PNG files are allowed", "error");
            return;
        }
        uploadLockRef.current.add(docField);
        setUploadingFields((prev) => {
            const next = new Set(prev);
            next.add(docField);
            return next;
        });
        try {
            const fd = new FormData();
            fd.append("folder", folder);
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
            const patchRes = await fetch(`/api/employees/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ docKeys: { [docField]: upData.key } }),
            });
            const patchData = await parseJsonSafe(patchRes);
            if (!patchRes.ok) {
                toast(patchData.error || `Failed to save ${label}`, "error");
                return;
            }
            toast(`${label} uploaded & saved!`, "success");
            qc.invalidateQueries({ queryKey: ["employee-detail", id] });
            qc.invalidateQueries({ queryKey: ["employees"] });
        }
        catch {
            toast(`Network error while uploading ${label}`, "error");
        }
        finally {
            uploadLockRef.current.delete(docField);
            setUploadingFields((prev) => {
                const next = new Set(prev);
                next.delete(docField);
                return next;
            });
        }
    }
    function handleSaveDocs(e) {
        e.preventDefault();
        if (docsUploadBusyCount > 0) {
            toast("Please wait for document uploads to finish", "info");
            return;
        }
        setConfirmAction({ type: "SAVE_DOCS" });
    }
    async function executeSaveDocs() {
        if (docsLockRef.current)
            return;
        docsLockRef.current = true;
        setSavingDocs(true);
        try {
            const res = await fetch(`/api/employees/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ docKeys: docEdits }),
            });
            const d = await parseJsonSafe(res);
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
        catch {
            toast("Network error while updating documents", "error");
        }
        finally {
            docsLockRef.current = false;
            setSavingDocs(false);
        }
    }
    function handleSaveSalary(e) {
        e.preventDefault();
        const gross = Number(sBasic) + Number(sHra) + Number(sVariable) + Number(sAllowances) + Number(sIncentive);
        const weekly = Number(sWeeklyIncentive);
        if (!Number.isFinite(gross) || !Number.isFinite(weekly) || gross < 0 || weekly < 0) {
            toast("Salary values must be valid non-negative numbers", "error");
            return;
        }
        if (gross <= 0 && weekly <= 0) {
            toast("Total gross salary must be greater than ₹0", "error");
            return;
        }
        setConfirmAction({ type: "SAVE_SALARY", gross });
    }
    async function executeSaveSalary() {
        if (salLockRef.current)
            return;
        const gross = Number(sBasic) + Number(sHra) + Number(sVariable) + Number(sAllowances) + Number(sIncentive);
        const weekly = Number(sWeeklyIncentive);
        if (!Number.isFinite(gross) || !Number.isFinite(weekly) || (gross <= 0 && weekly <= 0)) {
            toast("Invalid salary amounts", "error");
            return;
        }
        salLockRef.current = true;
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
                        variableRupees: Number(sVariable),
                        allowancesRupees: Number(sAllowances),
                        incentiveRupees: Number(sIncentive),
                        weeklyIncentiveRupees: weekly,
                        pfRupees: Number(sPf),
                        esiRupees: Number(sEsi),
                        ptRupees: Number(sPt),
                        tdsRupees: Number(sTds),
                    },
                }),
            });
            const d = await parseJsonSafe(res);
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
        catch {
            toast("Network error while saving salary structure", "error");
        }
        finally {
            salLockRef.current = false;
            setSavingSal(false);
        }
    }
    const computedSalGross = Number(sBasic) + Number(sHra) + Number(sVariable) + Number(sAllowances) + Number(sIncentive);
    const computedSalDed = Number(sPf) + Number(sEsi) + Number(sPt) + Number(sTds);
    async function executeIssueLogin() {
        if (loginLockRef.current)
            return;
        loginLockRef.current = true;
        setIssuingLogin(true);
        try {
            const res = await fetch(`/api/employees/${id}/portal-login`, {
                method: "POST",
                credentials: "include",
            });
            const d = await parseJsonSafe(res);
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
        catch {
            toast("Network error while issuing portal login", "error");
        }
        finally {
            loginLockRef.current = false;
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
            <Button variant="danger" size="sm" onClick={() => { setExitStep("form"); setExitOpen(true); }}>
              <UserX className="w-4 h-4"/> Process Exit / F&amp;F
            </Button>
          </div>)}
      </div>

      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
          <div className="relative w-24 h-32 rounded-2xl border-2 border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-900 group">
            {data?.docUrls?.profilePhoto ? (
              <img
                src={data.docUrls.profilePhoto}
                alt={emp.personal.fullName}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full bg-sky-500/10 flex items-center justify-center text-sky-600 dark:text-sky-400 font-bold text-3xl">
                {emp.personal.fullName?.charAt(0)?.toUpperCase() || "E"}
              </div>
            )}
            <label className="absolute inset-x-0 bottom-0 bg-slate-900/70 hover:bg-slate-900/85 text-white text-[10px] font-semibold py-1.5 flex items-center justify-center gap-1 cursor-pointer transition-colors">
              {uploadingFields.has("profilePhoto") ? (
                <Loader2 className="w-3 h-3 animate-spin"/>
              ) : (
                <Camera className="w-3 h-3"/>
              )}
              <span>{data?.docUrls?.profilePhoto ? "Change" : "Upload"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png"
                disabled={uploadingFields.has("profilePhoto")}
                className="hidden"
                onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    uploadSingleDoc("profilePhoto", f, "Profile Photo", { folder: "avatars" });
                }}
              />
            </label>
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight">{emp.personal.fullName}</h1>
              <StatusBadge status={emp.status}/>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800">
                {emp.branch === "CHENNAI" ? "Chennai" : "Ahmedabad"} Branch
              </span>
              {emp.branch === "CHENNAI" ? (
                <WorkModeToggle chennaiBranch/>
              ) : isAdmin ? (
                <WorkModeToggle
                  checked={emp.employment?.workMode === "WFH"}
                  loading={togglingWorkMode}
                  disabled={togglingWorkMode}
                  onToggle={(nextIsWfh) => setConfirmAction({ type: "WORK_MODE", nextIsWfh })}
                />
              ) : (
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${emp.employment?.workMode === "WFH"
                    ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800"
                    : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}>
                  {emp.employment?.workMode === "WFH" ? "Work From Home (WFH)" : "Office"}
                </span>
              )}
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
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button size="sm" variant="outline" onClick={openEditPersonal}>
              <Edit3 className="w-3.5 h-3.5"/> Edit Details
            </Button>
            <Button size="sm" variant="outline" onClick={openEditDocs}>
              <Upload className="w-3.5 h-3.5 text-sky-600"/> Upload Docs
            </Button>
          </div>
        </div>
      </Card>

      {issuedCreds && (<div className="rounded-xl border border-sky-200 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 text-sky-900 dark:text-sky-200">
          <div>
            <strong>Employee Portal Credentials:</strong> Email <code className="font-mono font-bold">{issuedCreds.email}</code> · Temporary Password <code className="font-mono font-bold">{issuedCreds.tempPassword}</code>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={async () => {
            try {
                if (!navigator.clipboard?.writeText)
                    throw new Error("Clipboard unavailable");
                await navigator.clipboard.writeText(`Portal: ${window.location.origin}/login\nEmail: ${issuedCreds.email}\nPassword: ${issuedCreds.tempPassword}`);
                toast("Login credentials copied!", "success");
            }
            catch {
                toast("Could not copy credentials automatically. Please copy them manually.", "error");
            }
        }}>
            Copy Credentials
          </Button>
        </div>)}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-4 sm:p-5 space-y-5 lg:col-span-2 min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Personal &amp; Contact Details
              </h2>
              <Button size="sm" variant="outline" onClick={openEditPersonal}>
                <Edit3 className="w-3.5 h-3.5"/> Edit
              </Button>
            </div>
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
              <div className="col-span-1 sm:col-span-2 md:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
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
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Employment, Family &amp; Education
              </h2>
              <Button size="sm" variant="outline" onClick={openEditWork}>
                <Edit3 className="w-3.5 h-3.5"/> Edit
              </Button>
            </div>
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
                <p className="text-xs text-slate-400 mb-1">Attendance Mode</p>
                {emp.branch === "CHENNAI" ? (
                  <WorkModeToggle compact chennaiBranch/>
                ) : isAdmin ? (
                  <WorkModeToggle
                    compact
                    checked={emp.employment?.workMode === "WFH"}
                    loading={togglingWorkMode}
                    disabled={togglingWorkMode}
                    onToggle={(nextIsWfh) => setConfirmAction({ type: "WORK_MODE", nextIsWfh })}
                  />
                ) : (
                  <p className="font-medium">
                    {emp.employment?.workMode === "WFH" ? "Work From Home (Face + GPS)" : "Office"}
                  </p>
                )}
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
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Identity &amp; Bank Details
              </h2>
              <Button size="sm" variant="outline" onClick={openEditIdBank}>
                <Edit3 className="w-3.5 h-3.5"/> Edit
              </Button>
            </div>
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
                Documents &amp; Uploads
              </p>
              <Button size="sm" variant="outline" onClick={openEditDocs}>
                <Upload className="w-3.5 h-3.5"/> Upload / Update All
              </Button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              {[
            { field: "profilePhoto", label: "Profile Photo (JPG/PNG)", key: keys.profilePhoto || emp.personal?.profilePhotoKey, url: urls.profilePhoto, folder: "avatars", accept: "image/jpeg,image/png" },
            { field: "aadhaar", label: "Aadhaar Front", key: keys.aadhaar || emp.identity?.aadhaarFrontKey, url: urls.aadhaar, folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
            { field: "aadhaarBack", label: "Aadhaar Back", key: keys.aadhaarBack || emp.identity?.aadhaarBackKey, url: urls.aadhaarBack, folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
            { field: "panDoc", label: "PAN Document", key: keys.panDoc || emp.identity?.panDocKey, url: urls.panDoc, folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
            { field: "cheque", label: "Bank Account Proof PDF", key: keys.cheque || emp.bank?.chequeKey, url: urls.cheque, folder: "onboarding", accept: "application/pdf", acceptPdfOnly: true },
            { field: "certificate", label: "Qualification Certificate", key: keys.certificate || emp.documents?.certificateKey || emp.education?.certificateKey, url: urls.certificate, folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
            { field: "lastSlip", label: "Last Salary Slip", key: keys.lastSlip || emp.documents?.lastSlipKey, url: urls.lastSlip, folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
            { field: "joiningLetter", label: "Joining Letter (Last Company)", key: keys.joiningLetter || emp.documents?.joiningLetterKey, url: urls.joiningLetter, folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
            { field: "experienceLetter", label: "Experience / Relieving Letter", key: keys.experienceLetter || emp.documents?.experienceLetterKey, url: urls.experienceLetter, folder: "onboarding", accept: "application/pdf,image/jpeg,image/png" },
        ].map((doc) => {
                const hasDoc = Boolean(doc.key || doc.url);
                const busy = uploadingFields.has(doc.field);
                return (<div key={doc.field} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs bg-white dark:bg-slate-900">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-slate-700 dark:text-slate-200">{doc.label}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${hasDoc
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"}`}>
                        {hasDoc ? "Uploaded" : "Pending"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {hasDoc && (<button type="button" onClick={() => openDocFile(doc.key, doc.url, doc.label)} className="font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer">
                          Open ↗
                        </button>)}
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
                  </div>);
            })}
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
                <span className="text-slate-500">Variable</span>
                <span>{formatINR(sal.variablePaise ?? sal.daPaise ?? 0)}</span>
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
              {slips.length === 0 ? (<tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    No salary slips generated yet.
                  </td>
                </tr>) : slips.map((s) => (<tr key={s._id}>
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

      <Modal open={salOpen} onClose={() => { if (!savingSal) setSalOpen(false); }} disableClose={savingSal} title={`Personal Salary Structure · ${emp.personal.fullName}`} maxWidth="max-w-xl">
        <form onSubmit={handleSaveSalary} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div><Label required>Basic (₹)</Label><Input type="number" min={0} value={sBasic} onChange={(e) => setSBasic(Number(e.target.value))} required/></div>
            <div><Label>HRA (₹)</Label><Input type="number" min={0} value={sHra} onChange={(e) => setSHra(Number(e.target.value))}/></div>
            <div><Label>Variable (₹)</Label><Input type="number" min={0} value={sVariable} onChange={(e) => setSVariable(Number(e.target.value))}/></div>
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
            <Button type="button" variant="outline" disabled={savingSal} onClick={() => setSalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={savingSal} disabled={savingSal}>{savingSal ? "Saving..." : "Save Salary Structure"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={personalOpen} onClose={() => { if (!savingPersonal && !personalPhotoBusy) setPersonalOpen(false); }} disableClose={savingPersonal || personalPhotoBusy} title={`Edit Personal & Contact Details · ${emp.personal.fullName}`} maxWidth="max-w-2xl">
        <form onSubmit={savePersonalDetails} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <FileUpload label="Profile Photo (JPG / PNG)" folder="avatars" accept="image/jpeg,image/png" value={personalForm.profilePhotoKey || ""} onBusyChange={setPersonalPhotoBusy} onChange={(k) => setPersonalForm((p) => ({ ...p, profilePhotoKey: k }))}/>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Label required>Full Name</Label><Input value={personalForm.fullName || ""} onChange={(e) => setPersonalForm((p) => ({ ...p, fullName: e.target.value }))} required/></div>
            <div><Label required>Email</Label><Input type="email" value={personalForm.email || ""} onChange={(e) => setPersonalForm((p) => ({ ...p, email: e.target.value }))} required/></div>
            <div><Label>Phone</Label><Input value={personalForm.phone || ""} onChange={(e) => setPersonalForm((p) => ({ ...p, phone: e.target.value }))}/></div>
            <div><Label>Date of Birth</Label><Input type="date" value={personalForm.dob || ""} onChange={(e) => setPersonalForm((p) => ({ ...p, dob: e.target.value }))}/></div>
            <div>
              <Label>Gender</Label>
              <Select value={personalForm.gender || "Male"} onChange={(e) => setPersonalForm((p) => ({ ...p, gender: e.target.value }))}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </Select>
            </div>
            <div><Label>Emergency Contact Name</Label><Input value={personalForm.emergencyContactName || ""} onChange={(e) => setPersonalForm((p) => ({ ...p, emergencyContactName: e.target.value }))}/></div>
            <div><Label>Emergency Relation</Label><Input value={personalForm.emergencyContactRelation || ""} onChange={(e) => setPersonalForm((p) => ({ ...p, emergencyContactRelation: e.target.value }))}/></div>
            <div><Label>Emergency Phone</Label><Input value={personalForm.emergencyContactPhone || ""} onChange={(e) => setPersonalForm((p) => ({ ...p, emergencyContactPhone: e.target.value }))}/></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Label>Current Address</Label><Textarea rows={2} value={personalForm.currentAddress || ""} onChange={(e) => setPersonalForm((p) => ({ ...p, currentAddress: e.target.value }))}/></div>
            <div><Label>Permanent Address</Label><Textarea rows={2} value={personalForm.permanentAddress || ""} onChange={(e) => setPersonalForm((p) => ({ ...p, permanentAddress: e.target.value }))}/></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={savingPersonal || personalPhotoBusy} onClick={() => setPersonalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={savingPersonal} disabled={savingPersonal || personalPhotoBusy}>{savingPersonal ? "Saving..." : personalPhotoBusy ? "Uploading Photo..." : "Save Personal Details"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={workOpen} onClose={() => { if (!savingWork) setWorkOpen(false); }} disableClose={savingWork} title={`Edit Employment, Family & Education · ${emp.personal.fullName}`} maxWidth="max-w-2xl">
        <form onSubmit={saveWorkDetails} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <p className="text-xs font-bold uppercase text-slate-400">Employment Details</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label required>Office Branch</Label>
              <Select value={workForm.branch || "AHMEDABAD"} onChange={(e) => setWorkForm((p) => ({ ...p, branch: e.target.value }))}>
                <option value="AHMEDABAD">Ahmedabad</option>
                <option value="CHENNAI">Chennai</option>
              </Select>
            </div>
            <div>
              <Label required>Department</Label>
              <Select value={workForm.department || ""} onChange={(e) => {
                  const nextDept = e.target.value;
                  const nextRoles = DEPARTMENT_ROLES[nextDept] || [];
                  setWorkForm((p) => ({
                      ...p,
                      department: nextDept,
                      designation: nextRoles.includes(p.designation) ? p.designation : (nextRoles[0] || p.designation),
                  }));
              }}>
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                {workForm.department && !DEPARTMENTS.includes(workForm.department) && (
                  <option value={workForm.department}>{workForm.department}</option>
                )}
              </Select>
            </div>
            <div>
              <Label required>Role / Designation</Label>
              <Select value={workForm.designation || ""} onChange={(e) => setWorkForm((p) => ({ ...p, designation: e.target.value }))} required>
                <option value="">Select role...</option>
                {(DEPARTMENT_ROLES[workForm.department] || Object.values(DEPARTMENT_ROLES).flat()).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
                {workForm.designation && !(DEPARTMENT_ROLES[workForm.department] || Object.values(DEPARTMENT_ROLES).flat()).includes(workForm.designation) && (
                  <option value={workForm.designation}>{workForm.designation}</option>
                )}
              </Select>
            </div>
            <div><Label>Date of Joining</Label><Input type="date" value={workForm.dateOfJoining || ""} onChange={(e) => setWorkForm((p) => ({ ...p, dateOfJoining: e.target.value }))}/></div>
            <div>
              <Label>Employment Type</Label>
              <Select value={workForm.employmentType || "FULL_TIME"} onChange={(e) => setWorkForm((p) => ({ ...p, employmentType: e.target.value }))}>
                <option value="FULL_TIME">Full Time</option>
                <option value="PART_TIME">Part Time</option>
                <option value="CONTRACT">Contract</option>
                <option value="INTERN">Intern</option>
              </Select>
            </div>
            <div>
              <Label>{emp.branch === "CHENNAI" ? "Attendance Mode" : "Work Mode"}</Label>
              {emp.branch === "CHENNAI" ? (
                <div className="h-10 flex items-center px-3 rounded-xl border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300 text-sm font-semibold">
                  Chennai Branch (Face Scan + GPS)
                </div>
              ) : (
                <Select
                  value={workForm.workMode || "OFFICE"}
                  disabled={!isAdmin}
                  onChange={(e) => setWorkForm((p) => ({ ...p, workMode: e.target.value }))}
                >
                  <option value="OFFICE">Office (Biometric / PagarGuru)</option>
                  <option value="WFH">Work From Home (Face Scan + GPS)</option>
                </Select>
              )}
              <p className="text-[11px] text-slate-500 mt-1">
                {emp.branch === "CHENNAI"
                    ? "All Chennai Branch employees mark attendance via live front-camera face scan + GPS by default."
                    : isAdmin
                        ? "WFH employees use live front-camera face scan + GPS check-in/out with the same shift & grace rules."
                        : "Only Admin can change Work Mode (Office / WFH)."}
              </p>
            </div>
            <div className="sm:col-span-2"><Label>Reporting Manager</Label><Input value={workForm.reportingManager || ""} onChange={(e) => setWorkForm((p) => ({ ...p, reportingManager: e.target.value }))}/></div>
          </div>

          <p className="text-xs font-bold uppercase text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">Family Details</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Label>Father&apos;s Name</Label><Input value={workForm.fatherName || ""} onChange={(e) => setWorkForm((p) => ({ ...p, fatherName: e.target.value }))}/></div>
            <div><Label>Father&apos;s Phone</Label><Input value={workForm.fatherPhone || ""} onChange={(e) => setWorkForm((p) => ({ ...p, fatherPhone: e.target.value }))}/></div>
            <div><Label>Mother&apos;s Name</Label><Input value={workForm.motherName || ""} onChange={(e) => setWorkForm((p) => ({ ...p, motherName: e.target.value }))}/></div>
            <div><Label>Spouse Name</Label><Input value={workForm.spouseName || ""} onChange={(e) => setWorkForm((p) => ({ ...p, spouseName: e.target.value }))}/></div>
          </div>

          <p className="text-xs font-bold uppercase text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">Education, Health &amp; Previous Job</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Label>Highest Qualification</Label><Input value={workForm.highestQualification || ""} onChange={(e) => setWorkForm((p) => ({ ...p, highestQualification: e.target.value }))}/></div>
            <div><Label>Institution / University</Label><Input value={workForm.institution || ""} onChange={(e) => setWorkForm((p) => ({ ...p, institution: e.target.value }))}/></div>
            <div><Label>Passing Year</Label><Input value={workForm.passingYear || ""} onChange={(e) => setWorkForm((p) => ({ ...p, passingYear: e.target.value }))}/></div>
            <div><Label>Percentage / CGPA</Label><Input value={workForm.percentage || ""} onChange={(e) => setWorkForm((p) => ({ ...p, percentage: e.target.value }))}/></div>
            <div><Label>UAN</Label><Input value={workForm.uan || ""} onChange={(e) => setWorkForm((p) => ({ ...p, uan: e.target.value }))}/></div>
            <div><Label>Last Salary</Label><Input value={workForm.lastSalary || ""} onChange={(e) => setWorkForm((p) => ({ ...p, lastSalary: e.target.value }))}/></div>
            <div>
              <Label>Health Status</Label>
              <Select value={workForm.healthStatus || "FIT"} onChange={(e) => setWorkForm((p) => ({ ...p, healthStatus: e.target.value }))}>
                <option value="FIT">Fit</option>
                <option value="HAS_CONCERN">Has Concern</option>
              </Select>
            </div>
            <div><Label>Health Description</Label><Input value={workForm.healthDescription || ""} onChange={(e) => setWorkForm((p) => ({ ...p, healthDescription: e.target.value }))} placeholder="Optional notes"/></div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={savingWork} onClick={() => setWorkOpen(false)}>Cancel</Button>
            <Button type="submit" loading={savingWork} disabled={savingWork}>{savingWork ? "Saving..." : "Save Details"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={idBankOpen} onClose={() => { if (!savingIdBank) setIdBankOpen(false); }} disableClose={savingIdBank} title={`Edit Identity & Bank Details · ${emp.personal.fullName}`} maxWidth="max-w-xl">
        <form onSubmit={saveIdBankDetails} className="space-y-4">
          <p className="text-xs text-slate-500">Leave Aadhaar, PAN, or Bank Account Number blank to keep the existing saved encrypted value.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Label>New Aadhaar Number (12 digits)</Label><Input value={idBankForm.aadhaarNumber || ""} onChange={(e) => setIdBankForm((p) => ({ ...p, aadhaarNumber: e.target.value }))} placeholder={emp.identity?.aadhaarMasked || "12 digits"} maxLength={12}/></div>
            <div><Label>New PAN Number</Label><Input value={idBankForm.panNumber || ""} onChange={(e) => setIdBankForm((p) => ({ ...p, panNumber: e.target.value.toUpperCase() }))} placeholder={emp.identity?.panMasked || "ABCDE1234F"} maxLength={10}/></div>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Label>Account Holder Name</Label><Input value={idBankForm.holderName || ""} onChange={(e) => setIdBankForm((p) => ({ ...p, holderName: e.target.value }))}/></div>
            <div><Label>Bank Name</Label><Input value={idBankForm.bankName || ""} onChange={(e) => setIdBankForm((p) => ({ ...p, bankName: e.target.value }))}/></div>
            <div><Label>New Account Number</Label><Input value={idBankForm.accountNumber || ""} onChange={(e) => setIdBankForm((p) => ({ ...p, accountNumber: e.target.value }))} placeholder={emp.bank?.accountMasked || "9-18 digits"} maxLength={18}/></div>
            <div><Label>IFSC Code</Label><Input value={idBankForm.ifsc || ""} onChange={(e) => setIdBankForm((p) => ({ ...p, ifsc: e.target.value.toUpperCase() }))} placeholder="HDFC0001234" maxLength={11}/></div>
            <div className="sm:col-span-2"><Label>Branch</Label><Input value={idBankForm.branch || ""} onChange={(e) => setIdBankForm((p) => ({ ...p, branch: e.target.value }))}/></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={savingIdBank} onClick={() => setIdBankOpen(false)}>Cancel</Button>
            <Button type="submit" loading={savingIdBank} disabled={savingIdBank}>{savingIdBank ? "Saving..." : "Save Identity & Bank"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={docsOpen} onClose={() => { if (!savingDocs && docsUploadBusyCount === 0) setDocsOpen(false); }} disableClose={savingDocs || docsUploadBusyCount > 0} title={`Update Documents · ${emp.personal.fullName}`} maxWidth="max-w-lg">
        <form onSubmit={handleSaveDocs} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <FileUpload label="Profile Photo (JPG / PNG)" folder="avatars" accept="image/jpeg,image/png" value={docEdits.profilePhoto || ""} onBusyChange={(b) => setDocsUploadBusyCount((c) => Math.max(0, c + (b ? 1 : -1)))} onChange={(k) => setDocEdits((p) => ({ ...p, profilePhoto: k }))}/>
          <FileUpload label="Aadhaar Front" value={docEdits.aadhaar || ""} onBusyChange={(b) => setDocsUploadBusyCount((c) => Math.max(0, c + (b ? 1 : -1)))} onChange={(k) => setDocEdits((p) => ({ ...p, aadhaar: k }))}/>
          <FileUpload label="Aadhaar Back" value={docEdits.aadhaarBack || ""} onBusyChange={(b) => setDocsUploadBusyCount((c) => Math.max(0, c + (b ? 1 : -1)))} onChange={(k) => setDocEdits((p) => ({ ...p, aadhaarBack: k }))}/>
          <FileUpload label="PAN Document" value={docEdits.panDoc || ""} onBusyChange={(b) => setDocsUploadBusyCount((c) => Math.max(0, c + (b ? 1 : -1)))} onChange={(k) => setDocEdits((p) => ({ ...p, panDoc: k }))}/>
          <FileUpload label="Bank Account Proof PDF" accept="application/pdf" value={docEdits.cheque || ""} onBusyChange={(b) => setDocsUploadBusyCount((c) => Math.max(0, c + (b ? 1 : -1)))} onChange={(k) => setDocEdits((p) => ({ ...p, cheque: k }))}/>
          <FileUpload label="Qualification Certificate (Optional)" value={docEdits.certificate || ""} onBusyChange={(b) => setDocsUploadBusyCount((c) => Math.max(0, c + (b ? 1 : -1)))} onChange={(k) => setDocEdits((p) => ({ ...p, certificate: k }))}/>
          <FileUpload label="Last Salary Slip (Optional)" value={docEdits.lastSlip || ""} onBusyChange={(b) => setDocsUploadBusyCount((c) => Math.max(0, c + (b ? 1 : -1)))} onChange={(k) => setDocEdits((p) => ({ ...p, lastSlip: k }))}/>
          <FileUpload label="Joining Letter (Last Company, Optional)" value={docEdits.joiningLetter || ""} onBusyChange={(b) => setDocsUploadBusyCount((c) => Math.max(0, c + (b ? 1 : -1)))} onChange={(k) => setDocEdits((p) => ({ ...p, joiningLetter: k }))}/>
          <FileUpload label="Experience / Relieving Letter (Optional)" value={docEdits.experienceLetter || ""} onBusyChange={(b) => setDocsUploadBusyCount((c) => Math.max(0, c + (b ? 1 : -1)))} onChange={(k) => setDocEdits((p) => ({ ...p, experienceLetter: k }))}/>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={savingDocs || docsUploadBusyCount > 0} onClick={() => setDocsOpen(false)}>Cancel</Button>
            <Button type="submit" loading={savingDocs} disabled={savingDocs || docsUploadBusyCount > 0}>
              {savingDocs ? "Saving..." : docsUploadBusyCount > 0 ? "Uploading Files..." : "Save Documents"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={exitOpen} onClose={() => { if (!exiting) { setExitOpen(false); setExitStep("form"); } }} disableClose={exiting} title={exitStep === "confirm" ? "Confirm Employee Exit Summary" : "Process Employee Exit & F&F Settlement"}>
        {exitStep === "form" ? (
          <form onSubmit={handleExitReview} className="space-y-4">
            <div>
              <Label required>Resignation Date</Label>
              <Input type="date" value={resignationDate} onChange={(e) => setResignationDate(e.target.value)} required/>
            </div>
            <div>
              <Label required>Last Working Day</Label>
              <Input type="date" value={lastWorkingDay} min={resignationDate} onChange={(e) => setLastWorkingDay(e.target.value)} required/>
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
              <Button type="button" variant="outline" onClick={() => { setExitOpen(false); setExitStep("form"); }}>
                Cancel
              </Button>
              <Button type="submit" variant="danger">
                Review Exit Summary
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 p-4 space-y-2 text-sm">
              <p className="font-bold text-rose-800 dark:text-rose-200">
                Mark {emp.personal.fullName} ({emp.employeeCode}) as EXITED?
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                <div><span className="text-slate-500">Resignation Date:</span> <strong className="font-mono">{resignationDate}</strong></div>
                <div><span className="text-slate-500">Last Working Day:</span> <strong className="font-mono">{lastWorkingDay}</strong></div>
                <div className="col-span-2"><span className="text-slate-500">F&amp;F Settlement:</span> <strong className="tabular-nums">{formatINR((Number(settlementAmount) || 0) * 100)}</strong></div>
                {exitRemarks && <div className="col-span-2"><span className="text-slate-500">Remarks:</span> {exitRemarks}</div>}
              </div>
              <p className="text-xs text-rose-700 dark:text-rose-300 pt-1">
                This will disable portal access and exclude the employee from future attendance and payroll runs.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={exiting} onClick={() => setExitStep("form")}>
                Back
              </Button>
              <Button type="button" variant="danger" loading={exiting} disabled={exiting} onClick={executeExit}>
                {exiting ? "Processing Exit..." : "Confirm Exit"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => {
            if (savingDocs || savingSal || issuingLogin || togglingWorkMode)
                return;
            setConfirmAction(null);
        }}
        title={confirmAction?.type === "SAVE_DOCS"
            ? "Confirm Document Update"
            : confirmAction?.type === "ISSUE_LOGIN"
                ? (data?.portalUser ? "Reset Employee Portal Login" : "Create Employee Portal Login")
                : confirmAction?.type === "WORK_MODE"
                    ? "Change Work Mode"
                    : "Confirm Salary Structure Update"}
        message={confirmAction?.type === "SAVE_DOCS"
            ? `Save the updated documents for ${emp.personal.fullName} (${emp.employeeCode})?`
            : confirmAction?.type === "ISSUE_LOGIN"
                ? `Generate a new temporary portal password for ${emp.personal.fullName} and email it to ${emp.personal.email}?`
                : confirmAction?.type === "WORK_MODE"
                    ? `Switch ${emp.personal.fullName} (${emp.employeeCode}) to ${confirmAction.nextIsWfh ? "Work From Home (WFH — Face Scan + GPS)" : "Office (Biometric / PagarGuru)"}?`
                    : `Save the updated monthly salary structure (Gross: ${formatINR((confirmAction?.gross || 0) * 100)}) for ${emp.personal.fullName}?`}
        confirmLabel={confirmAction?.type === "ISSUE_LOGIN"
            ? "Generate & Email Login"
            : confirmAction?.type === "WORK_MODE"
                ? (confirmAction.nextIsWfh ? "Switch to WFH" : "Switch to Office")
                : "Confirm & Save"}
        loading={savingDocs || savingSal || issuingLogin || togglingWorkMode}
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
            else if (confirmAction?.type === "WORK_MODE") {
                await handleToggleWorkMode(confirmAction.nextIsWfh);
            }
        }}
      />
    </div>);
}
