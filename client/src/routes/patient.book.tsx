import { hospitalDate } from "@/lib/hospital-date";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Calendar as CalendarIcon,
  CalendarOff,
  Clock,
  User,
  Stethoscope,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  ShieldAlert,
  ArrowRight,
  Ticket,
  ChevronRight,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

export const Route = createFileRoute("/patient/book")({
  head: () => ({
    meta: [
      { title: "Book Appointment & Dynamic Queue — MediNova" },
      {
        name: "description",
        content: "Select a specialist doctor and date to receive an instant dynamic queue token and arrival window.",
      },
    ],
  }),
  component: Page,
});

interface Department {
  _id: string;
  departmentName: string;
  description?: string;
}

interface Doctor {
  _id: string;
  doctorId: string;
  specialization: string;
  qualification: string;
  experience: number;
  consultationFee: number;
  shiftStart: string;
  shiftEnd: string;
  avgConsultationTime: number;
  userId?: {
    _id: string;
    name: string;
    email: string;
    phone?: string;
  };
  departmentId?: {
    _id: string;
    departmentName: string;
  };
}

interface QueuePreview {
  doctorId: string;
  doctorName: string;
  shiftStart: string;
  shiftEnd: string;
  avgConsultationTime: number;
  currentBookings: number;
  nextQueuePosition: number;
  estimatedWindowStart: string;
  estimatedWindowEnd: string;
  isOnLeave?: boolean;
  leaveReason?: string;
  leaveStartDate?: string;
  leaveEndDate?: string;
  isExtendedLeave?: boolean;
}

interface DoctorLeaveInfo {
  leaves: Array<{
    _id: string;
    startDate: string;
    endDate: string;
    reason: string;
    leaveType: string;
    isExtendedLeave: boolean;
    durationDays: number;
  }>;
  hasExtendedLeave: boolean;
  activeExtendedLeave?: {
    startDate: string;
    endDate: string;
    reason: string;
    durationDays: number;
  } | null;
}

interface BookingSuccessData {
  appointmentId: string;
  queuePosition: number;
  estimatedWindowStart: string;
  estimatedWindowEnd: string;
  doctorName: string;
  departmentName: string;
  date: string;
}

