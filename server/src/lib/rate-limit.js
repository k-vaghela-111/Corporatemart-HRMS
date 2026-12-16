"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkRateLimit = checkRateLimit;
exports.getClientIp = getClientIp;
const db_1 = require("./db");
const RateLimit_1 = require("../models/RateLimit");
async function checkRateLimit(key, maxRequests, windowSeconds) {
    await (0, db_1.connectDB)();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + windowSeconds * 1000);
    const existing = await RateLimit_1.RateLimit.findOne({ key });
    if (!existing || existing.expiresAt < now) {
        await RateLimit_1.RateLimit.findOneAndUpdate({ key }, { $set: { count: 1, expiresAt } }, { upsert: true, new: true });
        return { allowed: true, remaining: maxRequests - 1 };
    }
    if (existing.count >= maxRequests) {
        return { allowed: false, remaining: 0 };
    }
    const updated = await RateLimit_1.RateLimit.findOneAndUpdate({ key }, { $inc: { count: 1 } }, { new: true });
    const count = updated?.count ?? existing.count + 1;
    return {
        allowed: count <= maxRequests,
        remaining: Math.max(0, maxRequests - count),
    };
}
function getClientIp(req) {
    const fwd = req.headers["x-forwarded-for"];
    if (typeof fwd === "string")
        return fwd.split(",")[0].trim();
    return req.ip || "127.0.0.1";
}
