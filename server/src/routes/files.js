"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const storage_1 = require("../lib/storage");
const auth_1 = require("../lib/auth");
const rate_limit_1 = require("../lib/rate-limit");
const route_utils_1 = require("../lib/route-utils");
const db_1 = require("../lib/db");
const Settings_1 = require("../models/Settings");
const Employee_1 = require("../models/Employee");
const Policy_1 = require("../models/Policy");
const branch_1 = require("../lib/branch");
const router = (0, express_1.Router)();
const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: storage_1.MAX_FILE_SIZE_BYTES },
    fileFilter: (_req, file, cb) => {
        if (storage_1.ALLOWED_MIME_TYPES.includes(file.mimetype)) {
            cb(null, true);
        }
        else {
            cb(new Error("Only PDF, JPG, and PNG files are allowed."));
        }
    },
});
router.post("/upload", upload.single("file"), async (req, res) => {
    try {
        const ip = (0, rate_limit_1.getClientIp)(req);
        const rl = await (0, rate_limit_1.checkRateLimit)(`upload:${ip}`, 40, 300);
        if (!rl.allowed) {
            res.status(429).json({ error: "Too many upload requests." });
            return;
        }
        const folder = req.body.folder === "company"
            ? "company"
            : req.body.folder === "policies"
                ? "policies"
                : req.body.folder === "tickets"
                    ? "tickets"
                    : req.body.folder === "avatars"
                        ? "avatars"
                        : "onboarding";
        const user = (0, auth_1.getOptionalUser)(req);
        if (folder === "company" && (!user || user.role !== "ADMIN")) {
            res.status(403).json({ error: "Forbidden" });
            return;
        }
        if (folder === "policies" && (!user || !["ADMIN", "HR"].includes(user.role))) {
            res.status(403).json({ error: "Forbidden" });
            return;
        }
        if (folder === "tickets" && !user) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }
        if (folder === "avatars" && !user) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }
        if (folder === "onboarding" && !user) {
            await (0, db_1.connectDB)();
            const settings = await Settings_1.Settings.findOne({ key: "default" }).lean();
            if (settings && !settings.onboardingEnabled) {
                res.status(403).json({ error: "Onboarding is currently closed" });
                return;
            }
        }
        if (!req.file) {
            res.status(400).json({ error: "No file uploaded" });
            return;
        }
        (0, storage_1.validateFileMeta)(req.file.mimetype, req.file.size);
        (0, storage_1.validateFileMagicBytes)(req.file.buffer, req.file.mimetype);
        if (folder === "avatars" && req.file.mimetype === "application/pdf") {
            res.status(400).json({ error: "Profile photo must be a JPG or PNG image" });
            return;
        }
        const rawKey = (0, storage_1.generateSafeKey)(folder, req.file.originalname, req.file.mimetype);
        const key = folder === "tickets"
            ? `tickets/${user.userId}-${rawKey.replace(/^tickets\//, "")}`
            : rawKey;
        await storage_1.storageService.saveBuffer(key, req.file.buffer, req.file.mimetype);
        res.json({ ok: true, key });
    }
    catch (err) {
        res.status(400).json({
            error: err instanceof Error ? err.message : "Upload failed",
        });
    }
});
function detectContentType(key) {
    const lower = key.toLowerCase();
    if (lower.endsWith(".pdf"))
        return "application/pdf";
    if (lower.endsWith(".png"))
        return "image/png";
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg"))
        return "image/jpeg";
    if (lower.endsWith(".webm"))
        return "video/webm";
    if (lower.endsWith(".mp4"))
        return "video/mp4";
    if (lower.endsWith(".mov"))
        return "video/quicktime";
    return "application/octet-stream";
}
router.get("/*", async (req, res) => {
    try {
        const key = decodeURIComponent(req.path.replace(/^\/+/, ""));
        const exp = String(req.query.exp || "");
        const sig = String(req.query.sig || "");
        let user = (0, auth_1.getOptionalUser)(req);
        const hasValidSig = exp && sig && (0, storage_1.verifyLocalToken)(key, exp, sig);
        if (!user && !hasValidSig) {
            user = await (0, auth_1.resolveUserFromRefreshCookie)(req, res);
        }
        if (!user && !hasValidSig) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }
        if (!hasValidSig && user) {
            if (key.startsWith("tickets/") &&
                user.role !== "ADMIN" &&
                !user.isDeveloper &&
                !key.startsWith(`tickets/${user.userId}-`)) {
                res.status(403).json({ error: "Forbidden" });
                return;
            }
            if (user.role === "EMPLOYEE" && key.startsWith("policies/")) {
                await (0, db_1.connectDB)();
                const emp = user.employeeId
                    ? await Employee_1.Employee.findOne({ _id: user.employeeId, deletedAt: null }).select("branch").lean()
                    : null;
                if (!emp) {
                    res.status(403).json({ error: "Forbidden" });
                    return;
                }
                const empBranch = (0, branch_1.normalizeBranch)(emp.branch);
                const allowedPolicy = await Policy_1.Policy.exists(
                    (0, branch_1.mergeBranchFilter)({ deletedAt: null, isActive: true, targetRoles: "EMPLOYEE", attachmentKey: key }, empBranch)
                );
                if (!allowedPolicy) {
                    res.status(403).json({ error: "Forbidden" });
                    return;
                }
            }
            if (user.role === "EMPLOYEE" &&
                !key.startsWith("company/") &&
                !key.startsWith("policies/") &&
                !(user.isDeveloper && key.startsWith("tickets/")) &&
                !key.startsWith(`tickets/${user.userId}-`) &&
                (!user.employeeId || !key.includes(user.employeeId))) {
                res.status(403).json({ error: "Forbidden" });
                return;
            }
            if (user.role === "ACCOUNTS" && key.startsWith("onboarding/")) {
                res.status(403).json({ error: "Forbidden: use signed document link" });
                return;
            }
        }
        const buffer = await storage_1.storageService.readBuffer(key);
        const safeName = (0, route_utils_1.sanitizeFilename)(key.split("/").pop() || "file");
        const contentType = detectContentType(key);
        res.setHeader("Content-Type", contentType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
        res.setHeader("Cache-Control", "private, max-age=300");
        res.setHeader("Accept-Ranges", "bytes");
        const range = req.headers.range;
        if (range && contentType.startsWith("video/")) {
            const match = /^bytes=(\d+)-(\d*)$/.exec(range);
            if (match) {
                const start = Number(match[1]);
                const end = match[2] ? Math.min(Number(match[2]), buffer.length - 1) : buffer.length - 1;
                if (start <= end && start < buffer.length) {
                    const chunk = buffer.subarray(start, end + 1);
                    res.status(206);
                    res.setHeader("Content-Range", `bytes ${start}-${end}/${buffer.length}`);
                    res.setHeader("Content-Length", String(chunk.length));
                    res.send(chunk);
                    return;
                }
            }
        }
        res.send(buffer);
    }
    catch {
        res.status(404).json({ error: "File not found" });
    }
});
exports.default = router;
