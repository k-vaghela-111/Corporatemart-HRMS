"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.Employee = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const EmployeeSchema = new mongoose_1.Schema({
    employeeCode: { type: String, required: true, unique: true },
    branch: {
        type: String,
        enum: ["AHMEDABAD", "CHENNAI"],
        default: "AHMEDABAD",
        index: true,
    },
    status: {
        type: String,
        enum: ["ACTIVE", "EXITED", "INACTIVE"],
        default: "ACTIVE",
        index: true,
    },
    onboardingId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "OnboardingSubmission",
        default: null,
    },
    personal: {
        fullName: { type: String, required: true, index: true },
        dob: { type: String, required: true },
        gender: { type: String, enum: ["Male", "Female", "Other"], required: true },
        phone: { type: String, required: true, index: true },
        email: { type: String, required: true, lowercase: true, index: true },
        emergencyContactName: { type: String, default: "" },
        emergencyContactRelation: { type: String, default: "" },
        emergencyContactPhone: { type: String, default: "" },
        currentAddress: { type: String, default: "" },
        permanentAddress: { type: String, default: "" },
        profilePhotoKey: { type: String, default: "" },
    },
    family: {
        fatherName: { type: String, default: "" },
        fatherPhone: { type: String, default: "" },
        motherName: { type: String, default: "" },
        spouseName: { type: String, default: "" },
    },
    education: {
        highestQualification: { type: String, default: "" },
        institution: { type: String, default: "" },
        passingYear: { type: String, default: "" },
        percentage: { type: String, default: "" },
        certificateKey: { type: String, default: "" },
    },
    health: {
        status: { type: String, enum: ["FIT", "HAS_CONCERN"], default: "FIT" },
        description: { type: String, default: "" },
    },
    identity: {
        aadhaarEnc: { type: String, default: "" },
        aadhaarHash: { type: String, default: "", index: true },
        aadhaarMasked: { type: String, default: "" },
        aadhaarFrontKey: { type: String, default: "" },
        aadhaarBackKey: { type: String, default: "" },
        panEnc: { type: String, default: "" },
        panHash: { type: String, default: "", index: true },
        panMasked: { type: String, default: "" },
        panDocKey: { type: String, default: "" },
    },
    bank: {
        holderName: { type: String, required: true },
        bankName: { type: String, required: true },
        accountEnc: { type: String, required: true },
        accountMasked: { type: String, required: true },
        ifsc: { type: String, required: true, uppercase: true },
        branch: { type: String, default: "" },
        chequeKey: { type: String, default: "" },
    },
    documents: {
        lastSlipKey: { type: String, default: "" },
        joiningLetterKey: { type: String, default: "" },
        lastSalary: { type: String, default: "" },
        experienceLetterKey: { type: String, default: "" },
        certificateKey: { type: String, default: "" },
        uan: { type: String, default: "" },
        highestQualification: { type: String, default: "" },
    },
    employment: {
        department: { type: String, required: true, index: true },
        designation: { type: String, required: true },
        dateOfJoining: { type: String, required: true },
        employmentType: {
            type: String,
            enum: ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"],
            default: "FULL_TIME",
        },
        workMode: {
            type: String,
            enum: ["OFFICE", "WFH"],
            default: "OFFICE",
            index: true,
        },
        reportingManager: { type: String, default: "" },
    },
    leaveBalances: {
        casual: { type: Number, default: 6 },
        sick: { type: Number, default: 6 },
        earned: { type: Number, default: 12 },
    },
    birthdayWishSentYear: { type: Number, default: null },
    onboardingWelcome: {
        scheduledDate: { type: String, default: "" },
        emailSent: { type: Boolean, default: true },
        emailSentAt: { type: Date, default: null },
        popupCreated: { type: Boolean, default: true },
        popupCreatedAt: { type: Date, default: null },
        tempPasswordEnc: { type: String, default: "" },
        department: { type: String, default: "" },
        designation: { type: String, default: "" },
        dateOfJoining: { type: String, default: "" },
        reportingManager: { type: String, default: "" },
    },
    exitInfo: {
        resignationDate: String,
        lastWorkingDay: String,
        settlementAmountPaise: Number,
        exitRemarks: String,
        exitedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
        exitedAt: Date,
    },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });
EmployeeSchema.index({ deletedAt: 1, status: 1, employeeCode: 1 });
EmployeeSchema.index({ deletedAt: 1, branch: 1, status: 1 });
EmployeeSchema.index({ deletedAt: 1, "employment.department": 1 });
EmployeeSchema.index({ deletedAt: 1, "employment.dateOfJoining": 1 });
EmployeeSchema.index({ deletedAt: 1, status: 1, "exitInfo.lastWorkingDay": 1 });
EmployeeSchema.index({ deletedAt: 1, status: 1, "personal.dob": 1 });
EmployeeSchema.index({ deletedAt: 1, status: 1, "onboardingWelcome.scheduledDate": 1 });
exports.Employee = mongoose_1.default.models.Employee || mongoose_1.default.model("Employee", EmployeeSchema);
