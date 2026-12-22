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

const DEFAULT_LOGO_PATH = path_1.default.resolve(__dirname, "../assets/corporate-mart-logo.png");
function getDefaultLogoBuffer() {
    try {
        return fs_1.default.readFileSync(DEFAULT_LOGO_PATH);
    }
    catch {
        return null;
    }
}

function fmtMoney(paise) {
    const val = ((paise || 0) / 100).toFixed(2);
    const [intPart, decPart] = val.split(".");
    const formattedInt = Number(intPart).toLocaleString("en-IN");
    return `INR ${formattedInt}.${decPart}`;
}

function fmtMonthLabel(month) {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleString("en-US", {
        month: "long",
        year: "numeric",
    });
}

function drawBrandedHeader(doc, margin, pageWidth, data, rightTitle, rightSubtitle) {
    const bannerHeight = 82;
    doc.rect(margin, 36, pageWidth, bannerHeight).fillColor("#0f172a").fill();
    doc.rect(margin, 36 + bannerHeight, pageWidth, 3).fillColor("#0284c7").fill();

    const defaultLogo = !data.companyLogoBuffer ? getDefaultLogoBuffer() : null;
    const activeLogo = data.companyLogoBuffer || defaultLogo;
    let drewWordmark = false;
    if (activeLogo) {
        try {
            if (defaultLogo) {
                doc.image(activeLogo, margin + 14, 46, { height: 26 });
                drewWordmark = true;
            }
            else {
                doc.image(activeLogo, margin + 14, 48, { height: 44 });
            }
        }
        catch {
            drewWordmark = false;
        }
    }

    if (drewWordmark) {
        doc
            .font("Helvetica")
            .fontSize(8)
            .fillColor("#cbd5e1")
            .text(data.companyAddress || "", margin + 14, 78, { width: pageWidth - 190, lineGap: 2 });
    }
    else {
        const textStartX = data.companyLogoBuffer ? margin + 74 : margin + 16;
        doc
            .fillColor("#ffffff")
            .font("Helvetica-Bold")
            .fontSize(15)
            .text(data.companyName || "corporate-mart", textStartX, 46, { width: pageWidth - 230 });
        doc
            .font("Helvetica")
            .fontSize(8)
            .fillColor("#cbd5e1")
            .text(data.companyAddress || "", textStartX, 68, { width: pageWidth - 230, lineGap: 2 });
    }

    doc
        .font("Helvetica-Bold")
        .fontSize(13)
        .fillColor("#ffffff")
        .text(rightTitle, margin, 48, { width: pageWidth - 16, align: "right" });
    doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor("#7dd3fc")
        .text(rightSubtitle, margin, 67, { width: pageWidth - 16, align: "right" });
}

function drawFooter(doc, margin, pageWidth, text) {
    doc
        .moveTo(margin, 766)
        .lineTo(margin + pageWidth, 766)
        .strokeColor("#cbd5e1")
        .lineWidth(0.75)
        .stroke();
    doc
        .font("Helvetica-Oblique")
        .fontSize(8)
        .fillColor("#64748b")
        .text(text, margin, 774, { width: pageWidth, align: "center" });
}

/**
 * Generate a professional A4 salary slip PDF buffer using pdfkit.
 */
