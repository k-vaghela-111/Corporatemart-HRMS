"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const path_1 = __importDefault(require("path"));
const dotenv_1 = __importDefault(require("dotenv"));
if (!process.env.MONGODB_URI) {
    dotenv_1.default.config({ path: path_1.default.resolve(__dirname, "../.env") });
}
const express_1 = __importDefault(require("express"));
const zlib_1 = __importDefault(require("zlib"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const db_1 = require("./lib/db");
const cache_1 = require("./lib/cache");
const auth_1 = __importDefault(require("./routes/auth"));
const users_1 = __importDefault(require("./routes/users"));
const files_1 = __importDefault(require("./routes/files"));
const onboarding_1 = __importDefault(require("./routes/onboarding"));
const employees_1 = __importDefault(require("./routes/employees"));
const attendance_1 = require("./routes/attendance");
const payroll_1 = require("./routes/payroll");
const popups_1 = __importDefault(require("./routes/popups"));
const policies_1 = __importDefault(require("./routes/policies"));
const tickets_1 = __importDefault(require("./routes/tickets"));
const leads_1 = __importDefault(require("./routes/leads"));
const admin_1 = __importDefault(require("./routes/admin"));
const pagarguru_1 = require("./routes/pagarguru");

const app = (0, express_1.default)();
app.set("trust proxy", 1);
app.disable("x-powered-by");

if (!process.env.VERCEL) {
    app.use("/api", (req, res, next) => {
        const acceptEncoding = String(req.headers["accept-encoding"] || "");
        if (!acceptEncoding.includes("gzip")) {
            next();
            return;
        }
        const origJson = res.json.bind(res);
        res.json = (body) => {
            if (res.headersSent)
                return origJson(body);
            const raw = Buffer.from(JSON.stringify(body));
            if (raw.length < 1024) {
                return origJson(body);
            }
            zlib_1.default.gzip(raw, { level: 1 }, (err, zipped) => {
                if (err || res.headersSent) {
                    res.setHeader("Content-Type", "application/json; charset=utf-8");
                    res.send(raw);
                    return;
                }
                res.setHeader("Content-Type", "application/json; charset=utf-8");
                res.setHeader("Content-Encoding", "gzip");
                res.setHeader("Vary", "Accept-Encoding");
                res.send(zipped);
            });
            return res;
        };
        next();
    });
}

const allowedOrigins = new Set(
    [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        process.env.CLIENT_URL,
        process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
        process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
            : undefined,
        ...(process.env.CORS_ALLOWED_ORIGINS
            ? process.env.CORS_ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean)
            : []),
    ].filter(Boolean)
);

app.use((0, helmet_1.default)());
app.use((0, cors_1.default)((req, cb) => {
    const origin = req.headers.origin;
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    const isSameHost = Boolean(origin && host && (origin === `https://${host}` || origin === `http://${host}`));
    const isLocalOrigin = Boolean(origin && process.env.NODE_ENV !== "production" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
    if (!origin || allowedOrigins.has(origin) || isSameHost || isLocalOrigin) {
        cb(null, { origin: true, credentials: true });
    }
    else {
        cb(null, { origin: false, credentials: true });
    }
}));
app.use((0, cookie_parser_1.default)());
app.use(express_1.default.json({ limit: "10mb" }));

app.get("/api/health", (_req, res) => {
    res.json({ ok: true, env: process.env.VERCEL ? "vercel" : "node" });
});

app.use("/api", async (_req, res, next) => {
    try {
        await (0, db_1.connectDB)();
        next();
    }
    catch (err) {
        console.error("Database connection error:", err);
        res.status(500).json({ error: "Database connection failed" });
    }
});

// Auto-invalidate dashboard cache after any successful data mutation across all modules
const SKIP_CACHE_INVALIDATION_RE = /^\/api\/(auth\/(login|logout|refresh|forgot-password)|notifications|popups\/[^/]+\/dismiss|files\/upload)/;
app.use("/api", (req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
        next();
        return;
    }
    res.on("finish", () => {
        if (res.statusCode >= 200 && res.statusCode < 400 && !SKIP_CACHE_INVALIDATION_RE.test(req.originalUrl || "")) {
            (0, cache_1.invalidateDashboardCache)();
        }
    });
    next();
});

app.use("/api/auth", auth_1.default);
app.use("/api/users", users_1.default);
app.use("/api/files", files_1.default);
app.use("/api/onboarding", onboarding_1.default);
app.use("/api/employees", employees_1.default);
app.use("/api/attendance", attendance_1.attendanceRouter);
app.use("/api/leaves", attendance_1.leavesRouter);
app.use("/api/holidays", attendance_1.holidaysRouter);
app.use("/api/payroll", payroll_1.payrollRouter);
app.use("/api/accounts", payroll_1.accountsRouter);
app.use("/api/slips", payroll_1.slipsRouter);
app.use("/api/popups", popups_1.default);
app.use("/api/policies", policies_1.default);
app.use("/api/tickets", tickets_1.default);
app.use("/api/leads", leads_1.default);
app.use("/api/integrations/pagarguru", pagarguru_1);
app.use("/api", admin_1.default);

app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found" });
});

app.use((err, _req, res, _next) => {
    const isMulter = err?.name === "MulterError";
    const status = Number(err?.status || err?.statusCode) || (isMulter ? (err?.code === "LIMIT_FILE_SIZE" ? 413 : 400) : (err?.name === "CastError" || err?.name === "ValidationError" ? 400 : 500));
    if (status >= 500) {
        console.error("Unhandled API error:", err);
    }
    const message = status >= 500 && process.env.NODE_ENV === "production"
        ? "Internal server error"
        : (err?.message || "Internal server error");
    res.status(status).json({ error: message });
});

module.exports = app;
module.exports.default = app;
