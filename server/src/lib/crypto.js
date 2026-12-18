"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.encryptField = encryptField;
exports.decryptField = decryptField;
exports.hashField = hashField;
exports.maskAadhaar = maskAadhaar;
exports.maskPan = maskPan;
exports.maskAccount = maskAccount;
const crypto_1 = __importDefault(require("crypto"));
const route_utils_1 = require("./route-utils");
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
function getEncryptionKey() {
    const hex = process.env.ENCRYPTION_KEY;
    if (!hex || hex.length < 64) {
        (0, route_utils_1.assertProductionSecret)("ENCRYPTION_KEY", hex || "", 64);
        // Deterministic dev fallback only if env is missing in non-production
        return crypto_1.default
            .createHash("sha256")
            .update(process.env.JWT_SECRET || "dev-fallback-encryption-key")
            .digest();
    }
    return Buffer.from(hex.slice(0, 64), "hex");
}
/**
 * Encrypt sensitive string using AES-256-GCM.
 * Format: ivHex:authTagHex:cipherHex
 */
function encryptField(plainText) {
    if (!plainText)
        return "";
    const key = getEncryptionKey();
    const iv = crypto_1.default.randomBytes(IV_LENGTH);
    const cipher = crypto_1.default.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([
        cipher.update(plainText, "utf8"),
        cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}
/**
 * Decrypt AES-256-GCM encrypted string.
 */
function decryptField(cipherText) {
    if (!cipherText)
        return "";
    const parts = cipherText.split(":");
    if (parts.length !== 3)
        return "";
    const [ivHex, tagHex, dataHex] = parts;
    const key = getEncryptionKey();
    const decipher = crypto_1.default.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataHex, "hex")),
        decipher.final(),
    ]);
    return decrypted.toString("utf8");
}
/**
 * Create a normalized SHA-256 hash for duplicate checking without storing plaintext.
 */
function hashField(value) {
    return crypto_1.default
        .createHash("sha256")
        .update(value.trim().toUpperCase())
        .digest("hex");
}
function maskAadhaar(aadhaar) {
    const clean = aadhaar.replace(/\D/g, "");
    if (clean.length < 4)
        return "XXXX-XXXX-XXXX";
    return `XXXX-XXXX-${clean.slice(-4)}`;
}
function maskPan(pan) {
    const clean = pan.trim().toUpperCase();
    if (clean.length !== 10)
        return "XXXXXX1234";
    return `${clean.slice(0, 2)}XXXX${clean.slice(6)}`;
}
function maskAccount(account) {
    const clean = account.trim();
    if (clean.length <= 4)
        return "XXXX";
    return `${"X".repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}
