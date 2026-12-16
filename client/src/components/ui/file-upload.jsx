import React, { useState } from "react";
import { UploadCloud, CheckCircle2, Loader2, FileText } from "lucide-react";
export function FileUpload({ label, required, value, onChange, folder = "onboarding", accept = "application/pdf,image/jpeg,image/png", error, }) {
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState("");
    const [fileName, setFileName] = useState("");
    async function handleFile(e) {
        const file = e.target.files?.[0];
        if (!file)
            return;
        setUploadError("");
        if (file.size > 5 * 1024 * 1024) {
            setUploadError("File exceeds 5 MB limit");
            return;
        }
        const allowed = ["application/pdf", "image/jpeg", "image/jpg", "image/png"];
        if (!allowed.includes(file.type)) {
            setUploadError("Only PDF, JPG, and PNG files are allowed");
            return;
        }
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append("folder", folder);
            formData.append("file", file);
            const res = await fetch("/api/files/upload", {
                method: "POST",
                credentials: "include",
                body: formData,
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "File upload failed");
            }
            setFileName(file.name);
            onChange(data.key);
        }
        catch (err) {
            setUploadError(err instanceof Error ? err.message : "Upload failed");
        }
        finally {
            setUploading(false);
        }
    }
    return (<div>
      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1.5">
        {label}
        {required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      <label className={`flex items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3 cursor-pointer transition-colors ${value
            ? "border-emerald-400 bg-emerald-50/50 dark:border-emerald-700 dark:bg-emerald-950/20"
            : "border-slate-300 hover:border-indigo-400 dark:border-slate-700 dark:hover:border-indigo-500"}`}>
        <div className="flex items-center gap-3 min-w-0">
          {uploading ? (<Loader2 className="w-5 h-5 animate-spin text-indigo-600 shrink-0"/>) : value ? (<CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0"/>) : (<UploadCloud className="w-5 h-5 text-slate-400 shrink-0"/>)}
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">
              {uploading
            ? "Uploading..."
            : value
                ? fileName || "Document uploaded"
                : "Click to upload (PDF, JPG, PNG · max 5 MB)"}
            </p>
            {value && (<p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1 truncate">
                <FileText className="w-3 h-3"/> {value.split("/").pop()}
              </p>)}
          </div>
        </div>
        <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
          {value ? "Replace" : "Browse"}
        </span>
        <input type="file" accept={accept} onChange={handleFile} className="hidden" disabled={uploading}/>
      </label>
      {(uploadError || error) && (<p className="mt-1 text-xs text-rose-600">{uploadError || error}</p>)}
    </div>);
}
