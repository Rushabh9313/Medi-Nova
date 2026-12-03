const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function hospitalDate(value: string | Date = new Date()) {
  const date = new Date(value);
  if (!Number.isFinite(+date)) return "";
  const parts = formatter.formatToParts(date);
  return ["year", "month", "day"].map((key) => parts.find((p) => p.type === key)?.value).join("-");
}
const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });
export const rupees = (amount: number) => currencyFormatter.format(amount);
