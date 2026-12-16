"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const Employee_1 = require("../models/Employee");
const SalaryStructure_1 = require("../models/SalaryStructure");
const Attendance_1 = require("../models/Attendance");
const PayrollItem_1 = require("../models/PayrollItem");
const AuditLog_1 = require("../models/AuditLog");
const User_1 = require("../models/User");
const crypto_1 = require("../lib/crypto");
const storage_1 = require("../lib/storage");
const audit_1 = require("../lib/audit");
const router = (0, express_1.Router)();
async function safeSign(key) {
    if (!key)
        return null;
    try {
        return await storage_1.storageService.getSignedReadUrl(key);
    }
    catch {
        return null;
    }
}
router.get("/", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const department = String(req.query.department || "");
    const status = String(req.query.status || "");
    const search = String(req.query.search || "").trim();
    await (0, db_1.connectDB)();
    const filter = { deletedAt: null };
    if (department && department !== "ALL")
        filter["employment.department"] = department;
    if (status && status !== "ALL")
        filter.status = status;
    if (search) {
        filter.$or = [
            { employeeCode: { $regex: search, $options: "i" } },
            { "personal.fullName": { $regex: search, $options: "i" } },
            { "personal.email": { $regex: search, $options: "i" } },
            { "employment.designation": { $regex: search, $options: "i" } },
        ];
    }
    const employees = await Employee_1.Employee.find(filter)
        .select("-identity.aadhaarEnc -identity.panEnc -bank.accountEnc -identity.aadhaarHash -identity.panHash")
        .sort({ employeeCode: 1 })
        .lean();
    const salaryList = await SalaryStructure_1.SalaryStructure.find({ isActive: true }).lean();
    const salaryMap = new Map(salaryList.map((s) => [String(s.employeeId), s]));
    const enriched = employees.map((emp) => {
        const sal = salaryMap.get(String(emp._id));
        const missingDocs = [];
        if (!emp.identity?.aadhaarFrontKey)
            missingDocs.push("Aadhaar");
        if (!emp.identity?.panDocKey)
            missingDocs.push("PAN");
        if (!emp.bank?.chequeKey)
            missingDocs.push("Bank Account PDF");
        if (!emp.documents?.certificateKey && !emp.education?.certificateKey)
            missingDocs.push("Qualification Cert");
        return { ...emp, salaryStructure: sal || null, missingDocs };
    });
    res.json({ employees: enriched });
});
router.get("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const { id } = req.params;
    await (0, db_1.connectDB)();
    const emp = await Employee_1.Employee.findOne({ _id: id, deletedAt: null })
        .select("-identity.aadhaarEnc -identity.panEnc -bank.accountEnc -identity.aadhaarHash -identity.panHash")
        .lean();
    if (!emp) {
        res.status(404).json({ error: "Employee not found" });
        return;
    }
    const [salary, recentAttendance, payrollHistory, timeline] = await Promise.all([
        SalaryStructure_1.SalaryStructure.findOne({ employeeId: id, isActive: true }).lean(),
        Attendance_1.Attendance.find({ employeeId: id }).sort({ date: -1 }).limit(62).lean(),
        PayrollItem_1.PayrollItem.find({ employeeId: id, deletedAt: null })
            .sort({ month: -1 })
            .limit(12)
            .lean(),
        AuditLog_1.AuditLog.find({ entityId: id }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);
    const docUrls = {
        profilePhoto: await safeSign(emp.personal?.profilePhotoKey),
        aadhaarFront: await safeSign(emp.identity?.aadhaarFrontKey),
        aadhaarBack: await safeSign(emp.identity?.aadhaarBackKey),
        panDoc: await safeSign(emp.identity?.panDocKey),
        cheque: await safeSign(emp.bank?.chequeKey),
        lastSlip: await safeSign(emp.documents?.lastSlipKey),
        joiningLetter: await safeSign(emp.documents?.joiningLetterKey),
        experienceLetter: await safeSign(emp.documents?.experienceLetterKey),
        certificate: await safeSign(emp.documents?.certificateKey),
    };
    res.json({
        employee: emp,
        salaryStructure: salary,
        recentAttendance,
        payrollHistory,
        timeline,
        docUrls,
    });
});
router.patch("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const { id } = req.params;
    await (0, db_1.connectDB)();
    const emp = await Employee_1.Employee.findOne({ _id: id, deletedAt: null });
    if (!emp) {
        res.status(404).json({ error: "Employee not found" });
        return;
    }
    if (req.body.employment) {
        emp.employment = { ...emp.employment, ...req.body.employment };
        await emp.save();
    }
    if (req.body.salary) {
        const toPaise = (r) => Math.round((Number(r) || 0) * 100);
        const basicPaise = toPaise(req.body.salary.basicRupees);
        const hraPaise = toPaise(req.body.salary.hraRupees);
        const daPaise = toPaise(req.body.salary.daRupees);
        const allowancesPaise = toPaise(req.body.salary.allowancesRupees);
        const incentivePaise = toPaise(req.body.salary.incentiveRupees);
        const computedGross = basicPaise + hraPaise + daPaise + allowancesPaise + incentivePaise;
        const monthlyGrossPaise = computedGross > 0 ? computedGross : toPaise(req.body.salary.monthlyGrossRupees);
        if (monthlyGrossPaise <= 0) {
            res.status(400).json({ error: "Monthly gross salary must be greater than zero" });
            return;
        }
        await SalaryStructure_1.SalaryStructure.updateMany({ employeeId: id, isActive: true }, { $set: { isActive: false } });
        await SalaryStructure_1.SalaryStructure.create({
            employeeId: String(id),
            effectiveFrom: new Date().toISOString().slice(0, 10),
            monthlyGrossPaise,
            basicPaise,
            hraPaise,
            daPaise,
            allowancesPaise,
            incentivePaise,
            pfPaise: toPaise(req.body.salary.pfRupees),
            esiPaise: toPaise(req.body.salary.esiRupees),
            ptPaise: toPaise(req.body.salary.ptRupees),
            tdsPaise: toPaise(req.body.salary.tdsRupees),
            isActive: true,
            createdBy: req.user.userId,
        });
    }
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "EMPLOYEE_UPDATED",
        entityType: "Employee",
        entityId: String(id),
    });
    res.json({ ok: true });
});
router.delete("/:id", (0, auth_1.requireRole)(["ADMIN"]), async (req, res) => {
    await (0, db_1.connectDB)();
    await Employee_1.Employee.updateOne({ _id: req.params.id }, { $set: { deletedAt: new Date(), status: "INACTIVE" } });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "EMPLOYEE_SOFT_DELETED",
        entityType: "Employee",
        entityId: String(req.params.id),
    });
    res.json({ ok: true });
});
router.post("/:id/reveal", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), async (req, res) => {
    const parsed = zod_1.z
        .object({ field: zod_1.z.enum(["aadhaar", "pan", "account"]) })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid field" });
        return;
    }
    if (req.user.role === "ACCOUNTS" && parsed.data.field !== "account") {
        res.status(403).json({ error: "Accounts can only reveal bank account numbers" });
        return;
    }
    await (0, db_1.connectDB)();
    const emp = await Employee_1.Employee.findOne({
        _id: req.params.id,
        deletedAt: null,
    }).lean();
    if (!emp) {
        res.status(404).json({ error: "Employee not found" });
        return;
    }
    let value = "";
    if (parsed.data.field === "aadhaar")
        value = (0, crypto_1.decryptField)(emp.identity.aadhaarEnc);
    if (parsed.data.field === "pan")
        value = (0, crypto_1.decryptField)(emp.identity.panEnc);
    if (parsed.data.field === "account")
        value = (0, crypto_1.decryptField)(emp.bank.accountEnc);
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "EMPLOYEE_SENSITIVE_REVEAL",
        entityType: "Employee",
        entityId: String(req.params.id),
        details: { field: parsed.data.field, employeeCode: emp.employeeCode },
    });
    res.json({ value });
});
router.post("/:id/exit", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const parsed = zod_1.z
        .object({
        resignationDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        lastWorkingDay: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        settlementAmountRupees: zod_1.z.number().nonnegative(),
        exitRemarks: zod_1.z.string().optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid exit details" });
        return;
    }
    await (0, db_1.connectDB)();
    const emp = await Employee_1.Employee.findOne({ _id: req.params.id, deletedAt: null });
    if (!emp) {
        res.status(404).json({ error: "Employee not found" });
        return;
    }
    emp.status = "EXITED";
    emp.exitInfo = {
        resignationDate: parsed.data.resignationDate,
        lastWorkingDay: parsed.data.lastWorkingDay,
        settlementAmountPaise: Math.round(parsed.data.settlementAmountRupees * 100),
        exitRemarks: parsed.data.exitRemarks || "",
        exitedBy: req.user.userId,
        exitedAt: new Date(),
    };
    await emp.save();
    await User_1.User.updateMany({ employeeId: req.params.id, role: "EMPLOYEE" }, { $set: { isActive: false } });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "EMPLOYEE_EXITED",
        entityType: "Employee",
        entityId: String(req.params.id),
        details: {
            employeeCode: emp.employeeCode,
            lastWorkingDay: parsed.data.lastWorkingDay,
            settlementRupees: parsed.data.settlementAmountRupees,
        },
    });
    res.json({ ok: true, status: "EXITED" });
});
exports.default = router;
