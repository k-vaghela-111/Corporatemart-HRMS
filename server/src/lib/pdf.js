"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateSalarySlipPdf = generateSalarySlipPdf;
exports.generateOfferLetterPdf = generateOfferLetterPdf;
exports.DEFAULT_OFFER_TEMPLATE = void 0;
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
/**
 * Generate a professional A4 salary slip PDF buffer using pdfkit.
 */
async function generateSalarySlipPdf(data) {
    const PDFDocument = await getPdfKit();
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: "A4", margin: 40 });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
        const pageWidth = doc.page.width - 80;
        // Header banner
        doc
            .rect(40, 40, pageWidth, 68)
            .fillColor("#0f172a")
            .fill();
        const defaultLogo = !data.companyLogoBuffer ? getDefaultLogoBuffer() : null;
        const activeLogo = data.companyLogoBuffer || defaultLogo;
        let drewWordmark = false;
        if (activeLogo) {
            try {
                if (defaultLogo) {
                    doc.image(activeLogo, 52, 48, { height: 28 });
                    drewWordmark = true;
                }
                else {
                    doc.image(activeLogo, 52, 50, { height: 46 });
                }
            }
            catch {
                drewWordmark = false;
            }
        }
        if (drewWordmark) {
            doc
                .font("Helvetica")
                .fontSize(8.5)
                .fillColor("#cbd5e1")
                .text(data.companyAddress, 52, 83, { width: 340 });
        }
        else {
            const textStartX = data.companyLogoBuffer ? 115 : 55;
            doc
                .fillColor("#ffffff")
                .font("Helvetica-Bold")
                .fontSize(16)
                .text(data.companyName, textStartX, 50, { width: 320 });
            doc
                .font("Helvetica")
                .fontSize(9)
                .fillColor("#cbd5e1")
                .text(data.companyAddress, textStartX, 71, { width: 320 });
        }
        doc
            .font("Helvetica-Bold")
            .fontSize(11)
            .fillColor("#ffffff")
            .text("PAYSLIP", 40, 52, { width: pageWidth - 15, align: "right" });
        doc
            .font("Helvetica")
            .fontSize(10)
            .fillColor("#93c5fd")
            .text(fmtMonthLabel(data.month), 40, 68, {
            width: pageWidth - 15,
            align: "right",
        });
        // Employee Details Box
        let y = 122;
        doc
            .rect(40, y, pageWidth, 86)
            .strokeColor("#cbd5e1")
            .lineWidth(1)
            .stroke();
        doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(9);
        const col1 = 50;
        const col2 = 160;
        const col3 = 310;
        const col4 = 420;
        const detailsLeft = [
            ["Employee Name:", data.employeeName],
            ["Employee ID:", data.employeeCode],
            ["Department:", data.department],
            ["Designation:", data.designation],
        ];
        const detailsRight = [
            ["Date of Joining:", data.dateOfJoining],
            ["PAN:", data.panMasked || "N/A"],
            ["Bank / A/C:", `${data.bankName || ""} ${data.accountMasked || ""}`.trim() || "N/A"],
            [
                "Payable Days:",
                `${data.payableDays} / ${data.workingDaysBasis || data.totalDaysInMonth} (LWP: ${data.unpaidLeaveDays})`,
            ],
        ];
        detailsLeft.forEach(([k, v], idx) => {
            const rowY = y + 10 + idx * 18;
            doc.font("Helvetica-Bold").fillColor("#475569").text(k, col1, rowY);
            doc.font("Helvetica").fillColor("#0f172a").text(v, col2, rowY, { width: 140 });
        });
        detailsRight.forEach(([k, v], idx) => {
            const rowY = y + 10 + idx * 18;
            doc.font("Helvetica-Bold").fillColor("#475569").text(k, col3, rowY);
            doc.font("Helvetica").fillColor("#0f172a").text(v, col4, rowY, { width: 135 });
        });
        // Earnings & Deductions Table
        y = 224;
        const halfWidth = pageWidth / 2;
        // Table Header
        doc.rect(40, y, pageWidth, 24).fillColor("#f1f5f9").fill();
        doc
            .rect(40, y, pageWidth, 24)
            .strokeColor("#cbd5e1")
            .stroke();
        doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#0f172a");
        doc.text("EARNINGS", 50, y + 7);
        doc.text("AMOUNT", 40, y + 7, { width: halfWidth - 10, align: "right" });
        doc.text("DEDUCTIONS", 40 + halfWidth + 10, y + 7);
        doc.text("AMOUNT", 40 + halfWidth, y + 7, {
            width: halfWidth - 10,
            align: "right",
        });
        const earnings = [
            ["Basic Salary", data.basicEarnedPaise],
            ["House Rent Allowance (HRA)", data.hraEarnedPaise],
            ...(data.daEarnedPaise > 0 ? [["Dearness Allowance (DA)", data.daEarnedPaise]] : []),
            ["Special & Other Allowances", data.allowancesEarnedPaise],
            ...(data.incentiveEarnedPaise > 0 ? [["Monthly / Sales Incentive", data.incentiveEarnedPaise]] : []),
            ...(data.weeklyIncentiveEarnedPaise > 0 ? [["Weekly Sales Incentive", data.weeklyIncentiveEarnedPaise]] : []),
            ...(data.overtimePaise > 0 ? [["Overtime Pay", data.overtimePaise]] : []),
            ...(data.bonusPaise > 0 ? [["Bonus", data.bonusPaise]] : []),
            ...(data.incentivesPaise > 0 ? [["Additional Incentives", data.incentivesPaise]] : []),
            ...(data.reimbursementsPaise > 0
                ? [["Reimbursements", data.reimbursementsPaise]]
                : []),
        ];
        const deductions = [
            ["Provident Fund (PF)", data.pfPaise],
            ["ESI", data.esiPaise],
            ["Professional Tax (PT)", data.ptPaise],
            ["TDS (Income Tax)", data.tdsPaise],
            ...(data.advanceEmiPaise > 0
                ? [["Advance / Loan EMI", data.advanceEmiPaise]]
                : []),
            ...(data.latePenaltyPaise > 0
                ? [["Late Mark Penalty", data.latePenaltyPaise]]
                : []),
            ...(data.otherDeductionsPaise > 0
                ? [["Other Deductions", data.otherDeductionsPaise]]
                : []),
        ];
        const rowsCount = Math.max(earnings.length, deductions.length, 4);
        const bodyHeight = rowsCount * 20 + 12;
        const bodyY = y + 24;
        doc.rect(40, bodyY, pageWidth, bodyHeight).strokeColor("#cbd5e1").stroke();
        doc
            .moveTo(40 + halfWidth, y)
            .lineTo(40 + halfWidth, bodyY + bodyHeight)
            .strokeColor("#cbd5e1")
            .stroke();
        doc.font("Helvetica").fontSize(9).fillColor("#1e293b");
        for (let i = 0; i < rowsCount; i++) {
            const rowY = bodyY + 8 + i * 20;
            if (earnings[i]) {
                doc.text(earnings[i][0], 50, rowY);
                doc.text(fmtMoney(earnings[i][1]), 40, rowY, {
                    width: halfWidth - 10,
                    align: "right",
                });
            }
            if (deductions[i]) {
                doc.text(deductions[i][0], 40 + halfWidth + 10, rowY);
                doc.text(fmtMoney(deductions[i][1]), 40 + halfWidth, rowY, {
                    width: halfWidth - 10,
                    align: "right",
                });
            }
        }
        const totalEarningsPaise = data.grossEarnedPaise +
            data.overtimePaise +
            data.bonusPaise +
            data.incentivesPaise +
            data.reimbursementsPaise;
        // Totals Row
        const totalY = bodyY + bodyHeight;
        doc.rect(40, totalY, pageWidth, 24).fillColor("#f8fafc").fill();
        doc.rect(40, totalY, pageWidth, 24).strokeColor("#cbd5e1").stroke();
        doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#0f172a");
        doc.text("Total Earnings", 50, totalY + 7);
        doc.text(fmtMoney(totalEarningsPaise), 40, totalY + 7, {
            width: halfWidth - 10,
            align: "right",
        });
        doc.text("Total Deductions", 40 + halfWidth + 10, totalY + 7);
        doc.text(fmtMoney(data.totalDeductionsPaise), 40 + halfWidth, totalY + 7, {
            width: halfWidth - 10,
            align: "right",
        });
        // Net Pay Highlight Box
        const netY = totalY + 38;
        doc.rect(40, netY, pageWidth, 56).fillColor("#ecfdf5").fill();
        doc.rect(40, netY, pageWidth, 56).strokeColor("#10b981").stroke();
        doc
            .font("Helvetica-Bold")
            .fontSize(11)
            .fillColor("#065f46")
            .text("NET PAYABLE SALARY", 52, netY + 10);
        doc
            .font("Helvetica-Bold")
            .fontSize(14)
            .fillColor("#047857")
            .text(fmtMoney(data.netPayPaise), 40, netY + 8, {
            width: pageWidth - 14,
            align: "right",
        });
        doc
            .font("Helvetica")
            .fontSize(9)
            .fillColor("#065f46")
            .text(`In Words: ${(0, utils_1.numberToWordsINR)(data.netPayPaise)}`, 52, netY + 32, {
            width: pageWidth - 24,
        });
        // Payment Details
        const payY = netY + 72;
        doc
            .font("Helvetica-Bold")
            .fontSize(9)
            .fillColor("#334155")
            .text("Payment Details:", 40, payY);
        doc
            .font("Helvetica")
            .fontSize(9)
            .fillColor("#475569")
            .text(`Status: PAID  |  Date: ${data.paymentDate || "-"}  |  Mode: ${data.paymentMode || "-"}  |  UTR / Ref: ${data.utrReference || "-"}`, 40, payY + 14);
        // Footer
        doc
            .moveTo(40, 760)
            .lineTo(40 + pageWidth, 760)
            .strokeColor("#e2e8f0")
            .stroke();
        doc
            .font("Helvetica-Oblique")
            .fontSize(8)
            .fillColor("#64748b")
            .text("This is a computer-generated salary slip and does not require a physical signature.", 40, 770, { width: pageWidth, align: "center" });
        doc.end();
    });
}

