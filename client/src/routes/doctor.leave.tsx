import { hospitalDate } from "@/lib/hospital-date";
import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarOff,
  Calendar,
  Clock,
  AlertTriangle,
  Users,
  CheckCircle2,
  XCircle,
  Plus,
  RefreshCw,
  Info,
  Sparkles,
  ShieldAlert,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { apiRequest } from "@/lib/api";

export const Route = createFileRoute("/doctor/leave")({
  head: () => ({
    meta: [
      { title: "Doctor Leave Management — MediNova" },
      { name: "description", content: "Schedule personal or conference leaves with live patient impact preview." },
      { property: "og:title", content: "Doctor Leave Management — MediNova" },
      { property: "og:description", content: "Schedule personal or conference leaves with live patient impact preview." },
    ],
  }),
  component: DoctorLeavePage,
});

interface AffectedAppointment {
  _id: string;
  date: string;
  symptoms?: string;
  ticketNumber?: string;
  queuePosition?: number;
  status: string;
  patientName: string;
  patientPhone: string;
}

interface ImpactPreview {
  durationDays: number;
  isExtendedLeave: boolean;
  leaveType: string;
  hasCollision: boolean;
  affectedCount: number;
  affectedAppointments: AffectedAppointment[];
}

interface LeaveRecord {
  _id: string;
  startDate: string;
  endDate: string;
  reason: string;
  leaveType: "SingleDay" | "MultiDay" | "Extended";
  isExtendedLeave: boolean;
  status: "Active" | "Cancelled";
  affectedCount: number;
  createdAt: string;
}

