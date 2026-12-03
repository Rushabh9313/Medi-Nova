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
  Search,
  UserCheck,
  Building2,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { apiRequest } from "@/lib/api";

export const Route = createFileRoute("/admin/leave")({
  head: () => ({
    meta: [
      { title: "Doctor Leave Management — MediNova Admin" },
      { name: "description", content: "Hospital-wide doctor leave administration, patient impact previews, and coverage planning." },
      { property: "og:title", content: "Doctor Leave Management — MediNova Admin" },
      { property: "og:description", content: "Hospital-wide doctor leave administration, patient impact previews, and coverage planning." },
    ],
  }),
  component: AdminLeavePage,
});

interface DoctorOption {
  _id: string;
  doctorId: string;
  userId?: {
    name: string;
    email: string;
    phone: string;
  };
  departmentId?: {
    _id: string;
    departmentName: string;
  };
  specialization: string;
}

interface LeaveRecord {
  _id: string;
  doctorId?: {
    _id: string;
    doctorId: string;
    userId?: { name: string; email: string; phone: string };
    departmentId?: { departmentName: string };
    specialization: string;
  };
  startDate: string;
  endDate: string;
  reason: string;
  leaveType: "SingleDay" | "MultiDay" | "Extended";
  isExtendedLeave: boolean;
  status: "Active" | "Cancelled";
  affectedCount: number;
  appliedByRole: string;
  appliedByUserId?: { name: string; role: string };
  createdAt: string;
}

interface ImpactPreview {
  durationDays: number;
  isExtendedLeave: boolean;
  leaveType: string;
  hasCollision: boolean;
  affectedCount: number;
  affectedAppointments: Array<{
    _id: string;
    date: string;
    patientName: string;
    ticketNumber?: string;
  }>;
}

