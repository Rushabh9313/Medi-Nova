import { createFileRoute } from "@tanstack/react-router";
import {
  PhoneCall,
  Phone,
  CheckCircle2,
  Calendar,
  Clock,
  User,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Check,
  Ban,
  PhoneOff,
  Search,
  BellRing,
  ShieldAlert,
  Send,
  MessageSquare,
  FileText,
  Sparkles,
  Info,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { PageHeader, EmptyState } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/admin/follow-up")({
  head: () => ({
    meta: [
      { title: "PRCS Patient Follow-Up & No-Show Engine — MediNova" },
      {
        name: "description",
        content: "Predictive reminder and confirmation system with fairness-constrained no-show risk prioritization.",
      },
    ],
  }),
  component: Page,
});

interface RosterItem {
  appointment: {
    _id: string;
    appointmentDate: string;
    symptoms?: string;
    aiPriority?: string;
    queuePosition?: number;
    estimatedWindowStart?: string;
    estimatedWindowEnd?: string;
    status: string;
    patientId?: {
      _id: string;
      userId?: {
        name: string;
        email: string;
        phone?: string;
      };
    };
    doctorId?: {
      _id: string;
      specialization: string;
      userId?: {
        name: string;
      };
      departmentId?: {
        departmentName: string;
      };
    };
  };
  prediction: {
    _id?: string;
    riskScore: number;
    riskTier: "Low" | "Medium" | "High";
    reminderSent: boolean;
    remindersDispatched?: Array<{
      stage: string;
      sentAt: string;
      channel: string;
    }>;
    confirmationStatus: "Confirmed" | "Cancelled" | "NoResponse";
    callOutcome: "Pending" | "Confirmed" | "Cancelled" | "Unreachable";
    callNotes?: string;
    calledAt?: string;
  };
  leadTimeDays: number;
  dayOfWeek: number;
  pastNoShowCount: number;
}

interface PRCSStats {
  totalFollowUps: number;
  highRisk: number;
  mediumRisk: number;
  lowRisk: number;
  remindersSent: number;
  confirmed: number;
}

