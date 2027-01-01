"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateSalarySlipPdf = generateSalarySlipPdf;
exports.generateOfferLetterPdf = generateOfferLetterPdf;
exports.generateJoiningLetterPdf = generateJoiningLetterPdf;
exports.expandRoleFullForm = expandRoleFullForm;
exports.resolveBrandMeta = resolveBrandMeta;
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
const TENDER_WHITE_LOGO_PATH = path_1.default.resolve(__dirname, "../assets/tender-mart-logo.png");

const DEFAULT_COMPANY_NAME = "Corporatemart Private Limited";
const DEFAULT_COMPANY_ADDRESS = "Office No. 405, Shivalik Abaise, Near Shivalik Square-01, Anand Nagar, Ahmedabad - 380051";
const DEFAULT_TAGLINE = "Incorporation  •  Compliance  •  Certification  •  Funding  •  Digital";
const DEFAULT_CONTACT_LINE = "corporate-mart.com  |  info@corporate-mart.com  |  +91 90810 00886";

function resolveBrandMeta(brandOrName) {
    const raw = String(brandOrName || "").trim();
    const isTenderMart = raw.toUpperCase() === "TENDER_MART" || /^tender[\s-]*mart/i.test(raw);
    if (isTenderMart) {
        return {
            key: "TENDER_MART",
            isTenderMart: true,
            wordmark: "TenderMart",
            wordmarkPrefix: "Tender",
            wordmarkAccent: "Mart",
            legalName: "Tendermart Private Limited",
            shortName: "tender-mart",
            filenamePrefix: "TenderMart",
        };
    }
    return {
        key: "CORPORATE_MART",
        isTenderMart: false,
        wordmark: "CorporateMart",
        wordmarkPrefix: "Corporate",
        wordmarkAccent: "Mart",
        legalName: "Corporatemart Private Limited",
        shortName: "corporate-mart",
        filenamePrefix: "CorporateMart",
    };
}

function expandRoleFullForm(role) {
    const clean = String(role || "").trim();
    if (!clean)
        return "Team Member";
    if (/business\s+development\s+executive/i.test(clean))
        return clean;
    if (/\bbde\b/i.test(clean)) {
        return clean.replace(/\bbde\b/gi, "Business Development Executive (BDE)");
    }
    return clean;
}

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

