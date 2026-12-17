"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.storageService = exports.MAX_FILE_SIZE_BYTES = exports.ALLOWED_MIME_TYPES = void 0;
exports.verifyLocalToken = verifyLocalToken;
exports.validateFileMeta = validateFileMeta;
exports.generateSafeKey = generateSafeKey;
const promises_1 = __importDefault(require("fs/promises"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const client_s3_1 = require("@aws-sdk/client-s3");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const db_1 = require("./db");
const StoredFile_1 = require("../models/StoredFile");
exports.ALLOWED_MIME_TYPES = [
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
];
exports.MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
function getDriver() {
    return process.env.STORAGE_DRIVER === "s3" ? "s3" : "local";
}
const SERVER_ROOT = path_1.default.resolve(__dirname, "../..");
function getLocalUploadRoot() {
    if (process.env.LOCAL_UPLOAD_DIR) {
        return path_1.default.isAbsolute(process.env.LOCAL_UPLOAD_DIR)
            ? process.env.LOCAL_UPLOAD_DIR
            : path_1.default.resolve(SERVER_ROOT, process.env.LOCAL_UPLOAD_DIR);
    }
    if (process.env.VERCEL) {
        return "/tmp/hr-uploads";
    }
    return path_1.default.resolve(SERVER_ROOT, "./uploads");
}
function getS3Client() {
    const bucket = process.env.S3_BUCKET || "";
    if (!bucket)
        throw new Error("S3_BUCKET is not configured");
    const client = new client_s3_1.S3Client({
        region: process.env.S3_REGION || "auto",
        endpoint: process.env.S3_ENDPOINT || undefined,
        credentials: {
            accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
            secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
        },
    });
    return { client, bucket };
}
function signLocalToken(key, expiresAt) {
    const secret = process.env.JWT_SECRET || "local-dev-upload-secret";
    return crypto_1.default
        .createHmac("sha256", secret)
        .update(`${key}:${expiresAt}`)
        .digest("hex");
}
function verifyLocalToken(key, expiresAtStr, sig) {
    const expiresAt = Number(expiresAtStr);
    if (!expiresAt || Date.now() > expiresAt)
        return false;
    const expected = signLocalToken(key, expiresAt);
    try {
        return crypto_1.default.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
    }
    catch {
        return false;
    }
}
function validateFileMeta(mimeType, sizeBytes) {
    if (!exports.ALLOWED_MIME_TYPES.includes(mimeType)) {
        throw new Error("Invalid file type. Only PDF, JPG, and PNG are allowed.");
    }
    if (sizeBytes <= 0 || sizeBytes > exports.MAX_FILE_SIZE_BYTES) {
        throw new Error("File size must be between 1 byte and 5 MB.");
    }
}
function generateSafeKey(folder, originalName, mimeType) {
    const cleanFolder = folder.replace(/[^a-zA-Z0-9_-]/g, "");
    const extFromMime = mimeType === "application/pdf"
        ? "pdf"
        : mimeType === "image/png"
            ? "png"
            : "jpg";
    const safeBase = path_1.default
        .basename(originalName, path_1.default.extname(originalName))
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 24);
    const rand = crypto_1.default.randomBytes(12).toString("hex");
    return `${cleanFolder}/${Date.now()}-${rand}-${safeBase || "file"}.${extFromMime}`;
}
exports.storageService = {
    async saveBuffer(key, buffer, contentType) {
        if (getDriver() === "s3") {
            const { client, bucket } = getS3Client();
            await client.send(new client_s3_1.PutObjectCommand({
                Bucket: bucket,
                Key: key,
                Body: buffer,
                ContentType: contentType,
            }));
            return;
        }
        // Persist in MongoDB so uploads & slips remain accessible across Vercel serverless instances
        try {
            await (0, db_1.connectDB)();
            await StoredFile_1.StoredFile.findOneAndUpdate({ key }, { $set: { key, contentType: contentType || "application/octet-stream", data: buffer } }, { upsert: true });
        }
        catch (err) {
            if (process.env.VERCEL)
                throw err;
        }
        if (!process.env.VERCEL) {
            const safePath = path_1.default.resolve(getLocalUploadRoot(), key);
            if (!safePath.startsWith(getLocalUploadRoot())) {
                throw new Error("Invalid file key path");
            }
            await promises_1.default.mkdir(path_1.default.dirname(safePath), { recursive: true });
            await promises_1.default.writeFile(safePath, buffer);
        }
    },
    async readBuffer(key) {
        if (getDriver() === "s3") {
            const { client, bucket } = getS3Client();
            const res = await client.send(new client_s3_1.GetObjectCommand({ Bucket: bucket, Key: key }));
            const bytes = await res.Body?.transformToByteArray();
            if (!bytes)
                throw new Error("File not found in S3");
            return Buffer.from(bytes);
        }
        if (!process.env.VERCEL) {
            const safePath = path_1.default.resolve(getLocalUploadRoot(), key);
            if (safePath.startsWith(getLocalUploadRoot())) {
                try {
                    return await promises_1.default.readFile(safePath);
                }
                catch {
                    // Fallback to MongoDB StoredFile
                }
            }
        }
        await (0, db_1.connectDB)();
        const stored = await StoredFile_1.StoredFile.findOne({ key }).lean();
        if (stored?.data) {
            if (Buffer.isBuffer(stored.data))
                return stored.data;
            if (typeof stored.data.value === "function")
                return Buffer.from(stored.data.value(true));
            return Buffer.from(stored.data.buffer || stored.data);
        }
        throw new Error("File not found");
    },
    async getSignedReadUrl(key) {
        if (getDriver() === "s3") {
            const { client, bucket } = getS3Client();
            return (0, s3_request_presigner_1.getSignedUrl)(client, new client_s3_1.GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 300 });
        }
        const expiresAt = Date.now() + 5 * 60 * 1000;
        const sig = signLocalToken(key, expiresAt);
        return `/api/files/${encodeURIComponent(key)}?exp=${expiresAt}&sig=${sig}`;
    },
};
