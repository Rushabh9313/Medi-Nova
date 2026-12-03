import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import { downloadReport } from "@/lib/report-pdf";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
type Doctor = {
  _id: string;
  doctorId?: string;
  userId: { name: string; email: string };
  departmentId?: { departmentName: string };
  qualification?: string;
  specialization?: string;
  shiftStart?: string;
  shiftEnd?: string;
};
export function DoctorDirectory() {
  const [doctors, setDoctors] = useState<Doctor[]>([]),
    [departments, setDepartments] = useState<string[]>([]);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  async function load() {
    try {
      const [directory, depts] = await Promise.all([
        apiRequest<{ data: Doctor[] }>("/api/doctors"),
        apiRequest<{ data: { departments: { departmentName: string }[] } }>("/api/departments"),
      ]);
      setDoctors(directory.data);
      setDepartments(depts.data.departments.map((d) => d.departmentName));
      setReady(true);
      setError("");
    } catch {
      setError("Could not load the doctor directory.");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function retire(d: Doctor) {
    if (
      !window.confirm(
        "Remove " +
          d.userId.name +
          " from the active roster and disable their sign-in? Historical records will be kept.",
      )
    )
      return;
    setBusy(d._id);
    try {
      await apiRequest("/api/doctors/" + d._id + "/retire", { method: "PATCH" });
      await load();
      toast.success("Doctor removed from active roster");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove doctor");
    } finally {
      setBusy("");
    }
  }
  const department = (d: Doctor) => d.departmentId?.departmentName || "Unassigned";
  const counts = new Map(departments.map((name) => [name, 0]));
  for (const d of doctors) counts.set(department(d), (counts.get(department(d)) || 0) + 1);
  const rows = doctors.map((d) => [
    d.userId.name,
    d.doctorId || "—",
    department(d),
    [d.qualification, d.specialization].filter(Boolean).join(" · "),
    d.userId.email,
    [d.shiftStart, d.shiftEnd].filter(Boolean).join("–"),
  ]);
  const columns = ["Doctor", "ID", "Department", "Credentials", "Email", "Shift (IST)"];
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <h2 className="text-xl font-semibold">
        Active doctor directory{ready && " (" + doctors.length + ")"}
      </h2>
      {error ? (
        <p role="alert">
          {error} <Button onClick={load}>Retry</Button>
        </p>
      ) : !ready ? (
        <p>Loading doctors…</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {[...counts].map(([name, n]) => (
              <span key={name} className="rounded-lg bg-secondary px-3 py-2 text-sm">
                {name} <strong>{n}</strong>
              </span>
            ))}
          </div>
          <details>
            <summary className="cursor-pointer text-primary">
              View doctors and manage roster
            </summary>
            <div className="overflow-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {[...columns, "Action"].map((h) => (
                      <th key={h} className="p-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {doctors.map((d, i) => (
                    <tr key={d._id} className="border-t">
                      {rows[i]?.map((c, j) => (
                        <td className="p-2" key={j}>
                          {c}
                        </td>
                      ))}
                      <td>
                        <Button variant="outline" disabled={!!busy} onClick={() => retire(d)}>
                          Remove
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <Button
            variant="outline"
            onClick={() =>
              downloadReport("Doctor directory", doctors.length + " active doctors", [
                {
                  title: "Department totals",
                  chart: { title: "Active doctors by department", unit: "doctors", values: [...counts] },
                  columns: ["Department", "Doctors"],
                  rows: [...counts],
                },
                { title: "Active roster", columns, rows },
                ], undefined, [
                  ["Active doctors", doctors.length],
                  ["Departments", counts.size],
                ])
            }
          >
            Download directory PDF
          </Button>
        </>
      )}
    </section>
  );
}
