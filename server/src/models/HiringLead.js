"use strict";
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) result[k] = mod[k];
    result["default"] = mod;
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HiringLead = void 0;
const mongoose_1 = __importStar(require("mongoose"));

const HiringLeadSchema = new mongoose_1.Schema({
    name: { type: String, required: true, trim: true, maxlength: 160 },
    branch: {
        type: String,
        enum: ["AHMEDABAD", "CHENNAI"],
        default: "AHMEDABAD",
        index: true,
    },
    phone: { type: String, default: "", trim: true, maxlength: 30 },
    email: { type: String, default: "", lowercase: true, trim: true, maxlength: 160 },
    city: { type: String, default: "", trim: true, maxlength: 120 },
    experience: { type: String, default: "", trim: true, maxlength: 200 },
    source: { type: String, default: "", trim: true, maxlength: 120 },
    leadType: {
        type: String,
        enum: ["MASTER_DATA", "SELECTED_CANDIDATE", ""],
        default: "",
        index: true,
    },
    sourceRowKey: { type: String, default: "", trim: true, maxlength: 120 },
    department: { type: String, default: "", trim: true, maxlength: 80 },
    selectionDate: { type: String, default: "", trim: true, maxlength: 40 },
    offerSalaryFix: { type: String, default: "", trim: true, maxlength: 40 },
    offerVariable: { type: String, default: "", trim: true, maxlength: 40 },
    candidateOutcome: { type: String, default: "", trim: true, maxlength: 80 },
    callStatus: {
        type: String,
        enum: ["PENDING", "HOT", "WARM", "LOST", "NOT_PICKUP", "INTERESTED", "NOT_INTERESTED", "INTERVIEW_SCHEDULED", "INTERVIEW_RESCHEDULED", "COMPANY_DETAILS_SHARED", "NOT_FIT"],
        default: "PENDING",
        index: true,
    },
    callCount: { type: Number, default: 0 },
    lastCalledAt: { type: Date, default: null },
    callLogs: [
        {
            calledAt: { type: Date, default: Date.now },
            date: { type: String, default: "" },
            status: { type: String, default: "" },
            note: { type: String, default: "" },
            calledByName: { type: String, default: "" },
        },
    ],
    introToken: { type: String, default: "" },
    introLinkSentAt: { type: Date, default: null },
    introVideoKey: { type: String, default: "" },
    introSubmittedAt: { type: Date, default: null },
    screeningStatus: {
        type: String,
        enum: ["NOT_SENT", "LINK_SENT", "SUBMITTED", "ACCEPTED", "REJECTED"],
        default: "NOT_SENT",
        index: true,
    },
    pipelineStage: {
        type: String,
        enum: ["NONE", "LINK_SENT", "SCREENING", "APTITUDE", "HR_ROUND", "MANAGER_ROUND", "FINAL_ROUND", "SELECTED", "REJECTED"],
        default: "NONE",
        index: true,
    },
    rounds: {
        screening: {
            status: { type: String, enum: ["PENDING", "SELECTED", "REJECTED"], default: "PENDING" },
            updatedAt: { type: Date, default: null },
            note: { type: String, default: "" },
        },
        aptitude: {
            status: { type: String, enum: ["PENDING", "SELECTED", "REJECTED"], default: "PENDING" },
            updatedAt: { type: Date, default: null },
            note: { type: String, default: "" },
        },
        hrRound: {
            status: { type: String, enum: ["PENDING", "SELECTED", "REJECTED"], default: "PENDING" },
            updatedAt: { type: Date, default: null },
            note: { type: String, default: "" },
        },
        managerRound: {
            status: { type: String, enum: ["PENDING", "SELECTED", "REJECTED"], default: "PENDING" },
            updatedAt: { type: Date, default: null },
            note: { type: String, default: "" },
        },
        finalRound: {
            status: { type: String, enum: ["PENDING", "SELECTED", "REJECTED"], default: "PENDING" },
            updatedAt: { type: Date, default: null },
            note: { type: String, default: "" },
        },
    },
    interestedRole: { type: String, default: "", trim: true, maxlength: 80 },
    interviewDate: { type: String, default: "", trim: true },
    interviewTime: { type: String, default: "", trim: true },
    finalStatus: {
        type: String,
        enum: ["PENDING", "SELECTED", "REJECTED", "HOLD", "NOT_INTERESTED"],
        default: "PENDING",
        index: true,
    },
    dateOfJoining: { type: String, default: "", trim: true },
    joiningSalary: {
        basicMonthly: { type: Number, default: 0 },
        hraMonthly: { type: Number, default: 0 },
        variableMonthly: { type: Number, default: 0 },
        otherAllowanceMonthly: { type: Number, default: 0 },
        ptMonthly: { type: Number, default: 0 },
    },
    offerStatus: {
        type: String,
        enum: ["NOT_SENT", "SENT", "FAILED"],
        default: "NOT_SENT",
    },
    offerSentAt: { type: Date, default: null },
    offerError: { type: String, default: "" },
    onboardingToken: { type: String, default: "" },
    aptitudeTest: {
        token: { type: String, default: "" },
        linkSentAt: { type: Date, default: null },
        questionIds: { type: [String], default: [] },
        answers: { type: [Number], default: [] },
        score: { type: Number, default: null },
        total: { type: Number, default: 10 },
        passed: { type: Boolean, default: null },
        submittedAt: { type: Date, default: null },
    },
    remarks: { type: String, default: "", trim: true, maxlength: 1000 },
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });

HiringLeadSchema.index({ deletedAt: 1, createdAt: -1, _id: -1 });
HiringLeadSchema.index({ deletedAt: 1, branch: 1, createdAt: -1, _id: -1 });
HiringLeadSchema.index({ deletedAt: 1, leadType: 1, createdAt: -1 });
HiringLeadSchema.index({ deletedAt: 1, updatedAt: -1 });
HiringLeadSchema.index({ deletedAt: 1, callCount: 1, lastCalledAt: -1 });
HiringLeadSchema.index({ deletedAt: 1, interviewDate: 1 });
HiringLeadSchema.index({ sourceRowKey: 1 }, { sparse: true });
HiringLeadSchema.index({ deletedAt: 1, callStatus: 1, finalStatus: 1 });
HiringLeadSchema.index({ deletedAt: 1, "callLogs.date": 1 });
HiringLeadSchema.index({ introToken: 1 }, { sparse: true });
HiringLeadSchema.index({ onboardingToken: 1 }, { sparse: true });
HiringLeadSchema.index({ "aptitudeTest.token": 1 }, { sparse: true });
HiringLeadSchema.index({ deletedAt: 1, pipelineStage: 1, updatedAt: -1 });

exports.HiringLead = mongoose_1.default.models.HiringLead ||
    mongoose_1.default.model("HiringLead", HiringLeadSchema);