const DEFAULT_OFFER_TEMPLATE = `Dear {{NAME}},

We are delighted to offer you the position of {{ROLE}} at {{COMPANY_NAME}}.

After our interview and evaluation, we believe your skills, energy, and experience will be a great addition to our team.

Key Joining Details:
- Position / Role: {{ROLE}}
- Date of Joining: {{DATE_OF_JOINING}}
- Working Hours: 09:30 AM to 06:30 PM (Monday to Saturday, Sunday Weekly Off)
- Work Location: {{COMPANY_NAME}}

Before your joining date, please complete your digital onboarding and KYC verification using the onboarding form link shared in your email.

We look forward to welcoming you to the {{COMPANY_NAME}} family!

Warm regards,
Human Resources Department
{{COMPANY_NAME}}`;

exports.DEFAULT_OFFER_TEMPLATE = DEFAULT_OFFER_TEMPLATE;

function applyOfferPlaceholders(template, data) {
    const raw = (template && template.trim()) ? template : DEFAULT_OFFER_TEMPLATE;
    return raw
        .replace(/\{\{\s*(?:CANDIDATE_NAME|EMPLOYEE_NAME|NAME)\s*\}\}|\[(?:Candidate Name|Employee Name|Name)\]|\{(?:Candidate Name|Name)\}/gi, data.candidateName || "Candidate")
        .replace(/\{\{\s*(?:ROLE|DESIGNATION|POSITION)\s*\}\}|\[(?:Role|Designation|Position)\]/gi, data.role || "Team Member")
        .replace(/\{\{\s*(?:DATE_OF_JOINING|JOINING_DATE|DOJ)\s*\}\}|\[(?:Date of Joining|Joining Date|DOJ)\]/gi, data.dateOfJoining || "TBD")
        .replace(/\{\{\s*(?:COMPANY_NAME|COMPANY)\s*\}\}|\[Company Name\]/gi, data.companyName || "corporate-mart")
        .replace(/\{\{\s*EMAIL\s*\}\}|\[Email\]/gi, data.candidateEmail || "")
        .replace(/\{\{\s*PHONE\s*\}\}|\[Phone\]/gi, data.candidatePhone || "");
}

