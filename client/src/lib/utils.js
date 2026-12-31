import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs) {
    return twMerge(clsx(inputs));
}
export const EMPTY_ARRAY = Object.freeze([]);
const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});
const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});
const IST_DISPLAY_DATE_FORMATTER = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
});
export function formatDateOnly(iso) {
    if (!iso)
        return "-";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "-" : IST_DISPLAY_DATE_FORMATTER.format(d);
}
export function formatINR(paise) {
    const rupees = (Number(paise) || 0) / 100;
    return INR_FORMATTER.format(rupees);
}
export function getDaysInMonth(month) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(month || ""));
    if (!m) {
        const now = getISTDateParts();
        return new Date(Number(now.year), Number(now.month), 0).getDate();
    }
    const year = Number(m[1]);
    const mon = Number(m[2]);
    if (mon < 1 || mon > 12)
        return 30;
    return new Date(year, mon, 0).getDate();
}
function getISTDateParts() {
    const parts = IST_DATE_FORMATTER.formatToParts(new Date());
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return { year: map.year, month: map.month, day: map.day };
}
export function getCurrentMonth() {
    const { year, month } = getISTDateParts();
    return `${year}-${month}`;
}
export function getTodayDate() {
    const { year, month, day } = getISTDateParts();
    return `${year}-${month}-${day}`;
}
export const DEPARTMENTS = [
    "HR",
    "Accounts",
    "Admin",
    "Sales",
    "IT",
    "Legal",
    "Digital",
    "Operation",
];
export const DEPARTMENT_ROLES = {
    HR: [
        "HR Recruiter",
        "Ops Executive",
        "Relationship Manager",
    ],
    Accounts: [
        "Financial Analyst",
    ],
    Admin: [
        "Ops Executive",
    ],
    Sales: [
        "BDE",
        "BDM",
        "RSM",
        "BM",
        "Relationship Manager",
    ],
    IT: [
        "Developer",
    ],
    Legal: [
        "CS",
        "Lawyer",
        "Certification Analyst",
        "Research",
        "Analyst",
    ],
    Digital: [
        "Content Creator",
        "Designer",
        "Video Editor",
    ],
    Operation: [
        "Operation Manager",
        "Ops Executive",
    ],
};
export const JOB_ROLES = [
    "BDE",
    "BDM",
    "RSM",
    "BM",
    "Ops Executive",
    "Financial Analyst",
    "Research",
    "Analyst",
    "CS",
    "Lawyer",
    "Certification Analyst",
    "Developer",
    "Content Creator",
    "Designer",
    "Video Editor",
    "Relationship Manager",
    "Operation Manager",
    "HR Recruiter",
].map((r) => ({ value: r, label: r }));
