import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Cake } from "lucide-react";
import { Card, StatusBadge } from "./ui/primitives";

export function BirthdayWishesCard() {
    const { data, isLoading } = useQuery({
        queryKey: ["birthdays"],
        queryFn: () => fetch("/api/birthdays", { credentials: "include" }).then((r) => r.json()),
    });

    const todayList = data?.todayBirthdays || [];
    const upcomingList = data?.upcomingBirthdays || [];

    return (
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-pink-50 dark:bg-pink-950/50 text-pink-600 dark:text-pink-400">
              <Cake className="w-4 h-4"/>
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">Employee Birthdays</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mail &amp; WhatsApp wishes are automatically sent to the employee, HR, Admin &amp; Accounts on the birthdate.
              </p>
            </div>
          </div>
          {todayList.length > 0 && (
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300">
              {todayList.length} Today
            </span>
          )}
        </div>

        {isLoading ? (
          <p className="text-xs text-slate-400 py-4 text-center">Loading birthdays...</p>
        ) : todayList.length === 0 && upcomingList.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No employee birthdays in the next 30 days.
          </p>
        ) : (
          <div className="space-y-2.5">
            {todayList.map((b) => (
              <div
                key={b.employeeId}
                className="p-3 rounded-xl border border-pink-200 dark:border-pink-800/70 bg-pink-50/60 dark:bg-pink-950/25 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">{b.fullName}</p>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-pink-600 text-white">Today</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {b.employeeCode} · {b.department} · {b.designation}
                  </p>
                </div>
                <StatusBadge status={b.wishSentThisYear ? "SENT" : "PENDING"}/>
              </div>
            ))}

            {upcomingList.slice(0, 6).map((b) => (
              <div
                key={b.employeeId}
                className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-sm text-slate-800 dark:text-slate-100">{b.fullName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {b.department} · {b.designation}
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {b.dobMonthDay} · in {b.daysUntil} day{b.daysUntil === 1 ? "" : "s"}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    );
}
