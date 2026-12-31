import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export const BRANCH_OPTIONS = [
    { value: "AHMEDABAD", label: "Ahmedabad", shortLabel: "AMD" },
    { value: "CHENNAI", label: "Chennai", shortLabel: "CHN" },
];

const BranchContext = createContext({
    branch: "AHMEDABAD",
    branchLabel: "Ahmedabad",
    setBranch: () => { },
});

export function useBranch() {
    return useContext(BranchContext);
}

function readInitialBranch() {
    try {
        const saved = localStorage.getItem("cm_branch");
        return String(saved || "").toUpperCase() === "CHENNAI" ? "CHENNAI" : "AHMEDABAD";
    }
    catch {
        return "AHMEDABAD";
    }
}

function readInitialTheme() {
    try {
        return localStorage.getItem("hr_theme") === "dark" ? "dark" : "light";
    }
    catch {
        return "light";
    }
}

const ThemeContext = createContext({
    theme: "light",
    toggleTheme: () => { },
});

export function useTheme() {
    return useContext(ThemeContext);
}

const ToastContext = createContext({ toast: () => { } });

export function useToast() {
    return useContext(ToastContext);
}

export function Providers({ children }) {
    const [queryClient] = useState(() => new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: 2 * 60_000,
                gcTime: 10 * 60_000,
                retry: 1,
                refetchOnWindowFocus: false,
            },
        },
    }));
    const [theme, setTheme] = useState(readInitialTheme);
    const [branch, setBranchState] = useState(readInitialBranch);
    const branchRef = useRef(branch);
    const [toasts, setToasts] = useState([]);
    const toastTimersRef = useRef(new Map());

    useEffect(() => {
        branchRef.current = branch;
    }, [branch]);

    useEffect(() => {
        document.documentElement.classList.toggle("dark", theme === "dark");
    }, [theme]);

    useEffect(() => {
        const timers = toastTimersRef.current;
        return () => {
            timers.forEach((t) => clearTimeout(t));
            timers.clear();
        };
    }, []);

    useEffect(() => {
        if (typeof window === "undefined" || typeof window.fetch !== "function")
            return;
        const origFetch = window.fetch.bind(window);
        const wrappedFetch = (input, init) => {
            let urlStr = "";
            if (typeof input === "string")
                urlStr = input;
            else if (input instanceof URL)
                urlStr = input.toString();
            else if (input && typeof input === "object" && "url" in input)
                urlStr = String(input.url || "");
            const isSameOriginApi = urlStr.startsWith("/api/") || urlStr.startsWith(`${window.location.origin}/api/`);
            if (!isSameOriginApi) {
                return origFetch(input, init);
            }
            const headers = new Headers(input instanceof Request ? input.headers : undefined);
            if (init?.headers) {
                new Headers(init.headers).forEach((v, k) => headers.set(k, v));
            }
            if (!headers.has("x-branch")) {
                headers.set("X-Branch", branchRef.current);
            }
            return origFetch(input, { ...init, headers });
        };
        window.fetch = wrappedFetch;
        return () => {
            if (window.fetch === wrappedFetch) {
                window.fetch = origFetch;
            }
        };
    }, []);

    const dismissToast = useCallback((id) => {
        const timer = toastTimersRef.current.get(id);
        if (timer) {
            clearTimeout(timer);
            toastTimersRef.current.delete(id);
        }
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const toast = useCallback((title, type = "info") => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        setToasts((prev) => {
            const next = [...prev, { id, title, type }];
            if (next.length > 5) {
                const dropped = next.shift();
                if (dropped) {
                    const oldTimer = toastTimersRef.current.get(dropped.id);
                    if (oldTimer) {
                        clearTimeout(oldTimer);
                        toastTimersRef.current.delete(dropped.id);
                    }
                }
            }
            return next;
        });
        const timer = setTimeout(() => {
            toastTimersRef.current.delete(id);
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 4000);
        toastTimersRef.current.set(id, timer);
    }, []);

    const setBranch = useCallback(async (next) => {
        const normalized = String(next || "").toUpperCase() === "CHENNAI" ? "CHENNAI" : "AHMEDABAD";
        if (normalized === branchRef.current)
            return;
        branchRef.current = normalized;
        setBranchState(normalized);
        try {
            localStorage.setItem("cm_branch", normalized);
        }
        catch {
            // ignore storage quota errors
        }
        const predicate = (q) => q.queryKey[0] !== "auth-me" && q.queryKey[0] !== "dev-emails" && q.queryKey[0] !== "auth-profile";
        await queryClient.cancelQueries({ predicate });
        queryClient.removeQueries({ predicate });
        toast(`Switched to ${normalized === "CHENNAI" ? "Chennai" : "Ahmedabad"} branch`, "info");
    }, [queryClient, toast]);

    const toggleTheme = useCallback(() => {
        setTheme((prev) => {
            const next = prev === "light" ? "dark" : "light";
            try {
                localStorage.setItem("hr_theme", next);
            }
            catch {
                // ignore storage errors
            }
            document.documentElement.classList.toggle("dark", next === "dark");
            return next;
        });
    }, []);

    const branchLabel = branch === "CHENNAI" ? "Chennai" : "Ahmedabad";
    const themeValue = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme]);
    const branchValue = useMemo(() => ({ branch, branchLabel, setBranch }), [branch, branchLabel, setBranch]);
    const toastValue = useMemo(() => ({ toast }), [toast]);

    return (<QueryClientProvider client={queryClient}>
      <ThemeContext.Provider value={themeValue}>
        <BranchContext.Provider value={branchValue}>
          <ToastContext.Provider value={toastValue}>
            {children}
          <div className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-4 z-[120] flex flex-col gap-2 sm:max-w-sm">
            {toasts.map((t) => (<div key={t.id} className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium transition-all ${t.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950 dark:border-emerald-800 dark:text-emerald-100"
                : t.type === "error"
                    ? "bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950 dark:border-rose-800 dark:text-rose-100"
                    : "bg-white border-slate-200 text-slate-900 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"}`}>
                {t.type === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0"/>}
                {t.type === "error" && <AlertCircle className="w-4 h-4 text-rose-600 shrink-0"/>}
                {t.type === "info" && <Info className="w-4 h-4 text-blue-600 shrink-0"/>}
                <span className="flex-1">{t.title}</span>
                <button type="button" aria-label="Dismiss notification" onClick={() => dismissToast(t.id)} className="opacity-60 hover:opacity-100 cursor-pointer">
                  <X className="w-3.5 h-3.5"/>
                </button>
              </div>))}
          </div>
          </ToastContext.Provider>
        </BranchContext.Provider>
      </ThemeContext.Provider>
    </QueryClientProvider>);
}
