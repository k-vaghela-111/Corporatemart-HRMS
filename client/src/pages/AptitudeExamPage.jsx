import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { CheckCircle2, ClipboardCheck, AlertCircle, XCircle } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal } from "../components/ui/primitives";
import { parseJsonSafe } from "../lib/api";

function getDraftStorageKey(token) {
    return `aptitude_exam_answers_${token}`;
}

export default function AptitudeExamPage() {
    const { token } = useParams();
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [companyName, setCompanyName] = useState("corporate-mart");
    const [candidate, setCandidate] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [passMark, setPassMark] = useState(6);
    const [answers, setAnswers] = useState({});
    const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [result, setResult] = useState(null);
    const submittingRef = useRef(false);

    useEffect(() => {
        let active = true;
        if (!token || !token.trim()) {
            setLoadError("Invalid exam link");
            setLoading(false);
            return;
        }
        async function loadExam() {
            setLoading(true);
            setLoadError("");
            try {
                const res = await fetch(`/api/leads/aptitude/${encodeURIComponent(token)}`);
                const d = await parseJsonSafe(res);
                if (!res.ok) {
                    throw new Error(d.error || "Invalid or expired aptitude exam link.");
                }
                if (!active)
                    return;
                const loadedQuestions = Array.isArray(d.questions) ? d.questions : [];
                setCompanyName(d.companyName || "corporate-mart");
                setCandidate(d.candidate);
                setQuestions(loadedQuestions);
                const resolvedPassMark = d.passMark ?? d.candidate?.passMark ?? 6;
                setPassMark(resolvedPassMark);
                if (d.candidate?.alreadySubmitted) {
                    try {
                        sessionStorage.removeItem(getDraftStorageKey(token));
                    }
                    catch {
                        // Ignore storage errors
                    }
                    setResult({
                        score: d.candidate.score ?? 0,
                        total: d.candidate.total || loadedQuestions.length || 10,
                        passed: Boolean(d.candidate.passed),
                        passMark: resolvedPassMark,
                    });
                }
                else {
                    try {
                        const saved = sessionStorage.getItem(getDraftStorageKey(token));
                        if (saved) {
                            const parsed = JSON.parse(saved);
                            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                                setAnswers(parsed);
                            }
                        }
                    }
                    catch {
                        // Ignore storage errors
                    }
                }
            }
            catch (err) {
                if (active)
                    setLoadError(err instanceof Error ? err.message : "Failed to load exam");
            }
            finally {
                if (active)
                    setLoading(false);
            }
        }
        loadExam();
        return () => { active = false; };
    }, [token]);

    useEffect(() => {
        if (!token || result || questions.length === 0)
            return;
        try {
            sessionStorage.setItem(getDraftStorageKey(token), JSON.stringify(answers));
        }
        catch {
            // Ignore storage errors
        }
    }, [answers, token, result, questions.length]);

    const totalQuestions = questions.length;
    const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
    const allAnswered = totalQuestions > 0 && answeredCount === totalQuestions;

    function handleRequestSubmit(e) {
        e.preventDefault();
        if (!allAnswered) {
            setSubmitError(`Please answer all ${totalQuestions} questions before submitting.`);
            return;
        }
        setSubmitError("");
        setConfirmSubmitOpen(true);
    }

    async function handleSubmit() {
        if (submittingRef.current || submitting)
            return;
        if (!allAnswered) {
            setConfirmSubmitOpen(false);
            setSubmitError(`Please answer all ${totalQuestions} questions before submitting.`);
            return;
        }
        submittingRef.current = true;
        setSubmitError("");
        setSubmitting(true);
        try {
            const payload = questions.map((q) => Number(answers[q.id]));
            const res = await fetch(`/api/leads/aptitude/${encodeURIComponent(token || "")}/submit`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ answers: payload }),
            });
            const d = await parseJsonSafe(res);
            if (!res.ok) {
                throw new Error(d.error || "Failed to submit exam");
            }
            try {
                sessionStorage.removeItem(getDraftStorageKey(token));
            }
            catch {
                // Ignore storage errors
            }
            setConfirmSubmitOpen(false);
            setResult({
                score: d.score ?? 0,
                total: d.total || totalQuestions || 10,
                passed: Boolean(d.passed),
                passMark: d.passMark ?? passMark,
            });
        }
        catch (err) {
            setConfirmSubmitOpen(false);
            setSubmitError(err instanceof Error ? err.message : "Submission failed");
        }
        finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }

    if (loading) {
        return <BrandedLoader fullScreen label="Loading Aptitude Assessment..."/>;
    }

    if (loadError) {
        return (
          <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] flex items-center justify-center p-4">
            <Card className="max-w-md w-full p-8 text-center space-y-4">
              <AlertCircle className="w-12 h-12 text-rose-500 mx-auto"/>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">Invalid Exam Link</h1>
              <p className="text-sm text-slate-500">{loadError}</p>
            </Card>
          </div>
        );
    }

    if (result) {
        return (
          <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] flex items-center justify-center p-4">
            <Card className="max-w-md w-full p-8 text-center space-y-4">
              <div className="flex justify-center">
                <img src="/corporate-mart-logo-dark.png" alt="CorporateMart" className="h-8 dark:hidden"/>
                <img src="/corporate-mart-logo.png" alt="CorporateMart" className="h-8 hidden dark:block"/>
              </div>
              {result.passed ? (
                <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto"/>
              ) : (
                <XCircle className="w-14 h-14 text-rose-500 mx-auto"/>
              )}
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {result.passed ? "Congratulations! Aptitude Cleared" : "Aptitude Assessment Completed"}
              </h1>
              <div className={`rounded-2xl p-4 border ${result.passed
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-900/60 dark:text-emerald-300"
                  : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-900/60 dark:text-rose-300"}`}>
                <p className="text-xs font-semibold uppercase tracking-wider opacity-80">Your Score</p>
                <p className="text-3xl font-extrabold tabular-nums mt-1">
                  {result.score} / {result.total}
                </p>
                <p className="text-xs font-semibold mt-1">
                  {result.passed
                    ? "Status: PASSED (Qualified for Round 2 · HR Round)"
                    : `Status: NOT QUALIFIED (Minimum ${result.passMark ?? passMark} / ${result.total} required)`}
                </p>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your result has been automatically recorded with <strong>{companyName}</strong> HR.
                {result.passed ? " Our HR team will reach out shortly for your next round." : " Thank you for participating."}
              </p>
            </Card>
          </div>
        );
    }

    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] py-8 px-3 sm:px-6">
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="text-center space-y-1.5">
            <div className="flex justify-center mb-2">
              <img src="/corporate-mart-logo-dark.png" alt="CorporateMart" className="h-8 dark:hidden"/>
              <img src="/corporate-mart-logo.png" alt="CorporateMart" className="h-8 hidden dark:block"/>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {companyName} · Round 1 Aptitude Exam
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Candidate: <strong className="text-slate-800 dark:text-white">{candidate?.name}</strong> · Role: <strong>{candidate?.interestedRole}</strong>
            </p>
          </div>

          <Card className="p-4 bg-sky-50/70 dark:bg-sky-950/30 border-sky-200 dark:border-sky-900/50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-sky-900 dark:text-sky-200">
              <ClipboardCheck className="w-4 h-4 text-sky-600 shrink-0"/>
              <span><strong>{totalQuestions || 10} Multiple Choice Questions</strong> · Passing Score: <strong>{passMark} / {totalQuestions || 10}</strong></span>
            </div>
            <span className="text-xs font-bold text-sky-700 dark:text-sky-300 tabular-nums">
              Answered: {answeredCount} / {totalQuestions}
            </span>
          </Card>

          <form onSubmit={handleRequestSubmit} className="space-y-4">
            {questions.map((q, idx) => (
              <Card key={q.id} className="p-4 sm:p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                    <span className="text-sky-600 mr-1.5">Q{idx + 1}.</span>
                    {q.question}
                  </p>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 shrink-0">
                    {q.category}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {(q.options || []).map((opt, optIdx) => {
                      const selected = answers[q.id] === optIdx;
                      return (
                        <label
                          key={optIdx}
                          className={`flex items-center gap-3 p-3 rounded-xl border text-sm transition-colors ${submitting ? "opacity-60 cursor-not-allowed" : "cursor-pointer"} ${selected
                              ? "border-sky-500 bg-sky-50/80 text-sky-950 dark:bg-sky-950/40 dark:text-sky-100 font-semibold"
                              : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300"}`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            checked={selected}
                            disabled={submitting}
                            onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                            className="accent-sky-600 w-4 h-4 shrink-0"
                          />
                          <span>{opt}</span>
                        </label>
                      );
                  })}
                </div>
              </Card>
            ))}

            {submitError && (
              <p className="text-xs font-semibold text-rose-600 text-center">{submitError}</p>
            )}

            <div className="flex justify-end pt-2 pb-8">
              <Button type="submit" size="lg" loading={submitting} disabled={!allAnswered || submitting} className="w-full sm:w-auto">
                {submitting ? "Calculating Score..." : "Submit Aptitude Exam"}
              </Button>
            </div>
          </form>
        </div>
        <ConfirmModal
          open={confirmSubmitOpen}
          onClose={() => setConfirmSubmitOpen(false)}
          onConfirm={handleSubmit}
          title="Submit Aptitude Exam?"
          message={`You have answered ${answeredCount} of ${totalQuestions} questions. Once submitted, your answers cannot be changed.`}
          confirmLabel="Submit Final Answers"
          loading={submitting}
        />
      </div>
    );
}