function getTenderWhiteLogoBuffer() {
    return readLogoSafe(TENDER_WHITE_LOGO_PATH);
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

    const brand = resolveBrandMeta(data.brand || data.companyName);
    const customLogo = brand.isTenderMart ? null : (data.companyLogoBuffer || null);
    const whiteLogo = (!brand.isTenderMart && !customLogo) ? getWhiteLogoBuffer() : null;
    const activeLogo = customLogo || whiteLogo;
    const addressText = data.companyAddress || DEFAULT_COMPANY_ADDRESS;

    let drewWordmark = false;
    if (brand.isTenderMart) {
        const tenderLogo = getTenderWhiteLogoBuffer();
        if (tenderLogo) {
            try {
                doc.image(tenderLogo, margin + 18, bannerTop + 14, { fit: [190, 28] });
                drewWordmark = true;
            }
            catch {
                drewWordmark = false;
            }
        }
        if (!drewWordmark) {
            doc
                .font("Helvetica-Bold")
                .fontSize(21)
                .fillColor("#ffffff")
                .text(brand.wordmarkPrefix, margin + 18, bannerTop + 15, { continued: true })
                .fillColor("#38bdf8")
                .text(brand.wordmarkAccent);
            drewWordmark = true;
        }
    }
    else if (activeLogo) {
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
            .text(brand.legalName, textStartX, bannerTop + 18, {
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
            ["Designation", data.designation ? expandRoleFullForm(data.designation) : "-"],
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
            ...((data.variableEarnedPaise || data.daEarnedPaise || 0) > 0 ? [["Variable Pay", data.variableEarnedPaise || data.daEarnedPaise || 0]] : []),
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

        const slipBrand = resolveBrandMeta(data.brand || data.companyName);
        drawFooter(
            doc,
            margin,
            pageWidth,
            `${slipBrand.legalName}  ·  ${DEFAULT_CONTACT_LINE}`,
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

function normalizeLegalCompanyName(raw, brandKey) {
    if (brandKey) {
        return resolveBrandMeta(brandKey).legalName;
    }
    const clean = String(raw || "").trim();
    if (!clean || /^corporate[\s-]*mart$/i.test(clean)) {
        return "Corporatemart Private Limited";
    }
    if (/^tender[\s-]*mart/i.test(clean)) {
        return "Tendermart Private Limited";
    }
    return clean;
}

function fmtOrdinalDoj(raw) {
    const s = String(raw || "").trim();
    if (!s || s === "TBD")
        return "TBD";
    const d = new Date(s);
    if (Number.isNaN(d.getTime()))
        return s;
    const day = d.getDate();
    const suffix = (day % 100 >= 11 && day % 100 <= 13)
        ? "th"
        : day % 10 === 1 ? "st" : day % 10 === 2 ? "nd" : day % 10 === 3 ? "rd" : "th";
    const month = d.toLocaleString("en-US", { month: "long" });
    return { day: String(day), suffix, rest: `-${month}-${d.getFullYear()}` };
}

function drawWaveLetterhead(doc, data) {
    const W = doc.page.width;
    // Lower sweeping cyan ribbon
    doc.save();
    doc.moveTo(0, 96)
        .bezierCurveTo(W * 0.22, 178, W * 0.62, 108, W, 56)
        .lineTo(W, 114)
        .bezierCurveTo(W * 0.80, 98, W * 0.56, 128, 0, 100)
        .closePath()
        .fillColor("#58c6e8")
        .fill();

    // Bright mid cyan wave
    doc.moveTo(0, 88)
        .bezierCurveTo(W * 0.25, 162, W * 0.66, 98, W, 62)
        .lineTo(W, 102)
        .bezierCurveTo(W * 0.68, 72, W * 0.30, 148, 0, 92)
        .closePath()
        .fillColor("#1cb5e0")
        .fill();

    // Deep slate/navy top banner
    doc.moveTo(0, 0)
        .lineTo(W, 0)
        .lineTo(W, 64)
        .bezierCurveTo(W * 0.66, 48, W * 0.28, 124, 0, 90)
        .closePath()
        .fillColor("#0f1a22")
        .fill();

    // Subtle hairline cyan arc accent over navy edge
    doc.moveTo(W * 0.28, 116)
        .bezierCurveTo(W * 0.58, 78, W * 0.82, 42, W, 60)
        .strokeColor("#22b8e5")
        .lineWidth(1)
        .stroke();
    doc.restore();

    const brand = resolveBrandMeta(data.brand || data.companyName);
    const customLogo = brand.isTenderMart ? null : (data.companyLogoBuffer || null);
    const whiteLogo = (!brand.isTenderMart && !customLogo) ? getWhiteLogoBuffer() : null;
    const activeLogo = customLogo || whiteLogo;
    if (brand.isTenderMart) {
        const tenderLogo = getTenderWhiteLogoBuffer();
        let drewTender = false;
        if (tenderLogo) {
            try {
                doc.image(tenderLogo, 40, 20, { fit: [195, 48] });
                drewTender = true;
            }
            catch {
                drewTender = false;
            }
        }
        if (!drewTender) {
            doc
                .font("Helvetica-Bold")
                .fontSize(26)
                .fillColor("#ffffff")
                .text(brand.wordmarkPrefix, 40, 26, { continued: true })
                .fillColor("#1cb5e0")
                .text(brand.wordmarkAccent);
        }
    }
    else if (activeLogo) {
        try {
            doc.image(activeLogo, 40, 20, { fit: [195, 48] });
        }
        catch {
            doc.font("Helvetica-Bold").fontSize(20).fillColor("#ffffff").text("CorporateMart", 40, 28);
        }
    }
    else {
        doc.font("Helvetica-Bold").fontSize(20).fillColor("#ffffff").text("CorporateMart", 40, 28);
    }

    doc
        .font("Helvetica")
        .fontSize(7.6)
        .fillColor("#e2e8f0")
        .text("Incorporation  •  Compliance  •  Certificate  •  Funding  •  Digital", 41, 66, { lineBreak: false });
}

function drawFooterIcon(doc, cx, cy, kind) {
    doc.save();
    doc.circle(cx, cy, 8.5).fillColor("#1cb5e0").fill();
    doc.strokeColor("#0f1a22").fillColor("#0f1a22").lineWidth(1.1);
    if (kind === "phone") {
        doc.moveTo(cx - 2.8, cy - 3.6)
            .bezierCurveTo(cx - 4.2, cy - 1.5, cx - 1.5, cy + 4.2, cx + 3.4, cy + 2.8)
            .lineTo(cx + 2.4, cy + 0.9)
            .lineTo(cx + 0.8, cy + 1.6)
            .bezierCurveTo(cx - 0.6, cy + 0.8, cx - 1.0, cy - 0.4, cx - 1.6, cy - 1.2)
            .lineTo(cx - 0.8, cy - 2.6)
            .closePath()
            .fill();
    }
    else if (kind === "mail") {
        doc.roundedRect(cx - 4.6, cy - 3.1, 9.2, 6.2, 0.8).stroke();
        doc.moveTo(cx - 4.3, cy - 2.7).lineTo(cx, cy + 0.6).lineTo(cx + 4.3, cy - 2.7).stroke();
    }
    else if (kind === "web") {
        doc.circle(cx, cy, 4.4).stroke();
        doc.ellipse(cx, cy, 2.0, 4.4).stroke();
        doc.moveTo(cx - 4.3, cy).lineTo(cx + 4.3, cy).stroke();
    }
    doc.restore();
}

function drawWaveFooter(doc) {
    const W = doc.page.width;
    const H = doc.page.height;
    doc.save();
    // Cyan accent wave behind bottom bar
    doc.moveTo(0, H - 52)
        .lineTo(W * 0.66, H - 52)
        .bezierCurveTo(W * 0.74, H - 52, W * 0.76, H - 30, W * 0.82, H - 24)
        .lineTo(W, H - 24)
        .lineTo(W, H)
        .lineTo(0, H)
        .closePath()
        .fillColor("#1cb5e0")
        .fill();

    // Dark navy bottom bar with curved top-left contour
    doc.moveTo(0, H - 34)
        .lineTo(W * 0.78, H - 34)
        .bezierCurveTo(W * 0.87, H - 34, W * 0.93, H - 46, W, H - 50)
        .lineTo(W, H)
        .lineTo(0, H)
        .closePath()
        .fillColor("#0f1a22")
        .fill();
    doc.restore();

    const rowY = H - 18;
    const items = [
        { x: 34, kind: "phone", label: "+ 91 90810 00886" },
        { x: 205, kind: "mail", label: "info@corporate-mart.com" },
        { x: 398, kind: "web", label: "www.corporate-mart.com" },
    ];
    items.forEach((it) => {
        drawFooterIcon(doc, it.x, rowY, it.kind);
        doc
            .font("Helvetica")
            .fontSize(9.5)
            .fillColor("#f8fafc")
            .text(it.label, it.x + 15, rowY - 4.8, { lineBreak: false });
    });
}

function drawDiamondBullet(doc, x, y) {
    doc.save();
    doc.translate(x, y);
    const s = 2.4;
    const d = 3.2;
    [[0, -d], [d, 0], [0, d], [-d, 0]].forEach(([dx, dy]) => {
        doc.moveTo(dx, dy - s)
            .lineTo(dx + s, dy)
            .lineTo(dx, dy + s)
            .lineTo(dx - s, dy)
            .closePath()
            .fillColor("#0f172a")
            .fill();
    });
    doc.restore();
}

async function generateLetterPdf(data, { title, isJoining = false }) {
    const PDFDocument = await getPdfKit();
    return new Promise((resolve, reject) => {
        const margin = 76;
        const doc = new PDFDocument({
            size: "A4",
            margins: { top: 0, left: 0, right: 0, bottom: 0 },
            autoFirstPage: true,
        });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        const pageWidth = doc.page.width - margin * 2;
        const companyName = normalizeLegalCompanyName(data.companyName, data.brand);
        const roleText = expandRoleFullForm(data.role || "Team Member");
        const candidateName = String(data.candidateName || "Candidate").trim();
        const candidateUpper = candidateName.toUpperCase();
        const letterDate = data.issueDate || fmtLetterDate();
        const dojParts = fmtOrdinalDoj(data.dateOfJoining);
        const dojStr = typeof dojParts === "string" ? dojParts : `${dojParts.day}${dojParts.suffix} ${dojParts.rest}`;
        const placementLocation = String(data.location || "").trim() || "Prahlad Nagar, Ahmedabad";

        const sal = data.salary || {};
        const basicM = Math.round(Number(sal.basicMonthly) || 0);
        const hraM = Math.round(Number(sal.hraMonthly) || 0);
        const varM = Math.round(Number(sal.variableMonthly) || 0);
        const otherM = Math.round(Number(sal.otherAllowanceMonthly) || 0);
        const ptM = Math.round(Number(sal.ptMonthly) || 0);
        const grossM = basicM + hraM + varM + otherM;
        const fixedM = basicM + hraM + otherM;
        const netM = Math.max(0, grossM - ptM);
        const hasSalary = grossM > 0;

        // ==================== PAGE 1 ====================
        drawWaveLetterhead(doc, data);
        drawWaveFooter(doc);

        let y = 188;
        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a");
        doc.text(`Date: ${letterDate}`, margin, y);
        y = doc.y + 14;

        doc.text("To,", margin, y);
        y = doc.y + 2;
        doc.text(`${candidateUpper}.`, margin, y);
        y = doc.y + 18;

        const displayTitle = isJoining ? "Appointment Letter / Offer Letter" : "Offer Letter";
        doc.font("Times-Bold").fontSize(12).fillColor("#0f172a");
        doc.text(displayTitle, margin, y, { width: pageWidth, align: "center" });
        y = doc.y + 16;

        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a");
        doc.text(`Dear ${candidateUpper},`, margin, y);
        y = doc.y + 16;

        // Intro line matching sample wording
        const introLead = isJoining
            ? "We are pleased to inform you that you have been appointed as "
            : "We are pleased to offer you the position of ";
        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a")
            .text(introLead, margin, y, { width: pageWidth, lineGap: 3, continued: true })
            .font("Times-Bold").text(roleText, { continued: true })
            .font("Times-Roman").text(" with ", { continued: true })
            .font("Times-Bold").text(companyName, { continued: true })
            .font("Times-Roman").text(", effective from ", { continued: true });
        if (typeof dojParts === "string") {
            doc.font("Times-Bold").text(`${dojParts}.`);
        }
        else {
            doc.font("Times-Bold").text(dojParts.day, { continued: true });
            doc.font("Times-Bold").fontSize(7.5).text(dojParts.suffix, doc.x, doc.y - 3, { continued: true });
            doc.font("Times-Bold").fontSize(11).text(` ${dojParts.rest}.`, doc.x, doc.y + 3);
        }
        y = doc.y + 16;

        if (hasSalary) {
            doc.font("Times-Bold").fontSize(10.8).fillColor("#0f172a")
                .text(`Your CTC will be ${fmtInrNum(grossM * 12)} /- P.A:`, margin, y, { width: pageWidth, lineGap: 3, continued: true })
                .font("Times-Roman").text(` (Fixed salary ${fmtInrNum(fixedM)}/- (Monthly CTC). Variable- ${fmtInrNum(varM)}(Monthly))`);
            y = doc.y + 16;

            drawDiamondBullet(doc, margin + 5, y + 5.5);
            doc.font("Times-Bold").fontSize(10.8).fillColor("#0f172a")
                .text("Salary Structure – Monthly & Annual Breakup", margin + 17, y, { width: pageWidth - 17 });
            y = doc.y + 12;

            // Classic bordered table matching reference
            const colWidths = [46, pageWidth - 46 - 92 - 96, 92, 96];
            const tableX = margin + 22;
            const adjWidths = [44, pageWidth - 44 - 88 - 94 - 22, 88, 94];
            const tWidth = adjWidths.reduce((a, b) => a + b, 0);
            const colX = [
                tableX,
                tableX + adjWidths[0],
                tableX + adjWidths[0] + adjWidths[1],
                tableX + adjWidths[0] + adjWidths[1] + adjWidths[2],
            ];
            const rowH = 30;
            const tableRows = [
                { sr: "Sr. No.", label: "Salary Components", m: "Monthly (INR)", a: "Annual (INR)", bold: true },
                { sr: "1", label: "Basic Salary", m: fmtInrNum(basicM), a: fmtInrNum(basicM * 12) },
                { sr: "2", label: "House Rent Allowance", m: fmtInrNum(hraM), a: fmtInrNum(hraM * 12) },
                { sr: "3", label: "Bonus / Variable Pay", m: fmtInrNum(varM), a: fmtInrNum(varM * 12) },
                { sr: "4", label: "Other Allowance", m: fmtInrNum(otherM), a: fmtInrNum(otherM * 12) },
                { sr: "5", label: "Gross Salary", m: fmtInrNum(grossM), a: fmtInrNum(grossM * 12), bold: true },
                { sr: "6", label: "Professional Tax (PT) Deduction", m: fmtInrNum(ptM), a: fmtInrNum(ptM * 12) },
                { sr: "", label: "Net Salary Payable", m: fmtInrNum(netM), a: fmtInrNum(netM * 12), bold: true },
            ];

            // Suppress unused warning
            void colWidths;

            tableRows.forEach((r) => {
                doc.rect(tableX, y, tWidth, rowH).strokeColor("#334155").lineWidth(0.7).stroke();
                for (let ci = 1; ci < colX.length; ci++) {
                    doc.moveTo(colX[ci], y).lineTo(colX[ci], y + rowH).strokeColor("#334155").lineWidth(0.7).stroke();
                }
                doc.font(r.bold ? "Times-Bold" : "Times-Roman").fontSize(10.2).fillColor("#0f172a");
                doc.text(r.sr, colX[0] + 4, y + 6, { width: adjWidths[0] - 8, lineBreak: false });
                doc.text(r.label, colX[1] + 5, y + 6, { width: adjWidths[1] - 10 });
                doc.text(r.m, colX[2] + 5, y + 6, { width: adjWidths[2] - 10 });
                doc.text(r.a, colX[3] + 5, y + 6, { width: adjWidths[3] - 10 });
                y += rowH;
            });

            y += 18;
            doc.font("Times-Bold").fontSize(10.8).fillColor("#0f172a")
                .text("Company Notes: ", margin, y, { width: pageWidth, lineGap: 3, continued: true })
                .font("Times-Roman").text("Bonus / Variable Pay is performance-linked and payable subject to achievement of targets and company policy.");
        }
        else {
            const noteLine = `Your compensation and salary structure will be shared and confirmed in your official Appointment Letter upon acceptance, as discussed during the selection process (Effective Date: ${dojStr}).`;
            doc.font("Times-Roman").fontSize(11).fillColor("#0f172a").text(noteLine, margin, y, { width: pageWidth, lineGap: 3.5 });
            y = doc.y + 14;
            if (data.templateText && data.templateText.trim()) {
                const customBody = applyOfferPlaceholders(data.templateText, { ...data, dateOfJoining: dojStr, companyName }, DEFAULT_OFFER_TEMPLATE);
                const paras = customBody.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).slice(0, 4);
                paras.forEach((p) => {
                    if (y < 690) {
                        doc.font("Times-Roman").fontSize(10.8).fillColor("#0f172a").text(p, margin, y, { width: pageWidth, lineGap: 3 });
                        y = doc.y + 12;
                    }
                });
            }
        }

        // ==================== PAGE 2 ====================
        doc.addPage({ size: "A4", margins: { top: 0, left: 0, right: 0, bottom: 0 } });
        drawWaveLetterhead(doc, data);
        drawWaveFooter(doc);

        let y2 = 166;
        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a")
            .text("You will be placed at ", margin, y2, { width: pageWidth, lineGap: 3, continued: true })
            .font("Times-Bold").text(placementLocation, { continued: true })
            .font("Times-Roman").text(" and your remuneration will be as discussed and agreed upon during the selection process.");
        y2 = doc.y + 16;

        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a")
            .text("You will be on a probation period of ", margin, y2, { width: pageWidth, lineGap: 3, continued: true })
            .font("Times-Bold").text("6 months", { continued: true })
            .font("Times-Roman").text(", subject to review and based on your performance we can offer CTC.");
        y2 = doc.y + 16;

        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a")
            .text("You are expected to adhere to the company\u2019s policies, maintain confidentiality, and perform your duties with diligence and integrity.", margin, y2, { width: pageWidth, lineGap: 3 });
        y2 = doc.y + 16;

        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a")
            .text("Your employment may be terminated by either party by providing ", margin, y2, { width: pageWidth, lineGap: 3, continued: true })
            .font("Times-Bold").text("15 days", { continued: true })
            .font("Times-Roman").text(" notice, as per company policy.");
        y2 = doc.y + 16;

        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a")
            .text("Kindly sign and return a copy of this letter as a token of your acceptance.", margin, y2, { width: pageWidth, lineGap: 3 });
        y2 = doc.y + 16;

        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a")
            .text("We look forward to your association with us and wish you a successful career ahead.", margin, y2, { width: pageWidth, lineGap: 3 });
        y2 = doc.y + 28;

        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a").text("Yours sincerely,", margin, y2);
        y2 = doc.y + 2;
        doc.font("Times-Bold").fontSize(11).fillColor("#0f172a").text(`For ${companyName}`, margin, y2);
        y2 = doc.y + 44;

        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a").text("Authorized Signatory", margin, y2);
        y2 = doc.y + 2;
        doc.font("Times-Roman").fontSize(11).fillColor("#0f172a").text("HR Department", margin, y2);

        doc.end();
    });
}

/**
 * Generates a branded 2-page CorporateMart Offer Letter PDF with optional HR-provided salary breakup.
 */
async function generateOfferLetterPdf(data) {
    return generateLetterPdf(data, { title: "Offer Letter", isJoining: false });
}

/**
 * Generates a branded 2-page CorporateMart Appointment / Joining Letter PDF with HR-provided salary breakup.
 */
async function generateJoiningLetterPdf(data) {
    return generateLetterPdf(data, { title: "Appointment Letter", isJoining: true });
}
