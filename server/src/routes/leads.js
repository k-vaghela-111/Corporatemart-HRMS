"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const zlib_1 = __importDefault(require("zlib"));
const multer_1 = __importDefault(require("multer"));
const XLSX = require("xlsx");
const zod_1 = require("zod");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const HiringLead_1 = require("../models/HiringLead");
const Settings_1 = require("../models/Settings");
const storage_1 = require("../lib/storage");
const pdf_1 = require("../lib/pdf");
const mail_1 = require("../lib/mail");
const cache_1 = require("../lib/cache");
const audit_1 = require("../lib/audit");
const notify_1 = require("../lib/notify");
const rate_limit_1 = require("../lib/rate-limit");
const utils_1 = require("../lib/utils");
const route_utils_1 = require("../lib/route-utils");
const aptitude_bank_1 = require("../lib/aptitude-bank");
const email_template_1 = require("../lib/email-template");
const branch_1 = require("../lib/branch");

const router = (0, express_1.Router)();

const memUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
});

const videoUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 12 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const mime = String(file.mimetype || "").split(";")[0].trim().toLowerCase();
        if (!mime || mime.startsWith("video/") || mime === "audio/webm" || mime === "application/octet-stream") {
            cb(null, true);
        }
        else {
            const err = new Error("Only WebM, MP4, or MOV intro videos are allowed.");
            err.status = 400;
            cb(err);
        }
    },
});

function getClientBaseUrl(req) {
    if (process.env.CLIENT_URL && process.env.CLIENT_URL.trim()) {
        return process.env.CLIENT_URL.trim().replace(/\/$/, "");
    }
    const origin = String(req.headers?.origin || "").trim();
    if (origin && /^https?:\/\//i.test(origin)) {
        return origin.replace(/\/$/, "");
    }
    const host = req.get?.("host");
    if (host) {
        const proto = req.headers?.["x-forwarded-proto"] || req.protocol || "https";
        return `${String(proto).split(",")[0].trim()}://${host}`;
    }
    return "http://localhost:5173";
}

