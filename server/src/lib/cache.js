"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCachedSettings = getCachedSettings;
exports.invalidateSettingsCache = invalidateSettingsCache;
exports.getCachedUserMeta = getCachedUserMeta;
exports.invalidateUserMetaCache = invalidateUserMetaCache;
exports.getCachedDashboard = getCachedDashboard;
exports.invalidateDashboardCache = invalidateDashboardCache;
exports.getCachedTodayBirthdays = getCachedTodayBirthdays;
exports.invalidateBirthdayCache = invalidateBirthdayCache;
exports.getCachedLeadsCounts = getCachedLeadsCounts;
exports.invalidateLeadsCountsCache = invalidateLeadsCountsCache;

const db_1 = require("./db");
const Settings_1 = require("../models/Settings");

const SETTINGS_TTL_MS = 300_000;
let cachedSettings = null;
let cachedAt = 0;

/**
 * Returns the default Settings document from an in-memory TTL cache (60s)
 * to avoid repeated MongoDB Atlas roundtrips on hot endpoints.
 */
async function getCachedSettings(options = {}) {
    const now = Date.now();
    if (!options.force && cachedSettings && now - cachedAt < SETTINGS_TTL_MS) {
        return cachedSettings;
    }
    await (0, db_1.connectDB)();
    let doc = await Settings_1.Settings.findOne({ key: "default" }).lean();
    if (!doc) {
        doc = (await Settings_1.Settings.create({ key: "default" })).toObject();
    }
    cachedSettings = doc;
    cachedAt = now;
    return doc;
}

function invalidateSettingsCache() {
    cachedSettings = null;
    cachedAt = 0;
}

const USER_META_TTL_MS = 180_000;
const userMetaCache = new Map();

async function getCachedUserMeta(userId, loader) {
    const key = String(userId);
    const now = Date.now();
    const hit = userMetaCache.get(key);
    if (hit && now - hit.at < USER_META_TTL_MS) {
        return hit.val;
    }
    const val = await loader();
    if (userMetaCache.size > 500) {
        userMetaCache.clear();
    }
    userMetaCache.set(key, { val, at: now });
    return val;
}

function invalidateUserMetaCache(userId) {
    if (userId)
        userMetaCache.delete(String(userId));
    else
        userMetaCache.clear();
}

const DASHBOARD_TTL_MS = 120_000;
const MAX_DASHBOARD_CACHE_ENTRIES = 50;
const dashboardCache = new Map();

async function getCachedDashboard(cacheKey, loader) {
    const now = Date.now();
    const hit = dashboardCache.get(cacheKey);
    if (hit && now - hit.at < DASHBOARD_TTL_MS) {
        return hit.val;
    }
    const val = await loader();
    if (dashboardCache.size >= MAX_DASHBOARD_CACHE_ENTRIES) {
        for (const [k, entry] of dashboardCache.entries()) {
            if (now - entry.at >= DASHBOARD_TTL_MS) {
                dashboardCache.delete(k);
            }
        }
        if (dashboardCache.size >= MAX_DASHBOARD_CACHE_ENTRIES) {
            const firstKey = dashboardCache.keys().next().value;
            if (firstKey !== undefined)
                dashboardCache.delete(firstKey);
        }
    }
    dashboardCache.set(cacheKey, { val, at: now });
    return val;
}

function invalidateDashboardCache() {
    dashboardCache.clear();
    leadsCountsCache.clear();
}

const LEADS_COUNTS_TTL_MS = 60_000;
const leadsCountsCache = new Map();

async function getCachedLeadsCounts(branch, loader) {
    const key = String(branch || "AHMEDABAD");
    const now = Date.now();
    const hit = leadsCountsCache.get(key);
    if (hit && now - hit.at < LEADS_COUNTS_TTL_MS) {
        return hit.val;
    }
    const val = await loader();
    leadsCountsCache.set(key, { val, at: now });
    return val;
}

function invalidateLeadsCountsCache() {
    leadsCountsCache.clear();
}

const BIRTHDAY_TTL_MS = 300_000;
let cachedBirthdays = null;
let cachedBirthdaysDate = "";
let cachedBirthdaysAt = 0;

async function getCachedTodayBirthdays(dateStr, loader) {
    const now = Date.now();
    if (cachedBirthdays && cachedBirthdaysDate === dateStr && now - cachedBirthdaysAt < BIRTHDAY_TTL_MS) {
        return cachedBirthdays;
    }
    const val = await loader();
    cachedBirthdays = val;
    cachedBirthdaysDate = dateStr;
    cachedBirthdaysAt = now;
    return val;
}

function invalidateBirthdayCache() {
    cachedBirthdays = null;
    cachedBirthdaysDate = "";
    cachedBirthdaysAt = 0;
}
