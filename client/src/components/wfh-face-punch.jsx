import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    AlertTriangle,
    Camera,
    CheckCircle2,
    Clock,
    ExternalLink,
    Loader2,
    MapPin,
    RefreshCw,
    RotateCcw,
    ShieldCheck,
} from "lucide-react";
import { Button, Modal, StatusBadge } from "./ui/primitives";
import { parseJsonSafe } from "../lib/api";

function formatISTNow() {
    return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
    }).format(new Date());
}

function IstClock() {
    const [istClock, setIstClock] = useState(formatISTNow);
    useEffect(() => {
        setIstClock(formatISTNow());
        const clockTimer = setInterval(() => setIstClock(formatISTNow()), 1000);
        return () => clearInterval(clockTimer);
    }, []);
    return <span className="font-mono tabular-nums">{istClock} IST</span>;
}

function formatISTTimestamp(iso) {
    if (!iso) return "-";
    try {
        return new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
        }).format(new Date(iso));
    }
    catch {
        return String(iso);
    }
}

function checkImageBrightnessAndVariance(ctx, width, height) {
    const sample = ctx.getImageData(0, 0, width, height).data;
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    const step = 16; // sample every 4th pixel for speed
    for (let i = 0; i < sample.length; i += step) {
        const lum = 0.299 * sample[i] + 0.587 * sample[i + 1] + 0.114 * sample[i + 2];
        sum += lum;
        sumSq += lum * lum;
        count++;
    }
    if (!count) return { ok: false, reason: "Captured frame is empty. Please try again." };
    const mean = sum / count;
    const variance = sumSq / count - mean * mean;
    if (mean < 28) {
        return { ok: false, reason: "Image is too dark. Move to better lighting and ensure your camera is uncovered." };
    }
    if (mean > 244) {
        return { ok: false, reason: "Image is overexposed or blank. Please adjust lighting and try again." };
    }
    if (variance < 140) {
        return { ok: false, reason: "Camera image looks flat or covered. Please face the camera clearly and retry." };
    }
    return { ok: true, reason: "" };
}

function getCameraErrorMessage(err) {
    if (typeof window !== "undefined" && !window.isSecureContext) {
        return "Camera requires a secure HTTPS connection (or localhost).";
    }
    const name = err?.name || "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        return "Camera permission denied. Please allow camera access in your browser/app settings and retry.";
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        return "No front camera detected on this device.";
    }
    if (name === "NotReadableError" || name === "TrackStartError") {
        return "Camera is already in use by another app. Close other video apps and retry.";
    }
    return err?.message || "Unable to access camera. Please check permissions and retry.";
}

function getGeoErrorMessage(err) {
    if (!err) return "Unable to fetch GPS location.";
    if (err.code === 1) {
        return "Location permission denied. Please allow GPS/location access and retry.";
    }
    if (err.code === 2) {
        return "GPS location unavailable. Check device location services and retry.";
    }
    if (err.code === 3) {
        return "Location request timed out. Move near a window or retry.";
    }
    return err.message || "Unable to fetch GPS location.";
}