function normKey(k) {
    return String(k || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

function pickField(rowMap, candidates) {
    for (const c of candidates) {
        if (rowMap[c] !== undefined && String(rowMap[c]).trim() !== "") {
            return String(rowMap[c]).trim();
        }
    }
    const keys = Object.keys(rowMap);
    for (const c of candidates) {
        const matchKey = keys.find((k) => k.includes(c) && rowMap[k] !== undefined && String(rowMap[k]).trim() !== "");
        if (matchKey) {
            return String(rowMap[matchKey]).trim();
        }
    }
    return "";
}

function normalizeImportedRole(raw) {
    const val = String(raw || "").trim();
    if (!val)
        return "";
    const upperMap = {
        bde: "BDE",
        bdm: "BDM",
        cdm: "CDM",
        rsm: "RSM",
        bm: "BM",
        cs: "CS",
        hr: "HR",
        operation: "OPERATION",
        operations: "OPERATION",
    };
    return upperMap[val.toLowerCase()] || val;
}

function extractDocxText(buffer) {
    try {
        // Locate word/document.xml inside ZIP local file headers
        let offset = 0;
        while (offset + 30 < buffer.length) {
            if (buffer.readUInt32LE(offset) !== 0x04034b50)
                break;
            const compMethod = buffer.readUInt16LE(offset + 8);
            const compSize = buffer.readUInt32LE(offset + 18);
            const nameLen = buffer.readUInt16LE(offset + 26);
            const extraLen = buffer.readUInt16LE(offset + 28);
            const fileName = buffer.toString("utf8", offset + 30, offset + 30 + nameLen);
            const dataStart = offset + 30 + nameLen + extraLen;
            const dataEnd = dataStart + compSize;
            if (fileName === "word/document.xml" && compSize > 0 && dataEnd <= buffer.length) {
                const rawComp = buffer.subarray(dataStart, dataEnd);
                const xmlBuf = compMethod === 8 ? zlib_1.default.inflateRawSync(rawComp) : rawComp;
                const xml = xmlBuf.toString("utf8");
                return xml
                    .replace(/<\/w:p>/g, "\n")
                    .replace(/<w:br[^>]*\/>/g, "\n")
                    .replace(/<[^>]+>/g, "")
                    .replace(/&amp;/g, "&")
                    .replace(/&lt;/g, "<")
                    .replace(/&gt;/g, ">")
                    .replace(/&quot;/g, "\"")
                    .replace(/&apos;/g, "'")
                    .replace(/\n{3,}/g, "\n\n")
                    .trim();
            }
            if (compSize === 0)
                break;
            offset = dataEnd;
        }
    }
    catch {
        // Ignore parse failure
    }
    return "";
}

function stripHtmlToText(html) {
    return String(html || "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|li|h1|h2|h3|h4|tr)>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function getLogoBufferForEmail(settings, companyLogoBuffer, isTenderMart = false) {
    if (isTenderMart) {
        try {
            const tenderEmailLogoPath = path_1.default.resolve(__dirname, "../assets/tender-mart-logo-email.png");
            if (fs_1.default.existsSync(tenderEmailLogoPath)) {
                return fs_1.default.readFileSync(tenderEmailLogoPath);
            }
        }
        catch {
            return null;
        }
        return null;
    }
    try {
        const emailLogoPath = path_1.default.resolve(__dirname, "../assets/corporate-mart-logo-email.png");
        if (fs_1.default.existsSync(emailLogoPath)) {
            return fs_1.default.readFileSync(emailLogoPath);
        }
    }
    catch {
        // fallback below
    }
    if (companyLogoBuffer)
        return companyLogoBuffer;
    try {
        return fs_1.default.readFileSync(path_1.default.resolve(__dirname, "../assets/corporate-mart-logo.png"));
    }
    catch {
        return null;
    }
}

async function generateAndSendOfferForLead(lead, settings, req) {
    if (!lead.email || !lead.email.trim()) {
        throw new Error("Candidate email is required to send the offer letter");
    }
    let companyLogoBuffer = null;
    if (settings?.companyLogoKey) {
        try {
            companyLogoBuffer = await storage_1.storageService.readBuffer(settings.companyLogoKey);
        }
        catch {
            companyLogoBuffer = null;
        }
    }
    if (!lead.onboardingToken) {
        lead.onboardingToken = crypto_1.default.randomBytes(16).toString("hex");
    }
    const brandMeta = (0, pdf_1.resolveBrandMeta)(req?.body?.offerBrand || req?.body?.brand || "CORPORATE_MART");
    const companyName = brandMeta.isTenderMart ? brandMeta.wordmark : (settings?.companyName || "corporate-mart");
    const clientUrl = req ? getClientBaseUrl(req) : (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
    const onboardingUrl = `${clientUrl}/join?token=${lead.onboardingToken}`;
    const roleLabel = (0, pdf_1.expandRoleFullForm)(lead.interestedRole || "Team Member");

    const sal = lead.joiningSalary || {};
    const isJoining = req?.body?.isJoiningLetter === true;
    const location = lead.branch === "CHENNAI" ? "Chennai" : "Prahlad Nagar, Ahmedabad";
    const pdfPayload = {
        brand: brandMeta.key,
        companyName: brandMeta.legalName,
        companyAddress: settings?.companyAddress || "",
        companyLogoBuffer: brandMeta.isTenderMart ? null : companyLogoBuffer,
        candidateName: lead.name,
        candidateEmail: lead.email,
        candidatePhone: lead.phone,
        role: roleLabel,
        location,
        dateOfJoining: lead.dateOfJoining,
        onboardingUrl,
        salary: sal,
        templateText: settings?.offerLetterTemplateText || "",
    };
    const pdfBuffer = isJoining
        ? await (0, pdf_1.generateJoiningLetterPdf)(pdfPayload)
        : await (0, pdf_1.generateOfferLetterPdf)(pdfPayload);

    const safeName = lead.name.replace(/[^a-zA-Z0-9_-]/g, "_") || "Candidate";
    const attachments = [
        {
            filename: `${brandMeta.filenamePrefix}-${isJoining ? "Joining-Letter" : "Offer-Letter"}-${safeName}.pdf`,
            content: pdfBuffer,
            contentType: "application/pdf",
        },
    ];

    if (settings?.offerLetterFileKey && settings.offerLetterFileKey.toLowerCase().endsWith(".pdf")) {
        try {
            const uploadedPdf = await storage_1.storageService.readBuffer(settings.offerLetterFileKey);
            if (uploadedPdf && uploadedPdf.length > 100) {
                attachments.push({
                    filename: settings.offerLetterFileName || "Company-Offer-Annexure.pdf",
                    content: uploadedPdf,
                    contentType: "application/pdf",
                });
            }
        }
        catch {
            // Optional annexure fallback
        }
    }

    const emailLogoBuf = getLogoBufferForEmail(settings, companyLogoBuffer, brandMeta.isTenderMart);
    if (emailLogoBuf) {
        attachments.push({
            filename: brandMeta.isTenderMart ? "tender-mart-logo.png" : "corporate-mart-logo.png",
            content: emailLogoBuf,
            contentType: "image/png",
            cid: "corporatemart-logo",
        });
    }

    const docLabel = isJoining ? "Appointment / Joining Letter" : "Offer Letter";
    const html = (0, email_template_1.buildBrandedEmail)({
        companyName,
        companyAddress: settings?.companyAddress || undefined,
        hasLogoCid: Boolean(emailLogoBuf),
        title: `${docLabel} & Digital Onboarding`,
        subtitle: `${roleLabel} · Appointment Confirmation`,
        greeting: `Dear <strong>${(0, email_template_1.escHtml)(lead.name)}</strong>,`,
        intro: `Congratulations! Following our selection process, we are pleased to ${isJoining ? "confirm your appointment as" : "offer you the position of"} <strong>${(0, email_template_1.escHtml)(roleLabel)}</strong> at <strong>${(0, email_template_1.escHtml)(companyName)}</strong>.`,
        details: [
            { label: "Candidate Name", value: lead.name },
            { label: "Selected Role / Designation", value: roleLabel },
            { label: "Date of Joining", value: lead.dateOfJoining || "TBD" },
            {
                label: "Reporting Location",
                value: (0, email_template_1.buildAddressLink)(settings?.companyAddress || "Office No. 405, Shivalik Abaise, Near Shivalik Square-01, Anand Nagar, Ahmedabad - 380051", "#0284c7"),
                rawHtml: true,
            },
        ],
        bodyHtml: `<p style="margin:0 0 12px;">Your personalized <strong>${docLabel} PDF</strong> is attached to this email for your records. Before your joining date, please complete your digital onboarding and KYC verification (Photo, Aadhaar, PAN, and Bank details) using the button below.</p>`,
        ctaLabel: "Complete Digital Onboarding Form",
        ctaUrl: onboardingUrl,
    });

    return mail_1.mailService.send({
        to: lead.email.trim(),
        subject: `${docLabel} & Onboarding Form (${roleLabel}) - ${companyName}`,
        html,
        attachments,
    });
}

router.get("/", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const callStatus = String(req.query.callStatus || "ALL");
    const finalStatus = String(req.query.finalStatus || "ALL");
    const interestedRole = String(req.query.interestedRole || "ALL");
    const scheduledOnly = req.query.scheduledOnly === "1";
    const leadType = String(req.query.leadType || "ALL").trim().toUpperCase();
    const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.fromDate || "")) ? String(req.query.fromDate) : "";
    const toDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.toDate || "")) ? String(req.query.toDate) : "";
    const exactDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || "")) ? String(req.query.date) : "";
    const interviewDateFilter = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.interviewDate || "")) ? String(req.query.interviewDate) : "";
    const search = String(req.query.search || "").trim();
    const pageRaw = Number.parseInt(String(req.query.page || "1"), 10);
    const limitRaw = Number.parseInt(String(req.query.limit || "20"), 10);
    const isAdminExport = req.query.export === "1" && req.user.role === "ADMIN";
    const page = isAdminExport ? 1 : (Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1);
    const limit = isAdminExport ? 10000 : (Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 500) : 20);

    await (0, db_1.connectDB)();
    const branch = (0, branch_1.getRequestBranch)(req);
    const baseFilter = { deletedAt: null };
    const scopedBaseFilter = (0, branch_1.mergeBranchFilter)(baseFilter, branch);
    const baseConditions = [baseFilter];
    let dateCondition = null;
    if (leadType === "MASTER_DATA" || leadType === "SELECTED_CANDIDATE") {
        baseConditions.push({ leadType });
    }
    if (exactDate) {
        dateCondition = {
            createdAt: {
                $gte: new Date(`${exactDate}T00:00:00.000+05:30`),
                $lte: new Date(`${exactDate}T23:59:59.999+05:30`),
            },
        };
        baseConditions.push(dateCondition);
    }
    else if (fromDate || toDate) {
        const createdAt = {};
        if (fromDate)
            createdAt.$gte = new Date(`${fromDate}T00:00:00.000+05:30`);
        if (toDate)
            createdAt.$lte = new Date(`${toDate}T23:59:59.999+05:30`);
        dateCondition = { createdAt };
        baseConditions.push(dateCondition);
    }
    if (interestedRole && interestedRole !== "ALL")
        baseConditions.push({ interestedRole });
    if (search) {
        const safeSearch = (0, route_utils_1.escapeRegex)(search);
        baseConditions.push({
            $or: [
                { name: { $regex: safeSearch, $options: "i" } },
                { phone: { $regex: safeSearch, $options: "i" } },
                { email: { $regex: safeSearch, $options: "i" } },
                { city: { $regex: safeSearch, $options: "i" } },
                { interestedRole: { $regex: safeSearch, $options: "i" } },
                { source: { $regex: safeSearch, $options: "i" } },
                { department: { $regex: safeSearch, $options: "i" } },
                { candidateOutcome: { $regex: safeSearch, $options: "i" } },
                { remarks: { $regex: safeSearch, $options: "i" } },
            ],
        });
    }
    const scheduledMatch = {
        $or: [
            { interviewDate: { $nin: ["", null] } },
            { callStatus: { $in: ["INTERVIEW_SCHEDULED", "INTERVIEW_RESCHEDULED"] } },
        ],
    };
    const statsBaseFilter = baseConditions.length === 1 ? baseConditions[0] : { $and: baseConditions };
    const finalMatch = finalStatus === "REJECTED"
        ? { $or: [{ finalStatus: "REJECTED" }, { pipelineStage: "REJECTED" }] }
        : { finalStatus };
    const filterConditions = [...baseConditions];
    if (callStatus && callStatus !== "ALL")
        filterConditions.push({ callStatus });
    if (finalStatus && finalStatus !== "ALL")
        filterConditions.push(finalMatch);
    if (scheduledOnly)
        filterConditions.push(scheduledMatch);
    if (interviewDateFilter)
        filterConditions.push({ interviewDate: interviewDateFilter });
    const filter = filterConditions.length === 1 ? filterConditions[0] : { $and: filterConditions };

    const skip = (page - 1) * limit;
    const scopedFilter = (0, branch_1.mergeBranchFilter)(filter, branch);
    const scopedStatsBase = (0, branch_1.mergeBranchFilter)(statsBaseFilter, branch);
    const extraFacetConditions = [];
    if (callStatus && callStatus !== "ALL")
        extraFacetConditions.push({ callStatus });
    if (finalStatus && finalStatus !== "ALL")
        extraFacetConditions.push(finalMatch);
    if (scheduledOnly)
        extraFacetConditions.push(scheduledMatch);
    if (interviewDateFilter)
        extraFacetConditions.push({ interviewDate: interviewDateFilter });
    const totalFacetStages = extraFacetConditions.length
        ? [{ $match: extraFacetConditions.length === 1 ? extraFacetConditions[0] : { $and: extraFacetConditions } }, { $count: "n" }]
        : [{ $count: "n" }];

    const computeTabCounts = async (matchFilter) => {
        const grouped = await HiringLead_1.HiringLead.aggregate([
            { $match: matchFilter },
            { $group: { _id: "$leadType", count: { $sum: 1 } } },
        ]);
        let all = 0;
        let masterData = 0;
        let selectedCandidate = 0;
        for (const row of grouped) {
            all += row.count;
            if (row._id === "MASTER_DATA")
                masterData = row.count;
            else if (row._id === "SELECTED_CANDIDATE")
                selectedCandidate = row.count;
        }
        return { all, masterData, selectedCandidate };
    };
    const dateScopedBaseFilter = dateCondition
        ? (0, branch_1.mergeBranchFilter)({ $and: [baseFilter, dateCondition] }, branch)
        : null;
    const [leads, tabCounts, facetResult] = await Promise.all([
        HiringLead_1.HiringLead.find(scopedFilter)
            .select("name branch phone email city experience source leadType department selectionDate offerSalaryFix offerVariable candidateOutcome callStatus callCount lastCalledAt screeningStatus pipelineStage interestedRole interviewDate interviewTime finalStatus dateOfJoining joiningSalary offerStatus offerSentAt offerError remarks createdAt updatedAt")
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        dateScopedBaseFilter
            ? computeTabCounts(dateScopedBaseFilter)
            : (0, cache_1.getCachedLeadsCounts)(branch, () => computeTabCounts(scopedBaseFilter)),
        HiringLead_1.HiringLead.aggregate([
            { $match: scopedStatsBase },
            {
                $facet: {
                    total: totalFacetStages,
                    active: [{ $match: { finalStatus: { $nin: ["SELECTED", "REJECTED", "NOT_INTERESTED"] } } }, { $count: "n" }],
                    hot: [{ $match: { callStatus: "HOT" } }, { $count: "n" }],
                    scheduled: [{ $match: scheduledMatch }, { $count: "n" }],
                    selected: [{ $match: { $or: [{ finalStatus: "SELECTED" }, { pipelineStage: "SELECTED" }] } }, { $count: "n" }],
                    rejected: [{ $match: { $or: [{ finalStatus: "REJECTED" }, { pipelineStage: "REJECTED" }] } }, { $count: "n" }],
                },
            },
        ]),
    ]);
    const facet = facetResult[0] || {};
    const total = facet.total?.[0]?.n ?? 0;
    const activeCount = facet.active?.[0]?.n ?? 0;
    const hotCount = facet.hot?.[0]?.n ?? 0;
    const scheduledCount = facet.scheduled?.[0]?.n ?? 0;
    const selectedCount = facet.selected?.[0]?.n ?? 0;
    const rejectedCount = facet.rejected?.[0]?.n ?? 0;
    const allCount = tabCounts.all;
    const masterDataCount = tabCounts.masterData;
    const selectedCandidateCount = tabCounts.selectedCandidate;

    res.json({
        leads,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        counts: {
            all: allCount,
            masterData: masterDataCount,
            selectedCandidate: selectedCandidateCount,
        },
        stats: {
            total: activeCount,
            hot: hotCount,
            scheduled: scheduledCount,
            selected: selectedCount,
            rejected: rejectedCount,
        },
    });
});

