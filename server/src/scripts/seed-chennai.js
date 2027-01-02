"use strict";
const path_1 = require("path");
const dotenv_1 = require("dotenv");
dotenv_1.config({ path: path_1.resolve(__dirname, "../../.env") });

const mongoose_1 = require("mongoose");
const db_1 = require("../lib/db");
const utils_1 = require("../lib/utils");
const Employee_1 = require("../models/Employee");

const CHENNAI_EMPLOYEES = [
    {
        fullName: "M. MAHALAKSHMI",
        phone: "8870174753",
        email: "advocatemahalakshmi1@gmail.com",
    },
    {
        fullName: "Justin J",
        phone: "9360352806",
        email: "justinjohnbosco14@gmail.com",
    },
    {
        fullName: "G.Gokul krishnan",
        phone: "9751108444",
        email: "gokulkrish102@gmail.com",
    },
    {
        fullName: "Amarnath C",
        phone: "9489051500",
        email: "amarmechatron@gmail.com",
    },
    {
        fullName: "Deepak Raja",
        phone: "8639947405",
        email: "manirajacnr@gmail.com",
    },
    {
        fullName: "Raguram Kumar",
        phone: "9342278196",
        email: "kumarraguram44@gmail.com",
    },
    {
        fullName: "surya kumar P",
        phone: "9361773160",
        email: "suryakumarp75@gmail.com",
    },
];

async function getNextEmpNumber() {
    const existing = await Employee_1.Employee.find({}, { employeeCode: 1 }).lean();
    let maxNum = 0;
    for (const row of existing) {
        const m = /^EMP-(\d+)$/i.exec(String(row.employeeCode || "").trim());
        if (m) {
            const n = Number.parseInt(m[1], 10);
            if (Number.isFinite(n) && n > maxNum) {
                maxNum = n;
            }
        }
    }
    return maxNum + 1;
}

async function seedChennaiEmployees() {
    await (0, db_1.connectDB)();
    const today = (0, utils_1.getTodayDate)();
    let nextNum = await getNextEmpNumber();
    let created = 0;
    let updated = 0;
    const summary = [];

    for (const item of CHENNAI_EMPLOYEES) {
        const email = item.email.trim().toLowerCase();
        const phone = item.phone.trim();
        const fullName = item.fullName.trim();

        const existing = await Employee_1.Employee.findOne({
            "personal.email": email,
            deletedAt: null,
        });

        if (existing) {
            existing.branch = "CHENNAI";
            existing.status = "ACTIVE";
            existing.employment.workMode = "WFH";
            existing.personal.fullName = fullName;
            existing.personal.phone = phone;
            existing.personal.email = email;
            await existing.save();
            updated++;
            summary.push({ action: "updated", employeeCode: existing.employeeCode, fullName });
        }
        else {
            let employeeCode = `EMP-${String(nextNum).padStart(4, "0")}`;
            while (await Employee_1.Employee.exists({ employeeCode })) {
                nextNum++;
                employeeCode = `EMP-${String(nextNum).padStart(4, "0")}`;
            }
            nextNum++;
            await Employee_1.Employee.create({
                employeeCode,
                branch: "CHENNAI",
                status: "ACTIVE",
                personal: {
                    fullName,
                    dob: "TBD",
                    gender: "Other",
                    phone,
                    email,
                },
                bank: {
                    holderName: fullName,
                    bankName: "Pending",
                    accountEnc: "PENDING",
                    accountMasked: "XXXX",
                    ifsc: "PENDING",
                    branch: "Chennai",
                },
                employment: {
                    department: "General",
                    designation: "Team Member",
                    dateOfJoining: today,
                    employmentType: "FULL_TIME",
                    workMode: "WFH",
                },
            });
            created++;
            summary.push({ action: "created", employeeCode, fullName });
        }
    }

    return { created, updated, total: CHENNAI_EMPLOYEES.length, summary };
}

if (require.main === module) {
    seedChennaiEmployees()
        .then((res) => {
            console.log(`Chennai seed complete: ${res.created} created, ${res.updated} updated (total ${res.total}).`);
            for (const row of res.summary) {
                console.log(`  [${row.action}] ${row.employeeCode} - ${row.fullName}`);
            }
        })
        .catch((err) => {
            console.error("Chennai seed failed:", err?.message || err);
            process.exitCode = 1;
        })
        .finally(async () => {
            await mongoose_1.disconnect().catch(() => null);
        });
}

module.exports = { seedChennaiEmployees, CHENNAI_EMPLOYEES };
