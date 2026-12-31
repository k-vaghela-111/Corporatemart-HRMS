import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/utils";
import { Eye, EyeOff, Loader2, X } from "lucide-react";

export function Card({ className, children }) {
    return (
      <div
        className={cn(
          "rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04),0_1px_2px_-1px_rgba(15,23,42,0.04)] dark:border-slate-800/80 dark:bg-slate-900/95",
          className
        )}
      >
        {children}
      </div>
    );
}

export function Button({ variant = "primary", size = "md", loading = false, disabled, children, className, ...props }) {
    const variants = {
        primary: "bg-sky-600 text-white hover:bg-sky-700 disabled:bg-sky-400/70 shadow-sm shadow-sky-600/20",
        secondary: "bg-slate-100 text-slate-900 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700",
        outline: "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 shadow-2xs",
        danger: "bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-400/70 shadow-sm shadow-rose-600/20",
        ghost: "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    };
    const sizes = {
        sm: "px-3 py-1.5 text-xs rounded-xl",
        md: "px-4 py-2 text-sm rounded-xl",
        lg: "px-5 py-2.5 text-sm rounded-xl",
    };
    return (
      <button
        disabled={Boolean(disabled || loading)}
        className={cn(
          "inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0"/>}
        {children}
      </button>
    );
}

export const Input = React.forwardRef(function Input({ className, type, min, max, onWheel, ...props }, ref) {
    const dateMin = type === "date" ? (min ?? "1900-01-01") : min;
    const dateMax = type === "date" ? (max ?? "2099-12-31") : max;
    return (
      <input
        ref={ref}
        type={type}
        min={dateMin}
        max={dateMax}
        onWheel={(e) => {
          if (type === "number") e.currentTarget.blur();
          onWheel?.(e);
        }}
        className={cn(
          "w-full h-10 rounded-xl border border-slate-300/80 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-2xs placeholder:text-slate-400 transition-colors hover:border-slate-400/80 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600 dark:disabled:bg-slate-800",
          className
        )}
        {...props}
      />
    );
});

export const PasswordInput = React.forwardRef(function PasswordInput({ className, ...props }, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? "text" : "password"}
          className={cn("pr-10", className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          title={visible ? "Hide password" : "Show password"}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
        >
          {visible ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
        </button>
      </div>
    );
});

export const Select = React.forwardRef(function Select({ className, ...props }, ref) {
    return (
      <select
        ref={ref}
        className={cn(
          "custom-select w-full h-10 rounded-xl border border-slate-300/80 bg-white pl-3.5 pr-9 py-2 text-sm font-medium text-slate-800 shadow-2xs transition-colors cursor-pointer hover:border-slate-400/80 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:opacity-60 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600",
          className
        )}
        {...props}
      />
    );
});

export const Textarea = React.forwardRef(function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(
          "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600",
          className
        )}
        {...props}
      />
    );
});

