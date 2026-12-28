import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs) {
    return twMerge(clsx(inputs));
}
export function formatINR(paise) {
    const rupees = (paise || 0) / 100;
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(rupees);
}
export function getDaysInMonth(month) {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m, 0).getDate();
}
export function getCurrentMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
export function getTodayDate() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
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
].map((r) => ({ value: r, label: r }));