router.get("/daily-calls", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const today = (0, utils_1.getISTDateTime)().dateStr;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || "")) ? String(req.query.date) : today;
    await (0, db_1.connectDB)();
    const branch = (0, branch_1.getRequestBranch)(req);
    const leads = await HiringLead_1.HiringLead.find((0, branch_1.mergeBranchFilter)({
        deletedAt: null,
        "callLogs.date": date,
    }, branch))
        .select("name phone email city interestedRole callStatus callCount callLogs")
        .lean();

    const calls = [];
    const uniqueLeadIds = new Set();
    const breakdown = {
        HOT: 0,
        WARM: 0,
        INTERESTED: 0,
        INTERVIEW_SCHEDULED: 0,
        INTERVIEW_RESCHEDULED: 0,
        NOT_PICKUP: 0,
        NOT_INTERESTED: 0,
        COMPANY_DETAILS_SHARED: 0,
        NOT_FIT: 0,
        LOST: 0,
        PENDING: 0,
    };

    for (const lead of leads) {
        const matchingLogs = (lead.callLogs || []).filter((l) => l.date === date);
        if (matchingLogs.length > 0) {
            uniqueLeadIds.add(String(lead._id));
        }
        for (const log of matchingLogs) {
            const st = log.status || lead.callStatus || "PENDING";
            if (breakdown[st] !== undefined)
                breakdown[st]++;
            calls.push({
                _id: String(log._id || `${lead._id}-${log.calledAt}`),
                leadId: String(lead._id),
                name: lead.name,
                phone: lead.phone,
                email: lead.email,
                city: lead.city,
                interestedRole: lead.interestedRole || "",
                status: st,
                callCount: lead.callCount || matchingLogs.length,
                calledAt: log.calledAt,
                calledByName: log.calledByName || "HR",
                note: log.note || "",
            });
        }
    }
    calls.sort((a, b) => new Date(b.calledAt).getTime() - new Date(a.calledAt).getTime());

    res.json({
        date,
        totalCalls: calls.length,
        uniqueLeads: uniqueLeadIds.size,
        breakdown,
        calls,
    });
});

// Admin & HR Calls Overview (Total calls, Interested, Not Interested, Not Pick Up, Interview Scheduled)
router.get("/calls-overview", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const date = String(req.query.date || "ALL");
    const search = String(req.query.search || "").trim().toLowerCase();
    await (0, db_1.connectDB)();
    const branch = (0, branch_1.getRequestBranch)(req);
    const filter = { deletedAt: null };
    if (date !== "ALL" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
        filter["callLogs.date"] = date;
    }
    else {
        filter.callCount = { $gt: 0 };
    }
    if (search) {
        const safeSearch = (0, route_utils_1.escapeRegex)(search);
        filter.$or = [
            { name: { $regex: safeSearch, $options: "i" } },
            { phone: { $regex: safeSearch, $options: "i" } },
            { email: { $regex: safeSearch, $options: "i" } },
            { city: { $regex: safeSearch, $options: "i" } },
            { interestedRole: { $regex: safeSearch, $options: "i" } },
        ];
    }
    const leads = await HiringLead_1.HiringLead.find((0, branch_1.mergeBranchFilter)(filter, branch))
        .select("name phone email city interestedRole callStatus callCount interviewDate interviewTime screeningStatus pipelineStage callLogs updatedAt")
        .sort({ lastCalledAt: -1, updatedAt: -1 })
        .limit(500)
        .lean();

    const calls = [];
    let totalCalls = 0;
    let interested = 0;
    let notInterested = 0;
    let notPickup = 0;
    let screeningLinkSent = 0;
    let interviewScheduled = 0;

    for (const lead of leads) {
        const logs = Array.isArray(lead.callLogs) ? lead.callLogs : [];
        const matchedLogs = date !== "ALL" && /^\d{4}-\d{2}-\d{2}$/.test(date)
            ? logs.filter((l) => l.date === date)
            : logs;
        if (matchedLogs.length === 0)
            continue;

        totalCalls += matchedLogs.length;
        const st = lead.callStatus || "PENDING";
        if (st === "INTERESTED" || st === "HOT" || st === "WARM")
            interested++;
        else if (st === "NOT_INTERESTED" || st === "LOST")
            notInterested++;
        else if (st === "NOT_PICKUP")
            notPickup++;

        if (st === "INTERVIEW_SCHEDULED" || st === "INTERVIEW_RESCHEDULED" || Boolean(lead.interviewDate)) {
            interviewScheduled++;
        }
        if (lead.screeningStatus && lead.screeningStatus !== "NOT_SENT") {
            screeningLinkSent++;
        }

        let latestLog = matchedLogs[0];
        let latestTs = new Date(latestLog.calledAt || 0).getTime() || 0;
        for (let i = 1; i < matchedLogs.length; i++) {
            const candidate = matchedLogs[i];
            const ts = new Date(candidate.calledAt || 0).getTime() || 0;
            if (ts >= latestTs) {
                latestLog = candidate;
                latestTs = ts;
            }
        }
        calls.push({
            _id: String(lead._id),
            leadId: String(lead._id),
            name: lead.name,
            phone: lead.phone,
            email: lead.email,
            city: lead.city || "",
            interestedRole: lead.interestedRole || "",
            status: st,
            currentCallStatus: st,
            callCount: lead.callCount || logs.length,
            interviewDate: lead.interviewDate || "",
            interviewTime: lead.interviewTime || "",
            screeningStatus: lead.screeningStatus || "NOT_SENT",
            pipelineStage: lead.pipelineStage || "NONE",
            date: latestLog.date || "",
            calledAt: latestLog.calledAt,
            calledByName: latestLog.calledByName || "HR",
            note: latestLog.note || "",
        });
    }

    calls.sort((a, b) => new Date(b.calledAt).getTime() - new Date(a.calledAt).getTime());
    res.json({
        date,
        summary: {
            totalCalls,
            interested,
            notInterested,
            notPickup,
            screeningLinkSent,
            interviewScheduled,
        },
        calls,
    });
}));

router.get("/interviews-by-date", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const rawDate = String(req.query.date || "").trim();
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : (0, utils_1.getISTDateTime)().dateStr;
    await (0, db_1.connectDB)();
    const branch = (0, branch_1.getRequestBranch)(req);
    const docs = await HiringLead_1.HiringLead.find(
        (0, branch_1.mergeBranchFilter)({ deletedAt: null, interviewDate: targetDate }, branch)
    )
        .select("name phone email city experience interestedRole callStatus pipelineStage screeningStatus interviewDate interviewTime finalStatus remarks branch")
        .lean();
    docs.sort((a, b) => {
        const ta = String(a.interviewTime || "").trim();
        const tb = String(b.interviewTime || "").trim();
        if (ta && tb && ta !== tb)
            return ta.localeCompare(tb);
        if (ta && !tb)
            return -1;
        if (!ta && tb)
            return 1;
        return String(a.name || "").localeCompare(String(b.name || ""));
    });
    res.json({
        date: targetDate,
        count: docs.length,
        interviews: docs,
    });
}));

