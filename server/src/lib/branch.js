"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BRANCHES = exports.BRANCH_LABELS = exports.DEFAULT_BRANCH = void 0;
exports.normalizeBranch = normalizeBranch;
exports.getRequestBranch = getRequestBranch;
exports.branchMatch = branchMatch;
exports.mergeBranchFilter = mergeBranchFilter;

const BRANCHES = ["AHMEDABAD", "CHENNAI"];
exports.BRANCHES = BRANCHES;

const BRANCH_LABELS = {
    AHMEDABAD: "Ahmedabad",
    CHENNAI: "Chennai",
};
exports.BRANCH_LABELS = BRANCH_LABELS;

const DEFAULT_BRANCH = "AHMEDABAD";
exports.DEFAULT_BRANCH = DEFAULT_BRANCH;

function normalizeBranch(raw) {
    const val = String(raw ?? "").trim().toUpperCase();
    if (val === "CHENNAI")
        return "CHENNAI";
    return DEFAULT_BRANCH;
}

function getRequestBranch(req) {
    const raw = req?.query?.branch ??
        req?.headers?.["x-branch"] ??
        req?.body?.branch ??
        DEFAULT_BRANCH;
    return normalizeBranch(raw);
}

function branchMatch(branch) {
    if (normalizeBranch(branch) === "CHENNAI") {
        return { branch: "CHENNAI" };
    }
    return {
        $or: [
            { branch: "AHMEDABAD" },
            { branch: { $exists: false } },
            { branch: null },
            { branch: "" },
        ],
    };
}

function mergeBranchFilter(baseFilter, branch) {
    const match = branchMatch(branch);
    if (!baseFilter || Object.keys(baseFilter).length === 0) {
        return match;
    }
    return { $and: [baseFilter, match] };
}
