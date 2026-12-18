"use strict";
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) result[k] = mod[k];
    result["default"] = mod;
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Announcement = void 0;
const mongoose_1 = __importStar(require("mongoose"));

const AnnouncementSchema = new mongoose_1.Schema({
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 1500 },
    category: {
        type: String,
        enum: ["GENERAL", "DINNER", "PICNIC", "MEETING", "CELEBRATION", "URGENT", "NEW_JOINER"],
        default: "GENERAL",
        index: true,
    },
    eventDate: { type: String, default: "" },
    eventFromDate: { type: String, default: "" },
    eventToDate: { type: String, default: "" },
    eventStartTime: { type: String, default: "" },
    eventEndTime: { type: String, default: "" },
    targetRoles: {
        type: [String],
        default: ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"],
    },
    isActive: { type: Boolean, default: true, index: true },
    expiresAt: { type: Date, default: null },
    meta: { type: mongoose_1.Schema.Types.Mixed, default: {} },
    dismissedBy: [{ type: mongoose_1.Schema.Types.ObjectId, ref: "User" }],
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
    createdByName: { type: String, default: "Admin" },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });

AnnouncementSchema.index({ deletedAt: 1, isActive: 1, createdAt: -1 });
AnnouncementSchema.index({ targetRoles: 1, isActive: 1 });
AnnouncementSchema.index({ deletedAt: 1, isActive: 1, targetRoles: 1, expiresAt: 1, createdAt: -1 });

exports.Announcement = mongoose_1.default.models.Announcement ||
    mongoose_1.default.model("Announcement", AnnouncementSchema);