// HR & Admin Interview Pipeline (Screening -> Aptitude -> HR -> Manager -> Final -> Selected)
router.get("/interviews", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const stage = String(req.query.stage || "ALL");
    const search = String(req.query.search || "").trim();
    await (0, db_1.connectDB)();
    const inPipelineOr = [
        { pipelineStage: { $ne: "NONE" } },
        { screeningStatus: { $ne: "NOT_SENT" } },
    ];
    const rejectedOr = [
        { pipelineStage: "REJECTED" },
        { finalStatus: "REJECTED" },
    ];
    const searchCond = search
        ? (() => {
            const safe = (0, route_utils_1.escapeRegex)(search);
            return {
                $or: [
                    { name: { $regex: safe, $options: "i" } },
                    { phone: { $regex: safe, $options: "i" } },
                    { email: { $regex: safe, $options: "i" } },
                    { interestedRole: { $regex: safe, $options: "i" } },
                ],
            };
        })()
        : null;

    const branch = (0, branch_1.getRequestBranch)(req);
    const funnelBaseFilter = (0, branch_1.mergeBranchFilter)({
        deletedAt: null,
        $or: inPipelineOr,
    }, branch);
    const rejectedCountFilter = (0, branch_1.mergeBranchFilter)({
        deletedAt: null,
        $or: rejectedOr,
    }, branch);

    let docsPromise;
    if (stage === "REJECTED") {
        const conds = [{ deletedAt: null }, { $or: rejectedOr }];
        if (searchCond)
            conds.push(searchCond);
        docsPromise = HiringLead_1.HiringLead.find((0, branch_1.mergeBranchFilter)({ $and: conds }, branch))
            .select("-callLogs")
            .sort({ updatedAt: -1 })
            .limit(500)
            .lean();
    }
    else if (stage === "ALL" || !stage) {
        const pipelineConds = [{ deletedAt: null }, { $or: inPipelineOr }];
        const directRejectedConds = [{ deletedAt: null, pipelineStage: "NONE", screeningStatus: "NOT_SENT", finalStatus: "REJECTED" }];
        if (searchCond) {
            pipelineConds.push(searchCond);
            directRejectedConds.push(searchCond);
        }
        docsPromise = Promise.all([
            HiringLead_1.HiringLead.find((0, branch_1.mergeBranchFilter)({ $and: pipelineConds }, branch))
                .select("-callLogs")
                .sort({ updatedAt: -1 })
                .limit(300)
                .lean(),
            HiringLead_1.HiringLead.find((0, branch_1.mergeBranchFilter)({ $and: directRejectedConds }, branch))
                .select("-callLogs")
                .sort({ updatedAt: -1 })
                .limit(200)
                .lean(),
        ]).then(([pipelineDocs, directRejectedDocs]) => {
            const seen = new Set();
            const merged = [];
            for (const d of [...pipelineDocs, ...directRejectedDocs]) {
                const id = String(d._id);
                if (!seen.has(id)) {
                    seen.add(id);
                    merged.push(d);
                }
            }
            merged.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
            return merged;
        });
    }
    else {
        const conds = [{ deletedAt: null, pipelineStage: stage }, { $or: inPipelineOr }];
        if (searchCond)
            conds.push(searchCond);
        docsPromise = HiringLead_1.HiringLead.find((0, branch_1.mergeBranchFilter)({ $and: conds }, branch))
            .select("-callLogs")
            .sort({ updatedAt: -1 })
            .limit(300)
            .lean();
    }

    const [docs, funnelFacet, rejectedTotal] = await Promise.all([
        docsPromise,
        HiringLead_1.HiringLead.aggregate([
            { $match: funnelBaseFilter },
            {
                $facet: {
                    linkSent: [{ $count: "n" }],
                    screeningSubmitted: [{ $match: { $or: [{ introVideoKey: { $nin: ["", null] } }, { screeningStatus: { $in: ["SUBMITTED", "ACCEPTED", "REJECTED"] } }] } }, { $count: "n" }],
                    screeningSelected: [{ $match: { "rounds.screening.status": "SELECTED" } }, { $count: "n" }],
                    aptitudeSelected: [{ $match: { "rounds.aptitude.status": "SELECTED" } }, { $count: "n" }],
                    hrSelected: [{ $match: { "rounds.hrRound.status": "SELECTED" } }, { $count: "n" }],
                    managerSelected: [{ $match: { "rounds.managerRound.status": "SELECTED" } }, { $count: "n" }],
                    finalSelected: [{ $match: { $or: [{ pipelineStage: "SELECTED" }, { "rounds.finalRound.status": "SELECTED" }] } }, { $count: "n" }],
                },
            },
        ]),
        HiringLead_1.HiringLead.countDocuments(rejectedCountFilter),
    ]);

    const leads = await Promise.all(docs.map(async (lead) => {
        let introVideoUrl = "";
        if (lead.introVideoKey) {
            try {
                introVideoUrl = await storage_1.storageService.getSignedReadUrl(lead.introVideoKey);
            }
            catch {
                introVideoUrl = "";
            }
        }
        return { ...lead, introVideoUrl };
    }));

    const ff = funnelFacet[0] || {};
    const funnel = {
        linkSent: ff.linkSent?.[0]?.n ?? 0,
        screeningSubmitted: ff.screeningSubmitted?.[0]?.n ?? 0,
        screeningSelected: ff.screeningSelected?.[0]?.n ?? 0,
        aptitudeSelected: ff.aptitudeSelected?.[0]?.n ?? 0,
        hrSelected: ff.hrSelected?.[0]?.n ?? 0,
        managerSelected: ff.managerSelected?.[0]?.n ?? 0,
        finalSelected: ff.finalSelected?.[0]?.n ?? 0,
        rejected: rejectedTotal ?? 0,
    };

    res.json({ leads, funnel });
}));

// Public Candidate Self-Intro Video Page endpoints
router.get("/intro/:token", (0, route_utils_1.asyncHandler)(async (req, res) => {
    const token = String(req.params.token || "").trim();
    if (!token || token.length < 12) {
        res.status(404).json({ error: "Invalid intro video link" });
        return;
    }
    await (0, db_1.connectDB)();
    const [lead, settings] = await Promise.all([
        HiringLead_1.HiringLead.findOne({ introToken: token, deletedAt: null })
            .select("name interestedRole screeningStatus introVideoKey introSubmittedAt")
            .lean(),
        (0, cache_1.getCachedSettings)(),
    ]);
    if (!lead) {
        res.status(404).json({ error: "This intro video link is invalid or expired" });
        return;
    }
    res.json({
        candidate: {
            name: lead.name,
            interestedRole: lead.interestedRole || "Candidate",
            companyName: settings?.companyName || "CorporateMart",
            screeningStatus: lead.screeningStatus || "LINK_SENT",
            alreadySubmitted: Boolean(lead.introVideoKey),
            introSubmittedAt: lead.introSubmittedAt || null,
        },
    });
}));

router.post("/intro/:token/upload", videoUpload.single("video"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const ip = (0, rate_limit_1.getClientIp)(req);
    const rl = await (0, rate_limit_1.checkRateLimit)(`intro_vid:${ip}`, 15, 600);
    if (!rl.allowed) {
        res.status(429).json({ error: "Too many upload attempts. Please try again shortly." });
        return;
    }
    const token = String(req.params.token || "").trim();
    if (!token || token.length < 12) {
        res.status(404).json({ error: "Invalid intro video link" });
        return;
    }
    if (!req.file) {
        res.status(400).json({ error: "Please record or select an introduction video" });
        return;
    }
    const buf = req.file.buffer;
    if (!Buffer.isBuffer(buf) || buf.length < 128) {
        res.status(400).json({ error: "Recorded video is empty or corrupted" });
        return;
    }
    const mime = String(req.file.mimetype || "").split(";")[0].trim().toLowerCase();
    const isWebm = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    const isMp4OrMov = buf.subarray(4, 8).toString("ascii") === "ftyp";
    if (!isWebm && !isMp4OrMov) {
        res.status(400).json({ error: "Invalid video format. Please upload a valid WebM, MP4, or MOV video." });
        return;
    }
    await (0, db_1.connectDB)();
    const lead = await HiringLead_1.HiringLead.findOne({ introToken: token, deletedAt: null });
    if (!lead) {
        res.status(404).json({ error: "This intro video link is invalid or expired" });
        return;
    }
    const ext = mime === "video/mp4" ? "mp4" : mime === "video/quicktime" ? "mov" : "webm";
    const key = `intro-videos/${Date.now()}-${crypto_1.default.randomBytes(8).toString("hex")}.${ext}`;
    await storage_1.storageService.saveBuffer(key, buf, mime || `video/${ext}`);

    lead.introVideoKey = key;
    lead.introSubmittedAt = new Date();
    lead.screeningStatus = "SUBMITTED";
    if (lead.pipelineStage === "NONE" || lead.pipelineStage === "LINK_SENT") {
        lead.pipelineStage = "SCREENING";
    }
    await lead.save();

    await (0, notify_1.createNotification)({
        targetRole: "HR",
        title: "Self-Intro Video Received",
        message: `${lead.name} submitted their face introduction video for screening.`,
        type: "INFO",
        link: "/interviews",
    });

    res.json({ ok: true, screeningStatus: lead.screeningStatus });
}));

