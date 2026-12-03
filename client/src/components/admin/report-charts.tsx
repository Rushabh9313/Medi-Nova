import { useId, useState } from "react";
import { Activity, type LucideIcon } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { rupees } from "@/lib/hospital-date";
import { paymentColor } from "@/lib/report-colors";
import type { TrendPoint } from "@/lib/report-pdf";

export type ReportRow = { _id: string; count: number; amount: number };
export const reportCard =
  "min-w-0 rounded-2xl border border-border/75 bg-card p-4 shadow-xs sm:p-5";
const colors = ["#087e81", "#6673ca", "#4f9da4", "#be8152", "#8997af", "#ab73a1", "#638749"];
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const friendly = (value: string) => value.replace(/([a-z])([A-Z])/g, "$1 $2");
const share = (value: number, total: number) => (total ? Math.round((100 * value) / total) : 0);

export function Metric({
  label,
  value,
  detail,
  icon: Icon,
  featured = false,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
  featured?: boolean;
}) {
  return (
    <div
      className={
        featured
          ? "min-w-0 rounded-2xl border border-teal-800 bg-gradient-to-br from-teal-800 to-cyan-700 p-4 text-white shadow-xs"
          : "min-w-0 rounded-2xl border border-border/75 bg-card p-4 shadow-xs"
      }
    >
      <div className="flex items-start justify-between gap-1">
        <p className={`text-xs font-medium ${featured ? "text-teal-50" : "text-muted-foreground"}`}>
          {label}
        </p>
        <span
          className={`shrink-0 rounded-md p-1.5 ${featured ? "bg-white/15" : "bg-primary/10 text-primary"}`}
        >
          <Icon className="size-3.5" aria-hidden />
        </span>
      </div>
      <p className="my-2 break-words text-[clamp(1.25rem,2.1vw,1.9rem)] font-semibold leading-tight tracking-tight tabular-nums">
        {value}
      </p>
      <p className={`text-xs ${featured ? "text-teal-50" : "text-muted-foreground"}`}>{detail}</p>
    </div>
  );
}

