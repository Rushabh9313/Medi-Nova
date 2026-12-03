import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page";

export const Route = createFileRoute("/admin/billing")({
  head: () => ({
    meta: [
      { title: "Billing — MediNova" },
      { name: "description", content: "Bills and payment status across the hospital." },
      { property: "og:title", content: "Billing — MediNova" },
      { property: "og:description", content: "Bills and payment status across the hospital." },
    ],
  }),
  component: Page,
});

import { hospitalDate, rupees } from "@/lib/hospital-date";
import { downloadReport, groupChartValues } from "@/lib/report-pdf";
import { useAuth } from "@/lib/auth";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

interface Invoice {
  _id: string;
  invoiceNumber: string;
  amount: number;
  paymentStatus: string;
  paymentMethod?: string;
  generatedAt: string;
  paidAt?: string;
  recordedBy?: { name: string };
  appointmentId?: {
    appointmentDate?: string;
    doctorId?: { specialization?: string; userId?: { name?: string } };
    patientId?: { userId?: { name?: string } };
  };
}

function Page() {
  const [bills, setBills] = useState<Invoice[]>([]);
  const head = useAuth().user?.isSuperAdmin;
  const [selected, setSelected] = useState("");
  const [range, setRange] = useState("All dates");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("All methods");
  const [filter, setFilter] = useState("All");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await apiRequest<{ data: Invoice[] }>("/api/billing");
      setBills(response.data);
      setError("");
    } catch {
      setError("Could not load invoices.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function record(id: string, method: string) {
    setBusy(id);
    try {
      await apiRequest("/api/billing/" + id + "/pay", {
        method: "PATCH",
        body: { paymentMethod: method },
      });
      await load();
      toast.success("Payment recorded");
    } catch {
      toast.error("Could not record payment. Refresh and try again.");
    } finally {
      setBusy("");
    }
  }
  const bill = bills.find((b) => b._id === selected);
  const today = hospitalDate();
  const tomorrow = hospitalDate(new Date(Date.now() + 86400000));
  const invalid = range === "Custom" && !!from && !!to && from > to;
  const visible = bills.filter((b) => {
    const day = hospitalDate(b.generatedAt);
    const names = [
      b.appointmentId?.patientId?.userId?.name,
      b.appointmentId?.doctorId?.userId?.name,
    ]
      .join(" ")
      .toLowerCase();
    return (
      !invalid &&
      names.includes(search.trim().toLowerCase()) &&
      (filter === "All" || b.paymentStatus === filter) &&
      (method === "All methods" || b.paymentMethod === method) &&
      (range !== "Today" || day === today) &&
      (range !== "Tomorrow" || day === tomorrow) &&
      (range !== "Custom" || ((!from || day >= from) && (!to || day <= to)))
    );
  });
  const paidMethods = groupChartValues(visible.filter((b) => b.paymentStatus === "Paid"), (b) => b.paymentMethod || "Unspecified", (b) => b.amount);
  const control = "block rounded-lg border bg-background px-3 py-2";
  const doctor = (b: Invoice) => b.appointmentId?.doctorId?.userId?.name || "Doctor unavailable";
  const patient = (b: Invoice) => b.appointmentId?.patientId?.userId?.name || "Patient unavailable";
  return (
    <div className="space-y-6">
      <PageHeader
        title="Consultation billing"
        description="Review invoices by issue date, patient, doctor and payment status."
      />
      <div className="flex flex-wrap gap-3 rounded-xl border bg-card p-4 text-sm">
        <label>
          Patient or doctor
          <input
            className={control}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          Invoice date (India)
          <select className={control} value={range} onChange={(e) => setRange(e.target.value)}>
            {["All dates", "Today", "Tomorrow", "Custom"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {range === "Custom" && (
          <>
            <div><label htmlFor="bill-from">From</label>
              <DatePicker id="bill-from" placeholder="Start date" value={from} onChange={setFrom} clearable />
            </div>
            <div><label htmlFor="bill-through">Through</label>
              <DatePicker id="bill-through" placeholder="End date" value={to} onChange={setTo} clearable />
            </div>
          </>
        )}
        <label>
          Status
          <select className={control} value={filter} onChange={(e) => setFilter(e.target.value)}>
            {["All", "Pending", "Paid", "Failed", "Refunded"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Payment method
          <select className={control} value={method} onChange={(e) => setMethod(e.target.value)}>
            {["All methods", "Cash", "UPI", "Card", "Insurance"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      {invalid ? (
        <p role="alert">The end date must be on or after the start date.</p>
      ) : loading ? (
        <p>Loading invoices…</p>
      ) : error ? (
        <p role="alert">
          {error} <Button onClick={load}>Retry</Button>
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {["Issue date", "Patient", "Doctor", "Description", "Fee", "Status"].map((x) => (
                  <th className="p-3" key={x}>
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((b) => (
                <tr
                  key={b._id}
                  onClick={() => setSelected(b._id)}
                  className="cursor-pointer border-t hover:bg-secondary/50"
                >
                  <td className="p-3">{hospitalDate(b.generatedAt)}</td>
                  <td>
                    <Button size="sm" variant="outline" onClick={() => setSelected(b._id)}>
                      {patient(b)}
                    </Button>
                  </td>
                  <td>{doctor(b)}</td>
                  <td>OPD consultation</td>
                  <td>{rupees(b.amount)}</td>
                  <td>{b.paymentStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && <p className="p-4">No invoices match these filters.</p>}
        </div>
      )}
      {!loading &&
        !error &&
        !invalid &&
        (head ||
          range === "Today" ||
          range === "Tomorrow" ||
          (range === "Custom" && from && from === to)) && (
          <Button
            variant="outline"
            onClick={() =>
              downloadReport(
                "Billing register",
                [range === "Custom" ? from + " through " + to : range, filter, method, search]
                  .filter(Boolean)
                  .join(" · "),
                [
                  {
                    title: "Register totals",
                    chart: {
                      title: "Invoice amounts by payment status",
                      unit: "INR",
                      values: groupChartValues(visible, (b) => b.paymentStatus, (b) => b.amount),
                    },
                    columns: ["Bills", "Amount billed", "Outstanding"],
                    rows: [
                      [
                        visible.length,
                        rupees(visible.reduce((n, b) => n + b.amount, 0)),
                        rupees(
                          visible.reduce(
                            (n, b) => n + (b.paymentStatus === "Pending" ? b.amount : 0),
                            0,
                          ),
                        ),
                      ],
                    ],
                  },
                  {
                    title: "Collections by method",
                    columns: ["Method", "Collected (INR)"],
                    chart: {
                      paymentMix: true,
                      title: "Payment mix",
                      unit: "INR",
                      values: paidMethods,
                    },
                    rows: paidMethods,
                  },
                  {
                    title: "Consultation invoices",
                    columns: ["Invoice", "Issued", "Patient", "Doctor", "Fee", "Status", "Method"],
                    rows: visible.map((b) => [
                      b.invoiceNumber,
                      hospitalDate(b.generatedAt),
                      patient(b),
                      doctor(b),
                      rupees(b.amount),
                      b.paymentStatus,
                      b.paymentMethod || "—",
                    ]),
                  },
                ],
                undefined,
                [
                  ["Invoices", visible.length],
                  ["Total billed", rupees(visible.reduce((sum, bill) => sum + bill.amount, 0))],
                  ["Collected", rupees(paidMethods.reduce((sum, entry) => sum + entry[1], 0))],
                  ["Outstanding", rupees(visible.reduce((sum, bill) => sum + (bill.paymentStatus === "Pending" ? bill.amount : 0), 0))],
                ],
              )
            }
          >
            Download billing report PDF
          </Button>
        )}
      <Dialog
        open={!!bill}
        onOpenChange={(open) => {
          if (!open) setSelected("");
        }}
      >
        <DialogContent>
          {bill && (
            <>
              <DialogTitle>Consultation bill</DialogTitle>
              <DialogDescription>
                {patient(bill)} · Issued {hospitalDate(bill.generatedAt)}
              </DialogDescription>
              <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
                <dt>Service</dt>
                <dd>
                  Outpatient consultation ·{" "}
                  {bill.appointmentId?.doctorId?.specialization || "General consultation"}
                </dd>
                <dt>Consulting doctor</dt>
                <dd>{doctor(bill)}</dd>
                <dt>Visit date</dt>
                <dd>
                  {bill.appointmentId?.appointmentDate
                    ? hospitalDate(bill.appointmentId.appointmentDate)
                    : "Unavailable"}
                </dd>
                <dt>Invoice reference</dt>
                <dd className="break-all">{bill.invoiceNumber}</dd>
                <dt>Consultation fee</dt>
                <dd>{rupees(bill.amount)}</dd>
                <dt>Status</dt>
                <dd>{bill.paymentStatus}</dd>
                {bill.paymentMethod && (
                  <>
                    <dt>Method</dt>
                    <dd>{bill.paymentMethod}</dd>
                  </>
                )}
                {bill.paidAt && (
                  <>
                    <dt>Paid on</dt>
                    <dd>{hospitalDate(bill.paidAt)}</dd>
                  </>
                )}
                {bill.recordedBy && (
                  <>
                    <dt>Recorded by</dt>
                    <dd>{bill.recordedBy.name}</dd>
                  </>
                )}
              </dl>
              <Button
                variant="outline"
                onClick={() =>
                  downloadReport("Consultation bill", bill.invoiceNumber, [
                    {
                      title: "Invoice details",
                      chart: {
                        title: "Consultation fee by payment status",
                        unit: "INR",
                        values: [[bill.paymentStatus, bill.amount]],
                      },
                      columns: ["Item", "Details"],
                      rows: [
                        ["Patient", patient(bill)],
                        ["Consulting doctor", doctor(bill)],
                        [
                          "Service",
                          "Outpatient consultation · " +
                            (bill.appointmentId?.doctorId?.specialization ||
                              "General consultation"),
                        ],
                        [
                          "Visit date",
                          bill.appointmentId?.appointmentDate
                            ? hospitalDate(bill.appointmentId.appointmentDate)
                            : "Unavailable",
                        ],
                        ["Issued", hospitalDate(bill.generatedAt)],
                        ["Fee", rupees(bill.amount)],
                        ["Status", bill.paymentStatus],
                        ["Payment method", bill.paymentMethod || "—"],
                        ["Paid on", bill.paidAt ? hospitalDate(bill.paidAt) : "—"],
                        ["Recorded by", bill.recordedBy?.name || "—"],
                      ],
                    },
                  ])
                }
              >
                Download bill PDF
              </Button>
              {!head && bill.paymentStatus === "Pending" && (
                <form
                  className="flex items-end gap-3 border-t pt-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void record(bill._id, String(new FormData(e.currentTarget).get("method")));
                  }}
                >
                  <label>
                    Payment method
                    <select className={control} name="method">
                      {["Cash", "Card", "UPI", "Insurance"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <Button disabled={!!busy}>Record payment</Button>
                </form>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