router.post("/", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (req, res) => {
    const parsed = zod_1.z
        .object({
        name: zod_1.z.string().trim().min(2, "Candidate name is required").max(160),
        phone: zod_1.z.string().trim().max(30).optional().default(""),
        email: zod_1.z.string().trim().optional().default(""),
        city: zod_1.z.string().trim().max(120).optional().default(""),
        experience: zod_1.z.string().trim().max(200).optional().default(""),
        source: zod_1.z.string().trim().max(120).optional().default(""),
        leadType: zod_1.z.enum(["MASTER_DATA", "SELECTED_CANDIDATE", ""]).optional().default(""),
        remarks: zod_1.z.string().trim().max(1000).optional().default(""),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid lead data" });
        return;
    }
    await (0, db_1.connectDB)();
    const created = await HiringLead_1.HiringLead.create({
        ...parsed.data,
        branch: (0, branch_1.getRequestBranch)(req),
        email: parsed.data.email.toLowerCase(),
        createdBy: req.user.userId,
        updatedBy: req.user.userId,
    });
    (0, cache_1.invalidateDashboardCache)();
    res.status(201).json({ lead: created });
});

router.post("/import", (0, auth_1.requireRole)(["ADMIN", "HR"]), memUpload.single("file"), async (req, res) => {
    try {
        if (!req.file) {
            res.status(400).json({ error: "Please select an Excel (.xlsx/.xls) or CSV (.csv) file" });
            return;
        }
        const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
            res.status(400).json({ error: "Uploaded spreadsheet has no sheets" });
            return;
        }
        const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });
        if (!rawRows.length) {
            res.status(400).json({ error: "Spreadsheet is empty" });
            return;
        }

        const docs = [];
        let skippedCount = 0;

        for (const raw of rawRows) {
            const rowMap = {};
            for (const [k, v] of Object.entries(raw)) {
                rowMap[normKey(k)] = v;
            }
            const name = pickField(rowMap, ["name", "fullname", "candidatename", "leadname", "personname"]);
            if (!name) {
                skippedCount++;
                continue;
            }
            const phone = pickField(rowMap, ["phone", "phonenumber", "mobile", "mobilenumber", "contact", "whatsapp"]);
            const email = pickField(rowMap, ["email", "emailid", "mail", "emailaddress"]).toLowerCase();
            const city = pickField(rowMap, ["city", "location", "address", "place"]);
            const experience = pickField(rowMap, ["experience", "exp", "currentrole", "skills", "qualification"]);
            const source = pickField(rowMap, ["source", "leadsource", "platform", "channel"]);
            const remarks = pickField(rowMap, ["remarks", "notes", "comment", "comments"]);
            const interestedRole = normalizeImportedRole(pickField(rowMap, ["interestedrole", "role", "position", "designation"]));

            docs.push({
                name,
                branch: (0, branch_1.getRequestBranch)(req),
                phone,
                email,
                city,
                experience,
                source,
                remarks,
                interestedRole,
                createdBy: req.user.userId,
                updatedBy: req.user.userId,
            });
        }

        if (!docs.length) {
            res.status(400).json({ error: "No valid rows found. Ensure your Excel/CSV has a 'Name' column." });
            return;
        }

        await (0, db_1.connectDB)();
        const inserted = await HiringLead_1.HiringLead.insertMany(docs);
        (0, cache_1.invalidateDashboardCache)();
        await (0, audit_1.recordAuditLog)({
            actor: req.user,
            action: "LEADS_IMPORTED",
            entityType: "HiringLead",
            details: { importedCount: inserted.length, skippedCount, fileName: req.file.originalname },
        });
        res.status(201).json({ importedCount: inserted.length, skippedCount });
    }
    catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : "Failed to parse Excel/CSV file" });
    }
});

router.get("/offer-template", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (_req, res) => {
    const settings = await (0, cache_1.getCachedSettings)();
    res.json({
        templateText: settings?.offerLetterTemplateText || pdf_1.DEFAULT_OFFER_TEMPLATE,
        defaultTemplate: pdf_1.DEFAULT_OFFER_TEMPLATE,
        fileName: settings?.offerLetterFileName || "",
        hasUploadedPdf: Boolean(settings?.offerLetterFileKey),
    });
});

router.get("/offer-template/preview", (0, auth_1.requireRole)(["ADMIN", "HR"]), async (_req, res) => {
    const settings = await (0, cache_1.getCachedSettings)();
    let companyLogoBuffer = null;
    if (settings?.companyLogoKey) {
        try {
            companyLogoBuffer = await storage_1.storageService.readBuffer(settings.companyLogoKey);
        }
        catch {
            companyLogoBuffer = null;
        }
    }
    const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
    const buf = await (0, pdf_1.generateOfferLetterPdf)({
        companyName: settings?.companyName || "corporate-mart",
        companyAddress: settings?.companyAddress || "",
        companyLogoBuffer,
        candidateName: "Aarav Sharma (Sample)",
        role: "BDM",
        dateOfJoining: new Date().toISOString().slice(0, 10),
        onboardingUrl: `${clientUrl}/join`,
        templateText: settings?.offerLetterTemplateText || "",
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "inline; filename=\"Offer-Letter-Preview.pdf\"");
    res.send(buf);
});

router.post("/offer-template", (0, auth_1.requireRole)(["ADMIN", "HR"]), memUpload.single("file"), async (req, res) => {
    await (0, db_1.connectDB)();
    let settings = await Settings_1.Settings.findOne({ key: "default" });
    if (!settings)
        settings = new Settings_1.Settings({ key: "default" });

    if (req.file) {
        const lower = req.file.originalname.toLowerCase();
        if (lower.endsWith(".pdf")) {
            const key = `company/offer-letter-${Date.now()}.pdf`;
            await storage_1.storageService.saveBuffer(key, req.file.buffer, "application/pdf");
            settings.offerLetterFileKey = key;
            settings.offerLetterFileName = req.file.originalname;
        }
        else if (lower.endsWith(".docx")) {
            const text = extractDocxText(req.file.buffer);
            if (!text) {
                res.status(400).json({ error: "Could not read text from .docx file. Try saving as .txt/.html or edit below." });
                return;
            }
            settings.offerLetterTemplateText = text;
            settings.offerLetterFileName = req.file.originalname;
            settings.offerLetterFileKey = "";
        }
        else if (lower.endsWith(".txt") || lower.endsWith(".html") || lower.endsWith(".htm")) {
            const raw = req.file.buffer.toString("utf8");
            settings.offerLetterTemplateText = lower.endsWith(".txt") ? raw.trim() : stripHtmlToText(raw);
            settings.offerLetterFileName = req.file.originalname;
            settings.offerLetterFileKey = "";
        }
        else {
            res.status(400).json({ error: "Supported Offer Letter formats: .pdf, .docx, .txt, .html" });
            return;
        }
    }
    else {
        if (typeof req.body.templateText === "string") {
            settings.offerLetterTemplateText = req.body.templateText;
        }
        if (req.body.clearUploadedFile) {
            settings.offerLetterFileKey = "";
            settings.offerLetterFileName = "";
        }
    }

    await settings.save();
    (0, cache_1.invalidateSettingsCache)();
    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "OFFER_TEMPLATE_UPDATED",
        entityType: "Settings",
        entityId: "default",
        details: { fileName: settings.offerLetterFileName || "Text Template" },
    });

    res.json({
        ok: true,
        templateText: settings.offerLetterTemplateText || pdf_1.DEFAULT_OFFER_TEMPLATE,
        fileName: settings.offerLetterFileName || "",
        hasUploadedPdf: Boolean(settings.offerLetterFileKey),
    });
});

