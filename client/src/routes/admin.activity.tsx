import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { downloadReport, groupChartValues } from "@/lib/report-pdf";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/activity")({ component: Activity });
type Entry = {
  _id: string;
  createdAt: string;
  userName: string;
  action: string;
  description: string;
  category: string;
};
type Stream = { data: Entry[]; pagination: { pages: number; total: number } };
const columns = ["Time (IST)", "Staff / actor", "Category", "Action", "Details"];
function row(e: Entry) {
  return [
    new Date(e.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
    e.userName,
    e.category,
    e.action.replaceAll("_", " "),
    e.description,
  ];
}
function Activity() {
  const head = useAuth().user?.isSuperAdmin;
  const [actor, setActor] = useState("Doctor"),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState("All"),
    [live, setLive] = useState(true);
  const [result, setResult] = useState<Stream>(),
    [error, setError] = useState(""),
    [refresh, setRefresh] = useState(0),
    [exporting, setExporting] = useState(false);
  const query = new URLSearchParams({ role: actor, category, search }).toString();
  useEffect(() => {
    let active = true;
    setResult(undefined);
    setError("");
    async function load() {
      try {
        const res = await apiRequest<Stream>("/api/activity/stream?" + query + "&page=" + page);
        if (active) {
          setResult(res);
          setError("");
        }
      } catch {
        if (active) setError("Could not load the activity log.");
      }
    }
    void load();
    const timer = live ? window.setInterval(load, 15000) : undefined;
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [query, page, live, refresh]);
  async function exportLog() {
    setExporting(true);
    try {
      const entries: Entry[] = [];
      let pages = 1;
      for (let i = 1; i <= pages; i++) {
        const res = await apiRequest<Stream>(
          "/api/activity/stream?" + query + "&limit=100&page=" + i,
        );
        if (i === 1) pages = res.pagination.pages;
        entries.push(...res.data);
      }
      await downloadReport(
        actor + " activity",
        category + " categories · " + (search || "All matching events"),
        [{
          title: "Activity log", columns, rows: entries.map(row),
          chart: {
            title: "Events by category", unit: "events",
            values: groupChartValues(entries, (entry) => entry.category, () => 1),
          },
        }],
      );
    } catch {
      toast.error("Could not download activity log");
    } finally {
      setExporting(false);
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Activity log"
        description={
          head
            ? "Review activity by the person who performed it."
            : "Review your desk activity and doctors assigned to your shift."
        }
      />
      <div className="flex flex-wrap gap-2">
        {(head ? ["Doctor", "Admin", "Patient", "System"] : ["Doctor", "Admin"]).map((a) => (
          <Button
            key={a}
            aria-pressed={a === actor}
            variant={actor === a ? "default" : "outline"}
            onClick={() => {
              setActor(a);
              setPage(1);
            }}
          >
            {a === "Admin" && !head ? "My desk" : a + " activity"}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <label>
          Search
          <input
            className="block rounded border p-2"
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </label>
        <label>
          Category
          <select
            className="block rounded border p-2"
            value={category}
            onChange={(e) => {
              setPage(1);
              setCategory(e.target.value);
            }}
          >
            {["All", "Clinical", "Administrative", "Queue", "PRCS", "Leave", "Auth"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /> Live
          refresh
        </label>
        <Button variant="outline" onClick={() => setRefresh((n) => n + 1)}>
          Refresh
        </Button>
        {head && (
          <Button variant="outline" disabled={!result || exporting} onClick={exportLog}>
            Download section PDF
          </Button>
        )}
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !result ? (
        <p>Loading events…</p>
      ) : (
        <>
          <h2 className="text-lg font-semibold">
            {actor} activity · {result.pagination.total} events
          </h2>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {columns.map((k) => (
                    <th key={k} className="p-3">
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.data.map((e) => (
                  <tr key={e._id} className="border-t">
                    {row(e).map((v, i) => (
                      <td key={i} className="p-3 align-top">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {!result.data.length && <p className="p-4">No matching events.</p>}
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            Page {page} of {Math.max(1, result.pagination.pages)}
            <Button
              variant="outline"
              disabled={page >= result.pagination.pages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
