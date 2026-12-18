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
exports.User = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const UserSchema = new mongoose_1.Schema({
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: "", trim: true },
    dob: { type: String, default: "", trim: true },
    profilePhotoKey: { type: String, default: "" },
    birthdayWishSentYear: { type: Number, default: null },
    passwordHash: { type: String, required: true },
    passwordEnc: { type: String, default: "" },
    name: { type: String, required: true, trim: true },
    role: {
        type: String,
        enum: ["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"],
        required: true,
    },
    employeeId: { type: mongoose_1.Schema.Types.ObjectId, ref: "Employee", default: null },
    isActive: { type: Boolean, default: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    resetTokenHash: { type: String, default: null },
    resetTokenExpiry: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });
UserSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { deletedAt: null } });
UserSchema.index({ role: 1, isActive: 1 });
UserSchema.index({ employeeId: 1, role: 1, deletedAt: 1 });
UserSchema.index({ resetTokenHash: 1 }, { sparse: true });
exports.User = mongoose_1.default.models.User || mongoose_1.default.model("User", UserSchema);
