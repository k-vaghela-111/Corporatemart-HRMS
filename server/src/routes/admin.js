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
const branch_1 = require("../lib/branch");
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
function parseDashboardMonth(raw) {
    const val = String(raw || "").trim().toUpperCase();
    if (val === "ALL")
        return "ALL";
    if (/^\d{4}-\d{2}$/.test(val))
        return val;
    return (0, utils_1.getCurrentMonth)();
}

function getMonthDateBounds(month) {
    if (!month || month === "ALL" || !/^\d{4}-\d{2}$/.test(month))
        return null;
    const [y, m] = month.split("-").map(Number);
    const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0) - 5.5 * 3600_000);
    const end = new Date(Date.UTC(y, m, 1, 0, 0, 0) - 5.5 * 3600_000);
    return { start, end };
}

router.get("/dashboard", auth_1.requireAuth, (0, route_utils_1.asyncHandler)(async (req, res) => {
    const user = req.user;
    if (!auth_1.STAFF_ROLES.has(user.role)) {
        res.status(403).json({ error: "Forbidden" });
        return;
    }
    const selectedMonth = parseDashboardMonth(req.query.month);
    const branch = (0, branch_1.getRequestBranch)(req);
    const today = (0, utils_1.getTodayDate)();
    const cacheKey = user.role === "ACCOUNTS"
        ? `ACCOUNTS:${user.userId}:${branch}:${selectedMonth}:${today}`
        : `${user.role}:${branch}:${selectedMonth}:${today}`;
    const payload = await (0, cache_1.getCachedDashboard)(cacheKey, async () => {
        await (0, db_1.connectDB)();
        const currentMonth = (0, utils_1.getCurrentMonth)();
        const today = (0, utils_1.getTodayDate)();
        const hiringBounds = getMonthDateBounds(selectedMonth);
        const isAllMonths = selectedMonth === "ALL";
        const leadMonthMatch = (0, branch_1.mergeBranchFilter)(isAllMonths
            ? { deletedAt: null }
            : { deletedAt: null, createdAt: { $gte: hiringBounds.start, $lt: hiringBounds.end } }, branch);
        const selectedMonthFilter = (0, branch_1.mergeBranchFilter)(isAllMonths
            ? { deletedAt: null, $or: [{ finalStatus: "SELECTED" }, { pipelineStage: "SELECTED" }] }
            : {
                deletedAt: null,
                $and: [
                    { $or: [{ finalStatus: "SELECTED" }, { pipelineStage: "SELECTED" }] },
                    {
                        $or: [
                            { selectionDate: { $regex: `^${selectedMonth}` } },
                            { updatedAt: { $gte: hiringBounds.start, $lt: hiringBounds.end } },
                        ],
                    },
                ],
            }, branch);
        const rejectedMonthFilter = (0, branch_1.mergeBranchFilter)(isAllMonths
            ? { deletedAt: null, $or: [{ finalStatus: "REJECTED" }, { pipelineStage: "REJECTED" }] }
            : {
                deletedAt: null,
                $and: [
                    { $or: [{ finalStatus: "REJECTED" }, { pipelineStage: "REJECTED" }] },
                    { updatedAt: { $gte: hiringBounds.start, $lt: hiringBounds.end } },
                ],
            }, branch);
        if (user.role === "ACCOUNTS") {
        const receivedRuns = await PayrollRun_1.PayrollRun.find((0, branch_1.mergeBranchFilter)({
            deletedAt: null,
            status: { $ne: "HR_DRAFT" },
        }, branch))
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
            Policy_1.Policy.countDocuments((0, branch_1.mergeBranchFilter)({ deletedAt: null, isActive: true, targetRoles: "ACCOUNTS" }, branch)),
            Announcement_1.Announcement.countDocuments({ deletedAt: null, isActive: true, targetRoles: "ACCOUNTS", $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }),
            Ticket_1.Ticket.countDocuments({ deletedAt: null, status: { $in: ["OPEN", "IN_PROGRESS"] } }),
            Ticket_1.Ticket.countDocuments({ deletedAt: null, createdBy: user.userId, status: { $in: ["OPEN", "IN_PROGRESS"] } }),
        ]);
        return {
            role: "ACCOUNTS",
            branch,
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
    const empDocs = await Employee_1.Employee.find((0, branch_1.mergeBranchFilter)({ deletedAt: null }, branch))
        .select("_id status employment.department employment.dateOfJoining")
        .lean();
    const branchEmpIds = empDocs.map((e) => e._id);
    const [pendingOnboarding, monthAtt, recentRuns, monthItems, settings, finalSelectedCandidates, rejectedCandidates, interviewsScheduled, pendingLeavesCount, recentPendingLeaves, upcomingHolidays, activePoliciesCount, activeAnnouncementsCount, ticketStatusAgg, recentTickets, callStatusAgg, todayCallsAgg, monthCallFacet, recentCallLeads] = await Promise.all([
        OnboardingSubmission_1.OnboardingSubmission.countDocuments((0, branch_1.mergeBranchFilter)({
            deletedAt: null,
            status: { $in: ["PENDING_REVIEW", "CORRECTION_REQUESTED"] },
        }, branch)),
        branchEmpIds.length
            ? Attendance_1.Attendance.find({ month: currentMonth, employeeId: { $in: branchEmpIds } }).select("date status -_id").lean()
            : Promise.resolve([]),
        PayrollRun_1.PayrollRun.find((0, branch_1.mergeBranchFilter)({ deletedAt: null }, branch))
            .sort({ month: -1, createdAt: -1 })
            .limit(12)
            .select("month status totalGrossPaise totalNetPaise")
            .lean(),
        PayrollItem_1.PayrollItem.find((0, branch_1.mergeBranchFilter)({ month: currentMonth, deletedAt: null }, branch))
            .select("netPayPaise paymentStatus slipStatus sentBackToHr -_id")
            .lean(),
        (0, cache_1.getCachedSettings)(),
        HiringLead_1.HiringLead.countDocuments(selectedMonthFilter),
        HiringLead_1.HiringLead.countDocuments(rejectedMonthFilter),
        HiringLead_1.HiringLead.countDocuments((0, branch_1.mergeBranchFilter)({
            ...(isAllMonths ? { deletedAt: null } : { deletedAt: null, createdAt: { $gte: hiringBounds.start, $lt: hiringBounds.end } }),
            $or: [
                { callStatus: { $in: ["INTERVIEW_SCHEDULED", "INTERVIEW_RESCHEDULED"] } },
                { interviewDate: { $nin: ["", null] } },
                { pipelineStage: { $in: ["LINK_SENT", "SCREENING", "APTITUDE", "HR_ROUND", "MANAGER_ROUND", "FINAL_ROUND"] } },
            ],
        }, branch)),
        branchEmpIds.length ? Leave_1.Leave.countDocuments({ status: "PENDING", employeeId: { $in: branchEmpIds } }) : Promise.resolve(0),
        branchEmpIds.length
            ? Leave_1.Leave.find({ status: "PENDING", employeeId: { $in: branchEmpIds } })
                .sort({ createdAt: -1 })
                .limit(5)
                .populate("employeeId", "personal.fullName employeeCode")
                .select("employeeId leaveType customLeaveType fromDate toDate days reason status createdAt")
                .lean()
            : Promise.resolve([]),
        Holiday_1.Holiday.find({ date: { $gte: today } }).sort({ date: 1 }).limit(4).select("name date isOptional").lean(),
        Policy_1.Policy.countDocuments((0, branch_1.mergeBranchFilter)({ deletedAt: null, isActive: true, targetRoles: user.role }, branch)),
        Announcement_1.Announcement.countDocuments({ deletedAt: null, isActive: true, targetRoles: user.role, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }),
        Ticket_1.Ticket.aggregate([
            { $match: { deletedAt: null } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        user.role === "ADMIN"
            ? Ticket_1.Ticket.find({ deletedAt: null })
                .sort({ createdAt: -1 })
                .limit(5)
                .select("ticketNumber title priority status createdByName createdByRole createdByEmail createdAt")
                .lean()
            : Promise.resolve([]),
        HiringLead_1.HiringLead.aggregate([
            { $match: leadMonthMatch },
            { $group: { _id: "$callStatus", count: { $sum: 1 }, calls: { $sum: { $ifNull: ["$callCount", 0] } } } },
        ]),
        HiringLead_1.HiringLead.aggregate([
            { $match: (0, branch_1.mergeBranchFilter)({ deletedAt: null, "callLogs.date": today }, branch) },
            { $project: { matched: { $filter: { input: "$callLogs", as: "lg", cond: { $eq: ["$$lg.date", today] } } } } },
            { $group: { _id: null, total: { $sum: { $size: "$matched" } } } },
        ]),
        isAllMonths
            ? HiringLead_1.HiringLead.aggregate([
                { $match: (0, branch_1.mergeBranchFilter)({ deletedAt: null, callCount: { $gt: 0 } }, branch) },
                { $group: { _id: null, totalCalls: { $sum: "$callCount" }, calledCandidates: { $sum: 1 } } },
            ])
            : HiringLead_1.HiringLead.aggregate([
                { $match: (0, branch_1.mergeBranchFilter)({ deletedAt: null, "callLogs.date": { $regex: `^${selectedMonth}` } }, branch) },
                {
                    $project: {
                        monthCalls: {
                            $size: {
                                $filter: {
                                    input: { $ifNull: ["$callLogs", []] },
                                    as: "lg",
                                    cond: { $eq: [{ $substrBytes: [{ $ifNull: ["$$lg.date", ""] }, 0, 7] }, selectedMonth] },
                                },
                            },
                        },
                    },
                },
                { $group: { _id: null, totalCalls: { $sum: "$monthCalls" }, calledCandidates: { $sum: 1 } } },
            ]),
        HiringLead_1.HiringLead.aggregate([
            {
                $match: (0, branch_1.mergeBranchFilter)(
                    isAllMonths
                        ? { deletedAt: null, lastCalledAt: { $ne: null } }
                        : { deletedAt: null, "callLogs.date": { $regex: `^${selectedMonth}` } },
                    branch
                ),
            },
            { $sort: { lastCalledAt: -1 } },
            { $limit: 10 },
            {
                $project: {
                    name: 1,
                    phone: 1,
                    callStatus: 1,
                    lastCalledAt: 1,
                    interestedRole: 1,
                    lastLog: isAllMonths
                        ? { $arrayElemAt: [{ $ifNull: ["$callLogs", []] }, -1] }
                        : {
                            $let: {
                                vars: {
                                    matched: {
                                        $filter: {
                                            input: { $ifNull: ["$callLogs", []] },
                                            as: "lg",
                                            cond: { $eq: [{ $substrBytes: [{ $ifNull: ["$$lg.date", ""] }, 0, 7] }, selectedMonth] },
                                        },
                                    },
                                },
                                in: {
                                    $cond: [
                                        { $gt: [{ $size: "$$matched" }, 0] },
                                        { $arrayElemAt: ["$$matched", -1] },
                                        { $arrayElemAt: [{ $ifNull: ["$callLogs", []] }, -1] },
                                    ],
                                },
                            },
                        },
                },
            },
        ]),
    ]);
    let openTicketsCount = 0;
    let inProgressTicketsCount = 0;
    let resolvedTicketsCount = 0;
    let totalTicketsCount = 0;
    for (const row of ticketStatusAgg) {
        totalTicketsCount += row.count;
        if (row._id === "OPEN")
            openTicketsCount += row.count;
        else if (row._id === "IN_PROGRESS")
            inProgressTicketsCount += row.count;
        else if (row._id === "RESOLVED" || row._id === "CLOSED")
            resolvedTicketsCount += row.count;
    }
    const callByStatus = {};
    let totalLeads = 0;
    for (const row of callStatusAgg) {
        callByStatus[row._id || "PENDING"] = row.count;
        totalLeads += row.count;
    }
    const totalCalls = monthCallFacet[0]?.totalCalls || 0;
    const calledCandidatesCount = monthCallFacet[0]?.calledCandidates || 0;
    const callsToday = todayCallsAgg[0]?.total || 0;
    const recentCalls = recentCallLeads.map((l) => {
        const lastLog = l.lastLog || null;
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
    const todayPresent = todayAtt.filter((a) => a.status === "PRESENT" || a.status === "WFH" || a.status === "HALF_DAY").length;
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
        branch,
        kpis: {
            totalEmployees,
            activeEmployees,
            inactiveEmployees: totalEmployees - activeEmployees,
            newJoinersThisMonth,
            pendingOnboarding,
            finalSelectedCandidates,
            rejectedCandidates,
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
            resolvedTicketsCount,
            totalTicketsCount,
        },
        recentPendingLeaves: recentPendingLeaves.map((l) => ({
            _id: l._id,
            employeeName: l.employeeId?.personal?.fullName || "Employee",
            employeeCode: l.employeeId?.employeeCode || "",
            leaveType: l.leaveType === "CUSTOM" && l.customLeaveType ? l.customLeaveType : l.leaveType,
            fromDate: l.fromDate,
            toDate: l.toDate,
            days: l.days,
            reason: l.reason,
            status: l.status,
            createdAt: l.createdAt,
        })),
        upcomingHolidays,
        recentTickets,
        callingDetails: {
            selectedMonth,
            callsToday,
            totalCalls,
            calledCandidatesCount,
            pending: callByStatus.PENDING || 0,
            hot: callByStatus.HOT || 0,
            warm: callByStatus.WARM || 0,
            interested: callByStatus.INTERESTED || 0,
            notPickup: callByStatus.NOT_PICKUP || 0,
            notInterested: callByStatus.NOT_INTERESTED || 0,
            lost: callByStatus.LOST || 0,
            interviewScheduled: callByStatus.INTERVIEW_SCHEDULED || 0,
            interviewRescheduled: callByStatus.INTERVIEW_RESCHEDULED || 0,
            companyDetailsShared: callByStatus.COMPANY_DETAILS_SHARED || 0,
            notFit: callByStatus.NOT_FIT || 0,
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
}));
router.get("/dashboard/drilldown", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const type = String(req.query.type || "").trim();
    const selectedMonth = parseDashboardMonth(req.query.month);
    const branch = (0, branch_1.getRequestBranch)(req);
    const isAllMonths = selectedMonth === "ALL";
    const hiringBounds = getMonthDateBounds(selectedMonth);
    const today = (0, utils_1.getTodayDate)();
    const leadBase = isAllMonths
        ? { deletedAt: null }
        : { deletedAt: null, createdAt: { $gte: hiringBounds.start, $lt: hiringBounds.end } };
    const leadMonthMatch = (0, branch_1.mergeBranchFilter)(leadBase, branch);

    const mapLeadRow = (l, statusOverride = "") => {
        const logs = Array.isArray(l.callLogs) ? l.callLogs : [];
        const lastLog = logs.length > 0 ? logs[logs.length - 1] : null;
        return {
            _id: l._id,
            name: l.name || "-",
            phone: l.phone || "-",
            email: l.email || "",
            role: l.interestedRole || l.department || "-",
            status: statusOverride || l.callStatus || l.finalStatus || "PENDING",
            stage: l.pipelineStage || "NONE",
            calls: l.callCount || logs.length || 0,
            caller: lastLog?.calledByName || "-",
            date: l.selectionDate || (l.lastCalledAt ? new Date(l.lastCalledAt).toISOString().slice(0, 10) : (l.createdAt ? new Date(l.createdAt).toISOString().slice(0, 10) : "-")),
            note: lastLog?.note || l.remarks || "",
        };
    };

    const LEAD_TYPES = {
        leads: { title: "All Hiring Leads", filter: leadMonthMatch },
        interested_hot: { title: "Interested / Hot Candidates", filter: (0, branch_1.mergeBranchFilter)({ ...leadBase, callStatus: { $in: ["INTERESTED", "HOT"] } }, branch) },
        warm: { title: "Warm Follow-up Candidates", filter: (0, branch_1.mergeBranchFilter)({ ...leadBase, callStatus: "WARM" }, branch) },
        pending_calls: { title: "Pending to Call", filter: (0, branch_1.mergeBranchFilter)({ ...leadBase, callStatus: "PENDING" }, branch) },
        not_pickup: { title: "Not Pick Up", filter: (0, branch_1.mergeBranchFilter)({ ...leadBase, callStatus: "NOT_PICKUP" }, branch) },
        not_interested_lost: { title: "Not Interested / Lost", filter: (0, branch_1.mergeBranchFilter)({ ...leadBase, callStatus: { $in: ["NOT_INTERESTED", "LOST"] } }, branch) },
        interview_scheduled: {
            title: "Interview Scheduled / Active Stage",
            filter: (0, branch_1.mergeBranchFilter)({
                $and: [
                    leadBase,
                    {
                        $or: [
                            { callStatus: { $in: ["INTERVIEW_SCHEDULED", "INTERVIEW_RESCHEDULED"] } },
                            { interviewDate: { $nin: ["", null] } },
                            { pipelineStage: { $in: ["LINK_SENT", "SCREENING", "APTITUDE", "HR_ROUND", "MANAGER_ROUND", "FINAL_ROUND"] } },
                        ],
                    },
                ],
            }, branch),
        },
        interview_rescheduled: { title: "Interview Re-scheduled", filter: (0, branch_1.mergeBranchFilter)({ ...leadBase, callStatus: "INTERVIEW_RESCHEDULED" }, branch) },
        company_details_shared: { title: "Company Details Shared", filter: (0, branch_1.mergeBranchFilter)({ ...leadBase, callStatus: "COMPANY_DETAILS_SHARED" }, branch) },
        not_fit: { title: "Not Fit", filter: (0, branch_1.mergeBranchFilter)({ ...leadBase, callStatus: "NOT_FIT" }, branch) },
        final_selected: {
            title: "Final Selected Candidates",
            filter: (0, branch_1.mergeBranchFilter)(isAllMonths
                ? { deletedAt: null, $or: [{ finalStatus: "SELECTED" }, { pipelineStage: "SELECTED" }] }
                : {
                    deletedAt: null,
                    $and: [
                        { $or: [{ finalStatus: "SELECTED" }, { pipelineStage: "SELECTED" }] },
                        {
                            $or: [
                                { selectionDate: { $regex: `^${selectedMonth}` } },
                                { updatedAt: { $gte: hiringBounds.start, $lt: hiringBounds.end } },
                            ],
                        },
                    ],
                }, branch),
        },
        rejected: {
            title: "Rejected Candidates",
            filter: (0, branch_1.mergeBranchFilter)(isAllMonths
                ? { deletedAt: null, $or: [{ finalStatus: "REJECTED" }, { pipelineStage: "REJECTED" }] }
                : {
                    deletedAt: null,
                    $and: [
                        { $or: [{ finalStatus: "REJECTED" }, { pipelineStage: "REJECTED" }] },
                        { updatedAt: { $gte: hiringBounds.start, $lt: hiringBounds.end } },
                    ],
                }, branch),
            statusOverride: "REJECTED",
        },
    };

    if (LEAD_TYPES[type]) {
        const docs = await HiringLead_1.HiringLead.find(LEAD_TYPES[type].filter)
            .sort({ updatedAt: -1 })
            .limit(200)
            .select("name phone email interestedRole department callStatus finalStatus pipelineStage callCount lastCalledAt selectionDate callLogs remarks createdAt")
            .lean();
        res.json({
            type,
            title: LEAD_TYPES[type].title,
            month: selectedMonth,
            kind: "leads",
            rows: docs.map((l) => mapLeadRow(l, LEAD_TYPES[type].statusOverride || "")),
        });
        return;
    }

    if (type === "called_candidates") {
        const filter = (0, branch_1.mergeBranchFilter)(isAllMonths
            ? { deletedAt: null, callCount: { $gt: 0 } }
            : { deletedAt: null, "callLogs.date": { $regex: `^${selectedMonth}` } }, branch);
        const docs = await HiringLead_1.HiringLead.find(filter)
            .sort({ lastCalledAt: -1 })
            .limit(200)
            .select("name phone email interestedRole department callStatus finalStatus pipelineStage callCount lastCalledAt selectionDate callLogs remarks createdAt")
            .lean();
        res.json({ type, title: "Called Candidates", month: selectedMonth, kind: "leads", rows: docs.map((l) => mapLeadRow(l)) });
        return;
    }

    if (type === "calls_today") {
        const docs = await HiringLead_1.HiringLead.find((0, branch_1.mergeBranchFilter)({ deletedAt: null, "callLogs.date": today }, branch))
            .sort({ lastCalledAt: -1 })
            .limit(200)
            .select("name phone interestedRole callStatus callLogs")
            .lean();
        const istDateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" });
        const fmtCallDate = (calledAt, fallback) => {
            if (calledAt) {
                const dt = new Date(calledAt);
                if (!Number.isNaN(dt.getTime()))
                    return istDateFmt.format(dt);
            }
            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fallback || ""));
            return m ? `${m[3]}/${m[2]}/${m[1]}` : (fallback || "-");
        };
        const rows = [];
        for (const l of docs) {
            const matched = (l.callLogs || []).filter((lg) => lg.date === today);
            for (const lg of matched) {
                rows.push({
                    _id: `${l._id}-${lg.calledAt || Math.random()}`,
                    name: l.name,
                    phone: l.phone || "-",
                    role: l.interestedRole || "-",
                    status: lg.status || l.callStatus || "PENDING",
                    caller: lg.calledByName || "HR",
                    date: fmtCallDate(lg.calledAt, lg.date || today),
                    note: lg.note || "",
                });
            }
        }
        res.json({ type, title: `Calls Today (${today})`, month: today, kind: "calls", rows });
        return;
    }

    if (type === "active_employees" || type === "new_joiners") {
        const empFilter = (0, branch_1.mergeBranchFilter)(type === "new_joiners"
            ? (isAllMonths ? { deletedAt: null } : { deletedAt: null, "employment.dateOfJoining": { $regex: `^${selectedMonth}` } })
            : { deletedAt: null, status: "ACTIVE" }, branch);
        const emps = await Employee_1.Employee.find(empFilter)
            .sort(type === "new_joiners" ? { "employment.dateOfJoining": -1 } : { employeeCode: 1 })
            .limit(200)
            .select("employeeCode personal.fullName personal.email personal.phone employment.department employment.designation employment.dateOfJoining status")
            .lean();
        res.json({
            type,
            title: type === "new_joiners" ? "New Joiners" : "Active Employees",
            month: selectedMonth,
            kind: "employees",
            rows: emps.map((e) => ({
                _id: e._id,
                code: e.employeeCode || "-",
                name: e.personal?.fullName || "-",
                phone: e.personal?.phone || "-",
                email: e.personal?.email || "",
                department: e.employment?.department || "-",
                role: e.employment?.designation || "-",
                date: e.employment?.dateOfJoining || "-",
                status: e.status || "ACTIVE",
            })),
        });
        return;
    }

    if (type === "present_today" || type === "absent_leave_today") {
        const statuses = type === "present_today"
            ? ["PRESENT", "WFH", "HALF_DAY"]
            : ["ABSENT", "PAID_LEAVE", "UNPAID_LEAVE"];
        const branchEmps = await Employee_1.Employee.find((0, branch_1.mergeBranchFilter)({ deletedAt: null }, branch)).select("_id").lean();
        const att = branchEmps.length
            ? await Attendance_1.Attendance.find({ date: today, employeeId: { $in: branchEmps.map((e) => e._id) }, status: { $in: statuses } })
                .populate("employeeId", "employeeCode personal.fullName employment.department employment.designation")
                .limit(200)
                .lean()
            : [];
        res.json({
            type,
            title: type === "present_today" ? `Present Today (${today})` : `Absent / On Leave Today (${today})`,
            month: today,
            kind: "attendance",
            rows: att.map((a) => ({
                _id: a._id,
                code: a.employeeId?.employeeCode || "-",
                name: a.employeeId?.personal?.fullName || "Employee",
                department: a.employeeId?.employment?.department || "-",
                role: a.employeeId?.employment?.designation || "-",
                inTime: a.inTime || "-",
                outTime: a.outTime || "-",
                status: a.status,
            })),
        });
        return;
    }

    if (type === "pending_onboarding") {
        const subs = await OnboardingSubmission_1.OnboardingSubmission.find((0, branch_1.mergeBranchFilter)({
            deletedAt: null,
            status: { $in: ["PENDING_REVIEW", "CORRECTION_REQUESTED"] },
        }, branch))
            .sort({ createdAt: -1 })
            .limit(100)
            .select("personal.fullName personal.email personal.phone status createdAt")
            .lean();
        res.json({
            type,
            title: "Pending Onboarding Submissions",
            month: selectedMonth,
            kind: "onboarding",
            rows: subs.map((s) => ({
                _id: s._id,
                name: s.personal?.fullName || "-",
                email: s.personal?.email || "-",
                phone: s.personal?.phone || "-",
                date: s.createdAt ? new Date(s.createdAt).toISOString().slice(0, 10) : "-",
                status: s.status,
            })),
        });
        return;
    }

    if (type === "pending_leaves") {
        const branchEmps = await Employee_1.Employee.find((0, branch_1.mergeBranchFilter)({ deletedAt: null }, branch)).select("_id").lean();
        const leaves = branchEmps.length
            ? await Leave_1.Leave.find({ status: "PENDING", employeeId: { $in: branchEmps.map((e) => e._id) } })
                .sort({ createdAt: -1 })
                .limit(100)
                .populate("employeeId", "employeeCode personal.fullName employment.department")
                .lean()
            : [];
        res.json({
            type,
            title: "Pending Leave Requests",
            month: selectedMonth,
            kind: "leaves",
            rows: leaves.map((l) => ({
                _id: l._id,
                code: l.employeeId?.employeeCode || "-",
                name: l.employeeId?.personal?.fullName || "Employee",
                department: l.employeeId?.employment?.department || "-",
                role: (l.leaveType === "CUSTOM" && l.customLeaveType ? l.customLeaveType : l.leaveType) || "-",
                date: `${l.fromDate} → ${l.toDate} (${l.days}d)`,
                note: l.reason || "",
                status: l.status,
            })),
        });
        return;
    }

    if (type === "open_tickets") {
        const tickets = await Ticket_1.Ticket.find({ deletedAt: null, status: { $in: ["OPEN", "IN_PROGRESS"] } })
            .sort({ createdAt: -1 })
            .limit(100)
            .lean();
        res.json({
            type,
            title: "Open Support Tickets",
            month: selectedMonth,
            kind: "tickets",
            rows: tickets.map((t) => ({
                _id: t._id,
                code: t.ticketNumber,
                name: t.title,
                caller: `${t.createdByName} (${t.createdByRole})`,
                role: t.priority,
                date: t.createdAt ? new Date(t.createdAt).toISOString().slice(0, 10) : "-",
                status: t.status,
            })),
        });
        return;
    }

    res.status(400).json({ error: "Unknown drilldown type" });
}));
router.get("/dashboard/employee", (0, auth_1.requireRole)(["EMPLOYEE"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const currentMonth = (0, utils_1.getCurrentMonth)();
    const today = (0, utils_1.getTodayDate)();
    const empId = req.user.employeeId || null;

    const employee = empId
        ? await Employee_1.Employee.findById(empId).select("branch employeeCode personal.fullName employment.department employment.designation employment.dateOfJoining employment.workMode status").lean()
        : null;
    const empBranch = employee ? (0, branch_1.normalizeBranch)(employee.branch) : null;

    const [monthAtt, leaves, slips, upcomingHolidays, announcements, activePoliciesCount, tickets] = await Promise.all([
        empId ? Attendance_1.Attendance.find({ employeeId: empId, month: currentMonth }).select("date status").lean() : Promise.resolve([]),
        empId ? Leave_1.Leave.find({ employeeId: empId }).sort({ createdAt: -1 }).limit(8).select("leaveType customLeaveType fromDate toDate days status reason createdAt").lean() : Promise.resolve([]),
        empId ? PayrollItem_1.PayrollItem.find({ employeeId: empId, deletedAt: null, paymentStatus: "PAID" }).sort({ month: -1 }).limit(4).select("month netPayPaise grossEarnedPaise paymentStatus paymentDate").lean() : Promise.resolve([]),
        Holiday_1.Holiday.find({ date: { $gte: today } }).sort({ date: 1 }).limit(5).select("name date isOptional").lean(),
        Announcement_1.Announcement.find({
            deletedAt: null,
            isActive: true,
            targetRoles: "EMPLOYEE",
            $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        }).sort({ createdAt: -1 }).limit(4).select("title category eventDate message createdAt").lean(),
        empBranch
            ? Policy_1.Policy.countDocuments((0, branch_1.mergeBranchFilter)({ deletedAt: null, isActive: true, targetRoles: "EMPLOYEE" }, empBranch))
            : Promise.resolve(0),
        Ticket_1.Ticket.find({ deletedAt: null, createdBy: req.user.userId }).sort({ createdAt: -1 }).limit(5).select("ticketNumber title status priority createdAt").lean(),
    ]);

    const attSummary = {
        present: 0,
        wfh: 0,
        halfDay: 0,
        absent: 0,
        paidLeave: 0,
        unpaidLeave: 0,
        weeklyOff: 0,
        holiday: 0,
        marked: monthAtt.length,
    };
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
        else if (a.status === "WEEKLY_OFF")
            attSummary.weeklyOff++;
        else if (a.status === "HOLIDAY")
            attSummary.holiday++;
    }
    const effectivePresent = attSummary.present +
        attSummary.wfh +
        attSummary.paidLeave +
        attSummary.weeklyOff +
        attSummary.holiday +
        attSummary.halfDay * 0.5;
    const attendancePct = attSummary.marked > 0 ? Math.min(100, Math.round((effectivePresent / attSummary.marked) * 100)) : 0;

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
            branch: empBranch,
            name: employee.personal?.fullName || req.user.name,
            employeeCode: employee.employeeCode || "",
            department: employee.employment?.department || "",
            designation: employee.employment?.designation || "",
            dateOfJoining: employee.employment?.dateOfJoining || "",
            workMode: employee.employment?.workMode === "WFH" ? "WFH" : "OFFICE",
            faceAttendanceRequired: empBranch === "CHENNAI" || employee.employment?.workMode === "WFH",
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
        recentLeaves: leaves.slice(0, 4).map((l) => ({
            ...l,
            leaveType: l.leaveType === "CUSTOM" && l.customLeaveType ? l.customLeaveType : l.leaveType,
        })),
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
    const branch = (0, branch_1.getRequestBranch)(req);
    let allowedRunIds = null;
    if (req.user.role === "ACCOUNTS") {
        const nonDraftRuns = await PayrollRun_1.PayrollRun.find((0, branch_1.mergeBranchFilter)({
            month,
            status: { $ne: "HR_DRAFT" },
            deletedAt: null,
        }, branch))
            .select("_id")
            .lean();
        allowedRunIds = nonDraftRuns.map((r) => r._id);
    }
    if (type === "payroll_register") {
        const filter = { month, deletedAt: null };
        if (allowedRunIds !== null)
            filter.runId = { $in: allowedRunIds };
        const rows = await PayrollItem_1.PayrollItem.find((0, branch_1.mergeBranchFilter)(filter, branch))
            .sort({ employeeCode: 1 })
            .lean();
        res.json({ type, month, branch, rows });
        return;
    }
    if (type === "department_cost") {
        const match = { month, deletedAt: null };
        if (allowedRunIds !== null)
            match.runId = { $in: allowedRunIds };
        const rows = await PayrollItem_1.PayrollItem.aggregate([
            { $match: (0, branch_1.mergeBranchFilter)(match, branch) },
            {
                $group: {
                    _id: "$department",
                    employees: { $sum: 1 },
                    grossPaise: {
                        $sum: {
                            $add: [
                                { $ifNull: ["$grossEarnedPaise", 0] },
                                { $ifNull: ["$overtimePaise", 0] },
                                { $ifNull: ["$bonusPaise", 0] },
                                { $ifNull: ["$incentivesPaise", 0] },
                                { $ifNull: ["$reimbursementsPaise", 0] },
                            ],
                        },
                    },
                    deductionsPaise: { $sum: "$totalDeductionsPaise" },
                    netPaise: { $sum: "$netPayPaise" },
                },
            },
            { $sort: { netPaise: -1 } },
        ]);
        res.json({
            type,
            month,
            branch,
            rows: rows.map((r) => ({ department: r._id, ...r })),
        });
        return;
    }
    if (type === "statutory_summary") {
        const filter = { month, deletedAt: null };
        if (allowedRunIds !== null)
            filter.runId = { $in: allowedRunIds };
        const rows = await PayrollItem_1.PayrollItem.find((0, branch_1.mergeBranchFilter)(filter, branch))
            .select("employeeCode employeeName department pfPaise esiPaise ptPaise tdsPaise")
            .sort({ employeeCode: 1 })
            .lean();
        res.json({ type, month, branch, rows });
        return;
    }
    if (type === "attendance_summary") {
        const employees = await Employee_1.Employee.find((0, branch_1.mergeBranchFilter)({ deletedAt: null, status: "ACTIVE" }, branch))
            .select("employeeCode personal.fullName employment.department")
            .sort({ employeeCode: 1 })
            .lean();
        const empIds = employees.map((e) => e._id);
        const records = empIds.length
            ? await Attendance_1.Attendance.find({ month, employeeId: { $in: empIds } }).lean()
            : [];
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
                    WEEKLY_OFF: 0,
                    HOLIDAY: 0,
                    ABSENT: 0,
                });
            }
            const counts = byEmp.get(k);
            counts[r.status] = (counts[r.status] || 0) + 1;
        }
        const rows = employees.map((e) => ({
            employeeCode: e.employeeCode,
            employeeName: e.personal?.fullName || "-",
            department: e.employment?.department || "-",
            ...(byEmp.get(String(e._id)) || {
                PRESENT: 0,
                WFH: 0,
                HALF_DAY: 0,
                PAID_LEAVE: 0,
                UNPAID_LEAVE: 0,
                WEEKLY_OFF: 0,
                HOLIDAY: 0,
                ABSENT: 0,
            }),
        }));
        res.json({ type, month, rows });
        return;
    }
    if (type === "joiners_leavers") {
        const [joiners, leavers] = await Promise.all([
            Employee_1.Employee.find((0, branch_1.mergeBranchFilter)({
                deletedAt: null,
                "employment.dateOfJoining": { $regex: `^${month}` },
            }, branch))
                .select("employeeCode personal.fullName employment")
                .lean(),
            Employee_1.Employee.find((0, branch_1.mergeBranchFilter)({
                deletedAt: null,
                status: "EXITED",
                "exitInfo.lastWorkingDay": { $regex: `^${month}` },
            }, branch))
                .select("employeeCode personal.fullName employment exitInfo")
                .lean(),
        ]);
        res.json({ type, month, branch, joiners, leavers });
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
router.get("/dev-emails/attachment/:filename", (0, auth_1.requireRole)(["ADMIN", "HR", "ACCOUNTS"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const safeName = (0, route_utils_1.sanitizeFilename)(path_1.default.basename(String(req.params.filename || "")));
    if (!safeName || safeName.includes("..")) {
        res.status(400).json({ error: "Invalid filename" });
        return;
    }
    const filePath = path_1.default.join(getDevMailDir(), safeName);
    try {
        const buf = await promises_1.default.readFile(filePath);
        const isPdf = safeName.toLowerCase().endsWith(".pdf");
        res.setHeader("Content-Type", isPdf ? "application/pdf" : "application/octet-stream");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
        res.send(buf);
    }
    catch {
        res.status(404).json({ error: "Attachment not found" });
    }
}));
router.get("/birthdays", auth_1.requireAuth, async (req, res) => {
    await (0, db_1.connectDB)();
    await (0, birthday_wishes_1.processBirthdayWishes)().catch(() => null);
    const ist = (0, utils_1.getISTDateTime)();
    const todayStr = ist.dateStr;
    const [curYear, curMonth, curDay] = todayStr.split("-").map(Number);
    const todayUtc = Date.UTC(curYear, curMonth - 1, curDay);
    const baseEmpFilter = {
        deletedAt: null,
        status: "ACTIVE",
        "personal.dob": { $regex: /^\d{4}-\d{2}-\d{2}$/ },
    };
    const empFilter = auth_1.STAFF_ROLES.has(req.user.role)
        ? (0, branch_1.mergeBranchFilter)(baseEmpFilter, (0, branch_1.getRequestBranch)(req))
        : baseEmpFilter;
    const employees = await Employee_1.Employee.find(empFilter)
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
