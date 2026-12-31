import React, { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, ExternalLink, FileText } from "lucide-react";
import { BrandedLoader, Button, Card, StatusBadge } from "../components/ui/primitives";
import { Pagination } from "../components/ui/pagination";
import { useToast } from "../components/providers";
import { apiJson, parseJsonSafe } from "../lib/api";
import { EMPTY_ARRAY, formatINR } from "../lib/utils";

const PAGE_SIZE = 10;

export default function EmployeeSlipsPage() {
    const { toast } = useToast();
    const [page, setPage] = useState(1);
    const [busySlipIds, setBusySlipIds] = useState(() => new Set());
    const busySlipRef = useRef(new Set());

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["my-slips"],
        queryFn: ({ signal }) => apiJson("/api/payroll/my-slips", { signal }),
    });

    const slips = data?.slips || EMPTY_ARRAY;
    const totalPages = Math.max(1, Math.ceil(slips.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const paginatedSlips = slips.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    async function openSlipFile(item, download = false) {
        const slipId = String(item._id);
        if (busySlipRef.current.has(slipId))
            return;
        busySlipRef.current.add(slipId);
        setBusySlipIds((prev) => {
            const next = new Set(prev);
            next.add(slipId);
            return next;
        });
        try {
            const res = await fetch(`/api/slips/${slipId}/download${download ? "" : "?view=1"}`, {
                credentials: "include",
            });
            if (!res.ok) {
                const err = await parseJsonSafe(res);
                toast(err.error || "Failed to load salary slip", "error");
                return;
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            if (download) {
                const a = document.createElement("a");
                a.href = url;
                a.download = `Payslip-${item.employeeCode}-${item.month}.pdf`;
                document.body.appendChild(a);
                a.click();
                a.remove();
            }
            else {
                window.open(url, "_blank", "noopener,noreferrer");
            }
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
        }
        catch {
            toast("Unable to load salary slip PDF", "error");
        }
        finally {
            busySlipRef.current.delete(slipId);
            setBusySlipIds((prev) => {
                const next = new Set(prev);
                next.delete(slipId);
                return next;
            });
        }
    }

    if (isLoading) {
        return <BrandedLoader label="Loading your salary slips..."/>;
    }

    if (isError) {
        return (
          <Card className="p-8 text-center space-y-3 max-w-lg mx-auto my-8">
            <p className="text-base font-bold text-slate-900 dark:text-white">Failed to load salary slips</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {error?.message || "Unable to fetch your salary slips. Please try again."}
            </p>
            <div className="pt-1">
              <Button type="button" onClick={() => refetch()}>Retry</Button>
            </div>
          </Card>
        );
    }

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Salary Slips</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            View and download your official paid monthly salary slips.
          </p>
        </div>

        <Card className="overflow-hidden">
          {slips.length === 0 ? (
            <div className="py-14 text-center space-y-2 text-slate-500 dark:text-slate-400">
              <FileText className="w-8 h-8 mx-auto text-slate-400"/>
              <p className="text-sm font-medium">No paid salary slips available yet.</p>
            </div>
          ) : (
            <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase text-slate-500 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3">Payable Days</th>
                    <th className="px-4 py-3">Gross Earned</th>
                    <th className="px-4 py-3">Deductions</th>
                    <th className="px-4 py-3">Net Paid</th>
                    <th className="px-4 py-3">Payment Ref</th>
                    <th className="px-4 py-3 text-right">Payslip PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {paginatedSlips.map((s) => {
                    const slipBusy = busySlipIds.has(String(s._id));
                    return (
                    <tr key={s._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                      <td className="px-4 py-3 font-mono font-bold">{s.month}</td>
                      <td className="px-4 py-3 font-mono text-xs">{s.payableDays} / {s.workingDaysBasis || s.totalDaysInMonth}</td>
                      <td className="px-4 py-3 tabular-nums">{formatINR(s.grossEarnedPaise)}</td>
                      <td className="px-4 py-3 tabular-nums text-rose-600">-{formatINR(s.totalDeductionsPaise)}</td>
                      <td className="px-4 py-3 tabular-nums font-bold text-emerald-600">{formatINR(s.netPayPaise)}</td>
                      <td className="px-4 py-3 text-xs">
                        <StatusBadge status={s.paymentStatus}/>
                        {s.utrReference && <div className="font-mono text-slate-400 mt-0.5">{s.utrReference}</div>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button size="sm" variant="outline" loading={slipBusy} disabled={slipBusy} onClick={() => openSlipFile(s, false)}>
                            <ExternalLink className="w-3.5 h-3.5"/> View
                          </Button>
                          <Button size="sm" variant="outline" disabled={slipBusy} onClick={() => openSlipFile(s, true)}>
                            <Download className="w-3.5 h-3.5"/> Download
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={safePage} totalItems={slips.length} pageSize={PAGE_SIZE} onPageChange={setPage}/>
            </>
          )}
        </Card>
      </div>
    );
}
