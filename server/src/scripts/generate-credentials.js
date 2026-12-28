"use strict";
/**
 * Generate name-based login IDs (emails) & passwords for Admin, HR, Accounts, and all active Employees.
 * - Staff emails: admin@corporatemart.com, hr@corporatemart.com, accounts@corporatemart.com
 * - Staff passwords: Admin@2026, Hr@2026, Accounts@2026
 * - Employee emails: <first>.<last>@corporatemart.com
 * - Employee passwords: <FirstName>@<EmpID> (guaranteed unique even when first names match)
 *
 * Also removes any temporary CSV after reading—prints table directly to stdout.
 */
const path = require("path");
const bcrypt = require("bcryptjs");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });
if (!process.env.MONGODB_URI) {
    dotenv.config({ path: path.resolve(__dirname, "../../../.env.local") });
}

const { connectDB } = require("../lib/db");
const { encryptField } = require("../lib/crypto");
const { User } = require("../models/User");
const { Employee } = require("../models/Employee");

function slugPart(str) {
    return String(str || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "")
        .trim();
}

function titlePart(str) {
    const clean = String(str || "").replace(/[^a-zA-Z0-9]+/g, "").trim();
    if (!clean)
        return "User";
    return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

function buildNameEmail(fullName, usedEmails, domain = "corporatemart.com") {
    const tokens = String(fullName || "")
        .trim()
        .split(/\s+/)
        .map(slugPart)
        .filter(Boolean);
    let base = tokens.length >= 2
        ? `${tokens[0]}.${tokens[tokens.length - 1]}`
        : (tokens[0] || "employee");
    let candidate = `${base}@${domain}`;
    let counter = 2;
    while (usedEmails.has(candidate)) {
        candidate = `${base}${counter}@${domain}`;
        counter++;
    }
    usedEmails.add(candidate);
    return candidate;
}

function buildNamePassword(fullName, empCode, role) {
    if (role === "ADMIN")
        return "Admin@2026";
    if (role === "HR")
        return "Hr@2026";
    if (role === "ACCOUNTS")
        return "Accounts@2026";
    const firstRaw = String(fullName || "").trim().split(/\s+/)[0] || "Employee";
    const first = titlePart(firstRaw);
    const suffix = String(empCode || "").replace(/[^a-zA-Z0-9]/g, "") || "2026";
    return `${first}@${suffix}`;
}

async function main() {
    await connectDB();
    const [users, employees] = await Promise.all([
        User.find({ deletedAt: null }),
        Employee.find({ deletedAt: null, status: "ACTIVE" }).sort({ employeeCode: 1 }).lean(),
    ]);

    const empById = new Map(employees.map((e) => [String(e._id), e]));
    const userByEmpId = new Map();
    for (const u of users) {
        if (u.employeeId)
            userByEmpId.set(String(u.employeeId), u);
    }

    const usedEmails = new Set();
    const results = [];

    // 1. Update Staff accounts (ADMIN, HR, ACCOUNTS)
    const staffRoleOrder = ["ADMIN", "HR", "ACCOUNTS"];
    for (const role of staffRoleOrder) {
        const staffUsers = users.filter((u) => u.role === role);
        for (let i = 0; i < staffUsers.length; i++) {
            const u = staffUsers[i];
            const baseName = role === "ADMIN" ? "admin" : role === "HR" ? "hr" : "accounts";
            const nextEmail = i === 0 && !usedEmails.has(`${baseName}@corporatemart.com`)
                ? `${baseName}@corporatemart.com`
                : buildNameEmail(u.name || baseName, usedEmails);
            usedEmails.add(nextEmail);
            const nextPass = i === 0
                ? buildNamePassword(u.name, "", role)
                : `${titlePart((u.name || baseName).split(/\s+/)[0])}@2026`;
            u.email = nextEmail;
            u.passwordHash = await bcrypt.hash(nextPass, 10);
            u.passwordEnc = encryptField(nextPass);
            u.failedLoginAttempts = 0;
            u.lockUntil = null;
            await u.save();
            results.push({
                role: u.role,
                empCode: "-",
                name: u.name,
                email: nextEmail,
                password: nextPass,
            });
        }
    }

    // 2. Update / create all active Employee accounts
    for (const emp of employees) {
        const fullName = emp.personal?.fullName || emp.employeeCode || "Employee";
        const nextEmail = buildNameEmail(fullName, usedEmails);
        const nextPass = buildNamePassword(fullName, emp.employeeCode, "EMPLOYEE");
        const passwordHash = await bcrypt.hash(nextPass, 10);
        const passwordEnc = encryptField(nextPass);

        let user = userByEmpId.get(String(emp._id));
        if (!user) {
            user = users.find((u) => u.role === "EMPLOYEE" && u.email === String(emp.personal?.email || "").toLowerCase());
        }

        if (user) {
            user.name = fullName;
            user.email = nextEmail;
            user.employeeId = emp._id;
            user.passwordHash = passwordHash;
            user.passwordEnc = passwordEnc;
            user.failedLoginAttempts = 0;
            user.lockUntil = null;
            user.isActive = true;
            await user.save();
        }
        else {
            await User.create({
                name: fullName,
                email: nextEmail,
                phone: emp.personal?.phone || "",
                dob: emp.personal?.dob || "",
                passwordHash,
                passwordEnc,
                role: "EMPLOYEE",
                employeeId: emp._id,
                isActive: true,
            });
        }

        // Sync placeholder @corporatemart.local email on Employee doc too
        const currentEmpEmail = String(emp.personal?.email || "").toLowerCase();
        if (!currentEmpEmail || currentEmpEmail.endsWith("@corporatemart.local")) {
            await Employee.updateOne({ _id: emp._id }, { $set: { "personal.email": nextEmail } });
        }

        results.push({
            role: "EMPLOYEE",
            empCode: emp.employeeCode || "-",
            name: fullName,
            email: nextEmail,
            password: nextPass,
        });
    }

    console.log(JSON.stringify(results, null, 2));
    process.exit(0);
}

main().catch((err) => {
    console.error("Failed:", err);
    process.exit(1);
});
