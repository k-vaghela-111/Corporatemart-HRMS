import React, { useState } from "react";
import { Check, Copy, Image as ImageIcon, Share2 } from "lucide-react";
import { Button, Modal, StatusBadge } from "./ui/primitives";
import { useToast } from "./providers";

const WHATSAPP_NUMBER = "919662659793";

async function dataUrlToPngBlob(dataUrl) {
    const res = await fetch(dataUrl);
    return res.blob();
}

async function copyQrImageToClipboard(qrDataUrl) {
    if (!qrDataUrl || typeof navigator === "undefined" || !navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        throw new Error("Image clipboard is not supported in this browser");
    }
    const blob = await dataUrlToPngBlob(qrDataUrl);
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}

export function OnboardingQrModal({ open, onClose, qrDataUrl, joinUrl, isActive }) {
    const { toast } = useToast();
    const [copiedLink, setCopiedLink] = useState(false);
    const [copiedQr, setCopiedQr] = useState(false);

    function handleCopyLink() {
        navigator.clipboard.writeText(joinUrl);
        setCopiedLink(true);
        toast("Public onboarding link copied!", "success");
        setTimeout(() => setCopiedLink(false), 2000);
    }

    async function handleCopyQr() {
        try {
            await copyQrImageToClipboard(qrDataUrl);
            setCopiedQr(true);
            toast("QR image copied to clipboard!", "success");
            setTimeout(() => setCopiedQr(false), 2000);
        }
        catch {
            toast("Unable to copy QR image in this browser. Try HTTPS or right-click Save Image.", "error");
        }
    }

    async function handleShareWhatsApp() {
        let imgCopied = false;
        try {
            await copyQrImageToClipboard(qrDataUrl);
            imgCopied = true;
            setCopiedQr(true);
            setTimeout(() => setCopiedQr(false), 2500);
        }
        catch {
            imgCopied = false;
        }

        const message = [
            "Welcome to CorporateMart!",
            "Please complete your employee onboarding form using the link or QR code:",
            joinUrl,
        ].join("\n");

        const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
        window.open(waUrl, "_blank", "noopener,noreferrer");

        toast(
            imgCopied
                ? "Opening WhatsApp. QR image copied — press Ctrl+V in chat to attach it!"
                : "Opening WhatsApp with onboarding link.",
            "success"
        );
    }

    return (
      <Modal open={open} onClose={onClose} title="Candidate Onboarding Link & QR" maxWidth="max-w-sm">
        <div className="text-center space-y-4">
          <div className="flex items-center justify-center gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Status:</span>
            <StatusBadge status={isActive ? "ACTIVE" : "INACTIVE"}/>
          </div>
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="Onboarding QR Code"
              className="w-48 h-48 mx-auto rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white shadow-xs"
            />
          )}
          <code className="block px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono break-all text-slate-700 dark:text-slate-200">
            {joinUrl}
          </code>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={handleCopyQr} disabled={!qrDataUrl}>
              {copiedQr ? <Check className="w-4 h-4 text-emerald-600"/> : <ImageIcon className="w-4 h-4"/>}
              {copiedQr ? "Copied QR" : "Copy QR"}
            </Button>
            <Button type="button" onClick={handleCopyLink}>
              {copiedLink ? <Check className="w-4 h-4"/> : <Copy className="w-4 h-4"/>}
              {copiedLink ? "Copied Link" : "Copy Link"}
            </Button>
          </div>
          <Button
            type="button"
            onClick={handleShareWhatsApp}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20"
          >
            <Share2 className="w-4 h-4"/>
            Share QR on WhatsApp
          </Button>
        </div>
      </Modal>
    );
}