function DoctorLeavePage() {
  const tomorrowStr = hospitalDate(new Date(Date.now() + 86400000));
  const [startDate, setStartDate] = useState(tomorrowStr);
  const [endDate, setEndDate] = useState(tomorrowStr);
  const [reason, setReason] = useState("Personal Leave");

  const [impact, setImpact] = useState<ImpactPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [leaves, setLeaves] = useState<LeaveRecord[]>([]);
  const [loadingLeaves, setLoadingLeaves] = useState(false);
  const [showAffectedModal, setShowAffectedModal] = useState(false);

  const [leaveToRevoke, setLeaveToRevoke] = useState<LeaveRecord | null>(null);
  const [revoking, setRevoking] = useState(false);

  // Fetch doctor's existing leaves
  const fetchLeaves = async () => {
    setLoadingLeaves(true);
    try {
      const res = await apiRequest<{ success: boolean; data: LeaveRecord[] }>("/api/leave/my");
      if (res.success && Array.isArray(res.data)) {
        setLeaves(res.data);
      }
    } catch (err: any) {
      console.error("Error fetching leaves:", err);
    } finally {
      setLoadingLeaves(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, []);

  // Fetch live impact preview whenever dates change
  useEffect(() => {
    if (!startDate) return;

    let isMounted = true;
    setPreviewLoading(true);

    const checkImpact = async () => {
      try {
        const res = await apiRequest<{ success: boolean; data: ImpactPreview }>("/api/leave/preview-impact", {
          method: "POST",
          body: {
            startDate,
            endDate: endDate || startDate,
          },
        });

        if (isMounted && res.success && res.data) {
          setImpact(res.data);
        }
      } catch (err) {
        if (isMounted) setImpact(null);
      } finally {
        if (isMounted) setPreviewLoading(false);
      }
    };

    const timer = setTimeout(checkImpact, 300);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [startDate, endDate]);

  // Submit Leave
  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate) return;

    setSubmitting(true);
    setMessage(null);

    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/api/leave/apply", {
        method: "POST",
        body: {
          startDate,
          endDate: endDate || startDate,
          reason,
        },
      });

      if (res.success) {
        setMessage({
          type: "success",
          text: res.message || "Leave successfully scheduled! Affected patients have been notified.",
        });
        fetchLeaves();
      } else {
        setMessage({ type: "error", text: res.message || "Failed to schedule leave." });
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "Server error applying leave." });
    } finally {
      setSubmitting(false);
    }
  };

  // Revoke/Cancel Leave via custom UI modal
  const handleConfirmRevoke = async () => {
    if (!leaveToRevoke) return;

    setRevoking(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/api/leave/${leaveToRevoke._id}/cancel`, {
        method: "PATCH",
      });

      if (res.success) {
        setMessage({ type: "success", text: "Scheduled leave revoked successfully. Your calendar has been restored." });
        setLeaveToRevoke(null);
        fetchLeaves();
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "Failed to revoke leave." });
    } finally {
      setRevoking(false);
    }
  };

  const setQuickRange = (days: number) => {
    const s = new Date();
    s.setDate(s.getDate() + 1);
    const startIso = hospitalDate(s);

    const e = new Date(s);
    e.setDate(e.getDate() + days - 1);
    const endIso = hospitalDate(e);

    setStartDate(startIso);
    setEndDate(endIso);
  };

  const activeLeavesCount = leaves.filter((l) => l.status === "Active").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="Doctor Leave Management"
          description="Schedule personal, conference, or medical leave. Live impact preview calculates affected appointments and manages automated patient notifications."
        />
        <Button
          size="sm"
          variant="outline"
          onClick={fetchLeaves}
          disabled={loadingLeaves}
          className="text-xs h-9 gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingLeaves ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {message && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-sm ${
            message.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200"
              : "bg-red-500/10 border-red-500/30 text-red-800 dark:text-red-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {message.type === "success" ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-red-600 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setMessage(null)}
            className="h-7 text-xs px-2"
          >
            Dismiss
          </Button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 border border-border/60 shadow-2xs space-y-1">
          <div className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <CalendarOff className="h-4 w-4 text-primary" />
            Active Scheduled Leaves
          </div>
          <div className="text-2xl font-black tracking-tight">{activeLeavesCount}</div>
          <p className="text-[11px] text-muted-foreground">Upcoming personal / clinical leaves</p>
        </Card>

        <Card className="p-4 border border-border/60 shadow-2xs space-y-1">
          <div className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <Users className="h-4 w-4 text-amber-500" />
            Auto-Notified Patients
          </div>
          <div className="text-2xl font-black tracking-tight text-amber-600">
            {leaves.reduce((acc, curr) => acc + (curr.affectedCount || 0), 0)}
          </div>
          <p className="text-[11px] text-muted-foreground">Appointments handled gracefully via notifications</p>
        </Card>

        <Card className="p-4 border border-border/60 shadow-2xs space-y-1">
          <div className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-rose-500" />
            Booking Blackout Protection
          </div>
          <div className="text-sm font-semibold text-foreground pt-1 flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
            Real-Time Guard Active
          </div>
          <p className="text-[11px] text-muted-foreground">Prevents patient bookings on scheduled absence</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Column */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="p-5 border border-border/60 shadow-xs space-y-5">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                Schedule New Leave
              </h3>
              <p className="text-xs text-muted-foreground">
                Define the dates of absence. The system previews affected bookings before confirmation.
              </p>
            </div>

            {/* Quick Range Presets */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Quick Presets
              </label>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs h-7 px-2.5"
                  onClick={() => setQuickRange(1)}
                >
                  Tomorrow
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs h-7 px-2.5"
                  onClick={() => setQuickRange(3)}
                >
                  3 Days
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs h-7 px-2.5"
                  onClick={() => setQuickRange(7)}
                >
                  7 Days (Extended)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs h-7 px-2.5"
                  onClick={() => setQuickRange(14)}
                >
                  14 Days
                </Button>
              </div>
            </div>

            <form onSubmit={handleApplyLeave} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Start Date</label>
                  <DatePicker
                    value={startDate}
                    minDate={hospitalDate()}
                    placeholder="Select start date"
                    onChange={(val) => {
                      setStartDate(val);
                      if (endDate < val) {
                        setEndDate(val);
                      }
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">End Date</label>
                  <DatePicker
                    value={endDate}
                    minDate={startDate || hospitalDate()}
                    placeholder="Select end date"
                    onChange={(val) => setEndDate(val)}
                  />
                </div>
              </div>

              {/* Reason */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold">Reason for Absence</label>
                <Input
                  placeholder="e.g. Annual Medical Conference, Personal Leave"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="text-xs h-9"
                />
                <div className="flex flex-wrap gap-1 pt-1">
                  {["Personal Leave", "Medical CME Conference", "Annual Vacation", "Family Emergency"].map(
                    (r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setReason(r)}
                        className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                          reason === r
                            ? "bg-primary/10 border-primary text-primary font-semibold"
                            : "bg-muted/50 border-border text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {r}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Live Impact Preview Card */}
              {impact && (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-2 transition-all ${
                    impact.affectedCount > 0
                      ? "bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-200"
                      : "bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-200"
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1.5">
                      {impact.affectedCount > 0 ? (
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      )}
                      Leave Duration: {impact.durationDays} Day(s)
                    </span>
                    <Badge
                      variant={impact.isExtendedLeave ? "destructive" : "secondary"}
                      className="text-[10px] uppercase font-bold"
                    >
                      {impact.leaveType}
                    </Badge>
                  </div>

                  {impact.isExtendedLeave && (
                    <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-[11px] font-medium flex items-start gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-rose-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Extended Leave Notice (≥7 days):</strong> MediNova will automatically broadcast an advance notice on the patient booking portal so prospective patients are informed in advance.
                      </span>
                    </div>
                  )}

                  {impact.affectedCount > 0 ? (
                    <div>
                      <p className="font-semibold text-amber-800 dark:text-amber-300">
                        ⚠️ <strong>{impact.affectedCount} booked patient consultation(s)</strong> will be impacted.
                      </p>
                      <p className="text-[11px] opacity-90 mt-0.5">
                        These appointments will be automatically marked as <em>CancelledDueToDoctorLeave</em> and each patient will immediately receive an electronic notification with a direct rescheduling link.
                      </p>
                      {impact.affectedAppointments.length > 0 && (
                        <Button
                          type="button"
                          onClick={() => setShowAffectedModal(!showAffectedModal)}
                          variant="outline" size="sm" aria-expanded={showAffectedModal}
                          className="mt-2 h-auto whitespace-normal py-2"
                        >
                          {showAffectedModal ? "Hide affected patient list" : `View ${impact.affectedAppointments.length} affected patient(s)`}
                        </Button>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                      ✓ No scheduled patient appointments currently conflict with this date range. Safe to submit.
                    </p>
                  )}

                  {showAffectedModal && impact.affectedAppointments.length > 0 && (
                    <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto border-t border-amber-500/20 pt-2">
                      {impact.affectedAppointments.map((appt) => (
                        <div
                          key={appt._id}
                          className="p-1.5 rounded bg-background/60 border border-amber-500/20 text-[11px] flex items-center justify-between"
                        >
                          <div>
                            <span className="font-bold text-foreground">{appt.patientName}</span>
                            <span className="text-muted-foreground ml-1.5">({new Date(appt.date).toLocaleDateString()})</span>
                          </div>
                          <Badge variant="outline" className="text-[10px] h-5">
                            {appt.ticketNumber || `Queue #${appt.queuePosition || 1}`}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <Button
                type="submit"
                disabled={submitting || previewLoading || impact?.hasCollision}
                className="w-full text-xs h-9 bg-primary hover:bg-primary/90 font-bold"
              >
                {submitting ? "Applying Leave..." : "Confirm & Submit Leave"}
              </Button>
            </form>
          </Card>
        </div>

        {/* Existing Leaves List Column */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="p-5 border border-border/60 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" />
                  My Scheduled Leaves
                </h3>
                <p className="text-xs text-muted-foreground">
                  History of your scheduled leaves, active blackout windows, and impact records.
                </p>
              </div>
              <Badge variant="secondary" className="text-xs font-bold">
                {leaves.length} Total
              </Badge>
            </div>

            {loadingLeaves ? (
              <div className="py-12 text-center text-muted-foreground text-xs flex items-center justify-center gap-2">
                <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                Loading leaves roster...
              </div>
            ) : leaves.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground text-xs border border-dashed rounded-xl space-y-2">
                <CalendarOff className="h-8 w-8 mx-auto text-muted-foreground/50" />
                <p className="font-medium">No leaves scheduled</p>
                <p className="text-[11px] text-muted-foreground/80">
                  Use the form on the left to mark upcoming leave dates.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {leaves.map((l) => {
                  const s = new Date(l.startDate).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  });
                  const e = new Date(l.endDate).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  });
                  const isSameDay = s === e;
                  const isActive = l.status === "Active";

                  return (
                    <div
                      key={l._id}
                      className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isActive
                          ? "bg-card border-border/80 shadow-2xs"
                          : "bg-muted/30 border-muted opacity-60"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-sm text-foreground">
                            {isSameDay ? s : `${s} → ${e}`}
                          </span>
                          <Badge
                            variant={
                              l.isExtendedLeave
                                ? "destructive"
                                : l.leaveType === "MultiDay"
                                ? "default"
                                : "secondary"
                            }
                            className="text-[10px] font-bold"
                          >
                            {l.leaveType}
                          </Badge>
                          <Badge
                            variant={isActive ? "outline" : "secondary"}
                            className={`text-[10px] ${
                              isActive ? "border-emerald-500/40 text-emerald-600" : ""
                            }`}
                          >
                            {l.status}
                          </Badge>
                        </div>

                        <p className="text-xs text-muted-foreground font-medium">
                          Reason: <span className="text-foreground">{l.reason || "Personal Leave"}</span>
                        </p>

                        {l.affectedCount > 0 && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {l.affectedCount} patient consultation(s) rescheduled & notified
                          </p>
                        )}
                      </div>

                      {isActive && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setLeaveToRevoke(l)}
                          className="text-xs h-8 text-rose-600 hover:bg-rose-500/10 border-rose-300/40 shrink-0 self-start sm:self-auto"
                        >
                          Revoke Leave
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Custom Confirmation Modal for Revoking Leave */}
      <Dialog open={!!leaveToRevoke} onOpenChange={(open) => !open && setLeaveToRevoke(null)}>
        <DialogContent className="sm:max-w-md border border-border/80 shadow-lg">
          <DialogHeader className="text-center sm:text-center space-y-2">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 grid place-items-center">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <DialogTitle className="text-lg font-bold text-foreground">
              Revoke Scheduled Absence?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              This action will reactivate your schedule for patient consultations.
            </DialogDescription>
          </DialogHeader>

          {leaveToRevoke && (
            <div className="space-y-3 py-2 text-xs">
              <div className="p-3.5 rounded-xl bg-muted/40 border border-border/60 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Leave Interval:</span>
                  <span className="font-semibold text-foreground">
                    {new Date(leaveToRevoke.startDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    {" → "}
                    {new Date(leaveToRevoke.endDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Type:</span>
                  <Badge variant={leaveToRevoke.isExtendedLeave ? "destructive" : "secondary"} className="text-[10px]">
                    {leaveToRevoke.leaveType}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Reason:</span>
                  <span className="font-medium text-foreground">{leaveToRevoke.reason || "Personal Leave"}</span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2">
                <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  <strong>Notice:</strong> Your calendar will immediately reopen for patient bookings during this window. Patients whose consultations were already cancelled have been notified.
                </p>
              </div>
            </div>
          )}

          <DialogFooter className="flex-row sm:justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={revoking}
              onClick={() => setLeaveToRevoke(null)}
              className="flex-1 sm:flex-none text-xs h-9"
            >
              Keep Leave Active
            </Button>
            <Button
              type="button"
              disabled={revoking}
              onClick={handleConfirmRevoke}
              className="flex-1 sm:flex-none text-xs h-9 bg-rose-600 hover:bg-rose-700 text-white font-bold gap-1.5 shadow-sm"
            >
              {revoking ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  Revoking...
                </>
              ) : (
                "Yes, Revoke Leave"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
