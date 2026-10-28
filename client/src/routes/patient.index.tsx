import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Calendar,
  Clock,
  Activity,
  FileHeart,
  Pill,
  Sparkles,
  Ticket,
  ChevronRight,
  Stethoscope,
  Plus,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  AlertTriangle,
  Flame,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export const Route = createFileRoute("/patient/")({
  head: () => ({
    meta: [
      { title: "Patient Overview — MediNova" },
      {
        name: "description",
        content: "Track your upcoming visits, live queue tokens, digital prescriptions, and lab tests.",
      },
    ],
  }),
  component: Page,
});

interface Appointment {
  _id: string;
  appointmentDate: string;
  symptoms?: string;
  aiDepartment?: string;
  aiPriority?: "Low" | "Medium" | "High" | "Emergency";
  appointmentType?: "Normal" | "Emergency" | "Walkin";
  isEmergency?: boolean;
  walkinTicketNumber?: string;
  queueShifted?: boolean;
  shiftReason?: string;
  queuePosition?: number;
  estimatedWindowStart?: string;
  estimatedWindowEnd?: string;
  status: "Pending" | "Confirmed" | "CancelledByPatient" | "NoResponse" | "CheckedIn" | "Completed";
  doctorId?: {
    specialization: string;
    userId?: {
      name: string;
    };
    departmentId?: {
      departmentName: string;
    };
  };
}

interface Prescription {
  _id: string;
  diagnosis: string;
  createdAt: string;
  medicines: Array<{
    name: string;
    form: string;
    dosage: string;
    frequency: string;
    duration: string;
  }>;
  labTests: Array<{
    testName: string;
    category: string;
  }>;
  doctorId?: {
    specialization: string;
    userId?: {
      name: string;
    };
    departmentId?: {
      departmentName: string;
    };
  };
}

