"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateSalarySlipPdf = generateSalarySlipPdf;
exports.generateOfferLetterPdf = generateOfferLetterPdf;
exports.generateJoiningLetterPdf = generateJoiningLetterPdf;
exports.DEFAULT_OFFER_TEMPLATE = void 0;
exports.DEFAULT_JOINING_TEMPLATE = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const utils_1 = require("./utils");

let cachedPdfDocClass = null;
async function getPdfKit() {
    if (cachedPdfDocClass)
        return cachedPdfDocClass;
    try {
        const mod = require("pdfkit");
        cachedPdfDocClass = mod.default || mod;
    }
    catch {
        const mod = await import("pdfkit");
        cachedPdfDocClass = mod.default || mod;
    }
    return cachedPdfDocClass;
}

const WHITE_LOGO_PATH = path_1.default.resolve(__dirname, "../assets/corporate-mart-logo.png");
const DARK_LOGO_PATH = path_1.default.resolve(__dirname, "../assets/corporate-mart-logo-dark.png");

const DEFAULT_COMPANY_NAME = "Corporatemart Private Limited";
const DEFAULT_COMPANY_ADDRESS = "Office No. 405, Shivalik Abaise, Near Shivalik Square-01, Anand Nagar, Ahmedabad - 380051";
const DEFAULT_TAGLINE = "Incorporation  •  Compliance  •  Certification  •  Funding  •  Digital";
const DEFAULT_CONTACT_LINE = "corporate-mart.com  |  info@corporate-mart.com  |  +91 90810 00886";

function readLogoSafe(filePath) {
    try {
        return fs_1.default.readFileSync(filePath);
    }
    catch {
        return null;
    }
}

function getWhiteLogoBuffer() {
    return readLogoSafe(WHITE_LOGO_PATH);
}

function getDarkLogoBuffer() {
    return readLogoSafe(DARK_LOGO_PATH);
}

function fmtMoney(paise) {
    const val = ((paise || 0) / 100).toFixed(2);
    const [intPart, decPart] = val.split(".");
    const formattedInt = Number(intPart).toLocaleString("en-IN");
    return `INR ${formattedInt}.${decPart}`;
}

function fmtMonthLabel(month) {
    const [y, m] = String(month || "").split("-").map(Number);
    if (!y || !m)
        return String(month || "");
    return new Date(y, m - 1, 1).toLocaleString("en-US", {
        month: "long",
        year: "numeric",
    });
}

function drawFooter(doc, margin, pageWidth, line1, line2 = "") {
    const footerLineY = line2 ? 780 : 790;
    doc
        .moveTo(margin, footerLineY)
        .lineTo(margin + pageWidth, footerLineY)
        .strokeColor("#cbd5e1")
        .lineWidth(0.75)
        .stroke();

    doc
        .font("Helvetica")
        .fontSize(7.6)
        .fillColor("#64748b")
        .text(line1, margin, footerLineY + 7, {
            width: pageWidth,
            align: "center",
            lineBreak: false,
        });

    if (line2) {
        doc
            .font("Helvetica-Oblique")
            .fontSize(7.2)
            .fillColor("#94a3b8")
            .text(line2, margin, footerLineY + 19, {
                width: pageWidth,
                align: "center",
                lineBreak: false,
            });
    }
}

/**
 * Draws the dark executive banner header used on Salary Slips.
 * Uses the white wordmark logo so it stays crisp on deep navy.
 */
function drawSalarySlipHeader(doc, margin, pageWidth, data, rightTitle, rightSubtitle) {
    const bannerTop = 32;
    const bannerHeight = 88;

    // Deep navy background + accent stripes
    doc.rect(margin, bannerTop, pageWidth, bannerHeight).fillColor("#0f172a").fill();
    doc.rect(margin, bannerTop, 5, bannerHeight).fillColor("#0284c7").fill();
    doc.rect(margin, bannerTop + bannerHeight, pageWidth, 3).fillColor("#0284c7").fill();

    const customLogo = data.companyLogoBuffer || null;
    const whiteLogo = !customLogo ? getWhiteLogoBuffer() : null;
    const activeLogo = customLogo || whiteLogo;
    const addressText = data.companyAddress || DEFAULT_COMPANY_ADDRESS;

    let drewWordmark = false;
    if (activeLogo) {
        try {
            if (whiteLogo) {
                doc.image(activeLogo, margin + 18, bannerTop + 14, { fit: [190, 28] });
                drewWordmark = true;
            }
            else {
                doc.image(activeLogo, margin + 18, bannerTop + 16, { fit: [52, 52] });
            }
        }
        catch {
            drewWordmark = false;
        }
    }

    if (drewWordmark) {
        doc
            .font("Helvetica")
            .fontSize(7.8)
            .fillColor("#cbd5e1")
            .text(addressText, margin + 18, bannerTop + 48, {
                width: pageWidth - 205,
                lineGap: 2,
            });
    }
    else {
        const textStartX = customLogo ? margin + 80 : margin + 18;
        doc
            .fillColor("#ffffff")
            .font("Helvetica-Bold")
            .fontSize(14.5)
            .text(data.companyName || DEFAULT_COMPANY_NAME, textStartX, bannerTop + 18, {
                width: pageWidth - 250,
            });
        doc
            .font("Helvetica")
            .fontSize(7.8)
            .fillColor("#cbd5e1")
            .text(addressText, textStartX, bannerTop + 42, {
                width: pageWidth - 250,
                lineGap: 2,
            });
    }

    // Right side document title + month pill
    doc
        .font("Helvetica-Bold")
        .fontSize(15)
        .fillColor("#ffffff")
        .text(rightTitle, margin, bannerTop + 18, {
            width: pageWidth - 18,
            align: "right",
        });

    const pillW = 128;
    const pillH = 20;
    const pillX = margin + pageWidth - 18 - pillW;
    const pillY = bannerTop + 42;
    doc.roundedRect(pillX, pillY, pillW, pillH, 10).fillColor("#0284c7").fill();
    doc
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .fillColor("#ffffff")
        .text(rightSubtitle.toUpperCase(), pillX, pillY + 6, {
            width: pillW,
            align: "center",
            lineBreak: false,
        });

    doc
        .font("Helvetica")
        .fontSize(7.2)
        .fillColor("#94a3b8")
        .text("PRIVATE & CONFIDENTIAL", margin, bannerTop + 69, {
            width: pageWidth - 18,
            align: "right",
        });
}

