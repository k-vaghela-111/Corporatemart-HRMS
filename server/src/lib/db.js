"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectDB = connectDB;
exports.withTransaction = withTransaction;
const mongoose_1 = __importDefault(require("mongoose"));
const globalCache = globalThis.__mongooseCache || (globalThis.__mongooseCache = { conn: null, promise: null });
async function connectDB() {
    if (globalCache.conn && mongoose_1.default.connection.readyState === 1) {
        return globalCache.conn;
    }
    if (!globalCache.promise) {
        const uri = process.env.MONGODB_URI ||
            "mongodb://127.0.0.1:27017/hr_payroll?replicaSet=rs0";
        globalCache.promise = mongoose_1.default.connect(uri, { maxPoolSize: 10 }).then((conn) => {
            globalCache.conn = conn;
            return conn;
        }).catch((err) => {
            globalCache.promise = null;
            throw err;
        });
    }
    return globalCache.promise;
}
async function withTransaction(fn) {
    await connectDB();
    const session = await mongoose_1.default.startSession();
    try {
        let result;
        await session.withTransaction(async () => {
            result = await fn(session);
        });
        return result;
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("Transaction numbers are only allowed on a replica set") ||
            msg.includes("Sessions are not supported")) {
            return await fn(null);
        }
        throw err;
    }
    finally {
        await session.endSession();
    }
}
