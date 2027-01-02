import React from "react";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
    LabelList,
    Legend,
} from "recharts";

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmtShortDate(mmdd) {
    const [m, d] = String(mmdd || "").split("-");
    const mIdx = Number(m) - 1;
    return mIdx >= 0 && mIdx < 12 ? `${d} ${MONTHS_SHORT[mIdx]}` : mmdd;
}
function fmtShortMonth(yyyymm) {
    const [y, m] = String(yyyymm || "").split("-");
    const mIdx = Number(m) - 1;
    return mIdx >= 0 && mIdx < 12 ? `${MONTHS_SHORT[mIdx]} ${y}` : yyyymm;
}
function fmtRupeesCompact(val) {
    const n = Number(val) || 0;
    if (n === 0)
        return "₹0";
    if (n >= 100000)
        return `₹${(n / 100000).toFixed(1).replace(/\.0$/, "")}L`;
    if (n >= 1000)
        return `₹${Math.round(n / 1000)}k`;
    return `₹${n}`;
}
function fmtRupeesExact(val) {
    return `₹${(Number(val) || 0).toLocaleString("en-IN")}`;
}

function FriendlyTooltip({ active, payload, label, labelFormatter, valueFormatter }) {
    if (!active || !payload?.length)
        return null;
    const title = labelFormatter ? labelFormatter(label) : label;
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-lg text-xs">
        <p className="font-bold text-slate-800 dark:text-slate-100 mb-1.5">{title}</p>
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-5 py-0.5">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }}/>
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {valueFormatter ? valueFormatter(entry.value) : entry.value}
            </span>
          </div>
        ))}
      </div>
    );
}

export function PayoutTrendChart({ data }) {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 24, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
          <XAxis dataKey="month" tickFormatter={fmtShortMonth} fontSize={12} axisLine={false} tickLine={false}/>
          <YAxis tickFormatter={fmtRupeesCompact} fontSize={12} axisLine={false} tickLine={false} width={58}/>
          <Tooltip content={<FriendlyTooltip labelFormatter={fmtShortMonth} valueFormatter={fmtRupeesExact}/>}/>
          <Bar dataKey="net" name="Net Paid" fill="#0ea5e9" maxBarSize={56} radius={[8, 8, 0, 0]}>
            <LabelList dataKey="net" position="top" formatter={fmtRupeesExact} fontSize={11} fill="#0369a1"/>
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
}

export function DepartmentCostChart({ data }) {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 24, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
          <XAxis dataKey="department" fontSize={12} axisLine={false} tickLine={false}/>
          <YAxis tickFormatter={fmtRupeesCompact} fontSize={12} axisLine={false} tickLine={false} width={58}/>
          <Tooltip content={<FriendlyTooltip valueFormatter={fmtRupeesExact}/>}/>
          <Bar dataKey="net" name="Net Payout" fill="#10b981" maxBarSize={56} radius={[8, 8, 0, 0]}>
            <LabelList dataKey="net" position="top" formatter={fmtRupeesExact} fontSize={11} fill="#047857"/>
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
}

export function DepartmentHeadcountChart({ data }) {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 24, right: 16, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
          <XAxis dataKey="department" fontSize={12} axisLine={false} tickLine={false}/>
          <YAxis fontSize={12} allowDecimals={false} axisLine={false} tickLine={false}/>
          <Tooltip content={<FriendlyTooltip valueFormatter={(v) => `${v} employee${v === 1 ? "" : "s"}`}/>}/>
          <Bar dataKey="count" name="Employees" fill="#4f46e5" maxBarSize={52} radius={[8, 8, 0, 0]}>
            <LabelList dataKey="count" position="top" fontSize={12} fontWeight={600} fill="#4338ca"/>
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
}

export function AttendanceTrendChart({ data }) {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
          <XAxis dataKey="date" tickFormatter={fmtShortDate} fontSize={11} axisLine={false} tickLine={false}/>
          <YAxis fontSize={12} allowDecimals={false} axisLine={false} tickLine={false}/>
          <Tooltip content={<FriendlyTooltip labelFormatter={fmtShortDate}/>}/>
          <Legend wrapperStyle={{ fontSize: "12px" }} iconType="circle" iconSize={8}/>
          <Bar dataKey="present" name="Present" stackId="att" fill="#10b981" maxBarSize={24} radius={[4, 4, 0, 0]}/>
          <Bar dataKey="leave" name="On Leave" stackId="att" fill="#f59e0b" maxBarSize={24}/>
          <Bar dataKey="absent" name="Absent" stackId="att" fill="#f43f5e" maxBarSize={24}/>
        </BarChart>
      </ResponsiveContainer>
    );
}

export function SalaryCostTrendChart({ data }) {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 24, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2}/>
          <XAxis dataKey="month" tickFormatter={fmtShortMonth} fontSize={12} axisLine={false} tickLine={false}/>
          <YAxis tickFormatter={fmtRupeesCompact} fontSize={12} axisLine={false} tickLine={false} width={58}/>
          <Tooltip content={<FriendlyTooltip labelFormatter={fmtShortMonth} valueFormatter={fmtRupeesExact}/>}/>
          <Bar dataKey="net" name="Net Salary" fill="#0ea5e9" maxBarSize={56} radius={[8, 8, 0, 0]}>
            <LabelList dataKey="net" position="top" formatter={fmtRupeesExact} fontSize={11} fill="#0369a1"/>
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
}
