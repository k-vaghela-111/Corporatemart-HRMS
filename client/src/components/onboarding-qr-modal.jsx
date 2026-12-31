import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Image as ImageIcon, Share2 } from "lucide-react";
import { Button, Modal, StatusBadge } from "./ui/primitives";
import { useToast } from "./providers";

const WHATSAPP_NUMBER = "919662659793";

async function dataUrlToPngBlob(dataUrl) {
    const res = await fetch(dataUrl);
    if (!res.ok)
        throw new Error("Failed to prepare QR image");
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
    const [copyingQr, setCopyingQr] = useState(false);
    const [sharing, setSharing] = useState(false);
    const linkTimerRef = useRef(null);
    const qrTimerRef = useRef(null);
    const copyingLinkRef = useRef(false);
    const copyingQrRef = useRef(false);
    const sharingRef = useRef(false);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            if (linkTimerRef.current)
                clearTimeout(linkTimerRef.current);
            if (qrTimerRef.current)
                clearTimeout(qrTimerRef.current);
        };
    }, []);

    function scheduleLinkReset() {
        if (linkTimerRef.current)
            clearTimeout(linkTimerRef.current);
        linkTimerRef.current = setTimeout(() => {
            if (mountedRef.current)
                setCopiedLink(false);
            linkTimerRef.current = null;
        }, 2000);
    }

    function scheduleQrReset(ms = 2000) {
        if (qrTimerRef.current)
            clearTimeout(qrTimerRef.current);
        qrTimerRef.current = setTimeout(() => {
            if (mountedRef.current)
                setCopiedQr(false);
            qrTimerRef.current = null;
        }, ms);
    }

    async function handleCopyLink() {
        if (copyingLinkRef.current)
            return;
        if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
            toast("Clipboard is unavailable in this browser. Please copy the link manually.", "error");
            return;
        }
        copyingLinkRef.current = true;
        try {
            await navigator.clipboard.writeText(joinUrl);
            if (mountedRef.current) {
                setCopiedLink(true);
                scheduleLinkReset();
            }
            toast("Public onboarding link copied!", "success");
        }
        catch {
            toast("Failed to copy onboarding link. Please copy it manually.", "error");
        }
        finally {
            copyingLinkRef.current = false;
        }
    }

    async function handleCopyQr() {
        if (copyingQrRef.current || !qrDataUrl)
            return;
        copyingQrRef.current = true;
        setCopyingQr(true);
        try {
            await copyQrImageToClipboard(qrDataUrl);
            if (mountedRef.current) {
                setCopiedQr(true);
                scheduleQrReset(2000);
            }
            toast("QR image copied to clipboard!", "success");
        }
        catch {
            toast("Unable to copy QR image in this browser. Try HTTPS or right-click Save Image.", "error");
        }
        finally {
            copyingQrRef.current = false;
            if (mountedRef.current)
                setCopyingQr(false);
        }
    }

    async function handleShareWhatsApp() {
        if (sharingRef.current)
            return;
        sharingRef.current = true;
        setSharing(true);
        try {
            let imgCopied = false;
            try {
                await copyQrImageToClipboard(qrDataUrl);
                imgCopied = true;
                if (mountedRef.current) {
                    setCopiedQr(true);
                    scheduleQrReset(2500);
                }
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
        finally {
            sharingRef.current = false;
            if (mountedRef.current)
                setSharing(false);
        }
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
            <Button type="button" variant="outline" onClick={handleCopyQr} disabled={!qrDataUrl || copyingQr || sharing} loading={copyingQr}>
              {!copyingQr && (copiedQr ? <Check className="w-4 h-4 text-emerald-600"/> : <ImageIcon className="w-4 h-4"/>)}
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
            disabled={sharing}
            loading={sharing}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20"
          >
            {!sharing && <Share2 className="w-4 h-4"/>}
            Share QR on WhatsApp
          </Button>
        </div>
      </Modal>
    );
}
