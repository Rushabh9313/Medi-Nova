import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Calendar,
  CalendarCheck,
  Clock,
  Stethoscope,
  Ticket,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Loader2,
  Plus,
  RefreshCw,
  Ban,
  Activity,
  Flame,
  AlertTriangle,
  Check,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { PageHeader, EmptyState } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/patient/appointments")({
  head: () => ({
    meta: [
      { title: "My Appointments & Queue Tokens — MediNova" },
      {
        name: "description",
        content: "View your upcoming hospital consultations, live queue positions, arrival windows, and past visits.",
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
  doctorId?: {
    _id: string;
    specialization: string;
    shiftStart: string;
    shiftEnd: string;
    consultationFee: number;
    userId?: {
      name: string;
      email: string;
      phone?: string;
    };
    departmentId?: {
      departmentName: string;
    };
  };
}

function Page() {
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<"upcoming" | "all" | "completed" | "cancelled">("upcoming");
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancellingInProgress, setCancellingInProgress] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const fetchAppointments = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; data: Appointment[] }>("/api/appointments/my");
      if (res.success && res.data) {
        setAppointments(res.data);
      }
    } catch (err: any) {
      toast.error("Failed to load appointments: " + (err.message || "Server error"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, []);

  const handleConfirmAttendance = async (appointmentId: string) => {
    setConfirmingId(appointmentId);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        `/api/prcs/patient-confirm/${appointmentId}`,
        { method: "PATCH" }
      );
      if (res.success) {
        toast.success(res.message || "Attendance confirmed! Thank you.");
        fetchAppointments();
      } else {
        toast.error(res.message || "Failed to confirm attendance.");
      }
    } catch (err: any) {
      toast.error(err.message || "Server error confirming attendance.");
    } finally {
      setConfirmingId(null);
    }
  };

  const handleCancelAppointment = async () => {
    if (!cancellingId) return;
    setCancellingInProgress(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        `/api/appointments/${cancellingId}/cancel`,
        { method: "PATCH" }
      );
      if (res.success) {
        toast.success("Appointment cancelled successfully.");
        setCancellingId(null);
        fetchAppointments();
      } else {
        toast.error(res.message || "Failed to cancel appointment.");
      }
    } catch (err: any) {
      toast.error(err.message || "Server error while cancelling.");
    } finally {
      setCancellingInProgress(false);
    }
  };

  const filteredAppointments = useMemo(() => {
    return appointments.filter((appt) => {
      if (filterTab === "upcoming") {
        return ["Pending", "Confirmed", "CheckedIn"].includes(appt.status);
      }
      if (filterTab === "completed") {
        return appt.status === "Completed";
      }
      if (filterTab === "cancelled") {
        return appt.status === "CancelledByPatient" || appt.status === "NoResponse";
      }
      return true;
    });
  }, [appointments, filterTab]);

  const formatTimeWindow = (isoString?: string) => {
    if (!isoString) return "--:--";
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return "--";
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Pending":
        return (
          <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-medium text-xs">
            Pending Confirmation
          </Badge>
        );
      case "Confirmed":
        return (
          <Badge className="bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 font-medium text-xs">
            Confirmed
          </Badge>
        );
      case "CheckedIn":
        return (
          <Badge className="bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30 font-medium text-xs">
            Checked In at Hospital
          </Badge>
        );
      case "Completed":
        return (
          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-medium text-xs">
            Completed
          </Badge>
        );
      case "CancelledByPatient":
        return (
          <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-medium text-xs">
            Cancelled
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-xs">
            {status}
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="My Consultations & Queue Status"
          description="Track your real-time queue position, estimated dynamic arrival window, and visit history."
        />
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchAppointments}
            disabled={loading}
            className="text-xs h-9 gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => navigate({ to: "/patient/book" as any })}
            className="text-xs h-9 gap-1.5 font-medium"
          >
            <Plus className="h-4 w-4" />
            Book New Visit
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-border/60 pb-2">
        <button
          type="button"
          onClick={() => setFilterTab("upcoming")}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            filterTab === "upcoming"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
          }`}
        >
          Upcoming Visits ({appointments.filter((a) => ["Pending", "Confirmed", "CheckedIn"].includes(a.status)).length})
        </button>
        <button
          type="button"
          onClick={() => setFilterTab("all")}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            filterTab === "all"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
          }`}
        >
          All ({appointments.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterTab("completed")}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            filterTab === "completed"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
          }`}
        >
          Completed ({appointments.filter((a) => a.status === "Completed").length})
        </button>
        <button
          type="button"
          onClick={() => setFilterTab("cancelled")}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            filterTab === "cancelled"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
          }`}
        >
          Cancelled ({appointments.filter((a) => a.status === "CancelledByPatient" || a.status === "NoResponse").length})
        </button>
      </div>

      {loading ? (
        <div className="py-20 text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-xs text-muted-foreground">Loading your appointments...</p>
        </div>
      ) : filteredAppointments.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title={
            filterTab === "upcoming"
              ? "No upcoming appointments scheduled"
              : `No appointments in '${filterTab}' category`
          }
          description="Book a consultation with our specialist doctors to receive a dynamic queue window."
          action={
            <Button
              onClick={() => navigate({ to: "/patient/book" as any })}
              className="text-xs gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Book an Appointment
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredAppointments.map((appt) => {
            const isUpcoming = ["Pending", "Confirmed", "CheckedIn"].includes(appt.status);
            return (
              <Card
                key={appt._id}
                className="border border-border/60 hover:border-primary/40 transition-all shadow-2xs overflow-hidden"
              >
                <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    {/* Token Badge */}
                    <div className="h-14 w-14 rounded-2xl bg-primary/10 border border-primary/20 text-primary grid place-items-center shrink-0">
                      <div className="text-center">
                        <span className="text-[10px] uppercase font-bold tracking-wider block">Token</span>
                        <span className="text-xl font-black leading-none">
                          #{appt.queuePosition || 1}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="text-base font-semibold text-foreground">
                          {appt.doctorId?.userId?.name || "Dr. Medical Specialist"}
                        </h3>
                        {getStatusBadge(appt.status)}

                        {(appt.appointmentType === "Emergency" || appt.isEmergency) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-500/20 text-red-500 border border-red-500/40 animate-pulse">
                            <Flame className="h-3 w-3" />
                            Emergency
                          </span>
                        )}

                        {appt.appointmentType === "Walkin" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-500 border border-amber-500/30">
                            <Ticket className="h-3 w-3" />
                            Walk-in ({appt.walkinTicketNumber || "Desk"})
                          </span>
                        )}

                        {appt.aiPriority && (
                          <Badge variant="outline" className="text-[11px] font-normal">
                            AI Urgency: {appt.aiPriority}
                          </Badge>
                        )}
                      </div>

                      <p className="text-xs text-muted-foreground">
                        {appt.doctorId?.specialization || "General Specialist"} &bull;{" "}
                        {appt.doctorId?.departmentId?.departmentName || "General OPD"}
                      </p>

                      <div className="flex items-center gap-4 pt-1 text-xs text-muted-foreground flex-wrap">
                        <span className="flex items-center gap-1 font-medium text-foreground">
                          <Calendar className="h-3.5 w-3.5 text-primary" />
                          {formatDate(appt.appointmentDate)}
                        </span>
                        <span className="flex items-center gap-1 font-semibold text-primary">
                          <Clock className="h-3.5 w-3.5" />
                          Arrival Window: {formatTimeWindow(appt.estimatedWindowStart)} –{" "}
                          {formatTimeWindow(appt.estimatedWindowEnd)}
                        </span>
                        <span>Fee: ₹{appt.doctorId?.consultationFee || 500}</span>
                      </div>

                      {appt.queueShifted && (
                        <div className="mt-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
                          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                          <div>
                            <span className="font-bold">Queue Shift Notice:</span> Your estimated arrival window was adjusted by +15 min due to an urgent emergency patient intake ahead in the doctor's live queue. Thank you for your patience!
                          </div>
                        </div>
                      )}

                      {appt.symptoms && (
                        <p className="text-xs text-muted-foreground/90 italic pt-1 line-clamp-1">
                          " {appt.symptoms} "
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                    {isUpcoming && (
                      <>
                        {appt.status !== "Confirmed" && appt.status !== "CheckedIn" && (
                          <Button
                            size="sm"
                            disabled={confirmingId === appt._id}
                            onClick={() => handleConfirmAttendance(appt._id)}
                            className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-xs"
                          >
                            {confirmingId === appt._id ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Confirming...
                              </>
                            ) : (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                Confirm Attendance
                              </>
                            )}
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCancellingId(appt._id)}
                          className="text-xs h-8 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 border-rose-200 dark:border-rose-900 gap-1.5"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancel Visit
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Cancel Confirmation Dialog */}
      <Dialog open={!!cancellingId} onOpenChange={() => setCancellingId(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <AlertCircle className="h-5 w-5" />
              Cancel Appointment
            </DialogTitle>
            <DialogDescription className="text-xs pt-1">
              Are you sure you want to cancel this consultation? Your queue token will be released,
              and this slot will be freed for other patients.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCancellingId(null)}
              disabled={cancellingInProgress}
              className="text-xs"
            >
              Keep Appointment
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleCancelAppointment}
              disabled={cancellingInProgress}
              className="text-xs gap-1.5"
            >
              {cancellingInProgress ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Cancelling...
                </>
              ) : (
                "Yes, Cancel Visit"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
