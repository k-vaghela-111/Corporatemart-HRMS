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
function hasGraphConfig() {
    return Boolean(
        process.env.AZURE_TENANT_ID &&
        process.env.AZURE_CLIENT_ID &&
        process.env.AZURE_CLIENT_SECRET &&
        (process.env.SENDER_EMAIL || process.env.MAIL_FROM)
    );
}
function hasSmtpConfig() {
    return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}
function getMailDriver() {
    const explicit = String(process.env.MAIL_DRIVER || "").trim().toLowerCase();
    if (explicit === "graph")
        return "graph";
    if (explicit === "smtp")
        return "smtp";
    if (explicit === "dev")
        return "dev";
    if (hasGraphConfig())
        return "graph";
    if (hasSmtpConfig())
        return "smtp";
    return "dev";
}
function extractEmailAddress(raw) {
    const str = String(raw || "").trim();
    const angle = /<([^>]+)>/.exec(str);
    return (angle ? angle[1] : str).trim();
}
function parseRecipients(to) {
    const list = Array.isArray(to) ? to : String(to || "").split(",");
    return list
        .map((addr) => extractEmailAddress(addr))
        .filter(Boolean)
        .map((address) => ({ emailAddress: { address } }));
}
let cachedGraphToken = null;
async function getGraphAccessToken({ forceRefresh = false } = {}) {
    const tenantId = String(process.env.AZURE_TENANT_ID || "").trim();
    const clientId = String(process.env.AZURE_CLIENT_ID || "").trim();
    const clientSecret = String(process.env.AZURE_CLIENT_SECRET || "").trim();
    if (!tenantId || !clientId || !clientSecret) {
        throw new Error("Microsoft Graph mail driver requires AZURE_TENANT_ID, AZURE_CLIENT_ID, and AZURE_CLIENT_SECRET.");
    }
    const cacheKey = `${tenantId}:${clientId}`;
    if (!forceRefresh && cachedGraphToken && cachedGraphToken.key === cacheKey && Date.now() < cachedGraphToken.expiresAt) {
        return cachedGraphToken.token;
    }
    const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`;
    const body = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        scope: "https://graph.microsoft.com/.default",
        grant_type: "client_credentials",
    });
    const res = await fetch(tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        signal: AbortSignal.timeout(15000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.access_token) {
        const msg = json.error_description || json.error || `HTTP ${res.status}`;
        throw new Error(`Microsoft Graph token request failed: ${msg}`);
    }
    const expiresInMs = Math.max(60, Number(json.expires_in || 3600)) * 1000;
    cachedGraphToken = {
        key: cacheKey,
        token: json.access_token,
        expiresAt: Date.now() + expiresInMs - 60_000,
    };
    return json.access_token;
}
async function sendViaGraph(options, senderEmail, retried = false) {
    const token = await getGraphAccessToken({ forceRefresh: retried });
    const recipients = parseRecipients(options.to);
    if (!recipients.length) {
        throw new Error("No valid recipient email address provided.");
    }
    const attachments = (options.attachments || []).map((a) => {
        const buf = Buffer.isBuffer(a.content) ? a.content : Buffer.from(a.content || "");
        const att = {
            "@odata.type": "#microsoft.graph.fileAttachment",
            name: String(a.filename || "attachment"),
            contentType: String(a.contentType || "application/octet-stream"),
            contentBytes: buf.toString("base64"),
        };
        if (a.cid) {
            att.isInline = true;
            att.contentId = String(a.cid);
        }
        return att;
    });
    const payload = {
        message: {
            subject: String(options.subject || ""),
            body: {
                contentType: options.html ? "HTML" : "Text",
                content: String(options.html || options.text || ""),
            },
            toRecipients: recipients,
            ...(attachments.length ? { attachments } : {}),
        },
        saveToSentItems: true,
    };
    const sendUrl = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(senderEmail)}/sendMail`;
    const res = await fetch(sendUrl, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000),
    });
    if (res.status === 401 && !retried) {
        cachedGraphToken = null;
        return sendViaGraph(options, senderEmail, true);
    }
    if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const code = errBody?.error?.code || `HTTP_${res.status}`;
        const msg = errBody?.error?.message || res.statusText || "Unknown Graph API error";
        throw new Error(`Microsoft Graph sendMail failed (${code}): ${msg}`);
    }
    return {
        messageId: `graph-${crypto_1.default.randomUUID()}`,
        driver: "graph",
        from: senderEmail,
    };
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
        const senderEmail = extractEmailAddress(process.env.SENDER_EMAIL || process.env.MAIL_FROM || process.env.SMTP_USER || "");
        const from = process.env.MAIL_FROM || (senderEmail ? `Corporate Mart HR <${senderEmail}>` : "HR Payroll <noreply@demo.local>");
        const driver = getMailDriver();
        if (driver === "graph") {
            if (DEMO_EMAIL_RE.test(toAddr)) {
                return { messageId: `skipped-demo-${Date.now()}`, driver: "skipped-demo" };
            }
            if (!senderEmail) {
                throw new Error("Microsoft Graph mail driver requires SENDER_EMAIL or MAIL_FROM.");
            }
            return sendViaGraph(options, senderEmail);
        }
        if (driver === "smtp") {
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
