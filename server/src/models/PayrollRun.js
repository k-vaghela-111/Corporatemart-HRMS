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
exports.PayrollRun = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const PayrollRunSchema = new mongoose_1.Schema({
    month: { type: String, required: true },
    branch: {
        type: String,
        enum: ["AHMEDABAD", "CHENNAI"],
        default: "AHMEDABAD",
        index: true,
    },
    status: {
        type: String,
        enum: [
            "HR_DRAFT",
            "SENT_TO_ACCOUNTS",
            "UNDER_REVIEW",
            "PARTIALLY_PAID",
            "FULLY_PAID",
        ],
        default: "HR_DRAFT",
        index: true,
    },
    totalGrossPaise: { type: Number, default: 0 },
    totalDeductionsPaise: { type: Number, default: 0 },
    totalNetPaise: { type: Number, default: 0 },
    employeeCount: { type: Number, default: 0 },
    calculatedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    calculatedAt: Date,
    sentToAccountsBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    sentToAccountsAt: Date,
    returnRemarks: { type: String, default: "" },
    returnedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    returnedAt: Date,
    paidDetailsSentToHrBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    paidDetailsSentToHrAt: Date,
    slipBatchJob: {
        status: {
            type: String,
            enum: ["IDLE", "RUNNING", "COMPLETED", "PARTIAL_FAILED"],
            default: "IDLE",
        },
        total: { type: Number, default: 0 },
        processed: { type: Number, default: 0 },
        sent: { type: Number, default: 0 },
        failed: { type: Number, default: 0 },
        errors: [
            {
                employeeCode: String,
                name: String,
                error: String,
            },
        ],
        updatedAt: Date,
    },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });
PayrollRunSchema.index({ deletedAt: 1, month: -1, createdAt: -1 });
PayrollRunSchema.index({ deletedAt: 1, branch: 1, month: -1, createdAt: -1 });
PayrollRunSchema.index({ deletedAt: 1, status: 1, month: -1 });
PayrollRunSchema.index(
    { month: 1, branch: 1 },
    { name: "uniq_hr_draft_month", unique: true, partialFilterExpression: { status: "HR_DRAFT", deletedAt: null } }
);
exports.PayrollRun = mongoose_1.default.models.PayrollRun ||
    mongoose_1.default.model("PayrollRun", PayrollRunSchema);
