"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.slipsRouter = exports.accountsRouter = exports.payrollRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const Employee_1 = require("../models/Employee");
const SalaryStructure_1 = require("../models/SalaryStructure");
const Attendance_1 = require("../models/Attendance");
const Holiday_1 = require("../models/Holiday");
const Settings_1 = require("../models/Settings");
const PayrollRun_1 = require("../models/PayrollRun");
const PayrollItem_1 = require("../models/PayrollItem");
const payroll_calc_1 = require("../lib/payroll-calc");
const pdf_1 = require("../lib/pdf");
const storage_1 = require("../lib/storage");
const mail_1 = require("../lib/mail");
const crypto_1 = require("../lib/crypto");
const utils_1 = require("../lib/utils");
const audit_1 = require("../lib/audit");
const notify_1 = require("../lib/notify");
const cache_1 = require("../lib/cache");
const sunday_attendance_1 = require("../lib/sunday-attendance");
const route_utils_1 = require("../lib/route-utils");
const email_template_1 = require("../lib/email-template");
const branch_1 = require("../lib/branch");
exports.payrollRouter = (0, express_1.Router)();
exports.accountsRouter = (0, express_1.Router)();
exports.slipsRouter = (0, express_1.Router)();
// --- PAYROLL ---
exports.payrollRouter.get("/", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const branch = (0, branch_1.getRequestBranch)(req);
    const filter = { deletedAt: null };
    if (req.user.role === "ACCOUNTS") {
        filter.status = { $ne: "HR_DRAFT" };
    }
    const runs = await PayrollRun_1.PayrollRun.find((0, branch_1.mergeBranchFilter)(filter, branch)).sort({ month: -1, createdAt: -1 }).lean();
    const runIds = runs.map((r) => r._id);
    const unsentAgg = runIds.length
        ? await PayrollItem_1.PayrollItem.aggregate([
            { $match: { runId: { $in: runIds }, deletedAt: null, paymentStatus: "PAID", sentBackToHr: false } },
            { $group: { _id: "$runId", count: { $sum: 1 } } },
        ])
        : [];
    const unsentMap = new Map(unsentAgg.map((a) => [String(a._id), a.count]));
    res.json({
        runs: runs.map((r) => ({ ...r, unsentPaidCount: unsentMap.get(String(r._id)) || 0 })),
        branch,
    });
}));
exports.payrollRouter.post("/calculate", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({ month: zod_1.z.string().regex(/^\d{4}-\d{2}$/) })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Valid month (YYYY-MM) is required" });
        return;
    }
    const { month } = parsed.data;
    const branch = (0, branch_1.getRequestBranch)(req);
    await (0, db_1.connectDB)();
    await (0, sunday_attendance_1.ensureSundayAttendanceAutoFilled)().catch(() => null);
    // Drop legacy unique month indexes if they exist without branch so Ahmedabad and Chennai drafts coexist
    try {
        const idxs = await PayrollRun_1.PayrollRun.collection.indexes();
        const uniqueMonthIdx = idxs.find((i) => i.name === "month_1" && i.unique);
        if (uniqueMonthIdx) {
            await PayrollRun_1.PayrollRun.collection.dropIndex("month_1");
        }
        const oldDraftIdx = idxs.find((i) => i.name === "uniq_hr_draft_month" && !i.key?.branch);
        if (oldDraftIdx) {
            await PayrollRun_1.PayrollRun.collection.dropIndex("uniq_hr_draft_month");
            await PayrollRun_1.PayrollRun.collection.createIndex(
                { month: 1, branch: 1 },
                { name: "uniq_hr_draft_month", unique: true, partialFilterExpression: { status: "HR_DRAFT", deletedAt: null } }
            );
        }
    }
    catch {
        // Ignore if index already dropped or recreated
    }
    const [existingDraftRun, nonDraftRun] = await Promise.all([
        PayrollRun_1.PayrollRun.findOne((0, branch_1.mergeBranchFilter)({ month, status: "HR_DRAFT", deletedAt: null }, branch)),
        PayrollRun_1.PayrollRun.findOne((0, branch_1.mergeBranchFilter)({ month, status: { $ne: "HR_DRAFT" }, deletedAt: null }, branch)).select("_id status").lean(),
    ]);
    if (nonDraftRun) {
        res.status(400).json({
            error: `Payroll for ${month} (${branch_1.BRANCH_LABELS[branch]}) has already been submitted to Accounts.`,
        });
        return;
    }
    const [settings, holidays, employees, salaryStructures] = await Promise.all([
        (0, cache_1.getCachedSettings)(),
        Holiday_1.Holiday.find({ date: { $regex: `^${month}` } }).select("date -_id").lean(),
        Employee_1.Employee.find((0, branch_1.mergeBranchFilter)({
            deletedAt: null,
            $or: [
                { status: "ACTIVE" },
                {
                    status: "EXITED",
                    "exitInfo.lastWorkingDay": { $gte: `${month}-01` },
                },
            ],
        }, branch))
            .select("employeeCode personal.fullName personal.email employment.department employment.designation employment.dateOfJoining exitInfo.lastWorkingDay")
            .lean(),
        SalaryStructure_1.SalaryStructure.find({ isActive: true }).lean(),
    ]);
    if (employees.length === 0) {
        res.status(400).json({ error: `No eligible ${branch_1.BRANCH_LABELS[branch]} employees found for ${month}.` });
        return;
    }
    const empIds = employees.map((e) => e._id);
    const attendances = await Attendance_1.Attendance.find({ month, employeeId: { $in: empIds } }).select("employeeId date status overtimeHours lateMark earlyGoing inTime outTime -_id").lean();
    const salaryMap = new Map(salaryStructures.map((s) => [String(s.employeeId), s]));
    const attByEmp = new Map();
    for (const att of attendances) {
        const key = String(att.employeeId);
        if (!attByEmp.has(key))
            attByEmp.set(key, []);
        attByEmp.get(key).push(att);
    }
    const holidayDates = holidays.map((h) => h.date);
    const weeklyOffDays = settings?.weeklyOffDays || [0];
    const workingDaysMode = settings?.workingDaysMode || "calendar_days";
    const latePenalty = settings?.latePenaltyPerMarkPaise ?? 25000;
    const otRate = settings?.overtimeHourlyRatePaise ?? 30000;
    const result = await (0, db_1.withTransaction)(async (session) => {
        let run = existingDraftRun;
        if (!run) {
            try {
                run = await PayrollRun_1.PayrollRun.findOneAndUpdate(
                    (0, branch_1.mergeBranchFilter)({ month, status: "HR_DRAFT", deletedAt: null }, branch),
                    {
                        $setOnInsert: {
                            month,
                            branch,
                            status: "HR_DRAFT",
                            calculatedBy: req.user.userId,
                            calculatedAt: new Date(),
                        },
                    },
                    { upsert: true, new: true, session: session ?? undefined }
                );
            }
            catch (err) {
                if (err?.code === 11000) {
                    run = await PayrollRun_1.PayrollRun.findOne((0, branch_1.mergeBranchFilter)({ month, status: "HR_DRAFT", deletedAt: null }, branch)).session(session ?? null);
                }
                else {
                    throw err;
                }
            }
        }
        const oldItems = await PayrollItem_1.PayrollItem.find({
            runId: run._id,
            deletedAt: null,
        })
            .session(session ?? null)
            .lean();
        const oldMap = new Map(oldItems.map((i) => [String(i.employeeId), i]));
        let totalGrossPaise = 0;
        let totalDeductionsPaise = 0;
        let totalNetPaise = 0;
        let employeeCount = 0;
        const activeEmpIdsInRun = [];
        const bulkOps = [];
        for (const emp of employees) {
            const sal = salaryMap.get(String(emp._id));
            if (!sal)
                continue;
            activeEmpIdsInRun.push(emp._id);
            const prev = oldMap.get(String(emp._id));
            const empAtt = attByEmp.get(String(emp._id)) || [];
            const calc = (0, payroll_calc_1.calculateEmployeePayroll)({
                month,
                dateOfJoining: emp.employment.dateOfJoining,
                lastWorkingDay: emp.exitInfo?.lastWorkingDay,
                monthlyGrossPaise: sal.monthlyGrossPaise,
                basicPaise: sal.basicPaise,
                hraPaise: sal.hraPaise,
                variablePaise: sal.variablePaise ?? sal.daPaise ?? 0,
                allowancesPaise: sal.allowancesPaise,
                incentivePaise: sal.incentivePaise || 0,
                weeklyIncentivePaise: sal.weeklyIncentivePaise || 0,
                pfPaise: sal.pfPaise,
                esiPaise: sal.esiPaise,
                ptPaise: sal.ptPaise,
                tdsPaise: sal.tdsPaise,
                workingDaysMode,
                weeklyOffDays,
                holidayDates,
                latePenaltyPerMarkPaise: latePenalty,
                overtimeHourlyRatePaise: otRate,
                attendanceRecords: empAtt.map((a) => ({
                    date: a.date,
                    status: a.status,
                    overtimeHours: a.overtimeHours,
                    lateMark: a.lateMark,
                    earlyGoing: a.earlyGoing,
                    inTime: a.inTime,
                    outTime: a.outTime,
                })),
                adjustments: prev
                    ? {
                        bonusPaise: prev.bonusPaise,
                        incentivesPaise: prev.incentivesPaise,
                        reimbursementsPaise: prev.reimbursementsPaise,
                        advanceEmiPaise: prev.advanceEmiPaise,
                        otherDeductionsPaise: prev.otherDeductionsPaise,
                    }
                    : undefined,
            });
            bulkOps.push({
                updateOne: {
                    filter: { runId: run._id, employeeId: emp._id, deletedAt: null },
                    update: {
                        $set: {
                            month,
                            branch,
                            employeeCode: emp.employeeCode,
                            employeeName: emp.personal.fullName,
                            employeeEmail: emp.personal.email,
                            department: emp.employment.department,
                            designation: emp.employment.designation,
                            monthlyGrossPaise: sal.monthlyGrossPaise,
                            ...calc,
                        },
                    },
                    upsert: true,
                },
            });
            totalGrossPaise +=
                calc.grossEarnedPaise +
                    calc.overtimePaise +
                    calc.bonusPaise +
                    calc.incentivesPaise +
                    calc.reimbursementsPaise;
            totalDeductionsPaise += calc.totalDeductionsPaise;
            totalNetPaise += calc.netPayPaise;
            employeeCount++;
        }
        if (bulkOps.length > 0) {
            await PayrollItem_1.PayrollItem.bulkWrite(bulkOps, { session: session ?? undefined });
        }
        await PayrollItem_1.PayrollItem.deleteMany({
            runId: run._id,
            employeeId: { $nin: activeEmpIdsInRun },
        }, { session: session ?? undefined });
        run.totalGrossPaise = totalGrossPaise;
        run.totalDeductionsPaise = totalDeductionsPaise;
        run.totalNetPaise = totalNetPaise;
        run.employeeCount = employeeCount;
        run.calculatedBy = req.user.userId;
        run.calculatedAt = new Date();
        await run.save({ session: session ?? undefined });
        return run;
    });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "PAYROLL_CALCULATED",
        entityType: "PayrollRun",
        entityId: String(result._id),
        details: { month, branch, employeeCount: result.employeeCount },
    });
    res.json({ run: result });
}));
// --- EMPLOYEE OWN SLIPS ---
exports.payrollRouter.get("/my-slips", (0, auth_1.requireRole)(["EMPLOYEE"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    if (!req.user.employeeId) {
        res.json({ slips: [] });
        return;
    }
    await (0, db_1.connectDB)();
    const slips = await PayrollItem_1.PayrollItem.find({
        employeeId: req.user.employeeId,
        paymentStatus: "PAID",
        deletedAt: null,
    })
        .sort({ month: -1 })
        .limit(24)
        .lean();
    res.json({ slips });
}));
exports.payrollRouter.get("/:runId", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), (0, route_utils_1.validateObjectIdParam)("runId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const run = await PayrollRun_1.PayrollRun.findOne({
        _id: req.params.runId,
        deletedAt: null,
    }).lean();
    if (!run) {
        res.status(404).json({ error: "Payroll run not found" });
        return;
    }
    if (req.user.role === "ACCOUNTS" && run.status === "HR_DRAFT") {
        res.status(403).json({
            error: "Forbidden: Accounts cannot view HR Draft payroll runs",
        });
        return;
    }
    const items = await PayrollItem_1.PayrollItem.find({
        runId: req.params.runId,
        deletedAt: null,
    })
        .sort({ employeeCode: 1 })
        .lean();
    const empIds = items.map((i) => i.employeeId);
    const emps = await Employee_1.Employee.find({ _id: { $in: empIds } })
        .select("bank.bankName bank.accountMasked bank.ifsc bank.holderName bank.branch bank.chequeKey")
        .lean();
    const bankEntries = await Promise.all(emps.map(async (e) => {
        const b = e.bank ? { ...e.bank } : null;
        if (b?.chequeKey) {
            try {
                b.chequeUrl = await storage_1.storageService.getSignedReadUrl(b.chequeKey);
            }
            catch {
                b.chequeUrl = "";
            }
        }
        return [String(e._id), b];
    }));
    const bankMap = new Map(bankEntries);
    res.json({
        run,
        items: items.map((item) => ({
            ...item,
            bank: bankMap.get(String(item.employeeId)) || null,
        })),
    });
}));
exports.payrollRouter.patch("/:runId/items/:itemId", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), (0, route_utils_1.validateObjectIdParam)("runId", "itemId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({
        bonusRupees: zod_1.z.number().nonnegative().optional(),
        incentivesRupees: zod_1.z.number().nonnegative().optional(),
        reimbursementsRupees: zod_1.z.number().nonnegative().optional(),
        advanceEmiRupees: zod_1.z.number().nonnegative().optional(),
        otherDeductionsRupees: zod_1.z.number().nonnegative().optional(),
        adjustmentRemark: zod_1.z.string().min(3, "Adjustment remark is mandatory"),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({
            error: parsed.error.issues[0]?.message || "Invalid adjustment",
        });
        return;
    }
    const { runId, itemId } = req.params;
    await (0, db_1.connectDB)();
    const run = await PayrollRun_1.PayrollRun.findOne({ _id: runId, deletedAt: null });
    if (!run) {
        res.status(404).json({ error: "Payroll run not found" });
        return;
    }
    if (req.user.role === "HR" && run.status !== "HR_DRAFT") {
        res.status(403).json({
            error: "HR cannot edit payroll after sending to Accounts",
        });
        return;
    }
    if (req.user.role === "ACCOUNTS" && run.status === "HR_DRAFT") {
        res.status(403).json({ error: "Accounts cannot edit an HR Draft run" });
        return;
    }
    const item = await PayrollItem_1.PayrollItem.findOne({ _id: itemId, runId, deletedAt: null });
    if (!item || item.paymentStatus === "PAID") {
        res.status(400).json({ error: "Item not found or already paid" });
        return;
    }
    const toPaise = (r) => typeof r === "number" ? Math.round(r * 100) : undefined;
    await (0, db_1.withTransaction)(async (session) => {
        if (toPaise(parsed.data.bonusRupees) !== undefined)
            item.bonusPaise = toPaise(parsed.data.bonusRupees);
        if (toPaise(parsed.data.incentivesRupees) !== undefined)
            item.incentivesPaise = toPaise(parsed.data.incentivesRupees);
        if (toPaise(parsed.data.reimbursementsRupees) !== undefined)
            item.reimbursementsPaise = toPaise(parsed.data.reimbursementsRupees);
        if (toPaise(parsed.data.advanceEmiRupees) !== undefined)
            item.advanceEmiPaise = toPaise(parsed.data.advanceEmiRupees);
        if (toPaise(parsed.data.otherDeductionsRupees) !== undefined)
            item.otherDeductionsPaise = toPaise(parsed.data.otherDeductionsRupees);
        item.adjustmentRemark = parsed.data.adjustmentRemark;
        item.totalDeductionsPaise =
            item.pfPaise +
                item.esiPaise +
                item.ptPaise +
                item.tdsPaise +
                item.advanceEmiPaise +
                item.latePenaltyPaise +
                item.otherDeductionsPaise;
        const totalEarnings = item.grossEarnedPaise +
            item.overtimePaise +
            item.bonusPaise +
            item.incentivesPaise +
            item.reimbursementsPaise;
        item.netPayPaise = Math.max(0, totalEarnings - item.totalDeductionsPaise);
        await item.save({ session: session ?? undefined });
        const allItems = await PayrollItem_1.PayrollItem.find({ runId, deletedAt: null })
            .session(session ?? null)
            .lean();
        run.totalGrossPaise = allItems.reduce((s, i) => s +
            i.grossEarnedPaise +
            i.overtimePaise +
            i.bonusPaise +
            i.incentivesPaise +
            i.reimbursementsPaise, 0);
        run.totalDeductionsPaise = allItems.reduce((s, i) => s + i.totalDeductionsPaise, 0);
        run.totalNetPaise = allItems.reduce((s, i) => s + i.netPayPaise, 0);
        await run.save({ session: session ?? undefined });
    });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "PAYROLL_ITEM_ADJUSTED",
        entityType: "PayrollItem",
        entityId: String(itemId),
        details: {
            employeeCode: item.employeeCode,
            remark: parsed.data.adjustmentRemark,
        },
    });
    res.json({ item });
}));
exports.payrollRouter.post("/:runId/send-to-accounts", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("runId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const run = await PayrollRun_1.PayrollRun.findOne({
        _id: req.params.runId,
        deletedAt: null,
    });
    if (!run || run.status !== "HR_DRAFT" || run.employeeCount === 0) {
        res.status(400).json({ error: "Payroll run cannot be sent" });
        return;
    }
    await (0, db_1.withTransaction)(async (session) => {
        run.status = "SENT_TO_ACCOUNTS";
        run.sentToAccountsBy = req.user.userId;
        run.sentToAccountsAt = new Date();
        run.returnRemarks = "";
        await run.save({ session: session ?? undefined });
        // Per-person attendance lock: lock ONLY employees included in this sent payroll run
        await PayrollItem_1.PayrollItem.updateMany({ runId: req.params.runId, deletedAt: null }, { $set: { attendanceLocked: true, attendanceUnlockedReason: "" } }, { session: session ?? undefined });
    });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "PAYROLL_SENT_TO_ACCOUNTS",
        entityType: "PayrollRun",
        entityId: String(req.params.runId),
        details: { month: run.month },
    });
    await (0, notify_1.createNotification)({
        targetRole: "ACCOUNTS",
        title: "Payroll Report Received",
        message: `HR sent payroll for ${run.month} (${run.employeeCount} employees) for verification & payout.`,
        type: "INFO",
        link: "/accounts",
    });
    res.json({ run });
}));
exports.payrollRouter.post("/:runId/return-to-hr", (0, auth_1.requireRole)(["ADMIN", "ACCOUNTS"]), (0, route_utils_1.validateObjectIdParam)("runId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({ remarks: zod_1.z.string().min(3, "Return remarks are required") })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Remarks required" });
        return;
    }
    await (0, db_1.connectDB)();
    const run = await PayrollRun_1.PayrollRun.findOne({
        _id: req.params.runId,
        deletedAt: null,
    });
    if (!run) {
        res.status(404).json({ error: "Not found" });
        return;
    }
    const anyPaid = await PayrollItem_1.PayrollItem.exists({
        runId: req.params.runId,
        paymentStatus: "PAID",
        deletedAt: null,
    });
    if (anyPaid) {
        res
            .status(400)
            .json({ error: "Cannot return to HR after payments are marked" });
        return;
    }
    run.status = "HR_DRAFT";
    run.returnRemarks = parsed.data.remarks;
    run.returnedBy = req.user.userId;
    run.returnedAt = new Date();
    await run.save();
    await PayrollItem_1.PayrollItem.updateMany({ runId: req.params.runId, deletedAt: null }, { $set: { attendanceLocked: false, attendanceUnlockedReason: "Payroll returned to HR by Accounts" } });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "PAYROLL_RETURNED_TO_HR",
        entityType: "PayrollRun",
        entityId: String(req.params.runId),
        details: { month: run.month, remarks: parsed.data.remarks },
    });
    await (0, notify_1.createNotification)({
        targetRole: "HR",
        title: "Payroll Returned by Accounts",
        message: `Payroll for ${run.month} returned: ${parsed.data.remarks}`,
        type: "WARNING",
        link: "/payroll",
    });
    res.json({ run });
}));
// --- ACCOUNTS ---
exports.accountsRouter.post("/:runId/verify", (0, auth_1.requireRole)(["ADMIN", "ACCOUNTS"]), (0, route_utils_1.validateObjectIdParam)("runId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({ itemIds: zod_1.z.array(zod_1.z.string()).min(1) })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Select at least one item" });
        return;
    }
    await (0, db_1.connectDB)();
    const run = await PayrollRun_1.PayrollRun.findOne({
        _id: req.params.runId,
        deletedAt: null,
    });
    if (!run || run.status === "HR_DRAFT") {
        res.status(400).json({ error: "Payroll run not available for Accounts" });
        return;
    }
    await PayrollItem_1.PayrollItem.updateMany({ _id: { $in: parsed.data.itemIds }, runId: req.params.runId, deletedAt: null }, { $set: { verifiedByAccounts: true, verifiedAt: new Date() } });
    if (run.status === "SENT_TO_ACCOUNTS") {
        run.status = "UNDER_REVIEW";
        await run.save();
    }
    res.json({ ok: true });
}));
async function buildAndSaveSlipForItem(item, emp, settings, companyLogoBuffer, brandKey = "CORPORATE_MART") {
    const brandMeta = (0, pdf_1.resolveBrandMeta)(brandKey);
    const pdfBuffer = await (0, pdf_1.generateSalarySlipPdf)({
        brand: brandMeta.key,
        companyName: brandMeta.legalName,
        companyAddress: settings?.companyAddress || "",
        companyEmail: settings?.companyEmail,
        companyLogoBuffer: brandMeta.isTenderMart ? null : companyLogoBuffer,
        month: item.month,
        employeeCode: item.employeeCode,
        employeeName: item.employeeName,
        department: item.department,
        designation: item.designation,
        dateOfJoining: emp?.employment?.dateOfJoining || "",
        panMasked: emp?.identity?.panMasked,
        bankName: emp?.bank?.bankName,
        accountMasked: emp?.bank?.accountMasked,
        totalDaysInMonth: item.totalDaysInMonth,
        workingDaysBasis: item.workingDaysBasis || item.totalDaysInMonth,
        payableDays: item.payableDays,
        presentDays: item.presentDays,
        paidLeaveDays: item.paidLeaveDays,
        unpaidLeaveDays: item.unpaidLeaveDays,
        basicEarnedPaise: item.basicEarnedPaise,
        hraEarnedPaise: item.hraEarnedPaise,
        variableEarnedPaise: item.variableEarnedPaise ?? item.daEarnedPaise ?? 0,
        allowancesEarnedPaise: item.allowancesEarnedPaise,
        incentiveEarnedPaise: item.incentiveEarnedPaise || 0,
        weeklyIncentiveEarnedPaise: item.weeklyIncentiveEarnedPaise || 0,
        overtimePaise: item.overtimePaise,
        bonusPaise: item.bonusPaise,
        incentivesPaise: item.incentivesPaise,
        reimbursementsPaise: item.reimbursementsPaise,
        grossEarnedPaise: item.grossEarnedPaise,
        pfPaise: item.pfPaise,
        esiPaise: item.esiPaise,
        ptPaise: item.ptPaise,
        tdsPaise: item.tdsPaise,
        advanceEmiPaise: item.advanceEmiPaise,
        latePenaltyPaise: item.latePenaltyPaise,
        otherDeductionsPaise: item.otherDeductionsPaise,
        totalDeductionsPaise: item.totalDeductionsPaise,
        netPayPaise: item.netPayPaise,
        paymentDate: item.paymentDate,
        paymentMode: item.paymentMode,
        utrReference: item.utrReference,
    });
    const slipKey = `slips/${item.month}/${String(item.employeeId)}-${item.employeeCode}-${item.month}.pdf`;
    await storage_1.storageService.saveBuffer(slipKey, pdfBuffer, "application/pdf");
    item.slipFileKey = slipKey;
    item.slipGeneratedAt = new Date();
    return pdfBuffer;
}

