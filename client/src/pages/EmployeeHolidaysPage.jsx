import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays } from "lucide-react";
import { BrandedLoader, Card, Input, Select } from "../components/ui/primitives";
import { getTodayDate } from "../lib/utils";

export default function EmployeeHolidaysPage() {
    const today = getTodayDate();
    const [year, setYear] = useState(today.slice(0, 4));
    const [search, setSearch] = useState("");

    const { data, isLoading } = useQuery({
        queryKey: ["holidays", year],
        queryFn: () => fetch(`/api/holidays?year=${year}`, { credentials: "include" }).then((r) => r.json()),
    });

    const holidays = (data?.holidays || []).filter((h) => !search.trim() || `${h.name} ${h.date}`.toLowerCase().includes(search.trim().toLowerCase()));
    const nextHoliday = (data?.holidays || []).find((h) => h.date >= today);

    if (isLoading) {
        return <BrandedLoader label="Loading holiday calendar..."/>;
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Company Holiday Calendar</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Official public &amp; company holidays for {year}.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input placeholder="Search holiday..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-48"/>
            <Select value={year} onChange={(e) => setYear(e.target.value)} className="w-28">
              {["2025", "2026", "2027"].map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </div>
        </div>

        {nextHoliday && (
          <Card className="p-5 flex items-center gap-4 border-purple-200/80 dark:border-purple-800/60 bg-purple-50/50 dark:bg-purple-950/20">
            <div className="p-3 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
              <CalendarDays className="w-5 h-5"/>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">Next Upcoming Holiday</p>
              <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{nextHoliday.name}</p>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{nextHoliday.date}</p>
            </div>
          </Card>
        )}

        <Card className="overflow-hidden">
          {holidays.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No holidays configured for {year}.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {holidays.map((h) => {
                const dayName = new Date(`${h.date}T00:00:00`).toLocaleDateString("en-US", { weekday: "long" });
                const isPast = h.date < today;
                return (
                  <div key={h._id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                    <div>
                      <p className={`font-semibold text-sm ${isPast ? "text-slate-400" : "text-slate-900 dark:text-white"}`}>{h.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{dayName}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {h.isOptional && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                          Optional
                        </span>
                      )}
                      <span className="font-mono text-xs font-bold px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {h.date}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    );
}
