import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./primitives";

export function Pagination({ page, totalItems, pageSize = 10, onPageChange }) {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    if (totalItems <= pageSize)
        return null;
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize + 1;
    const end = Math.min(totalItems, safePage * pageSize);

    const pages = [];
    for (let i = 1; i <= totalPages; i++) {
        if (i === 1 || i === totalPages || Math.abs(i - safePage) <= 1) {
            pages.push(i);
        }
        else if (pages[pages.length - 1] !== "...") {
            pages.push("...");
        }
    }

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-xs">
        <span className="text-slate-500 dark:text-slate-400">
          Showing <strong className="text-slate-800 dark:text-slate-200">{start}–{end}</strong> of{" "}
          <strong className="text-slate-800 dark:text-slate-200">{totalItems}</strong>
        </span>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="h-8 px-2.5 text-xs"
          >
            <ChevronLeft className="w-3.5 h-3.5"/> Prev
          </Button>
          {pages.map((p, idx) => p === "..." ? (
            <span key={`e-${idx}`} className="px-2 text-slate-400">…</span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              className={`min-w-8 h-8 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${p === safePage
                  ? "bg-sky-600 text-white"
                  : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"}`}
            >
              {p}
            </button>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="h-8 px-2.5 text-xs"
          >
            Next <ChevronRight className="w-3.5 h-3.5"/>
          </Button>
        </div>
      </div>
    );
}
