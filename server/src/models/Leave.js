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
exports.Leave = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const LeaveSchema = new mongoose_1.Schema({
    employeeId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "Employee",
        required: true,
        index: true,
    },
    leaveType: {
        type: String,
        enum: ["CASUAL", "SICK", "EARNED", "UNPAID", "CUSTOM"],
        required: true,
    },
    customLeaveType: {
        type: String,
        trim: true,
        maxlength: 60,
        default: "",
    },
    fromDate: { type: String, required: true },
    toDate: { type: String, required: true },
    days: { type: Number, required: true, min: 0.5 },
    reason: { type: String, required: true },
    status: {
        type: String,
        enum: ["PENDING", "APPROVED", "REJECTED"],
        default: "PENDING",
        index: true,
    },
    hrApproval: {
        approved: { type: Boolean, default: false },
        by: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
        byName: { type: String, default: "" },
        at: { type: Date, default: null },
        markAs: { type: String, enum: ["PAID_LEAVE", "UNPAID_LEAVE", ""], default: "" },
        remarks: { type: String, default: "" },
    },
    adminApproval: {
        approved: { type: Boolean, default: false },
        by: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
        byName: { type: String, default: "" },
        at: { type: Date, default: null },
        markAs: { type: String, enum: ["PAID_LEAVE", "UNPAID_LEAVE", ""], default: "" },
        remarks: { type: String, default: "" },
    },
    approvedMarkAs: {
        type: String,
        enum: ["PAID_LEAVE", "UNPAID_LEAVE", ""],
        default: "",
    },
    reviewedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
    remarks: String,
}, { timestamps: true });
LeaveSchema.index({ employeeId: 1, status: 1, fromDate: -1 });
LeaveSchema.index({ status: 1, createdAt: -1 });
exports.Leave = mongoose_1.default.models.Leave || mongoose_1.default.model("Leave", LeaveSchema);