async function generateSalarySlipPdf(data) {
    const PDFDocument = await getPdfKit();
    return new Promise((resolve, reject) => {
        const margin = 40;
        const doc = new PDFDocument({ size: "A4", margin });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
        const pageWidth = doc.page.width - margin * 2;

        drawBrandedHeader(doc, margin, pageWidth, data, "SALARY SLIP", fmtMonthLabel(data.month));

        // Employee & Attendance Summary Card
        let y = 136;
        doc.roundedRect(margin, y, pageWidth, 94, 4).fillColor("#f8fafc").fill();
        doc.roundedRect(margin, y, pageWidth, 94, 4).strokeColor("#cbd5e1").lineWidth(0.9).stroke();
        doc
            .moveTo(margin + pageWidth / 2, y + 8)
            .lineTo(margin + pageWidth / 2, y + 86)
            .strokeColor("#e2e8f0")
            .lineWidth(0.75)
            .stroke();

        const col1 = margin + 12;
        const col2 = margin + 112;
        const col3 = margin + pageWidth / 2 + 12;
        const col4 = margin + pageWidth / 2 + 108;

        const detailsLeft = [
            ["Employee Name:", data.employeeName || "-"],
            ["Employee ID:", data.employeeCode || "-"],
            ["Department:", data.department || "-"],
            ["Designation:", data.designation || "-"],
        ];
        const detailsRight = [
            ["Date of Joining:", data.dateOfJoining || "-"],
            ["PAN Number:", data.panMasked || "N/A"],
            ["Bank / Account:", `${data.bankName || ""} ${data.accountMasked || ""}`.trim() || "N/A"],
            ["Payable Days:", `${data.payableDays} / ${data.workingDaysBasis || data.totalDaysInMonth}  (LWP: ${data.unpaidLeaveDays || 0})`],
        ];

        doc.fontSize(8.5);
        detailsLeft.forEach(([k, v], idx) => {
            const rowY = y + 12 + idx * 19;
            doc.font("Helvetica-Bold").fillColor("#475569").text(k, col1, rowY, { width: 96 });
            doc.font("Helvetica-Bold").fillColor("#0f172a").text(v, col2, rowY, { width: 145 });
        });
        detailsRight.forEach(([k, v], idx) => {
            const rowY = y + 12 + idx * 19;
            doc.font("Helvetica-Bold").fillColor("#475569").text(k, col3, rowY, { width: 94 });
            doc.font("Helvetica").fillColor("#0f172a").text(v, col4, rowY, { width: 142 });
        });

        // Earnings & Deductions Table
        y = 248;
        const halfWidth = pageWidth / 2;
        doc.rect(margin, y, pageWidth, 26).fillColor("#0f172a").fill();
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#ffffff");
        doc.text("EARNINGS", margin + 12, y + 8);
        doc.text("AMOUNT", margin, y + 8, { width: halfWidth - 12, align: "right" });
        doc.text("DEDUCTIONS", margin + halfWidth + 12, y + 8);
        doc.text("AMOUNT", margin + halfWidth, y + 8, { width: halfWidth - 12, align: "right" });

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

        const rowsCount = Math.max(earnings.length, deductions.length, 4);
        const rowH = 22;
        const bodyY = y + 26;
        const bodyHeight = rowsCount * rowH + 6;

        for (let i = 0; i < rowsCount; i++) {
            const rowY = bodyY + i * rowH;
            if (i % 2 === 1) {
                doc.rect(margin, rowY, pageWidth, rowH).fillColor("#f8fafc").fill();
            }
            doc.font("Helvetica").fontSize(9).fillColor("#1e293b");
            if (earnings[i]) {
                doc.text(earnings[i][0], margin + 12, rowY + 6, { width: halfWidth - 110 });
                doc.text(fmtMoney(earnings[i][1]), margin, rowY + 6, { width: halfWidth - 12, align: "right" });
            }
            if (deductions[i]) {
                doc.text(deductions[i][0], margin + halfWidth + 12, rowY + 6, { width: halfWidth - 110 });
                doc.text(fmtMoney(deductions[i][1]), margin + halfWidth, rowY + 6, { width: halfWidth - 12, align: "right" });
            }
        }

        doc.rect(margin, bodyY, pageWidth, bodyHeight).strokeColor("#cbd5e1").lineWidth(0.9).stroke();
        doc
            .moveTo(margin + halfWidth, y)
            .lineTo(margin + halfWidth, bodyY + bodyHeight)
            .strokeColor("#cbd5e1")
            .stroke();

        const totalEarningsPaise = (data.grossEarnedPaise || 0) +
            (data.overtimePaise || 0) +
            (data.bonusPaise || 0) +
            (data.incentivesPaise || 0) +
            (data.reimbursementsPaise || 0);

        const totalY = bodyY + bodyHeight;
        doc.rect(margin, totalY, pageWidth, 26).fillColor("#f1f5f9").fill();
        doc.rect(margin, totalY, pageWidth, 26).strokeColor("#cbd5e1").stroke();
        doc
            .moveTo(margin + halfWidth, totalY)
            .lineTo(margin + halfWidth, totalY + 26)
            .strokeColor("#cbd5e1")
            .stroke();
        doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#0f172a");
        doc.text("Total Earnings", margin + 12, totalY + 8);
        doc.text(fmtMoney(totalEarningsPaise), margin, totalY + 8, { width: halfWidth - 12, align: "right" });
        doc.text("Total Deductions", margin + halfWidth + 12, totalY + 8);
        doc.text(fmtMoney(data.totalDeductionsPaise || 0), margin + halfWidth, totalY + 8, { width: halfWidth - 12, align: "right" });

        // Net Pay Highlight Box
        const netY = totalY + 40;
        doc.roundedRect(margin, netY, pageWidth, 58, 4).fillColor("#ecfdf5").fill();
        doc.roundedRect(margin, netY, pageWidth, 58, 4).strokeColor("#10b981").lineWidth(1).stroke();
        doc
            .font("Helvetica-Bold")
            .fontSize(10.5)
            .fillColor("#065f46")
            .text("NET PAYABLE SALARY", margin + 14, netY + 11);
        doc
            .font("Helvetica-Bold")
            .fontSize(15)
            .fillColor("#047857")
            .text(fmtMoney(data.netPayPaise || 0), margin, netY + 9, { width: pageWidth - 14, align: "right" });
        doc
            .font("Helvetica")
            .fontSize(8.8)
            .fillColor("#065f46")
            .text(`In Words: ${(0, utils_1.numberToWordsINR)(data.netPayPaise || 0)}`, margin + 14, netY + 34, { width: pageWidth - 28 });

        // Payment Details Box
        const payY = netY + 74;
        doc.roundedRect(margin, payY, pageWidth, 42, 4).fillColor("#f8fafc").fill();
        doc.roundedRect(margin, payY, pageWidth, 42, 4).strokeColor("#cbd5e1").lineWidth(0.75).stroke();
        doc
            .font("Helvetica-Bold")
            .fontSize(8.5)
            .fillColor("#334155")
            .text("DISBURSEMENT DETAILS", margin + 12, payY + 8);
        doc
            .font("Helvetica")
            .fontSize(8.8)
            .fillColor("#475569")
            .text(`Status: ${data.paymentStatus || "PAID"}   |   Payment Date: ${data.paymentDate || "-"}   |   Mode: ${data.paymentMode || "-"}   |   UTR / Ref: ${data.utrReference || "-"}`, margin + 12, payY + 23, { width: pageWidth - 24 });

        drawFooter(doc, margin, pageWidth, `Confidential · Generated by ${data.companyName || "corporate-mart"} HR & Payroll System · Computer-generated document, no signature required.`);
        doc.end();
    });
}

