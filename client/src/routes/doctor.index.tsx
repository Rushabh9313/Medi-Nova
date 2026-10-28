import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle,
  Activity,
  Calendar,
  RefreshCw,
  Loader2,
  Check,
  ChevronRight,
  ShieldAlert,
  Search,
  UserCheck,
  Stethoscope,
  Sparkles,
  ArrowRight,
  FileEdit,
  Pill,
  Flame,
  Ticket,
  AlertTriangle,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { PageHeader, EmptyState } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DoctorCalendarPopover } from "@/components/doctor/doctor-calendar-popover";
import { PrescriptionModal } from "@/components/doctor/prescription-modal";
import { WalkinEmergencyModal } from "@/components/admin/walkin-emergency-modal";

export const Route = createFileRoute("/doctor/")({
  head: () => ({
    meta: [
      { title: "Today's Queue — MediNova" },
      {
        name: "description",
        content: "Live OPD queue stream, patient check-ins, and consultation workspace.",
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
  aiRecommendation?: string;
  appointmentType?: "Normal" | "Emergency" | "Walkin";
  isEmergency?: boolean;
  walkinTicketNumber?: string;
  queueShifted?: boolean;
  shiftReason?: string;
  queuePosition?: number;
  estimatedWindowStart?: string;
  estimatedWindowEnd?: string;
  checkedIn: boolean;
  status: "Pending" | "Confirmed" | "CancelledByPatient" | "NoResponse" | "CheckedIn" | "Completed";
  patientId?: {
    _id: string;
    age?: number;
    gender?: string;
    bloodGroup?: string;
    userId?: {
      _id: string;
      name: string;
      email: string;
      phone?: string;
    };
  };
}

interface BookedDateItem {
  date: string;
  count: number;
  pending: number;
  completed: number;
}

function Page() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);
  const tomorrowStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split("T")[0];
  }, []);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [bookedDates, setBookedDates] = useState<BookedDateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Prescription modal state
  const [prescribingAppt, setPrescribingAppt] = useState<Appointment | null>(null);
  const [prescriptionModalOpen, setPrescriptionModalOpen] = useState(false);

  // Walk-in & Emergency modal state
  const [walkinModalOpen, setWalkinModalOpen] = useState(false);

  const fetchQueue = async () => {
    setLoading(true);
    try {
      // 1. Fetch appointments for selected date
      const res = await apiRequest<{ success: boolean; data: Appointment[] }>(
        `/api/appointments/doctor?date=${selectedDate}`
      );
      if (res.success && res.data) {
        setAppointments(res.data);
      }

      // 2. Fetch booked dates for the calendar heatmap
      const datesRes = await apiRequest<{ success: boolean; data: BookedDateItem[] }>(
        "/api/appointments/doctor/booked-dates"
      );
      if (datesRes.success && datesRes.data) {
        setBookedDates(datesRes.data);
      }
    } catch (err: any) {
      toast.error("Failed to load doctor OPD queue: " + (err.message || "Server error"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, [selectedDate]);

  const updateStatus = async (id: string, status: string, checkedIn?: boolean) => {
    setUpdatingId(id);
    try {
      const body: Record<string, any> = { status };
      if (checkedIn !== undefined) body.checkedIn = checkedIn;

      const res = await apiRequest<{ success: boolean; message: string }>(
        `/api/appointments/${id}/status`,
        { method: "PATCH", body }
      );
      if (res.success) {
        toast.success(res.message || "Status updated.");
        fetchQueue();
      } else {
        toast.error(res.message || "Update failed.");
      }
    } catch (err: any) {
      toast.error(err.message || "Error updating appointment status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const escalateToEmergency = async (id: string) => {
    setUpdatingId(id);
    try {
      const res = await apiRequest<{ success: boolean; message: string; data: any }>(
        `/api/appointments/${id}/escalate-emergency`,
        { method: "PATCH" }
      );
      if (res.success) {
        toast.success(res.message);
        fetchQueue();
      } else {
        toast.error(res.message || "Failed to escalate");
      }
    } catch (err: any) {
      toast.error(err.message || "Error escalating to emergency");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleOpenPrescription = (appt: Appointment) => {
    setPrescribingAppt(appt);
    setPrescriptionModalOpen(true);
  };

  const formatTimeWindow = (isoString?: string) => {
    if (!isoString) return "--:--";
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const formatDateLabel = (dateStr: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  };

  const filteredList = useMemo(() => {
    if (!searchQuery.trim()) return appointments;
    const q = searchQuery.toLowerCase();
    return appointments.filter(
      (a) =>
        a.patientId?.userId?.name?.toLowerCase().includes(q) ||
        a.symptoms?.toLowerCase().includes(q) ||
        a.walkinTicketNumber?.toLowerCase().includes(q) ||
        String(a.queuePosition).includes(q)
    );
  }, [appointments, searchQuery]);

  const stats = useMemo(() => {
    const total = appointments.length;
    const checkedIn = appointments.filter((a) => a.checkedIn || a.status === "CheckedIn").length;
    const completed = appointments.filter((a) => a.status === "Completed").length;
    const waiting = appointments.filter((a) => ["Pending", "Confirmed", "CheckedIn"].includes(a.status)).length;
    const emergencies = appointments.filter(
      (a) => (a.appointmentType === "Emergency" || a.isEmergency) && a.status !== "Completed" && a.status !== "CancelledByPatient"
    ).length;
    return { total, checkedIn, completed, waiting, emergencies };
  }, [appointments]);

  // Next patient to be seen (priority: emergency first, then checkedIn, then pending/confirmed)
  const nextPatient = useMemo(() => {
    return appointments.find((a) => ["Pending", "Confirmed", "CheckedIn"].includes(a.status));
  }, [appointments]);

  // Tomorrow booked count from bookedDates
  const tomorrowItem = bookedDates.find((b) => b.date === tomorrowStr);
  const tomorrowCount = tomorrowItem ? tomorrowItem.count : 0;

  const getUrgencyBadge = (urgency?: string) => {
    switch (urgency) {
      case "Emergency":
        return (
          <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-semibold text-[11px] animate-pulse">
            Emergency
          </Badge>
        );
      case "High":
        return (
          <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-semibold text-[11px]">
            High
          </Badge>
        );
      case "Medium":
        return (
          <Badge className="bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 font-medium text-[11px]">
            Medium
          </Badge>
        );
      default:
        return (
          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-medium text-[11px]">
            Low
          </Badge>
        );
    }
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
      case "NoResponse":
        return <Badge className="bg-slate-500/15 text-slate-600 border border-slate-500/30">No Show</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getTypeBadge = (appt: Appointment) => {
    if (appt.appointmentType === "Emergency" || appt.isEmergency) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse">
          <Flame className="h-3 w-3" />
          Emergency
        </span>
      );
    }
    if (appt.appointmentType === "Walkin") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-amber-500/15 text-amber-500 border border-amber-500/30">
          <Ticket className="h-3 w-3" />
          Walk-in
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium text-slate-400 bg-slate-800 border border-slate-700">
        Online
      </span>
    );
  };

  const isNextEmergency = nextPatient?.appointmentType === "Emergency" || nextPatient?.isEmergency;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header with Custom Calendar Picker & Date Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="Today's Live Queue & Patient OPD"
          description={`Logged in as ${user?.name || "Doctor"} — sequential patient tokens with live dynamic arrival windows.`}
        />
        <div className="flex items-center gap-2 flex-wrap">
          {/* Quick Date Toggle Pills */}
          <div className="flex items-center bg-muted/60 p-1 rounded-xl border border-border/40 text-xs">
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className={`px-3 py-1 rounded-lg font-medium transition-all ${
                selectedDate === todayStr
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(tomorrowStr)}
              className={`px-3 py-1 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                selectedDate === tomorrowStr
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Tomorrow
              {tomorrowCount > 0 && (
                <span className="h-4 min-w-4 px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold grid place-items-center">
                  {tomorrowCount}
                </span>
              )}
            </button>
          </div>

          {/* Custom Styled Calendar Popover with Green Booked Day Highlights */}
          <DoctorCalendarPopover
            selectedDate={selectedDate}
            onSelectDate={(newDate) => setSelectedDate(newDate)}
            bookedDates={bookedDates}
          />

          <Button
            onClick={() => setWalkinModalOpen(true)}
            className="text-xs h-9 gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-sm"
          >
            <Ticket className="h-3.5 w-3.5" />
            + Add Walk-in
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchQueue}
            disabled={loading}
            className="text-xs h-9 gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Emergency Alert Banner if any emergency patient is currently in queue */}
      {stats.emergencies > 0 && (
        <div className="p-4 rounded-xl bg-gradient-to-r from-rose-50 via-red-50/80 to-amber-50/50 dark:from-rose-950/40 dark:via-red-950/30 dark:to-slate-900 border border-rose-200/90 dark:border-rose-800/60 shadow-xs flex items-center justify-between gap-3 text-rose-950 dark:text-rose-100">
          <div className="flex items-center gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white flex items-center justify-center shadow-md shadow-rose-500/25 shrink-0 animate-pulse">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white shadow-2xs">
                  Critical Priority
                </span>
                <span className="text-rose-950 dark:text-rose-100 font-extrabold">
                  {stats.emergencies} Emergency Patient(s) In Today's OPD Queue
                </span>
              </div>
              <p className="text-xs text-rose-800/80 dark:text-rose-300/90 font-medium mt-0.5">
                Front-of-queue priority intake applied. Other scheduled consultation windows have automatically shifted downstream.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Helpful banner if viewing today has 0 patients but tomorrow has appointments */}
      {selectedDate === todayStr && stats.total === 0 && tomorrowCount > 0 && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-foreground font-medium">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            <span>
              You have <strong>{tomorrowCount} patient consultation(s)</strong> scheduled for tomorrow ({formatDateLabel(tomorrowStr)}).
            </span>
          </div>
          <Button
            size="sm"
            onClick={() => setSelectedDate(tomorrowStr)}
            className="text-xs h-7 gap-1 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            Switch to Tomorrow
            <ArrowRight className="h-3 w-3" />
          </Button>
        </div>
      )}

      {/* Overview Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="border border-border/60 shadow-2xs p-4">
          <span className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">
            Total for Date
          </span>
          <div className="text-2xl font-bold mt-1 text-foreground">{stats.total}</div>
        </Card>
        <Card className="border border-border/60 shadow-2xs p-4">
          <span className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">
            Waiting in Queue
          </span>
          <div className="text-2xl font-bold mt-1 text-sky-600">{stats.waiting}</div>
        </Card>
        <Card className="border border-border/60 shadow-2xs p-4">
          <span className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">
            Checked In
          </span>
          <div className="text-2xl font-bold mt-1 text-purple-600">{stats.checkedIn}</div>
        </Card>
        <Card className="border border-border/60 shadow-2xs p-4">
          <span className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">
            Completed
          </span>
          <div className="text-2xl font-bold mt-1 text-emerald-600">{stats.completed}</div>
        </Card>
      </div>

      {/* Featured: Next Patient in Chair */}
      {nextPatient && (
        <Card
          className={`shadow-sm overflow-hidden transition-all ${
            isNextEmergency
              ? "border-2 border-red-500 bg-gradient-to-r from-red-500/10 via-red-500/15 to-transparent shadow-lg shadow-red-500/10"
              : "border border-primary/40 bg-gradient-to-r from-primary/5 via-primary/10 to-transparent"
          }`}
        >
          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div
                className={`h-14 w-14 rounded-2xl grid place-items-center shrink-0 shadow-sm ${
                  isNextEmergency ? "bg-red-600 text-white animate-pulse" : "bg-primary text-primary-foreground"
                }`}
              >
                <div className="text-center">
                  <span className="text-[10px] uppercase font-bold tracking-wider block opacity-90">Next</span>
                  <span className="text-xl font-black leading-none">
                    #{nextPatient.queuePosition || 1}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {isNextEmergency ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider bg-red-600 text-white animate-pulse">
                      <Flame className="h-3.5 w-3.5" />
                      🚨 Critical Emergency Patient
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-primary uppercase tracking-wider">
                      Next Patient to Consult
                    </span>
                  )}
                  {getTypeBadge(nextPatient)}
                  {getStatusBadge(nextPatient.status)}
                  {getUrgencyBadge(nextPatient.aiPriority)}
                </div>

                <h3 className="text-lg font-bold text-foreground">
                  {nextPatient.patientId?.userId?.name || "Patient"}
                  {nextPatient.walkinTicketNumber && (
                    <span className="text-xs font-mono font-normal text-muted-foreground ml-2">
                      ({nextPatient.walkinTicketNumber})
                    </span>
                  )}
                </h3>

                <p className="text-xs text-muted-foreground">
                  {nextPatient.patientId?.gender || "Unknown"} &bull; Age {nextPatient.patientId?.age || "--"} &bull;{" "}
                  {nextPatient.patientId?.bloodGroup || "Blood Group --"} &bull; Phone:{" "}
                  {nextPatient.patientId?.userId?.phone || "Not recorded"}
                </p>

                <div className="flex items-center gap-3 pt-1 text-xs">
                  <span
                    className={`flex items-center gap-1 font-semibold ${
                      isNextEmergency ? "text-red-400" : "text-primary"
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Window: {formatTimeWindow(nextPatient.estimatedWindowStart)} –{" "}
                    {formatTimeWindow(nextPatient.estimatedWindowEnd)}
                  </span>
                  {nextPatient.symptoms && (
                    <span className="text-muted-foreground truncate max-w-md italic">
                      "{nextPatient.symptoms}"
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Actions for Next Patient */}
            <div className="flex items-center gap-2 self-end md:self-center shrink-0 flex-wrap">
              {!nextPatient.checkedIn && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={updatingId === nextPatient._id}
                  onClick={() => updateStatus(nextPatient._id, "CheckedIn", true)}
                  className="text-xs h-9 border-purple-300 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 gap-1.5"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Check In
                </Button>
              )}
              <Button
                size="sm"
                onClick={() => handleOpenPrescription(nextPatient)}
                className={`text-xs h-9 gap-1.5 font-semibold shadow-2xs text-white ${
                  isNextEmergency ? "bg-red-600 hover:bg-red-500" : "bg-primary hover:bg-primary/90"
                }`}
              >
                <FileEdit className="h-4 w-4" />
                Write Prescription
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={updatingId === nextPatient._id}
                onClick={() => updateStatus(nextPatient._id, "Completed")}
                className="text-xs h-9 text-emerald-700 border-emerald-300 hover:bg-emerald-500/10 gap-1.5 font-semibold"
              >
                <Check className="h-4 w-4" />
                Quick Complete
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Patient Queue Table */}
      <Card className="border border-border/60 shadow-sm overflow-hidden">
        <CardHeader className="pb-3 border-b border-border/40 bg-muted/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-primary" />
                Live OPD Queue Stream ({formatDateLabel(selectedDate)})
              </CardTitle>
              <CardDescription className="text-xs">
                Patients prioritized sequentially by token number and estimated arrival window.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search patient, symptoms..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 pl-8 text-xs bg-background"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="py-20 text-center space-y-2">
              <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
              <p className="text-xs text-muted-foreground">Loading doctor OPD queue...</p>
            </div>
          ) : filteredList.length === 0 ? (
            <div className="py-16 text-center text-xs text-muted-foreground space-y-2">
              <p>No appointments found for {formatDateLabel(selectedDate)}.</p>
              {tomorrowCount > 0 && selectedDate !== tomorrowStr && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedDate(tomorrowStr)}
                  className="text-xs gap-1.5 text-emerald-600 border-emerald-300"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  View Tomorrow's Queue ({tomorrowCount} Patients)
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16 text-center">Token</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Patient Details</TableHead>
                    <TableHead>Arrival Window</TableHead>
                    <TableHead>Reported Symptoms</TableHead>
                    <TableHead>AI Urgency</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredList.map((appt) => {
                    const isUpdating = updatingId === appt._id;
                    const isCompleted = appt.status === "Completed";
                    const isCancelled = appt.status === "CancelledByPatient";
                    const isEmergency = appt.appointmentType === "Emergency" || appt.isEmergency;

                    return (
                      <TableRow
                        key={appt._id}
                        className={`transition-colors ${
                          isEmergency
                            ? "bg-red-500/5 hover:bg-red-500/10 border-l-2 border-l-red-500"
                            : isCompleted
                            ? "opacity-70 bg-muted/20"
                            : ""
                        }`}
                      >
                        <TableCell className="text-center font-bold">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-lg text-sm font-black ${
                              isEmergency
                                ? "bg-red-500/20 text-red-400 border border-red-500/30"
                                : "bg-primary/10 text-primary"
                            }`}
                          >
                            #{appt.queuePosition || 1}
                          </span>
                          {appt.walkinTicketNumber && (
                            <span className="block text-[9px] font-mono text-muted-foreground mt-0.5">
                              {appt.walkinTicketNumber}
                            </span>
                          )}
                        </TableCell>

                        <TableCell>{getTypeBadge(appt)}</TableCell>

                        <TableCell>
                          <div className="font-semibold text-sm">
                            {appt.patientId?.userId?.name || "Patient"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {appt.patientId?.gender || "Unknown"} &bull; Age {appt.patientId?.age || "--"} &bull;{" "}
                            {appt.patientId?.bloodGroup || "Blood Group --"}
                          </div>
                        </TableCell>

                        <TableCell className="text-xs font-medium">
                          <span className="block">
                            {formatTimeWindow(appt.estimatedWindowStart)} –{" "}
                            {formatTimeWindow(appt.estimatedWindowEnd)}
                          </span>
                          {appt.queueShifted && (
                            <span
                              className="text-[10px] text-amber-500 font-medium block mt-0.5"
                              title={appt.shiftReason || "Arrival window adjusted"}
                            >
                              ⚠️ Shifted (+15m)
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="max-w-[200px]">
                          <p className="text-xs text-foreground truncate" title={appt.symptoms}>
                            {appt.symptoms || "Routine Consultation"}
                          </p>
                        </TableCell>

                        <TableCell>{getUrgencyBadge(appt.aiPriority)}</TableCell>
                        <TableCell>{getStatusBadge(appt.status)}</TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {!isCompleted && !isCancelled && (
                              <>
                                {!isEmergency && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={isUpdating}
                                    onClick={() => escalateToEmergency(appt._id)}
                                    className="text-[10px] h-7 px-2 text-red-500 hover:bg-red-500/10 gap-1"
                                    title="Escalate patient to Emergency"
                                  >
                                    <Flame className="h-3 w-3 text-red-500" />
                                    Escalate
                                  </Button>
                                )}

                                {!appt.checkedIn && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={isUpdating}
                                    onClick={() => updateStatus(appt._id, "CheckedIn", true)}
                                    className="text-[11px] h-7 px-2 border-purple-300 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10"
                                  >
                                    Check In
                                  </Button>
                                )}

                                <Button
                                  size="sm"
                                  onClick={() => handleOpenPrescription(appt)}
                                  className="text-[11px] h-7 px-2.5 bg-primary text-primary-foreground hover:bg-primary/90 gap-1 font-medium shadow-2xs"
                                >
                                  <FileEdit className="h-3 w-3" />
                                  Prescribe
                                </Button>

                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={isUpdating}
                                  onClick={() => updateStatus(appt._id, "Completed")}
                                  className="text-[11px] h-7 px-2 text-emerald-600 hover:bg-emerald-500/10"
                                >
                                  Complete
                                </Button>
                              </>
                            )}

                            {isCompleted && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenPrescription(appt)}
                                className="text-[11px] h-7 px-2.5 text-emerald-700 border-emerald-300 gap-1"
                              >
                                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                Edit Rx
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Digital Prescription Modal */}
      <PrescriptionModal
        open={prescriptionModalOpen}
        onOpenChange={setPrescriptionModalOpen}
        appointment={prescribingAppt}
        onPrescriptionSaved={fetchQueue}
      />

      {/* Walk-in & Emergency Dialog */}
      <WalkinEmergencyModal
        open={walkinModalOpen}
        onOpenChange={setWalkinModalOpen}
        onSuccess={fetchQueue}
      />
    </div>
  );
}
