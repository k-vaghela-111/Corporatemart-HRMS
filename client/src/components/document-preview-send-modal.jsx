import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Download, ExternalLink, FileText, Loader2, RefreshCw, Send } from "lucide-react";
import { Button, Modal } from "./ui/primitives";
import { parseJsonSafe } from "../lib/api";

const BRAND_OPTIONS = [
    { value: "CORPORATE_MART", label: "Corporate-Mart" },
    { value: "TENDER_MART", label: "Tender-Mart" },
];

export function DocumentPreviewSendModal({
    open,
    title = "Preview Document Before Sending",
    recipientEmail = "",
    filename = "document.pdf",
    pdfUrl = "",
    pdfRequest = null,
    showBrandSelector = false,
    defaultBrand = "CORPORATE_MART",
    sending = false,
    confirmLabel = "Confirm & Send Email",
    onClose,
    onConfirmSend,
}) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [blobUrl, setBlobUrl] = useState("");
    const [selectedBrand, setSelectedBrand] = useState(defaultBrand);
    const blobUrlRef = useRef("");
    const confirmLockRef = useRef(false);

    useEffect(() => {
        if (open) {
            setSelectedBrand(defaultBrand);
        }
    }, [open, defaultBrand]);

    const effectiveUrl = (() => {
        if (!pdfUrl)
            return "";
        if (!showBrandSelector)
            return pdfUrl;
        const sep = pdfUrl.includes("?") ? "&" : "?";
        return `${pdfUrl}${sep}brand=${encodeURIComponent(selectedBrand)}`;
    })();

    const effectiveRequest = pdfRequest
        ? {
            ...pdfRequest,
            body: showBrandSelector
                ? { ...(pdfRequest.body || {}), brand: selectedBrand }
                : (pdfRequest.body || {}),
        }
        : null;

    const reqKey = effectiveRequest ? JSON.stringify(effectiveRequest) : effectiveUrl;

    const effectiveFilename = showBrandSelector
        ? `${selectedBrand === "TENDER_MART" ? "TenderMart" : "CorporateMart"}-${filename.replace(/^(?:CorporateMart|TenderMart)-/i, "")}`
        : filename;

    const clearBlob = useCallback(() => {
        if (blobUrlRef.current) {
            URL.revokeObjectURL(blobUrlRef.current);
            blobUrlRef.current = "";
        }
        setBlobUrl("");
    }, []);

    const loadPreview = useCallback(async (signal) => {
        if (!effectiveUrl && !effectiveRequest?.url) {
            setError("Preview source is missing.");
            return;
        }
        setLoading(true);
        setError("");
        clearBlob();
        try {
            const res = effectiveRequest
                ? await fetch(effectiveRequest.url, {
                    method: effectiveRequest.method || "POST",
                    credentials: "include",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(effectiveRequest.body || {}),
                    signal,
                })
                : await fetch(effectiveUrl, {
                    method: "GET",
                    credentials: "include",
                    signal,
                });
            if (!res.ok) {
                const err = await parseJsonSafe(res);
                throw new Error(err?.error || `Failed to load PDF preview (HTTP ${res.status})`);
            }
            const blob = await res.blob();
            if (signal?.aborted)
                return;
            if (!blob || blob.size < 100) {
                throw new Error("Generated PDF document appears empty.");
            }
            const url = URL.createObjectURL(blob);
            blobUrlRef.current = url;
            setBlobUrl(url);
        }
        catch (err) {
            if (signal?.aborted || err?.name === "AbortError")
                return;
            setError(err instanceof Error ? err.message : "Unable to load PDF preview.");
        }
        finally {
            if (!signal?.aborted)
                setLoading(false);
        }
    }, [reqKey, clearBlob]);

    useEffect(() => {
        if (!open) {
            clearBlob();
            setError("");
            setLoading(false);
            confirmLockRef.current = false;
            return;
        }
        const controller = new AbortController();
        loadPreview(controller.signal);
        return () => {
            controller.abort();
            clearBlob();
        };
    }, [open, loadPreview, clearBlob]);

    async function handleConfirm() {
        if (sending || loading || error || !blobUrl || confirmLockRef.current)
            return;
        confirmLockRef.current = true;
        try {
            await onConfirmSend?.(selectedBrand);
        }
        finally {
            confirmLockRef.current = false;
        }
    }

    function handleDownload() {
        if (!blobUrl)
            return;
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = effectiveFilename;
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    return (
      <Modal open={open} onClose={() => !sending && onClose?.()} disableClose={sending} title={title} maxWidth="max-w-4xl">
        <div className="space-y-4">
          {showBrandSelector && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Select Company Title for PDF &amp; Email:
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
                {BRAND_OPTIONS.map((opt) => {
                  const active = selectedBrand === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={sending}
                      onClick={() => setSelectedBrand(opt.value)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? "bg-sky-600 text-white shadow-2xs"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/30 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-sky-900 dark:text-sky-200 min-w-0">
              <FileText className="w-4 h-4 text-sky-600 shrink-0"/>
              <span className="truncate">
                Review the exact document below before emailing to <strong>{recipientEmail || "recipient"}</strong>.
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {blobUrl && (
                <>
                  <a
                    href={blobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 dark:border-sky-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-50"
                  >
                    <ExternalLink className="w-3 h-3"/> Open
                  </a>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3 h-3"/> Download
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="relative rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 h-[60vh] min-h-[360px] overflow-hidden flex items-center justify-center">
            {loading && (
              <div className="flex flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-sky-600"/>
                <p className="text-xs font-medium">Generating document preview...</p>
              </div>
            )}
            {!loading && error && (
              <div className="flex flex-col items-center gap-3 px-6 text-center">
                <AlertCircle className="w-7 h-7 text-rose-500"/>
                <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => loadPreview()}>
                  <RefreshCw className="w-3.5 h-3.5"/> Retry Preview
                </Button>
              </div>
            )}
            {!loading && !error && blobUrl && (
              <iframe
                src={blobUrl}
                title={title}
                className="w-full h-full border-0 bg-white"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Email will not be sent until you verify the document and click <strong>{confirmLabel}</strong>.
            </p>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" disabled={sending} onClick={onClose}>
                Back / Cancel
              </Button>
              <Button type="button" loading={sending} disabled={sending || loading || Boolean(error) || !blobUrl} onClick={handleConfirm}>
                <Send className="w-3.5 h-3.5"/> {sending ? "Sending..." : confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    );
}