/**
 * Draws the clean white corporate letterhead used on Offer & Joining Letters.
 * Uses the dark navy + sky-blue wordmark logo for sharp print/PDF clarity.
 */
function drawLetterhead(doc, margin, pageWidth, data) {
    // Thin top accent bar across full page width
    doc.rect(0, 0, doc.page.width, 6).fillColor("#0f172a").fill();
    doc.rect(0, 6, doc.page.width * 0.35, 3).fillColor("#0284c7").fill();

    const headerY = 28;
    const customLogo = data.companyLogoBuffer || null;
    const darkLogo = !customLogo ? getDarkLogoBuffer() : null;
    const activeLogo = customLogo || darkLogo;

    if (activeLogo) {
        try {
            if (darkLogo) {
                doc.image(activeLogo, margin, headerY + 2, { fit: [195, 32] });
            }
            else {
                doc.image(activeLogo, margin, headerY, { fit: [52, 42] });
                doc
                    .font("Helvetica-Bold")
                    .fontSize(14)
                    .fillColor("#0f172a")
                    .text(data.companyName || DEFAULT_COMPANY_NAME, margin + 60, headerY + 8, { width: 230 });
            }
        }
        catch {
            doc
                .font("Helvetica-Bold")
                .fontSize(16)
                .fillColor("#0f172a")
                .text(data.companyName || DEFAULT_COMPANY_NAME, margin, headerY + 6);
        }
    }
    else {
        doc
            .font("Helvetica-Bold")
            .fontSize(16)
            .fillColor("#0f172a")
            .text(data.companyName || DEFAULT_COMPANY_NAME, margin, headerY + 6);
    }

    // Tagline under logo
    doc
        .font("Helvetica-Bold")
        .fontSize(7.4)
        .fillColor("#64748b")
        .text(DEFAULT_TAGLINE, margin, headerY + 38, { width: 320 });

    // Right-aligned contact details
    const companyEmail = data.companyEmail || "info@corporate-mart.com";
    const companyPhone = data.companyPhone || "+91 90810 00886";
    doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor("#0f172a")
        .text("corporate-mart.com", margin, headerY + 2, { width: pageWidth, align: "right" });
    doc
        .font("Helvetica")
        .fontSize(7.8)
        .fillColor("#0284c7")
        .text(companyEmail, margin, headerY + 14, { width: pageWidth, align: "right" });
    doc
        .font("Helvetica")
        .fontSize(7.8)
        .fillColor("#475569")
        .text(companyPhone, margin, headerY + 26, { width: pageWidth, align: "right" });

    // Crisp dual-tone divider below letterhead
    const divY = headerY + 54;
    doc.rect(margin, divY, pageWidth, 2).fillColor("#0f172a").fill();
    doc.rect(margin, divY, pageWidth * 0.28, 2).fillColor("#0284c7").fill();

    return divY + 14;
}

/**
 * Generate a professional A4 salary slip PDF buffer using pdfkit.
 */
