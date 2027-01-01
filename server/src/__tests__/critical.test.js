import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { calculateEmployeePayroll } = require("../lib/payroll-calc.js");
const {
    isValidObjectId,
    escapeRegex,
    sanitizeFilename,
    assertProductionSecret,
} = require("../lib/route-utils.js");
const { encryptField, decryptField, hashField, maskAadhaar, maskPan } = require("../lib/crypto.js");
const { validateFileMagicBytes, validateFileMeta, storageService } = require("../lib/storage.js");
const { signAuthToken, verifyAuthToken } = require("../lib/auth.js");
const { approveOnboardingSchema, onboardingSubmitSchema, loginSchema } = require("../lib/validators.js");
const { addDaysToDateStr } = require("../lib/onboarding-welcome.js");
const { getDepartmentBank, pickRandom10QuestionIds, getPublicQuestionsByIds, gradeAptitudeAnswers } = require("../lib/aptitude-bank.js");
const { mapPagarGuruLog } = require("../lib/pagarguru.js");
const { normalizeBranch, getRequestBranch, branchMatch, mergeBranchFilter } = require("../lib/branch.js");

describe("Payroll calculation engine", () => {
    const baseInput = {
        month: "2026-11",
        dateOfJoining: "2026-01-01",
        monthlyGrossPaise: 3000000, // Rs 30,000
        basicPaise: 1500000,
        hraPaise: 900000,
        variablePaise: 0,
        allowancesPaise: 600000,
        incentivePaise: 0,
        weeklyIncentivePaise: 0,
        pfPaise: 180000,
        esiPaise: 0,
        ptPaise: 20000,
        tdsPaise: 0,
        workingDaysMode: "calendar_days",
        weeklyOffDays: [0],
        holidayDates: [],
        latePenaltyPerMarkPaise: 25000,
        overtimeHourlyRatePaise: 0,
        attendanceRecords: [],
        asOfDate: "2026-11-30",
    };

    it("pays full 30-day month with no absences", () => {
        const res = calculateEmployeePayroll(baseInput);
        expect(res.payableDays).toBe(30);
        expect(res.grossEarnedPaise).toBe(3000000);
        expect(res.netPayPaise).toBe(2800000);
    });

    it("prorates mid-month joiner joining on 16th accurately", () => {
        const res = calculateEmployeePayroll({
            ...baseInput,
            dateOfJoining: "2026-11-16",
        });
        expect(res.absentDays).toBe(15);
        expect(res.payableDays).toBe(15);
        expect(res.grossEarnedPaise).toBe(1500000);
    });

    it("deducts exact missing day in February on early exit (Feb 27 exit = 1 day missed)", () => {
        const res = calculateEmployeePayroll({
            ...baseInput,
            month: "2026-02",
            asOfDate: "2026-02-28",
            lastWorkingDay: "2026-02-27",
        });
        expect(res.totalDaysInMonth).toBe(28);
        expect(res.payableDays).toBe(29);
    });

    it("pays 0 days when employee is absent/unpaid for every single day of February", () => {
        const febAbsences = Array.from({ length: 28 }, (_, idx) => ({
            date: `2026-02-${String(idx + 1).padStart(2, "0")}`,
            status: "ABSENT",
            overtimeHours: 0,
            lateMark: false,
        }));
        const res = calculateEmployeePayroll({
            ...baseInput,
            month: "2026-02",
            asOfDate: "2026-02-28",
            attendanceRecords: febAbsences,
        });
        expect(res.payableDays).toBe(0);
        expect(res.grossEarnedPaise).toBe(0);
        expect(res.netPayPaise).toBe(0);
    });

    it("deducts half-days and applies 3-late-mark half-day rule deterministically", () => {
        const res = calculateEmployeePayroll({
            ...baseInput,
            attendanceRecords: [
                { date: "2026-11-02", status: "HALF_DAY", lateMark: true, overtimeHours: 0 },
                { date: "2026-11-03", status: "ABSENT", lateMark: false, overtimeHours: 0 },
                { date: "2026-11-04", status: "PRESENT", lateMark: true, overtimeHours: 0 },
                { date: "2026-11-05", status: "PRESENT", lateMark: true, overtimeHours: 0 },
                { date: "2026-11-06", status: "PRESENT", lateMark: true, overtimeHours: 0 },
            ],
        });
        expect(res.lateMarks).toBe(3);
        expect(res.latePenaltyHalfDays).toBe(1);
        expect(res.penaltyHalfDays).toBe(1);
        expect(res.payableDays).toBe(28);
        expect(res.latePenaltyPaise).toBe(0);
    });
});