export function WfhFacePunchModal({ open, type = "IN", isChennai = false, onClose, onSuccess }) {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    const detectorRef = useRef(null);
    const faceTimerRef = useRef(null);
    const metaTimerRef = useRef(null);
    const detectBusyRef = useRef(false);
    const geoReqIdRef = useRef(0);
    const capturingRef = useRef(false);
    const submittingRef = useRef(false);
    const submitAbortRef = useRef(null);
    const submitTimerRef = useRef(null);
    const previewUrlRef = useRef("");
    const mountedOpenRef = useRef(false);

    const [cameraState, setCameraState] = useState("idle"); // idle | loading | ready | error
    const [cameraError, setCameraError] = useState("");
    const [hasFaceDetector, setHasFaceDetector] = useState(false);
    const [faceCount, setFaceCount] = useState(null); // null when unsupported/pending

    const [geoState, setGeoState] = useState("idle"); // idle | loading | ready | error
    const [geoError, setGeoError] = useState("");
    const [coords, setCoords] = useState(null);

    const [capturedBlob, setCapturedBlob] = useState(null);
    const [previewUrl, setPreviewUrl] = useState("");
    const [captureError, setCaptureError] = useState("");
    const [capturing, setCapturing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");

    const stopCamera = useCallback(() => {
        if (metaTimerRef.current) {
            clearTimeout(metaTimerRef.current);
            metaTimerRef.current = null;
        }
        if (faceTimerRef.current) {
            clearInterval(faceTimerRef.current);
            faceTimerRef.current = null;
        }
        detectBusyRef.current = false;
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => {
                try { t.stop(); } catch {}
            });
            streamRef.current = null;
        }
        if (videoRef.current) {
            try {
                videoRef.current.onloadedmetadata = null;
                videoRef.current.srcObject = null;
            } catch {}
        }
    }, []);

    const clearPreview = useCallback(() => {
        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
            previewUrlRef.current = "";
        }
        setPreviewUrl("");
        setCapturedBlob(null);
        setCaptureError("");
    }, []);

    const fetchLocation = useCallback(() => {
        const reqId = ++geoReqIdRef.current;
        if (typeof navigator === "undefined" || !navigator.geolocation) {
            setGeoState("error");
            setGeoError("Geolocation is not supported on this device/browser.");
            return;
        }
        if (typeof window !== "undefined" && !window.isSecureContext) {
            setGeoState("error");
            setGeoError("Location requires a secure HTTPS connection (or localhost).");
            return;
        }
        setGeoState("loading");
        setGeoError("");
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                if (reqId !== geoReqIdRef.current || !mountedOpenRef.current)
                    return;
                const lat = Number(pos.coords?.latitude);
                const lng = Number(pos.coords?.longitude);
                const accuracy = Number(pos.coords?.accuracy || 0);
                if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
                    setGeoState("error");
                    setGeoError("Invalid GPS coordinates received. Please retry.");
                    return;
                }
                setCoords({ lat, lng, accuracy: Math.round(accuracy) });
                setGeoState("ready");
            },
            (err) => {
                if (reqId !== geoReqIdRef.current || !mountedOpenRef.current)
                    return;
                setGeoState("error");
                setGeoError(getGeoErrorMessage(err));
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
        );
    }, []);

    const startCamera = useCallback(async () => {
        stopCamera();
        setCameraState("loading");
        setCameraError("");
        setFaceCount(null);
        if (typeof window !== "undefined" && !window.isSecureContext) {
            setCameraState("error");
            setCameraError("Camera requires a secure HTTPS connection (or localhost).");
            return;
        }
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
            setCameraState("error");
            setCameraError("Live camera is not supported on this device/browser.");
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
                audio: false,
            });
            if (!mountedOpenRef.current) {
                stream.getTracks().forEach((t) => t.stop());
                return;
            }
            streamRef.current = stream;
            const video = videoRef.current;
            if (!video) {
                stream.getTracks().forEach((t) => t.stop());
                streamRef.current = null;
                return;
            }
            video.srcObject = stream;
            await new Promise((resolve) => {
                if (video.readyState >= 1) return resolve();
                let done = false;
                const finish = () => {
                    if (done) return;
                    done = true;
                    if (metaTimerRef.current) {
                        clearTimeout(metaTimerRef.current);
                        metaTimerRef.current = null;
                    }
                    video.onloadedmetadata = null;
                    resolve();
                };
                video.onloadedmetadata = finish;
                metaTimerRef.current = setTimeout(finish, 1500);
            });
            await video.play().catch(() => null);
            if (!mountedOpenRef.current) {
                stopCamera();
                return;
            }
            setCameraState("ready");

            if (typeof window !== "undefined" && "FaceDetector" in window) {
                try {
                    if (!detectorRef.current) {
                        detectorRef.current = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
                    }
                    setHasFaceDetector(true);
                    faceTimerRef.current = setInterval(async () => {
                        const v = videoRef.current;
                        if (!mountedOpenRef.current || detectBusyRef.current || !v || v.readyState < 2 || !detectorRef.current)
                            return;
                        detectBusyRef.current = true;
                        try {
                            const faces = await detectorRef.current.detect(v);
                            if (mountedOpenRef.current) {
                                setFaceCount(Array.isArray(faces) ? faces.length : 0);
                            }
                        }
                        catch {
                            // Ignore transient detector errors
                        }
                        finally {
                            detectBusyRef.current = false;
                        }
                    }, 550);
                }
                catch {
                    setHasFaceDetector(false);
                }
            }
            else {
                setHasFaceDetector(false);
            }
        }
        catch (err) {
            if (mountedOpenRef.current) {
                setCameraState("error");
                setCameraError(getCameraErrorMessage(err));
            }
        }
    }, [stopCamera]);

    useEffect(() => {
        if (!open) {
            mountedOpenRef.current = false;
            geoReqIdRef.current++;
            if (submitTimerRef.current) {
                clearTimeout(submitTimerRef.current);
                submitTimerRef.current = null;
            }
            if (submitAbortRef.current) {
                submitAbortRef.current.abort();
                submitAbortRef.current = null;
            }
            capturingRef.current = false;
            setCapturing(false);
            stopCamera();
            clearPreview();
            setSubmitError("");
            setCoords(null);
            setGeoState("idle");
            setGeoError("");
            setCameraState("idle");
            setCameraError("");
            setFaceCount(null);
            return;
        }
        mountedOpenRef.current = true;
        setSubmitError("");
        setCaptureError("");
        startCamera();
        fetchLocation();
        return () => {
            mountedOpenRef.current = false;
            geoReqIdRef.current++;
            if (submitTimerRef.current) {
                clearTimeout(submitTimerRef.current);
                submitTimerRef.current = null;
            }
            if (submitAbortRef.current) {
                submitAbortRef.current.abort();
                submitAbortRef.current = null;
            }
            stopCamera();
            clearPreview();
        };
    }, [open, startCamera, fetchLocation, stopCamera, clearPreview]);

    async function handleCapture() {
        if (capturingRef.current || submittingRef.current)
            return;
        setCaptureError("");
        setSubmitError("");
        const video = videoRef.current;
        if (!video || cameraState !== "ready" || !video.videoWidth || !video.videoHeight) {
            setCaptureError("Camera is not ready yet. Please wait a moment and retry.");
            return;
        }
        if (hasFaceDetector && faceCount !== null && faceCount === 0) {
            setCaptureError("No face detected. Position your face clearly inside the oval guide.");
            return;
        }
        if (hasFaceDetector && faceCount !== null && faceCount > 1) {
            setCaptureError("Multiple faces detected. Only the employee should be in frame.");
            return;
        }
        capturingRef.current = true;
        setCapturing(true);
        try {
            const maxSide = 480;
            const vw = video.videoWidth;
            const vh = video.videoHeight;
            const scale = Math.min(1, maxSide / Math.max(vw, vh));
            const cw = Math.max(160, Math.round(vw * scale));
            const ch = Math.max(120, Math.round(vh * scale));
            const canvas = canvasRef.current || document.createElement("canvas");
            canvas.width = cw;
            canvas.height = ch;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
                setCaptureError("Could not capture image frame. Please retry.");
                return;
            }
            // Mirror horizontally to match the live selfie preview
            ctx.save();
            ctx.translate(cw, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(video, 0, 0, cw, ch);
            ctx.restore();

            const quality = checkImageBrightnessAndVariance(ctx, cw, ch);
            if (!quality.ok) {
                setCaptureError(quality.reason);
                return;
            }

            if (hasFaceDetector && detectorRef.current) {
                try {
                    const faces = await detectorRef.current.detect(canvas);
                    if (!mountedOpenRef.current)
                        return;
                    if (!faces || faces.length === 0) {
                        setCaptureError("Face not clearly visible in snapshot. Center your face inside the oval and retry.");
                        return;
                    }
                    if (faces.length > 1) {
                        setCaptureError("Multiple faces detected in snapshot. Keep only your face in frame.");
                        return;
                    }
                }
                catch {
                    // Keep snapshot if FaceDetector throws on canvas element
                }
            }

            if (!mountedOpenRef.current)
                return;

            await new Promise((resolve) => {
                canvas.toBlob(
                    (blob) => {
                        try {
                            if (!blob || blob.size < 512) {
                                if (mountedOpenRef.current)
                                    setCaptureError("Captured photo was invalid or too small. Please retry.");
                                return;
                            }
                            if (blob.size > 2 * 1024 * 1024) {
                                if (mountedOpenRef.current)
                                    setCaptureError("Captured photo exceeded 2 MB limit. Please retry.");
                                return;
                            }
                            if (!mountedOpenRef.current) {
                                return;
                            }
                            clearPreview();
                            const url = URL.createObjectURL(blob);
                            if (!mountedOpenRef.current) {
                                URL.revokeObjectURL(url);
                                return;
                            }
                            previewUrlRef.current = url;
                            setPreviewUrl(url);
                            setCapturedBlob(blob);
                        }
                        finally {
                            resolve();
                        }
                    },
                    "image/jpeg",
                    0.78
                );
            });
        }
        finally {
            capturingRef.current = false;
            if (mountedOpenRef.current)
                setCapturing(false);
        }
    }

    async function handleSubmit() {
        if (submittingRef.current || submitting || !capturedBlob || !coords) return;
        submittingRef.current = true;
        setSubmitting(true);
        setSubmitError("");
        const controller = new AbortController();
        submitAbortRef.current = controller;
        submitTimerRef.current = setTimeout(() => {
            controller.abort();
        }, 30_000);
        try {
            const fd = new FormData();
            fd.append("type", type);
            fd.append("lat", String(coords.lat));
            fd.append("lng", String(coords.lng));
            fd.append("accuracy", String(coords.accuracy || 0));
            fd.append("photo", capturedBlob, `wfh-${type.toLowerCase()}.jpg`);
            const res = await fetch("/api/attendance/wfh-punch", {
                method: "POST",
                credentials: "include",
                body: fd,
                signal: controller.signal,
            });
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                if (mountedOpenRef.current)
                    setSubmitError(data.error || `Failed to record ${isChennai ? "Chennai Branch" : "WFH"} ${type === "IN" ? "check-in" : "check-out"}.`);
                return;
            }
            stopCamera();
            clearPreview();
            onSuccess?.(data);
        }
        catch (err) {
            if (mountedOpenRef.current) {
                setSubmitError(
                    err?.name === "AbortError"
                        ? "Request timed out after 30 seconds. Please check connection and retry."
                        : "Network error while submitting attendance. Please check connection and retry."
                );
            }
        }
        finally {
            if (submitTimerRef.current) {
                clearTimeout(submitTimerRef.current);
                submitTimerRef.current = null;
            }
            if (submitAbortRef.current === controller) {
                submitAbortRef.current = null;
            }
            submittingRef.current = false;
            if (mountedOpenRef.current)
                setSubmitting(false);
        }
    }

    const canCapture = cameraState === "ready" && !capturing && (!hasFaceDetector || faceCount === null || faceCount === 1);
    const canSubmit = Boolean(capturedBlob && coords && geoState === "ready" && !submitting);
    const isOut = type === "OUT";

    return (
      <Modal
        open={open}
        disableClose={submitting}
        onClose={() => {
            if (!submitting && !submittingRef.current) {
                stopCamera();
                clearPreview();
                onClose?.();
            }
        }}
        title={isChennai
            ? (isOut ? "Chennai Branch Face-Scan Check-Out" : "Chennai Branch Face-Scan Check-In")
            : (isOut ? "WFH Face-Scan Check-Out" : "WFH Face-Scan Check-In")}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-sky-900 dark:text-sky-200">
              <Clock className="w-4 h-4 text-sky-600 shrink-0"/>
              <IstClock />
            </div>
            <span className="text-sky-700 dark:text-sky-300 font-medium">
              Shift 09:30–18:30 · Grace 09:45 · 9 hrs
            </span>
          </div>

          {/* Live camera / snapshot viewport */}
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-[4/3] border border-slate-200 dark:border-slate-800 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover -scale-x-100 ${previewUrl ? "hidden" : ""}`}
            />
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Captured face scan"
                className="w-full h-full object-cover"
              />
            )}
            <canvas ref={canvasRef} className="hidden"/>

            {/* Oval face alignment guide */}
            {!previewUrl && cameraState === "ready" && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <div
                  className={`w-44 h-56 rounded-full border-2 border-dashed shadow-[0_0_0_9999px_rgba(2,6,23,0.42)] transition-colors ${
                      hasFaceDetector
                          ? faceCount === 1
                              ? "border-emerald-400"
                              : faceCount && faceCount > 1
                                  ? "border-rose-400"
                                  : "border-amber-300"
                          : "border-sky-300/90"
                  }`}
                />
                <div className="absolute bottom-3 px-3 py-1 rounded-full text-[11px] font-semibold bg-slate-950/80 text-white backdrop-blur-sm">
                  {hasFaceDetector
                      ? faceCount === 1
                          ? "Face detected — ready to capture"
                          : faceCount && faceCount > 1
                              ? "Multiple faces — only you in frame"
                              : "Center your face inside the oval"
                      : "Keep your face centered & well-lit"}
                </div>
              </div>
            )}

            {cameraState === "loading" && !previewUrl && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-200 bg-slate-950/90 px-4 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-sky-400"/>
                <p className="text-xs font-medium">Starting front camera...</p>
              </div>
            )}

            {cameraState === "error" && !previewUrl && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-100 bg-slate-950/95 px-6 text-center">
                <AlertTriangle className="w-7 h-7 text-rose-400"/>
                <p className="text-xs leading-relaxed">{cameraError}</p>
                <Button type="button" size="sm" variant="outline" className="text-white border-white/30 bg-white/10 hover:bg-white/20" onClick={() => startCamera()}>
                  <RefreshCw className="w-3.5 h-3.5"/> Retry Camera
                </Button>
              </div>
            )}
          </div>

          {captureError && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5"/>
              <span>{captureError}</span>
            </div>
          )}

          {/* GPS Location status bar */}
          <div className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
              geoState === "ready"
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
                  : geoState === "error"
                      ? "border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200"
                      : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          }`}>
            <div className="flex items-start gap-2 min-w-0">
              {geoState === "loading" ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0 mt-0.5 text-sky-600"/>
              ) : (
                <MapPin className={`w-4 h-4 shrink-0 mt-0.5 ${geoState === "ready" ? "text-emerald-600" : geoState === "error" ? "text-rose-600" : "text-slate-500"}`}/>
              )}
              <div className="min-w-0">
                {geoState === "loading" && <p className="font-medium">Fetching high-accuracy GPS location...</p>}
                {geoState === "ready" && coords && (
                  <>
                    <p className="font-semibold">
                      Location locked <span className="font-mono font-normal">({coords.lat.toFixed(5)}, {coords.lng.toFixed(5)})</span>
                    </p>
                    <p className="text-[11px] opacity-80">
                      Accuracy: ±{coords.accuracy}m · Address is resolved automatically on submit
                    </p>
                  </>
                )}
                {geoState === "error" && <p className="font-medium">{geoError}</p>}
              </div>
            </div>
            <Button type="button" size="sm" variant="outline" className="h-7 px-2.5 text-[11px] shrink-0" disabled={geoState === "loading" || submitting} onClick={fetchLocation}>
              <RefreshCw className="w-3 h-3"/> {geoState === "ready" ? "Refresh" : "Retry GPS"}
            </Button>
          </div>

          {submitError && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 px-3 py-2 text-xs text-rose-800 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5"/>
              <span>{submitError}</span>
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-600 shrink-0"/>
            Live camera only (no gallery uploads). Exact IST time is stamped by the server.
          </p>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button type="button" variant="outline" disabled={submitting} onClick={() => { stopCamera(); clearPreview(); onClose?.(); }}>
              Cancel
            </Button>
            {!previewUrl ? (
              <Button type="button" disabled={!canCapture} loading={capturing} onClick={handleCapture}>
                {!capturing && <Camera className="w-4 h-4"/>} {capturing ? "Capturing..." : "Capture Face"}
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" disabled={submitting} onClick={clearPreview}>
                  <RotateCcw className="w-4 h-4"/> Retake
                </Button>
                <Button type="button" disabled={!canSubmit} onClick={handleSubmit}>
                  {submitting ? (
                    <><Loader2 className="w-4 h-4 animate-spin"/> Submitting...</>
                  ) : (
                    <><CheckCircle2 className="w-4 h-4"/> {isOut ? "Confirm Check-Out" : "Confirm Check-In"}</>
                  )}
                </Button>
              </>
            )}
          </div>
        </div>
      </Modal>
    );
}