const DEFAULT_OFFER_TEMPLATE = `Dear {{NAME}},

With reference to your interview and subsequent discussions with us, we are pleased to offer you the position of {{ROLE}} at {{COMPANY_NAME}}.

We believe your skills, professionalism, and experience will add significant value to our organization. Your appointment is governed by the key terms outlined below:

1. Position & Reporting:
   You will serve as {{ROLE}} and report to the designated Department Head at {{COMPANY_NAME}}.

2. Date of Joining & Work Location:
   Your scheduled Date of Joining is {{DATE_OF_JOINING}}. Your primary workplace will be:
   {{COMPANY_ADDRESS}}

3. Working Hours & Weekly Off:
   Standard office timings are 09:30 AM to 06:30 PM (Monday to Saturday), with Sunday as the weekly off.

4. Probation & Code of Conduct:
   You will be on probation for an initial period as per company policy. During your employment, you will abide by all company policies, confidentiality, and data-security standards.

5. Digital Onboarding & Document Submission:
   Prior to joining, please complete the digital onboarding form and upload your KYC documents (Passport-size photo, Aadhaar, PAN, and Bank proof) using the onboarding link below.

We look forward to welcoming you to {{COMPANY_NAME}} and building a mutually rewarding association.`;

exports.DEFAULT_OFFER_TEMPLATE = DEFAULT_OFFER_TEMPLATE;

