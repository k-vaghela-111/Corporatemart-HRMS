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
];
export const DEPARTMENT_ROLES = {
    HR: [
        "HR Executive",
        "HR Manager",
        "Recruiter",
        "Talent Acquisition",
        "HR Generalist",
    ],
    Accounts: [
        "Accountant",
        "Senior Accountant",
        "Accounts Manager",
        "Financial Analyst",
        "Billing Executive",
    ],
    Admin: [
        "Admin Executive",
        "Admin Manager",
        "Ops Executive",
        "Operation",
        "Office Coordinator",
    ],
    Sales: [
        "BDE",
        "BDM",
        "CDM",
        "RSM",
        "BM",
        "Relationship Manager",
        "Sales Executive",
        "Sales Manager",
    ],
    IT: [
        "Developer",
        "Senior Developer",
        "QA Engineer",
        "DevOps Engineer",
        "IT Support",
        "System Administrator",
    ],
    Legal: [
        "CS",
        "Lawyer",
        "Legal Executive",
        "Certification Analyst",
        "Compliance Officer",
        "Research",
        "Analyst",
    ],
    Digital: [
        "Content Creator",
        "Designer",
        "Video Editor",
        "Digital Marketer",
        "SEO Executive",
        "Social Media Manager",
    ],
};
export const JOB_ROLES = Array.from(new Set(Object.values(DEPARTMENT_ROLES).flat())).map((r) => ({ value: r, label: r }));