function Page() {
  const [roster, setRoster] = useState<RosterItem[]>([]);
  const [stats, setStats] = useState<PRCSStats>({
    totalFollowUps: 0,
    highRisk: 0,
    mediumRisk: 0,
    lowRisk: 0,
    remindersSent: 0,
    confirmed: 0,
  });
  const [loading, setLoading] = useState(true);
  const [dispatching, setDispatching] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "high" | "unconfirmed" | "confirmed">("all");

  // Call Notes Modal State
  const [callModalItem, setCallModalItem] = useState<RosterItem | null>(null);
  const [callModalOutcome, setCallModalOutcome] = useState<"Confirmed" | "Cancelled" | "Unreachable">("Confirmed");
  const [callModalNotes, setCallModalNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  const fetchRoster = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; data: RosterItem[]; stats: PRCSStats }>("/api/prcs/roster");
      if (res.success && res.data) {
        setRoster(res.data);
        if (res.stats) setStats(res.stats);
      }
    } catch (err: any) {
      toast.error("Failed to load PRCS roster: " + (err.message || "Server error"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoster();
  }, []);

  // Dispatch automated T-2 and Day-Of reminders
  const handleDispatchReminders = async () => {
    setDispatching(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        message: string;
        dispatchedCount: number;
      }>("/api/prcs/dispatch-reminders", {
        method: "POST",
      });

      if (res.success) {
        toast.success(res.message || "Reminders dispatched successfully!");
        fetchRoster();
      } else {
        toast.error(res.message || "Failed to trigger reminder engine.");
      }
    } catch (err: any) {
      toast.error(err.message || "Error running reminder engine.");
    } finally {
      setDispatching(false);
    }
  };

  // Quick Outcome Update
  const handleQuickOutcome = async (
    appointmentId: string,
    outcome: "Confirmed" | "Cancelled" | "Unreachable",
    notes?: string
  ) => {
    setUpdatingId(appointmentId);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        `/api/prcs/call-outcome/${appointmentId}`,
        {
          method: "PATCH",
          body: {
            outcome,
            notes: notes || `Direct reception call outcome marked as ${outcome}`,
          },
        }
      );

      if (res.success) {
        toast.success(res.message || `Call outcome recorded: ${outcome}`);
        fetchRoster();
      } else {
        toast.error(res.message || "Failed to update call outcome.");
      }
    } catch (err: any) {
      toast.error(err.message || "Error saving outcome.");
    } finally {
      setUpdatingId(null);
    }
  };

  // Save Modal Outcome & Notes
  const handleSaveModalCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callModalItem) return;

    setSavingNotes(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        `/api/prcs/call-outcome/${callModalItem.appointment._id}`,
        {
          method: "PATCH",
          body: {
            outcome: callModalOutcome,
            notes: callModalNotes,
          },
        }
      );

      if (res.success) {
        toast.success(res.message || "Call notes and outcome saved!");
        setCallModalItem(null);
        setCallModalNotes("");
        fetchRoster();
      } else {
        toast.error(res.message || "Failed to record call.");
      }
    } catch (err: any) {
      toast.error(err.message || "Server error saving call notes.");
    } finally {
      setSavingNotes(false);
    }
  };

  const openCallModal = (item: RosterItem) => {
    setCallModalItem(item);
    setCallModalOutcome(
      item.prediction.callOutcome !== "Pending"
        ? (item.prediction.callOutcome as any)
        : "Confirmed"
    );
    setCallModalNotes(item.prediction.callNotes || "");
  };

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
      month: "short",
      day: "numeric",
    });
  };

  // Tab and search filtering
  const filteredRoster = useMemo(() => {
    return roster.filter((item) => {
      // Tab filter
      if (activeTab === "high" && item.prediction.riskTier !== "High") return false;
      if (
        activeTab === "unconfirmed" &&
        item.appointment.status !== "Pending" &&
        item.appointment.status !== "NoResponse"
      )
        return false;
      if (activeTab === "confirmed" && item.appointment.status !== "Confirmed") return false;

      // Query filter
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const patientName = item.appointment.patientId?.userId?.name?.toLowerCase() || "";
      const phone = item.appointment.patientId?.userId?.phone || "";
      const doctorName = item.appointment.doctorId?.userId?.name?.toLowerCase() || "";
      const dept = item.appointment.doctorId?.departmentId?.departmentName?.toLowerCase() || "";

      return (
        patientName.includes(q) ||
        phone.includes(q) ||
        doctorName.includes(q) ||
        dept.includes(q)
      );
    });
  }, [roster, activeTab, searchQuery]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="PRCS — Predictive Reminder & Follow-Up Roster"
          description="Fairness-constrained AI no-show risk engine and proactive patient confirmation outreach console."
        />
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchRoster}
            disabled={loading}
            className="text-xs h-9 gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Roster
          </Button>
          <Button
            size="sm"
            onClick={handleDispatchReminders}
            disabled={dispatching}
            className="text-xs h-9 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-1.5 shadow-sm"
          >
            {dispatching ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Dispatching Reminders...
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                Run Automated Reminders (T-2 & Day-Of)
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Fairness Constraint Mandatory Policy Banner */}
      <div className="p-4 rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-900 dark:text-sky-200 text-xs flex items-start gap-3 shadow-sm">
        <ShieldAlert className="h-5 w-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <span className="font-bold flex items-center gap-1.5 text-foreground">
            Fairness-Constrained Clinical Protocol (PRD Section 4.5 & 6)
          </span>
          <p className="leading-relaxed text-muted-foreground text-[11px]">
            Predictive No-Show Risk scores are generated via the isolated Python ML service using appointment lead time, day of week, and historical attendance.
            <strong className="text-foreground"> Hard Constraint:</strong> Scores are restricted strictly to this administrative follow-up queue.
            An AI score will <em>never</em> automatically deprioritize, modify a patient's queue slot, or cancel an appointment. All status changes require direct receptionist call confirmation.
          </p>
        </div>
      </div>

      {/* Operational KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="border border-border/70 shadow-sm bg-card/60 backdrop-blur-sm">
          <CardContent className="p-4">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider block">
              Active Follow-Ups
            </span>
            <div className="text-2xl font-black text-foreground mt-1">
              {stats.totalFollowUps}
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5 block">
              Upcoming & unconfirmed visits
            </span>
          </CardContent>
        </Card>

        <Card className="border border-rose-500/30 bg-rose-500/5 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider block">
                High No-Show Risk
              </span>
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
            </div>
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
              {stats.highRisk}
            </div>
            <span className="text-[11px] text-rose-600/80 mt-0.5 block">
              Prioritize for phone outreach
            </span>
          </CardContent>
        </Card>

        <Card className="border border-indigo-500/30 bg-indigo-500/5 shadow-sm">
          <CardContent className="p-4">
            <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider block">
              Reminders Dispatched
            </span>
            <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
              {stats.remindersSent}
            </div>
            <span className="text-[11px] text-indigo-600/80 mt-0.5 block">
              Via SMS & In-App notification
            </span>
          </CardContent>
        </Card>

        <Card className="border border-emerald-500/30 bg-emerald-500/5 shadow-sm">
          <CardContent className="p-4">
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block">
              Attendance Confirmed
            </span>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              {stats.confirmed}
            </div>
            <span className="text-[11px] text-emerald-600/80 mt-0.5 block">
              Self or call confirmed
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-1.5 p-1 bg-muted/60 border border-border/80 rounded-xl w-fit">
          <Button
            type="button"
            variant={activeTab === "all" ? "default" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("all")}
            className="text-xs h-7 px-3 font-semibold rounded-lg"
          >
            All Appointments ({roster.length})
          </Button>
          <Button
            type="button"
            variant={activeTab === "high" ? "default" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("high")}
            className="text-xs h-7 px-3 font-semibold rounded-lg text-rose-600 dark:text-rose-400"
          >
            High Risk ({stats.highRisk})
          </Button>
          <Button
            type="button"
            variant={activeTab === "unconfirmed" ? "default" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("unconfirmed")}
            className="text-xs h-7 px-3 font-semibold rounded-lg"
          >
            Unconfirmed ({roster.filter((r) => r.appointment.status !== "Confirmed").length})
          </Button>
          <Button
            type="button"
            variant={activeTab === "confirmed" ? "default" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("confirmed")}
            className="text-xs h-7 px-3 font-semibold rounded-lg text-emerald-600 dark:text-emerald-400"
          >
            Confirmed ({stats.confirmed})
          </Button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search patient, phone, doctor..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 h-9 text-xs"
          />
        </div>
      </div>

      {/* Follow-up Queue Table */}
      <Card className="border border-border/70 shadow-sm overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <div className="py-24 text-center space-y-2">
              <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
              <p className="text-xs text-muted-foreground">Evaluating predictive risk scores and follow-up queue...</p>
            </div>
          ) : filteredRoster.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No Follow-Up Actions Required"
              description="All patient consultations for this criteria have been resolved or confirmed."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-[11px]">
                    <TableHead className="w-14 text-center">Token</TableHead>
                    <TableHead>Predictive No-Show Risk</TableHead>
                    <TableHead>Patient & Phone</TableHead>
                    <TableHead>Doctor & Specialty</TableHead>
                    <TableHead>Date & Window</TableHead>
                    <TableHead>Reminder Status</TableHead>
                    <TableHead>Call Outcome</TableHead>
                    <TableHead className="text-right">Receptionist Outreach</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRoster.map((item) => {
                    const appt = item.appointment;
                    const pred = item.prediction;
                    const phone = appt.patientId?.userId?.phone || "Not recorded";
                    const isUpdating = updatingId === appt._id;

                    const scorePercentage = Math.round((pred.riskScore || 0) * 100);

                    return (
                      <TableRow key={appt._id} className="hover:bg-muted/30 transition-colors">
                        <TableCell className="text-center font-bold">
                          <span className="inline-block px-2 py-0.5 rounded-lg bg-muted text-foreground text-xs font-black">
                            #{appt.queuePosition || 1}
                          </span>
                        </TableCell>

                        {/* Predictive Risk Score */}
                        <TableCell>
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              {pred.riskTier === "High" ? (
                                <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 font-bold text-[10px] gap-1">
                                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-ping" />
                                  {scorePercentage}% High Risk
                                </Badge>
                              ) : pred.riskTier === "Medium" ? (
                                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 font-bold text-[10px]">
                                  {scorePercentage}% Medium
                                </Badge>
                              ) : (
                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-bold text-[10px]">
                                  {scorePercentage}% Low Risk
                                </Badge>
                              )}
                            </div>
                            <span className="text-[10px] text-muted-foreground block font-mono">
                              Lead: {item.leadTimeDays}d • Prior No-Show: {item.pastNoShowCount}
                            </span>
                          </div>
                        </TableCell>

                        {/* Patient info */}
                        <TableCell>
                          <div className="font-bold text-xs text-foreground">
                            {appt.patientId?.userId?.name || "Patient"}
                          </div>
                          <a
                            href={`tel:${phone}`}
                            className="text-xs text-primary font-semibold hover:underline flex items-center gap-1 mt-0.5"
                          >
                            <Phone className="h-3 w-3" />
                            {phone}
                          </a>
                        </TableCell>

                        {/* Doctor */}
                        <TableCell>
                          <div className="font-medium text-xs text-foreground">
                            {appt.doctorId?.userId?.name || "Dr. Specialist"}
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {appt.doctorId?.departmentId?.departmentName || appt.doctorId?.specialization}
                          </span>
                        </TableCell>

                        {/* Date & Window */}
                        <TableCell className="text-xs">
                          <span className="font-semibold text-foreground block">
                            {formatDate(appt.appointmentDate)}
                          </span>
                          <span className="text-muted-foreground text-[11px]">
                            {formatTimeWindow(appt.estimatedWindowStart)} – {formatTimeWindow(appt.estimatedWindowEnd)}
                          </span>
                        </TableCell>

                        {/* Reminder Dispatched */}
                        <TableCell>
                          {pred.remindersDispatched && pred.remindersDispatched.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {pred.remindersDispatched.map((r, idx) => (
                                <Badge key={idx} variant="outline" className="text-[9px] bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30">
                                  {r.stage}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted-foreground italic">
                              Pending batch scan
                            </span>
                          )}
                        </TableCell>

                        {/* Status / Call Outcome */}
                        <TableCell>
                          <div className="space-y-0.5">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-semibold ${
                                appt.status === "Confirmed"
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                  : appt.status === "NoResponse"
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                  : appt.status.startsWith("Cancelled")
                                  ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {appt.status}
                            </Badge>
                            {pred.callNotes && (
                              <p className="text-[10px] text-muted-foreground truncate max-w-[140px]" title={pred.callNotes}>
                                📝 {pred.callNotes}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        {/* Action buttons */}
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              disabled={isUpdating}
                              onClick={() => handleQuickOutcome(appt._id, "Confirmed")}
                              className="text-[11px] h-7 px-2 bg-emerald-600 hover:bg-emerald-700 text-white gap-1 font-semibold"
                              title="Patient confirmed attendance on call"
                            >
                              <Check className="h-3 w-3" />
                              Confirm
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isUpdating}
                              onClick={() => handleQuickOutcome(appt._id, "Unreachable")}
                              className="text-[11px] h-7 px-2 text-amber-600 border-amber-300 hover:bg-amber-500/10 gap-1"
                              title="Phone rang, patient did not answer"
                            >
                              <PhoneOff className="h-3 w-3" />
                              No Answer
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isUpdating}
                              onClick={() => openCallModal(item)}
                              className="text-[11px] h-7 px-2 text-primary hover:bg-primary/10 gap-1 font-medium"
                              title="Open call notes dialog"
                            >
                              <MessageSquare className="h-3 w-3" />
                              Notes
                            </Button>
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

      {/* Receptionist Call Notes & Outcome Custom Modal Dialog */}
      <Dialog open={!!callModalItem} onOpenChange={(open) => !open && setCallModalItem(null)}>
        <DialogContent className="sm:max-w-lg border border-border/80 shadow-lg">
          <form onSubmit={handleSaveModalCall}>
            <DialogHeader className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-primary/15 text-primary grid place-items-center">
                  <PhoneCall className="h-4 w-4" />
                </div>
                <DialogTitle className="text-base font-bold">
                  Record Follow-Up Call Outcome
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-muted-foreground">
                Log direct telephone outreach with the patient to update attendance status.
              </DialogDescription>
            </DialogHeader>

            {callModalItem && (
              <div className="space-y-4 py-3 text-xs">
                {/* Patient / Visit Details Card */}
                <div className="p-3 rounded-xl bg-muted/40 border border-border/60 space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Patient:</span>
                    <span className="font-bold text-foreground">
                      {callModalItem.appointment.patientId?.userId?.name || "Patient"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Telephone:</span>
                    <a
                      href={`tel:${callModalItem.appointment.patientId?.userId?.phone}`}
                      className="font-semibold text-primary hover:underline flex items-center gap-1"
                    >
                      <Phone className="h-3 w-3" />
                      {callModalItem.appointment.patientId?.userId?.phone || "Not recorded"}
                    </a>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Consultation Doctor:</span>
                    <span className="font-medium text-foreground">
                      {callModalItem.appointment.doctorId?.userId?.name} (
                      {callModalItem.appointment.doctorId?.departmentId?.departmentName ||
                        callModalItem.appointment.doctorId?.specialization}
                      )
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Calculated Risk:</span>
                    <Badge
                      variant="outline"
                      className={`text-[10px] ${
                        callModalItem.prediction.riskTier === "High"
                          ? "text-rose-600 border-rose-500/30"
                          : "text-emerald-600 border-emerald-500/30"
                      }`}
                    >
                      {Math.round(callModalItem.prediction.riskScore * 100)}% ({callModalItem.prediction.riskTier} Risk)
                    </Badge>
                  </div>
                </div>

                {/* Outcome Radio Selection */}
                <div className="space-y-1.5">
                  <label className="font-bold text-foreground block">
                    Call Outcome Status <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setCallModalOutcome("Confirmed")}
                      className={`p-2.5 rounded-xl border text-center transition-all ${
                        callModalOutcome === "Confirmed"
                          ? "bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-bold shadow-xs"
                          : "border-border hover:bg-muted/40 text-muted-foreground"
                      }`}
                    >
                      <Check className="h-4 w-4 mx-auto mb-1 text-emerald-600" />
                      Confirmed
                    </button>

                    <button
                      type="button"
                      onClick={() => setCallModalOutcome("Unreachable")}
                      className={`p-2.5 rounded-xl border text-center transition-all ${
                        callModalOutcome === "Unreachable"
                          ? "bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300 font-bold shadow-xs"
                          : "border-border hover:bg-muted/40 text-muted-foreground"
                      }`}
                    >
                      <PhoneOff className="h-4 w-4 mx-auto mb-1 text-amber-600" />
                      Unreachable
                    </button>

                    <button
                      type="button"
                      onClick={() => setCallModalOutcome("Cancelled")}
                      className={`p-2.5 rounded-xl border text-center transition-all ${
                        callModalOutcome === "Cancelled"
                          ? "bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300 font-bold shadow-xs"
                          : "border-border hover:bg-muted/40 text-muted-foreground"
                      }`}
                    >
                      <Ban className="h-4 w-4 mx-auto mb-1 text-rose-600" />
                      Cancel Visit
                    </button>
                  </div>
                </div>

                {/* Call Notes */}
                <div className="space-y-1.5">
                  <label className="font-bold text-foreground block">
                    Receptionist Notes & Patient Feedback
                  </label>
                  <Textarea
                    rows={3}
                    placeholder="e.g. Patient confirmed attendance. Inquiring regarding parking access."
                    value={callModalNotes}
                    onChange={(e) => setCallModalNotes(e.target.value)}
                    className="text-xs"
                  />
                </div>
              </div>
            )}

            <DialogFooter className="flex-row sm:justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={savingNotes}
                onClick={() => setCallModalItem(null)}
                className="flex-1 sm:flex-none text-xs h-9"
              >
                Close
              </Button>
              <Button
                type="submit"
                disabled={savingNotes}
                className="flex-1 sm:flex-none text-xs h-9 bg-primary hover:bg-primary/90 text-primary-foreground font-bold gap-1.5 shadow-sm"
              >
                {savingNotes ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Outcome & Sync Roster"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
