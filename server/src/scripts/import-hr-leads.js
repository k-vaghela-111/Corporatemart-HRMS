"use strict";
const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");
const XLSX = require("xlsx");
const mongoose = require("mongoose");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });
if (!process.env.MONGODB_URI && fs.existsSync(path.resolve(__dirname, "../../../.env.local"))) {
    dotenv.config({ path: path.resolve(__dirname, "../../../.env.local") });
}

const { HiringLead } = require("../models/HiringLead");

function parseArgs(argv) {
    const args = { file: "", apply: false, dryRun: true };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === "--file" && argv[i + 1]) {
            args.file = argv[++i];
        }
        else if (argv[i] === "--apply") {
            args.apply = true;
            args.dryRun = false;
        }
        else if (argv[i] === "--dry-run") {
            args.dryRun = true;
            args.apply = false;
        }
    }
    return args;
}

function cleanStr(val, maxLen = 0) {
    const s = String(val ?? "")
        .replace(/\u00a0/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    if (!maxLen || s.length <= maxLen)
        return s;
    return s.slice(0, maxLen).trim();
}

function cleanPhone(val) {
    return cleanStr(val, 30);
}

function cleanEmail(val) {
    const s = cleanStr(val, 160).toLowerCase();
    if (!s || s === "not available" || s === "nr")
        return "";
    // Skip clearly non-email remarks stored in email column
    if (!s.includes("@") && s.length > 0)
        return "";
    return s;
}

function normalizeDateObj(val) {
    if (val instanceof Date && !isNaN(val.getTime())) {
        const y = val.getFullYear();
        if (y >= 2020 && y <= 2035)
            return val;
    }
    if (typeof val === "number" && val > 40000 && val < 60000) {
        // Pure Excel serial date -> UTC calendar day (floor with tiny epsilon for float precision)
        const wholeDays = Math.floor(val + 1e-6);
        const epoch = Date.UTC(1899, 11, 30);
        const d = new Date(epoch + wholeDays * 86400000);
        if (!isNaN(d.getTime()))
            return d;
    }
    const s = cleanStr(val);
    if (!s)
        return null;
    // Match DD-MMM-YY or DD-MMM-YYYY
    const m1 = s.match(/^(\d{1,2})[-/\s]([A-Za-z]{3,9})[-/\s](\d{2,4})$/);
    if (m1) {
        const d = new Date(`${m1[1]} ${m1[2]} ${m1[3].length === 2 ? "20" + m1[3] : m1[3]} 00:00:00Z`);
        if (!isNaN(d.getTime()))
            return d;
    }
    // Match M/D/YYYY or D/M/YYYY
    const m2 = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
    if (m2) {
        const y = Number(m2[3].length === 2 ? "20" + m2[3] : m2[3]);
        const p1 = Number(m2[1]);
        const p2 = Number(m2[2]);
        if (y >= 2020 && y <= 2035) {
            const month = p1 > 12 ? p2 : p1;
            const day = p1 > 12 ? p1 : p2;
            const d = new Date(Date.UTC(y, month - 1, day));
            if (!isNaN(d.getTime()))
                return d;
        }
    }
    const d = new Date(s);
    if (!isNaN(d.getTime()) && d.getFullYear() >= 2020 && d.getFullYear() <= 2035)
        return d;
    return null;
}

function toIsoDate(val) {
    const d = normalizeDateObj(val);
    if (!d)
        return "";
    return d.toISOString().slice(0, 10);
}

function formatRemarkVal(val) {
    if (typeof val === "number" && val > 40000 && val < 60000) {
        return toIsoDate(val);
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
        if (val.getFullYear() >= 2020 && val.getFullYear() <= 2035) {
            return toIsoDate(val);
        }
        return "";
    }
    const s = cleanStr(val);
    if (s === "`" || s === "-")
        return "";
    return s;
}

function normalizeRole(raw) {
    const val = cleanStr(raw, 80);
    if (!val || /^not available$/i.test(val) || /^experienced$/i.test(val) || /^fresher$/i.test(val))
        return "";
    const upper = val.toUpperCase();
    if (["BDE", "BDM", "CDM", "RSM", "BM", "CS", "HR", "ADMIN"].includes(upper))
        return upper;
    if (/^operation(s)?$/i.test(val))
        return "OPERATION";
    return val;
}

function classifyMasterStatuses(remarks1, remarks2, extraRemark) {
    const r1 = String(remarks1 || "").toUpperCase();
    const r2 = String(remarks2 || "").toUpperCase();
    const ex = String(extraRemark || "").toUpperCase();
    const combinedR2 = `${r2} ${ex}`.trim();
    const all = `${r1} ${r2} ${ex}`.trim();

    let finalStatus = "PENDING";
    let callStatus = "PENDING";

    if (/\bSELECTED\b/.test(combinedR2) || /\bSELECTED\b/.test(r1)) {
        finalStatus = "SELECTED";
        callStatus = "INTERVIEW_SCHEDULED";
    }
    else if (/\bREJECT/.test(combinedR2) || /^REJECTED\b/.test(r1)) {
        finalStatus = "REJECTED";
    }
    else if (/\bHOLD\b/.test(combinedR2)) {
        finalStatus = "HOLD";
    }

    if (finalStatus === "PENDING") {
        if (/NOT\s*INTEREST|NOT\s*INTREST|DON'?T\s*CALL|DO\s*NOT\s*CALL|NOT\s*LOOKING|WRONG\s*NUMBER|WORONG\s*NUMBER|GOT\s*(THE|ANOTHER)\s*JOB|JOINED\s*ANOTHER|BY\s*MISTAKE/.test(all)) {
            callStatus = "NOT_INTERESTED";
            if (/NOT\s*INTEREST|NOT\s*INTREST/.test(all)) {
                finalStatus = "NOT_INTERESTED";
            }
        }
        else if (/\bNR\b|NO\s*SHOW|DID\s*NOT\s*TAKE|DIDN'?T\s*TAKE|DNT\s*TAKE|CALL\s*CUT|SWITCH\s*OFF|RINGING|BUSY|OUT\s*OF\s*SERVICE|NOT\s*IN\s*SERVICE|INCOMING\s*CALL/.test(all)) {
            callStatus = "NOT_PICKUP";
        }
        else if (/\bCONFIRM\b|\bDONE\b|INTERVIEW|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{4}-\d{2}-\d{2}/.test(all)) {
            callStatus = "INTERVIEW_SCHEDULED";
        }
        else if (/SHARE\s*(COMPANY\s*)?DETAIL|SHARE\s*JD|UPDATE\s*ME|CALL\s*(ME\s*)?BACK|SEND\s*DETAIL|SENT\s*DETAIL/.test(all)) {
            callStatus = "INTERESTED";
        }
    }

    return { callStatus, finalStatus };
}

function extractMasterRow(r, rowNum) {
    const k10 = cleanStr(r[10]);
    const k11 = cleanStr(r[11]);
    const k16 = cleanStr(r[16]);

    let city = "";
    let experience = "";
    let interestedRole = "";
    let extraRemark = "";

    const jobTitleRe = /executive|sales|bde|bdm|intern|developer|manager|analyst|hr|back office|counsellor/i;

    if (k10 === "Experienced") {
        // Extended Apna DB export layout
        city = cleanStr(r[16], 120);
        const area = cleanStr(r[17]);
        if (area && area !== "Not Available")
            city = cleanStr(city ? `${city} - ${area}` : area, 120);
        experience = cleanStr(r[10], 200);
        const curRole = cleanStr(r[12]);
        const curComp = cleanStr(r[13]);
        if (curRole) {
            experience = cleanStr([experience, curRole, curComp].filter(Boolean).join(" · "), 200);
        }
        interestedRole = normalizeRole(r[12]);
    }
    else if (k10 === "Fresher") {
        // Fresher Apna DB export layout
        city = cleanStr(r[16], 120);
        experience = "Fresher";
    }
    else if (k10 && jobTitleRe.test(k10)) {
        // Standard header layout (Apna)
        interestedRole = normalizeRole(k10);
        const candCity = cleanStr(r[17]);
        const jobCity = cleanStr(r[11]);
        city = cleanStr(candCity && candCity !== "Not Available" ? candCity : jobCity, 120);
        const exp = cleanStr(r[22]);
        const curRole = cleanStr(r[23]);
        if (exp && exp !== "Not Available") {
            experience = cleanStr(curRole && curRole !== "Not Available" ? `${exp} (${curRole})` : exp, 200);
        }
        else if (curRole && curRole !== "Not Available") {
            experience = cleanStr(curRole, 200);
        }
    }
    else if (!k10 && k11 && jobTitleRe.test(k11)) {
        // Shifted +1 layout (rows 646-653)
        interestedRole = normalizeRole(k11);
        const candCity = cleanStr(r[18]);
        const jobCity = cleanStr(r[12]);
        city = cleanStr(candCity && candCity !== "Not Available" ? candCity : jobCity, 120);
        const exp = cleanStr(r[23]);
        if (exp && exp !== "Not Available")
            experience = cleanStr(exp, 200);
    }
    else if (!k10 && !k11 && k16 && jobTitleRe.test(k16)) {
        // Shifted +6 layout (rows 1066-1080)
        interestedRole = normalizeRole(k16);
        const candCity = cleanStr(r[23]);
        const jobCity = cleanStr(r[17]);
        city = cleanStr(candCity && candCity !== "Not Available" ? candCity : jobCity, 120);
        const exp = cleanStr(r[28]);
        if (exp && exp !== "Not Available")
            experience = cleanStr(exp, 200);
    }
    else if (/^(SELECTED|REJECTED|HOLD|NR|NO SHOW)$/i.test(k10)) {
        extraRemark = k10;
    }

    const phone = cleanPhone(r[5]);
    let name = cleanStr(r[4], 160);
    if (!name) {
        name = phone ? `Unknown (${phone})` : `Master Row ${rowNum}`;
    }

    const rawEmailCol = cleanStr(r[6]);
    const email = cleanEmail(rawEmailCol);
    const nonEmailNote = rawEmailCol && !email && !/^not available$/i.test(rawEmailCol) ? rawEmailCol : "";

    const r1 = formatRemarkVal(r[7]);
    const r2 = formatRemarkVal(r[8]);
    const r3 = formatRemarkVal(r[9]);
    const remarksParts = [r1, r2, r3, extraRemark, nonEmailNote].filter(Boolean);
    const remarks = cleanStr(remarksParts.join(" | "), 1000);

    const { callStatus, finalStatus } = classifyMasterStatuses(r1, `${r2} ${r3}`, extraRemark);
    const source = cleanStr(r[3] || "MASTER DATA", 120);
    const rowDate = normalizeDateObj(r[1]) || new Date("2026-04-15T06:30:00Z");

    // Extract interviewDate if col H itself is a date/serial
    let interviewDate = "";
    if (typeof r[7] === "number" && r[7] > 40000 && r[7] < 60000) {
        interviewDate = toIsoDate(r[7]);
    }
    else if (r[7] instanceof Date && !isNaN(r[7].getTime()) && r[7].getFullYear() >= 2020) {
        interviewDate = toIsoDate(r[7]);
    }

    return {
        sourceRowKey: `MASTER_DATA:${rowNum}`,
        leadType: "MASTER_DATA",
        name,
        phone,
        email,
        city: city === "Not Available" ? "" : city,
        experience,
        source,
        interestedRole,
        department: "",
        callStatus,
        finalStatus,
        interviewDate,
        interviewTime: "",
        selectionDate: "",
        dateOfJoining: "",
        offerSalaryFix: "",
        offerVariable: "",
        candidateOutcome: "",
        offerStatus: "NOT_SENT",
        remarks,
        createdAt: rowDate,
        updatedAt: rowDate,
        deletedAt: null,
    };
}

function extractSelectedRow(r, rowNum) {
    const name = cleanStr(r[1], 160);
    if (!name)
        return null;

    const interestedRole = normalizeRole(r[2]);
    const department = cleanStr(r[3], 80);
    const phone = cleanPhone(r[4]);
    const email = cleanEmail(r[5]);

    const interviewDate = toIsoDate(r[6]);
    const selectionDate = toIsoDate(r[7]);
    const dateOfJoining = toIsoDate(r[8]);

    let rawFix = cleanStr(r[9], 40);
    if (/^0?\.\d+$/.test(rawFix)) {
        const pct = Math.round(Number(rawFix) * 10000) / 100;
        rawFix = `${pct}%`;
    }
    const rawVar = cleanStr(r[10], 40);
    const offerSalaryFix = rawFix && !/^na$/i.test(rawFix) ? rawFix : rawFix;
    const offerVariable = rawVar && !/^na$/i.test(rawVar) ? rawVar : "";

    const basicNum = /^\d+(\.\d+)?$/.test(rawFix) ? Math.round(Number(rawFix)) : 0;
    const varNum = /^\d+(\.\d+)?$/.test(rawVar) ? Math.round(Number(rawVar)) : 0;

    const apptLetter = cleanStr(r[12]);
    const offerLetter = cleanStr(r[13]);
    const gform = cleanStr(r[14]);
    const docs = cleanStr(r[15]);
    const candidateOutcome = cleanStr(r[16], 80).toUpperCase();

    const offerStatus = /^sent$/i.test(apptLetter) || /^sent$/i.test(offerLetter) ? "SENT" : "NOT_SENT";

    const notes = [];
    if (candidateOutcome)
        notes.push(`Outcome: ${candidateOutcome}`);
    if (apptLetter && !/^sent$/i.test(apptLetter))
        notes.push(`Appointment Letter: ${apptLetter}`);
    if (gform)
        notes.push(`G-Form: ${gform}`);
    if (docs)
        notes.push(`Documents: ${docs}`);
    if (offerSalaryFix)
        notes.push(`Offer Fix: ${offerSalaryFix}${offerVariable ? `, Var: ${offerVariable}` : ""}`);
    if (r[6] && !interviewDate)
        notes.push(`Interview: ${cleanStr(r[6])}`);
    if (r[7] && !selectionDate)
        notes.push(`Selection: ${cleanStr(r[7])}`);
    const remarks = cleanStr(notes.join(" | "), 1000);

    const rowDate = normalizeDateObj(r[7]) || normalizeDateObj(r[6]) || normalizeDateObj(r[8]) || new Date("2026-04-17T06:30:00Z");

    return {
        sourceRowKey: `SELECTED_CANDIDATE:${rowNum}`,
        leadType: "SELECTED_CANDIDATE",
        name,
        phone,
        email,
        city: "",
        experience: department ? `${department}${interestedRole ? ` · ${interestedRole}` : ""}` : "",
        source: "SELECTED CANDIDATE",
        interestedRole,
        department,
        callStatus: "INTERVIEW_SCHEDULED",
        finalStatus: "SELECTED",
        interviewDate,
        interviewTime: "",
        selectionDate,
        dateOfJoining,
        offerSalaryFix,
        offerVariable,
        candidateOutcome,
        joiningSalary: {
            basicMonthly: basicNum,
            hraMonthly: 0,
            variableMonthly: varNum,
            otherAllowanceMonthly: 0,
            ptMonthly: 0,
        },
        offerStatus,
        remarks,
        createdAt: rowDate,
        updatedAt: rowDate,
        deletedAt: null,
    };
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    if (!args.file) {
        console.error("Usage: node src/scripts/import-hr-leads.js --file <path.xlsx> [--dry-run | --apply]");
        process.exit(1);
    }

    const wb = XLSX.readFile(args.file, { cellDates: false });
    const masterSheetName = wb.SheetNames.find((n) => n.trim().toUpperCase() === "MASTER DATA");
    const selectedSheetName = wb.SheetNames.find((n) => n.trim().toUpperCase() === "SELECTED CANDIDATE");

    if (!masterSheetName || !selectedSheetName) {
        throw new Error(`Required sheets not found. Found: ${wb.SheetNames.join(", ")}`);
    }

    console.log(`Reading ONLY sheets: ${JSON.stringify(masterSheetName)} and ${JSON.stringify(selectedSheetName)}`);

    const masterRows = XLSX.utils.sheet_to_json(wb.Sheets[masterSheetName], { header: 1, defval: "" });
    const selectedRows = XLSX.utils.sheet_to_json(wb.Sheets[selectedSheetName], { header: 1, defval: "" });

    const masterDocs = [];
    for (let i = 1; i < masterRows.length; i++) {
        const r = masterRows[i];
        if (!r.some((c) => String(c ?? "").trim() !== ""))
            continue;
        masterDocs.push(extractMasterRow(r, i + 1));
    }

    const selectedDocs = [];
    for (let i = 1; i < selectedRows.length; i++) {
        const r = selectedRows[i];
        if (!r.some((c) => String(c ?? "").trim() !== ""))
            continue;
        const doc = extractSelectedRow(r, i + 1);
        if (doc)
            selectedDocs.push(doc);
    }

    const allDocs = [...masterDocs, ...selectedDocs];

    // Summary stats & field length validation
    const callBreakdown = {};
    const finalBreakdown = {};
    const outcomeBreakdown = {};
    const maxLengths = {};
    for (const d of allDocs) {
        callBreakdown[d.callStatus] = (callBreakdown[d.callStatus] || 0) + 1;
        finalBreakdown[d.finalStatus] = (finalBreakdown[d.finalStatus] || 0) + 1;
        if (d.leadType === "SELECTED_CANDIDATE") {
            outcomeBreakdown[d.candidateOutcome || "(blank)"] = (outcomeBreakdown[d.candidateOutcome || "(blank)"] || 0) + 1;
        }
        for (const k of ["name", "phone", "email", "city", "experience", "source", "interestedRole", "department", "remarks", "offerSalaryFix"]) {
            const len = String(d[k] || "").length;
            if (len > (maxLengths[k] || 0))
                maxLengths[k] = len;
        }
    }

    console.log("\nParsed summary:", {
        masterData: masterDocs.length,
        selectedCandidate: selectedDocs.length,
        total: allDocs.length,
        callBreakdown,
        finalBreakdown,
        outcomeBreakdown,
        maxLengths,
    });
    console.log("Sample MASTER_DATA (first & last):", masterDocs[0], masterDocs[masterDocs.length - 1]);
    console.log("Sample SELECTED_CANDIDATE (first & last):", selectedDocs[0], selectedDocs[selectedDocs.length - 1]);

    if (args.dryRun) {
        console.log("\nDRY RUN complete. No records were written to MongoDB. Re-run with --apply to import.");
        return;
    }

    const uri = process.env.MONGODB_URI;
    if (!uri) {
        throw new Error("MONGODB_URI is not configured");
    }

    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    await HiringLead.ensureIndexes();
    const col = HiringLead.collection;

    const ops = allDocs.map((doc) => ({
        updateOne: {
            filter: { sourceRowKey: doc.sourceRowKey },
            update: { $set: doc },
            upsert: true,
        },
    }));

    const BATCH = 500;
    let totalUpserted = 0;
    let totalModified = 0;
    let totalMatched = 0;

    for (let i = 0; i < ops.length; i += BATCH) {
        const slice = ops.slice(i, i + BATCH);
        const res = await col.bulkWrite(slice, { ordered: false });
        totalUpserted += res.upsertedCount || 0;
        totalModified += res.modifiedCount || 0;
        totalMatched += res.matchedCount || 0;
        console.log(`Batch ${Math.floor(i / BATCH) + 1}/${Math.ceil(ops.length / BATCH)}: upserted=${res.upsertedCount}, matched=${res.matchedCount}, modified=${res.modifiedCount}`);
    }

    const dbMaster = await col.countDocuments({ deletedAt: null, leadType: "MASTER_DATA" });
    const dbSelected = await col.countDocuments({ deletedAt: null, leadType: "SELECTED_CANDIDATE" });
    const dbAll = await col.countDocuments({ deletedAt: null });

    console.log("\nIMPORT COMPLETE:", {
        totalUpserted,
        totalMatched,
        totalModified,
        dbCounts: { all: dbAll, masterData: dbMaster, selectedCandidate: dbSelected },
    });

    await mongoose.disconnect();
}

main().catch((err) => {
    console.error("IMPORT FAILED:", err);
    process.exit(1);
});
