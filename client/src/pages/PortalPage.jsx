import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button, Card, Skeleton, StatusBadge } from "../components/ui/primitives";
import { formatINR } from "../lib/utils";
export default function PortalPage() {
    const { data, isLoading } = useQuery({
        queryKey: ["dashboard"],
        queryFn: () => fetch("/api/dashboard", { credentials: "include" }).then((r) => r.json()),
    });
    if (isLoading)
        return <Skeleton className="h-64 w-full"/>;
    const emp = data?.employee;
    const att = data?.recentAtt || [];
    const slips = data?.slips || [];
    if (!emp) {
        return (<Card className="p-8 text-center text-slate-500">
        No employee profile linked to this account.
      </Card>);
    }
    return (<div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Welcome, {emp.personal.fullName}</h1>
        <p className="text-sm text-slate-500">
          {emp.employeeCode} · {emp.employment.designation} ({emp.employment.department})
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold uppercase text-slate-500">My Profile & Leave Balances</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><p className="text-xs text-slate-400">Email</p><p className="font-medium">{emp.personal.email}</p></div>
            <div><p className="text-xs text-slate-400">Phone</p><p className="font-medium">{emp.personal.phone}</p></div>
            <div><p className="text-xs text-slate-400">Bank A/C</p><p className="font-mono font-medium">{emp.bank.accountMasked}</p></div>
            <div><p className="text-xs text-slate-400">Date of Joining</p><p className="font-medium">{emp.employment.dateOfJoining}</p></div>
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex gap-4 text-xs">
            <span>Casual: <strong>{emp.leaveBalances?.casual ?? 0}</strong></span>
            <span>Sick: <strong>{emp.leaveBalances?.sick ?? 0}</strong></span>
            <span>Earned: <strong>{emp.leaveBalances?.earned ?? 0}</strong></span>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold uppercase text-slate-500">My Salary Slips</h2>
          {slips.length === 0 ? (<p className="text-xs text-slate-500">No paid slips available yet.</p>) : (<div className="divide-y divide-slate-200 dark:divide-slate-800">
              {slips.map((s) => (<div key={s._id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-mono text-sm font-semibold">{s.month}</p>
                    <p className="text-xs text-slate-500">Net Paid: {formatINR(s.netPayPaise)}</p>
                  </div>
                  {s.slipFileKey && (<a href={`/api/slips/${s._id}/download`}>
                      <Button size="sm" variant="outline"><Download className="w-3.5 h-3.5"/> Download PDF</Button>
                    </a>)}
                </div>))}
            </div>)}
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-bold uppercase text-slate-500 mb-3">This Month&apos;s Attendance</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
          {att.map((a) => (<div key={a._id} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-center">
              <p className="text-xs font-mono text-slate-500">{a.date.slice(5)}</p>
              <div className="mt-1"><StatusBadge status={a.status}/></div>
            </div>))}
        </div>
      </Card>
    </div>);
}
