import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Edit3, ExternalLink, Eye, UserX } from "lucide-react";
import { BrandedLoader, Button, Card, Input, Label, Modal, StatusBadge, Textarea, } from "../components/ui/primitives";
import { useToast } from "../components/providers";
import { formatINR, getTodayDate } from "../lib/utils";
export default function EmployeeProfilePage() {
    const { id } = useParams();
    const qc = useQueryClient();
    const { toast } = useToast();
    const [revealed, setRevealed] = useState({});
    const [exitOpen, setExitOpen] = useState(false);
    const [resignationDate, setResignationDate] = useState(getTodayDate());
    const [lastWorkingDay, setLastWorkingDay] = useState(getTodayDate());
    const [settlementAmount, setSettlementAmount] = useState(0);
    const [exitRemarks, setExitRemarks] = useState("");
    const [salOpen, setSalOpen] = useState(false);
    const [savingSal, setSavingSal] = useState(false);
    const [sBasic, setSBasic] = useState(0);
    const [sHra, setSHra] = useState(0);
    const [sDa, setSDa] = useState(0);
    const [sAllowances, setSAllowances] = useState(0);
    const [sIncentive, setSIncentive] = useState(0);
    const [sPf, setSPf] = useState(1800);
    const [sEsi, setSEsi] = useState(0);
    const [sPt, setSPt] = useState(200);
    const [sTds, setSTds] = useState(0);
    const { data, isLoading } = useQuery({
        queryKey: ["employee-detail", id],
        queryFn: () => fetch(`/api/employees/${id}`, { credentials: "include" }).then((r) => r.json()),
    });
    async function reveal(field) {
        const res = await fetch(`/api/employees/${id}/reveal`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ field }),
        });
        const d = await res.json();
        if (res.ok) {
            setRevealed((p) => ({ ...p, [field]: d.value }));
            toast(`Revealed ${field} (audit logged)`, "info");
        }
    }
    async function handleExit(e) {
        e.preventDefault();
        const res = await fetch(`/api/employees/${id}/exit`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                resignationDate,
                lastWorkingDay,
                settlementAmountRupees: Number(settlementAmount),
                exitRemarks,
            }),
        });
        const d = await res.json();
        if (!res.ok) {
            toast(d.error || "Exit failed", "error");
            return;
        }
        toast("Employee marked EXITED", "success");
        setExitOpen(false);
        qc.invalidateQueries({ queryKey: ["employee-detail", id] });
    }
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
                a.download = `Payslip-${item.employeeCode || emp?.employeeCode}-${item.month}.pdf`;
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
            toast("Unable to open salary slip PDF", "error");
        }
    }
    if (isLoading)
        return <BrandedLoader label="Loading employee profile..."/>;
    const emp = data?.employee;
    const sal = data?.salaryStructure;
    const slips = data?.payrollHistory || [];
    const urls = data?.docUrls || {};
    function openEditSalary() {
        const toR = (p) => Math.round((Number(p) || 0) / 100);
        setSBasic(toR(sal?.basicPaise));
        setSHra(toR(sal?.hraPaise));
        setSDa(toR(sal?.daPaise));
        setSAllowances(toR(sal?.allowancesPaise));
        setSIncentive(toR(sal?.incentivePaise));
        setSPf(toR(sal?.pfPaise ?? 180000));
        setSEsi(toR(sal?.esiPaise));
        setSPt(toR(sal?.ptPaise ?? 20000));
        setSTds(toR(sal?.tdsPaise));
        setSalOpen(true);
    }
    async function handleSaveSalary(e) {
        e.preventDefault();
        const gross = Number(sBasic) + Number(sHra) + Number(sDa) + Number(sAllowances) + Number(sIncentive);
        if (gross <= 0) {
            toast("Total gross salary must be greater than ₹0", "error");
            return;
        }
        setSavingSal(true);
        try {
            const res = await fetch(`/api/employees/${id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    salary: {
                        monthlyGrossRupees: gross,
                        basicRupees: Number(sBasic),
                        hraRupees: Number(sHra),
                        daRupees: Number(sDa),
                        allowancesRupees: Number(sAllowances),
                        incentiveRupees: Number(sIncentive),
                        pfRupees: Number(sPf),
                        esiRupees: Number(sEsi),
                        ptRupees: Number(sPt),
                        tdsRupees: Number(sTds),
                    },
                }),
            });
            const d = await res.json();
            if (!res.ok) {
                toast(d.error || "Failed to update salary structure", "error");
                return;
            }
            toast("Personal salary structure saved!", "success");
            setSalOpen(false);
            qc.invalidateQueries({ queryKey: ["employee-detail", id] });
            qc.invalidateQueries({ queryKey: ["employees"] });
        }
        finally {
            setSavingSal(false);
        }
    }
    const computedSalGross = Number(sBasic) + Number(sHra) + Number(sDa) + Number(sAllowances) + Number(sIncentive);
    const computedSalDed = Number(sPf) + Number(sEsi) + Number(sPt) + Number(sTds);
    if (!emp)
        return <p className="text-slate-500">Employee not found.</p>;
    return (<div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/employees">
            <Button variant="outline" size="sm">
              <ArrowLeft className="w-4 h-4"/> Back
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold">{emp.personal.fullName}</h1>
              <StatusBadge status={emp.status}/>
            </div>
            <p className="text-xs text-slate-500">
              {emp.employeeCode} · {emp.employment.designation} ({emp.employment.department}) · Joined {emp.employment.dateOfJoining}
            </p>
          </div>
        </div>

        {emp.status === "ACTIVE" && (<Button variant="danger" size="sm" onClick={() => setExitOpen(true)}>
            <UserX className="w-4 h-4"/> Process Exit / F&F
          </Button>)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 space-y-3 lg:col-span-2">
          <h2 className="text-sm font-bold uppercase text-slate-500">
            Personal, Identity & Bank
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-400">Email</p>
              <p className="font-medium">{emp.personal.email}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Phone</p>
              <p className="font-medium">{emp.personal.phone}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">DOB</p>
              <p className="font-medium">{emp.personal.dob}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Aadhaar</p>
              <p className="font-mono font-medium">
                {revealed.aadhaar || emp.identity.aadhaarMasked}
              </p>
              {!revealed.aadhaar && (<button onClick={() => reveal("aadhaar")} className="text-xs text-indigo-600 hover:underline flex items-center gap-1">
                  <Eye className="w-3 h-3"/> Reveal
                </button>)}
            </div>
            <div>
              <p className="text-xs text-slate-400">PAN</p>
              <p className="font-mono font-medium">
                {revealed.pan || emp.identity.panMasked}
              </p>
              {!revealed.pan && (<button onClick={() => reveal("pan")} className="text-xs text-indigo-600 hover:underline flex items-center gap-1">
                  <Eye className="w-3 h-3"/> Reveal
                </button>)}
            </div>
            <div>
              <p className="text-xs text-slate-400">Bank ({emp.bank.bankName})</p>
              <p className="font-mono font-medium">
                {revealed.account || emp.bank.accountMasked}
              </p>
              {!revealed.account && (<button onClick={() => reveal("account")} className="text-xs text-indigo-600 hover:underline flex items-center gap-1">
                  <Eye className="w-3 h-3"/> Reveal
                </button>)}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs font-bold uppercase text-slate-400 mb-2">
              Uploaded Documents (Click to Open)
            </p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              {[
            ["Aadhaar Front", urls.aadhaarFront],
            ["Aadhaar Back", urls.aadhaarBack],
            ["PAN Document", urls.panDoc],
            ["Bank Account Proof PDF", urls.cheque],
            ["Last Salary Slip", urls.lastSlip],
            ["Joining Letter (Last Company)", urls.joiningLetter],
            ["Experience Letter", urls.experienceLetter],
            ["Qualification Certificate", urls.certificate],
        ].filter(([, url]) => Boolean(url)).map(([label, url]) => (<a key={label} href={url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between px-3 py-2 text-xs bg-white dark:bg-slate-900 hover:bg-sky-50/70 dark:hover:bg-slate-800/70 transition-colors">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{label}</span>
                    <span className="font-semibold text-sky-600 dark:text-sky-400">Open ↗</span>
                  </a>))}
            </div>
          </div>
        </Card>

        <Card className="p-5 space-y-3 h-fit">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Personal Salary Structure
            </h2>
            <Button size="sm" variant="outline" onClick={openEditSalary}>
              <Edit3 className="w-3.5 h-3.5"/> {sal ? "Edit" : "Set Salary"}
            </Button>
          </div>
          {sal ? (<div className="space-y-2 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">Basic</span>
                <span>{formatINR(sal.basicPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">HRA</span>
                <span>{formatINR(sal.hraPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">DA (Dearness Allowance)</span>
                <span>{formatINR(sal.daPaise || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Other Allowances</span>
                <span>{formatINR(sal.allowancesPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {emp.employment?.department === "Sales" ? "Sales Incentive" : "Incentive"}
                </span>
                <span className="text-emerald-600 font-medium">{formatINR(sal.incentivePaise || 0)}</span>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-2 flex justify-between font-bold">
                <span>Monthly Gross</span>
                <span>{formatINR(sal.monthlyGrossPaise)}</span>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1 text-xs text-rose-600">
                <div className="flex justify-between">
                  <span>PF / ESI</span>
                  <span>-{formatINR((sal.pfPaise || 0) + (sal.esiPaise || 0))}</span>
                </div>
                <div className="flex justify-between">
                  <span>PT / TDS</span>
                  <span>-{formatINR((sal.ptPaise || 0) + (sal.tdsPaise || 0))}</span>
                </div>
              </div>
            </div>) : (<p className="text-xs text-slate-500">No salary structure set yet.</p>)}
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-bold uppercase text-slate-500 mb-3">
          Salary History & Payslips
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2">Month</th>
                <th className="py-2">Payable Days</th>
                <th className="py-2">Gross Earned</th>
                <th className="py-2">Net Paid</th>
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Payslip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {slips.map((s) => (<tr key={s._id}>
                    <td className="py-2.5 font-mono font-semibold">{s.month}</td>
                    <td className="py-2.5">
                      {s.payableDays} / {s.totalDaysInMonth}
                    </td>
                    <td className="py-2.5">{formatINR(s.grossEarnedPaise)}</td>
                    <td className="py-2.5 font-bold">{formatINR(s.netPayPaise)}</td>
                    <td className="py-2.5">
                      <StatusBadge status={s.paymentStatus}/>
                    </td>
                    <td className="py-2.5 text-right">
                      {s.paymentStatus === "PAID" && (<div className="inline-flex items-center gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => openSlipFile(s, false)}>
                            <ExternalLink className="w-3.5 h-3.5"/> Open
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openSlipFile(s, true)}>
                            <Download className="w-3.5 h-3.5"/> PDF
                          </Button>
                        </div>)}
                    </td>
                  </tr>))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={salOpen} onClose={() => setSalOpen(false)} title={`Personal Salary Structure · ${emp.personal.fullName}`} maxWidth="max-w-xl">
        <form onSubmit={handleSaveSalary} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div><Label required>Basic (₹)</Label><Input type="number" min={0} value={sBasic} onChange={(e) => setSBasic(Number(e.target.value))} required/></div>
            <div><Label>HRA (₹)</Label><Input type="number" min={0} value={sHra} onChange={(e) => setSHra(Number(e.target.value))}/></div>
            <div><Label>DA (₹)</Label><Input type="number" min={0} value={sDa} onChange={(e) => setSDa(Number(e.target.value))}/></div>
            <div><Label>Allowances (₹)</Label><Input type="number" min={0} value={sAllowances} onChange={(e) => setSAllowances(Number(e.target.value))}/></div>
            <div className="sm:col-span-2">
              <Label>{emp.employment?.department === "Sales" ? "Sales Incentive (₹)" : "Incentive (₹)"}</Label>
              <Input type="number" min={0} value={sIncentive} onChange={(e) => setSIncentive(Number(e.target.value))}/>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div><Label>PF (₹)</Label><Input type="number" min={0} value={sPf} onChange={(e) => setSPf(Number(e.target.value))}/></div>
            <div><Label>ESI (₹)</Label><Input type="number" min={0} value={sEsi} onChange={(e) => setSEsi(Number(e.target.value))}/></div>
            <div><Label>PT (₹)</Label><Input type="number" min={0} value={sPt} onChange={(e) => setSPt(Number(e.target.value))}/></div>
            <div><Label>TDS (₹)</Label><Input type="number" min={0} value={sTds} onChange={(e) => setSTds(Number(e.target.value))}/></div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between text-xs font-semibold tabular-nums">
            <span>Monthly Gross: ₹{computedSalGross.toLocaleString("en-IN")}</span>
            <span className="text-emerald-600">Est. Net: ₹{Math.max(0, computedSalGross - computedSalDed).toLocaleString("en-IN")}</span>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={savingSal}>{savingSal ? "Saving..." : "Save Salary Structure"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={exitOpen} onClose={() => setExitOpen(false)} title="Process Employee Exit & F&F Settlement">
        <form onSubmit={handleExit} className="space-y-4">
          <div>
            <Label required>Resignation Date</Label>
            <Input type="date" value={resignationDate} onChange={(e) => setResignationDate(e.target.value)} required/>
          </div>
          <div>
            <Label required>Last Working Day</Label>
            <Input type="date" value={lastWorkingDay} onChange={(e) => setLastWorkingDay(e.target.value)} required/>
          </div>
          <div>
            <Label required>Full & Final Settlement Amount (₹)</Label>
            <Input type="number" value={settlementAmount} onChange={(e) => setSettlementAmount(Number(e.target.value))} min={0} required/>
          </div>
          <div>
            <Label>Exit Remarks</Label>
            <Textarea rows={2} value={exitRemarks} onChange={(e) => setExitRemarks(e.target.value)}/>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setExitOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Confirm Exit
            </Button>
          </div>
        </form>
      </Modal>
    </div>);
}
