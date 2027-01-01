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
exports.PayrollItem = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const PayrollItemSchema = new mongoose_1.Schema({
    runId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "PayrollRun",
        required: true,
        index: true,
    },
    employeeId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "Employee",
        required: true,
        index: true,
    },
    month: { type: String, required: true, index: true },
    branch: {
        type: String,
        enum: ["AHMEDABAD", "CHENNAI"],
        default: "AHMEDABAD",
        index: true,
    },
    employeeCode: { type: String, required: true },
    employeeName: { type: String, required: true },
    employeeEmail: { type: String, required: true },
    department: { type: String, required: true },
    designation: { type: String, required: true },
    totalDaysInMonth: { type: Number, required: true },
    workingDaysBasis: { type: Number, required: true },
    presentDays: { type: Number, default: 0 },
    wfhDays: { type: Number, default: 0 },
    halfDays: { type: Number, default: 0 },
    paidLeaveDays: { type: Number, default: 0 },
    unpaidLeaveDays: { type: Number, default: 0 },
    absentDays: { type: Number, default: 0 },
    weeklyOffDays: { type: Number, default: 0 },
    holidayDays: { type: Number, default: 0 },
    payableDays: { type: Number, required: true },
    overtimeHours: { type: Number, default: 0 },
    lateMarks: { type: Number, default: 0 },
    earlyGoingDays: { type: Number, default: 0 },
    latePenaltyHalfDays: { type: Number, default: 0 },
    shortHourHalfDays: { type: Number, default: 0 },
    penaltyHalfDays: { type: Number, default: 0 },
    monthlyGrossPaise: { type: Number, required: true },
    basicEarnedPaise: { type: Number, default: 0 },
    hraEarnedPaise: { type: Number, default: 0 },
    variableEarnedPaise: { type: Number, default: 0 },
    allowancesEarnedPaise: { type: Number, default: 0 },
    incentiveEarnedPaise: { type: Number, default: 0 },
    weeklyIncentiveEarnedPaise: { type: Number, default: 0 },
    perDayPaise: { type: Number, required: true },
    grossEarnedPaise: { type: Number, required: true },
    overtimePaise: { type: Number, default: 0 },
    bonusPaise: { type: Number, default: 0 },
    incentivesPaise: { type: Number, default: 0 },
    reimbursementsPaise: { type: Number, default: 0 },
    pfPaise: { type: Number, default: 0 },
    esiPaise: { type: Number, default: 0 },
    ptPaise: { type: Number, default: 0 },
    tdsPaise: { type: Number, default: 0 },
    advanceEmiPaise: { type: Number, default: 0 },
    latePenaltyPaise: { type: Number, default: 0 },
    otherDeductionsPaise: { type: Number, default: 0 },
    totalDeductionsPaise: { type: Number, required: true },
    netPayPaise: { type: Number, required: true },
    adjustmentRemark: { type: String, default: "" },
    verifiedByAccounts: { type: Boolean, default: false },
    verifiedAt: Date,
    paymentStatus: {
        type: String,
        enum: ["UNPAID", "PAID"],
        default: "UNPAID",
        index: true,
    },
    paymentDate: String,
    paymentMode: { type: String, enum: ["BANK_TRANSFER", "UPI", "CHEQUE"] },
    utrReference: String,
    paidBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    paidAt: Date,
    sentBackToHr: { type: Boolean, default: false, index: true },
    sentBackToHrAt: Date,
    slipStatus: {
        type: String,
        enum: ["NOT_GENERATED", "GENERATED", "SENT", "FAILED"],
        default: "NOT_GENERATED",
        index: true,
    },
    slipFileKey: String,
    slipError: String,
    slipGeneratedAt: Date,
    slipSentAt: Date,
    attendanceLocked: { type: Boolean, default: false },
    attendanceUnlockedReason: { type: String, default: "" },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });
PayrollItemSchema.index({ runId: 1, employeeId: 1 }, { unique: true, partialFilterExpression: { deletedAt: null } });
PayrollItemSchema.index({ deletedAt: 1, runId: 1, employeeCode: 1 });
PayrollItemSchema.index({ deletedAt: 1, month: 1, employeeCode: 1 });
PayrollItemSchema.index({ deletedAt: 1, branch: 1, month: 1, employeeCode: 1 });
PayrollItemSchema.index({ deletedAt: 1, month: 1, attendanceLocked: 1 });
PayrollItemSchema.index({ deletedAt: 1, employeeId: 1, month: -1 });
PayrollItemSchema.index({ deletedAt: 1, paymentStatus: 1, sentBackToHr: 1 });
exports.PayrollItem = mongoose_1.default.models.PayrollItem ||
    mongoose_1.default.model("PayrollItem", PayrollItemSchema);