async function generateSalarySlipPdf(data) {
    const PDFDocument = await getPdfKit();
    return new Promise((resolve, reject) => {
        const margin = 38;
        const doc = new PDFDocument({
            size: "A4",
            margins: { top: 32, left: margin, right: margin, bottom: 20 },
        });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
        const pageWidth = doc.page.width - margin * 2;

        drawSalarySlipHeader(doc, margin, pageWidth, data, "SALARY SLIP", fmtMonthLabel(data.month));

        // Employee & Payroll Summary Card
        let y = 138;
        const cardH = 112;
        doc.roundedRect(margin, y, pageWidth, cardH, 5).fillColor("#f8fafc").fill();
        doc.roundedRect(margin, y, pageWidth, cardH, 5).strokeColor("#cbd5e1").lineWidth(0.85).stroke();

        // Card sub-header bar
        doc.rect(margin, y, pageWidth, 22).fillColor("#e2e8f0").fill();
        doc.rect(margin, y + 22, pageWidth, 0.75).fillColor("#cbd5e1").fill();
        doc
            .font("Helvetica-Bold")
            .fontSize(7.8)
            .fillColor("#334155")
            .text("EMPLOYEE DETAILS", margin + 12, y + 7);
        doc
            .font("Helvetica-Bold")
            .fontSize(7.8)
            .fillColor("#334155")
            .text("BANK & ATTENDANCE SUMMARY", margin + pageWidth / 2 + 12, y + 7);

        doc
            .moveTo(margin + pageWidth / 2, y + 22)
            .lineTo(margin + pageWidth / 2, y + cardH)
            .strokeColor("#cbd5e1")
            .lineWidth(0.6)
            .stroke();

        const col1 = margin + 12;
        const col2 = margin + 108;
        const col3 = margin + pageWidth / 2 + 12;
        const col4 = margin + pageWidth / 2 + 106;

        const detailsLeft = [
            ["Employee Name", data.employeeName || "-"],
            ["Employee ID", data.employeeCode || "-"],
            ["Department", data.department || "-"],
            ["Designation", data.designation || "-"],
        ];
        const detailsRight = [
            ["Date of Joining", data.dateOfJoining || "-"],
            ["Bank / Account", `${data.bankName || ""} ${data.accountMasked || ""}`.trim() || "N/A"],
            ["Payable Days", `${data.payableDays} / ${data.workingDaysBasis || data.totalDaysInMonth}`],
            ["Unpaid Leave (LWP)", `${data.unpaidLeaveDays || 0}`],
        ];

        doc.fontSize(8.4);
        detailsLeft.forEach(([k, v], idx) => {
            const rowY = y + 32 + idx * 19;
            doc.font("Helvetica").fillColor("#64748b").text(k, col1, rowY, { width: 92 });
            doc.font("Helvetica-Bold").fillColor("#0f172a").text(v, col2, rowY, { width: 145, ellipsis: true });
        });
        detailsRight.forEach(([k, v], idx) => {
            const rowY = y + 32 + idx * 19;
            doc.font("Helvetica").fillColor("#64748b").text(k, col3, rowY, { width: 90 });
            doc.font("Helvetica-Bold").fillColor("#0f172a").text(v, col4, rowY, { width: 146, ellipsis: true });
        });

        // Earnings & Deductions Table
        y = 268;
        const halfWidth = pageWidth / 2;
        doc.rect(margin, y, pageWidth, 27).fillColor("#0f172a").fill();
        doc.font("Helvetica-Bold").fontSize(8.8).fillColor("#ffffff");
        doc.text("EARNINGS", margin + 12, y + 9);
        doc.text("AMOUNT", margin, y + 9, { width: halfWidth - 12, align: "right" });
        doc.text("DEDUCTIONS", margin + halfWidth + 12, y + 9);
        doc.text("AMOUNT", margin + halfWidth, y + 9, { width: halfWidth - 12, align: "right" });

        const earnings = [
            ["Basic Salary", data.basicEarnedPaise || 0],
            ["House Rent Allowance (HRA)", data.hraEarnedPaise || 0],
            ...(data.daEarnedPaise > 0 ? [["Dearness Allowance (DA)", data.daEarnedPaise]] : []),
            ["Special & Other Allowances", data.allowancesEarnedPaise || 0],
            ...(data.incentiveEarnedPaise > 0 ? [["Monthly / Sales Incentive", data.incentiveEarnedPaise]] : []),
            ...(data.weeklyIncentiveEarnedPaise > 0 ? [["Weekly Sales Incentive", data.weeklyIncentiveEarnedPaise]] : []),
            ...(data.overtimePaise > 0 ? [["Overtime Pay", data.overtimePaise]] : []),
            ...(data.bonusPaise > 0 ? [["Bonus", data.bonusPaise]] : []),
            ...(data.incentivesPaise > 0 ? [["Additional Incentives", data.incentivesPaise]] : []),
            ...(data.reimbursementsPaise > 0 ? [["Reimbursements", data.reimbursementsPaise]] : []),
        ];
        const deductions = [
            ["Provident Fund (PF)", data.pfPaise || 0],
            ["ESI", data.esiPaise || 0],
            ["Professional Tax (PT)", data.ptPaise || 0],
            ["TDS (Income Tax)", data.tdsPaise || 0],
            ...(data.advanceEmiPaise > 0 ? [["Advance / Loan EMI", data.advanceEmiPaise]] : []),
            ...(data.latePenaltyPaise > 0 ? [["Late Mark Penalty", data.latePenaltyPaise]] : []),
            ...(data.otherDeductionsPaise > 0 ? [["Other Deductions", data.otherDeductionsPaise]] : []),
        ];

        const rowsCount = Math.max(earnings.length, deductions.length, 5);
        const rowH = 23;
        const bodyY = y + 27;
        const bodyHeight = rowsCount * rowH;

        for (let i = 0; i < rowsCount; i++) {
            const rowY = bodyY + i * rowH;
            if (i % 2 === 1) {
                doc.rect(margin, rowY, pageWidth, rowH).fillColor("#f8fafc").fill();
            }
            doc.font("Helvetica").fontSize(8.7).fillColor("#1e293b");
            if (earnings[i]) {
                doc.text(earnings[i][0], margin + 12, rowY + 7, { width: halfWidth - 110 });
                doc.text(fmtMoney(earnings[i][1]), margin, rowY + 7, { width: halfWidth - 12, align: "right" });
            }
            if (deductions[i]) {
                doc.text(deductions[i][0], margin + halfWidth + 12, rowY + 7, { width: halfWidth - 110 });
                doc.text(fmtMoney(deductions[i][1]), margin + halfWidth, rowY + 7, { width: halfWidth - 12, align: "right" });
            }
        }

        doc.rect(margin, bodyY, pageWidth, bodyHeight).strokeColor("#cbd5e1").lineWidth(0.8).stroke();
        doc
            .moveTo(margin + halfWidth, y)
            .lineTo(margin + halfWidth, bodyY + bodyHeight)
            .strokeColor("#cbd5e1")
            .lineWidth(0.8)
            .stroke();

        const totalEarningsPaise = (data.grossEarnedPaise || 0) +
            (data.overtimePaise || 0) +
            (data.bonusPaise || 0) +
            (data.incentivesPaise || 0) +
            (data.reimbursementsPaise || 0);

        const totalY = bodyY + bodyHeight;
        doc.rect(margin, totalY, pageWidth, 27).fillColor("#f1f5f9").fill();
        doc.rect(margin, totalY, pageWidth, 27).strokeColor("#cbd5e1").lineWidth(0.8).stroke();
        doc
            .moveTo(margin + halfWidth, totalY)
            .lineTo(margin + halfWidth, totalY + 27)
            .strokeColor("#cbd5e1")
            .stroke();
        doc.font("Helvetica-Bold").fontSize(9.2).fillColor("#0f172a");
        doc.text("Total Earnings", margin + 12, totalY + 8);
        doc.text(fmtMoney(totalEarningsPaise), margin, totalY + 8, { width: halfWidth - 12, align: "right" });
        doc.text("Total Deductions", margin + halfWidth + 12, totalY + 8);
        doc.text(fmtMoney(data.totalDeductionsPaise || 0), margin + halfWidth, totalY + 8, { width: halfWidth - 12, align: "right" });

        // Net Pay Executive Highlight Card
        const netY = totalY + 42;
        doc.roundedRect(margin, netY, pageWidth, 64, 5).fillColor("#ecfdf5").fill();
        doc.roundedRect(margin, netY, pageWidth, 64, 5).strokeColor("#10b981").lineWidth(1).stroke();
        doc.rect(margin, netY, 5, 64).fillColor("#059669").fill();

        doc
            .font("Helvetica-Bold")
            .fontSize(9.5)
            .fillColor("#065f46")
            .text("NET PAYABLE SALARY", margin + 16, netY + 12);
        doc
            .font("Helvetica-Bold")
            .fontSize(17)
            .fillColor("#047857")
            .text(fmtMoney(data.netPayPaise || 0), margin, netY + 9, { width: pageWidth - 16, align: "right" });
        doc
            .moveTo(margin + 16, netY + 38)
            .lineTo(margin + pageWidth - 16, netY + 38)
            .strokeColor("#a7f3d0")
            .lineWidth(0.75)
            .stroke();
        doc
            .font("Helvetica-Bold")
            .fontSize(8.2)
            .fillColor("#065f46")
            .text("Amount in Words: ", margin + 16, netY + 45, { continued: true })
            .font("Helvetica")
            .text((0, utils_1.numberToWordsINR)(data.netPayPaise || 0));

        // Structured 4-Column Disbursement Details Box
        const payY = netY + 80;
        const payH = 52;
        doc.roundedRect(margin, payY, pageWidth, payH, 5).fillColor("#f8fafc").fill();
        doc.roundedRect(margin, payY, pageWidth, payH, 5).strokeColor("#cbd5e1").lineWidth(0.75).stroke();
        doc
            .font("Helvetica-Bold")
            .fontSize(7.5)
            .fillColor("#475569")
            .text("DISBURSEMENT DETAILS", margin + 12, payY + 8);

        const segW = (pageWidth - 24) / 4;
        const payFields = [
            ["Payment Status", String(data.paymentStatus || "PAID").toUpperCase()],
            ["Payment Date", data.paymentDate || "-"],
            ["Payment Mode", data.paymentMode || "-"],
            ["UTR / Reference", data.utrReference || "-"],
        ];
        payFields.forEach(([label, value], i) => {
            const x = margin + 12 + i * segW;
            doc.font("Helvetica").fontSize(7.2).fillColor("#64748b").text(label, x, payY + 23, { width: segW - 8 });
            doc
                .font("Helvetica-Bold")
                .fontSize(8.5)
                .fillColor(i === 0 ? "#047857" : "#0f172a")
                .text(value, x, payY + 34, { width: segW - 8, ellipsis: true });
        });

        drawFooter(
            doc,
            margin,
            pageWidth,
            `${data.companyName || DEFAULT_COMPANY_NAME}  ·  ${DEFAULT_CONTACT_LINE}`,
            "This is a computer-generated salary slip and does not require a physical signature. Confidential."
        );
        doc.end();
    });
}