function Page() {
  const navigate = useNavigate();

  // Parse initial query params if present
  const searchParams = useMemo(() => {
    if (typeof window === "undefined") return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);

  const initialDept = searchParams.get("department") || "";
  const initialDoctorId = searchParams.get("doctorId") || "";
  const initialSymptoms = searchParams.get("symptoms") || "";
  const initialUrgency = searchParams.get("urgency") || "Low";

  // Tomorrow as default date (YYYY-MM-DD)
  const defaultDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return hospitalDate(d);
  }, []);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDept, setSelectedDept] = useState<string>(initialDept);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(initialDoctorId);
  const [appointmentDate, setAppointmentDate] = useState<string>(defaultDate);
  const [symptoms, setSymptoms] = useState<string>(initialSymptoms);
  const [aiUrgency] = useState<string>(initialUrgency);

  const [loadingData, setLoadingData] = useState(true);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queuePreview, setQueuePreview] = useState<QueuePreview | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [bookingInProgress, setBookingInProgress] = useState(false);
  const [successData, setSuccessData] = useState<BookingSuccessData | null>(null);
  const [doctorLeaveInfo, setDoctorLeaveInfo] = useState<DoctorLeaveInfo | null>(null);

  // Load Departments and Doctors
  useEffect(() => {
    async function loadInitialData() {
      setLoadingData(true);
      try {
        const [deptsRes, docsRes] = await Promise.all([
          apiRequest<{ success: boolean; data: { departments: Department[] } }>("/api/departments"),
          apiRequest<{ success: boolean; data: Doctor[] }>("/api/doctors"),
        ]);

        if (deptsRes.success && deptsRes.data?.departments) {
          setDepartments(deptsRes.data.departments);
        }
        if (docsRes.success && docsRes.data) {
          setDoctors(docsRes.data);

          // If doctorId was provided in query, verify and select its department
          if (initialDoctorId) {
            const found = docsRes.data.find((d) => d._id === initialDoctorId);
            if (found && found.departmentId?.departmentName) {
              setSelectedDept(found.departmentId.departmentName);
            }
          }
        }
      } catch (err: any) {
        toast.error("Failed to load hospital departments or doctors.");
      } finally {
        setLoadingData(false);
      }
    }
    loadInitialData();
  }, [initialDoctorId]);

  // Filter doctors by selected department
  const filteredDoctors = useMemo(() => {
    if (!selectedDept) return doctors;
    return doctors.filter(
      (d) =>
        d.departmentId?.departmentName?.toLowerCase() === selectedDept.toLowerCase() ||
        d.specialization?.toLowerCase().includes(selectedDept.toLowerCase())
    );
  }, [doctors, selectedDept]);

  // If selected doctor is no longer in filtered list, reset selected doctor
  useEffect(() => {
    if (filteredDoctors.length > 0) {
      if (!selectedDoctorId || !filteredDoctors.some((d) => d._id === selectedDoctorId)) {
        setSelectedDoctorId(filteredDoctors[0]?._id ?? "");
      }
    } else {
      setSelectedDoctorId("");
    }
  }, [filteredDoctors, selectedDoctorId]);

  // Fetch real-time queue preview whenever selected doctor or date changes
  useEffect(() => {
    setQueuePreview(null);
    setPreviewFailed(false);
    if (!selectedDoctorId || !appointmentDate) {
      setQueueLoading(false);
      return;
    }

    let active = true;
    async function fetchQueue() {
      setQueueLoading(true);
      try {
        const res = await apiRequest<{ success: boolean; data: QueuePreview }>(
          `/api/appointments/queue-preview?doctorId=${selectedDoctorId}&date=${appointmentDate}`
        );
        if (active && res.success && res.data) {
          setQueuePreview(res.data);
        }
      } catch {
        if (active) setPreviewFailed(true);
      } finally {
        if (active) setQueueLoading(false);
      }
    }

    fetchQueue();
    return () => {
      active = false;
    };
  }, [selectedDoctorId, appointmentDate, previewAttempt]);

  // Fetch doctor's leave calendar and extended leave notices
  useEffect(() => {
    if (!selectedDoctorId) {
      setDoctorLeaveInfo(null);
      return;
    }

    let isMounted = true;
    async function fetchLeaveCalendar() {
      try {
        const res = await apiRequest<{ success: boolean; data: DoctorLeaveInfo }>(
          `/api/leave/doctor/${selectedDoctorId}/active`
        );
        if (isMounted && res.success && res.data) {
          setDoctorLeaveInfo(res.data);
        }
      } catch (err) {
        if (isMounted) setDoctorLeaveInfo(null);
      }
    }

    fetchLeaveCalendar();
    return () => {
      isMounted = false;
    };
  }, [selectedDoctorId]);

  const selectedDoctorObj = useMemo(() => {
    return doctors.find((d) => d._id === selectedDoctorId);
  }, [doctors, selectedDoctorId]);

  const formatTimeWindow = (isoString?: string) => {
    if (!isoString) return "--:--";
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoctorId) {
      toast.error("Please select a doctor.");
      return;
    }
    if (!appointmentDate) {
      toast.error("Please choose an appointment date.");
      return;
    }

    setBookingInProgress(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        message: string;
        data: {
          appointment: any;
          queuePosition: number;
          estimatedWindowStart: string;
          estimatedWindowEnd: string;
        };
      }>("/api/appointments", {
        method: "POST",
        body: {
          doctorId: selectedDoctorId,
          appointmentDate,
          symptoms: symptoms.trim(),
          aiDepartment: selectedDept || undefined,
          aiPriority: ["Low", "Medium", "High", "Emergency"].includes(aiUrgency) ? aiUrgency : "Low",
          aiRecommendation: initialSymptoms ? "Booked via AI Triage referral" : undefined,
          appointmentType: "Normal",
        },
      });

      if (res.success && res.data) {
        toast.success(res.message);
        setSuccessData({
          appointmentId: res.data.appointment?._id || "",
          queuePosition: res.data.queuePosition,
          estimatedWindowStart: res.data.estimatedWindowStart,
          estimatedWindowEnd: res.data.estimatedWindowEnd,
          doctorName: selectedDoctorObj?.userId?.name || "Medical Specialist",
          departmentName: selectedDept || selectedDoctorObj?.departmentId?.departmentName || "General",
          date: appointmentDate,
        });
      } else {
        toast.error(res.message || "Failed to book appointment.");
      }
    } catch (err: any) {
      toast.error(err.message || "Server error while booking appointment.");
    } finally {
      setBookingInProgress(false);
    }
  };

  if (loadingData) {
    return (
      <div className="flex flex-col items-center justify-center py-24 space-y-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading departments and specialist schedules...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <PageHeader
        title="Book Specialist Consultation"
        description="Select a doctor and date. MediNova calculates your real-time queue position and dynamic arrival window."
      />

      {/* Extended Leave Advance Notice Banner (PRD Section 4.8) */}
      {doctorLeaveInfo?.hasExtendedLeave && doctorLeaveInfo.activeExtendedLeave && (
        <div className="p-4 rounded-xl bg-gradient-to-r from-amber-50 via-orange-50/70 to-amber-50 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-slate-900 border border-amber-300 dark:border-amber-800/60 flex items-start gap-3 shadow-xs">
          <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950 dark:text-amber-200">
            <div className="font-bold text-sm">
              ⚠️ Advance Notice: Extended Leave Scheduled for {selectedDoctorObj?.userId?.name || "this Specialist"}
            </div>
            <p className="mt-1 leading-relaxed">
              Dr. {selectedDoctorObj?.userId?.name || "Specialist"} will be on an extended absence from{" "}
              <strong>{new Date(doctorLeaveInfo.activeExtendedLeave.startDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</strong> to{" "}
              <strong>{new Date(doctorLeaveInfo.activeExtendedLeave.endDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</strong>{" "}
              ({doctorLeaveInfo.activeExtendedLeave.durationDays} days — {doctorLeaveInfo.activeExtendedLeave.reason}).
              Prospective consultations cannot be scheduled during this interval.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleBookAppointment}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Selection Form */}
          <div className="lg:col-span-7 space-y-6">
            <Card className="border border-border/60 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Stethoscope className="h-4 w-4 text-primary" />
                  1. Department & Specialist
                </CardTitle>
                <CardDescription>
                  Filter by medical specialty or pick from our available doctors.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Department Selection */}
                <div>
                  <Label className="text-xs font-semibold mb-1.5 block">Select Department</Label>
                  <Select value={selectedDept || "ALL"} onValueChange={(v) => setSelectedDept(v === "ALL" ? "" : v)}>
                    <SelectTrigger className="w-full h-10 rounded-lg">
                      <SelectValue placeholder="All Departments" />
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      <SelectItem value="ALL">All Departments</SelectItem>
                      {departments.map((dept) => (
                        <SelectItem key={dept._id} value={dept.departmentName}>
                          {dept.departmentName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Doctor Selection */}
                <div>
                  <Label className="text-xs font-semibold mb-1.5 block">Select Doctor</Label>
                  {filteredDoctors.length === 0 ? (
                    <div className="p-4 rounded-lg bg-secondary/40 text-xs text-muted-foreground border border-border/40 text-center">
                      No doctors currently available in {selectedDept}. Please choose another department.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 max-h-[260px] overflow-y-auto pr-1">
                      {filteredDoctors.map((doc) => {
                        const isSelected = doc._id === selectedDoctorId;
                        return (
                          <button
                            key={doc._id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => setSelectedDoctorId(doc._id)}
                            className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-3 text-left ${
                              isSelected
                                ? "border-primary bg-primary/5 ring-1 ring-primary shadow-xs"
                                : "border-border/60 hover:border-primary/40 bg-card hover:bg-card/80"
                            }`}
                          >
                            <span className="min-w-0">
                              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="wrap-anywhere text-sm font-semibold">
                                  {doc.userId?.name || "Dr. Specialist"}
                                </span>
                                {isSelected && (
                                  <span className="rounded-md bg-primary text-primary-foreground text-[10px] px-1.5 font-normal">
                                    Selected
                                  </span>
                                )}
                              </span>
                              <span className="block wrap-anywhere text-xs text-muted-foreground">
                                {doc.specialization} &bull; {doc.qualification}
                              </span>
                              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  Shift: {doc.shiftStart} – {doc.shiftEnd}
                                </span>
                                <span>Fee: ₹{doc.consultationFee}</span>
                              </span>
                            </span>
                            <span
                              className={`h-5 w-5 rounded-full border grid place-items-center shrink-0 ${
                                isSelected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-muted-foreground/40"
                              }`}
                            >
                              {isSelected && <CheckCircle2 className="h-3.5 w-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/60 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <CalendarIcon className="h-4 w-4 text-primary" />
                  2. Date & Symptoms
                </CardTitle>
                <CardDescription>
                  Choose your appointment date and note any symptoms or reasons for the visit.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="date-input" className="text-xs font-semibold mb-1.5 block">
                    Appointment Date
                  </Label>
                  <DatePicker
                    id="date-input"
                    value={appointmentDate}
                    onChange={(val) => setAppointmentDate(val)}
                    minDate={hospitalDate()}
                    placeholder="Select appointment date..."
                    className="w-full text-sm h-10"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Bookings are accepted for today onwards. Same-day arrivals are accommodated based on shift capacity.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <Label htmlFor="symptoms-input" className="text-xs font-semibold">
                      Reason for Visit / Symptoms
                    </Label>
                    {initialSymptoms && (
                      <span className="text-[10px] text-primary flex items-center gap-1 font-medium">
                        <Sparkles className="h-3 w-3" />
                        Prefilled from AI Triage
                      </span>
                    )}
                  </div>
                  <Textarea
                    id="symptoms-input"
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    placeholder="Describe your current discomfort or the purpose of this consultation..."
                    className="min-h-[85px] text-sm resize-y"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Dynamic Queue Window & Confirmation */}
          <div className="lg:col-span-5 space-y-6">
            <Card className="border border-border/60 shadow-sm overflow-hidden">
              <CardHeader className="bg-primary/5 pb-4 border-b border-border/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Ticket className="h-4 w-4 text-primary" />
                    Live Queue Window Estimate
                  </CardTitle>
                  <Badge variant="outline" className="text-[11px] font-normal">
                    AI Dynamic Math
                  </Badge>
                </div>
                <CardDescription className="text-xs">
                  Arrival window computed dynamically based on doctor's shift and current bookings.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5 space-y-5">
                {queueLoading ? (
                  <div className="py-10 text-center space-y-2">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                    <p className="text-xs text-muted-foreground">Calculating next queue token & arrival window...</p>
                  </div>
                ) : queuePreview?.isOnLeave ? (
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-rose-50 to-red-50/60 dark:from-rose-950/40 dark:to-red-950/30 border border-rose-300 dark:border-rose-800/60 text-center space-y-3">
                    <div className="mx-auto h-12 w-12 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white grid place-items-center shadow-md shadow-rose-500/25">
                      <CalendarOff className="h-6 w-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-rose-950 dark:text-rose-100">
                        Doctor Unavailable on Selected Date
                      </h4>
                      <p className="text-xs text-rose-800/90 dark:text-rose-300/90 font-medium mt-1 leading-relaxed">
                        Dr. {queuePreview.doctorName} is on scheduled leave (<em>{queuePreview.leaveReason || "Personal Leave"}</em>).
                        Consultations cannot be scheduled for this day.
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-900 dark:text-rose-200">
                      Please select another date on the left or consult an alternate doctor in this department.
                    </div>
                  </div>
                ) : queuePreview ? (
                  <div className="space-y-4">
                    {/* Token & Window Highlight Box */}
                    <div className="p-4 rounded-xl bg-primary/10 border border-primary/20 text-center space-y-1.5">
                      <p className="text-xs uppercase tracking-wider font-semibold text-primary">
                        Your Estimated Token
                      </p>
                      <div className="text-3xl font-extrabold text-foreground tracking-tight">
                        Token #{queuePreview.nextQueuePosition}
                      </div>
                      <div className="pt-2 border-t border-primary/20 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm font-medium text-foreground">
                        <Clock className="h-4 w-4 text-primary" />
                        <span>Estimated Arrival:</span>
                        <span className="font-bold text-primary">
                          {formatTimeWindow(queuePreview.estimatedWindowStart)} –{" "}
                          {formatTimeWindow(queuePreview.estimatedWindowEnd)}
                        </span>
                      </div>
                    </div>

                    {/* Operational Details List */}
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between py-1.5 border-b border-border/40">
                        <span className="text-muted-foreground">Specialist:</span>
                        <span className="font-medium text-foreground">{queuePreview.doctorName}</span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-border/40">
                        <span className="text-muted-foreground">Doctor's Shift:</span>
                        <span className="font-medium text-foreground">
                          {queuePreview.shiftStart} – {queuePreview.shiftEnd}
                        </span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-border/40">
                        <span className="text-muted-foreground">Prior Patients in Queue:</span>
                        <span className="font-medium text-foreground">
                          {queuePreview.currentBookings} patient{queuePreview.currentBookings === 1 ? "" : "s"}
                        </span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-border/40">
                        <span className="text-muted-foreground">Avg Duration / Patient:</span>
                        <span className="font-medium text-foreground">
                          ~{queuePreview.avgConsultationTime} minutes
                        </span>
                      </div>
                      <div className="flex justify-between py-1.5">
                        <span className="text-muted-foreground">Consultation Fee:</span>
                        <span className="font-semibold text-foreground">
                          ₹{selectedDoctorObj?.consultationFee || 500}
                        </span>
                      </div>
                    </div>

                    {/* Dynamic Queue Info Alert */}
                    <div className="p-3 rounded-lg bg-muted/40 text-[11px] text-muted-foreground border border-border/40 leading-relaxed flex items-start gap-2">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-primary mt-0.5" />
                      <p>
                        <strong>Dynamic Arrival Policy:</strong> No rigid slot booking. Arrival windows dynamically adapt
                        if previous consultations take longer, ensuring comfortable waiting times.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    {previewFailed ? <div role="alert" className="space-y-2">
                      <p>Could not load this doctor's queue for the selected date.</p>
                      <Button type="button" variant="outline" size="sm" onClick={() => setPreviewAttempt(n => n + 1)}>Retry queue preview</Button>
                    </div> : "Select a specialist and appointment date to preview your queue token."}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={
                    bookingInProgress ||
                    !selectedDoctorId ||
                    !appointmentDate ||
                    queueLoading ||
                    !queuePreview ||
                    !!queuePreview?.isOnLeave
                  }
                  className={`h-auto min-h-11 w-full whitespace-normal py-2 text-sm font-semibold gap-2 shadow-sm ${
                    queuePreview?.isOnLeave ? "opacity-60 cursor-not-allowed bg-rose-600 hover:bg-rose-600 text-white" : ""
                  }`}
                >
                  {bookingInProgress ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Securing Queue Token...
                    </>
                  ) : queuePreview?.isOnLeave ? (
                    <>
                      <CalendarOff className="h-4 w-4" />
                      Specialist on Leave — Select Another Date
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Confirm Booking & Get Token #{queuePreview?.nextQueuePosition || ""}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </form>

      {/* Booking Confirmation Dialog */}
      <Dialog open={!!successData} onOpenChange={() => setSuccessData(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="text-center sm:text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/10 text-emerald-600 grid place-items-center mb-2">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <DialogTitle className="text-xl">Appointment Confirmed!</DialogTitle>
            <DialogDescription className="text-xs">
              Your consultation has been booked and added to the hospital's live OPD queue.
            </DialogDescription>
          </DialogHeader>

          {successData && (
            <div className="space-y-4 my-2">
              <div className="p-4 rounded-xl bg-primary/10 border border-primary/20 text-center space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Official Queue Token
                </span>
                <div className="text-4xl font-black text-foreground">
                  Token #{successData.queuePosition}
                </div>
                <div className="text-sm font-medium text-foreground pt-1">
                  Estimated Arrival:{" "}
                  <span className="font-bold text-primary">
                    {formatTimeWindow(successData.estimatedWindowStart)} –{" "}
                    {formatTimeWindow(successData.estimatedWindowEnd)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs bg-muted/30 p-3 rounded-lg border border-border/40">
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground">Specialist:</span>
                  <span className="font-medium text-foreground">{successData.doctorName}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground">Department:</span>
                  <span className="font-medium text-foreground">{successData.departmentName}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground">Date:</span>
                  <span className="font-medium text-foreground">{successData.date}</span>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setSuccessData(null);
                setSymptoms("");
              }}
              className="w-full sm:w-auto text-xs"
            >
              Book Another
            </Button>
            <Button
              onClick={() => navigate({ to: "/patient/appointments" as any })}
              className="w-full sm:w-auto text-xs gap-1.5 font-semibold"
            >
              View My Appointments
              <ChevronRight className="h-4 w-4" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
