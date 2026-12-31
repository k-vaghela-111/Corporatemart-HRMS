import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Camera, CheckCircle2, RefreshCw, Square, Upload, Video } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal } from "../components/ui/primitives";
import { parseJsonSafe } from "../lib/api";

export default function IntroVideoPage() {
    const { token } = useParams();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [candidate, setCandidate] = useState(null);

    const [mode, setMode] = useState("record"); // "record" | "upload"
    const [cameraReady, setCameraReady] = useState(false);
    const [recording, setRecording] = useState(false);
    const [elapsed, setElapsed] = useState(0);
    const [recordedBlob, setRecordedBlob] = useState(null);
    const [previewUrl, setPreviewUrl] = useState("");
    const [selectedFile, setSelectedFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [confirmRetakeOpen, setConfirmRetakeOpen] = useState(false);

    const liveVideoRef = useRef(null);
    const streamRef = useRef(null);
    const recorderRef = useRef(null);
    const chunksRef = useRef([]);
    const timerRef = useRef(null);
    const mountedRef = useRef(true);
    const startingCameraRef = useRef(false);
    const submittingRef = useRef(false);

    useEffect(() => {
        mountedRef.current = true;
        let active = true;
        fetch(`/api/leads/intro/${encodeURIComponent(token || "")}`)
            .then(async (r) => {
                const d = await parseJsonSafe(r);
                if (!r.ok)
                    throw new Error(d.error || "Invalid link");
                if (active) {
                    setCandidate(d.candidate);
                    if (d.candidate?.alreadySubmitted) {
                        setSubmitted(true);
                    }
                }
            })
            .catch((err) => {
                if (active)
                    setError(err instanceof Error ? err.message : "Failed to load link");
            })
            .finally(() => {
                if (active)
                    setLoading(false);
            });
        return () => {
            active = false;
            mountedRef.current = false;
            stopCamera();
        };
    }, [token]);

    useEffect(() => {
        return () => {
            if (previewUrl)
                URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    function stopCamera() {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
            try {
                recorderRef.current.onstop = null;
                recorderRef.current.stop();
            }
            catch {
                // Ignore recorder stop errors during cleanup
            }
            recorderRef.current = null;
        }
        if (streamRef.current) {
            for (const track of streamRef.current.getTracks()) {
                track.stop();
            }
            streamRef.current = null;
        }
        if (mountedRef.current) {
            setRecording(false);
            setCameraReady(false);
        }
    }

    async function startCamera() {
        if (startingCameraRef.current || streamRef.current)
            return;
        startingCameraRef.current = true;
        setError("");
        try {
            if (!navigator.mediaDevices?.getUserMedia) {
                throw new Error("Camera recording is not supported in this browser. Please use Upload Video.");
            }
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
                audio: true,
            });
            if (!mountedRef.current) {
                for (const track of stream.getTracks()) {
                    track.stop();
                }
                return;
            }
            streamRef.current = stream;
            if (liveVideoRef.current) {
                liveVideoRef.current.srcObject = stream;
            }
            setCameraReady(true);
        }
        catch (err) {
            if (mountedRef.current) {
                setError(err instanceof Error ? err.message : "Unable to access camera & microphone. You can upload a video file instead.");
                setMode("upload");
            }
        }
        finally {
            startingCameraRef.current = false;
        }
    }

    function startRecording() {
        if (!streamRef.current)
            return;
        if (recorderRef.current && recorderRef.current.state === "recording")
            return;
        setError("");
        chunksRef.current = [];
        setRecordedBlob(null);
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl("");
        }

        const mimeOptions = [
            "video/webm;codecs=vp8,opus",
            "video/webm",
            "video/mp4",
        ];
        const chosenMime = mimeOptions.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) || "";
        const rec = new MediaRecorder(streamRef.current, {
            ...(chosenMime ? { mimeType: chosenMime } : {}),
            videoBitsPerSecond: 450_000,
        });
        recorderRef.current = rec;
        rec.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0)
                chunksRef.current.push(ev.data);
        };
        rec.onstop = () => {
            if (!mountedRef.current)
                return;
            const rawType = rec.mimeType || chosenMime || "video/webm";
            const cleanType = rawType.split(";")[0].trim() || "video/webm";
            const blob = new Blob(chunksRef.current, { type: cleanType });
            setRecordedBlob(blob);
            setPreviewUrl(URL.createObjectURL(blob));
            stopCamera();
        };
        rec.start(500);
        setRecording(true);
        setElapsed(0);
        let seconds = 0;
        if (timerRef.current) {
            clearInterval(timerRef.current);
        }
        timerRef.current = setInterval(() => {
            seconds += 1;
            if (seconds >= 60) {
                if (mountedRef.current)
                    setElapsed(60);
                stopRecording();
                return;
            }
            if (mountedRef.current)
                setElapsed(seconds);
        }, 1000);
    }

    function stopRecording() {
        setRecording(false);
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
            recorderRef.current.stop();
        }
    }

    function handleRetake() {
        setConfirmRetakeOpen(false);
        setError("");
        setRecordedBlob(null);
        setSelectedFile(null);
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl("");
        }
        startCamera();
    }

    function getVideoExtension(fileOrBlob) {
        const mime = String(fileOrBlob?.type || "").toLowerCase();
        if (mime.includes("quicktime"))
            return "mov";
        if (mime.includes("mp4"))
            return "mp4";
        if (mime.includes("webm"))
            return "webm";
        const name = String(fileOrBlob?.name || "").toLowerCase();
        if (name.endsWith(".mov"))
            return "mov";
        if (name.endsWith(".mp4"))
            return "mp4";
        return "webm";
    }

    async function handleSubmitVideo() {
        if (submittingRef.current || uploading)
            return;
        const videoToUpload = mode === "record" ? recordedBlob : selectedFile;
        if (!videoToUpload) {
            setError("Please record or choose a video first.");
            return;
        }
        if (videoToUpload.size > 12 * 1024 * 1024) {
            setError("Video exceeds 12 MB limit. Please record a shorter clip (under 60 seconds).");
            return;
        }
        submittingRef.current = true;
        setError("");
        setUploading(true);
        try {
            const fd = new FormData();
            const ext = getVideoExtension(videoToUpload);
            fd.append("video", videoToUpload, `intro.${ext}`);
            const res = await fetch(`/api/leads/intro/${encodeURIComponent(token || "")}/upload`, {
                method: "POST",
                body: fd,
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                throw new Error(d.error || "Failed to upload video");
            }
            if (mountedRef.current)
                setSubmitted(true);
            stopCamera();
        }
        catch (err) {
            if (mountedRef.current)
                setError(err instanceof Error ? err.message : "Upload failed");
        }
        finally {
            submittingRef.current = false;
            if (mountedRef.current)
                setUploading(false);
        }
    }

    if (loading)
        return <BrandedLoader fullScreen label="Loading self-intro portal..."/>;

    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] py-8 px-4 flex items-center justify-center">
        <div className="w-full max-w-xl space-y-5">
          <div className="text-center space-y-1">
            <img src="/corporate-mart-logo-dark.png" alt="CorporateMart" className="h-9 w-auto mx-auto dark:hidden"/>
            <img src="/corporate-mart-logo.png" alt="CorporateMart" className="h-9 w-auto mx-auto hidden dark:block"/>
            <h1 className="text-xl font-bold tracking-tight pt-2">
              {candidate?.companyName || "CorporateMart"} · Self-Introduction Video
            </h1>
            {candidate && (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Candidate: <strong className="text-slate-800 dark:text-white">{candidate.name}</strong> · Role: <strong>{candidate.interestedRole}</strong>
              </p>
            )}
          </div>

          <Card className="p-5 sm:p-6 space-y-5">
            {error && !candidate ? (
              <div className="text-center py-6 space-y-2">
                <p className="text-sm font-semibold text-rose-600">{error}</p>
                <p className="text-xs text-slate-500">Please contact HR for a fresh introduction link.</p>
              </div>
            ) : submitted ? (
              <div className="text-center py-6 space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto"/>
                <h2 className="text-lg font-bold">Introduction Video Submitted!</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Thank you, <strong>{candidate?.name}</strong>. Your introduction video has been sent to HR for screening. We will contact you with your interview schedule soon.
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-xl bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 p-3.5 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                  <p className="font-bold text-sky-800 dark:text-sky-300">Instructions (30–60 Seconds)</p>
                  <p>Please record a clear face video introducing yourself: your name, background, experience, and why you are interested in this role (max 12 MB).</p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={mode === "record" ? "primary" : "outline"}
                    disabled={uploading || recording}
                    onClick={() => { setMode("record"); setError(""); }}
                  >
                    <Camera className="w-4 h-4"/> Record Camera
                  </Button>
                  <Button
                    type="button"
                    variant={mode === "upload" ? "primary" : "outline"}
                    disabled={uploading || recording}
                    onClick={() => { stopCamera(); setMode("upload"); setError(""); }}
                  >
                    <Upload className="w-4 h-4"/> Upload Video
                  </Button>
                </div>

                {mode === "record" ? (
                  <div className="space-y-3">
                    {previewUrl ? (
                      <video src={previewUrl} controls className="w-full rounded-xl bg-black max-h-80"/>
                    ) : (
                      <div className="relative rounded-xl bg-slate-950 overflow-hidden aspect-video flex items-center justify-center">
                        <video ref={liveVideoRef} autoPlay muted playsInline className={`w-full h-full object-cover ${cameraReady ? "" : "hidden"}`}/>
                        {!cameraReady && (
                          <div className="text-center space-y-3 p-4">
                            <Video className="w-10 h-10 text-slate-400 mx-auto"/>
                            <Button type="button" onClick={startCamera}>
                              <Camera className="w-4 h-4"/> Enable Camera &amp; Mic
                            </Button>
                          </div>
                        )}
                        {recording && (
                          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-bold animate-pulse">
                            REC · {elapsed}s / 60s
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap justify-center gap-2">
                      {cameraReady && !recording && (
                        <Button type="button" onClick={startRecording}>
                          <Video className="w-4 h-4"/> Start Recording
                        </Button>
                      )}
                      {recording && (
                        <Button type="button" variant="danger" onClick={stopRecording}>
                          <Square className="w-4 h-4"/> Stop Recording
                        </Button>
                      )}
                      {previewUrl && (
                        <>
                          <Button type="button" variant="outline" disabled={uploading} onClick={() => setConfirmRetakeOpen(true)}>
                            <RefreshCw className="w-4 h-4"/> Retake
                          </Button>
                          <Button type="button" onClick={handleSubmitVideo} loading={uploading}>
                            {uploading ? "Sending..." : "Send Intro Video to HR"}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <label className={`block rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-6 text-center transition-colors ${uploading ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:border-sky-500"}`}>
                      <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2"/>
                      <p className="text-sm font-semibold">
                        {selectedFile ? selectedFile.name : "Choose video file (MP4, WebM, MOV · max 12 MB)"}
                      </p>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        disabled={uploading}
                        onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = "";
                            if (!f) {
                                setSelectedFile(null);
                                return;
                            }
                            if (f.size > 12 * 1024 * 1024) {
                                setSelectedFile(null);
                                setError("Video exceeds 12 MB limit. Please choose a smaller file.");
                                return;
                            }
                            setSelectedFile(f);
                            setError("");
                        }}
                      />
                    </label>
                    <Button type="button" className="w-full" onClick={handleSubmitVideo} disabled={!selectedFile} loading={uploading}>
                      {uploading ? "Uploading Video..." : "Send Intro Video to HR"}
                    </Button>
                  </div>
                )}

                {error && <p className="text-xs font-medium text-rose-600 text-center">{error}</p>}
              </>
            )}
          </Card>
        </div>
        <ConfirmModal
          open={confirmRetakeOpen}
          onClose={() => setConfirmRetakeOpen(false)}
          onConfirm={handleRetake}
          title="Discard Recorded Video?"
          message="Retaking will permanently discard your current recorded video clip and reopen the camera."
          confirmLabel="Discard & Retake"
          variant="danger"
        />
      </div>
    );
}
