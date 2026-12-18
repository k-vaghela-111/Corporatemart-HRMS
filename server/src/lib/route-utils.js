"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.asyncHandler = asyncHandler;
exports.isValidObjectId = isValidObjectId;
exports.validateObjectIdParam = validateObjectIdParam;
exports.escapeRegex = escapeRegex;
exports.sanitizeFilename = sanitizeFilename;
exports.waitUntilBackground = waitUntilBackground;
exports.assertProductionSecret = assertProductionSecret;
const mongoose_1 = require("mongoose");

/**
 * Wraps an async Express 4 route handler so rejected promises forward cleanly to next(err).
 */
function asyncHandler(fn) {
    return function wrappedAsyncHandler(req, res, next) {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}

function isValidObjectId(value) {
    return typeof value === "string" && mongoose_1.Types.ObjectId.isValid(value);
}

/**
 * Express middleware validating one or more route params are valid Mongo ObjectIds.
 */
function validateObjectIdParam(...paramNames) {
    return (req, res, next) => {
        for (const name of paramNames) {
            const val = req.params?.[name];
            if (!isValidObjectId(val)) {
                res.status(400).json({ error: `Invalid ${name} format` });
                return;
            }
        }
        next();
    };
}

function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeFilename(name, fallback = "file") {
    const base = String(name || fallback)
        .replace(/[\r\n"\\/;]+/g, "_")
        .replace(/\.\.+/g, ".")
        .trim();
    return base || fallback;
}

/**
 * Keeps non-blocking background promises alive on Vercel Serverless when request context is available.
 */
function waitUntilBackground(promise) {
    const p = Promise.resolve(promise).catch((err) => {
        console.error("Background task error:", err instanceof Error ? err.message : err);
    });
    try {
        const ctxSymbol = Symbol.for("@vercel/request-context");
        const ctx = globalThis[ctxSymbol]?.get?.();
        if (ctx && typeof ctx.waitUntil === "function") {
            ctx.waitUntil(p);
        }
    }
    catch {
        // Ignore outside Vercel runtime
    }
    return p;
}

function assertProductionSecret(name, value, minLength = 16) {
    if (process.env.NODE_ENV === "production") {
        if (!value || value.length < minLength) {
            throw new Error(`Security error: ${name} environment variable must be configured with at least ${minLength} characters in production.`);
        }
    }
}