/**
 * Generates a branded CorporateMart Offer Letter PDF with candidate name, role, and joining date swapped in.
 */
async function generateOfferLetterPdf(data) {
    const PDFDocument = await getPdfKit();
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: "A4", margin: 45 });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        const pageWidth = doc.page.width - 90;
        doc.rect(45, 40, pageWidth, 68).fillColor("#0f172a").fill();

        const defaultLogo = !data.companyLogoBuffer ? getDefaultLogoBuffer() : null;
        const activeLogo = data.companyLogoBuffer || defaultLogo;
        let drewWordmark = false;
        if (activeLogo) {
            try {
                if (defaultLogo) {
                    doc.image(activeLogo, 57, 48, { height: 28 });
                    drewWordmark = true;
                }
                else {
                    doc.image(activeLogo, 57, 50, { height: 46 });
                }
            }
            catch {
                drewWordmark = false;
            }
        }
        if (drewWordmark) {
            doc
                .font("Helvetica")
                .fontSize(8.5)
                .fillColor("#cbd5e1")
                .text(data.companyAddress || "", 57, 83, { width: 340 });
        }
        else {
            const textStartX = data.companyLogoBuffer ? 120 : 60;
            doc
                .fillColor("#ffffff")
                .font("Helvetica-Bold")
                .fontSize(16)
                .text(data.companyName || "corporate-mart", textStartX, 50, { width: 310 });
            doc
                .font("Helvetica")
                .fontSize(9)
                .fillColor("#cbd5e1")
                .text(data.companyAddress || "", textStartX, 71, { width: 310 });
        }

        doc
            .font("Helvetica-Bold")
            .fontSize(11)
            .fillColor("#ffffff")
            .text("OFFER LETTER", 45, 52, { width: pageWidth - 15, align: "right" });
        doc
            .font("Helvetica")
            .fontSize(9.5)
            .fillColor("#93c5fd")
            .text(`Date: ${data.issueDate || new Date().toISOString().slice(0, 10)}`, 45, 69, {
            width: pageWidth - 15,
            align: "right",
        });

        let y = 128;
        doc.rect(45, y, pageWidth, 64).fillColor("#f8fafc").fill();
        doc.rect(45, y, pageWidth, 64).strokeColor("#cbd5e1").lineWidth(1).stroke();
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#475569").text("CANDIDATE:", 58, y + 12);
        doc.font("Helvetica-Bold").fontSize(11).fillColor("#0f172a").text(data.candidateName || "Candidate", 130, y + 11);
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#475569").text("ROLE:", 58, y + 32);
        doc.font("Helvetica").fontSize(10).fillColor("#0f172a").text(data.role || "Team Member", 130, y + 31);
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#475569").text("JOINING DATE:", 310, y + 32);
        doc.font("Helvetica-Bold").fontSize(10).fillColor("#0369a1").text(data.dateOfJoining || "TBD", 395, y + 31);

        y += 84;
        const resolvedBody = applyOfferPlaceholders(data.templateText, data);
        doc
            .font("Helvetica")
            .fontSize(10.5)
            .fillColor("#1e293b")
            .text(resolvedBody, 45, y, {
            width: pageWidth,
            lineGap: 4,
            align: "left",
        });

        if (data.onboardingUrl) {
            const boxY = Math.max(doc.y + 20, 620);
            if (boxY < 710) {
                doc.rect(45, boxY, pageWidth, 50).fillColor("#eff6ff").fill();
                doc.rect(45, boxY, pageWidth, 50).strokeColor("#93c5fd").stroke();
                doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#1d4ed8").text("Digital Onboarding Form Link:", 58, boxY + 10);
                doc.font("Helvetica").fontSize(9).fillColor("#0f172a").text(data.onboardingUrl, 58, boxY + 26, { width: pageWidth - 26 });
            }
        }

        doc
            .moveTo(45, 760)
            .lineTo(45 + pageWidth, 760)
            .strokeColor("#e2e8f0")
            .stroke();
        doc
            .font("Helvetica-Oblique")
            .fontSize(8)
            .fillColor("#64748b")
            .text(`Generated by ${data.companyName || "corporate-mart"} HR Suite`, 45, 770, { width: pageWidth, align: "center" });

        doc.end();
    });
}