router.post("/:id/send-intro-link", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const lead = await HiringLead_1.HiringLead.findOne({ _id: req.params.id, deletedAt: null });
    if (!lead) {
        res.status(404).json({ error: "Lead not found" });
        return;
    }
    if (!lead.introToken) {
        lead.introToken = crypto_1.default.randomBytes(16).toString("hex");
    }
    lead.introLinkSentAt = new Date();
    if (lead.screeningStatus === "NOT_SENT") {
        lead.screeningStatus = "LINK_SENT";
    }
    if (!lead.pipelineStage || lead.pipelineStage === "NONE") {
        lead.pipelineStage = "LINK_SENT";
    }
    lead.updatedBy = req.user.userId;
    await lead.save();

    const settings = await (0, cache_1.getCachedSettings)();
    const companyName = settings?.companyName || "CorporateMart";
    const clientUrl = getClientBaseUrl(req);
    const introUrl = `${clientUrl}/intro/${lead.introToken}`;

    let emailSent = false;
    let emailError = "";
    if (lead.email && lead.email.trim()) {
        try {
            await mail_1.mailService.send({
                to: lead.email.trim(),
                subject: `Self-Introduction Video Screening · ${companyName}`,
                html: (0, email_template_1.buildBrandedEmail)({
                    companyName,
                    companyAddress: settings?.companyAddress || undefined,
                    title: "Candidate Video Screening",
                    subtitle: lead.interestedRole ? `Role: ${lead.interestedRole}` : "Initial Screening Step",
                    greeting: `Dear <strong>${(0, email_template_1.escHtml)(lead.name)}</strong>,`,
                    intro: `Thank you for speaking with our HR team${lead.interestedRole ? ` regarding the <strong>${(0, email_template_1.escHtml)(lead.interestedRole)}</strong> opportunity` : ""}.`,
                    bodyHtml: `<p style="margin:0 0 12px;">As the next step in our hiring process, please record and submit a brief <strong>30–60 second Face Introduction Video</strong> covering your background, key experience, and interest in this role.</p>`,
                    ctaLabel: "Record & Submit Intro Video",
                    ctaUrl: introUrl,
                }),
            });
            emailSent = true;
        }
        catch (err) {
            emailError = err instanceof Error ? err.message : "Failed to send email";
        }
    }

    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "LEAD_INTRO_LINK_SENT",
        entityType: "HiringLead",
        entityId: String(lead._id),
        details: { name: lead.name, email: lead.email, emailSent },
    });

    res.json({ lead, introUrl, emailSent, emailError });
}));

async function dispatchAptitudeLinkForLead(lead, req) {
    if (!lead.aptitudeTest) {
        lead.aptitudeTest = {};
    }
    if (!lead.aptitudeTest.token) {
        lead.aptitudeTest.token = crypto_1.default.randomBytes(16).toString("hex");
    }
    if (!Array.isArray(lead.aptitudeTest.questionIds) || lead.aptitudeTest.questionIds.length === 0) {
        lead.aptitudeTest.questionIds = (0, aptitude_bank_1.pickRandom10QuestionIds)(lead.interestedRole);
    }
    lead.aptitudeTest.linkSentAt = new Date();
    lead.aptitudeTest.total = lead.aptitudeTest.questionIds.length || 10;
    lead.updatedBy = req.user.userId;
    await lead.save();

    const settings = await (0, cache_1.getCachedSettings)();
    const companyName = settings?.companyName || "corporate-mart";
    const clientUrl = getClientBaseUrl(req);
    const aptitudeUrl = `${clientUrl}/aptitude/${lead.aptitudeTest.token}`;

    let emailSent = false;
    let emailError = "";
    if (lead.email && lead.email.trim()) {
        try {
            await mail_1.mailService.send({
                to: lead.email.trim(),
                subject: `Round 1 Aptitude Assessment · ${companyName}`,
                html: (0, email_template_1.buildBrandedEmail)({
                    companyName,
                    companyAddress: settings?.companyAddress || undefined,
                    title: "Round 1 · Aptitude Assessment",
                    subtitle: lead.interestedRole ? `Role: ${lead.interestedRole}` : "Online MCQ Test",
                    greeting: `Dear <strong>${(0, email_template_1.escHtml)(lead.name)}</strong>,`,
                    intro: `Congratulations on clearing the initial screening! You have been shortlisted for the <strong>Round 1 Aptitude MCQ Assessment</strong>${lead.interestedRole ? ` for the <strong>${(0, email_template_1.escHtml)(lead.interestedRole)}</strong> role` : ""}.`,
                    details: [
                        { label: "Total Questions", value: "10 Multiple Choice Questions" },
                        { label: "Passing Criteria", value: "6 / 10 Correct Answers" },
                        { label: "Result Processing", value: "Automatic upon submission" },
                        ...(lead.interviewDate ? [{ label: "Scheduled Interview", value: `${lead.interviewDate}${lead.interviewTime ? ` at ${lead.interviewTime}` : ""}` }] : []),
                    ],
                    ctaLabel: "Start Aptitude Test",
                    ctaUrl: aptitudeUrl,
                }),
            });
            emailSent = true;
        }
        catch (err) {
            emailError = err instanceof Error ? err.message : "Failed to send email";
        }
    }

    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "LEAD_APTITUDE_LINK_SENT",
        entityType: "HiringLead",
        entityId: String(lead._id),
        details: { name: lead.name, email: lead.email, emailSent },
    });

    return { aptitudeUrl, emailSent, emailError };
}

// Send Aptitude MCQ Exam Link (10 random questions from 30-question department bank; pass >= 6/10)
router.post("/:id/send-aptitude-link", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const lead = await HiringLead_1.HiringLead.findOne({ _id: req.params.id, deletedAt: null });
    if (!lead) {
        res.status(404).json({ error: "Lead not found" });
        return;
    }
    if (lead.aptitudeTest?.submittedAt) {
        res.status(400).json({ error: "Candidate has already submitted the aptitude exam" });
        return;
    }
    const { aptitudeUrl, emailSent, emailError } = await dispatchAptitudeLinkForLead(lead, req);
    res.json({ lead, aptitudeUrl, emailSent, emailError });
}));

// Public Candidate Aptitude MCQ Exam endpoints
router.get("/aptitude/:token", (0, route_utils_1.asyncHandler)(async (req, res) => {
    const token = String(req.params.token || "").trim();
    if (!token || token.length < 12) {
        res.status(404).json({ error: "Invalid aptitude exam link" });
        return;
    }
    await (0, db_1.connectDB)();
    const lead = await HiringLead_1.HiringLead.findOne({ "aptitudeTest.token": token, deletedAt: null });
    if (!lead) {
        res.status(404).json({ error: "This aptitude exam link is invalid or expired" });
        return;
    }
    const alreadySubmitted = Boolean(lead.aptitudeTest?.submittedAt);
    if (!alreadySubmitted && (!Array.isArray(lead.aptitudeTest?.questionIds) || lead.aptitudeTest.questionIds.length === 0)) {
        lead.aptitudeTest.questionIds = (0, aptitude_bank_1.pickRandom10QuestionIds)(lead.interestedRole);
        lead.aptitudeTest.total = lead.aptitudeTest.questionIds.length || 10;
        await lead.save();
    }
    const settings = await (0, cache_1.getCachedSettings)();
    res.json({
        companyName: settings?.companyName || "corporate-mart",
        candidate: {
            name: lead.name,
            interestedRole: lead.interestedRole || "Candidate",
            alreadySubmitted,
            score: lead.aptitudeTest?.score ?? null,
            total: lead.aptitudeTest?.total || 10,
            passed: lead.aptitudeTest?.passed ?? null,
            submittedAt: lead.aptitudeTest?.submittedAt || null,
        },
        questions: alreadySubmitted ? [] : (0, aptitude_bank_1.getPublicQuestionsByIds)(lead.aptitudeTest?.questionIds || []),
    });
}));

