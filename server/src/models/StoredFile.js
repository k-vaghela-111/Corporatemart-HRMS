"use strict";
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) result[k] = mod[k];
    result["default"] = mod;
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StoredFile = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const StoredFileSchema = new mongoose_1.Schema({
    key: { type: String, required: true, unique: true, index: true },
    contentType: { type: String, default: "application/octet-stream" },
    data: { type: Buffer, required: true },
}, { timestamps: true });
exports.StoredFile = mongoose_1.default.models.StoredFile ||
    mongoose_1.default.model("StoredFile", StoredFileSchema);
