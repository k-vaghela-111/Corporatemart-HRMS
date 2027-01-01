"use strict";
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) result[k] = mod[k];
    result["default"] = mod;
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Ticket = void 0;
const mongoose_1 = __importStar(require("mongoose"));

const TicketSchema = new mongoose_1.Schema({
    ticketNumber: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    category: {
        type: String,
        enum: ["BUG", "UI_ISSUE", "DATA_ISSUE", "ACCESS_ISSUE", "FEATURE_REQUEST", "OTHER"],
        default: "BUG",
        index: true,
    },
    priority: {
        type: String,
        enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
        default: "MEDIUM",
        index: true,
    },
    status: {
        type: String,
        enum: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"],
        default: "OPEN",
        index: true,
    },
    pagePath: { type: String, trim: true, maxlength: 200, default: "" },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    screenshotKey: { type: String, trim: true, maxlength: 350, default: "" },
    screenshotName: { type: String, trim: true, maxlength: 200, default: "" },
    resolutionNote: { type: String, trim: true, maxlength: 3000, default: "" },
    devPopupSeenAt: { type: Date, default: null },
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    createdByName: { type: String, default: "User" },
    createdByEmail: { type: String, default: "" },
    createdByRole: { type: String, default: "EMPLOYEE" },
    resolvedAt: { type: Date, default: null },
    updatedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
    updatedByName: { type: String, default: "" },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });

TicketSchema.index({ deletedAt: 1, createdAt: -1 });
TicketSchema.index({ createdBy: 1, deletedAt: 1, createdAt: -1 });
TicketSchema.index({ status: 1, deletedAt: 1 });

exports.Ticket = mongoose_1.default.models.Ticket ||
    mongoose_1.default.model("Ticket", TicketSchema);
