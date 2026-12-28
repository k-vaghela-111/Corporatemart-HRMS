import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { BrandedLoader, Button, Card, ConfirmModal, Input, Label, Select } from "../components/ui/primitives";
import { useToast } from "../components/providers";
import { getTodayDate } from "../lib/utils";
import { exportToExcel } from "../lib/export-excel";

export default function HolidaysPage() {
    const qc = useQueryClient();
    const { toast } = useToast();

    const [holDate, setHolDate] = useState("");
    const [holName, setHolName] = useState("");
    const [holYear, setHolYear] = useState(getTodayDate().slice(0, 4));
    const [holSearch, setHolSearch] = useState("");
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [adding, setAdding] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const { data: meData } = useQuery({
        queryKey: ["auth-me"],
        queryFn: () => fetch("/api/auth/me", { credentials: "include" }).then((r) => r.json()),
    });
    const isAdmin = meData?.user?.role === "ADMIN";
    const { data, isLoading } = useQuery({
        queryKey: ["holidays", holYear],
        queryFn: () => fetch(`/api/holidays?year=${holYear}`, { credentials: "include" }).then((r) => r.json()),
    });

    const filteredHolidays = useMemo(() => {
        const list = data?.holidays || [];
        if (!holSearch.trim())
            return list;
        const q = holSearch.trim().toLowerCase();
        return list.filter((h) => `${h.name} ${h.date}`.toLowerCase().includes(q));
    }, [data?.holidays, holSearch]);

    async function addHoliday(e) {
        e.preventDefault();
        setAdding(true);
        try {
            const res = await fetch("/api/holidays", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ date: holDate, name: holName }),
            });
            if (res.ok) {
                toast("Holiday added", "success");
                setHolDate("");
                setHolName("");
                qc.invalidateQueries({ queryKey: ["holidays"] });
            }
            else {
                const d = await res.json().catch(() => ({}));
                toast(d.error || "Failed to add holiday", "error");
            }
        }
        finally {
            setAdding(false);
        }
    }

    function handleExportExcel() {
        exportToExcel(`holidays-${holYear}.xlsx`, `Holidays ${holYear}`, [
            { header: "Date", key: "date" },
            { header: "Day", value: (h) => new Date(`${h.date}T00:00:00`).toLocaleDateString("en-US", { weekday: "long" }) },
            { header: "Holiday Name", key: "name" },
            { header: "Type", value: (h) => (h.isOptional ? "Optional" : "Mandatory") },
        ], filteredHolidays);
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Holidays</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage annual company holidays shown across attendance and employee calendars.
            </p>
          </div>
          {isAdmin && (
            <Button variant="outline" onClick={handleExportExcel} disabled={!filteredHolidays.length} className="shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600"/> Export Excel
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <CalendarDays className="w-4 h-4 text-sky-600"/>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Add Holiday</h2>
            </div>
            <form onSubmit={addHoliday} className="space-y-3.5">
              <div>
                <Label required>Date</Label>
                <Input type="date" value={holDate} onChange={(e) => setHolDate(e.target.value)} required/>
              </div>
              <div>
                <Label required>Holiday Name</Label>
                <Input value={holName} onChange={(e) => setHolName(e.target.value)} placeholder="e.g. Republic Day" required/>
              </div>
              <Button type="submit" className="w-full" loading={adding}><Plus className="w-4 h-4"/> {adding ? "Adding..." : "Add Holiday"}</Button>
            </form>
          </Card>

          <Card className="md:col-span-2 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 mb-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Company Holidays ({filteredHolidays.length})
              </h2>
              <div className="flex items-center gap-2">
                <Input placeholder="Search holiday..." value={holSearch} onChange={(e) => setHolSearch(e.target.value)} className="w-44 h-8 py-1 text-xs"/>
                <Select value={holYear} onChange={(e) => setHolYear(e.target.value)} className="w-28 h-8 py-1 text-xs">
                  {["2025", "2026", "2027"].map((y) => (<option key={y} value={y}>{y}</option>))}
                </Select>
              </div>
            </div>
            {isLoading ? (
              <BrandedLoader label="Loading holidays..."/>
            ) : filteredHolidays.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No holidays found for {holYear}.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredHolidays.map((h) => (
                  <div key={h._id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-sm">{h.name}</p>
                      <p className="text-xs font-mono text-slate-500 tabular-nums">{h.date}</p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(h)}>
                      <Trash2 className="w-4 h-4 text-rose-500"/>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <ConfirmModal
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          title="Delete Holiday?"
          message={`Remove company holiday "${deleteTarget?.name}" (${deleteTarget?.date})?`}
          confirmLabel="Delete Holiday"
          variant="danger"
          loading={deleting}
          onConfirm={async () => {
              if (!deleteTarget)
                  return;
              setDeleting(true);
              try {
                  const res = await fetch(`/api/holidays/${deleteTarget._id}`, { method: "DELETE", credentials: "include" });
                  if (!res.ok) {
                      const d = await res.json().catch(() => ({}));
                      toast(d.error || "Failed to delete holiday", "error");
                      return;
                  }
                  toast("Holiday removed", "info");
                  setDeleteTarget(null);
                  qc.invalidateQueries({ queryKey: ["holidays"] });
              }
              finally {
                  setDeleting(false);
              }
          }}
        />
      </div>
    );
}