const DEFAULT_OFFER_TEMPLATE = `We are pleased to offer you the position of {{ROLE}} with Corporatemart Private Limited, effective from {{DATE_OF_JOINING}}.

You will be placed at {{COMPANY_ADDRESS}} and your remuneration will be as discussed and agreed upon during the selection process.

You will be on a probation period of 6 months, subject to review and based on your performance we can offer CTC.

You are expected to adhere to the company's policies, maintain confidentiality, and perform your duties with diligence and integrity.

Your employment may be terminated by either party by providing 15 days notice, as per company policy.

Kindly sign and return a copy of this letter as a token of your acceptance.

We look forward to your association with us and wish you a successful career ahead.`;

exports.DEFAULT_OFFER_TEMPLATE = DEFAULT_OFFER_TEMPLATE;

const DEFAULT_JOINING_TEMPLATE = `We are pleased to inform you that you have been appointed as {{ROLE}} with Corporatemart Private Limited, effective from {{DATE_OF_JOINING}}.`;

exports.DEFAULT_JOINING_TEMPLATE = DEFAULT_JOINING_TEMPLATE;

function fmtInrNum(val) {
    return Math.round(Number(val) || 0).toLocaleString("en-IN");
}

function fmtLetterDate(raw) {
    const d = raw ? new Date(raw) : new Date();
    const dt = Number.isNaN(d.getTime()) ? new Date() : d;
    const day = String(dt.getDate()).padStart(2, "0");
    const month = dt.toLocaleString("en-US", { month: "long" }).toUpperCase();
    const year = dt.getFullYear();
    return `${day}-${month}-${year}`;
}

