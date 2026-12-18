"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AUTH_COOKIE_NAME = void 0;
exports.REFRESH_COOKIE_NAME = void 0;
exports.STAFF_ROLES = void 0;
exports.signAuthToken = signAuthToken;
exports.signRefreshToken = signRefreshToken;
exports.verifyAuthToken = verifyAuthToken;
exports.verifyRefreshToken = verifyRefreshToken;
exports.setAuthCookie = setAuthCookie;
exports.setAuthCookies = setAuthCookies;
exports.clearAuthCookie = clearAuthCookie;
exports.getOptionalUser = getOptionalUser;
exports.requireAuth = requireAuth;
exports.requireRole = requireRole;
exports.loadActiveUserMeta = loadActiveUserMeta;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = require("./db");
const cache_1 = require("./cache");
const route_utils_1 = require("./route-utils");
const User_1 = require("../models/User");
const Employee_1 = require("../models/Employee");
exports.AUTH_COOKIE_NAME = "hr_payroll_token";
exports.REFRESH_COOKIE_NAME = "hr_payroll_refresh";
exports.STAFF_ROLES = new Set(["ADMIN", "HR", "ACCOUNTS"]);
exports.ALL_ROLES = new Set(["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"]);
function getJwtSecret() {
    (0, route_utils_1.assertProductionSecret)("JWT_SECRET", process.env.JWT_SECRET, 16);
    return (process.env.JWT_SECRET ||
        "local-dev-jwt-secret-key-at-least-32-chars-long");
}
function getRefreshSecret() {
    return (process.env.JWT_REFRESH_SECRET ||
        `${getJwtSecret()}-refresh`);
}
function signAuthToken(payload) {
    return jsonwebtoken_1.default.sign(payload, getJwtSecret(), { expiresIn: "7d" });
}
function signRefreshToken(userId) {
    return jsonwebtoken_1.default.sign({ userId, type: "refresh" }, getRefreshSecret(), { expiresIn: "30d" });
}
function verifyAuthToken(token) {
    try {
        const decoded = jsonwebtoken_1.default.verify(token, getJwtSecret());
        if (!decoded.userId || !decoded.role || !exports.ALL_ROLES.has(decoded.role))
            return null;
        return decoded;
    }
    catch {
        return null;
    }
}
function verifyRefreshToken(token) {
    try {
        const decoded = jsonwebtoken_1.default.verify(token, getRefreshSecret());
        if (!decoded.userId || decoded.type !== "refresh")
            return null;
        return decoded;
    }
    catch {
        return null;
    }
}
function cookieOptions(maxAgeMs) {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: maxAgeMs,
    };
}
function setAuthCookie(res, token) {
    res.cookie(exports.AUTH_COOKIE_NAME, token, cookieOptions(7 * 24 * 60 * 60 * 1000));
}
function setAuthCookies(res, payload) {
    const accessToken = signAuthToken(payload);
    const refreshToken = signRefreshToken(payload.userId);
    res.cookie(exports.AUTH_COOKIE_NAME, accessToken, cookieOptions(7 * 24 * 60 * 60 * 1000));
    res.cookie(exports.REFRESH_COOKIE_NAME, refreshToken, cookieOptions(30 * 24 * 60 * 60 * 1000));
    return { accessToken, refreshToken };
}
function clearAuthCookie(res) {
    const baseOpts = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
    };
    res.clearCookie(exports.AUTH_COOKIE_NAME, baseOpts);
    res.clearCookie(exports.REFRESH_COOKIE_NAME, baseOpts);
}
function getOptionalUser(req) {
    const token = req.cookies?.[exports.AUTH_COOKIE_NAME];
    if (!token)
        return null;
    return verifyAuthToken(token);
}
async function loadActiveUserMeta(userId) {
    return (0, cache_1.getCachedUserMeta)(userId, async () => {
        await (0, db_1.connectDB)();
        const userDoc = await User_1.User.findById(userId)
            .select("isActive deletedAt role employeeId dob profilePhotoKey")
            .lean();
        if (!userDoc || !userDoc.isActive || userDoc.deletedAt) {
            return { isActive: false, deletedAt: userDoc?.deletedAt || new Date(), dob: "", profilePhotoKey: "", role: null, employeeId: null };
        }
        let dob = userDoc.dob || "";
        let profilePhotoKey = userDoc.profilePhotoKey || "";
        if ((!dob || !profilePhotoKey) && userDoc.employeeId) {
            const emp = await Employee_1.Employee.findById(userDoc.employeeId)
                .select("personal.dob personal.profilePhotoKey deletedAt status")
                .lean();
            if (!dob)
                dob = emp?.personal?.dob || "";
            if (!profilePhotoKey)
                profilePhotoKey = emp?.personal?.profilePhotoKey || "";
        }
        return {
            isActive: true,
            deletedAt: null,
            role: userDoc.role,
            employeeId: userDoc.employeeId ? String(userDoc.employeeId) : null,
            dob,
            profilePhotoKey,
        };
    });
}

async function resolveAuthenticatedUser(req, res) {
    const user = getOptionalUser(req);
    if (!user) {
        res.status(401).json({ error: "Unauthorized" });
        return null;
    }
    const meta = await loadActiveUserMeta(user.userId);
    if (!meta || !meta.isActive || meta.deletedAt) {
        clearAuthCookie(res);
        res.status(401).json({ error: "Session revoked or account disabled" });
        return null;
    }
    return {
        ...user,
        role: meta.role || user.role,
        employeeId: meta.employeeId ?? user.employeeId,
    };
}

function requireAuth(req, res, next) {
    resolveAuthenticatedUser(req, res)
        .then((user) => {
        if (!user)
            return;
        req.user = user;
        next();
    })
        .catch(next);
}
function requireRole(allowedRoles) {
    return (req, res, next) => {
        resolveAuthenticatedUser(req, res)
            .then((user) => {
            if (!user)
                return;
            if (!allowedRoles.includes(user.role)) {
                res
                    .status(403)
                    .json({ error: "Forbidden: insufficient role permissions" });
                return;
            }
            req.user = user;
            next();
        })
            .catch(next);
    };
}
