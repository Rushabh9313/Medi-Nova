import { toast } from "sonner";
import { hospitalDate } from "@/lib/hospital-date";
import { paymentColor } from "@/lib/report-colors";

export interface ReportTable {
  title: string;
  columns: string[];
  rows: (string | number)[][];
  chart?: {
    paymentMix?: boolean;
    title: string;
    unit: string;
    values: [string, number][];
  };
}
export function groupChartValues<T>(
  rows: T[],
  label: (row: T) => string,
  amount: (row: T) => number,
): [string, number][] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const key = label(row);
    totals.set(key, (totals.get(key) ?? 0) + amount(row));
  }
  return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
export interface TrendPoint {
  period: string;
  Billed: number;
  Collected: number;
}
export async function downloadReport(
  title: string,
  period: string,
  tables: ReportTable[],
  trend?: TrendPoint[],
  metrics: [string, string | number][] = [],
) {
  try {
    const [{ jsPDF }, { autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const doc = new jsPDF({
      unit: "mm",
      format: "a4",
      orientation: tables.some((t) => t.columns.length >= 6) ? "landscape" : "portrait",
    });
    const w = doc.internal.pageSize.getWidth(),
      h = doc.internal.pageSize.getHeight(),
      margin = 15;
    const text = (value: string | number) =>
      String(value)
        .replaceAll("₹", "INR ")
        .replace(/[–—]/g, "-")
        .replace(/\u00a0/g, " ");
    const width = w - margin * 2;
    const header = () => {
      doc
        .setTextColor(13, 85, 83)
        .setFont("helvetica", "bold")
        .setFontSize(10)
        .text("MediNova", margin, 12);
      doc.setDrawColor(180, 200, 200).line(margin, 15, w - margin, 15);
    };
    header();
    doc.setTextColor(25, 44, 55).setFontSize(19).text(title, margin, 26);
    doc.setFont("helvetica", "normal").setFontSize(10);
    const sub = doc.splitTextToSize(text(period), width);
    doc.text(sub, margin, 34);
    let y = 38 + sub.length * 4;
    const ensureRoom = (required: number) => {
      if (y + required <= h - 18) return;
      doc.addPage();
      header();
      y = 24;
    };
    const ink = "#19343E", muted = "#526772", teal = "#087E74", border = "#D4E2E3";
    const label = (s: string, x: number, y: number, size = 9, color = ink, bold = false) =>
      doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(color).text(text(s), x, y);
    const box = (x: number, top: number, size: number, height: number, fill = "#FFFFFF") =>
      doc.setDrawColor(border).setFillColor(fill).setLineWidth(0.25).roundedRect(x, top, size, height, 2, 2, "FD");
    const numeric = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
    if (metrics.length) {
      const size = (width - (metrics.length - 1) * 3) / metrics.length;
      metrics.forEach(([name, value], i) => {
        const x = margin + i * (size + 3);
        box(x, y, size, 23, i === 0 ? "#096B64" : "#F6F9F9");
        label(name, x + 3, y + 7, 9, i ? muted : "#E1F5EF");
        const display = text(value);
        doc.setFont("helvetica", "bold").setFontSize(14);
        const fittedSize = Math.min(14, 14 * (size - 6) / Math.max(1, doc.getTextWidth(display)));
        label(display, x + 3, y + 17, fittedSize, i ? ink : "#FFFFFF", true);
      });
      y += 29;
    }
    if (trend?.length) {
      ensureRoom(65);
      box(margin, y, width, 59);
      label("Billing and collections", margin + 5, y + 8, 12, ink, true);
      label("Billed", w - margin - 49, y + 8, 9, "#4059AE");
      label("Collected", w - margin - 28, y + 8, 9, teal);
      const left = margin + 26, right = w - margin - 9, base = y + 48;
      const peak = trend.reduce((maximum, item) => Math.max(maximum, item.Billed, item.Collected), 1);
      for (const fraction of [0, 0.5, 1]) {
        const rowY = base - 30 * fraction;
        label(numeric(peak * fraction), margin + 4, rowY + 1, 8, muted);
        doc.setDrawColor(border).setLineWidth(0.2).line(left, rowY, right, rowY);
      }
      const xAt = (i: number) => trend.length === 1 ? (left + right) / 2 : left + (right - left) * i / (trend.length - 1);
      for (const key of ["Billed", "Collected"] as const) {
        const color = key === "Billed" ? "#4059AE" : teal;
        doc.setDrawColor(color).setFillColor(color).setLineWidth(key === "Billed" ? 0.85 : 0.45);
        trend.forEach((item, i) => {
          const x = xAt(i), py = base - 30 * item[key] / peak;
          const previous = trend[i - 1];
          if (previous) doc.line(xAt(i - 1), base - 30 * previous[key] / peak, x, py);
          doc.circle(x, py, key === "Billed" ? 0.85 : 0.55, "F");
        });
      }
      trend.forEach((item, i) => {
        if (i % Math.max(1, Math.ceil((trend.length - 1) / 5)) === 0 || i === trend.length - 1) {
          const tick = item.period.length === 7 ? item.period : item.period.slice(5);
          doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(muted).text(tick, xAt(i), y + 55, { align: "center" });
        }
      });
      y += 65;
    }
    const mix = tables.find(t => t.chart?.paymentMix)?.chart;
    if (mix) {
      const rows = [...mix.values].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const sum = rows.reduce((n, r) => n + r[1], 0);
      const height = Math.max(51, 18 + rows.length * 7);
      ensureRoom(height + 5);
      box(margin, y, width, height);
      label("Collections by payment method", margin + 5, y + 8, 12, ink, true);
      const cx = margin + 27, cy = y + height / 2 + 4, r = 14;
      doc.setFillColor("#E5ECEE").circle(cx, cy, r, "F");
      let angle = -Math.PI / 2;
      for (const [method, value] of rows) {
        if (value <= 0 || !sum) continue;
        const span = 2 * Math.PI * value / sum;
        const steps = Math.max(1, Math.ceil(span * 18));
        const vectors: [number, number][] = [[r * Math.cos(angle), r * Math.sin(angle)]];
        for (let i = 1; i <= steps; i++) {
          const a = angle + span * i / steps, prev = a - span / steps;
          vectors.push([r * (Math.cos(a) - Math.cos(prev)), r * (Math.sin(a) - Math.sin(prev))]);
        }
        doc.setFillColor(paymentColor(method)).lines(vectors, cx, cy, [1, 1], "F", true);
        angle += span;
      }
      doc.setFillColor("#FFFFFF").circle(cx, cy, 9, "F");
      doc.setFontSize(8).setTextColor(muted).text("Share", cx, cy + 1, { align: "center" });
      rows.forEach(([method, value], i) => {
        const row = y + 16 + i * 7;
        doc.setFillColor(paymentColor(method)).circle(margin + 53, row - 1, 1.3, "F");
        label(method, margin + 57, row);
        label((sum ? (100 * value / sum).toFixed(1) : "0") + "%", margin + width * 0.65, row, 9, muted);
        doc.setFont("helvetica", "bold").setTextColor(ink).text("INR " + numeric(value), w - margin - 5, row, { align: "right" });
      });
      if (!rows.length) label("No payments recorded", margin + 55, cy, 10, muted);
      y += height + 6;
    }
    for (const table of tables) {
      if (table.chart && !table.chart.paymentMix) {
        const { title: chartTitle, unit, values } = table.chart;
        const maximum = values.reduce((peak, [, value]) => Math.max(peak, value), 1);
        const labelWidth = width * 0.30;
        const plotX = margin + labelWidth + 3;
        const plotWidth = width - labelWidth - 32;
        const chartHeader = () => {
          doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(25, 44, 55);
          doc.text(text(chartTitle) + " (" + unit + ")", margin, y);
          y += 6;
          doc.setFont("helvetica", "normal").setFontSize(9);
        };
        ensureRoom(24);
        chartHeader();
        if (!values.length) {
          doc.text("No records for this selection", margin, y + 3);
          y += 7;
        }
        for (const [label, value] of values) {
          const lines = doc.splitTextToSize(text(label), labelWidth) as string[];
          const rowHeight = Math.max(8, lines.length * 4 + 2);
          if (y + rowHeight > h - 18) {
            ensureRoom(rowHeight + 8);
            chartHeader();
          }
          doc.text(lines, margin, y + 3);
          doc.setFillColor(231, 240, 240).rect(plotX, y, plotWidth, 3.5, "F");
          if (value > 0) doc.setFillColor(14, 113, 105).rect(plotX, y, plotWidth * value / maximum, 3.5, "F");
          doc.text(value.toLocaleString("en-IN", { maximumFractionDigits: 2 }), w - margin, y + 3, { align: "right" });
          y += rowHeight;
        }
        y += 5;
      }
    }
    if (trend?.length && metrics.length) {
      doc.addPage();
      header();
      y = 26;
    }
    for (const table of tables) {
      ensureRoom(30);
      doc
        .setFont("helvetica", "bold")
        .setFontSize(12)
        .setTextColor(25, 44, 55)
        .text(table.title, margin, y);
      autoTable(doc, {
        startY: y + 3,
        margin: { left: margin, right: margin, top: 22, bottom: 18 },
        head: [table.columns],
        body: table.rows.length
          ? table.rows.map((row) => row.map(text))
          : [["No records", ...table.columns.slice(1).map(() => "")]],
        theme: "striped",
        styles: { fontSize: 9, cellPadding: 2.4, overflow: "linebreak", valign: "middle" },
        headStyles: { fillColor: [25, 83, 91] },
        alternateRowStyles: { fillColor: [242, 247, 247] },
        rowPageBreak: "avoid",
        showHead: "everyPage",
        didDrawPage: () => header(),
      });
      y = (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
    }
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(75, 90, 96);
      doc.text("MediNova  |  Hospital reports", margin, h - 8);
      doc.text(i + " / " + pages, w - margin, h - 8, { align: "right" });
    }
    doc.save(
      "MediNova-" +
        title.replace(/[^a-z0-9]+/gi, "-") +
        "-" +
        hospitalDate() +
        ".pdf",
    );
  } catch {
    toast.error("Could not generate the PDF. Please try again.");
  }
}