function fmtDojReadable(raw) {
    const s = String(raw || "").trim();
    if (!s || s === "TBD")
        return "TBD";
    const d = new Date(s);
    if (Number.isNaN(d.getTime()))
        return s;
    const day = d.getDate();
    const suffix = day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th";
    const month = d.toLocaleString("en-US", { month: "long" });
    return `${day}${suffix} ${month} ${d.getFullYear()}`;
}

function applyOfferPlaceholders(template, data, fallbackTemplate = DEFAULT_OFFER_TEMPLATE) {
    const raw = (template && template.trim()) ? template : fallbackTemplate;
    return raw
        .replace(/\{\{\s*(?:CANDIDATE_NAME|EMPLOYEE_NAME|NAME)\s*\}\}|\[(?:Candidate Name|Employee Name|Name)\]|\{(?:Candidate Name|Name)\}/gi, data.candidateName || "Candidate")
        .replace(/\{\{\s*(?:ROLE|DESIGNATION|POSITION)\s*\}\}|\[(?:Role|Designation|Position)\]/gi, data.role || "Team Member")
        .replace(/\{\{\s*(?:DATE_OF_JOINING|JOINING_DATE|DOJ)\s*\}\}|\[(?:Date of Joining|Joining Date|DOJ)\]/gi, data.dateOfJoining || "TBD")
        .replace(/\{\{\s*(?:COMPANY_ADDRESS|ADDRESS)\s*\}\}|\[Company Address\]/gi, data.companyAddress || "")
        .replace(/\{\{\s*(?:COMPANY_NAME|COMPANY)\s*\}\}|\[Company Name\]/gi, data.companyName || DEFAULT_COMPANY_NAME)
        .replace(/\{\{\s*EMAIL\s*\}\}|\[Email\]/gi, data.candidateEmail || "")
        .replace(/\{\{\s*PHONE\s*\}\}|\[Phone\]/gi, data.candidatePhone || "");
}

