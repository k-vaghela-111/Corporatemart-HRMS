"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AUTH_COOKIE_NAME = void 0;
exports.REFRESH_COOKIE_NAME = void 0;
exports.STAFF_ROLES = void 0;
exports.AUTH_COOKIE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
exports.REFRESH_COOKIE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
exports.SESSION_COOKIE_TTL_MS = 24 * 60 * 60 * 1000;
exports.resolveUserFromRefreshCookie = resolveUserFromRefreshCookie;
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
exports.isDeveloperUser = isDeveloperUser;
exports.DEVELOPER_EMAIL = String(process.env.DEVELOPER_EMAIL || "karmrajsinh.vaghela@corporatemart.com").trim().toLowerCase();
function isDeveloperUser(user) {
    return Boolean(user?.email && String(user.email).trim().toLowerCase() === exports.DEVELOPER_EMAIL);
}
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
function signAuthToken(payload, rememberMe = true) {
    const clean = { ...payload, remember: Boolean(rememberMe) };
    return jsonwebtoken_1.default.sign(clean, getJwtSecret(), { expiresIn: rememberMe ? "30d" : "1d" });
}
function signRefreshToken(userId, rememberMe = true) {
    return jsonwebtoken_1.default.sign({ userId, type: "refresh", remember: Boolean(rememberMe) }, getRefreshSecret(), { expiresIn: rememberMe ? "30d" : "1d" });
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
function isSecureRequest(req) {
    if (req) {
        if (req.secure)
            return true;
        const proto = String(req.headers?.["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
        if (proto === "https")
            return true;
        const host = String(req.headers?.["x-forwarded-host"] || req.headers?.host || "").toLowerCase();
        if (host.startsWith("localhost") || host.startsWith("127.0.0.1"))
            return false;
    }
    return process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
}
function cookieOptions(maxAgeMs, req) {
    const opts = {
        httpOnly: true,
        secure: isSecureRequest(req),
        sameSite: "lax",
        path: "/",
    };
    if (typeof maxAgeMs === "number" && maxAgeMs > 0) {
        opts.maxAge = maxAgeMs;
        opts.expires = new Date(Date.now() + maxAgeMs);
    }
    return opts;
}
function setAuthCookie(res, token, req) {
    res.cookie(exports.AUTH_COOKIE_NAME, token, cookieOptions(exports.AUTH_COOKIE_TTL_MS, req));
}
function setAuthCookies(res, payload, options = {}, req) {
    const rememberMe = options?.rememberMe !== false;
    const accessToken = signAuthToken(payload, rememberMe);
    const refreshToken = signRefreshToken(payload.userId, rememberMe);
    const ttl = rememberMe ? exports.AUTH_COOKIE_TTL_MS : undefined;
    const refreshTtl = rememberMe ? exports.REFRESH_COOKIE_TTL_MS : undefined;
    res.cookie(exports.AUTH_COOKIE_NAME, accessToken, cookieOptions(ttl, req));
    res.cookie(exports.REFRESH_COOKIE_NAME, refreshToken, cookieOptions(refreshTtl, req));
    return { accessToken, refreshToken };
}
function clearAuthCookie(res, req) {
    const baseOpts = {
        httpOnly: true,
        secure: isSecureRequest(req),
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

async function resolveUserFromRefreshCookie(req, res) {
    const refreshToken = req.cookies?.[exports.REFRESH_COOKIE_NAME];
    if (!refreshToken)
        return null;
    const decoded = verifyRefreshToken(refreshToken);
    if (!decoded)
        return null;
    await (0, db_1.connectDB)();
    const user = await User_1.User.findOne({
        _id: decoded.userId,
        deletedAt: null,
        isActive: true,
    })
        .select("email name role employeeId")
        .lean();
    if (!user || !exports.ALL_ROLES.has(user.role))
        return null;
    const payload = {
        userId: String(user._id),
        email: user.email,
        name: user.name,
        role: user.role,
        employeeId: user.employeeId ? String(user.employeeId) : undefined,
        isDeveloper: isDeveloperUser(user),
    };
    const rememberMe = decoded.remember !== false;
    setAuthCookies(res, payload, { rememberMe }, req);
    return { ...payload, remember: rememberMe };
}

async function resolveAuthenticatedUser(req, res) {
    const user = getOptionalUser(req);
    if (!user) {
        const refreshed = await resolveUserFromRefreshCookie(req, res);
        if (!refreshed) {
            res.status(401).json({ error: "Unauthorized" });
            return null;
        }
        return refreshed;
    }
    const meta = await loadActiveUserMeta(user.userId);
    if (!meta || !meta.isActive || meta.deletedAt) {
        clearAuthCookie(res, req);
        res.status(401).json({ error: "Session revoked or account disabled" });
        return null;
    }
    return {
        ...user,
        role: meta.role || user.role,
        employeeId: meta.employeeId ?? user.employeeId,
        isDeveloper: isDeveloperUser(user),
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
