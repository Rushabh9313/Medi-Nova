import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { apiRequest } from "@/lib/api";
import { hospitalDate, rupees } from "@/lib/hospital-date";
import { PageHeader } from "@/components/shared/page";

export const Route = createFileRoute("/admin/")({ component: Dashboard });
type Row = { _id: string; count: number; amount: number };
type Operations = {
  attendance: Row[];
  invoices: Row[];
  collections: (Row & { estimated: number })[];
};
import { downloadReport, type ReportTable } from "@/lib/report-pdf";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Receipt,
  Users,
  ClipboardCheck,
  PhoneCall,
  Wallet,
  CreditCard,
  CircleDollarSign,
  CalendarDays,
  CalendarCheck,
  Download,
  BarChart3,
  Stethoscope,
} from "lucide-react";
import { Metric, MixChart, PeriodTrend, RankedAmounts } from "@/components/admin/report-charts";
import { DoctorDirectory } from "@/components/admin/doctor-directory";
const breakdownTable = (title: string, rows: Row[], paymentMix = false): ReportTable => ({
  title,
  chart: { title, unit: "INR", paymentMix, values: rows.map((r) => [r._id, r.amount]) },
  columns: ["Category", "Count", "Amount (INR)"],
  rows: rows.map((r) => [r._id, r.count, rupees(r.amount)]),
});
type Financial = {
  issued: Row[];
  collected: Row[];
  methods: Row[];
  status: Row[];
  doctors: { label: string; amount: number; count: number }[];
  estimatedDates: number;
};
const total = (rows: Row[]) => rows.reduce((sum, row) => sum + row.amount, 0);
const count = (rows: Row[]) => rows.reduce((sum, row) => sum + row.count, 0);
const panel = "space-y-4";
const input = "rounded-lg border bg-background p-2 text-sm";

