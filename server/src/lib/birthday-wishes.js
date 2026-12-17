"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendBirthdayWishToRecipient = sendBirthdayWishToRecipient;
exports.processBirthdayWishes = processBirthdayWishes;
const db_1 = require("./db");
const utils_1 = require("./utils");
const mail_1 = require("./mail");
const whatsapp_1 = require("./whatsapp");
const notify_1 = require("./notify");
const Employee_1 = require("../models/Employee");
const Settings_1 = require("../models/Settings");
const User_1 = require("../models/User");

let lastBirthdayCheckDate = "";
let lastBirthdayCheckAt = 0;

/**
 * Sends a birthday wish Email, WhatsApp message (if phone is present), and personal
 * in-app notification directly to the birthday person ONLY (never alerting other HR/Admin/Accounts users).
 */
async function sendBirthdayWishToRecipient({ fullName, email, phone, userId, subtitle, link }, companyName = "CorporateMart") {
    if (email) {
        await mail_1.mailService.send({
            to: email,
            subject: `Happy Birthday, ${fullName}! Warm Wishes from ${companyName}`,
            html: `
              <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.6;">
                <div style="background:linear-gradient(135deg,#f59e0b,#ec4899,#6366f1);color:#ffffff;padding:26px;border-radius:14px 14px 0 0;text-align:center;">
                  <h1 style="margin:0;font-size:24px;">Happy Birthday, ${fullName}!</h1>
                  <p style="margin:6px 0 0 0;font-size:13px;opacity:0.95;">Warm wishes from the entire ${companyName} family</p>
                </div>
                <div style="background:#ffffff;border:1px solid #e2e8f0;border-top:none;padding:24px;border-radius:0 0 14px 14px;">
                  <p>Dear <strong>${fullName}</strong>${subtitle ? ` (${subtitle})` : ""},</p>
                  <p>Wishing you a joyous birthday filled with good health, happiness, and success in the year ahead! Thank you for being such a valued part of <strong>${companyName}</strong>.</p>
                  <p style="margin-top:18px;font-size:13px;color:#64748b;">With warm birthday wishes,<br/><strong>Team ${companyName}</strong></p>
                </div>
              </div>`,
        });
    }

    if (phone) {
        const waMsg = `Happy Birthday, ${fullName}! Wishing you a wonderful year ahead filled with happiness, good health, and success. — Team ${companyName}`;
        await whatsapp_1.whatsappService.send({
            to: phone,
            recipientRole: "BIRTHDAY_PERSON",
            message: waMsg,
        }).catch(() => null);
    }

    if (userId) {
        await (0, notify_1.createNotification)({
            userId: String(userId),
            title: `Happy Birthday, ${fullName}!`,
            message: `Wishing you a joyful birthday and a wonderful year ahead from ${companyName}!`,
            type: "SUCCESS",
            link: link || "/dashboard",
        });
    }
}

/**
 * Runs at/after 9:00 AM IST daily to wish any Employee, Admin, HR, or Accounts user
 * whose DOB matches today's IST MM-DD (once per year, directly to the birthday person only).
 */
async function processBirthdayWishes(options = {}) {
    const ist = options.now ? (0, utils_1.getISTDateTime)(options.now) : (0, utils_1.getISTDateTime)();
    const targetDate = options.forceDate || ist.dateStr;
    if (!options.ignoreTime && ist.hour < 9) {
        return { triggered: false, reason: "Before 09:00 AM IST", date: targetDate };
    }
    const nowMs = Date.now();
    if (!options.force && lastBirthdayCheckDate === targetDate && nowMs - lastBirthdayCheckAt < 300_000) {
        return { triggered: false, reason: "Recently checked", date: targetDate };
    }

    await (0, db_1.connectDB)();
    const currentYear = Number(targetDate.slice(0, 4));
    const mmdd = targetDate.slice(5, 10);

    const [settings, birthdayEmps, birthdayStaff] = await Promise.all([
        Settings_1.Settings.findOne({ key: "default" }).select("companyName").lean(),
        Employee_1.Employee.find({
            deletedAt: null,
            status: "ACTIVE",
            "personal.dob": { $regex: `-${mmdd}$` },
            birthdayWishSentYear: { $ne: currentYear },
        }).lean(),
        User_1.User.find({
            deletedAt: null,
            isActive: true,
            role: { $in: ["ADMIN", "HR", "ACCOUNTS"] },
            dob: { $regex: `-${mmdd}$` },
            birthdayWishSentYear: { $ne: currentYear },
        }).lean(),
    ]);

    const companyName = settings?.companyName || "CorporateMart";
    let sentCount = 0;

    for (const emp of birthdayEmps) {
        try {
            const empUser = await User_1.User.findOne({
                employeeId: emp._id,
                role: "EMPLOYEE",
                isActive: true,
                deletedAt: null,
            }).select("_id").lean();

            await sendBirthdayWishToRecipient({
                fullName: emp.personal?.fullName || "Team Member",
                email: emp.personal?.email,
                phone: emp.personal?.phone,
                userId: empUser?._id,
                subtitle: `${emp.employeeCode} · ${emp.employment?.department || ""}`,
                link: "/employee",
            }, companyName);

            await Employee_1.Employee.updateOne({ _id: emp._id }, { $set: { birthdayWishSentYear: currentYear } });
            sentCount++;
        }
        catch (err) {
            console.error("Birthday auto-wish failed for employee", emp.employeeCode, err);
        }
    }

    for (const staff of birthdayStaff) {
        try {
            await sendBirthdayWishToRecipient({
                fullName: staff.name,
                email: staff.email,
                phone: staff.phone,
                userId: staff._id,
                subtitle: staff.role,
                link: "/dashboard",
            }, companyName);

            await User_1.User.updateOne({ _id: staff._id }, { $set: { birthdayWishSentYear: currentYear } });
            sentCount++;
        }
        catch (err) {
            console.error("Birthday auto-wish failed for staff user", staff.email, err);
        }
    }

    lastBirthdayCheckDate = targetDate;
    lastBirthdayCheckAt = nowMs;
    return {
        triggered: true,
        date: targetDate,
        matchedCount: birthdayEmps.length + birthdayStaff.length,
        sentCount,
    };
}
