"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runSeed = runSeed;
require("dotenv/config");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const mongoose_1 = __importDefault(require("mongoose"));
const db_1 = require("../lib/db");
const crypto_1 = require("../lib/crypto");
const storage_1 = require("../lib/storage");
const User_1 = require("../models/User");
const Settings_1 = require("../models/Settings");
const Employee_1 = require("../models/Employee");
const SalaryStructure_1 = require("../models/SalaryStructure");
const Attendance_1 = require("../models/Attendance");
const Holiday_1 = require("../models/Holiday");
const Leave_1 = require("../models/Leave");
const OnboardingSubmission_1 = require("../models/OnboardingSubmission");
const PayrollRun_1 = require("../models/PayrollRun");
const PayrollItem_1 = require("../models/PayrollItem");
const payroll_calc_1 = require("../lib/payroll-calc");
const pdf_1 = require("../lib/pdf");
const Notification_1 = require("../models/Notification");
const AuditLog_1 = require("../models/AuditLog");
const pdfkit_1 = __importDefault(require("pdfkit"));
const SAMPLE_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
function createSampleDocPdf() {
    return new Promise((resolve, reject) => {
        const doc = new pdfkit_1.default({ size: "A4", margin: 50 });
        const chunks = [];
        doc.on("data", (c) => chunks.push(c));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
        doc.font("Helvetica-Bold").fontSize(18).text("CorporateMart — Demo Supporting Document", { align: "left" });
        doc.moveDown(0.5);
        doc.font("Helvetica").fontSize(11).fillColor("#475569").text("Sample KYC / Bank Account Proof (Passbook / Statement) PDF generated for local demo verification.");
        doc.moveDown(1);
        doc.rect(50, 140, 495, 160).strokeColor("#cbd5e1").stroke();
        doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(12).text("Verified Bank Account Proof (Demo)", 70, 165);
        doc.font("Helvetica").fontSize(10).text("Account Holder: Aarav Patel", 70, 195);
        doc.text("Bank Name: HDFC Bank  |  Branch: Indiranagar Main, Bengaluru", 70, 215);
        doc.text("IFSC Code: HDFC0001234  |  A/C (Masked): XXXXXXXXXX1001", 70, 235);
        doc.end();
    });
}
async function runSeed(reset = false) {
    await (0, db_1.connectDB)();
    if (reset) {
        console.log("Resetting database collections...");
        await Promise.all([
            User_1.User.deleteMany({}),
            Settings_1.Settings.deleteMany({}),
            Employee_1.Employee.deleteMany({}),
            SalaryStructure_1.SalaryStructure.deleteMany({}),
            Attendance_1.Attendance.deleteMany({}),
            Attendance_1.AttendanceLock.deleteMany({}),
            Holiday_1.Holiday.deleteMany({}),
            Leave_1.Leave.deleteMany({}),
            OnboardingSubmission_1.OnboardingSubmission.deleteMany({}),
            PayrollRun_1.PayrollRun.deleteMany({}),
            PayrollItem_1.PayrollItem.deleteMany({}),
            Notification_1.Notification.deleteMany({}),
            AuditLog_1.AuditLog.deleteMany({}),
        ]);
    }
    await Settings_1.Settings.findOneAndUpdate({ key: "default" }, {
        $setOnInsert: {
            key: "default",
            companyName: "corporate-mart",
            companyAddress: "Office No. 405, Shivalik Abaise, Near Shivalik Square-01, Anand Nagar, Ahmedabad - 380051",
            companyEmail: "hr@corporate-mart.demo",
            companyPhone: "+91 80 4000 1234",
            weeklyOffDays: [0],
            workingDaysMode: "calendar_days",
            latePenaltyPerMarkPaise: 25000,
            overtimeHourlyRatePaise: 30000,
            workStartTime: "09:30",
            workEndTime: "18:30",
            onboardingEnabled: true,
            onboardingPasscodeEnabled: false,
        },
    }, { upsert: true, new: true });
    const staffUsers = [
        { name: "Vikram Mehta (Admin)", email: "admin@demo.com", pass: "Admin@123", role: "ADMIN" },
        { name: "Priya Sharma (HR)", email: "hr@demo.com", pass: "Hr@123456", role: "HR" },
        { name: "Rajesh Nair (Accounts)", email: "accounts@demo.com", pass: "Accounts@123", role: "ACCOUNTS" },
    ];
    let adminUserId = "";
    for (const u of staffUsers) {
        const existing = await User_1.User.findOne({ email: u.email, deletedAt: null });
        if (!existing) {
            const created = await User_1.User.create({
                name: u.name,
                email: u.email,
                passwordHash: await bcryptjs_1.default.hash(u.pass, 10),
                passwordEnc: (0, crypto_1.encryptField)(u.pass),
                role: u.role,
                isActive: true,
            });
            if (u.role === "ADMIN")
                adminUserId = String(created._id);
        }
        else if (u.role === "ADMIN") {
            adminUserId = String(existing._id);
        }
    }
    const demoPhotoKey = "onboarding/demo-photo.png";
    const demoDocKey = "onboarding/demo-doc.pdf";
    const sampleDocPdf = await createSampleDocPdf();
    await storage_1.storageService.saveBuffer(demoPhotoKey, SAMPLE_PNG, "image/png");
    await storage_1.storageService.saveBuffer(demoDocKey, sampleDocPdf, "application/pdf");
    const existingEmpCount = await Employee_1.Employee.countDocuments({ deletedAt: null });
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;
    if (existingEmpCount === 0) {
        const sampleEmployees = [
            {
                name: "Aarav Patel",
                dept: "Engineering",
                desig: "Senior Software Engineer",
                gross: 95000,
                bank: "HDFC Bank",
                ifsc: "HDFC0001234",
            },
        ];
        const createdEmps = [];
        for (let idx = 0; idx < sampleEmployees.length; idx++) {
            const item = sampleEmployees[idx];
            const num = idx + 1;
            const code = `EMP-${String(num).padStart(4, "0")}`;
            const aadhaar = `45891234${String(1000 + num)}`;
            const pan = `ABCDE${String(1000 + num)}F`;
            const acct = `5010009876${String(1000 + num)}`;
            const email = `emp${String(num).padStart(4, "0")}@demo.com`;
            const phone = `9876543${String(200 + num)}`;
            const emp = await Employee_1.Employee.create({
                employeeCode: code,
                status: "ACTIVE",
                personal: {
                    fullName: item.name,
                    dob: "1996-04-15",
                    gender: "Male",
                    phone,
                    email,
                    emergencyContactName: "Ramesh Patel",
                    emergencyContactRelation: "Father",
                    emergencyContactPhone: "9800000001",
                    currentAddress: "24, 2nd Cross, Indiranagar, Bengaluru, Karnataka 560038",
                    permanentAddress: "24, 2nd Cross, Indiranagar, Bengaluru, Karnataka 560038",
                    profilePhotoKey: demoPhotoKey,
                },
                family: {
                    fatherName: "Ramesh Patel",
                    fatherPhone: "9800000001",
                    motherName: "Sunita Patel",
                    spouseName: "Kavya Patel",
                },
                education: {
                    highestQualification: "B.Tech Computer Science",
                    institution: "NIT Surathkal",
                    passingYear: "2018",
                    percentage: "8.7 CGPA",
                    certificateKey: demoDocKey,
                },
                health: {
                    status: "FIT",
                    description: "Fit and healthy — no chronic diseases or medical concerns.",
                },
                identity: {
                    aadhaarEnc: (0, crypto_1.encryptField)(aadhaar),
                    aadhaarHash: (0, crypto_1.hashField)(aadhaar),
                    aadhaarMasked: (0, crypto_1.maskAadhaar)(aadhaar),
                    aadhaarFrontKey: demoDocKey,
                    aadhaarBackKey: demoDocKey,
                    panEnc: (0, crypto_1.encryptField)(pan),
                    panHash: (0, crypto_1.hashField)(pan),
                    panMasked: (0, crypto_1.maskPan)(pan),
                    panDocKey: demoDocKey,
                },
                bank: {
                    holderName: item.name,
                    bankName: item.bank,
                    accountEnc: (0, crypto_1.encryptField)(acct),
                    accountMasked: (0, crypto_1.maskAccount)(acct),
                    ifsc: item.ifsc,
                    branch: "Indiranagar Main, Bengaluru",
                    chequeKey: demoDocKey,
                },
                documents: {
                    lastSlipKey: demoDocKey,
                    joiningLetterKey: demoDocKey,
                    lastSalary: "78000",
                    experienceLetterKey: demoDocKey,
                    certificateKey: demoDocKey,
                    uan: "101234567890",
                    highestQualification: "B.Tech Computer Science",
                },
                employment: {
                    department: item.dept,
                    designation: item.desig,
                    dateOfJoining: `${prevMonth}-01`,
                    employmentType: "FULL_TIME",
                    reportingManager: "Vikram Mehta",
                },
            });
            const grossP = item.gross * 100;
            const basicP = 4500000;
            const hraP = 2000000;
            const daP = 1000000;
            const incentiveP = 1000000;
            const allowP = grossP - basicP - hraP - daP - incentiveP;
            const pfP = 180000;
            const esiP = item.gross <= 21000 ? Math.round(grossP * 0.0075) : 0;
            const ptP = 20000;
            const tdsP = item.gross >= 70000 ? Math.round(grossP * 0.05) : 0;
            await SalaryStructure_1.SalaryStructure.create({
                employeeId: emp._id,
                effectiveFrom: `${prevMonth}-01`,
                monthlyGrossPaise: grossP,
                basicPaise: basicP,
                hraPaise: hraP,
                daPaise: daP,
                allowancesPaise: allowP,
                incentivePaise: incentiveP,
                pfPaise: pfP,
                esiPaise: esiP,
                ptPaise: ptP,
                tdsPaise: tdsP,
                isActive: true,
            });
            createdEmps.push({ emp, grossP, basicP, hraP, daP, allowP, incentiveP, pfP, esiP, ptP, tdsP });
        }
        const holidayDate = `${currentMonth}-15`;
        await Holiday_1.Holiday.findOneAndUpdate({ date: holidayDate }, { $set: { date: holidayDate, name: "Company Foundation Day", year: now.getFullYear() } }, { upsert: true });
        const daysInCurr = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const attOps = [];
        for (let eIdx = 0; eIdx < createdEmps.length; eIdx++) {
            const { emp } = createdEmps[eIdx];
            const seedUntilDay = Math.min(daysInCurr, Math.max(now.getDate() - 1, 1));
            for (let d = 1; d <= seedUntilDay; d++) {
                const dateStr = `${currentMonth}-${String(d).padStart(2, "0")}`;
                const dow = new Date(now.getFullYear(), now.getMonth(), d).getDay();
                let status = "PRESENT";
                let lateMark = false;
                if (dateStr === holidayDate)
                    status = "HOLIDAY";
                else if (dow === 0)
                    status = "WEEKLY_OFF";
                else if (d === 4)
                    status = "HALF_DAY";
                else if (d === 6)
                    status = "PAID_LEAVE";
                else if (d === 10)
                    status = "WFH";
                if (status === "PRESENT" && d === 7)
                    lateMark = true;
                attOps.push({
                    updateOne: {
                        filter: { employeeId: emp._id, date: dateStr },
                        update: {
                            $set: {
                                month: currentMonth,
                                status,
                                inTime: "",
                                outTime: "",
                                overtimeHours: 0,
                                lateMark,
                            },
                        },
                        upsert: true,
                    },
                });
            }
        }
        if (attOps.length)
            await Attendance_1.Attendance.bulkWrite(attOps);
        await Leave_1.Leave.create([
            {
                employeeId: createdEmps[0].emp._id,
                leaveType: "SICK",
                fromDate: `${currentMonth}-06`,
                toDate: `${currentMonth}-06`,
                days: 1,
                reason: "Routine health checkup",
                status: "APPROVED",
            },
        ]);
        await Notification_1.Notification.create([
            {
                targetRole: "ADMIN",
                title: "Clean Environment Ready (1 Employee Record)",
                message: "Aarav Patel (EMP-0001) seeded with personal salary structure (Basic, HRA, DA, Allowances, Incentive) and attendance data.",
                type: "SUCCESS",
                link: "/dashboard",
            },
            {
                targetRole: "HR",
                title: "Ready for Daily Attendance & Payroll",
                message: "1 active employee record (EMP-0001 Aarav Patel) is ready.",
                type: "INFO",
                link: "/employees",
            },
        ]);
    }
    console.log("Seed completed successfully!");
}
if (require.main === module) {
    const reset = process.argv.includes("--reset");
    runSeed(reset)
        .then(() => mongoose_1.default.disconnect())
        .then(() => process.exit(0))
        .catch((err) => {
        console.error("Seed failed:", err);
        process.exit(1);
    });
}