function useReport<T>(path: string) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>();
  useEffect(() => {
    let active = true;
    apiRequest<{ data: T }>(path)
      .then((res) => {
        if (active) setResult({ path, data: res.data });
      })
      .catch(() => {
        if (active) setResult({ path, error: "Could not load this report." });
      });
    return () => {
      active = false;
    };
  }, [path]);
  return result?.path === path ? result : undefined;
}
function Finance() {
  const [group, setGroup] = useState("day");
  const [month, setMonth] = useState(hospitalDate().slice(0, 7));
  const [year, setYear] = useState(month.slice(0, 4));
  const period = group === "day" ? month : year;
  const report = useReport<Financial>(
    "/api/reports/financial?grouping=" + group + "&period=" + period,
  );
  const data = report?.data;
  const bins =
    group === "month"
      ? 12
      : new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const issued = new Map(data?.issued.map((r) => [r._id, r.amount]));
  const collected = new Map(data?.collected.map((r) => [r._id, r.amount]));
  const today = hospitalDate();
  const currentPeriod = group === "month" ? today.slice(0, 4) : today.slice(0, 7);
  const elapsedBins = Number(group === "month" ? today.slice(5, 7) : today.slice(8));
  // Skip future empty intervals, but still include any recorded transactions.
  const visibleBins =
    period === currentPeriod
      ? Math.max(
          elapsedBins,
          ...Array.from(issued.keys(), (key) => Number(key.slice(-2))),
          ...Array.from(collected.keys(), (key) => Number(key.slice(-2))),
        )
      : bins;
  const trend = Array.from({ length: visibleBins }, (_, i) => {
    const key = period + "-" + String(i + 1).padStart(2, "0");
    return {
      period: key,
      Billed: issued.get(key) ?? 0,
      Collected: collected.get(key) ?? 0,
    };
  });
  const periodLabel =
    group === "month"
      ? year
      : new Date(month + "-01T12:00:00").toLocaleDateString("en-IN", {
          month: "long",
          year: "numeric",
        });
  const due = data?.status.find((row) => row._id === "Pending");
  const invoices = data ? count(data.issued) : 0;
  return (
    <section className={panel} aria-label="Financial reports">
      <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap sm:gap-3">
        <div className="col-span-2 mr-auto">
          <h2 className="text-xl font-semibold tracking-tight">Financial overview</h2>
          <p className="mt-1 text-sm text-muted-foreground">{periodLabel} · Hospital-wide</p>
        </div>
        <label className="grid gap-1 text-xs font-medium">
          Group by
          <select
            className={input + " h-10"}
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            <option value="day">Day</option>
            <option value="month">Month</option>
          </select>
        </label>
        {group === "day" ? (
          <div>
            <label className="text-xs font-medium" htmlFor="report-month">
              Month
            </label>
            <DatePicker
              id="report-month"
              precision="month"
              placeholder="Report month"
              value={month}
              onChange={setMonth}
            />
          </div>
        ) : (
          <div>
            <label className="text-xs font-medium" htmlFor="report-year">
              Year
            </label>
            <DatePicker
              id="report-year"
              precision="year"
              placeholder="Report year"
              minDate={new Date(1900, 0, 1)}
              value={year}
              onChange={setYear}
            />
          </div>
        )}
        {data && (
          <Button
            className="col-span-2"
            variant="outline"
            onClick={() =>
              downloadReport(
                "Financial report",
                period +
                  " · India time. " +
                  data.estimatedDates +
                  " legacy payment dates estimated.",
                [
                  {
                    title: "Period totals",
                    columns: ["Measure", "Amount"],
                    rows: [
                      ["Billed", rupees(total(data.issued))],
                      ["Collected", rupees(total(data.collected))],
                      [
                        "Outstanding on period invoices",
                        rupees(data.status.find((r) => r._id === "Pending")?.amount || 0),
                      ],
                      [
                        "Average invoice",
                        rupees(count(data.issued) ? total(data.issued) / count(data.issued) : 0),
                      ],
                    ],
                  },
                  {
                    title: "Billing and collections",
                    columns: ["Period", "Billed", "Collected"],
                    rows: trend.map((t) => [t.period, rupees(t.Billed), rupees(t.Collected)]),
                  },
                  breakdownTable("Invoice status", data.status),
                  breakdownTable("Payment methods", data.methods, true),
                  breakdownTable(
                    "Consultation fees by doctor",
                    data.doctors.map((d) => ({ ...d, _id: d.label })),
                  ),
                ],
                trend,
                [
                  ["Collections", rupees(total(data.collected))],
                  ["Total billed", rupees(total(data.issued))],
                  ["Outstanding", rupees(due?.amount || 0)],
                  ["Average invoice", rupees(count(data.issued) ? total(data.issued) / count(data.issued) : 0)],
                ],
              )
            }
          >
            <Download aria-hidden /> Download financial PDF
          </Button>
        )}
      </div>
      {!data ? (
        <p role="status">{report?.error || "Loading financial report…"}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Metric
              featured
              label="Payments collected"
              value={rupees(total(data.collected))}
              detail={
                count(data.collected) === 1
                  ? "1 payment received"
                  : count(data.collected) + " payments received"
              }
              icon={Wallet}
            />
            <Metric
              label="Consultations billed"
              value={rupees(total(data.issued))}
              detail={invoices === 1 ? "1 invoice issued" : invoices + " invoices issued"}
              icon={Receipt}
            />
            <Metric
              label="Outstanding balance"
              value={rupees(due?.amount || 0)}
              detail={
                due?.count === 1
                  ? "1 unpaid period invoice"
                  : (due?.count || 0) + " unpaid period invoices"
              }
              icon={CreditCard}
            />
            <Metric
              label="Average invoice"
              value={invoices ? rupees(total(data.issued) / invoices) : "—"}
              detail="Per consultation billed"
              icon={CircleDollarSign}
            />
          </div>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <PeriodTrend rows={trend} periodLabel={periodLabel} />
            <MixChart
              key={period}
              title="Payment mix"
              description="Share of collections by payment method"
              rows={data.methods}
              money
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <RankedAmounts
              title="Consultation fees by doctor"
              description="Ranked by the amount billed in this period"
              rows={data.doctors.map((d) => ({ ...d, _id: d.label }))}
            />
            <RankedAmounts
              title="Invoice status"
              description="Current status of invoices issued in this period"
              rows={data.status}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Billing uses invoice dates. Collections use payment dates. Reporting timezone is India
            Standard Time.
            {data.estimatedDates > 0 &&
              " Collection dates are estimated for " + data.estimatedDates + " older payments."}
          </p>
        </>
      )}
    </section>
  );
}
function DailyOperations({ head }: { head: boolean }) {
  const [day, setDay] = useState(hospitalDate());
  const report = useReport<Operations>("/api/reports/operations?date=" + day);
  const data = report?.data;
  return (
    <section className={panel} aria-label="Daily operations">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h2 className="text-xl font-semibold tracking-tight">Daily operations</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {head ? "Hospital-wide" : "Your reception shift"} · India Standard Time
          </p>
        </div>
        <div>
          <label className="text-xs font-medium" htmlFor="operations-date">
            Hospital date
          </label>
          <DatePicker
            id="operations-date"
            placeholder="Hospital date"
            value={day}
            onChange={setDay}
          />
        </div>
        {data && (
          <Button
            variant="outline"
            onClick={() =>
              downloadReport(
                "Daily operations",
                day + " · India time · " + (head ? "Hospital" : "Reception shift"),
                [
                  {
                    title: "Daily totals",
                    chart: {
                      title: "Billing and collections",
                      unit: "INR",
                      values: [
                        ["Billed", total(data.invoices)],
                        ["Collected", total(data.collections)],
                      ],
                    },
                    columns: ["Measure", "Value"],
                    rows: [
                      ["Visits scheduled", count(data.attendance)],
                      ["Invoices issued", count(data.invoices)],
                      ["Billed", rupees(total(data.invoices))],
                      ["Payments collected", rupees(total(data.collections))],
                      [
                        "Estimated legacy payment dates",
                        data.collections.reduce((n, r) => n + r.estimated, 0),
                      ],
                    ],
                  },
                  {
                    title: "Attendance",
                    chart: {
                      title: "Attendance by status",
                      unit: "visits",
                      values: data.attendance.map((r) => [r._id, r.count]),
                    },
                    columns: ["Status", "Visits"],
                    rows: data.attendance.map((r) => [r._id, r.count]),
                  },
                  breakdownTable("Invoice status", data.invoices),
                  breakdownTable("Payments collected", data.collections, true),
                ],
                undefined,
                [
                  ["Collections", rupees(total(data.collections))],
                  ["Scheduled visits", count(data.attendance)],
                  ["Completed", data.attendance.find((r) => r._id === "Completed")?.count || 0],
                  ["Unpaid invoices", data.invoices.find((r) => r._id === "Pending")?.count || 0],
                ],
              )
            }
          >
            <Download aria-hidden /> Download daily PDF
          </Button>
        )}
      </div>
      {!data ? (
        <p role="status">{report?.error || "Loading daily report…"}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Metric
              featured
              label="Payments collected"
              value={rupees(total(data.collections))}
              detail={
                count(data.collections) === 1
                  ? "1 payment received"
                  : count(data.collections) + " payments received"
              }
              icon={Wallet}
            />
            <Metric
              label="Visits scheduled"
              value={count(data.attendance)}
              detail="All visit statuses"
              icon={CalendarDays}
            />
            <Metric
              label="Completed visits"
              value={data.attendance.find((r) => r._id === "Completed")?.count || 0}
              detail="Consultations completed"
              icon={CalendarCheck}
            />
            <Metric
              label="Unpaid invoices"
              value={data.invoices.find((r) => r._id === "Pending")?.count || 0}
              detail="Issued on selected date"
              icon={Receipt}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <MixChart
              key={"visits" + day}
              title="Visit status"
              description="Share of scheduled visits by attendance status"
              rows={data.attendance}
            />
            <MixChart
              key={"payments" + day}
              title="Payment mix"
              description="Share of the day's collections by method"
              rows={data.collections}
              money
            />
          </div>
          <RankedAmounts
            title="Daily invoice register"
            description="Invoices issued on the selected date"
            rows={data.invoices}
          />
          {data.collections.some((r) => r.estimated > 0) && (
            <p className="text-xs text-muted-foreground">
              Older payments use their last update when the payment date is unavailable.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function Dashboard() {
  const head = useAuth().user?.isSuperAdmin === true;
  const [view, setView] = useState<"finance" | "day" | "directory">("finance");
  return (
    <div className="space-y-5">
      <PageHeader
        title={head ? "Management dashboard" : "Reception dashboard"}
        description={
          head
            ? "Financial performance, clinic operations and the doctor directory."
            : "Attendance, billing and collections for your shift."
        }
      />
      {head && (
        <nav
          aria-label="Dashboard reports"
          className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl border bg-card p-1"
        >
          {(
            [
              { id: "finance", name: "Financial reports", icon: BarChart3 },
              { id: "day", name: "Daily operations", icon: CalendarDays },
              { id: "directory", name: "Doctor directory", icon: Stethoscope },
            ] as const
          ).map((item) => (
            <Button
              type="button"
              key={item.id}
              size="sm"
              variant={view === item.id ? "secondary" : "ghost"}
              className={view === item.id ? "bg-primary/10 text-primary" : ""}
              aria-pressed={view === item.id}
              onClick={() => setView(item.id)}
            >
              <item.icon aria-hidden />
              {item.name}
            </Button>
          ))}
        </nav>
      )}
      {head && view === "directory" ? (
        <DoctorDirectory />
      ) : head && view === "finance" ? (
        <Finance />
      ) : (
        <DailyOperations head={head} />
      )}
      <nav aria-label="Management shortcuts" className="grid gap-2 sm:flex sm:flex-wrap">
        <Button asChild variant="outline">
          <Link to="/admin/billing">
            <Receipt />
            Open billing
          </Link>
        </Button>
        {head ? (
          <Button asChild variant="outline">
            <Link to="/admin/users">
              <Users />
              Manage staff accounts
            </Link>
          </Button>
        ) : (
          <>
            <Button asChild variant="outline">
              <Link to="/admin/appointments">
                <ClipboardCheck />
                Open check-in desk
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/admin/follow-up">
                <PhoneCall />
                Open follow-up list
              </Link>
            </Button>
          </>
        )}
      </nav>
    </div>
  );
}
