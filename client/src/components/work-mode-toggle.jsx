import React, { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";

export function WorkModeToggle({ checked, disabled = false, loading = false, chennaiBranch = false, onToggle, compact = false }) {
    if (chennaiBranch) {
        return (
          <span
            title="Chennai Branch — Face Scan + GPS attendance enabled by default"
            className={`inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 font-semibold whitespace-nowrap ${compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"}`}
          >
            Chennai Branch
          </span>
        );
    }
    const isDisabled = disabled || loading;
    const lockRef = useRef(false);
    const timerRef = useRef(null);

    useEffect(() => {
        if (!loading) {
            lockRef.current = false;
        }
    }, [loading, checked]);

    useEffect(() => () => {
        if (timerRef.current)
            clearTimeout(timerRef.current);
    }, []);

    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={checked ? "Work From Home enabled. Click to switch to Office." : "Office mode enabled. Click to switch to Work From Home."}
        title={checked ? "WFH (Face Scan + GPS) — click to switch to Office" : "Office — click to switch to Work From Home (WFH)"}
        disabled={isDisabled}
        onClick={(e) => {
            e.stopPropagation();
            if (isDisabled || lockRef.current)
                return;
            lockRef.current = true;
            if (timerRef.current)
                clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => {
                lockRef.current = false;
                timerRef.current = null;
            }, 350);
            onToggle?.(!checked);
        }}
        className={`inline-flex items-center gap-2 rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"} font-semibold ${checked
            ? "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
            : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"} ${isDisabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-600"}`}
      >
        <span
          className={`relative inline-flex shrink-0 items-center rounded-full transition-colors ${compact ? "h-4 w-7" : "h-4.5 w-8"} ${checked ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-600"}`}
        >
          <span
            className={`inline-flex items-center justify-center rounded-full bg-white shadow-sm transition-transform ${compact ? "h-3 w-3" : "h-3.5 w-3.5"} ${checked ? (compact ? "translate-x-3.5" : "translate-x-4") : "translate-x-0.5"}`}
          >
            {loading && <Loader2 className="h-2.5 w-2.5 animate-spin text-indigo-600"/>}
          </span>
        </span>
        <span className="whitespace-nowrap">{checked ? "WFH" : "Office"}</span>
      </button>
    );
}
