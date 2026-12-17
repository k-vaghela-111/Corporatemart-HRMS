"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatINR = formatINR;
exports.numberToWordsINR = numberToWordsINR;
exports.getDaysInMonth = getDaysInMonth;
exports.getCurrentMonth = getCurrentMonth;
exports.getTodayDate = getTodayDate;
exports.getISTDateTime = getISTDateTime;
/**
 * Format integer paise as INR currency string, e.g. ₹45,250.00
 */
function formatINR(paise) {
    const rupees = (paise || 0) / 100;
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(rupees);
}
/**
 * Convert integer paise to Indian numbering words (e.g. "Forty Five Thousand Two Hundred Fifty Rupees Only").
 */
function numberToWordsINR(paise) {
    const rupees = Math.round((paise || 0) / 100);
    if (rupees === 0)
        return "Zero Rupees Only";
    const ones = [
        "",
        "One",
        "Two",
        "Three",
        "Four",
        "Five",
        "Six",
        "Seven",
        "Eight",
        "Nine",
        "Ten",
        "Eleven",
        "Twelve",
        "Thirteen",
        "Fourteen",
        "Fifteen",
        "Sixteen",
        "Seventeen",
        "Eighteen",
        "Nineteen",
    ];
    const tens = [
        "",
        "",
        "Twenty",
        "Thirty",
        "Forty",
        "Fifty",
        "Sixty",
        "Seventy",
        "Eighty",
        "Ninety",
    ];
    const twoDigits = (n) => {
        if (n === 0)
            return "";
        if (n < 20)
            return ones[n];
        return `${tens[Math.floor(n / 10)]}${n % 10 ? " " + ones[n % 10] : ""}`;
    };
    const parts = [];
    let rem = Math.abs(rupees);
    const crore = Math.floor(rem / 10000000);
    rem %= 10000000;
    const lakh = Math.floor(rem / 100000);
    rem %= 100000;
    const thousand = Math.floor(rem / 1000);
    rem %= 1000;
    const hundred = Math.floor(rem / 100);
    rem %= 100;
    if (crore)
        parts.push(`${twoDigits(crore)} Crore`);
    if (lakh)
        parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand)
        parts.push(`${twoDigits(thousand)} Thousand`);
    if (hundred)
        parts.push(`${ones[hundred]} Hundred`);
    if (rem)
        parts.push(twoDigits(rem));
    return `${rupees < 0 ? "Minus " : ""}${parts.join(" ")} Rupees Only`;
}
function getDaysInMonth(month) {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m, 0).getDate();
}
function getISTDateTime(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).formatToParts(now);
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const dateStr = `${map.year}-${map.month}-${map.day}`;
    const hour = Number(map.hour) % 24;
    const minute = Number(map.minute);
    const [y, m, d] = dateStr.split("-").map(Number);
    const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return { dateStr, monthStr: `${map.year}-${map.month}`, hour, minute, dayOfWeek };
}
function getCurrentMonth() {
    return getISTDateTime().monthStr;
}
function getTodayDate() {
    return getISTDateTime().dateStr;
}
