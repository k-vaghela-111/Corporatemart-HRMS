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
    phone: { type: String, default: "", trim: true, maxlength: 30 },
    email: { type: String, default: "", lowercase: true, trim: true, maxlength: 160 },
    city: { type: String, default: "", trim: true, maxlength: 120 },
    experience: { type: String, default: "", trim: true, maxlength: 200 },
    source: { type: String, default: "", trim: true, maxlength: 120 },
    callStatus: {
        type: String,
        enum: ["PENDING", "HOT", "WARM", "LOST", "NOT_PICKUP"],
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
    offerStatus: {
        type: String,
        enum: ["NOT_SENT", "SENT", "FAILED"],
        default: "NOT_SENT",
    },
    offerSentAt: { type: Date, default: null },
    offerError: { type: String, default: "" },
    remarks: { type: String, default: "", trim: true, maxlength: 1000 },
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });

HiringLeadSchema.index({ deletedAt: 1, createdAt: -1 });
HiringLeadSchema.index({ deletedAt: 1, callStatus: 1, finalStatus: 1 });
HiringLeadSchema.index({ deletedAt: 1, "callLogs.date": 1 });

exports.HiringLead = mongoose_1.default.models.HiringLead ||
    mongoose_1.default.model("HiringLead", HiringLeadSchema);