function Page() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [apptRes, rxRes] = await Promise.all([
          apiRequest<{ success: boolean; data: Appointment[] }>("/api/appointments/my"),
          apiRequest<{ success: boolean; data: Prescription[] }>("/api/prescriptions/my"),
        ]);
        if (apptRes.success && apptRes.data) setAppointments(apptRes.data);
        if (rxRes.success && rxRes.data) setPrescriptions(rxRes.data);
      } catch (err: any) {
        toast.error("Error loading patient records: " + (err.message || "Server error"));
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const nextUpcoming = useMemo(() => {
    return appointments.find((a) => ["Pending", "Confirmed", "CheckedIn"].includes(a.status));
  }, [appointments]);

  const totalPrescribedMeds = useMemo(() => {
    return prescriptions.reduce((acc, p) => acc + (p.medicines?.length || 0), 0);
  }, [prescriptions]);

  const totalPrescribedLabs = useMemo(() => {
    return prescriptions.reduce((acc, p) => acc + (p.labTests?.length || 0), 0);
  }, [prescriptions]);

  const formatTimeWindow = (isoString?: string) => {
    if (!isoString) return "--:--";
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return "";
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="py-24 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
        <p className="text-xs text-muted-foreground">Loading your healthcare records...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Welcome Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-primary/10 via-primary/5 to-card border border-primary/20 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Badge className="bg-primary/20 text-primary border-primary/30 text-[11px] mb-2 font-semibold">
            Patient Health Portal
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
            Welcome back, {user?.name || "Patient"}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-xl">
            Access your AI clinical triage, live queue arrival estimates, digital doctor prescriptions,
            and ordered diagnostic lab reports.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            onClick={() => navigate({ to: "/patient/triage" as any })}
            variant="outline"
            className="text-xs gap-1.5 h-10 border-primary/30 text-primary hover:bg-primary/10"
          >
            <Sparkles className="h-4 w-4" />
            AI Symptom Triage
          </Button>
          <Button
            onClick={() => navigate({ to: "/patient/book" as any })}
            className="text-xs gap-1.5 h-10 font-semibold shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Book Consultation
          </Button>
        </div>
      </div>

      {/* Key Health Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="border border-border/60 shadow-2xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground uppercase font-semibold">Upcoming Visits</span>
            <Ticket className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-black mt-2 text-foreground">
            {appointments.filter((a) => ["Pending", "Confirmed", "CheckedIn"].includes(a.status)).length}
          </div>
        </Card>

        <Card className="border border-border/60 shadow-2xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground uppercase font-semibold">Digital Prescriptions</span>
            <Pill className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black mt-2 text-emerald-600">
            {prescriptions.length}
          </div>
        </Card>

        <Card className="border border-border/60 shadow-2xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground uppercase font-semibold">Prescribed Lab Tests</span>
            <FileText className="h-4 w-4 text-sky-600" />
          </div>
          <div className="text-2xl font-black mt-2 text-sky-600">
            {totalPrescribedLabs}
          </div>
        </Card>

        <Card className="border border-border/60 shadow-2xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground uppercase font-semibold">Completed Visits</span>
            <CheckCircle2 className="h-4 w-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black mt-2 text-purple-600">
            {appointments.filter((a) => a.status === "Completed").length}
          </div>
        </Card>
      </div>

      {/* Next Upcoming Appointment Highlight */}
      {nextUpcoming ? (
        <Card className="border border-primary/40 bg-card shadow-sm overflow-hidden">
          <CardHeader className="bg-primary/5 pb-3 border-b border-border/40">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Ticket className="h-4 w-4 text-primary" />
                <CardTitle className="text-sm font-bold">Next Scheduled Consultation</CardTitle>
              </div>
              <Badge className="bg-primary text-primary-foreground font-semibold text-xs">
                Token #{nextUpcoming.queuePosition || 1}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-foreground">
                  {nextUpcoming.doctorId?.userId?.name || "Dr. Specialist"}
                </h3>
                <span className="text-xs text-muted-foreground">
                  &bull; {nextUpcoming.doctorId?.departmentId?.departmentName || "General OPD"}
                </span>
              </div>

              <div className="flex items-center gap-4 text-xs pt-1 flex-wrap">
                <span className="flex items-center gap-1 font-medium text-foreground">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  {formatDate(nextUpcoming.appointmentDate)}
                </span>
                <span className="flex items-center gap-1 font-bold text-primary">
                  <Clock className="h-3.5 w-3.5" />
                  Arrival Window: {formatTimeWindow(nextUpcoming.estimatedWindowStart)} –{" "}
                  {formatTimeWindow(nextUpcoming.estimatedWindowEnd)}
                </span>
              </div>

              {nextUpcoming.queueShifted && (
                <div className="mt-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                  <span>
                    <strong>Queue Shift Notice:</strong> Arrival window adjusted by +15 min due to an urgent emergency patient intake ahead in the OPD queue.
                  </span>
                </div>
              )}

              {nextUpcoming.symptoms && (
                <p className="text-xs text-muted-foreground italic pt-1">
                  "{nextUpcoming.symptoms}"
                </p>
              )}
            </div>

            <Button
              size="sm"
              onClick={() => navigate({ to: "/patient/appointments" as any })}
              className="text-xs gap-1.5 font-semibold shrink-0"
            >
              Track Live Queue
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="border border-dashed border-border/80 p-6 text-center space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary grid place-items-center mx-auto">
            <Calendar className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold">No Pending Consultations</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            Feeling unwell or due for a routine checkup? Use our AI Triage or book a specialist appointment.
          </p>
          <Button
            size="sm"
            onClick={() => navigate({ to: "/patient/book" as any })}
            className="text-xs gap-1"
          >
            <Plus className="h-3.5 w-3.5" />
            Book a Visit
          </Button>
        </Card>
      )}

      {/* Recent Prescriptions & Diagnostic Lab Orders */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Pill className="h-4 w-4 text-emerald-600" />
            Recent Digital Prescriptions & Diagnostic Orders
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate({ to: "/patient/history" as any })}
            className="text-xs text-primary gap-1"
          >
            View All ({prescriptions.length}) &rarr;
          </Button>
        </div>

        {prescriptions.length === 0 ? (
          <Card className="border border-border/60 p-6 text-center text-xs text-muted-foreground">
            No prescriptions issued yet. When a doctor completes your consultation, your official digital prescription and lab orders will appear here.
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {prescriptions.slice(0, 2).map((rx) => (
              <Card key={rx._id} className="border border-border/60 shadow-2xs overflow-hidden">
                <CardHeader className="bg-muted/30 pb-3 border-b border-border/40">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-sm font-bold">
                        {rx.doctorId?.userId?.name || "Dr. Specialist"}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {rx.doctorId?.specialization || "Specialist"} &bull; {formatDate(rx.createdAt)}
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="text-[10px] font-semibold text-emerald-600 border-emerald-300">
                      Rx Verified
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="pt-3 space-y-2 text-xs">
                  <div>
                    <span className="font-semibold text-muted-foreground">Diagnosis: </span>
                    <span className="font-bold text-foreground">{rx.diagnosis}</span>
                  </div>

                  {rx.medicines && rx.medicines.length > 0 && (
                    <div className="pt-1">
                      <span className="font-semibold text-muted-foreground block mb-1">
                        Prescribed Medicines ({rx.medicines.length}):
                      </span>
                      <div className="space-y-1">
                        {rx.medicines.slice(0, 2).map((m, i) => (
                          <div key={i} className="flex justify-between py-0.5 border-b border-border/30 last:border-0">
                            <span className="font-medium text-foreground">{m.name}</span>
                            <span className="text-muted-foreground">{m.frequency} &bull; {m.duration}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {rx.labTests && rx.labTests.length > 0 && (
                    <div className="pt-1">
                      <span className="font-semibold text-sky-600 block mb-1">
                        Ordered Lab Tests ({rx.labTests.length}):
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {rx.labTests.map((t, i) => (
                          <Badge key={i} variant="secondary" className="text-[10px] bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20">
                            {t.testName}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate({ to: "/patient/history" as any })}
                      className="text-xs text-primary h-7 gap-1"
                    >
                      View Full Prescription &rarr;
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
