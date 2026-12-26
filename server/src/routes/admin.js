"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const promises_1 = __importDefault(require("fs/promises"));
const path_1 = __importDefault(require("path"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const zod_1 = require("zod");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const Employee_1 = require("../models/Employee");
const OnboardingSubmission_1 = require("../models/OnboardingSubmission");
const Attendance_1 = require("../models/Attendance");
const PayrollRun_1 = require("../models/PayrollRun");
const PayrollItem_1 = require("../models/PayrollItem");
const Settings_1 = require("../models/Settings");
const Notification_1 = require("../models/Notification");
const AuditLog_1 = require("../models/AuditLog");
const HiringLead_1 = require("../models/HiringLead");
const Leave_1 = require("../models/Leave");
const Holiday_1 = require("../models/Holiday");
const Policy_1 = require("../models/Policy");
const Announcement_1 = require("../models/Announcement");
const Ticket_1 = require("../models/Ticket");
const utils_1 = require("../lib/utils");
const audit_1 = require("../lib/audit");
const cache_1 = require("../lib/cache");
const birthday_wishes_1 = require("../lib/birthday-wishes");
const route_utils_1 = require("../lib/route-utils");
const router = (0, express_1.Router)();
const settingsUpdateSchema = zod_1.z.object({
    companyName: zod_1.z.string().trim().min(2).max(160).optional(),
    companyAddress: zod_1.z.string().trim().max(500).optional(),
    companyEmail: zod_1.z.string().trim().max(160).optional(),
    companyPhone: zod_1.z.string().trim().max(40).optional(),
    companyLogoKey: zod_1.z.string().trim().max(400).optional(),
    weeklyOffDays: zod_1.z.array(zod_1.z.number().int().min(0).max(6)).optional(),
    alternateSaturdayOff: zod_1.z.boolean().optional(),
    workingDaysMode: zod_1.z.enum(["calendar_days", "working_days"]).optional(),
    latePenaltyPerMarkPaise: zod_1.z.number().int().min(0).max(10_000_000).optional(),
    overtimeHourlyRatePaise: zod_1.z.number().int().min(0).max(10_000_000).optional(),
    workStartTime: zod_1.z.string().regex(/^\d{2}:\d{2}$/).optional(),
    workEndTime: zod_1.z.string().regex(/^\d{2}:\d{2}$/).optional(),
    onboardingEnabled: zod_1.z.boolean().optional(),
    onboardingPasscodeEnabled: zod_1.z.boolean().optional(),
    onboardingPasscode: zod_1.z.string().max(100).optional(),
});
router.get("/health", async (_req, res) => {
    try {
        await (0, db_1.connectDB)();
        res.json({ ok: true, db: "connected", time: new Date().toISOString() });
    }
    catch (err) {
        res.status(500).json({
            ok: false,
            error: err instanceof Error ? err.message : "DB error",
        });
    }
});
router.get("/dashboard", auth_1.requireAuth, async (req, res) => {
    const user = req.user;
    if (!auth_1.STAFF_ROLES.has(user.role)) {
        res.status(403).json({ error: "Forbidden" });
        return;
    }
    const payload = await (0, cache_1.getCachedDashboard)(user.role, async () => {
        await (0, db_1.connectDB)();
        const currentMonth = (0, utils_1.getCurrentMonth)();
        const today = (0, utils_1.getTodayDate)();
        if (user.role === "ACCOUNTS") {
        const receivedRuns = await PayrollRun_1.PayrollRun.find({
            deletedAt: null,
            status: { $ne: "HR_DRAFT" },
        })
            .sort({ month: -1 })
            .limit(12)
            .lean();
        const runIds = receivedRuns.map((r) => r._id);
        const items = runIds.length
            ? await PayrollItem_1.PayrollItem.find({ runId: { $in: runIds }, deletedAt: null }).lean()
            : [];
        const itemsByRun = new Map();
        for (const it of items) {
            const key = String(it.runId);
            if (!itemsByRun.has(key))
                itemsByRun.set(key, []);
            itemsByRun.get(key).push(it);
        }
        let pendingPayoutPaise = 0;
        let pendingRunsCount = 0;
        let returnedRunsCount = 0;
        const pendingRuns = [];
        for (const r of receivedRuns) {
            const rItems = itemsByRun.get(String(r._id)) || [];
            const paidCount = rItems.filter((i) => i.paymentStatus === "PAID").length;
            const unpaidItems = rItems.filter((i) => i.paymentStatus !== "PAID");
            const unpaidAmount = unpaidItems.reduce((s, i) => s + (i.netPayPaise || 0), 0);
            const needsReturn = paidCount > 0 && rItems.some((i) => i.paymentStatus === "PAID" && !i.sentBackToHr);
            if (r.status !== "FULLY_PAID" || !r.paidDetailsSentToHrAt || needsReturn) {
                pendingRunsCount++;
                pendingPayoutPaise += unpaidAmount;
                pendingRuns.push({
                    _id: r._id,
                    month: r.month,
                    status: r.status,
                    employeeCount: r.employeeCount,
                    totalNetPaise: r.totalNetPaise,
                    paidCount,
                    unpaidCount: unpaidItems.length,
                    unpaidPaise: unpaidAmount,
                    paidDetailsSentToHrAt: r.paidDetailsSentToHrAt || null,
                });
            }
            else {
                returnedRunsCount++;
            }
        }
        const currentRun = receivedRuns.find((r) => r.month === currentMonth) || null;
        const currentItems = currentRun ? itemsByRun.get(String(currentRun._id)) || [] : [];
        const paidThisMonthPaise = currentItems
            .filter((i) => i.paymentStatus === "PAID")
            .reduce((s, i) => s + (i.netPayPaise || 0), 0);
        const paidEmployeesThisMonth = currentItems.filter((i) => i.paymentStatus === "PAID").length;
        const payoutTrend = [...receivedRuns]
            .slice(0, 6)
            .reverse()
            .map((r) => ({
            month: r.month,
            gross: Math.round((r.totalGrossPaise || 0) / 100),
            net: Math.round((r.totalNetPaise || 0) / 100),
        }));
        const deptRun = currentRun || receivedRuns[0] || null;
        const deptItems = deptRun ? itemsByRun.get(String(deptRun._id)) || [] : [];
        const deptTotals = new Map();
        for (const it of deptItems) {
            const dept = it.department || "Unassigned";
            deptTotals.set(dept, (deptTotals.get(dept) || 0) + Math.round((it.netPayPaise || 0) / 100));
        }
        const departmentCost = Array.from(deptTotals.entries()).map(([department, net]) => ({
            department,
            net,
        }));
        const [upcomingHolidays, activePoliciesCount, activeAnnouncementsCount, openTicketsCount, myOpenTicketsCount] = await Promise.all([
            Holiday_1.Holiday.find({ date: { $gte: today } }).sort({ date: 1 }).limit(4).select("name date isOptional").lean(),
            Policy_1.Policy.countDocuments({ deletedAt: null, isActive: true, targetRoles: "ACCOUNTS" }),
            Announcement_1.Announcement.countDocuments({ deletedAt: null, isActive: true, targetRoles: "ACCOUNTS", $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }),
            Ticket_1.Ticket.countDocuments({ deletedAt: null, status: { $in: ["OPEN", "IN_PROGRESS"] } }),
            Ticket_1.Ticket.countDocuments({ deletedAt: null, createdBy: user.userId, status: { $in: ["OPEN", "IN_PROGRESS"] } }),
        ]);
        return {
            role: "ACCOUNTS",
            kpis: {
                currentMonth,
                pendingRunsCount,
                totalReceivedRuns: receivedRuns.length,
                pendingPayoutPaise,
                paidThisMonthPaise,
                paidEmployeesThisMonth,
                totalEmployeesThisMonth: currentItems.length,
                returnedRunsCount,
                currentRunStatus: currentRun?.status || "AWAITING_HR",
                currentRunReturned: Boolean(currentRun?.paidDetailsSentToHrAt),
                activePoliciesCount,
                activeAnnouncementsCount,
                openTicketsCount,
                myOpenTicketsCount,
            },
            pendingRuns,
            recentRuns: receivedRuns.slice(0, 5).map((r) => ({
                _id: r._id,
                month: r.month,
                status: r.status,
                employeeCount: r.employeeCount,
                totalNetPaise: r.totalNetPaise,
                paidDetailsSentToHrAt: r.paidDetailsSentToHrAt || null,
            })),
            upcomingHolidays,
            charts: {
                payoutTrend,
                departmentCost,
            },
        };
    }
    const [empDocs, pendingOnboarding, monthAtt, recentRuns, monthItems, settings, finalSelectedCandidates, totalLeads, interviewsScheduled, pendingLeavesCount, recentPendingLeaves, upcomingHolidays, activePoliciesCount, activeAnnouncementsCount, openTicketsCount, inProgressTicketsCount, recentTickets, callStatusAgg, todayCallsAgg, recentCallLeads] = await Promise.all([
        Employee_1.Employee.find({ deletedAt: null })
            .select("status employment.department employment.dateOfJoining -_id")
            .lean(),
        OnboardingSubmission_1.OnboardingSubmission.countDocuments({
            deletedAt: null,
            status: { $in: ["PENDING_REVIEW", "CORRECTION_REQUESTED"] },
        }),
        Attendance_1.Attendance.find({ month: currentMonth }).select("date status -_id").lean(),
        PayrollRun_1.PayrollRun.find({ deletedAt: null })
            .sort({ month: -1, createdAt: -1 })
            .limit(12)
            .select("month status totalGrossPaise totalNetPaise")
            .lean(),
        PayrollItem_1.PayrollItem.find({ month: currentMonth, deletedAt: null })
            .select("netPayPaise paymentStatus slipStatus sentBackToHr -_id")
            .lean(),
        (0, cache_1.getCachedSettings)(),
        HiringLead_1.HiringLead.countDocuments({
            deletedAt: null,
            $or: [{ finalStatus: "SELECTED" }, { pipelineStage: "SELECTED" }],
        }),
        HiringLead_1.HiringLead.countDocuments({ deletedAt: null }),
        HiringLead_1.HiringLead.countDocuments({
            deletedAt: null,
            pipelineStage: { $in: ["INTERVIEW_SCHEDULED", "INTRO_SENT", "EXAM_SENT"] },
        }),
        Leave_1.Leave.countDocuments({ status: "PENDING" }),
        Leave_1.Leave.find({ status: "PENDING" })
            .sort({ createdAt: -1 })
            .limit(5)
            .select("employeeName leaveType fromDate toDate days reason status createdAt")
            .lean(),
        Holiday_1.Holiday.find({ date: { $gte: today } }).sort({ date: 1 }).limit(4).select("name date isOptional").lean(),
        Policy_1.Policy.countDocuments({ deletedAt: null, isActive: true, targetRoles: user.role }),
        Announcement_1.Announcement.countDocuments({ deletedAt: null, isActive: true, targetRoles: user.role, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }),
        Ticket_1.Ticket.countDocuments({ deletedAt: null, status: "OPEN" }),
        Ticket_1.Ticket.countDocuments({ deletedAt: null, status: "IN_PROGRESS" }),
        user.role === "ADMIN"
            ? Ticket_1.Ticket.find({ deletedAt: null, status: { $in: ["OPEN", "IN_PROGRESS"] } })
                .sort({ createdAt: -1 })
                .limit(5)
                .select("ticketNumber title priority status createdByName createdByRole createdAt")
                .lean()
            : Promise.resolve([]),
        HiringLead_1.HiringLead.aggregate([
            { $match: { deletedAt: null } },
            { $group: { _id: "$callStatus", count: { $sum: 1 }, calls: { $sum: { $ifNull: ["$callCount", 0] } } } },
        ]),
        HiringLead_1.HiringLead.aggregate([
            { $match: { deletedAt: null, "callLogs.date": today } },
            { $unwind: "$callLogs" },
            { $match: { "callLogs.date": today } },
            { $count: "total" },
        ]),
        HiringLead_1.HiringLead.find({ deletedAt: null, lastCalledAt: { $ne: null } })
            .sort({ lastCalledAt: -1 })
            .limit(6)
            .select("name phone callStatus lastCalledAt interestedRole callLogs")
            .lean(),
    ]);
    const callByStatus = {};
    let totalCalls = 0;
    for (const row of callStatusAgg) {
        callByStatus[row._id || "PENDING"] = row.count;
        totalCalls += row.calls || 0;
    }
    const callsToday = todayCallsAgg[0]?.total || 0;
    const recentCalls = recentCallLeads.map((l) => {
        const lastLog = Array.isArray(l.callLogs) && l.callLogs.length > 0
            ? l.callLogs[l.callLogs.length - 1]
            : null;
        return {
            _id: l._id,
            name: l.name,
            phone: l.phone,
            role: l.interestedRole || "",
            status: lastLog?.status || l.callStatus || "PENDING",
            calledByName: lastLog?.calledByName || "HR",
            calledAt: lastLog?.calledAt || l.lastCalledAt,
            note: lastLog?.note || "",
        };
    });
    const totalEmployees = empDocs.length;
    let activeEmployees = 0;
    let newJoinersThisMonth = 0;
    const deptCounts = new Map();
    for (const e of empDocs) {
        if (e.status === "ACTIVE") {
            activeEmployees++;
            const dept = e.employment?.department || "Unassigned";
            deptCounts.set(dept, (deptCounts.get(dept) || 0) + 1);
        }
        if (e.employment?.dateOfJoining?.startsWith(currentMonth)) {
            newJoinersThisMonth++;
        }
    }
    const deptAgg = Array.from(deptCounts.entries())
        .map(([department, count]) => ({ department, count }))
        .sort((a, b) => b.count - a.count);
    const currentRun = recentRuns.find((r) => r.month === currentMonth) || null;
    const recentSixRuns = recentRuns.slice(0, 6);
    let paidAmountPaise = 0;
    let pendingAmountPaise = 0;
    let slipsSentCount = 0;
    let slipsReadyToSendCount = 0;
    for (const i of monthItems) {
        if (i.paymentStatus === "PAID")
            paidAmountPaise += i.netPayPaise;
        else
            pendingAmountPaise += i.netPayPaise;
        if (i.slipStatus === "SENT")
            slipsSentCount++;
        else if (i.paymentStatus === "PAID" && i.sentBackToHr)
            slipsReadyToSendCount++;
    }
    const todayAtt = monthAtt.filter((a) => a.date === today);
    const todayPresent = todayAtt.filter((a) => a.status === "PRESENT" || a.status === "WFH").length;
    const todayAbsent = todayAtt.filter((a) => a.status === "ABSENT").length;
    const todayLeave = todayAtt.filter((a) => a.status === "PAID_LEAVE" || a.status === "UNPAID_LEAVE").length;
    const todayMarked = todayAtt.length;
    const todayUnmarked = Math.max(0, activeEmployees - todayMarked);
    const byDate = new Map();
    for (const a of monthAtt) {
        if (!byDate.has(a.date))
            byDate.set(a.date, { present: 0, absent: 0, leave: 0 });
        const entry = byDate.get(a.date);
        if (a.status === "PRESENT" || a.status === "WFH" || a.status === "HALF_DAY")
            entry.present++;
        else if (a.status === "ABSENT")
            entry.absent++;
        else if (a.status === "PAID_LEAVE" || a.status === "UNPAID_LEAVE")
            entry.leave++;
    }
    const attendanceTrend = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-14)
        .map(([date, vals]) => ({ date: date.slice(5), ...vals }));
    const salaryCostTrend = [...recentSixRuns].reverse().map((r) => ({
        month: r.month,
        gross: Math.round(r.totalGrossPaise / 100),
        net: Math.round(r.totalNetPaise / 100),
    }));
    return {
        role: user.role,
        kpis: {
            totalEmployees,
            activeEmployees,
            inactiveEmployees: totalEmployees - activeEmployees,
            newJoinersThisMonth,
            pendingOnboarding,
            finalSelectedCandidates,
            todayPresent,
            todayAbsent,
            todayLeave,
            todayMarked,
            todayUnmarked,
            payrollTotalPaise: paidAmountPaise + pendingAmountPaise,
            paidAmountPaise,
            pendingAmountPaise,
            slipsSentCount,
            slipsReadyToSendCount,
            currentRunStatus: currentRun?.status || "NOT_STARTED",
            currentMonth,
            totalLeads,
            interviewsScheduled,
            pendingLeavesCount,
            activePoliciesCount,
            activeAnnouncementsCount,
            openTicketsCount,
            inProgressTicketsCount,
        },
        recentPendingLeaves,
        upcomingHolidays,
        recentTickets,
        callingDetails: {
            callsToday,
            totalCalls,
            pending: callByStatus.PENDING || 0,
            hot: callByStatus.HOT || 0,
            warm: callByStatus.WARM || 0,
            interested: callByStatus.INTERESTED || 0,
            notPickup: callByStatus.NOT_PICKUP || 0,
            notInterested: callByStatus.NOT_INTERESTED || 0,
            lost: callByStatus.LOST || 0,
            interviewScheduled: callByStatus.INTERVIEW_SCHEDULED || 0,
            recentCalls,
        },
        charts: {
            departmentHeadcount: deptAgg,
            attendanceTrend,
            ...(user.role === "ADMIN" ? { salaryCostTrend } : {}),
        },
        onboardingLink: {
            enabled: settings?.onboardingEnabled ?? true,
            passcodeEnabled: settings?.onboardingPasscodeEnabled ?? false,
        },
    };
    });
    res.json(payload);
});
router.get("/dashboard/employee", (0, auth_1.requireRole)(["EMPLOYEE"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const currentMonth = (0, utils_1.getCurrentMonth)();
    const today = (0, utils_1.getTodayDate)();
    const empId = req.user.employeeId || null;

    const [employee, monthAtt, leaves, slips, upcomingHolidays, announcements, activePoliciesCount, tickets] = await Promise.all([
        empId ? Employee_1.Employee.findById(empId).select("employeeCode personal.fullName employment.department employment.designation employment.dateOfJoining status").lean() : Promise.resolve(null),
        empId ? Attendance_1.Attendance.find({ employeeId: empId, month: currentMonth }).select("date status").lean() : Promise.resolve([]),
        empId ? Leave_1.Leave.find({ employeeId: empId }).sort({ createdAt: -1 }).limit(8).select("leaveType fromDate toDate days status reason createdAt").lean() : Promise.resolve([]),
        empId ? PayrollItem_1.PayrollItem.find({ employeeId: empId, deletedAt: null, slipStatus: "SENT" }).sort({ month: -1 }).limit(4).select("month netPayPaise grossEarnedPaise paymentStatus paymentDate").lean() : Promise.resolve([]),
        Holiday_1.Holiday.find({ date: { $gte: today } }).sort({ date: 1 }).limit(5).select("name date isOptional").lean(),
        Announcement_1.Announcement.find({
            deletedAt: null,
            isActive: true,
            targetRoles: "EMPLOYEE",
            $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        }).sort({ createdAt: -1 }).limit(4).select("title category eventDate message createdAt").lean(),
        Policy_1.Policy.countDocuments({ deletedAt: null, isActive: true, targetRoles: "EMPLOYEE" }),
        Ticket_1.Ticket.find({ deletedAt: null, createdBy: req.user.userId }).sort({ createdAt: -1 }).limit(5).select("ticketNumber title status priority createdAt").lean(),
    ]);

    const attSummary = { present: 0, wfh: 0, halfDay: 0, absent: 0, paidLeave: 0, unpaidLeave: 0, marked: monthAtt.length };
    for (const a of monthAtt) {
        if (a.status === "PRESENT")
            attSummary.present++;
        else if (a.status === "WFH")
            attSummary.wfh++;
        else if (a.status === "HALF_DAY")
            attSummary.halfDay++;
        else if (a.status === "ABSENT")
            attSummary.absent++;
        else if (a.status === "PAID_LEAVE")
            attSummary.paidLeave++;
        else if (a.status === "UNPAID_LEAVE")
            attSummary.unpaidLeave++;
    }
    const effectivePresent = attSummary.present + attSummary.wfh + attSummary.halfDay * 0.5;
    const attendancePct = attSummary.marked > 0 ? Math.round((effectivePresent / attSummary.marked) * 100) : 0;

    const leaveSummary = {
        pending: leaves.filter((l) => l.status === "PENDING").length,
        approved: leaves.filter((l) => l.status === "APPROVED").length,
        rejected: leaves.filter((l) => l.status === "REJECTED").length,
    };

    const ticketSummary = {
        open: tickets.filter((t) => t.status === "OPEN").length,
        inProgress: tickets.filter((t) => t.status === "IN_PROGRESS").length,
        resolved: tickets.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED").length,
    };

    res.json({
        currentMonth,
        employee: employee ? {
            name: employee.personal?.fullName || req.user.name,
            employeeCode: employee.employeeCode || "",
            department: employee.employment?.department || "",
            designation: employee.employment?.designation || "",
            dateOfJoining: employee.employment?.dateOfJoining || "",
            status: employee.status || "ACTIVE",
        } : {
            name: req.user.name,
            employeeCode: "",
            department: "",
            designation: "",
            dateOfJoining: "",
            status: "ACTIVE",
        },
        attSummary: { ...attSummary, attendancePct },
        leaveSummary,
        recentLeaves: leaves.slice(0, 4),
        recentSlips: slips,
        upcomingHolidays,
        announcements,
        activePoliciesCount,
        ticketSummary,
        recentTickets: tickets,
    });
}));
router.get("/reports", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const type = String(req.query.type || "payroll_register");
    const rawMonth = String(req.query.month || (0, utils_1.getCurrentMonth)());
    if (!/^\d{4}-\d{2}$/.test(rawMonth)) {
        res.status(400).json({ error: "Valid month (YYYY-MM) is required" });
        return;
    }
    const month = rawMonth;
    if (req.user.role === "ACCOUNTS" &&
        (type === "attendance_summary" || type === "joiners_leavers")) {
        res.status(403).json({ error: "Accounts cannot access attendance or HR headcount reports" });
        return;
    }
    await (0, db_1.connectDB)();
    let allowedRunIds = null;
    if (req.user.role === "ACCOUNTS") {
        const nonDraftRuns = await PayrollRun_1.PayrollRun.find({
            month,
            status: { $ne: "HR_DRAFT" },
            deletedAt: null,
        })
            .select("_id")
            .lean();
        allowedRunIds = nonDraftRuns.map((r) => r._id);
    }
    if (type === "payroll_register") {
        const filter = { month, deletedAt: null };
        if (allowedRunIds !== null)
            filter.runId = { $in: allowedRunIds };
        const rows = await PayrollItem_1.PayrollItem.find(filter)
            .sort({ employeeCode: 1 })
            .lean();
        res.json({ type, month, rows });
        return;
    }
    if (type === "department_cost") {
        const match = { month, deletedAt: null };
        if (allowedRunIds !== null)
            match.runId = { $in: allowedRunIds };
        const rows = await PayrollItem_1.PayrollItem.aggregate([
            { $match: match },
            {
                $group: {
                    _id: "$department",
                    employees: { $sum: 1 },
                    grossPaise: { $sum: "$grossEarnedPaise" },
                    deductionsPaise: { $sum: "$totalDeductionsPaise" },
                    netPaise: { $sum: "$netPayPaise" },
                },
            },
            { $sort: { netPaise: -1 } },
        ]);
        res.json({
            type,
            month,
            rows: rows.map((r) => ({ department: r._id, ...r })),
        });
        return;
    }
    if (type === "statutory_summary") {
        const filter = { month, deletedAt: null };
        if (allowedRunIds !== null)
            filter.runId = { $in: allowedRunIds };
        const rows = await PayrollItem_1.PayrollItem.find(filter)
            .select("employeeCode employeeName department pfPaise esiPaise ptPaise tdsPaise")
            .sort({ employeeCode: 1 })
            .lean();
        res.json({ type, month, rows });
        return;
    }
    if (type === "attendance_summary") {
        const [employees, records] = await Promise.all([
            Employee_1.Employee.find({ deletedAt: null, status: "ACTIVE" })
                .select("employeeCode personal.fullName employment.department")
                .sort({ employeeCode: 1 })
                .lean(),
            Attendance_1.Attendance.find({ month }).lean(),
        ]);
        const byEmp = new Map();
        for (const r of records) {
            const k = String(r.employeeId);
            if (!byEmp.has(k)) {
                byEmp.set(k, {
                    PRESENT: 0,
                    WFH: 0,
                    HALF_DAY: 0,
                    PAID_LEAVE: 0,
                    UNPAID_LEAVE: 0,
                    ABSENT: 0,
                });
            }
            const counts = byEmp.get(k);
            counts[r.status] = (counts[r.status] || 0) + 1;
        }
        const rows = employees.map((e) => ({
            employeeCode: e.employeeCode,
            employeeName: e.personal.fullName,
            department: e.employment.department,
            ...(byEmp.get(String(e._id)) || {
                PRESENT: 0,
                WFH: 0,
                HALF_DAY: 0,
                PAID_LEAVE: 0,
                UNPAID_LEAVE: 0,
                ABSENT: 0,
            }),
        }));
        res.json({ type, month, rows });
        return;
    }
    if (type === "joiners_leavers") {
        const [joiners, leavers] = await Promise.all([
            Employee_1.Employee.find({
                deletedAt: null,
                "employment.dateOfJoining": { $regex: `^${month}` },
            })
                .select("employeeCode personal.fullName employment")
                .lean(),
            Employee_1.Employee.find({
                deletedAt: null,
                status: "EXITED",
                "exitInfo.lastWorkingDay": { $regex: `^${month}` },
            })
                .select("employeeCode personal.fullName employment exitInfo")
                .lean(),
        ]);
        res.json({ type, month, joiners, leavers });
        return;
    }
    res.status(400).json({ error: "Unknown report type" });
}));
router.get("/notifications", auth_1.requireAuth, (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const notifications = await Notification_1.Notification.find({
        $or: [{ userId: req.user.userId }, { targetRole: req.user.role }],
    })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    res.json({ notifications, unreadCount });
}));
router.patch("/notifications", auth_1.requireAuth, (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    await Notification_1.Notification.updateMany({
        $or: [{ userId: req.user.userId }, { targetRole: req.user.role }],
        isRead: false,
    }, { $set: { isRead: true } });
    res.json({ ok: true });
}));
router.get("/audit-logs", (0, auth_1.requireRole)(["ADMIN"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const search = String(req.query.search || "").trim();
    const action = String(req.query.action || "").trim();
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100) || 100));
    await (0, db_1.connectDB)();
    const filter = {};
    if (action && action !== "ALL")
        filter.action = action;
    if (search) {
        const safeSearch = (0, route_utils_1.escapeRegex)(search);
        filter.$or = [
            { actorName: { $regex: safeSearch, $options: "i" } },
            { action: { $regex: safeSearch, $options: "i" } },
            { entityType: { $regex: safeSearch, $options: "i" } },
            { entityId: { $regex: safeSearch, $options: "i" } },
        ];
    }
    const logs = await AuditLog_1.AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
    res.json({ logs });
}));
router.get("/settings", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), (0, route_utils_1.asyncHandler)(async (_req, res) => {
    const rawSettings = await (0, cache_1.getCachedSettings)();
    const { onboardingPasscodeHash: _omit, ...settings } = rawSettings;
    res.json({ settings });
}));
router.patch("/settings", (0, auth_1.requireRole)(["ADMIN"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = settingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid settings payload" });
        return;
    }
    await (0, db_1.connectDB)();
    let settings = await Settings_1.Settings.findOne({ key: "default" });
    if (!settings)
        settings = new Settings_1.Settings({ key: "default" });
    const allowedFields = [
        "companyName",
        "companyAddress",
        "companyEmail",
        "companyPhone",
        "companyLogoKey",
        "weeklyOffDays",
        "alternateSaturdayOff",
        "workingDaysMode",
        "latePenaltyPerMarkPaise",
        "overtimeHourlyRatePaise",
        "workStartTime",
        "workEndTime",
        "onboardingEnabled",
        "onboardingPasscodeEnabled",
    ];
    for (const field of allowedFields) {
        if (parsed.data[field] !== undefined) {
            settings[field] = parsed.data[field];
        }
    }
    if (typeof parsed.data.onboardingPasscode === "string" &&
        parsed.data.onboardingPasscode.trim()) {
        settings.onboardingPasscodeHash = await bcryptjs_1.default.hash(parsed.data.onboardingPasscode.trim(), 10);
    }
    await settings.save();
    (0, cache_1.invalidateSettingsCache)();
    (0, cache_1.invalidateDashboardCache)();
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "SETTINGS_UPDATED",
        entityType: "Settings",
        entityId: "default",
        details: { updatedKeys: Object.keys(parsed.data) },
    });
    res.json({ ok: true });
}));
const SERVER_ROOT = path_1.default.resolve(__dirname, "../..");
function getDevMailDir() {
    if (process.env.DEV_MAIL_DIR) {
        return path_1.default.isAbsolute(process.env.DEV_MAIL_DIR)
            ? process.env.DEV_MAIL_DIR
            : path_1.default.resolve(SERVER_ROOT, process.env.DEV_MAIL_DIR);
    }
    if (process.env.VERCEL) {
        return "/tmp/hr-dev-emails";
    }
    return path_1.default.resolve(SERVER_ROOT, "./dev-emails");
}
router.get("/dev-emails", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), async (_req, res) => {
    if (process.env.MAIL_DRIVER === "smtp") {
        res.json({ emails: [], mode: "smtp" });
        return;
    }
    const dir = getDevMailDir();
    try {
        const files = await promises_1.default.readdir(dir);
        const jsonFiles = files
            .filter((f) => f.endsWith(".json"))
            .sort()
            .reverse()
            .slice(0, 30);
        const emails = await Promise.all(jsonFiles.map(async (f) => {
            const raw = await promises_1.default.readFile(path_1.default.join(dir, f), "utf8");
            return JSON.parse(raw);
        }));
        res.json({ emails, mode: "dev" });
    }
    catch {
        res.json({ emails: [], mode: "dev" });
    }
});
router.get("/dev-emails/attachment/:filename", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), async (req, res) => {
    const safeName = path_1.default.basename(String(req.params.filename || ""));
    if (!safeName || safeName.includes("..")) {
        res.status(400).json({ error: "Invalid filename" });
        return;
    }
    const filePath = path_1.default.join(getDevMailDir(), safeName);
    try {
        const buf = await promises_1.default.readFile(filePath);
        const isPdf = safeName.toLowerCase().endsWith(".pdf");
        res.setHeader("Content-Type", isPdf ? "application/pdf" : "application/octet-stream");
        res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
        res.send(buf);
    }
    catch {
        res.status(404).json({ error: "Attachment not found" });
    }
});
router.get("/birthdays", auth_1.requireAuth, async (_req, res) => {
    await (0, db_1.connectDB)();
    await (0, birthday_wishes_1.processBirthdayWishes)().catch(() => null);
    const ist = (0, utils_1.getISTDateTime)();
    const todayStr = ist.dateStr;
    const [curYear, curMonth, curDay] = todayStr.split("-").map(Number);
    const todayUtc = Date.UTC(curYear, curMonth - 1, curDay);
    const employees = await Employee_1.Employee.find({
        deletedAt: null,
        status: "ACTIVE",
        "personal.dob": { $regex: /^\d{4}-\d{2}-\d{2}$/ },
    })
        .select("employeeCode personal.fullName personal.dob personal.phone personal.email employment.department employment.designation birthdayWishSentYear")
        .lean();
    const list = [];
    for (const e of employees) {
        const parts = String(e.personal?.dob || "").split("-").map(Number);
        if (parts.length !== 3)
            continue;
        const [, bMonth, bDay] = parts;
        let nextUtc = Date.UTC(curYear, bMonth - 1, bDay);
        if (nextUtc < todayUtc) {
            nextUtc = Date.UTC(curYear + 1, bMonth - 1, bDay);
        }
        const daysUntil = Math.round((nextUtc - todayUtc) / 86_400_000);
        if (daysUntil <= 30) {
            list.push({
                employeeId: String(e._id),
                employeeCode: e.employeeCode,
                fullName: e.personal?.fullName || "",
                department: e.employment?.department || "",
                designation: e.employment?.designation || "",
                phone: e.personal?.phone || "",
                email: e.personal?.email || "",
                dobMonthDay: `${String(bMonth).padStart(2, "0")}-${String(bDay).padStart(2, "0")}`,
                daysUntil,
                isToday: daysUntil === 0,
                wishSentThisYear: e.birthdayWishSentYear === curYear,
            });
        }
    }
    list.sort((a, b) => a.daysUntil - b.daysUntil || a.fullName.localeCompare(b.fullName));
    res.json({
        today: todayStr,
        todayBirthdays: list.filter((b) => b.isToday),
        upcomingBirthdays: list.filter((b) => !b.isToday),
    });
});
exports.default = router;
