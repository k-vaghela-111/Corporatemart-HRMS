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
exports.Settings = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const SettingsSchema = new mongoose_1.Schema({
    key: { type: String, default: "default", unique: true },
    companyName: { type: String, default: "Acme Technologies Pvt. Ltd." },
    companyAddress: {
        type: String,
        default: "Office No. 405, Shivalik Abaise, Near Shivalik Square-01, Anand Nagar, Ahmedabad - 380051",
    },
    companyEmail: { type: String, default: "hr@acmetech.demo" },
    companyPhone: { type: String, default: "+91 80 4000 1234" },
    companyLogoKey: { type: String, default: "" },
    weeklyOffDays: { type: [Number], default: [0] },
    alternateSaturdayOff: { type: Boolean, default: false },
    workingDaysMode: {
        type: String,
        enum: ["calendar_days", "working_days"],
        default: "calendar_days",
    },
    latePenaltyPerMarkPaise: { type: Number, default: 25000 }, // ₹250
    overtimeHourlyRatePaise: { type: Number, default: 30000 }, // ₹300/hr
    workStartTime: { type: String, default: "09:30" },
    workEndTime: { type: String, default: "18:30" },
    onboardingEnabled: { type: Boolean, default: true },
    onboardingPasscodeEnabled: { type: Boolean, default: false },
    onboardingPasscodeHash: { type: String, default: null },
    offerLetterTemplateText: { type: String, default: "" },
    offerLetterFileKey: { type: String, default: "" },
    offerLetterFileName: { type: String, default: "" },
}, { timestamps: true });
exports.Settings = mongoose_1.default.models.Settings || mongoose_1.default.model("Settings", SettingsSchema);
