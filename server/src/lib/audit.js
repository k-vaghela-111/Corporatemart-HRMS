"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordAuditLog = recordAuditLog;
const db_1 = require("./db");
const AuditLog_1 = require("../models/AuditLog");
async function recordAuditLog(params) {
    try {
        await (0, db_1.connectDB)();
        await AuditLog_1.AuditLog.create({
            actorId: params.actor && "userId" in params.actor ? params.actor.userId || null : null,
            actorName: params.actor?.name || "System",
            actorRole: params.actor?.role || "SYSTEM",
            action: params.action,
            entityType: params.entityType,
            entityId: params.entityId || "",
            details: params.details || {},
            ip: params.ip || "",
        });
    }
    catch (err) {
        console.error("Failed to record audit log:", err);
    }
}
