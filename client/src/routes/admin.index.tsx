import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  Stethoscope,
  Pill,
  Clock,
  ShieldCheck,
  ChevronRight,
  RefreshCw,
  Loader2,
  TrendingUp,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  PhoneCall,
  Activity,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Hospital Overview — MediNova" },
      {
        name: "description",
        content: "Hospital operational metrics, live queue activity, and staff shifts at a glance.",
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
  aiPriority?: string;
  queuePosition?: number;
  estimatedWindowStart?: string;
  estimatedWindowEnd?: string;
  status: string;
  patientId?: {
    userId?: {
      name: string;
      phone?: string;
    };
  };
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

interface Doctor {
  _id: string;
  specialization: string;
  departmentId?: {
    departmentName: string;
  };
}

interface AdminStaff {
  _id: string;
  adminId: string;
  shift: string;
}

function Page() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [admins, setAdmins] = useState<AdminStaff[]>([]);
  const [prescriptionsCount, setPrescriptionsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchOverview = async () => {
    setLoading(true);
    try {
      const [apptsRes, docsRes, adminsRes, rxRes] = await Promise.all([
        apiRequest<{ success: boolean; data: Appointment[] }>("/api/appointments/all"),
        apiRequest<{ success: boolean; data: Doctor[] }>("/api/doctors"),
        apiRequest<{ success: boolean; data: AdminStaff[] }>("/api/auth/admins"),
        apiRequest<{ success: boolean; data: any[] }>("/api/prescriptions"),
      ]);

      if (apptsRes.success && apptsRes.data) setAppointments(apptsRes.data);
      if (docsRes.success && docsRes.data) setDoctors(docsRes.data);
      if (adminsRes.success && adminsRes.data) setAdmins(adminsRes.data);
      if (rxRes.success && rxRes.data) setPrescriptionsCount(rxRes.data.length);
    } catch (err: any) {
      toast.error("Failed to load hospital overview: " + (err.message || "Server error"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);

  const todayAppointments = useMemo(() => {
    return appointments.filter((a) => {
      const d = a.appointmentDate ? a.appointmentDate.split("T")[0] : "";
      return d === todayStr;
    });
  }, [appointments, todayStr]);

  const activeWaiting = useMemo(() => {
    return appointments.filter((a) => ["Pending", "Confirmed", "CheckedIn"].includes(a.status)).length;
  }, [appointments]);

  const completedTotal = useMemo(() => {
    return appointments.filter((a) => a.status === "Completed").length;
  }, [appointments]);

  const formatTimeWindow = (isoString?: string) => {
    if (!isoString) return "--:--";
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return "--";
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Pending":
        return <Badge variant="secondary">Pending</Badge>;
      case "Confirmed":
        return <Badge className="bg-sky-500/15 text-sky-600 border border-sky-500/30">Confirmed</Badge>;
      case "CheckedIn":
        return <Badge className="bg-purple-500/15 text-purple-600 border border-purple-500/30">Checked In</Badge>;
      case "Completed":
        return <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">Completed</Badge>;
      case "CancelledByPatient":
        return <Badge className="bg-rose-500/15 text-rose-600 border border-rose-500/30">Cancelled</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
        <p className="text-xs text-muted-foreground">Loading hospital metrics and operations...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="Hospital Administration & Operations"
          description={`Logged in as ${user?.name || "Admin"} (ID: ${user?.adminId || "ADM_001"}) &bull; Shift: ${user?.shift || "General"}`}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={fetchOverview}
          disabled={loading}
          className="text-xs h-9 gap-1.5 self-start sm:self-center"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Metrics
        </Button>
      </div>

      {/* Key Hospital Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="border border-border/60 shadow-2xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground uppercase font-semibold">Total Consultations</span>
            <CalendarCheck className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-black mt-2 text-foreground">{appointments.length}</div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {todayAppointments.length} scheduled today
          </p>
        </Card>

        <Card className="border border-border/60 shadow-2xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground uppercase font-semibold">Active In Queue</span>
            <Clock className="h-4 w-4 text-sky-600" />
          </div>
          <div className="text-2xl font-black mt-2 text-sky-600">{activeWaiting}</div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Dynamic arrival window tracking
          </p>
        </Card>

        <Card className="border border-border/60 shadow-2xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground uppercase font-semibold">Digital Prescriptions</span>
            <Pill className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black mt-2 text-emerald-600">{prescriptionsCount}</div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            With diagnostic lab orders
          </p>
        </Card>

        <Card className="border border-border/60 shadow-2xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground uppercase font-semibold">Hospital Staff</span>
            <Users className="h-4 w-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black mt-2 text-purple-600">
            {doctors.length + admins.length}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {doctors.length} Doctors &bull; {admins.length} Receptionists
          </p>
        </Card>
      </div>

      {/* Quick Action Navigation Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          onClick={() => navigate({ to: "/admin/appointments" as any })}
          className="p-4 border border-border/60 hover:border-primary/50 transition-all cursor-pointer bg-card hover:bg-card/80 shadow-2xs group"
        >
          <div className="flex items-center justify-between">
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary grid place-items-center">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
          </div>
          <h3 className="text-sm font-bold mt-3 text-foreground">Global Appointments Console</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage all hospital consultations, walk-in tokens, and patient check-ins.
          </p>
        </Card>

        <Card
          onClick={() => navigate({ to: "/admin/users" as any })}
          className="p-4 border border-border/60 hover:border-primary/50 transition-all cursor-pointer bg-card hover:bg-card/80 shadow-2xs group"
        >
          <div className="flex items-center justify-between">
            <div className="h-10 w-10 rounded-xl bg-purple-500/10 text-purple-600 grid place-items-center">
              <Users className="h-5 w-5" />
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-purple-600 transition-colors" />
          </div>
          <h3 className="text-sm font-bold mt-3 text-foreground">24/7 Shift & Staff Roster</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage Morning, Evening, Night & General receptionists with Option B onboarding.
          </p>
        </Card>

        <Card
          onClick={() => navigate({ to: "/admin/follow-up" as any })}
          className="p-4 border border-border/60 hover:border-primary/50 transition-all cursor-pointer bg-card hover:bg-card/80 shadow-2xs group"
        >
          <div className="flex items-center justify-between">
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-600 grid place-items-center">
              <PhoneCall className="h-5 w-5" />
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-amber-600 transition-colors" />
          </div>
          <h3 className="text-sm font-bold mt-3 text-foreground">PRCS Call & Follow-Up List</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Review unconfirmed bookings and prioritize proactive reminder phone calls.
          </p>
        </Card>

        <Card
          onClick={() => navigate({ to: "/admin/activity" as any })}
          className="p-4 border border-border/60 hover:border-primary/50 transition-all cursor-pointer bg-card hover:bg-card/80 shadow-2xs group"
        >
          <div className="flex items-center justify-between">
            <div className="h-10 w-10 rounded-xl bg-teal-500/10 text-teal-600 grid place-items-center">
              <Activity className="h-5 w-5" />
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-teal-600 transition-colors" />
          </div>
          <h3 className="text-sm font-bold mt-3 text-foreground">Activity Log & Audit Trail</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Real-time cross-role audit stream of clinical, queue, leave, and PRCS events.
          </p>
        </Card>
      </div>

      {/* Recent Hospital OPD Stream Table */}
      <Card className="border border-border/60 shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/20 pb-3 border-b border-border/40">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                Live Hospital OPD Stream (Latest Consultations)
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time appointment stream across all hospital departments.
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate({ to: "/admin/appointments" as any })}
              className="text-xs text-primary gap-1"
            >
              View Full Console &rarr;
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {appointments.length === 0 ? (
            <div className="py-16 text-center text-xs text-muted-foreground">
              No appointments registered in the hospital system yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16 text-center">Token</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Doctor & Specialty</TableHead>
                    <TableHead>Date & Arrival Window</TableHead>
                    <TableHead>Symptoms / Reason</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {appointments.slice(0, 6).map((appt) => (
                    <TableRow key={appt._id}>
                      <TableCell className="text-center font-bold">
                        <span className="inline-block px-2 py-0.5 rounded-lg bg-primary/10 text-primary text-xs font-black">
                          #{appt.queuePosition || 1}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold text-xs text-foreground">
                          {appt.patientId?.userId?.name || "Patient"}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {appt.patientId?.userId?.phone || "--"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-xs text-foreground">
                          {appt.doctorId?.userId?.name || "Dr. Specialist"}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {appt.doctorId?.specialization || "General"} &bull; {appt.doctorId?.departmentId?.departmentName || "OPD"}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-semibold text-foreground block">
                          {formatDate(appt.appointmentDate)}
                        </span>
                        <span className="text-primary font-medium text-[11px]">
                          {formatTimeWindow(appt.estimatedWindowStart)} – {formatTimeWindow(appt.estimatedWindowEnd)}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[180px]">
                        <p className="text-xs text-muted-foreground truncate" title={appt.symptoms}>
                          {appt.symptoms || "Routine Consultation"}
                        </p>
                      </TableCell>
                      <TableCell className="text-right">
                        {getStatusBadge(appt.status)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
