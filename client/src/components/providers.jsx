import React, { createContext, useContext, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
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
                staleTime: 30_000,
                gcTime: 5 * 60_000,
                retry: 1,
                refetchOnWindowFocus: false,
                placeholderData: (prev) => prev,
            },
        },
    }));
    const [theme, setTheme] = useState("light");
    const [toasts, setToasts] = useState([]);
    useEffect(() => {
        const saved = localStorage.getItem("hr_theme");
        if (saved === "dark") {
            setTheme("dark");
            document.documentElement.classList.add("dark");
        }
    }, []);
    const toggleTheme = () => {
        setTheme((prev) => {
            const next = prev === "light" ? "dark" : "light";
            localStorage.setItem("hr_theme", next);
            document.documentElement.classList.toggle("dark", next === "dark");
            return next;
        });
    };
    const toast = (title, type = "info") => {
        const id = Math.random().toString(36).slice(2);
        setToasts((prev) => [...prev, { id, title, type }]);
        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 4000);
    };
    return (<QueryClientProvider client={queryClient}>
      <ThemeContext.Provider value={{ theme, toggleTheme }}>
        <ToastContext.Provider value={{ toast }}>
          {children}
          <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
            {toasts.map((t) => (<div key={t.id} className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium transition-all ${t.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950 dark:border-emerald-800 dark:text-emerald-100"
                : t.type === "error"
                    ? "bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950 dark:border-rose-800 dark:text-rose-100"
                    : "bg-white border-slate-200 text-slate-900 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"}`}>
                {t.type === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0"/>}
                {t.type === "error" && <AlertCircle className="w-4 h-4 text-rose-600 shrink-0"/>}
                {t.type === "info" && <Info className="w-4 h-4 text-blue-600 shrink-0"/>}
                <span className="flex-1">{t.title}</span>
                <button onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))} className="opacity-60 hover:opacity-100">
                  <X className="w-3.5 h-3.5"/>
                </button>
              </div>))}
          </div>
        </ToastContext.Provider>
      </ThemeContext.Provider>
    </QueryClientProvider>);
}
