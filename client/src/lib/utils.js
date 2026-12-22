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
    "BDE",
    "BDM",
    "CDM",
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
    "HR",
];
export const JOB_ROLES = [
    { value: "BDE", label: "BDE" },
    { value: "BDM", label: "BDM" },
    { value: "CDM", label: "CDM" },
    { value: "RSM", label: "RSM" },
    { value: "BM", label: "BM" },
    { value: "OPERATION", label: "Operation" },
    { value: "Ops Executive", label: "Ops Executive" },
    { value: "Financial Analyst", label: "Financial Analyst" },
    { value: "Research", label: "Research" },
    { value: "Analyst", label: "Analyst" },
    { value: "CS", label: "CS" },
    { value: "Lawyer", label: "Lawyer" },
    { value: "Certification Analyst", label: "Certification Analyst" },
    { value: "Developer", label: "Developer" },
    { value: "Content Creator", label: "Content Creator" },
    { value: "Designer", label: "Designer" },
    { value: "Video Editor", label: "Video Editor" },
    { value: "Relationship Manager", label: "Relationship Manager" },
];
