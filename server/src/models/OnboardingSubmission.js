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
exports.OnboardingSubmission = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const OnboardingSubmissionSchema = new mongoose_1.Schema({
    referenceNo: { type: String, required: true, unique: true },
    branch: {
        type: String,
        enum: ["AHMEDABAD", "CHENNAI"],
        default: "AHMEDABAD",
        index: true,
    },
    status: {
        type: String,
        enum: [
            "PENDING_REVIEW",
            "CORRECTION_REQUESTED",
            "APPROVED",
            "REJECTED",
        ],
        default: "PENDING_REVIEW",
        index: true,
    },
    remarks: { type: String, default: "" },
    personal: {
        fullName: { type: String, required: true },
        dob: { type: String, required: true },
        gender: { type: String, enum: ["Male", "Female", "Other"], required: true },
        phone: { type: String, required: true, index: true },
        email: { type: String, required: true, lowercase: true, index: true },
        emergencyContactName: { type: String, required: true },
        emergencyContactRelation: { type: String, required: true },
        emergencyContactPhone: { type: String, required: true },
        currentAddress: { type: String, required: true },
        permanentAddress: { type: String, required: true },
    },
    family: {
        fatherName: { type: String, required: true },
        fatherPhone: { type: String, default: "" },
        motherName: { type: String, required: true },
        spouseName: { type: String, default: "" },
    },
    education: {
        highestQualification: { type: String, required: true },
        institution: { type: String, default: "" },
        passingYear: { type: String, default: "" },
        percentage: { type: String, default: "" },
        certificateKey: { type: String, default: "" },
    },
    identity: {
        aadhaarEnc: { type: String, required: true },
        aadhaarHash: { type: String, required: true, index: true },
        aadhaarMasked: { type: String, required: true },
        aadhaarFrontKey: { type: String, required: true },
        aadhaarBackKey: { type: String, default: "" },
        panEnc: { type: String, required: true },
        panHash: { type: String, required: true, index: true },
        panMasked: { type: String, required: true },
        panDocKey: { type: String, required: true },
    },
    bank: {
        holderName: { type: String, required: true },
        bankName: { type: String, required: true },
        accountEnc: { type: String, required: true },
        accountHash: { type: String, default: "" },
        accountMasked: { type: String, required: true },
        ifsc: { type: String, required: true, uppercase: true },
        branch: { type: String, required: true },
        chequeKey: { type: String, default: "" },
    },
    previousEmployment: {
        lastCompany: { type: String, default: "" },
        designation: { type: String, default: "" },
        lastSalary: { type: String, default: "" },
        lastSlipKey: { type: String, default: "" },
        joiningLetterKey: { type: String, default: "" },
        experienceLetterKey: { type: String, default: "" },
        uan: { type: String, default: "" },
        highestQualification: { type: String, default: "" },
        certificateKey: { type: String, default: "" },
    },
    health: {
        status: { type: String, enum: ["FIT", "HAS_CONCERN"], default: "FIT" },
        description: { type: String, default: "" },
    },
    profilePhotoKey: { type: String, default: "" },
    declarationAccepted: { type: Boolean, required: true },
    signatureType: { type: String, enum: ["TYPED", "DRAWN"], default: "TYPED" },
    signatureValue: { type: String, default: "" },
    submittedIp: { type: String, default: "" },
    reviewedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    employeeId: { type: mongoose_1.Schema.Types.ObjectId, ref: "Employee", default: null },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });
OnboardingSubmissionSchema.index({ createdAt: -1 });
OnboardingSubmissionSchema.index({ deletedAt: 1, status: 1, createdAt: -1 });
OnboardingSubmissionSchema.index({ deletedAt: 1, branch: 1, status: 1, createdAt: -1 });
exports.OnboardingSubmission = mongoose_1.default.models.OnboardingSubmission ||
    mongoose_1.default.model("OnboardingSubmission", OnboardingSubmissionSchema);