const DEFAULT_JOINING_TEMPLATE = `Dear {{NAME}},

Welcome to {{COMPANY_NAME}}!

Further to your acceptance of our Offer Letter, we are delighted to formally confirm your joining as {{ROLE}} effective {{DATE_OF_JOINING}}.

Reporting Details:
- Designation / Role: {{ROLE}}
- Joining Date & Time: {{DATE_OF_JOINING}} at 09:30 AM
- Reporting Office: {{COMPANY_ADDRESS}}

Joining Checklist (Please ensure submission via the Digital Onboarding Portal):
1. Passport-size Photograph
2. Aadhaar Card & PAN Card
3. Bank Account Proof (Cancelled Cheque / Passbook)
4. Educational & Previous Employment Certificates (if applicable)
5. Existing UAN / PF Number (if applicable)

Please complete your onboarding form before reporting so your Employee ID, attendance profile, and payroll account can be activated smoothly on Day 1.

We wish you a rewarding and successful career with {{COMPANY_NAME}}.`;

exports.DEFAULT_JOINING_TEMPLATE = DEFAULT_JOINING_TEMPLATE;

function applyOfferPlaceholders(template, data, fallbackTemplate = DEFAULT_OFFER_TEMPLATE) {
    const raw = (template && template.trim()) ? template : fallbackTemplate;
    return raw
        .replace(/\{\{\s*(?:CANDIDATE_NAME|EMPLOYEE_NAME|NAME)\s*\}\}|\[(?:Candidate Name|Employee Name|Name)\]|\{(?:Candidate Name|Name)\}/gi, data.candidateName || "Candidate")
        .replace(/\{\{\s*(?:ROLE|DESIGNATION|POSITION)\s*\}\}|\[(?:Role|Designation|Position)\]/gi, data.role || "Team Member")
        .replace(/\{\{\s*(?:DATE_OF_JOINING|JOINING_DATE|DOJ)\s*\}\}|\[(?:Date of Joining|Joining Date|DOJ)\]/gi, data.dateOfJoining || "TBD")
        .replace(/\{\{\s*(?:COMPANY_ADDRESS|ADDRESS)\s*\}\}|\[Company Address\]/gi, data.companyAddress || "")
        .replace(/\{\{\s*(?:COMPANY_NAME|COMPANY)\s*\}\}|\[Company Name\]/gi, data.companyName || "corporate-mart")
        .replace(/\{\{\s*EMAIL\s*\}\}|\[Email\]/gi, data.candidateEmail || "")
        .replace(/\{\{\s*PHONE\s*\}\}|\[Phone\]/gi, data.candidatePhone || "");
}