function drawMetaStrip(doc, margin, pageWidth, y, items) {
    const h = 42;
    doc.roundedRect(margin, y, pageWidth, h, 4).fillColor("#f8fafc").fill();
    doc.roundedRect(margin, y, pageWidth, h, 4).strokeColor("#cbd5e1").lineWidth(0.75).stroke();

    const segW = pageWidth / items.length;
    items.forEach(([label, value], i) => {
        const x = margin + i * segW;
        if (i > 0) {
            doc
                .moveTo(x, y + 7)
                .lineTo(x, y + h - 7)
                .strokeColor("#e2e8f0")
                .lineWidth(0.75)
                .stroke();
        }
        doc
            .font("Helvetica-Bold")
            .fontSize(6.8)
            .fillColor("#64748b")
            .text(label.toUpperCase(), x + 10, y + 8, { width: segW - 18 });
        doc
            .font("Helvetica-Bold")
            .fontSize(8.6)
            .fillColor("#0f172a")
            .text(value || "-", x + 10, y + 20, { width: segW - 18, ellipsis: true });
    });

    return y + h + 14;
}

async function generateLetterPdf(data, { title, fallbackTemplate, isJoining = false }) {
    const PDFDocument = await getPdfKit();
    return new Promise((resolve, reject) => {
        const margin = 42;
        const doc = new PDFDocument({
            size: "A4",
            margins: { top: 28, left: margin, right: margin, bottom: 20 },
        });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        const pageWidth = doc.page.width - margin * 2;
        const addrText = data.companyAddress || DEFAULT_COMPANY_ADDRESS;
        const roleText = data.role || "Team Member";
        const candidateName = data.candidateName || "Candidate";
        const letterDate = data.issueDate || fmtLetterDate();
        const dojFormatted = fmtDojReadable(data.dateOfJoining);
        const companyName = data.companyName || DEFAULT_COMPANY_NAME;

        const sal = data.salary || {};
        const basicM = Math.round(Number(sal.basicMonthly) || 0);
        const hraM = Math.round(Number(sal.hraMonthly) || 0);
        const varM = Math.round(Number(sal.variableMonthly) || 0);
        const otherM = Math.round(Number(sal.otherAllowanceMonthly) || 0);
        const ptM = Math.round(Number(sal.ptMonthly) || 0);
        const grossM = basicM + hraM + varM + otherM;
        const fixedM = basicM + hraM + otherM;
        const netM = Math.max(0, grossM - ptM);
        const hasSalary = isJoining && grossM > 0;

        // Clean Executive Letterhead (dark crisp logo on white)
        let y = drawLetterhead(doc, margin, pageWidth, data);

        // Document Title Banner
        doc.roundedRect(margin, y, pageWidth, 30, 4).fillColor("#f1f5f9").fill();
        doc.rect(margin, y, 4, 30).fillColor("#0284c7").fill();
        doc
            .font("Helvetica-Bold")
            .fontSize(12)
            .fillColor("#0f172a")
            .text(title.toUpperCase(), margin + 12, y + 8, { width: pageWidth - 150 });
        doc
            .font("Helvetica-Bold")
            .fontSize(8)
            .fillColor("#475569")
            .text(`DATE: ${letterDate}`, margin, y + 10, { width: pageWidth - 12, align: "right" });
        y += 40;

        // Structured Key Metadata Strip
        const metaItems = hasSalary
            ? [
                ["Candidate", candidateName],
                ["Designation", roleText],
                ["Joining Date", dojFormatted],
                ["Annual CTC", `INR ${fmtInrNum(grossM * 12)}`],
            ]
            : [
                ["Candidate", candidateName],
                ["Designation", roleText],
                ["Joining Date", dojFormatted],
            ];
        y = drawMetaStrip(doc, margin, pageWidth, y, metaItems);

        // Salutation
        doc
            .font("Helvetica-Bold")
            .fontSize(9.5)
            .fillColor("#0f172a")
            .text(`To, ${candidateName}`, margin, y);
        y = doc.y + 8;

        doc
            .font("Helvetica")
            .fontSize(9.4)
            .fillColor("#1e293b")
            .text(`Dear ${candidateName},`, margin, y);
        y = doc.y + 8;

        if (isJoining) {
            doc
                .font("Helvetica")
                .fontSize(9.4)
                .fillColor("#1e293b")
                .text(`We are pleased to inform you that you have been appointed as `, margin, y, { width: pageWidth, lineGap: 2.5, continued: true })
                .font("Helvetica-Bold")
                .fillColor("#0f172a")
                .text(roleText, { continued: true })
                .font("Helvetica")
                .fillColor("#1e293b")
                .text(` with `, { continued: true })
                .font("Helvetica-Bold")
                .fillColor("#0f172a")
                .text(companyName, { continued: true })
                .font("Helvetica")
                .fillColor("#1e293b")
                .text(`, effective from `, { continued: true })
                .font("Helvetica-Bold")
                .fillColor("#0f172a")
                .text(`${dojFormatted}.`);
            y = doc.y + 10;

            if (hasSalary) {
                doc
                    .font("Helvetica")
                    .fontSize(9.2)
                    .fillColor("#334155")
                    .text(`Your total Annual CTC will be `, margin, y, { width: pageWidth, continued: true })
                    .font("Helvetica-Bold")
                    .fillColor("#0f172a")
                    .text(`INR ${fmtInrNum(grossM * 12)}/- per annum`, { continued: true })
                    .font("Helvetica")
                    .fillColor("#334155")
                    .text(` (Fixed Monthly: INR ${fmtInrNum(fixedM)}/-  ·  Variable / Bonus Monthly: INR ${fmtInrNum(varM)}/-).`);
                y = doc.y + 10;

                // Salary Structure Table
                doc
                    .font("Helvetica-Bold")
                    .fontSize(9.2)
                    .fillColor("#0f172a")
                    .text("COMPENSATION BREAKUP (MONTHLY & ANNUAL)", margin, y);
                y = doc.y + 5;

                const colWidths = [44, pageWidth - 44 - 108 - 108, 108, 108];
                const colX = [
                    margin,
                    margin + colWidths[0],
                    margin + colWidths[0] + colWidths[1],
                    margin + colWidths[0] + colWidths[1] + colWidths[2],
                ];
                const rowH = 20;

                // Header row
                doc.rect(margin, y, pageWidth, 22).fillColor("#0f172a").fill();
                doc.font("Helvetica-Bold").fontSize(8.2).fillColor("#ffffff");
                doc.text("SR.", colX[0] + 4, y + 7, { width: colWidths[0] - 8, align: "center" });
                doc.text("SALARY COMPONENT", colX[1] + 8, y + 7, { width: colWidths[1] - 14 });
                doc.text("MONTHLY (INR)", colX[2] + 4, y + 7, { width: colWidths[2] - 12, align: "right" });
                doc.text("ANNUAL (INR)", colX[3] + 4, y + 7, { width: colWidths[3] - 12, align: "right" });
                y += 22;

                const rows = [
                    { sr: "1", label: "Basic Salary", m: basicM, a: basicM * 12 },
                    { sr: "2", label: "House Rent Allowance (HRA)", m: hraM, a: hraM * 12 },
                    { sr: "3", label: "Bonus / Variable Pay", m: varM, a: varM * 12 },
                    { sr: "4", label: "Other Allowances", m: otherM, a: otherM * 12 },
                    { sr: "", label: "Gross Salary (Total CTC)", m: grossM, a: grossM * 12, bold: true, bg: "#f1f5f9" },
                    { sr: "5", label: "Professional Tax (PT) Deduction", m: ptM, a: ptM * 12 },
                    { sr: "", label: "Net Salary Payable", m: netM, a: netM * 12, bold: true, bg: "#e0f2fe", accent: "#0369a1" },
                ];

                rows.forEach((r, idx) => {
                    const fill = r.bg || (idx % 2 === 1 ? "#f8fafc" : "#ffffff");
                    doc.rect(margin, y, pageWidth, rowH).fillColor(fill).fill();
                    doc.rect(margin, y, pageWidth, rowH).strokeColor("#cbd5e1").lineWidth(0.5).stroke();
                    doc.font(r.bold ? "Helvetica-Bold" : "Helvetica").fontSize(8.4).fillColor(r.accent || "#0f172a");
                    doc.text(r.sr, colX[0] + 4, y + 6, { width: colWidths[0] - 8, align: "center" });
                    doc.text(r.label, colX[1] + 8, y + 6, { width: colWidths[1] - 14 });
                    doc.text(fmtInrNum(r.m), colX[2] + 4, y + 6, { width: colWidths[2] - 12, align: "right" });
                    doc.text(fmtInrNum(r.a), colX[3] + 4, y + 6, { width: colWidths[3] - 12, align: "right" });
                    y += rowH;
                });

                // Compact note callout
                y += 6;
                doc.roundedRect(margin, y, pageWidth, 24, 3).fillColor("#f8fafc").fill();
                doc.rect(margin, y, 3, 24).fillColor("#0284c7").fill();
                doc
                    .font("Helvetica-Oblique")
                    .fontSize(7.8)
                    .fillColor("#475569")
                    .text("Note: Bonus / Variable Pay is performance-linked and payable subject to target achievement and company policy.", margin + 10, y + 7, { width: pageWidth - 18 });
                y += 34;
            }

            // Structured Terms & Conditions
            doc
                .font("Helvetica-Bold")
                .fontSize(9.2)
                .fillColor("#0f172a")
                .text("TERMS & CONDITIONS", margin, y);
            y = doc.y + 5;

            const clauses = [
                `Work Location: You will be placed at ${addrText} and your remuneration will be as discussed and agreed upon during the selection process.`,
                `Probation Period: You will be on a probation period of 6 months, subject to performance review for confirmation and future CTC revision.`,
                `Code of Conduct: You are expected to adhere to all company policies, maintain strict confidentiality, and perform your duties with diligence and integrity.`,
                `Notice Period: Your employment may be terminated by either party by providing 15 days written notice, as per company policy.`,
                `Acceptance: Kindly sign and return a copy of this letter as a token of your acceptance.`,
            ];

            clauses.forEach((c, idx) => {
                const colonIdx = c.indexOf(":");
                const head = colonIdx > 0 ? c.slice(0, colonIdx + 1) : "";
                const body = colonIdx > 0 ? c.slice(colonIdx + 1) : c;
                doc
                    .font("Helvetica-Bold")
                    .fontSize(8.7)
                    .fillColor("#0f172a")
                    .text(`${idx + 1}.  ${head}`, margin + 4, y, { width: pageWidth - 8, lineGap: 2, continued: true })
                    .font("Helvetica")
                    .fillColor("#334155")
                    .text(body);
                y = doc.y + 4;
            });

            y += 6;
            doc
                .font("Helvetica")
                .fontSize(9.1)
                .fillColor("#1e293b")
                .text("We look forward to a long and successful association with you. Welcome to the team!", margin, y, { width: pageWidth });
            y = doc.y + 10;
        }
        else {
            const customBody = data.templateText && data.templateText.trim()
                ? applyOfferPlaceholders(data.templateText, { ...data, dateOfJoining: dojFormatted, companyAddress: addrText, companyName }, fallbackTemplate)
                : applyOfferPlaceholders(DEFAULT_OFFER_TEMPLATE, { ...data, dateOfJoining: dojFormatted, companyAddress: addrText, companyName }, DEFAULT_OFFER_TEMPLATE);

            const paragraphs = customBody.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
            for (const para of paragraphs) {
                doc
                    .font("Helvetica")
                    .fontSize(9.8)
                    .fillColor("#1e293b")
                    .text(para, margin, y, { width: pageWidth, lineGap: 3.5 });
                y = doc.y + 10;
            }
        }

        // Digital Onboarding Link Box
        if (data.onboardingUrl && y < 655) {
            doc.roundedRect(margin, y, pageWidth, 38, 4).fillColor("#eff6ff").fill();
            doc.roundedRect(margin, y, pageWidth, 38, 4).strokeColor("#93c5fd").lineWidth(0.75).stroke();
            doc.rect(margin, y, 4, 38).fillColor("#2563eb").fill();
            doc
                .font("Helvetica-Bold")
                .fontSize(7.8)
                .fillColor("#1d4ed8")
                .text("DIGITAL ONBOARDING PORTAL LINK", margin + 12, y + 7);
            doc
                .font("Helvetica")
                .fontSize(8.2)
                .fillColor("#0284c7")
                .text(data.onboardingUrl, margin + 12, y + 20, {
                    width: pageWidth - 24,
                    link: data.onboardingUrl,
                    underline: true,
                    ellipsis: true,
                });
            y += 46;
        }

        // Dual Signature Block anchored neatly above footer
        const sigY = Math.max(y + 14, 678);
        if (sigY < 750) {
            doc
                .font("Helvetica-Bold")
                .fontSize(8.8)
                .fillColor("#0f172a")
                .text("Yours sincerely,", margin, sigY);
            doc
                .font("Helvetica-Bold")
                .fontSize(8.8)
                .fillColor("#0f172a")
                .text(`For ${companyName}`, margin, sigY + 13);
            doc
                .moveTo(margin, sigY + 50)
                .lineTo(margin + 190, sigY + 50)
                .strokeColor("#94a3b8")
                .lineWidth(0.75)
                .stroke();
            doc
                .font("Helvetica-Bold")
                .fontSize(8)
                .fillColor("#334155")
                .text("Authorized Signatory", margin, sigY + 55);
            doc
                .font("Helvetica")
                .fontSize(7.5)
                .fillColor("#64748b")
                .text("Human Resources Department", margin, sigY + 66);

            const rightSigX = margin + pageWidth - 190;
            doc
                .font("Helvetica-Bold")
                .fontSize(8.8)
                .fillColor("#0f172a")
                .text("Candidate Acceptance", rightSigX, sigY + 13);
            doc
                .moveTo(rightSigX, sigY + 50)
                .lineTo(rightSigX + 190, sigY + 50)
                .strokeColor("#94a3b8")
                .lineWidth(0.75)
                .stroke();
            doc
                .font("Helvetica-Bold")
                .fontSize(8)
                .fillColor("#334155")
                .text(candidateName, rightSigX, sigY + 55, { width: 190, ellipsis: true });
            doc
                .font("Helvetica")
                .fontSize(7.5)
                .fillColor("#64748b")
                .text("Signature & Date", rightSigX, sigY + 66);
        }

        drawFooter(doc, margin, pageWidth, addrText, DEFAULT_CONTACT_LINE);
        doc.end();
    });
}

/**
 * Generates a branded Offer Letter PDF with candidate name, role, joining date, and onboarding link.
 */
async function generateOfferLetterPdf(data) {
    return generateLetterPdf(data, { title: "Offer Letter", fallbackTemplate: DEFAULT_OFFER_TEMPLATE, isJoining: false });
}

/**
 * Generates a branded Joining / Appointment Letter PDF with HR-provided salary breakup and onboarding link.
 */
async function generateJoiningLetterPdf(data) {
    return generateLetterPdf(data, { title: "Appointment / Joining Letter", fallbackTemplate: DEFAULT_JOINING_TEMPLATE, isJoining: true });
}
