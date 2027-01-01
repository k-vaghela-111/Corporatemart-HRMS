"use strict";
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) result[k] = mod[k];
    result["default"] = mod;
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Policy = void 0;
const mongoose_1 = __importStar(require("mongoose"));

const PolicySchema = new mongoose_1.Schema({
    branch: {
        type: String,
        enum: ["AHMEDABAD", "CHENNAI"],
        default: "AHMEDABAD",
        index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    category: {
        type: String,
        enum: ["GENERAL", "LEAVE", "ATTENDANCE", "PAYROLL", "INCENTIVE", "CONDUCT", "WORKPLACE", "IT_SECURITY", "BENEFITS"],
        default: "GENERAL",
        index: true,
    },
    summary: { type: String, trim: true, maxlength: 400, default: "" },
    content: { type: String, required: true, trim: true, maxlength: 15000 },
    version: { type: String, trim: true, maxlength: 40, default: "1.0" },
    effectiveDate: { type: String, trim: true, maxlength: 20, default: "" },
    attachmentKey: { type: String, trim: true, maxlength: 300, default: "" },
    attachmentName: { type: String, trim: true, maxlength: 200, default: "" },
    targetRoles: {
        type: [String],
        default: ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"],
    },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
    createdByName: { type: String, default: "Admin" },
    updatedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
    updatedByName: { type: String, default: "" },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });

PolicySchema.index({ deletedAt: 1, isActive: 1, createdAt: -1 });
PolicySchema.index({ deletedAt: 1, branch: 1, isActive: 1, createdAt: -1 });
PolicySchema.index({ targetRoles: 1, isActive: 1 });
PolicySchema.index({ category: 1, deletedAt: 1 });

exports.Policy = mongoose_1.default.models.Policy ||
    mongoose_1.default.model("Policy", PolicySchema);
