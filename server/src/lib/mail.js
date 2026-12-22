"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mailService = void 0;
const promises_1 = __importDefault(require("fs/promises"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const nodemailer_1 = __importDefault(require("nodemailer"));
function getMailDriver() {
    if (process.env.MAIL_DRIVER === "smtp")
        return "smtp";
    if (process.env.MAIL_DRIVER !== "dev" &&
        process.env.SMTP_HOST &&
        process.env.SMTP_USER &&
        process.env.SMTP_PASS) {
        return "smtp";
    }
    return "dev";
}
const SERVER_ROOT = path_1.default.resolve(__dirname, "../..");
function getDevMailDir() {
    if (process.env.DEV_MAIL_DIR) {
        return path_1.default.isAbsolute(process.env.DEV_MAIL_DIR)
            ? process.env.DEV_MAIL_DIR
            : path_1.default.resolve(SERVER_ROOT, process.env.DEV_MAIL_DIR);
    }
    if (process.env.VERCEL) {
        return "/tmp/hr-dev-emails";
    }
    return path_1.default.resolve(SERVER_ROOT, "./dev-emails");
}
let cachedSmtpTransporter = null;
let cachedSmtpKey = "";
function getSmtpTransporter() {
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE
        ? process.env.SMTP_SECURE === "true"
        : port === 465;
    const smtpUser = String(process.env.SMTP_USER || "").trim();
    const smtpPass = String(process.env.SMTP_PASS || "").replace(/\s+/g, "");
    const key = `${process.env.SMTP_HOST}:${port}:${secure}:${smtpUser}`;
    if (cachedSmtpTransporter && cachedSmtpKey === key) {
        return cachedSmtpTransporter;
    }
    cachedSmtpTransporter = nodemailer_1.default.createTransport({
        pool: true,
        maxConnections: 3,
        maxMessages: 100,
        host: String(process.env.SMTP_HOST || "").trim(),
        port,
        secure,
        auth: {
            user: smtpUser,
            pass: smtpPass,
        },
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 20000,
    });
    cachedSmtpKey = key;
    return cachedSmtpTransporter;
}
const DEMO_EMAIL_RE = /@(?:demo\.com|example\.com|test\.com|[^.]+\.(?:demo|local))$/i;

exports.mailService = {
    async send(options) {
        const toAddr = String(options.to || "").trim();
        const from = process.env.MAIL_FROM || (process.env.SMTP_USER ? `Corporate Mart <${process.env.SMTP_USER}>` : "HR Payroll <noreply@demo.local>");
        if (getMailDriver() === "smtp") {
            if (DEMO_EMAIL_RE.test(toAddr)) {
                return { messageId: `skipped-demo-${Date.now()}`, driver: "skipped-demo" };
            }
            const transporter = getSmtpTransporter();
            const info = await transporter.sendMail({
                from,
                to: options.to,
                subject: options.subject,
                html: options.html,
                text: options.text,
                headers: {
                    "X-Entity-Ref-ID": crypto_1.default.randomUUID(),
                },
                attachments: options.attachments?.map((a) => ({
                    filename: a.filename,
                    content: a.content,
                    contentType: a.contentType,
                    ...(a.cid ? { cid: a.cid } : {}),
                })),
            });
            return { messageId: info.messageId, driver: "smtp" };
        }
        const dir = getDevMailDir();
        await promises_1.default.mkdir(dir, { recursive: true });
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const savedAttachments = [];
        if (options.attachments?.length) {
            for (const att of options.attachments) {
                const attName = `${id}-${att.filename.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
                await promises_1.default.writeFile(path_1.default.join(dir, attName), att.content);
                savedAttachments.push(attName);
            }
        }
        const record = {
            id,
            from,
            to: options.to,
            subject: options.subject,
            html: options.html,
            attachments: savedAttachments,
            sentAt: new Date().toISOString(),
        };
        const jsonFile = `${id}.json`;
        await promises_1.default.writeFile(path_1.default.join(dir, jsonFile), JSON.stringify(record, null, 2), "utf8");
        return {
            messageId: `dev-${id}`,
            driver: "dev",
            previewFile: jsonFile,
        };
    },
};
