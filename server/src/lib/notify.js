"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createNotification = createNotification;
const db_1 = require("./db");
const Notification_1 = require("../models/Notification");
async function createNotification(params) {
    try {
        await (0, db_1.connectDB)();
        await Notification_1.Notification.create({
            userId: params.userId || null,
            targetRole: params.targetRole || null,
            title: params.title,
            message: params.message,
            type: params.type || "INFO",
            link: params.link || "",
            isRead: false,
        });
    }
    catch (err) {
        console.error("Failed to create notification:", err);
    }
}