router.post("/aptitude/:token/submit", (0, route_utils_1.asyncHandler)(async (req, res) => {
    const ip = (0, rate_limit_1.getClientIp)(req);
    const rl = await (0, rate_limit_1.checkRateLimit)(`aptitude_sub:${ip}`, 20, 600);
    if (!rl.allowed) {
        res.status(429).json({ error: "Too many submissions. Please try again shortly." });
        return;
    }
    const token = String(req.params.token || "").trim();
    if (!token || token.length < 12) {
        res.status(404).json({ error: "Invalid aptitude exam link" });
        return;
    }
    const parsed = zod_1.z
        .object({
        answers: zod_1.z.array(zod_1.z.number().int().min(0).max(3)).min(1).max(20),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: "Please answer all questions before submitting." });
        return;
    }
    await (0, db_1.connectDB)();
    const lead = await HiringLead_1.HiringLead.findOne({ "aptitudeTest.token": token, deletedAt: null });
    if (!lead) {
        res.status(404).json({ error: "This aptitude exam link is invalid or expired" });
        return;
    }
    if (lead.aptitudeTest?.submittedAt) {
        res.status(400).json({ error: "You have already submitted this aptitude exam." });
        return;
    }
    if (lead.pipelineStage !== "APTITUDE" || ["SELECTED", "REJECTED"].includes(lead.rounds?.aptitude?.status)) {
        res.status(400).json({ error: "This aptitude exam stage has already been finalized." });
        return;
    }
    const qIds = lead.aptitudeTest?.questionIds || [];
    if (!qIds.length || parsed.data.answers.length !== qIds.length) {
        res.status(400).json({ error: `Please answer all ${qIds.length || 10} questions.` });
        return;
    }
    const { score, total, passed } = (0, aptitude_bank_1.gradeAptitudeAnswers)(qIds, parsed.data.answers);
    lead.aptitudeTest.answers = parsed.data.answers;
    lead.aptitudeTest.score = score;
    lead.aptitudeTest.total = total;
    lead.aptitudeTest.passed = passed;
    lead.aptitudeTest.submittedAt = new Date();

    if (!lead.rounds)
        lead.rounds = {};
    lead.rounds.aptitude = {
        status: passed ? "SELECTED" : "REJECTED",
        updatedAt: new Date(),
        note: `Aptitude MCQ Exam: ${score}/${total} (${passed ? "Passed" : "Failed"})`,
    };
    lead.pipelineStage = passed ? "HR_ROUND" : "REJECTED";
    if (!passed) {
        lead.finalStatus = "REJECTED";
    }
    await lead.save();

    await (0, notify_1.createNotification)({
        targetRole: "HR",
        title: passed ? "Aptitude Exam Passed" : "Aptitude Exam Not Cleared",
        message: `${lead.name} scored ${score}/${total} in the Aptitude MCQ Exam (${passed ? "Passed -> HR Round" : "Failed"}).`,
        type: passed ? "SUCCESS" : "WARNING",
        link: "/interviews",
    });

    res.json({ ok: true, score, total, passed });
}));

router.patch("/:id/interview", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({
        stage: zod_1.z.enum(["SCREENING", "APTITUDE", "HR_ROUND", "MANAGER_ROUND", "FINAL_ROUND"]),
        decision: zod_1.z.enum(["SELECTED", "REJECTED"]),
        interviewDate: zod_1.z.string().trim().optional(),
        interviewTime: zod_1.z.string().trim().optional(),
        note: zod_1.z.string().trim().max(500).optional(),
        sendAptitudeLink: zod_1.z.boolean().optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid interview update" });
        return;
    }

    await (0, db_1.connectDB)();
    const lead = await HiringLead_1.HiringLead.findOne({ _id: req.params.id, deletedAt: null });
    if (!lead) {
        res.status(404).json({ error: "Lead not found" });
        return;
    }

    const { stage, decision, interviewDate, interviewTime, note, sendAptitudeLink } = parsed.data;
    const roundKeyMap = {
        SCREENING: "screening",
        APTITUDE: "aptitude",
        HR_ROUND: "hrRound",
        MANAGER_ROUND: "managerRound",
        FINAL_ROUND: "finalRound",
    };
    const nextStageMap = {
        SCREENING: "APTITUDE",
        APTITUDE: "HR_ROUND",
        HR_ROUND: "MANAGER_ROUND",
        MANAGER_ROUND: "FINAL_ROUND",
        FINAL_ROUND: "SELECTED",
    };

    if (!lead.rounds) {
        lead.rounds = {};
    }
    const key = roundKeyMap[stage];
    lead.rounds[key] = {
        status: decision,
        updatedAt: new Date(),
        note: note || "",
    };

    if (interviewDate !== undefined && interviewDate !== "") {
        lead.interviewDate = interviewDate;
        lead.callStatus = "INTERVIEW_SCHEDULED";
    }
    if (interviewTime !== undefined && interviewTime !== "") {
        lead.interviewTime = interviewTime;
    }

    if (decision === "REJECTED") {
        if (stage === "SCREENING")
            lead.screeningStatus = "REJECTED";
        lead.pipelineStage = "REJECTED";
        lead.finalStatus = "REJECTED";
    }
    else {
        if (stage === "SCREENING")
            lead.screeningStatus = "ACCEPTED";
        lead.pipelineStage = nextStageMap[stage];
        if (stage === "FINAL_ROUND") {
            lead.finalStatus = "SELECTED";
        }
    }

    let videoKeyToDelete = "";
    if (stage === "SCREENING" && lead.introVideoKey) {
        videoKeyToDelete = lead.introVideoKey;
        lead.introVideoKey = "";
    }

    lead.updatedBy = req.user.userId;
    await Promise.all([
        lead.save(),
        videoKeyToDelete ? storage_1.storageService.deleteFile(videoKeyToDelete) : Promise.resolve(),
    ]);
    (0, cache_1.invalidateDashboardCache)();

    await (0, audit_1.recordAuditLog)({
        actor: req.user,
        action: "LEAD_INTERVIEW_UPDATED",
        entityType: "HiringLead",
        entityId: String(lead._id),
        details: { name: lead.name, stage, decision, pipelineStage: lead.pipelineStage },
    });

    let aptitudeUrl = "";
    let aptitudeEmailSent = false;
    let aptitudeEmailError = "";
    if (stage === "SCREENING" && decision === "SELECTED" && sendAptitudeLink && !lead.aptitudeTest?.submittedAt) {
        const dispatched = await dispatchAptitudeLinkForLead(lead, req);
        aptitudeUrl = dispatched.aptitudeUrl;
        aptitudeEmailSent = dispatched.emailSent;
        aptitudeEmailError = dispatched.emailError;
    }

    res.json({ lead, aptitudeUrl, aptitudeEmailSent, aptitudeEmailError });
}));

