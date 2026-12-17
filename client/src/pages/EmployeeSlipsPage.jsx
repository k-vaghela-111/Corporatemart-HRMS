import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, ExternalLink, FileText } from "lucide-react";
import { BrandedLoader, Button, Card, StatusBadge } from "../components/ui/primitives";
import { useToast } from "../components/providers";
import { formatINR } from "../lib/utils";

export default function EmployeeSlipsPage() {
    const { toast } = useToast();
    const { data, isLoading } = useQuery({
        queryKey: ["my-slips"],
        queryFn: () => fetch("/api/payroll/my-slips", { credentials: "include" }).then((r) => r.json()),
    });

    const slips = data?.slips || [];

    async function openSlipFile(item, download = false) {
        try {
            const res = await fetch(`/api/slips/${item._id}/download${download ? "" : "?view=1"}`, {
                credentials: "include",
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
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
    }

    if (isLoading) {
        return <BrandedLoader label="Loading your salary slips..."/>;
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
                  {slips.map((s) => (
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
                          <Button size="sm" variant="outline" onClick={() => openSlipFile(s, false)}>
                            <ExternalLink className="w-3.5 h-3.5"/> View
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openSlipFile(s, true)}>
                            <Download className="w-3.5 h-3.5"/> Download
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    );
}