function PunchCard({ label, punch, tone = "emerald" }) {
    if (!punch) {
        return (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 flex flex-col items-center justify-center text-center text-xs text-slate-500 min-h-[220px]">
            <Camera className="w-6 h-6 text-slate-400 mb-2"/>
            <p className="font-semibold text-slate-700 dark:text-slate-300">{label}</p>
            <p className="mt-1">Not punched yet</p>
          </div>
        );
    }
    const mapsUrl = typeof punch.lat === "number" && typeof punch.lng === "number"
        ? `https://www.google.com/maps?q=${encodeURIComponent(`${punch.lat},${punch.lng}`)}`
        : "";
    const ringCls = tone === "sky"
        ? "border-sky-200 dark:border-sky-800/70 bg-sky-50/40 dark:bg-sky-950/20"
        : "border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20";
    return (
      <div className={`rounded-xl border p-4 space-y-3 ${ringCls}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">{label}</span>
          <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">{punch.time || "-"}</span>
        </div>
        <div className="rounded-lg overflow-hidden bg-slate-900 aspect-[4/3] border border-slate-200 dark:border-slate-700 flex items-center justify-center">
          {punch.photoUrl ? (
            <img src={punch.photoUrl} alt={label} className="w-full h-full object-cover"/>
          ) : (
            <span className="text-xs text-slate-400">Face photo unavailable</span>
          )}
        </div>
        <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-start gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5"/>
            <span>{formatISTTimestamp(punch.punchedAt)} (IST)</span>
          </div>
          <div className="flex items-start gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5"/>
            <div className="min-w-0">
              <p className="break-words">{punch.locationLabel || (typeof punch.lat === "number" ? `${punch.lat.toFixed(5)}, ${punch.lng.toFixed(5)}` : "Location unavailable")}</p>
              {typeof punch.lat === "number" && typeof punch.lng === "number" && (
                <p className="text-[11px] text-slate-500 font-mono">
                  {punch.lat.toFixed(5)}, {punch.lng.toFixed(5)}
                  {typeof punch.accuracy === "number" && punch.accuracy > 0 ? ` (±${punch.accuracy}m)` : ""}
                </p>
              )}
            </div>
          </div>
          {mapsUrl && (
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline pt-1">
              Open in Google Maps <ExternalLink className="w-3 h-3"/>
            </a>
          )}
        </div>
      </div>
    );
}

export function WfhPunchDetailsModal({ record, employeeName, isChennai = false, onClose }) {
    const open = Boolean(record);
    return (
      <Modal
        open={open}
        onClose={onClose}
        title={`${isChennai ? "Chennai Branch" : "WFH"} Face & Location · ${employeeName || record?.employeeName || "Employee"}`}
        maxWidth="max-w-2xl"
      >
        {record && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-slate-900 dark:text-white">{record.date}</span>
                {record.status && <StatusBadge status={record.status}/>}
                {(record.lateMark || record.lateComing) && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                    Late Mark
                  </span>
                )}
                {record.earlyGoing && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300">
                    Early Leaving
                  </span>
                )}
              </div>
              {record.totalHours && (
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  Total: {record.totalHours}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <PunchCard label="Check-In (IN)" punch={record.wfhCheckIn} tone="emerald"/>
              <PunchCard label="Check-Out (OUT)" punch={record.wfhCheckOut} tone="sky"/>
            </div>
            <div className="flex justify-end pt-1">
              <Button type="button" variant="outline" onClick={onClose}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    );
}