async function generateLetterPdf(data, { title, fallbackTemplate }) {
    const PDFDocument = await getPdfKit();
    return new Promise((resolve, reject) => {
        const margin = 45;
        const doc = new PDFDocument({ size: "A4", margin });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        const pageWidth = doc.page.width - margin * 2;
        const issueDate = data.issueDate || new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
        drawBrandedHeader(doc, margin, pageWidth, data, title, `Issued: ${issueDate}`);

        // Candidate Summary Box
        let y = 134;
        doc.roundedRect(margin, y, pageWidth, 74, 4).fillColor("#f8fafc").fill();
        doc.roundedRect(margin, y, pageWidth, 74, 4).strokeColor("#cbd5e1").lineWidth(0.9).stroke();
        doc
            .moveTo(margin + pageWidth / 2, y + 8)
            .lineTo(margin + pageWidth / 2, y + 66)
            .strokeColor("#e2e8f0")
            .lineWidth(0.75)
            .stroke();

        const c1 = margin + 12;
        const c2 = margin + 96;
        const c3 = margin + pageWidth / 2 + 12;
        const c4 = margin + pageWidth / 2 + 98;

        doc.fontSize(8.5);
        doc.font("Helvetica-Bold").fillColor("#475569").text("CANDIDATE:", c1, y + 12);
        doc.font("Helvetica-Bold").fillColor("#0f172a").text(data.candidateName || "Candidate", c2, y + 12, { width: 150 });
        doc.font("Helvetica-Bold").fillColor("#475569").text("EMAIL:", c1, y + 31);
        doc.font("Helvetica").fillColor("#0f172a").text(data.candidateEmail || "-", c2, y + 31, { width: 150 });
        doc.font("Helvetica-Bold").fillColor("#475569").text("PHONE:", c1, y + 50);
        doc.font("Helvetica").fillColor("#0f172a").text(data.candidatePhone || "-", c2, y + 50, { width: 150 });

        doc.font("Helvetica-Bold").fillColor("#475569").text("DESIGNATION:", c3, y + 12);
        doc.font("Helvetica-Bold").fillColor("#0f172a").text(data.role || "Team Member", c4, y + 12, { width: 145 });
        doc.font("Helvetica-Bold").fillColor("#475569").text("JOINING DATE:", c3, y + 31);
        doc.font("Helvetica-Bold").fillColor("#0369a1").text(data.dateOfJoining || "TBD", c4, y + 31, { width: 145 });
        doc.font("Helvetica-Bold").fillColor("#475569").text("LOCATION:", c3, y + 50);
        doc.font("Helvetica").fillColor("#0f172a").text("Ahmedabad Office", c4, y + 50, { width: 145 });

        // Letter Body
        y += 90;
        const resolvedBody = applyOfferPlaceholders(data.templateText, data, fallbackTemplate);
        doc
            .font("Helvetica")
            .fontSize(9.8)
            .fillColor("#1e293b")
            .text(resolvedBody, margin, y, {
            width: pageWidth,
            lineGap: 3.2,
            align: "left",
        });

        // Onboarding Link Box (compact, placed right below body if space permits)
        let afterBodyY = doc.y + 14;
        if (data.onboardingUrl && afterBodyY < 625) {
            doc.roundedRect(margin, afterBodyY, pageWidth, 42, 4).fillColor("#eff6ff").fill();
            doc.roundedRect(margin, afterBodyY, pageWidth, 42, 4).strokeColor("#93c5fd").lineWidth(0.8).stroke();
            doc.font("Helvetica-Bold").fontSize(8.8).fillColor("#1d4ed8").text("Digital Onboarding Portal Link:", margin + 12, afterBodyY + 8);
            doc
                .font("Helvetica")
                .fontSize(8.8)
                .fillColor("#0284c7")
                .text(data.onboardingUrl, margin + 12, afterBodyY + 23, {
                width: pageWidth - 24,
                link: data.onboardingUrl,
                underline: true,
            });
            afterBodyY += 54;
        }

        // Signature Block
        const sigY = Math.max(afterBodyY + 14, 675);
        if (sigY < 745) {
            doc.font("Helvetica-Bold").fontSize(9).fillColor("#0f172a").text(`For ${data.companyName || "corporate-mart"}`, margin, sigY);
            doc.font("Helvetica").fontSize(8.5).fillColor("#475569").text("Authorized Signatory · Human Resources", margin, sigY + 34);
            doc.moveTo(margin, sigY + 30).lineTo(margin + 175, sigY + 30).strokeColor("#94a3b8").lineWidth(0.75).stroke();

            const rightSigX = margin + pageWidth - 185;
            doc.font("Helvetica-Bold").fontSize(9).fillColor("#0f172a").text("Candidate Acceptance", rightSigX, sigY);
            doc.font("Helvetica").fontSize(8.5).fillColor("#475569").text("Signature & Date", rightSigX, sigY + 34);
            doc.moveTo(rightSigX, sigY + 30).lineTo(rightSigX + 185, sigY + 30).strokeColor("#94a3b8").lineWidth(0.75).stroke();
        }

        drawFooter(doc, margin, pageWidth, `${data.companyName || "corporate-mart"} · ${data.companyAddress || ""}`);
        doc.end();
    });
}

/**
 * Generates a branded Offer Letter PDF with candidate name, role, joining date, and onboarding link.
 */
async function generateOfferLetterPdf(data) {
    return generateLetterPdf(data, { title: "OFFER LETTER", fallbackTemplate: DEFAULT_OFFER_TEMPLATE });
}

/**
 * Generates a branded Joining Letter PDF confirming appointment, reporting details, and onboarding checklist.
 */
async function generateJoiningLetterPdf(data) {
    return generateLetterPdf(data, { title: "JOINING LETTER", fallbackTemplate: DEFAULT_JOINING_TEMPLATE });
}