export function PeriodTrend({ rows, periodLabel }: { rows: TrendPoint[]; periodLabel: string }) {
  const fillId = useId().replace(/:/g, "");
  const active = rows.some((row) => row.Billed || row.Collected);
  const periodDate = (period: string) =>
    new Date(period.length === 7 ? period + "-01T12:00:00" : period + "T12:00:00");
  const axisLabel = (period: string) =>
    periodDate(period).toLocaleDateString(
      "en-IN",
      period.length === 7 ? { month: "short" } : { day: "numeric", month: "short" },
    );
  return (
    <section className={reportCard}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Billing and collections</h3>
          <p className="mt-1 text-xs text-muted-foreground">{periodLabel} · INR</p>
        </div>
        <Activity className="size-5 text-teal-600" aria-hidden />
      </div>
      <div className="my-4 flex flex-wrap gap-4 text-xs">
        <span className="flex items-center gap-2">
          <i className="h-[3px] w-5 rounded bg-teal-700" />
          Collected
        </span>
        <span className="flex items-center gap-2">
          <i className="w-5 border-t-2 border-dashed border-indigo-500" />
          Billed
        </span>
      </div>
      {active ? (
        <div className="h-52 min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={rows}
              margin={{ left: 0, right: 10, top: 7, bottom: 0 }}
              accessibilityLayer
            >
              <defs>
                <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#149b96" stopOpacity={0.24} />
                  <stop offset="100%" stopColor="#149b96" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
              <XAxis
                dataKey="period"
                tickFormatter={axisLabel}
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
                tickMargin={9}
              />
              <YAxis
                width={44}
                tickFormatter={(n) => compact.format(n)}
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                labelFormatter={(v) => axisLabel(String(v))}
                formatter={(v) => rupees(Number(v))}
                contentStyle={{
                  borderRadius: 12,
                  backgroundColor: "var(--card)",
                  borderColor: "var(--border)",
                  fontSize: 12,
                }}
              />
              <Area
                dataKey="Collected"
                type="linear"
                stroke="#087e81"
                strokeWidth={3}
                fill={`url(#${fillId})`}
                dot={rows.length === 1}
                isAnimationActive={false}
              />
              <Area
                dataKey="Billed"
                type="linear"
                stroke="#6673ca"
                strokeDasharray="5 4"
                strokeWidth={2}
                fill="none"
                dot={rows.length === 1}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="grid h-40 place-items-center rounded-xl bg-muted/40 px-4 text-center text-sm text-muted-foreground">
          No billing or collections in this period.
        </div>
      )}
      <details className="mt-4 border-t pt-3 text-xs">
        <summary className="w-fit cursor-pointer font-medium text-primary">
          View exact amounts
        </summary>
        <table className="mt-3 w-full text-left tabular-nums">
          <thead>
            <tr>
              <th>Period</th>
              <th>Billed</th>
              <th>Collected</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.period} className="border-t">
                <td className="py-2">{r.period}</td>
                <td>{rupees(r.Billed)}</td>
                <td>{rupees(r.Collected)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

export function MixChart({
  title,
  description,
  rows,
  money = false,
}: {
  title: string;
  description: string;
  rows: ReportRow[];
  money?: boolean;
}) {
  const [selected, setSelected] = useState<string>();
  const value = (r: ReportRow) => (money ? r.amount : r.count);
  const sorted = [...rows].sort((a, b) => value(b) - value(a) || a._id.localeCompare(b._id));
  const sum = sorted.reduce((s, r) => s + value(r), 0);
  const selectedRow = sorted.find((row) => row._id === selected);
  const display = (n: number) => (money ? rupees(n) : n.toLocaleString("en-IN"));
  const swatch = (row: ReportRow, i: number) => money ? paymentColor(row._id) : colors[i % colors.length];
  let offset = 0;
  const arcs = sorted.map((row, i) => {
    const start = offset;
    offset += sum ? (value(row) / sum) * 100 : 0;
    return swatch(row, i) + " " + start + "% " + offset + "%";
  });
  const figure = selectedRow ? value(selectedRow) : sum;
  const recordCount = sorted.reduce((n, row) => n + row.count, 0);
  const completed = sorted.find((row) => row._id === "Completed")?.count || 0;
  return (
    <section className={reportCard + " flex flex-col"}>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      <div className="my-5 flex flex-1 flex-wrap items-center justify-center gap-4">
        <div
          aria-hidden="true"
          className="grid size-32 shrink-0 place-items-center rounded-full"
          style={{ background: sum ? "conic-gradient(" + arcs.join(",") + ")" : "var(--muted)" }}
        >
          <div className="flex size-[100px] flex-col items-center justify-center rounded-full bg-card text-center">
            <strong className="text-xl tracking-tight tabular-nums">
              {money ? "₹" + compact.format(figure) : compact.format(figure)}
            </strong>
            <span className="max-w-[85px] text-[10px] leading-tight text-muted-foreground">
              {selectedRow ? friendly(selectedRow._id) : money ? "collected" : "visits"}
            </span>
          </div>
        </div>
        {sorted.length ? (
          <ul className="min-w-36 flex-1 space-y-1">
            {sorted.map((row, i) => (
              <li key={row._id}>
                <button
                  type="button"
                  aria-pressed={selected === row._id}
                  onClick={() => setSelected(selected === row._id ? undefined : row._id)}
                  className="flex w-full items-center gap-2 rounded-lg p-2 text-left text-xs hover:bg-muted aria-pressed:bg-muted"
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: swatch(row, i) }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-medium">{friendly(row._id)}</span>
                    <span className="text-muted-foreground">
                      {share(value(row), sum)}%
                      {money
                        ? " · " + row.count + (row.count === 1 ? " payment" : " payments")
                        : ""}
                    </span>
                  </span>
                  <strong className="break-all tabular-nums">{display(value(row))}</strong>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            {money ? "No payments recorded." : "No visits recorded."}
          </p>
        )}
      </div>
      {recordCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-xs">
          <span className="text-muted-foreground">
            {money ? "Average payment received" : "Visit completion rate"}
          </span>
          <strong className="tabular-nums">
            {money ? rupees(sum / recordCount) : share(completed, recordCount) + "%"}
          </strong>
        </div>
      )}
    </section>
  );
}

export function RankedAmounts({
  title,
  description,
  rows,
}: {
  title: string;
  description: string;
  rows: ReportRow[];
}) {
  const sorted = [...rows].sort((a, b) => b.amount - a.amount || a._id.localeCompare(b._id));
  const peak = sorted[0]?.amount || 1;
  return (
    <section className={reportCard}>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      {sorted.length ? (
        <ul className="mt-4 divide-y">
          {sorted.map((r, i) => (
            <li key={r._id + i} className="py-2.5">
              <div className="flex justify-between gap-3 text-sm">
                <span className="min-w-0 break-words font-medium">{friendly(r._id)}</span>
                <strong className="tabular-nums">{rupees(r.amount)}</strong>
              </div>
              <div aria-hidden className="my-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-teal-600"
                  style={{ width: (100 * r.amount) / peak + "%" }}
                />
              </div>
              <span className="text-xs text-muted-foreground">
                {r.count} {r.count === 1 ? "invoice" : "invoices"}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-sm text-muted-foreground">No invoices in this period.</p>
      )}
    </section>
  );
}
