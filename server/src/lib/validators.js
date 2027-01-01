"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.approveOnboardingSchema = exports.onboardingSubmitSchema = exports.loginSchema = void 0;
const zod_1 = require("zod");
exports.loginSchema = zod_1.z.object({
    email: zod_1.z.string().email("Valid email is required"),
    password: zod_1.z.string().min(6, "Password must be at least 6 characters"),
    rememberMe: zod_1.z.boolean().optional().default(true),
});
exports.onboardingSubmitSchema = zod_1.z.object({
    passcode: zod_1.z.string().optional(),
    honeypot: zod_1.z.string().max(0, "Invalid submission").optional(),
    referenceNo: zod_1.z.string().optional(), // present when updating correction
    onboardingToken: zod_1.z.string().trim().optional(),
    branch: zod_1.z.enum(["AHMEDABAD", "CHENNAI"]).optional(),
    personal: zod_1.z.object({
        fullName: zod_1.z.string().min(2, "Full name is required"),
        dob: zod_1.z.string().min(4, "Date of birth is required"),
        gender: zod_1.z.enum(["Male", "Female", "Other"]),
        phone: zod_1.z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
        email: zod_1.z.string().email("Valid email is required"),
        emergencyContactName: zod_1.z.string().min(2, "Emergency contact name required"),
        emergencyContactRelation: zod_1.z.string().min(2, "Relationship required"),
        emergencyContactPhone: zod_1.z.string().regex(/^\d{10}$/, "Enter a valid 10-digit phone"),
        currentAddress: zod_1.z.string().min(5, "Current address is required"),
        permanentAddress: zod_1.z.string().min(5, "Permanent address is required"),
    }),
    family: zod_1.z.object({
        fatherName: zod_1.z.string().min(2, "Father's name is required"),
        fatherPhone: zod_1.z.string().regex(/^\d{10}$/, "Enter a valid 10-digit phone number for father"),
        motherName: zod_1.z.string().min(2, "Mother's name is required"),
        spouseName: zod_1.z.string().optional(),
    }),
    education: zod_1.z.object({
        highestQualification: zod_1.z.string().min(2, "Highest qualification is required"),
        institution: zod_1.z.string().min(2, "College / University / School name is required"),
        passingYear: zod_1.z.string().optional(),
        percentage: zod_1.z.string().optional(),
        certificateKey: zod_1.z.string().optional().default(""),
    }),
    identity: zod_1.z.object({
        aadhaarNumber: zod_1.z.string().regex(/^\d{12}$/, "Aadhaar must be exactly 12 digits"),
        aadhaarFrontKey: zod_1.z.string().min(1, "Aadhaar front document is required"),
        aadhaarBackKey: zod_1.z.string().optional(),
        panNumber: zod_1.z
            .string()
            .trim()
            .toUpperCase()
            .refine((v) => !v || /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(v), "PAN must match format ABCDE1234F")
            .optional()
            .default(""),
        panDocKey: zod_1.z.string().optional().default(""),
    }),
    bank: zod_1.z.object({
        holderName: zod_1.z.string().min(2, "Account holder name is required"),
        bankName: zod_1.z.string().min(2, "Bank name is required"),
        accountNumber: zod_1.z.string().regex(/^\d{9,18}$/, "Account number must be 9-18 digits"),
        confirmAccountNumber: zod_1.z.string(),
        ifsc: zod_1.z
            .string()
            .toUpperCase()
            .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Invalid IFSC code (e.g. HDFC0001234)"),
        branch: zod_1.z.string().min(2, "Branch name is required"),
        chequeKey: zod_1.z.string().min(1, "Bank account proof PDF is required"),
    }).refine((d) => d.accountNumber === d.confirmAccountNumber, {
        message: "Account numbers do not match",
        path: ["confirmAccountNumber"],
    }),
    previousEmployment: zod_1.z.object({
        lastCompany: zod_1.z.string().optional(),
        designation: zod_1.z.string().optional(),
        lastSalary: zod_1.z.string().optional(),
        lastSlipKey: zod_1.z.string().optional(),
        joiningLetterKey: zod_1.z.string().optional(),
        experienceLetterKey: zod_1.z.string().optional(),
        uan: zod_1.z.string().optional(),
        highestQualification: zod_1.z.string().optional(),
        certificateKey: zod_1.z.string().optional(),
    }),
    health: zod_1.z
        .object({
        status: zod_1.z.enum(["FIT", "HAS_CONCERN"]),
        description: zod_1.z.string().optional(),
    })
        .refine((h) => h.status === "FIT" || (h.description && h.description.trim().length >= 3), {
        message: "Please describe your health concern / disease",
        path: ["description"],
    }),
    profilePhotoKey: zod_1.z.string().optional().default(""),
    declarationAccepted: zod_1.z.literal(true, {
        message: "You must accept the declaration",
    }),
    signatureType: zod_1.z.enum(["TYPED", "DRAWN"]).optional().default("TYPED"),
    signatureValue: zod_1.z.string().optional().default(""),
});
exports.approveOnboardingSchema = zod_1.z.object({
    action: zod_1.z.enum(["APPROVE", "REJECT", "REQUEST_CORRECTION"]),
    remarks: zod_1.z.string().optional(),
    branch: zod_1.z.enum(["AHMEDABAD", "CHENNAI"]).optional(),
    employment: zod_1.z
        .object({
        department: zod_1.z.string().min(2),
        designation: zod_1.z.string().min(2),
        dateOfJoining: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        employmentType: zod_1.z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"]),
        reportingManager: zod_1.z.string().optional(),
    })
        .optional(),
    salary: zod_1.z
        .object({
        monthlyGrossRupees: zod_1.z.number().positive(),
        basicRupees: zod_1.z.number().nonnegative(),
        hraRupees: zod_1.z.number().nonnegative(),
        variableRupees: zod_1.z.number().nonnegative().optional().default(0),
        allowancesRupees: zod_1.z.number().nonnegative(),
        incentiveRupees: zod_1.z.number().nonnegative().optional().default(0),
        weeklyIncentiveRupees: zod_1.z.number().nonnegative().optional().default(0),
        pfRupees: zod_1.z.number().nonnegative(),
        esiRupees: zod_1.z.number().nonnegative(),
        ptRupees: zod_1.z.number().nonnegative(),
        tdsRupees: zod_1.z.number().nonnegative(),
    })
        .optional(),
});