function AdminLeavePage() {
  const tomorrowStr = hospitalDate(new Date(Date.now() + 86400000));

  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");
  const [startDate, setStartDate] = useState(tomorrowStr);
  const [endDate, setEndDate] = useState(tomorrowStr);
  const [reason, setReason] = useState("Personal Leave");

  const [impact, setImpact] = useState<ImpactPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [leaves, setLeaves] = useState<LeaveRecord[]>([]);
  const [loadingLeaves, setLoadingLeaves] = useState(false);
  const [searchFilter, setSearchFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Active" | "Cancelled">("All");

  const [leaveToRevoke, setLeaveToRevoke] = useState<LeaveRecord | null>(null);
  const [revoking, setRevoking] = useState(false);

  // Fetch doctors list for dropdown
  useEffect(() => {
    const fetchDoctors = async () => {
      try {
        const res = await apiRequest<{ success: boolean; data: DoctorOption[] }>("/api/doctors");
        if (res.success && Array.isArray(res.data)) {
          setDoctors(res.data);
          if (res.data.length > 0 && !selectedDoctorId) {
            setSelectedDoctorId(res.data[0]?._id ?? "");
          }
        }
      } catch (err) {
        console.error("Error fetching doctors:", err);
      }
    };
    fetchDoctors();
  }, []);

  // Fetch all leaves hospital-wide
  const fetchLeaves = async () => {
    setLoadingLeaves(true);
    try {
      const res = await apiRequest<{ success: boolean; data: LeaveRecord[] }>("/api/leave/all");
      if (res.success && Array.isArray(res.data)) {
        setLeaves(res.data);
      }
    } catch (err: any) {
      console.error("Error fetching hospital leaves:", err);
    } finally {
      setLoadingLeaves(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, []);

  // Fetch impact preview whenever doctor or dates change
  useEffect(() => {
    if (!selectedDoctorId || !startDate) return;

    let isMounted = true;
    setPreviewLoading(true);

    const checkImpact = async () => {
      try {
        const res = await apiRequest<{ success: boolean; data: ImpactPreview }>("/api/leave/preview-impact", {
          method: "POST",
          body: {
            doctorId: selectedDoctorId,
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
  }, [selectedDoctorId, startDate, endDate]);

  // Apply leave on behalf of doctor
  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoctorId || !startDate) return;

    setSubmitting(true);
    setMessage(null);

    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/api/leave/apply", {
        method: "POST",
        body: {
          doctorId: selectedDoctorId,
          startDate,
          endDate: endDate || startDate,
          reason,
        },
      });

      if (res.success) {
        setMessage({
          type: "success",
          text: res.message || "Doctor leave successfully registered! Affected patients notified.",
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

  // Revoke leave handler via UI modal
  const handleConfirmRevoke = async () => {
    if (!leaveToRevoke) return;

    setRevoking(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/api/leave/${leaveToRevoke._id}/cancel`, {
        method: "PATCH",
      });

      if (res.success) {
        setMessage({ type: "success", text: "Doctor leave revoked successfully. Specialist schedule restored." });
        setLeaveToRevoke(null);
        fetchLeaves();
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "Failed to revoke leave." });
    } finally {
      setRevoking(false);
    }
  };

  // Filter leaves
  const filteredLeaves = leaves.filter((l) => {
    const docName = l.doctorId?.userId?.name || "";
    const deptName = l.doctorId?.departmentId?.departmentName || "";
    const rsn = l.reason || "";
    const matchesSearch =
      docName.toLowerCase().includes(searchFilter.toLowerCase()) ||
      deptName.toLowerCase().includes(searchFilter.toLowerCase()) ||
      rsn.toLowerCase().includes(searchFilter.toLowerCase());

    const matchesStatus = statusFilter === "All" || l.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const activeLeavesCount = leaves.filter((l) => l.status === "Active").length;
  const extendedLeavesCount = leaves.filter((l) => l.status === "Active" && l.isExtendedLeave).length;
  const totalImpactedPatients = leaves.reduce((acc, curr) => acc + (curr.affectedCount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="Doctor Leave Management"
          description="Hospital-wide administrative controls for doctor leaves, automated patient impact handling, and blackout calendars."
        />
        <Button
          size="sm"
          variant="outline"
          onClick={fetchLeaves}
          disabled={loadingLeaves}
          className="text-xs h-9 gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingLeaves ? "animate-spin" : ""}`} />
          Refresh Roster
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
            Active Hospital Leaves
          </div>
          <div className="text-2xl font-black tracking-tight">{activeLeavesCount}</div>
          <p className="text-[11px] text-muted-foreground">Doctors currently on scheduled absence</p>
        </Card>

        <Card className="p-4 border border-border/60 shadow-2xs space-y-1">
          <div className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-amber-500" />
            Extended Leaves (≥7 Days)
          </div>
          <div className="text-2xl font-black tracking-tight text-amber-600">
            {extendedLeavesCount}
          </div>
          <p className="text-[11px] text-muted-foreground">With active public booking advance notices</p>
        </Card>

        <Card className="p-4 border border-border/60 shadow-2xs space-y-1">
          <div className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <Users className="h-4 w-4 text-emerald-600" />
            Total Patients Rescheduled
          </div>
          <div className="text-2xl font-black tracking-tight text-foreground">
            {totalImpactedPatients}
          </div>
          <p className="text-[11px] text-muted-foreground">Gracefully handled through automated notifications</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Record Leave Form Column */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="p-5 border border-border/60 shadow-xs space-y-4">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <Plus className="h-4 w-4 text-primary" />
                Record Doctor Leave
              </h3>
              <p className="text-xs text-muted-foreground">
                Apply leave for a specialist (e.g. sick leave or planned absence).
              </p>
            </div>

            <form onSubmit={handleApplyLeave} className="space-y-4">
              {/* Doctor Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold">Select Specialist Doctor</label>
                <Select value={selectedDoctorId} onValueChange={setSelectedDoctorId}>
                  <SelectTrigger className="w-full text-xs h-9">
                    <SelectValue placeholder="Select specialist doctor..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    {doctors.map((d) => (
                      <SelectItem key={d._id} value={d._id} className="text-xs">
                        {d.userId?.name || "Specialist"} — {d.departmentId?.departmentName || d.specialization} ({d.doctorId})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Date Pickers */}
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
                  placeholder="e.g. Sick Leave, Clinical Conference, Annual Vacation"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="text-xs h-9"
                />
              </div>

              {/* Impact Preview */}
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
                      Duration: {impact.durationDays} Day(s)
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
                        <strong>Extended Leave Policy:</strong> An advance booking notice will appear on the patient booking page for this doctor.
                      </span>
                    </div>
                  )}

                  {impact.affectedCount > 0 ? (
                    <div>
                      <p className="font-semibold text-amber-800 dark:text-amber-300">
                        ⚠️ <strong>{impact.affectedCount} booked patient(s)</strong> will be cancelled and notified immediately.
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                      ✓ No patients currently scheduled on these dates. Safe to record.
                    </p>
                  )}
                </div>
              )}

              <Button
                type="submit"
                disabled={submitting || previewLoading || impact?.hasCollision}
                className="w-full text-xs h-9 bg-primary hover:bg-primary/90 font-bold"
              >
                {submitting ? "Submitting Leave..." : "Confirm & Apply Doctor Leave"}
              </Button>
            </form>
          </Card>
        </div>

        {/* Hospital Leaves Roster Column */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="p-5 border border-border/60 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  Hospital Specialist Leaves Roster
                </h3>
                <p className="text-xs text-muted-foreground">
                  View and manage all active, upcoming, and past doctor leaves across departments.
                </p>
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-lg">
                {(["All", "Active", "Cancelled"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`text-[11px] px-2.5 py-1 rounded-md font-semibold transition-colors ${
                      statusFilter === s
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by doctor name, department, or reason..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="pl-8 h-9 text-xs"
              />
            </div>

            {loadingLeaves ? (
              <div className="py-12 text-center text-muted-foreground text-xs flex items-center justify-center gap-2">
                <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                Loading leaves roster...
              </div>
            ) : filteredLeaves.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground text-xs border border-dashed rounded-xl space-y-2">
                <CalendarOff className="h-8 w-8 mx-auto text-muted-foreground/50" />
                <p className="font-medium">No doctor leaves found</p>
                <p className="text-[11px] text-muted-foreground/80">
                  {searchFilter ? "Try adjusting your search criteria." : "All specialists are currently on regular clinical duty."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredLeaves.map((l) => {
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
                            {l.doctorId?.userId?.name || "Specialist Doctor"}
                          </span>
                          <Badge variant="outline" className="text-[10px] font-semibold">
                            {l.doctorId?.departmentId?.departmentName || l.doctorId?.specialization || "General"}
                          </Badge>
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

                        <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-foreground">
                            {isSameDay ? s : `${s} → ${e}`}
                          </span>
                          <span>•</span>
                          <span>Reason: {l.reason || "Personal Leave"}</span>
                        </div>

                        {l.affectedCount > 0 && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {l.affectedCount} patient(s) notified & cancelled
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
              Revoke Scheduled Doctor Leave?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              This action will reactivate the specialist's schedule for patient appointments.
            </DialogDescription>
          </DialogHeader>

          {leaveToRevoke && (
            <div className="space-y-3 py-2 text-xs">
              <div className="p-3.5 rounded-xl bg-muted/40 border border-border/60 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Specialist:</span>
                  <span className="font-bold text-foreground">
                    {leaveToRevoke.doctorId?.userId?.name || "Specialist Doctor"}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Department:</span>
                  <Badge variant="outline" className="text-[10px]">
                    {leaveToRevoke.doctorId?.departmentId?.departmentName || leaveToRevoke.doctorId?.specialization || "General"}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Leave Interval:</span>
                  <span className="font-semibold text-foreground">
                    {new Date(leaveToRevoke.startDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    {" → "}
                    {new Date(leaveToRevoke.endDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Reason:</span>
                  <span className="font-medium text-foreground">{leaveToRevoke.reason || "Personal Leave"}</span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2">
                <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  <strong>Notice:</strong> Reactivating this period will unblock booking for prospective patients. Any patient consultations that were already cancelled will remain in their recorded status with prior notifications sent.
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
