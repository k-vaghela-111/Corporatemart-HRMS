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
    const updated = await RateLimit_1.RateLimit.findOneAndUpdate(
        { key },
        [
            {
                $set: {
                    key,
                    count: {
                        $cond: [
                            { $or: [{ $eq: [{ $ifNull: ["$expiresAt", null] }, null] }, { $lt: ["$expiresAt", now] }] },
                            1,
                            { $add: [{ $ifNull: ["$count", 0] }, 1] },
                        ],
                    },
                    expiresAt: {
                        $cond: [
                            { $or: [{ $eq: [{ $ifNull: ["$expiresAt", null] }, null] }, { $lt: ["$expiresAt", now] }] },
                            expiresAt,
                            "$expiresAt",
                        ],
                    },
                },
            },
        ],
        { upsert: true, returnDocument: "after", updatePipeline: true }
    ).lean();
    const count = updated?.count ?? 1;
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
