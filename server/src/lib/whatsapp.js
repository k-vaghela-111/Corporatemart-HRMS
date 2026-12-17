"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.whatsappService = void 0;
exports.normalizeWhatsAppNumber = normalizeWhatsAppNumber;
const promises_1 = __importDefault(require("fs/promises"));
const path_1 = __importDefault(require("path"));

function getWhatsAppDriver() {
    if (process.env.WHATSAPP_DRIVER === "meta")
        return "meta";
    if (process.env.WHATSAPP_DRIVER === "webhook")
        return "webhook";
    return "dev";
}

function normalizeWhatsAppNumber(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    if (!digits)
        return "";
    if (digits.length === 10)
        return `91${digits}`;
    return digits;
}

const SERVER_ROOT = path_1.default.resolve(__dirname, "../..");
function getDevWhatsAppDir() {
    if (process.env.VERCEL)
        return "/tmp/hr-dev-whatsapp";
    return path_1.default.resolve(SERVER_ROOT, "./dev-whatsapp");
}

exports.whatsappService = {
    async send(options) {
        const to = normalizeWhatsAppNumber(options.to);
        if (!to) {
            return { skipped: true, reason: "Missing phone number" };
        }
        const driver = getWhatsAppDriver();
        if (driver === "meta") {
            const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || "";
            const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || "";
            if (!phoneNumberId || !accessToken) {
                throw new Error("WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN are required when WHATSAPP_DRIVER=meta");
            }
            const res = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    messaging_product: "whatsapp",
                    to,
                    type: "text",
                    text: { body: options.message },
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error?.message || `WhatsApp Meta API failed (${res.status})`);
            }
            return { driver: "meta", to, messageId: data.messages?.[0]?.id || "sent" };
        }
        if (driver === "webhook") {
            const url = process.env.WHATSAPP_WEBHOOK_URL || "";
            if (!url) {
                throw new Error("WHATSAPP_WEBHOOK_URL is required when WHATSAPP_DRIVER=webhook");
            }
            const headers = { "Content-Type": "application/json" };
            if (process.env.WHATSAPP_WEBHOOK_TOKEN) {
                headers.Authorization = `Bearer ${process.env.WHATSAPP_WEBHOOK_TOKEN}`;
            }
            const res = await fetch(url, {
                method: "POST",
                headers,
                body: JSON.stringify({
                    to,
                    recipientRole: options.recipientRole || "EMPLOYEE",
                    message: options.message,
                    metadata: options.metadata || {},
                }),
            });
            if (!res.ok) {
                throw new Error(`WhatsApp webhook failed (${res.status})`);
            }
            return { driver: "webhook", to };
        }
        // Dev mode: save JSON preview locally
        const dir = getDevWhatsAppDir();
        await promises_1.default.mkdir(dir, { recursive: true });
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const record = {
            id,
            to,
            recipientRole: options.recipientRole || "EMPLOYEE",
            message: options.message,
            metadata: options.metadata || {},
            sentAt: new Date().toISOString(),
        };
        const file = `${id}.json`;
        await promises_1.default.writeFile(path_1.default.join(dir, file), JSON.stringify(record, null, 2), "utf8");
        return { driver: "dev", to, previewFile: file };
    },
};
