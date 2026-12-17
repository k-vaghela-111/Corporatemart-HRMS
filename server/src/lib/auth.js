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
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
exports.AUTH_COOKIE_NAME = "hr_payroll_token";
exports.REFRESH_COOKIE_NAME = "hr_payroll_refresh";
exports.STAFF_ROLES = new Set(["ADMIN", "HR", "ACCOUNTS"]);
exports.ALL_ROLES = new Set(["ADMIN", "HR", "ACCOUNTS", "EMPLOYEE"]);
function getJwtSecret() {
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
function requireAuth(req, res, next) {
    const user = getOptionalUser(req);
    if (!user) {
        res.status(401).json({ error: "Unauthorized" });
        return;
    }
    req.user = user;
    next();
}
function requireRole(allowedRoles) {
    return (req, res, next) => {
        const user = getOptionalUser(req);
        if (!user) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }
        if (!allowedRoles.includes(user.role)) {
            res
                .status(403)
                .json({ error: "Forbidden: insufficient role permissions" });
            return;
        }
        req.user = user;
        next();
    };
}
