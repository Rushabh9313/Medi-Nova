import { useState, useEffect } from "react";
import {
  AlertTriangle,
  UserPlus,
  Users,
  Clock,
  Ticket,
  CheckCircle2,
  Search,
  Stethoscope,
  Phone,
  Flame,
  ArrowRight,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import {hospitalDate} from "@/lib/hospital-date";
import { apiRequest } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface DoctorOption {
  _id: string;
  specialization: string;
  shiftStart: string;
  shiftEnd: string;
  avgConsultationTime: number;
  consultationFee: number;
  userId?: {
    name: string;
  };
  departmentId?: {
    departmentName: string;
  };
}

interface ExistingPatient {
  patientId: string;
  name: string;
  phone: string;
  age?: number;
  gender?: string;
  bloodGroup?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  defaultDoctorId?: string;
  defaultType?: "Walkin" | "Emergency";
}

export function WalkinEmergencyModal({
  open,
  onOpenChange,
  onSuccess,
  defaultDoctorId,
  defaultType = "Walkin",
}: Props) {
  const [appointmentType, setAppointmentType] = useState<"Walkin" | "Emergency">(defaultType);
  const [patientMode, setPatientMode] = useState<"new" | "existing">("new");

  // Patient details
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [patientAge, setPatientAge] = useState("32");
  const [patientGender, setPatientGender] = useState("Male");

  // Existing patient search
  const [patientSearch, setPatientSearch] = useState("");
  const [searchResults, setSearchResults] = useState<ExistingPatient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<ExistingPatient | null>(null);

  // Doctors
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState(defaultDoctorId || "");

  // Symptoms & complaint
  const [symptoms, setSymptoms] = useState("");
  const [loading, setLoading] = useState(false);
  const [bookedResult, setBookedResult] = useState<any | null>(null);

  // Reset or initialize when modal opens
  useEffect(() => {
    if (open) {
      setAppointmentType(defaultType);
      if (defaultDoctorId) setSelectedDoctorId(defaultDoctorId);
      setBookedResult(null);
      fetchDoctors();
    }
  }, [open, defaultDoctorId, defaultType]);

  const fetchDoctors = async () => {
    try {
      const res = await apiRequest<{ success: boolean; data: DoctorOption[] }>("/api/doctors?availableOn="+hospitalDate());
      if (res.success && res.data) {
        setDoctors(res.data);
        if (!res.data.some(d=>d._id===selectedDoctorId)) {
          setSelectedDoctorId(res.data[0]?._id ?? "");
        }
      }
    } catch (err) {
      console.error("Failed to load doctors:", err);
    }
  };

  // Live search for existing patients
  useEffect(() => {
    if (patientMode !== "existing" || patientSearch.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<{ success: boolean; data: ExistingPatient[] }>(
          `/api/appointments/patients/search?q=${encodeURIComponent(patientSearch.trim())}`
        );
        if (res.success && res.data) {
          setSearchResults(res.data);
        }
      } catch (err) {
        console.error("Error searching patients:", err);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [patientSearch, patientMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedDoctorId) {
      toast.error("Please select a doctor");
      return;
    }

    if (patientMode === "new") {
      if (!patientName.trim()) {
        toast.error("Please enter patient name");
        return;
      }
      if (!patientPhone.trim()) {
        toast.error("Please enter phone number");
        return;
      }
    } else {
      if (!selectedPatient) {
        toast.error("Please search and select an existing patient");
        return;
      }
    }

    setLoading(true);
    try {
      const payload = {
        doctorId: selectedDoctorId,
        appointmentDate: hospitalDate(),
        appointmentType,
        symptoms:
          symptoms.trim() ||
          (appointmentType === "Emergency"
            ? "Urgent Emergency OPD Intake"
            : "Walk-in OPD Consultation"),
        patientMode,
        patientId: patientMode === "existing" ? selectedPatient?.patientId : undefined,
        patientName: patientMode === "new" ? patientName.trim() : selectedPatient?.name,
        patientPhone: patientMode === "new" ? patientPhone.trim() : selectedPatient?.phone,
        patientAge: patientMode === "new" ? parseInt(patientAge, 10) || 30 : selectedPatient?.age,
        patientGender: patientMode === "new" ? patientGender : selectedPatient?.gender,
      };

      const res = await apiRequest<{ success: boolean; message: string; data: any }>(
        "/api/appointments/walkin",
        {
          method: "POST",
          body: payload,
        }
      );

      if (res.success && res.data) {
        setBookedResult(res.data);
        toast.success(res.message);
        onSuccess();
      } else {
        toast.error(res.message || "Failed to process walk-in intake");
      }
    } catch (err: any) {
      toast.error(err.message || "Server error processing intake");
    } finally {
      setLoading(false);
    }
  };

  const selectedDoctor = doctors.find((d) => d._id === selectedDoctorId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl grid-cols-1 bg-slate-950 border-slate-800 text-slate-100 p-4 sm:p-6">
        <DialogHeader className="pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            {appointmentType === "Emergency" ? (
              <div className="p-2 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30 animate-pulse">
                <AlertTriangle className="h-5 w-5" />
              </div>
            ) : (
              <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                <Ticket className="h-5 w-5" />
              </div>
            )}
            <div>
              <DialogTitle className="text-xl font-bold tracking-tight text-white">
                {appointmentType === "Emergency"
                  ? "Urgent Emergency OPD Intake"
                  : "Walk-in Patient Token Issuance"}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                {appointmentType === "Emergency"
                  ? "Inserts patient at the front of active queue with live window recalculation"
                  : "Generates official OPD queue token appended after booked appointments"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {bookedResult ? (
          /* Confirmation Slip */
          <div className="py-6 space-y-6">
            <div
              className={`p-6 rounded-2xl border text-center ${
                bookedResult.appointmentType === "Emergency"
                  ? "bg-rose-950 border-rose-400"
                  : "bg-emerald-950 border-emerald-400"
              }`}
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-3 bg-white/10">
                {bookedResult.appointmentType === "Emergency" ? (
                  <>
                    <Flame className="h-3.5 w-3.5 text-red-400" />
                    <span className="text-red-400">EMERGENCY PRIORITY TOKEN</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-400">OFFICIAL WALK-IN TOKEN</span>
                  </>
                )}
              </div>

              <div className="wrap-anywhere text-3xl sm:text-5xl font-extrabold tracking-tight text-white mb-2">
                Token #{bookedResult.queuePosition}
              </div>

              <div className="text-sm font-mono text-slate-300">
                Ticket:{" "}
                <span className="font-bold text-white">
                  {bookedResult.walkinTicketNumber || `TKN-${bookedResult.queuePosition}`}
                </span>
              </div>

              <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 gap-4 text-left text-xs">
                <div>
                  <span className="text-slate-400 block">Patient Name:</span>
                  <span className="font-semibold text-white text-sm">
                    {bookedResult.patientId?.userId?.name || patientName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Assigned Specialist:</span>
                  <span className="font-semibold text-white text-sm">
                    {bookedResult.doctorId?.userId?.name || "Medical Specialist"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Estimated Arrival / Intake:</span>
                  <span className="font-semibold text-emerald-400 text-sm">
                    {bookedResult.estimatedWindowStart
                      ? new Date(bookedResult.estimatedWindowStart).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "Immediate"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Status:</span>
                  <span className="font-semibold text-white text-sm">
                    {bookedResult.status} (Desk Confirmed)
                  </span>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:flex sm:justify-end">
              <Button
                variant="outline"
                className="border-slate-600 bg-slate-900 text-white hover:bg-slate-800 hover:text-white"
                onClick={() => {
                  setBookedResult(null);
                  setPatientName("");
                  setPatientPhone("");
                  setSymptoms("");
                  setSelectedPatient(null);
                }}
              >
                Issue Another Token
              </Button>
              <Button
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                onClick={() => onOpenChange(false)}
              >
                Done & Return to Console
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 pt-3">
            {/* Triage Urgency Mode Selector */}
            <div className="grid gap-2 sm:grid-cols-2 p-1 bg-slate-900 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setAppointmentType("Walkin")}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                  appointmentType === "Walkin"
                    ? "bg-slate-800 text-white shadow-sm border border-slate-700"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Ticket className="h-4 w-4 text-emerald-400" />
                Regular Walk-in (End of Line)
              </button>

              <button
                type="button"
                onClick={() => setAppointmentType("Emergency")}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                  appointmentType === "Emergency"
                    ? "bg-red-500/20 text-red-300 shadow-sm border border-red-500/40 animate-pulse"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <ShieldAlert className="h-4 w-4 text-red-400" />
                🚨 Urgent Emergency (Front Priority)
              </button>
            </div>

            {/* Emergency Warning Banner if selected */}
            {appointmentType === "Emergency" && (
              <div className="p-3.5 rounded-xl bg-gradient-to-r from-rose-50 via-red-50 to-amber-50/50 dark:from-rose-950/40 dark:via-red-950/30 dark:to-slate-900 border border-rose-200 dark:border-rose-800/60 flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="text-xs text-rose-950 dark:text-rose-100">
                  <span className="font-bold text-rose-700 dark:text-rose-400">Real-Time Queue Recalculation Notice:</span> This
                  patient will be placed ahead of non-emergency waiting patients. All subsequent
                  booked appointments will automatically receive updated arrival windows with live
                  notifications.
                </div>
              </div>
            )}

            {/* Patient Mode Toggle */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Patient Intake Mode
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPatientMode("new");
                      setSelectedPatient(null);
                    }}
                    className={`text-xs px-2.5 py-1 rounded-md transition-colors ${
                      patientMode === "new"
                        ? "bg-emerald-500/20 text-emerald-300 font-medium border border-emerald-500/30"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    New Walk-in Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => setPatientMode("existing")}
                    className={`text-xs px-2.5 py-1 rounded-md transition-colors ${
                      patientMode === "existing"
                        ? "bg-emerald-500/20 text-emerald-300 font-medium border border-emerald-500/30"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Existing Patient Search
                  </button>
                </div>
              </div>

              {patientMode === "new" ? (
                <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                  <div className="col-span-2 sm:col-span-1 space-y-1.5">
                    <label className="text-xs text-slate-300 font-medium">Patient Full Name *</label>
                    <Input
                      placeholder="e.g. Ramesh Patel"
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      className="bg-slate-900 border-slate-700 text-white text-xs h-9"
                      required
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-1 space-y-1.5">
                    <label className="text-xs text-slate-300 font-medium">Phone Number *</label>
                    <Input
                      placeholder="e.g. 9876543210"
                      value={patientPhone}
                      onChange={(e) => setPatientPhone(e.target.value)}
                      className="bg-slate-900 border-slate-700 text-white text-xs h-9"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-300 font-medium">Age</label>
                    <Input
                      type="number"
                      placeholder="e.g. 35"
                      value={patientAge}
                      onChange={(e) => setPatientAge(e.target.value)}
                      className="bg-slate-900 border-slate-700 text-white text-xs h-9"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-300 font-medium">Gender</label>
                    <Select value={patientGender} onValueChange={setPatientGender}>
                      <SelectTrigger className="w-full bg-slate-900 border-slate-700 text-white text-xs h-9">
                        <SelectValue placeholder="Gender" />
                      </SelectTrigger>
                      <SelectContent className="bg-slate-900 border-slate-700 text-white">
                        <SelectItem value="Male" className="text-xs text-white focus:bg-slate-800 focus:text-white">Male</SelectItem>
                        <SelectItem value="Female" className="text-xs text-white focus:bg-slate-800 focus:text-white">Female</SelectItem>
                        <SelectItem value="Other" className="text-xs text-white focus:bg-slate-800 focus:text-white">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                  <label className="text-xs text-slate-300 font-medium">Search Patient by Name or Phone</label>
                  <div className="relative">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                    <Input
                      placeholder="Type name or phone number..."
                      value={patientSearch}
                      onChange={(e) => setPatientSearch(e.target.value)}
                      className="bg-slate-900 border-slate-700 text-white text-xs pl-9 h-9"
                    />
                  </div>

                  {searchResults.length > 0 && (
                    <div className="border border-slate-800 rounded-lg max-h-36 overflow-y-auto divide-y divide-slate-800/60 mt-2 bg-slate-950">
                      {searchResults.map((p) => (
                        <div
                          key={p.patientId}
                          onClick={() => {
                            setSelectedPatient(p);
                            setSearchResults([]);
                            setPatientSearch(p.name);
                          }}
                          className={`p-2.5 text-xs cursor-pointer flex items-center justify-between transition-colors ${
                            selectedPatient?.patientId === p.patientId
                              ? "bg-emerald-500/20 text-white"
                              : "hover:bg-slate-800 text-slate-300"
                          }`}
                        >
                          <div>
                            <span className="font-semibold text-white">{p.name}</span>
                            <span className="text-slate-400 ml-2 font-mono">{p.phone}</span>
                          </div>
                          <Badge variant="outline" className="text-[10px] border-slate-700">
                            {p.gender || "Patient"} • {p.age || 30}y
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedPatient && (
                    <div className="mt-2 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-xs text-emerald-300">
                      <span>
                        Selected: <strong>{selectedPatient.name}</strong> ({selectedPatient.phone})
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 text-[10px] text-slate-400 hover:text-white"
                        onClick={() => setSelectedPatient(null)}
                      >
                        Change
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Doctor Selection */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Target Specialist & Department
              </label>
              <Select value={selectedDoctorId} onValueChange={(doctorId) => {
                if (doctorId) setSelectedDoctorId(doctorId);
              }}>
                <SelectTrigger className="w-full bg-slate-900 border-slate-700 text-white text-xs h-10 font-medium">
                  <SelectValue placeholder="Select Doctor..." />
                </SelectTrigger>
                <SelectContent className="bg-slate-900 border-slate-700 text-white max-h-60">
                  {doctors.map((d) => (
                    <SelectItem key={d._id} value={d._id} className="text-xs text-white focus:bg-slate-800 focus:text-white">
                      {d.userId?.name || "Dr. Specialist"} — {d.specialization} (Shift: {d.shiftStart || "09:00"} - {d.shiftEnd || "17:00"})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {selectedDoctor && (
                <div className="p-3 rounded-lg bg-slate-900/40 border border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Stethoscope className="h-3.5 w-3.5 text-emerald-400" />
                    Dept: {selectedDoctor.departmentId?.departmentName || selectedDoctor.specialization}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-sky-400" />
                    Avg: {selectedDoctor.avgConsultationTime || 15} mins / patient
                  </span>
                </div>
              )}
            </div>

            {/* Chief Complaint / Symptoms */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Symptoms / Chief Complaint
              </label>
              <Textarea
                placeholder={
                  appointmentType === "Emergency"
                    ? "e.g. Acute chest discomfort, severe dyspnea, compound fracture with bleeding..."
                    : "e.g. Follow-up for persistent backache, general fever for 2 days..."
                }
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                className="bg-slate-900 border-slate-700 text-white text-xs min-h-[70px]"
              />

              {/* Quick prompt chips */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(appointmentType === "Emergency"
                  ? [
                      "Acute Chest Pain & Pressure",
                      "Severe Compound Fracture",
                      "Head Trauma & Vomiting",
                      "Acute Respiratory Distress",
                    ]
                  : [
                      "Fever & Chills",
                      "Joint Pain & Swelling",
                      "Routine OPD Checkup",
                      "Stomach Ache & Gastritis",
                    ]
                ).map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setSymptoms(chip)}
                    className="text-[10px] px-2 py-0.5 rounded-full bg-slate-900 text-slate-400 hover:text-white border border-slate-800 transition-colors"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Footer buttons */}
            <div className="pt-3 border-t border-slate-800 grid gap-3 sm:flex sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="border-slate-800 text-slate-400 hover:bg-slate-900"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>

              <Button
                type="submit"
                disabled={loading}
                className={`font-semibold text-white ${
                  appointmentType === "Emergency"
                    ? "bg-red-600 hover:bg-red-500 shadow-lg shadow-red-950/50"
                    : "bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-950/50"
                }`}
              >
                {loading ? (
                  "Processing Intake..."
                ) : appointmentType === "Emergency" ? (
                  <>
                    <ShieldAlert className="h-4 w-4 mr-1.5" />
                    Issue Emergency Priority Token
                  </>
                ) : (
                  <>
                    <Ticket className="h-4 w-4 mr-1.5" />
                    Generate Walk-in Token
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