router.patch("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z
        .object({
        name: zod_1.z.string().trim().min(2).max(160).optional(),
        phone: zod_1.z.string().trim().max(30).optional(),
        email: zod_1.z.string().trim().optional(),
        city: zod_1.z.string().trim().max(120).optional(),
        experience: zod_1.z.string().trim().max(200).optional(),
        callStatus: zod_1.z.enum(["PENDING", "HOT", "WARM", "LOST", "NOT_PICKUP", "INTERESTED", "NOT_INTERESTED", "INTERVIEW_SCHEDULED", "INTERVIEW_RESCHEDULED", "COMPANY_DETAILS_SHARED", "NOT_FIT"]).optional(),
        leadType: zod_1.z.enum(["MASTER_DATA", "SELECTED_CANDIDATE", ""]).optional(),
        interestedRole: zod_1.z.string().trim().max(80).optional(),
        interviewDate: zod_1.z.string().trim().optional(),
        interviewTime: zod_1.z.string().trim().optional(),
        finalStatus: zod_1.z.enum(["PENDING", "SELECTED", "REJECTED", "HOLD", "NOT_INTERESTED"]).optional(),
        dateOfJoining: zod_1.z.string().trim().optional(),
        joiningSalary: zod_1.z.object({
            basicMonthly: zod_1.z.number().min(0).max(10000000).default(0),
            hraMonthly: zod_1.z.number().min(0).max(10000000).default(0),
            variableMonthly: zod_1.z.number().min(0).max(10000000).default(0),
            otherAllowanceMonthly: zod_1.z.number().min(0).max(10000000).default(0),
            ptMonthly: zod_1.z.number().min(0).max(100000).default(0),
        }).optional(),
        isJoiningLetter: zod_1.z.boolean().optional(),
        offerBrand: zod_1.z.enum(["CORPORATE_MART", "TENDER_MART"]).optional(),
        brand: zod_1.z.enum(["CORPORATE_MART", "TENDER_MART"]).optional(),
        remarks: zod_1.z.string().trim().max(1000).optional(),
        sendOffer: zod_1.z.boolean().optional(),
        logCall: zod_1.z.boolean().optional(),
        callNote: zod_1.z.string().trim().max(300).optional(),
    })
        .safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid lead update" });
        return;
    }

    await (0, db_1.connectDB)();
    const lead = await HiringLead_1.HiringLead.findOne({ _id: req.params.id, deletedAt: null });
    if (!lead) {
        res.status(404).json({ error: "Lead not found" });
        return;
    }

    const { sendOffer, logCall, callNote, isJoiningLetter: _isJoiningLetter, ...updates } = parsed.data;
    if (updates.email !== undefined)
        updates.email = updates.email.toLowerCase();
    Object.assign(lead, updates);
    lead.updatedBy = req.user.userId;

    if (logCall) {
        const now = new Date();
        const todayStr = (0, utils_1.getISTDateTime)().dateStr;
        lead.callCount = (lead.callCount || 0) + 1;
        lead.lastCalledAt = now;
        if (!Array.isArray(lead.callLogs)) {
            lead.callLogs = [];
        }
        lead.callLogs.push({
            calledAt: now,
            date: todayStr,
            status: lead.callStatus || "PENDING",
            note: callNote || "",
            calledByName: req.user.name || "HR",
        });
    }
    else if (updates.callStatus !== undefined && Array.isArray(lead.callLogs) && lead.callLogs.length > 0) {
        const todayStr = (0, utils_1.getISTDateTime)().dateStr;
        const lastLog = lead.callLogs[lead.callLogs.length - 1];
        if (lastLog && lastLog.date === todayStr) {
            lastLog.status = lead.callStatus;
            if (callNote)
                lastLog.note = callNote;
            lead.markModified("callLogs");
        }
    }

    let offerEmailSent = false;
    let offerEmailError = "";

    const shouldSendOffer = Boolean(lead.dateOfJoining) && (sendOffer === true || (sendOffer !== false && lead.offerStatus !== "SENT" && updates.dateOfJoining));
    if (shouldSendOffer) {
        try {
            const settings = await (0, cache_1.getCachedSettings)();
            await generateAndSendOfferForLead(lead, settings, req);
            lead.offerStatus = "SENT";
            lead.offerSentAt = new Date();
            lead.offerError = "";
            offerEmailSent = true;
            await (0, audit_1.recordAuditLog)({
                actor: req.user,
                action: "LEAD_OFFER_SENT",
                entityType: "HiringLead",
                entityId: String(lead._id),
                details: { name: lead.name, email: lead.email, role: lead.interestedRole, dateOfJoining: lead.dateOfJoining },
            });
        }
        catch (err) {
            offerEmailError = err instanceof Error ? err.message : "Failed to send offer email";
            lead.offerStatus = "FAILED";
            lead.offerError = offerEmailError;
        }
    }

    await lead.save();
    (0, cache_1.invalidateDashboardCache)();
    res.json({ lead, offerEmailSent, offerEmailError });
}));

router.post("/:id/letter-preview", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    const parsed = zod_1.z.object({
        role: zod_1.z.string().trim().max(80).optional(),
        dateOfJoining: zod_1.z.string().trim().optional(),
        isJoiningLetter: zod_1.z.boolean().optional(),
        brand: zod_1.z.enum(["CORPORATE_MART", "TENDER_MART"]).optional(),
        offerBrand: zod_1.z.enum(["CORPORATE_MART", "TENDER_MART"]).optional(),
        joiningSalary: zod_1.z.object({
            basicMonthly: zod_1.z.coerce.number().min(0).max(10000000).default(0),
            hraMonthly: zod_1.z.coerce.number().min(0).max(10000000).default(0),
            variableMonthly: zod_1.z.coerce.number().min(0).max(10000000).default(0),
            otherAllowanceMonthly: zod_1.z.coerce.number().min(0).max(10000000).default(0),
            ptMonthly: zod_1.z.coerce.number().min(0).max(100000).default(0),
        }).optional(),
    }).safeParse(req.body || {});
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid preview payload" });
        return;
    }
    await (0, db_1.connectDB)();
    const lead = await HiringLead_1.HiringLead.findOne({ _id: req.params.id, deletedAt: null }).lean();
    if (!lead) {
        res.status(404).json({ error: "Lead not found" });
        return;
    }
    const settings = await (0, cache_1.getCachedSettings)();
    let companyLogoBuffer = null;
    if (settings?.companyLogoKey) {
        try {
            companyLogoBuffer = await storage_1.storageService.readBuffer(settings.companyLogoKey);
        }
        catch {
            companyLogoBuffer = null;
        }
    }
    const onboardingToken = lead.onboardingToken || "preview-token";
    const clientUrl = getClientBaseUrl(req);
    const isJoining = parsed.data.isJoiningLetter === true;
    const brandMeta = (0, pdf_1.resolveBrandMeta)(parsed.data.brand || parsed.data.offerBrand || "CORPORATE_MART");
    const pdfPayload = {
        brand: brandMeta.key,
        companyName: brandMeta.legalName,
        companyAddress: settings?.companyAddress || "",
        companyLogoBuffer: brandMeta.isTenderMart ? null : companyLogoBuffer,
        candidateName: lead.name,
        candidateEmail: lead.email,
        candidatePhone: lead.phone,
        role: parsed.data.role || lead.interestedRole || "Team Member",
        location: lead.branch === "CHENNAI" ? "Chennai" : "Prahlad Nagar, Ahmedabad",
        dateOfJoining: parsed.data.dateOfJoining || lead.dateOfJoining || "TBD",
        onboardingUrl: `${clientUrl}/join?token=${onboardingToken}`,
        salary: parsed.data.joiningSalary || lead.joiningSalary || {},
        templateText: settings?.offerLetterTemplateText || "",
    };
    const buf = isJoining
        ? await (0, pdf_1.generateJoiningLetterPdf)(pdfPayload)
        : await (0, pdf_1.generateOfferLetterPdf)(pdfPayload);
    const safeName = lead.name.replace(/[^a-zA-Z0-9_-]/g, "_") || "Candidate";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Disposition", `inline; filename="${brandMeta.filenamePrefix}-${isJoining ? "Appointment-Letter" : "Offer-Letter"}-${safeName}.pdf"`);
    res.send(buf);
}));

router.get("/:id/offer-pdf", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    const lead = await HiringLead_1.HiringLead.findOne({ _id: req.params.id, deletedAt: null }).lean();
    if (!lead) {
        res.status(404).json({ error: "Lead not found" });
        return;
    }
    const settings = await (0, cache_1.getCachedSettings)();
    let companyLogoBuffer = null;
    if (settings?.companyLogoKey) {
        try {
            companyLogoBuffer = await storage_1.storageService.readBuffer(settings.companyLogoKey);
        }
        catch {
            companyLogoBuffer = null;
        }
    }
    let onboardingToken = lead.onboardingToken;
    if (!onboardingToken) {
        onboardingToken = crypto_1.default.randomBytes(16).toString("hex");
        await HiringLead_1.HiringLead.updateOne({ _id: lead._id }, { $set: { onboardingToken } });
    }
    const clientUrl = getClientBaseUrl(req);
    const isJoining = req.query.type === "joining";
    const brandMeta = (0, pdf_1.resolveBrandMeta)(req.query.brand || "CORPORATE_MART");
    const pdfPayload = {
        brand: brandMeta.key,
        companyName: brandMeta.legalName,
        companyAddress: settings?.companyAddress || "",
        companyLogoBuffer: brandMeta.isTenderMart ? null : companyLogoBuffer,
        candidateName: lead.name,
        candidateEmail: lead.email,
        candidatePhone: lead.phone,
        role: lead.interestedRole || "Team Member",
        location: lead.branch === "CHENNAI" ? "Chennai" : "Prahlad Nagar, Ahmedabad",
        dateOfJoining: lead.dateOfJoining || "TBD",
        onboardingUrl: `${clientUrl}/join?token=${onboardingToken}`,
        salary: lead.joiningSalary || {},
        templateText: settings?.offerLetterTemplateText || "",
    };
    const buf = isJoining
        ? await (0, pdf_1.generateJoiningLetterPdf)(pdfPayload)
        : await (0, pdf_1.generateOfferLetterPdf)(pdfPayload);
    const safeName = lead.name.replace(/[^a-zA-Z0-9_-]/g, "_") || "Candidate";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${brandMeta.filenamePrefix}-${isJoining ? "Joining-Letter" : "Offer-Letter"}-${safeName}.pdf"`);
    res.send(buf);
}));

router.delete("/:id", (0, auth_1.requireRole)(["ADMIN", "HR"]), (0, route_utils_1.validateObjectIdParam)("id"), (0, route_utils_1.asyncHandler)(async (req, res) => {
    await (0, db_1.connectDB)();
    await HiringLead_1.HiringLead.updateOne({ _id: req.params.id, deletedAt: null }, { $set: { deletedAt: new Date() } });
    (0, cache_1.invalidateDashboardCache)();
    res.json({ ok: true });
}));

exports.default = router;