describe("Security helpers & input sanitization", () => {
    const prevEnv = process.env.NODE_ENV;

    beforeEach(() => {
        process.env.NODE_ENV = "test";
    });
    afterEach(() => {
        process.env.NODE_ENV = prevEnv;
    });

    it("validates MongoDB ObjectIds accurately", () => {
        expect(isValidObjectId("6b24cdca9262632e0080120d")).toBe(true);
        expect(isValidObjectId("not-an-id")).toBe(false);
        expect(isValidObjectId("")).toBe(false);
    });

    it("escapes regex metacharacters cleanly", () => {
        expect(escapeRegex("john.doe+(hr)?*[test]")).toBe("john\\.doe\\+\\(hr\\)\\?\\*\\[test\\]");
    });

    it("sanitizes filenames for Content-Disposition headers", () => {
        expect(sanitizeFilename('bad"\r\n/file;name.pdf')).toBe("bad_file_name.pdf");
    });

    it("enforces configured secrets only in production", () => {
        expect(() => assertProductionSecret("JWT_SECRET", "", 16)).not.toThrow();
        process.env.NODE_ENV = "production";
        expect(() => assertProductionSecret("JWT_SECRET", "", 16)).toThrow();
        expect(() => assertProductionSecret("JWT_SECRET", "short", 16)).toThrow();
        expect(() => assertProductionSecret("JWT_SECRET", "a-very-secure-production-secret-value", 16)).not.toThrow();
    });

    it("encrypts/decrypts PII and masks Aadhaar/PAN accurately", () => {
        const cipher = encryptField("123456789012");
        expect(cipher).not.toContain("123456789012");
        expect(decryptField(cipher)).toBe("123456789012");
        expect(hashField("abcde1234f")).toBe(hashField(" ABCDE1234F "));
        expect(maskAadhaar("123456789012")).toBe("XXXX-XXXX-9012");
        expect(maskPan("ABCDE1234F")).toBe("ABXXXX234F");
    });

    it("rejects mismatched magic bytes disguised with allowed MIME type", () => {
        const fakeHtml = Buffer.from("<script>alert(1)</script>");
        expect(() => validateFileMagicBytes(fakeHtml, "image/png")).toThrow();
        expect(() => validateFileMagicBytes(fakeHtml, "application/pdf")).toThrow();
        expect(() => validateFileMagicBytes(Buffer.from("%PDF-1.7\n"), "application/pdf")).not.toThrow();
        expect(() => validateFileMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), "image/png")).not.toThrow();
        expect(() => validateFileMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).not.toThrow();
        expect(() => validateFileMeta("text/html", 100)).toThrow();
    });

    it("signs and verifies JWT payloads and rejects invalid roles", () => {
        const token = signAuthToken({ userId: "u1", email: "hr@demo.com", name: "HR", role: "HR" });
        const verified = verifyAuthToken(token);
        expect(verified?.userId).toBe("u1");
        expect(verified?.role).toBe("HR");
        expect(verifyAuthToken("invalid.jwt.token")).toBeNull();
    });

    it("validates login & onboarding review schemas", () => {
        expect(loginSchema.safeParse({ email: "bad", password: "123" }).success).toBe(false);
        expect(approveOnboardingSchema.safeParse({ action: "APPROVE" }).success).toBe(true);
        expect(approveOnboardingSchema.safeParse({ action: "INVALID" }).success).toBe(false);
    });

    it("allows onboarding submission without PAN while still validating PAN format when provided", () => {
        const baseSubmission = {
            personal: {
                fullName: "Test Candidate",
                dob: "1995-05-10",
                gender: "Male",
                phone: "9876543210",
                email: "candidate@example.com",
                emergencyContactName: "Parent Name",
                emergencyContactRelation: "Father",
                emergencyContactPhone: "9876543211",
                currentAddress: "123 Main Street, Ahmedabad",
                permanentAddress: "123 Main Street, Ahmedabad",
            },
            family: {
                fatherName: "Parent Name",
                fatherPhone: "9876543211",
                motherName: "Mother Name",
            },
            education: {
                highestQualification: "B.Tech",
                institution: "Test University",
            },
            identity: {
                aadhaarNumber: "123456789012",
                aadhaarFrontKey: "onboarding/aadhaar.pdf",
                panNumber: "",
                panDocKey: "",
            },
            bank: {
                holderName: "Test Candidate",
                bankName: "HDFC Bank",
                accountNumber: "123456789012",
                confirmAccountNumber: "123456789012",
                ifsc: "HDFC0001234",
                branch: "Navrangpura",
                chequeKey: "onboarding/bank.pdf",
            },
            previousEmployment: {},
            health: { status: "FIT" },
            declarationAccepted: true,
        };
        const emptyPan = onboardingSubmitSchema.safeParse(baseSubmission);
        expect(emptyPan.success).toBe(true);
        expect(emptyPan.data.identity.panNumber).toBe("");
        expect(emptyPan.data.identity.panDocKey).toBe("");

        const omittedPan = onboardingSubmitSchema.safeParse({
            ...baseSubmission,
            identity: {
                aadhaarNumber: "123456789012",
                aadhaarFrontKey: "onboarding/aadhaar.pdf",
            },
        });
        expect(omittedPan.success).toBe(true);
        expect(omittedPan.data.identity.panNumber).toBe("");
        expect(omittedPan.data.identity.panDocKey).toBe("");

        const validPan = onboardingSubmitSchema.safeParse({
            ...baseSubmission,
            identity: {
                ...baseSubmission.identity,
                panNumber: " abcde1234f ",
                panDocKey: "onboarding/pan.pdf",
            },
        });
        expect(validPan.success).toBe(true);
        expect(validPan.data.identity.panNumber).toBe("ABCDE1234F");

        const invalidPan = onboardingSubmitSchema.safeParse({
            ...baseSubmission,
            identity: {
                ...baseSubmission.identity,
                panNumber: "INVALID123",
            },
        });
        expect(invalidPan.success).toBe(false);
    });

    it("computes 5-day onboarding welcome schedule accurately across month boundaries", () => {
        expect(addDaysToDateStr("2026-12-19", 5)).toBe("2026-12-24");
        expect(addDaysToDateStr("2026-12-29", 5)).toBe("2027-01-03");
        expect(addDaysToDateStr("2026-02-25", 5)).toBe("2026-03-02");
        expect(addDaysToDateStr("invalid", 5)).toBe("");
    });

    it("rejects disallowed file metadata and unsafe deleteFile keys without throwing", async () => {
        expect(() => validateFileMeta("image/png", 1024)).not.toThrow();
        expect(() => validateFileMeta("video/webm", 1024)).toThrow(/Invalid file type/);
        expect(() => validateFileMeta("application/pdf", 6 * 1024 * 1024)).toThrow(/5 MB/);
        await expect(storageService.deleteFile("")).resolves.toBeUndefined();
        await expect(storageService.deleteFile("../secret.txt")).resolves.toBeUndefined();
        await expect(storageService.deleteFile("/etc/passwd")).resolves.toBeUndefined();
    });

    it("provides 30 questions per department, draws 10 unique random questions, and grades >= 6/10 pass", () => {
        for (const dept of ["BDE", "Ops Executive", "Financial Analyst", "Lawyer", "Developer", "Designer"]) {
            expect(getDepartmentBank(dept)).toHaveLength(30);
        }
        const ids = pickRandom10QuestionIds("Developer");
        expect(ids).toHaveLength(10);
        expect(new Set(ids).size).toBe(10);
        const pub = getPublicQuestionsByIds(ids);
        expect(pub).toHaveLength(10);
        expect(pub[0].correctIndex).toBeUndefined();
        const bank = getDepartmentBank("Developer");
        const correctAnswers = ids.map((id) => bank.find((q) => q.id === id).correctIndex);
        expect(gradeAptitudeAnswers(ids, correctAnswers)).toEqual({ score: 10, total: 10, passed: true });
        const sixCorrect = correctAnswers.map((ans, idx) => (idx < 6 ? ans : (ans + 1) % 4));
        expect(gradeAptitudeAnswers(ids, sixCorrect)).toEqual({ score: 6, total: 10, passed: true });
        const fiveCorrect = correctAnswers.map((ans, idx) => (idx < 5 ? ans : (ans + 1) % 4));
        expect(gradeAptitudeAnswers(ids, fiveCorrect)).toEqual({ score: 5, total: 10, passed: false });
    });

    it("maps PagarGuru attendance logs accurately to HRMS statuses", () => {
        expect(mapPagarGuruLog({ fdate: "2026-12-22", fstatus: "Present", fstatus2: "Late Commers", fin_time: "2026-12-22 09:48:00", fout_time: "2026-12-22 18:35:00" })).toEqual({
            date: "2026-12-22",
            status: "PRESENT",
            inTime: "09:48",
            outTime: "18:35",
            lateMark: true,
            earlyGoing: true,
        });
        expect(mapPagarGuruLog({ fdate: "2026-12-22", fstatus: "Absent", fin_time: "0000-00-00 00:00:00", fout_time: "0000-00-00 00:00:00" })).toEqual({
            date: "2026-12-22",
            status: "ABSENT",
            inTime: "",
            outTime: "",
            lateMark: false,
            earlyGoing: false,
        });
        expect(mapPagarGuruLog({ fdate: "2026-12-22", fstatus: "Present", fstatus2: "Late Commers", fin_time: "2026-12-22 09:50:00", fout_time: "2026-12-22 18:50:00" })).toEqual({
            date: "2026-12-22",
            status: "PRESENT",
            inTime: "09:50",
            outTime: "18:50",
            lateMark: true,
            earlyGoing: false,
        });
        expect(mapPagarGuruLog({ fdate: "2026-12-22", fstatus: "Present", fstatus2: "", fin_time: "2026-12-22 09:45:00", fout_time: "2026-12-22 18:45:00" })).toEqual({
            date: "2026-12-22",
            status: "PRESENT",
            inTime: "09:45",
            outTime: "18:45",
            lateMark: false,
            earlyGoing: false,
        });
        expect(mapPagarGuruLog({ fdate: "2026-12-22", fstatus: "Present", fstatus2: "", fin_time: "2026-12-22 09:45:00", fout_time: "2026-12-22 18:44:00" })).toEqual({
            date: "2026-12-22",
            status: "PRESENT",
            inTime: "09:45",
            outTime: "18:44",
            lateMark: false,
            earlyGoing: true,
        });
        expect(mapPagarGuruLog({ fdate: "2026-12-22", fstatus: "Present", fstatus2: "", fin_time: "2026-12-22 09:35:00", fout_time: "2026-12-22 18:35:00" })).toEqual({
            date: "2026-12-22",
            status: "PRESENT",
            inTime: "09:35",
            outTime: "18:35",
            lateMark: false,
            earlyGoing: false,
        });
    });

    it("normalizes and builds backward-compatible branch filters without clobbering $or", () => {
        expect(normalizeBranch("chennai")).toBe("CHENNAI");
        expect(normalizeBranch("AHMEDABAD")).toBe("AHMEDABAD");
        expect(normalizeBranch("unknown")).toBe("AHMEDABAD");
        expect(normalizeBranch("")).toBe("AHMEDABAD");
        expect(getRequestBranch({ headers: { "x-branch": "CHENNAI" } })).toBe("CHENNAI");
        expect(getRequestBranch({ query: { branch: "chennai" }, headers: { "x-branch": "AHMEDABAD" } })).toBe("CHENNAI");
        expect(getRequestBranch({})).toBe("AHMEDABAD");
        expect(branchMatch("CHENNAI")).toEqual({ branch: "CHENNAI" });
        expect(branchMatch("AHMEDABAD")).toEqual({
            $or: [
                { branch: "AHMEDABAD" },
                { branch: { $exists: false } },
                { branch: null },
                { branch: "" },
            ],
        });
        const merged = mergeBranchFilter({ deletedAt: null, $or: [{ name: /a/i }] }, "CHENNAI");
        expect(merged).toEqual({
            $and: [
                { deletedAt: null, $or: [{ name: /a/i }] },
                { branch: "CHENNAI" },
            ],
        });
    });
});
