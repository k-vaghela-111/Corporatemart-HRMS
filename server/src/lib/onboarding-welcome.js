"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.addDaysToDateStr = addDaysToDateStr;
exports.processScheduledOnboardingDispatches = processScheduledOnboardingDispatches;

const db_1 = require("./db");
const utils_1 = require("./utils");
const mail_1 = require("./mail");
const crypto_1 = require("./crypto");
const cache_1 = require("./cache");
const Employee_1 = require("../models/Employee");
const Announcement_1 = require("../models/Announcement");
const { escHtml } = require("./email-template");

let lastDispatchCheckDate = "";
let lastDispatchCheckAt = 0;

function addDaysToDateStr(dateStr, days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ""))) {
        return "";
    }
    const dt = new Date(`${dateStr}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().slice(0, 10);
}

/**
 * Checks employees whose joining date + 5 days has arrived and dispatches
 * their welcome/login email + NEW_JOINER company announcement pop-up once.
 */
async function processScheduledOnboardingDispatches(options = {}) {
    const ist = options.now ? (0, utils_1.getISTDateTime)(options.now) : (0, utils_1.getISTDateTime)();
    const todayStr = options.forceDate || ist.dateStr;
    const nowMs = Date.now();
    if (!options.force && lastDispatchCheckDate === todayStr && nowMs - lastDispatchCheckAt < 300_000) {
        return { triggered: false, reason: "Recently checked", date: todayStr };
    }

    await (0, db_1.connectDB)();
    const dueEmployees = await Employee_1.Employee.find({
        deletedAt: null,
        status: "ACTIVE",
        "onboardingWelcome.scheduledDate": { $ne: "", $lte: todayStr },
        $or: [
            { "onboardingWelcome.emailSent": false },
            { "onboardingWelcome.popupCreated": false },
        ],
    }).lean();

    if (!dueEmployees.length) {
        lastDispatchCheckDate = todayStr;
        lastDispatchCheckAt = nowMs;
        return { triggered: true, date: todayStr, processedCount: 0 };
    }

    const settingsDoc = await (0, cache_1.getCachedSettings)();
    const companyName = settingsDoc?.companyName || "CorporateMart";
    const portalUrl = `${(process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "")}/login`;
    let processedCount = 0;

    for (const emp of dueEmployees) {
        const w = emp.onboardingWelcome || {};
        const dept = w.department || emp.employment?.department || "";
        const desig = w.designation || emp.employment?.designation || "";
        const doj = w.dateOfJoining || emp.employment?.dateOfJoining || "";
        const manager = w.reportingManager || emp.employment?.reportingManager || "HR & Department Lead";

        if (!w.emailSent && emp.personal?.email) {
            const claimedEmail = await Employee_1.Employee.findOneAndUpdate(
                { _id: emp._id, "onboardingWelcome.emailSent": false },
                { $set: { "onboardingWelcome.emailSent": true, "onboardingWelcome.emailSentAt": new Date() } },
                { new: true }
            ).lean();

            if (claimedEmail) {
                let passwordText = "";
                if (w.tempPasswordEnc) {
                    try {
                        passwordText = (0, crypto_1.decryptField)(w.tempPasswordEnc);
                    }
                    catch {
                        passwordText = "";
                    }
                }
                await mail_1.mailService.send({
                    to: emp.personal.email,
                    subject: `Welcome to ${companyName} (${dept} Team) · Employee ID ${emp.employeeCode}`,
                    html: `
          <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;line-height:1.6;">
            <h2 style="color:#0284c7;margin-bottom:8px;">Welcome to ${escHtml(companyName)}, ${escHtml(emp.personal.fullName)}!</h2>
            <p>Congratulations! Your onboarding has been approved and you are now an active member of the <strong>${escHtml(dept)}</strong> team.</p>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:16px 0;">
              <p style="margin:4px 0;"><strong>Employee ID:</strong> ${escHtml(emp.employeeCode)}</p>
              <p style="margin:4px 0;"><strong>Team / Department:</strong> ${escHtml(dept)}</p>
              <p style="margin:4px 0;"><strong>Designation:</strong> ${escHtml(desig)}</p>
              <p style="margin:4px 0;"><strong>Date of Joining:</strong> ${escHtml(doj)}</p>
              <p style="margin:4px 0;"><strong>Reporting Manager:</strong> ${escHtml(manager)}</p>
              <p style="margin:4px 0;"><strong>Work Shift:</strong> 09:30 AM – 06:30 PM (9 hrs · Grace until 09:45 AM; 3 late marks or 3 short-hour days = 1 half day)</p>
            </div>
            <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:16px;margin:16px 0;">
              <p style="margin:0 0 8px 0;font-weight:700;color:#1d4ed8;">Your Employee Self-Service Portal Login</p>
              <p style="margin:4px 0;"><strong>Portal URL:</strong> <a href="${escHtml(portalUrl)}">${escHtml(portalUrl)}</a></p>
              <p style="margin:4px 0;"><strong>Login Email:</strong> ${escHtml(emp.personal.email.toLowerCase())}</p>
              ${passwordText ? `<p style="margin:4px 0;"><strong>Password:</strong> <code>${escHtml(passwordText)}</code></p>` : ""}
              <p style="margin:8px 0 0 0;font-size:12px;color:#475569;">Use the portal to track your attendance, apply for advance leaves, view the holiday calendar, and download salary slips. Please change your password after signing in.</p>
            </div>
          </div>`,
                }).catch((err) => {
                    console.error("Delayed welcome email failed for", emp.employeeCode, err instanceof Error ? err.message : err);
                });
            }
        }

        if (!w.popupCreated) {
            const claimedPopup = await Employee_1.Employee.findOneAndUpdate(
                { _id: emp._id, "onboardingWelcome.popupCreated": false },
                { $set: { "onboardingWelcome.popupCreated": true, "onboardingWelcome.popupCreatedAt": new Date() } },
                { new: true }
            ).lean();

            if (claimedPopup) {
                await Announcement_1.Announcement.create({
                    title: `Welcome ${emp.personal?.fullName || "New Joiner"}!`,
                    message: `${emp.personal?.fullName || "A new member"} has joined ${companyName} in the ${dept} department as ${desig}.`,
                    category: "NEW_JOINER",
                    eventDate: doj || "",
                    targetRoles: ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"],
                    isActive: true,
                    expiresAt: new Date(Date.now() + 3 * 86_400_000),
                    meta: {
                        employeeId: String(emp._id),
                        employeeCode: emp.employeeCode,
                        fullName: emp.personal?.fullName || "",
                        department: dept,
                        designation: desig,
                    },
                    createdByName: "HR Team",
                }).catch(() => null);
            }
        }
        processedCount++;
    }

    lastDispatchCheckDate = todayStr;
    lastDispatchCheckAt = nowMs;
    return { triggered: true, date: todayStr, processedCount };
}
