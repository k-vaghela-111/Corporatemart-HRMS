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
exports.AttendanceLock = exports.Attendance = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const AttendanceSchema = new mongoose_1.Schema({
    employeeId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "Employee",
        required: true,
    },
    date: { type: String, required: true },
    month: { type: String, required: true, index: true },
    status: {
        type: String,
        enum: [
            "PRESENT",
            "ABSENT",
            "HALF_DAY",
            "PAID_LEAVE",
            "UNPAID_LEAVE",
            "WEEKLY_OFF",
            "HOLIDAY",
            "WFH",
        ],
        required: true,
    },
    inTime: { type: String, default: "" },
    outTime: { type: String, default: "" },
    overtimeHours: { type: Number, default: 0 },
    lateMark: { type: Boolean, default: false },
    earlyGoing: { type: Boolean, default: false },
    wfhCheckIn: {
        time: { type: String, default: "" },
        punchedAt: { type: Date, default: null },
        photoKey: { type: String, default: "" },
        lat: { type: Number, default: null },
        lng: { type: Number, default: null },
        accuracy: { type: Number, default: null },
        locationLabel: { type: String, default: "" },
        userAgent: { type: String, default: "" },
    },
    wfhCheckOut: {
        time: { type: String, default: "" },
        punchedAt: { type: Date, default: null },
        photoKey: { type: String, default: "" },
        lat: { type: Number, default: null },
        lng: { type: Number, default: null },
        accuracy: { type: Number, default: null },
        locationLabel: { type: String, default: "" },
        userAgent: { type: String, default: "" },
    },
    remarks: { type: String, default: "" },
    updatedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });
AttendanceSchema.index({ employeeId: 1, date: 1 }, { unique: true });
AttendanceSchema.index({ month: 1, employeeId: 1 });
AttendanceSchema.index({ date: 1, status: 1 });
exports.Attendance = mongoose_1.default.models.Attendance ||
    mongoose_1.default.model("Attendance", AttendanceSchema);
const AttendanceLockSchema = new mongoose_1.Schema({
    month: { type: String, required: true, unique: true },
    isLocked: { type: Boolean, default: false },
    lockedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    lockedAt: Date,
    unlockedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    unlockedAt: Date,
    unlockReason: String,
}, { timestamps: true });
exports.AttendanceLock = mongoose_1.default.models.AttendanceLock ||
    mongoose_1.default.model("AttendanceLock", AttendanceLockSchema);