exports.accountsRouter.post("/:runId/mark-paid", (0, auth_1.requireRole)(["ADMIN", "ACCOUNTS"]), (0, route_utils_1.validateObjectIdParam)("runId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({
        itemIds: zod_1.z.array(zod_1.z.string()).min(1),
        paymentDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        paymentMode: zod_1.z.enum(["BANK_TRANSFER", "UPI", "CHEQUE"]),
        utrReference: zod_1.z.string().min(3, "UTR / Transaction Reference is required"),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({
            error: parsed.error.issues[0]?.message || "Invalid payment details",
        });
        return;
    }
    await (0, db_1.connectDB)();
    const run = await PayrollRun_1.PayrollRun.findOne({
        _id: req.params.runId,
        deletedAt: null,
    });
    if (!run || run.status === "HR_DRAFT") {
        res.status(400).json({ error: "Payroll run is not ready for payment" });
        return;
    }
    const items = await PayrollItem_1.PayrollItem.find({
        _id: { $in: parsed.data.itemIds },
        runId: req.params.runId,
        paymentStatus: "UNPAID",
        deletedAt: null,
    });
    if (items.length === 0) {
        res.status(400).json({ error: "No unpaid items found in selection" });
        return;
    }
    const updatedRunStatus = await (0, db_1.withTransaction)(async (session) => {
        for (const item of items) {
            item.paymentStatus = "PAID";
            item.verifiedByAccounts = true;
            item.paymentDate = parsed.data.paymentDate;
            item.paymentMode = parsed.data.paymentMode;
            item.utrReference = parsed.data.utrReference;
            item.paidBy = req.user.userId;
            item.paidAt = new Date();
            await item.save({ session: session ?? undefined });
        }
        const unpaidCount = await PayrollItem_1.PayrollItem.countDocuments({ runId: req.params.runId, paymentStatus: "UNPAID", deletedAt: null }, { session: session ?? undefined });
        run.status = unpaidCount === 0 ? "FULLY_PAID" : "PARTIALLY_PAID";
        await run.save({ session: session ?? undefined });
        return run.status;
    });
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "SALARY_MARKED_PAID",
        entityType: "PayrollRun",
        entityId: String(req.params.runId),
        details: {
            month: run.month,
            count: items.length,
            utrReference: parsed.data.utrReference,
        },
    });
    await (0, notify_1.createNotification)({
        targetRole: "ADMIN",
        title: "Salary Payout Processed",
        message: `${items.length} employee(s) marked PAID for ${run.month} (${updatedRunStatus}).`,
        type: "SUCCESS",
        link: "/accounts",
    });
    res.json({ ok: true, paidCount: items.length, runStatus: updatedRunStatus });
}));
exports.accountsRouter.post("/:runId/send-to-hr", (0, auth_1.requireRole)(["ADMIN", "ACCOUNTS"]), (0, route_utils_1.validateObjectIdParam)("runId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const run = await PayrollRun_1.PayrollRun.findOne({
        _id: req.params.runId,
        deletedAt: null,
    });
    if (!run || run.status === "HR_DRAFT") {
        res.status(400).json({ error: "Payroll run not found" });
        return;
    }
    const paidCount = await PayrollItem_1.PayrollItem.countDocuments({
        runId: req.params.runId,
        paymentStatus: "PAID",
        deletedAt: null,
    });
    if (paidCount === 0) {
        res.status(400).json({ error: "Mark at least one employee as Paid before sending back to HR" });
        return;
    }
    const now = new Date();
    await PayrollItem_1.PayrollItem.updateMany({ runId: req.params.runId, paymentStatus: "PAID", deletedAt: null }, { $set: { sentBackToHr: true, sentBackToHrAt: now } });
    run.paidDetailsSentToHrAt = now;
    run.paidDetailsSentToHrBy = req.user.userId;
    await run.save();
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "PAID_DETAILS_SENT_TO_HR",
        entityType: "PayrollRun",
        entityId: String(req.params.runId),
        details: { month: run.month, paidCount },
    });
    await (0, notify_1.createNotification)({
        targetRole: "HR",
        title: "Paid Employee Details Received from Accounts",
        message: `Accounts verified and paid ${paidCount} employee(s) for ${run.month}. You can now send salary slip emails.`,
        type: "SUCCESS",
        link: "/payroll",
    });
    res.json({ ok: true, paidCount });
}));
function safeCsvCell(val) {
    let s = String(val ?? "");
    if (/^[=+\-@\t\r]/.test(s)) {
        s = `'${s}`;
    }
    return `"${s.replace(/"/g, '""')}"`;
}
exports.accountsRouter.get("/:runId/bank-csv", (0, auth_1.requireRole)(["ADMIN", "ACCOUNTS"]), (0, route_utils_1.validateObjectIdParam)("runId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const run = await PayrollRun_1.PayrollRun.findOne({
        _id: req.params.runId,
        deletedAt: null,
    }).lean();
    if (!run || run.status === "HR_DRAFT") {
        res.status(404).json({ error: "Not found" });
        return;
    }
    const items = await PayrollItem_1.PayrollItem.find({
        runId: req.params.runId,
        deletedAt: null,
    })
        .sort({ employeeCode: 1 })
        .lean();
    const emps = await Employee_1.Employee.find({
        _id: { $in: items.map((i) => i.employeeId) },
    }).lean();
    const empMap = new Map(emps.map((e) => [String(e._id), e]));
    const rows = [
        ["EmployeeCode", "BeneficiaryName", "AccountNumber", "IFSC", "BankName", "AmountINR", "PaymentStatus"].join(","),
    ];
    for (const item of items) {
        const emp = empMap.get(String(item.employeeId));
        let acct = "";
        if (emp?.bank?.accountEnc) {
            try {
                acct = (0, crypto_1.decryptField)(emp.bank.accountEnc);
            }
            catch {
                acct = "";
            }
        }
        rows.push([
            safeCsvCell(item.employeeCode),
            safeCsvCell(emp?.bank?.holderName || item.employeeName || ""),
            safeCsvCell(acct),
            safeCsvCell(emp?.bank?.ifsc || ""),
            safeCsvCell(emp?.bank?.bankName || ""),
            ((Number(item.netPayPaise) || 0) / 100).toFixed(2),
            safeCsvCell(item.paymentStatus),
        ].join(","));
    }
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "BANK_TRANSFER_CSV_EXPORTED",
        entityType: "PayrollRun",
        entityId: String(req.params.runId),
        details: { month: run.month, rows: items.length },
    });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="bank-transfer-${run.month}.csv"`);
    res.send(rows.join("\n"));
}));
// --- SLIPS ---
exports.slipsRouter.get("/:itemId/download", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"]), (0, route_utils_1.validateObjectIdParam)("itemId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const item = await PayrollItem_1.PayrollItem.findOne({
        _id: req.params.itemId,
        deletedAt: null,
    });
    if (!item) {
        res.status(404).json({ error: "Salary slip record not found" });
        return;
    }
    if (req.user.role === "EMPLOYEE" && String(item.employeeId) !== String(req.user.employeeId)) {
        res.status(403).json({ error: "Forbidden: you can only access your own salary slips" });
        return;
    }
    const requestedBrand = req.query.brand === "TENDER_MART" ? "TENDER_MART" : (req.query.brand === "CORPORATE_MART" ? "CORPORATE_MART" : "");
    let buffer = null;
    if (!requestedBrand && item.slipFileKey && item.slipFileKey !== "onboarding/demo-doc.pdf") {
        try {
            const existing = await storage_1.storageService.readBuffer(item.slipFileKey);
            if (existing && existing.length > 500) {
                buffer = existing;
            }
        }
        catch {
            buffer = null;
        }
    }
    if (!buffer) {
        if (item.paymentStatus !== "PAID") {
            res.status(404).json({ error: "Salary slip is not available until payment is completed" });
            return;
        }
        const [emp, settings] = await Promise.all([
            Employee_1.Employee.findById(item.employeeId).lean(),
            (0, cache_1.getCachedSettings)(),
        ]);
        let companyLogoBuffer = null;
        if (settings?.companyLogoKey) {
            try {
                companyLogoBuffer = await storage_1.storageService.readBuffer(settings.companyLogoKey);
            }
            catch {
                companyLogoBuffer = null;
            }
        }
        buffer = await buildAndSaveSlipForItem(item, emp, settings, companyLogoBuffer, requestedBrand || "CORPORATE_MART");
        if (!requestedBrand && (item.slipStatus === "NOT_GENERATED" || item.slipStatus === "FAILED")) {
            item.slipStatus = "GENERATED";
            await item.save();
        }
    }
    const disposition = req.query.view === "1" ? "inline" : "attachment";
    const filePrefix = requestedBrand === "TENDER_MART" ? "TenderMart-" : "";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", String(buffer.length));
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Disposition", `${disposition}; filename="${filePrefix}Payslip-${item.employeeCode}-${item.month}.pdf"`);
    res.send(buffer);
}));
exports.slipsRouter.post("/:itemId/regenerate", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), (0, route_utils_1.validateObjectIdParam)("itemId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const item = await PayrollItem_1.PayrollItem.findOne({
        _id: req.params.itemId,
        deletedAt: null,
    });
    if (!item || item.paymentStatus !== "PAID") {
        res.status(400).json({ error: "Paid payroll item not found" });
        return;
    }
    const [emp, settings] = await Promise.all([
        Employee_1.Employee.findById(item.employeeId).lean(),
        Settings_1.Settings.findOne({ key: "default" }).lean(),
    ]);
    let companyLogoBuffer = null;
    if (settings?.companyLogoKey) {
        try {
            companyLogoBuffer = await storage_1.storageService.readBuffer(settings.companyLogoKey);
        }
        catch {
            companyLogoBuffer = null;
        }
    }
    await buildAndSaveSlipForItem(item, emp, settings, companyLogoBuffer);
    if (item.slipStatus === "NOT_GENERATED" || item.slipStatus === "FAILED") {
        item.slipStatus = "GENERATED";
    }
    await item.save();
    res.json({ ok: true, slipStatus: item.slipStatus });
}));
exports.slipsRouter.post("/:itemId/send", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("itemId"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const item = await PayrollItem_1.PayrollItem.findOne({
        _id: req.params.itemId,
        deletedAt: null,
    });
    if (!item || item.paymentStatus !== "PAID" || !item.sentBackToHr) {
        res.status(400).json({
            error: "Accounts must verify, mark Paid, and send employee details back to HR first",
        });
        return;
    }
    try {
        const [emp, settings] = await Promise.all([
            Employee_1.Employee.findById(item.employeeId).lean(),
            (0, cache_1.getCachedSettings)(),
        ]);
        let companyLogoBuffer = null;
        if (settings?.companyLogoKey) {
            try {
                companyLogoBuffer = await storage_1.storageService.readBuffer(settings.companyLogoKey);
            }
            catch {
                companyLogoBuffer = null;
            }
        }
        const recipientEmail = emp?.personal?.email || item.employeeEmail;
        const brandMeta = (0, pdf_1.resolveBrandMeta)(req.body?.brand || "CORPORATE_MART");
        const emailCompanyName = brandMeta.isTenderMart ? brandMeta.wordmark : (settings?.companyName || "corporate-mart");
        const pdfBuffer = await buildAndSaveSlipForItem(item, emp, settings, companyLogoBuffer, brandMeta.key);
        const mailRes = await mail_1.mailService.send({
            to: recipientEmail,
            subject: `Salary Slip for ${item.month} · ${emailCompanyName}`,
            html: (0, email_template_1.buildBrandedEmail)({
                companyName: emailCompanyName,
                companyAddress: settings?.companyAddress || undefined,
                title: "Monthly Salary Slip",
                subtitle: `Pay Period: ${item.month}`,
                greeting: `Dear <strong>${(0, email_template_1.escHtml)(item.employeeName)}</strong>,`,
                intro: `Your salary for <strong>${(0, email_template_1.escHtml)(item.month)}</strong> has been processed and disbursed. Please find your official PDF Salary Slip attached to this email.`,
                details: [
                    { label: "Employee ID", value: item.employeeCode },
                    { label: "Net Salary Paid", value: (0, utils_1.formatINR)(item.netPayPaise) },
                    { label: "Payment Mode", value: item.paymentMode || "BANK_TRANSFER" },
                    { label: "Payment Date", value: item.paymentDate || "-" },
                    { label: "UTR / Transaction Ref", value: item.utrReference || "-" },
                ],
                bodyHtml: `<p style="margin:0;">You can also view and download all your monthly payslips anytime from the Employee Self-Service Portal.</p>`,
                signOff: "Payroll & Accounts Team",
                footerNote: "This is a confidential payroll communication. Please contact HR/Accounts if you notice any discrepancy.",
            }),
            attachments: [
                {
                    filename: `${brandMeta.filenamePrefix}-Payslip-${item.employeeCode}-${item.month}.pdf`,
                    content: pdfBuffer,
                    contentType: "application/pdf",
                },
            ],
        });
        item.slipStatus = "SENT";
        item.slipError = "";
        item.slipSentAt = new Date();
        await item.save();
        await (0, audit_1.recordAuditLog)({
            actor: req.user,
            action: "SALARY_SLIP_GENERATED_AND_SENT",
            entityType: "PayrollItem",
            entityId: String(req.params.itemId),
            details: { email: item.employeeEmail, month: item.month },
        });
        res.json({
            ok: true,
            slipStatus: item.slipStatus,
            previewFile: mailRes.previewFile,
        });
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to send email";
        item.slipStatus = "FAILED";
        item.slipError = msg;
        await item.save().catch(() => null);
        res.status(500).json({ error: msg });
    }
}));
exports.slipsRouter.post("/send-batch", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    try {
        const parsed = zod_1.z
            .object({
            runId: zod_1.z.string().min(1),
            retryFailed: zod_1.z.boolean().optional().default(false),
            excludeIds: zod_1.z.array(zod_1.z.string()).optional().default([]),
        })
            .safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "runId is required" });
            return;
        }
        await (0, db_1.connectDB)();
        const run = await PayrollRun_1.PayrollRun.findOne({
            _id: parsed.data.runId,
            deletedAt: null,
        });
        if (!run) {
            res.status(404).json({ error: "Payroll run not found" });
            return;
        }
        const excludeIds = Array.isArray(parsed.data.excludeIds)
            ? parsed.data.excludeIds.filter((id) => /^[0-9a-fA-F]{24}$/.test(String(id)))
            : [];
        const baseEligible = {
            runId: run._id,
            paymentStatus: "PAID",
            sentBackToHr: true,
            deletedAt: null,
            ...(excludeIds.length ? { _id: { $nin: excludeIds } } : {}),
        };
        const [unsentItems, totalPaid] = await Promise.all([
            PayrollItem_1.PayrollItem.find({
                ...baseEligible,
                slipStatus: { $in: ["NOT_GENERATED", "GENERATED"] },
            }).limit(5),
            PayrollItem_1.PayrollItem.countDocuments({
                runId: run._id,
                paymentStatus: "PAID",
                sentBackToHr: true,
                deletedAt: null,
            }),
        ]);
        let pendingItems = unsentItems;
        if (pendingItems.length < 5 && parsed.data.retryFailed) {
            const failedItems = await PayrollItem_1.PayrollItem.find({
                ...baseEligible,
                slipStatus: "FAILED",
            }).limit(5 - pendingItems.length);
            pendingItems = [...pendingItems, ...failedItems];
        }
        if (totalPaid === 0) {
            res
                .status(400)
                .json({ error: "No paid employees sent back from Accounts yet" });
            return;
        }
        const [settings, employees] = await Promise.all([
            (0, cache_1.getCachedSettings)(),
            Employee_1.Employee.find({ _id: { $in: pendingItems.map((i) => i.employeeId) } }).lean(),
        ]);
        const empMap = new Map(employees.map((e) => [String(e._id), e]));
        let companyLogoBuffer = null;
        if (settings?.companyLogoKey) {
            try {
                companyLogoBuffer = await storage_1.storageService.readBuffer(settings.companyLogoKey);
            }
            catch {
                companyLogoBuffer = null;
            }
        }
        let sentNow = 0;
        let failedNow = 0;
        const errors = [];
        await Promise.all(pendingItems.map(async (item) => {
            try {
                const emp = empMap.get(String(item.employeeId));
                const pdfBuffer = await buildAndSaveSlipForItem(item, emp, settings, companyLogoBuffer);
                await mail_1.mailService.send({
                    to: emp?.personal?.email || item.employeeEmail,
                    subject: `Salary Slip for ${item.month} · ${settings?.companyName || "corporate-mart"}`,
                    html: (0, email_template_1.buildBrandedEmail)({
                        companyName: settings?.companyName || "corporate-mart",
                        companyAddress: settings?.companyAddress || undefined,
                        title: "Monthly Salary Slip",
                        subtitle: `Pay Period: ${item.month}`,
                        greeting: `Dear <strong>${(0, email_template_1.escHtml)(item.employeeName)}</strong>,`,
                        intro: `Your salary for <strong>${(0, email_template_1.escHtml)(item.month)}</strong> has been processed and disbursed. Please find your official PDF Salary Slip attached to this email.`,
                        details: [
                            { label: "Employee ID", value: item.employeeCode },
                            { label: "Net Salary Paid", value: (0, utils_1.formatINR)(item.netPayPaise) },
                            { label: "Payment Mode", value: item.paymentMode || "BANK_TRANSFER" },
                            { label: "Payment Date", value: item.paymentDate || "-" },
                            { label: "UTR / Transaction Ref", value: item.utrReference || "-" },
                        ],
                        bodyHtml: `<p style="margin:0;">You can also view and download all your monthly payslips anytime from the Employee Self-Service Portal.</p>`,
                        signOff: "Payroll & Accounts Team",
                        footerNote: "This is a confidential payroll communication. Please contact HR/Accounts if you notice any discrepancy.",
                    }),
                    attachments: [
                        {
                            filename: `Payslip-${item.employeeCode}-${item.month}.pdf`,
                            content: pdfBuffer,
                            contentType: "application/pdf",
                        },
                    ],
                });
                item.slipStatus = "SENT";
                item.slipError = "";
                item.slipSentAt = new Date();
                await item.save();
                sentNow++;
            }
            catch (err) {
                const msg = err instanceof Error ? err.message : "Email send failed";
                item.slipStatus = "FAILED";
                item.slipError = msg;
                await item.save().catch(() => null);
                failedNow++;
                errors.push({
                    employeeCode: item.employeeCode,
                    name: item.employeeName,
                    error: msg,
                });
            }
        }));
        const [totalSent, totalFailed, remainingCount] = await Promise.all([
            PayrollItem_1.PayrollItem.countDocuments({
                runId: run._id,
                paymentStatus: "PAID",
                sentBackToHr: true,
                slipStatus: "SENT",
                deletedAt: null,
            }),
            PayrollItem_1.PayrollItem.countDocuments({
                runId: run._id,
                paymentStatus: "PAID",
                sentBackToHr: true,
                slipStatus: "FAILED",
                deletedAt: null,
            }),
            PayrollItem_1.PayrollItem.countDocuments({
                runId: run._id,
                paymentStatus: "PAID",
                sentBackToHr: true,
                slipStatus: { $in: ["NOT_GENERATED", "GENERATED"] },
                deletedAt: null,
            }),
        ]);
        const batchStatus = remainingCount > 0
            ? "RUNNING"
            : totalFailed > 0
                ? "PARTIAL_FAILED"
                : "COMPLETED";
        run.slipBatchJob = {
            status: batchStatus,
            total: totalPaid,
            processed: totalSent + totalFailed,
            sent: totalSent,
            failed: totalFailed,
            errors,
            updatedAt: new Date(),
        };
        await run.save();
        const attemptedIds = pendingItems.map((i) => String(i._id));
        const hasMore = parsed.data.retryFailed
            ? pendingItems.length > 0 && (remainingCount > 0 || (totalFailed > 0 && excludeIds.length + attemptedIds.length < totalPaid))
            : remainingCount > 0;
        res.json({
            batchJob: run.slipBatchJob,
            hasMore,
            sentNow,
            failedNow,
            attemptedIds,
        });
    }
    catch (err) {
        console.error("[slips/send-batch] error:", err);
        res.status(500).json({ error: err instanceof Error ? err.message : "Batch slip send failed" });
    }
});