export function Label({ children, required, className }) {
    return (
      <label
        className={cn(
          "block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5",
          className
        )}
      >
        {children}
        {required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
    );
}

const STATUS_MAP = {
    PENDING_REVIEW: { badge: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30", dot: "bg-amber-500" },
    PENDING: { badge: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30", dot: "bg-amber-500" },
    CORRECTION_REQUESTED: { badge: "bg-orange-50 text-orange-700 ring-orange-600/20 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-500/30", dot: "bg-orange-500" },
    APPROVED: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30", dot: "bg-emerald-500" },
    ACTIVE: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30", dot: "bg-emerald-500" },
    PAID: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30", dot: "bg-emerald-500" },
    FULLY_PAID: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30", dot: "bg-emerald-500" },
    SENT: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30", dot: "bg-emerald-500" },
    GENERATED: { badge: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-500/30", dot: "bg-sky-500" },
    HR_DRAFT: { badge: "bg-slate-100 text-slate-700 ring-slate-600/15 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700", dot: "bg-slate-400" },
    SENT_TO_ACCOUNTS: { badge: "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-500/30", dot: "bg-indigo-500" },
    UNDER_REVIEW: { badge: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-500/30", dot: "bg-sky-500" },
    PARTIALLY_PAID: { badge: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30", dot: "bg-amber-500" },
    UNPAID: { badge: "bg-slate-100 text-slate-700 ring-slate-600/15 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700", dot: "bg-slate-400" },
    NOT_GENERATED: { badge: "bg-slate-100 text-slate-600 ring-slate-500/15 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700", dot: "bg-slate-400" },
    NOT_STARTED: { badge: "bg-slate-100 text-slate-600 ring-slate-500/15 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700", dot: "bg-slate-400" },
    AWAITING_HR: { badge: "bg-slate-100 text-slate-600 ring-slate-500/15 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700", dot: "bg-slate-400" },
    REJECTED: { badge: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30", dot: "bg-rose-500" },
    FAILED: { badge: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30", dot: "bg-rose-500" },
    EXITED: { badge: "bg-slate-200 text-slate-700 ring-slate-600/15 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700", dot: "bg-slate-500" },
    PRESENT: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30", dot: "bg-emerald-500" },
    ABSENT: { badge: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30", dot: "bg-rose-500" },
    UNPAID_LEAVE: { badge: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30", dot: "bg-rose-500" },
    PAID_LEAVE: { badge: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-500/30", dot: "bg-sky-500" },
    HALF_DAY: { badge: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30", dot: "bg-amber-500" },
    WFH: { badge: "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-500/30", dot: "bg-indigo-500" },
    EARLY_GOING: { badge: "bg-orange-50 text-orange-700 ring-orange-600/20 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-500/30", dot: "bg-orange-500" },
    HOLIDAY: { badge: "bg-purple-50 text-purple-700 ring-purple-600/20 dark:bg-purple-950/60 dark:text-purple-300 dark:ring-purple-500/30", dot: "bg-purple-500" },
};

export function StatusBadge({ status }) {
    const key = String(status || "UNKNOWN");
    const entry = STATUS_MAP[key] || {
        badge: "bg-slate-100 text-slate-700 ring-slate-600/15 dark:bg-slate-800 dark:text-slate-300",
        dot: "bg-slate-400",
    };
    return (
      <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap", entry.badge)}>
        <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", entry.dot)}/>
        {key.replace(/_/g, " ")}
      </span>
    );
}

export function Modal({ open, onClose, title, children, maxWidth = "max-w-lg", disableClose = false }) {
    useEffect(() => {
        if (!open)
            return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKeyDown = (e) => {
            if (e.key === "Escape" && !disableClose)
                onClose?.();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [open, onClose, disableClose]);

    if (!open || typeof document === "undefined")
        return null;

    return createPortal(
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-sm overflow-y-auto"
        onClick={(e) => {
            if (e.target === e.currentTarget && !disableClose)
                onClose?.();
        }}
      >
        <div className={cn("w-full my-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 max-h-[92vh] sm:max-h-[90vh] flex flex-col", maxWidth)}>
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4 dark:border-slate-800 shrink-0">
            <h3 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">{title}</h3>
            <button
              type="button"
              disabled={disableClose}
              onClick={() => { if (!disableClose) onClose?.(); }}
              aria-label="Close modal"
              title="Close"
              className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              <X className="w-5 h-5"/>
            </button>
          </div>
          <div className="overflow-y-auto p-4 sm:p-6">{children}</div>
        </div>
      </div>,
      document.body
    );
}

export function ConfirmModal({ open, onClose, onConfirm, title = "Confirm Action", message, confirmLabel = "Confirm", variant = "primary", loading = false }) {
    const busyRef = useRef(false);
    useEffect(() => {
        if (!loading && !open) {
            busyRef.current = false;
        }
        else if (!loading) {
            busyRef.current = false;
        }
    }, [loading, open]);
    async function handleConfirm() {
        if (loading || busyRef.current)
            return;
        busyRef.current = true;
        try {
            await onConfirm?.();
        }
        finally {
            busyRef.current = false;
        }
    }
    return (
      <Modal open={open} onClose={onClose} disableClose={loading} title={title} maxWidth="max-w-md">
        <div className="space-y-5">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="button" variant={variant} loading={loading} disabled={loading} onClick={handleConfirm}>
              {loading ? "Processing..." : confirmLabel}
            </Button>
          </div>
        </div>
      </Modal>
    );
}

export function Skeleton({ className }) {
    return <div className={cn("animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800", className)}/>;
}

export function BrandedLoader({ fullScreen = false, label = "Loading..." }) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-5 select-none animate-page",
          fullScreen
            ? "min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] px-4"
            : "min-h-[48vh] py-16 px-4"
        )}
      >
        <div className="relative flex flex-col items-center">
          <div className="pointer-events-none absolute -inset-6 rounded-full bg-sky-400/15 blur-2xl dark:bg-sky-500/10 animate-pulse"/>
          <img
            src="/corporate-mart-logo-dark.png"
            alt="CorporateMart"
            className="relative h-8 sm:h-9 w-auto object-contain dark:hidden"
          />
          <img
            src="/corporate-mart-logo.png"
            alt="CorporateMart"
            className="relative h-8 sm:h-9 w-auto object-contain hidden dark:block"
          />
        </div>
        <div className="w-48 h-1.5 rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden relative shadow-inner">
          <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-sky-400 via-indigo-500 to-sky-400 animate-shimmer"/>
        </div>
        <p className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
      </div>
    );
}
