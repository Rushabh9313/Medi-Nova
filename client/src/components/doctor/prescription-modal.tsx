import { hospitalDate } from "@/lib/hospital-date";
import {
  Stethoscope,
  Plus,
  Trash2,
  CheckCircle2,
  Loader2,
  Pill,
  FileText,
  Search,
  Sparkles,
  Calendar,
  AlertCircle,
  X,
} from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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

interface MedicineItem {
  name: string;
  form: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

interface LabTestItem {
  testName: string;
  category: string;
  instructions: string;
}

interface MedicineCatalogItem {
  name: string;
  form: string;
  strength: string;
  category: string;
  defaultFreq: string;
  defaultDuration: string;
  instructions: string;
}

interface LabTestCatalogItem {
  name: string;
  category: string;
  description: string;
}

interface PrescriptionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment: {
    _id: string;
    queuePosition?: number;
    symptoms?: string;
    patientId?: {
      _id: string;
      age?: number;
      gender?: string;
      bloodGroup?: string;
      userId?: {
        name: string;
        email?: string;
        phone?: string;
      };
    };
  } | null;
  onPrescriptionSaved: () => void;
}

export function PrescriptionModal({
  open,
  onOpenChange,
  appointment,
  onPrescriptionSaved,
}: PrescriptionModalProps) {
  const [diagnosis, setDiagnosis] = useState("");
  const [advice, setAdvice] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");

  // Medicines list
  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [medQuery, setMedQuery] = useState("");
  const [medSuggestions, setMedSuggestions] = useState<MedicineCatalogItem[]>([]);
  const [searchingMeds, setSearchingMeds] = useState(false);

  // Current new medicine fields
  const [currentMed, setCurrentMed] = useState<MedicineItem>({
    name: "",
    form: "Tablet",
    dosage: "",
    frequency: "1-0-1",
    duration: "5 days",
    instructions: "After meals",
  });

  // Lab Tests list
  const [labTests, setLabTests] = useState<LabTestItem[]>([]);
  const [labQuery, setLabQuery] = useState("");
  const [labSuggestions, setLabSuggestions] = useState<LabTestCatalogItem[]>([]);
  const [searchingLabs, setSearchingLabs] = useState(false);

  const [saving, setSaving] = useState(false);

  // Search medicines autocomplete
  useEffect(() => {
    if (!medQuery.trim()) {
      setMedSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchingMeds(true);
      try {
        const res = await apiRequest<{ success: boolean; data: MedicineCatalogItem[] }>(
          `/api/prescriptions/medicines?q=${encodeURIComponent(medQuery)}&limit=6`
        );
        if (res.success && res.data) {
          setMedSuggestions(res.data);
        }
      } catch {
        // Silently handle
      } finally {
        setSearchingMeds(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [medQuery]);

  // Search lab tests autocomplete
  useEffect(() => {
    if (!labQuery.trim()) {
      setLabSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchingLabs(true);
      try {
        const res = await apiRequest<{ success: boolean; data: LabTestCatalogItem[] }>(
          `/api/prescriptions/lab-tests?q=${encodeURIComponent(labQuery)}&limit=6`
        );
        if (res.success && res.data) {
          setLabSuggestions(res.data);
        }
      } catch {
        // Silently handle
      } finally {
        setSearchingLabs(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [labQuery]);

  const selectMedicineSuggestion = (item: MedicineCatalogItem) => {
    setCurrentMed({
      name: item.name,
      form: item.form,
      dosage: item.strength,
      frequency: item.defaultFreq,
      duration: item.defaultDuration,
      instructions: item.instructions,
    });
    setMedQuery(item.name);
    setMedSuggestions([]);
  };

  const addMedicine = () => {
    if (!currentMed.name.trim()) {
      toast.error("Please enter medicine name.");
      return;
    }
    setMedicines([...medicines, currentMed]);
    setCurrentMed({
      name: "",
      form: "Tablet",
      dosage: "",
      frequency: "1-0-1",
      duration: "5 days",
      instructions: "After meals",
    });
    setMedQuery("");
    setMedSuggestions([]);
  };

  const removeMedicine = (index: number) => {
    setMedicines(medicines.filter((_, i) => i !== index));
  };

  const addLabTestSuggestion = (item: LabTestCatalogItem) => {
    if (labTests.some((t) => t.testName === item.name)) {
      toast.info("Test already added to prescription.");
      return;
    }
    setLabTests([...labTests, { testName: item.name, category: item.category, instructions: "" }]);
    setLabQuery("");
    setLabSuggestions([]);
  };

  const addCustomLabTest = () => {
    if (!labQuery.trim()) return;
    setLabTests([...labTests, { testName: labQuery.trim(), category: "Clinical Lab", instructions: "" }]);
    setLabQuery("");
    setLabSuggestions([]);
  };

  const removeLabTest = (index: number) => {
    setLabTests(labTests.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appointment) return;
    if (!diagnosis.trim()) {
      toast.error("Please specify a clinical diagnosis.");
      return;
    }
    if (medicines.length === 0 && labTests.length === 0) {
      toast.error("Please add at least one prescribed medicine or diagnostic lab test.");
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/api/prescriptions", {
        method: "POST",
        body: {
          appointmentId: appointment._id,
          diagnosis: diagnosis.trim(),
          medicines,
          labTests,
          advice: advice.trim(),
          followUpDate: followUpDate || undefined,
        },
      });

      if (res.success) {
        toast.success("Digital prescription issued! Consultation marked as Completed.");
        onOpenChange(false);
        // Reset form
        setDiagnosis("");
        setAdvice("");
        setMedicines([]);
        setLabTests([]);
        setFollowUpDate("");
        onPrescriptionSaved();
      } else {
        toast.error(res.message || "Failed to save prescription.");
      }
    } catch (err: any) {
      toast.error(err.message || "Server error while saving prescription.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="border-b border-border/50 pb-3">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-lg flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-primary" />
              Write Digital Prescription & Diagnostic Orders
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs">
            Prescriptions are automatically synchronized with the patient's portal and hospital records.
          </DialogDescription>

          {/* Patient Quick Info Strip */}
          {appointment && (
            <div className="mt-2 p-2.5 rounded-lg bg-primary/5 border border-primary/20 flex items-center justify-between text-xs flex-wrap gap-2">
              <div>
                <span className="font-bold text-foreground">
                  {appointment.patientId?.userId?.name || "Patient"}
                </span>{" "}
                <span className="text-muted-foreground">
                  ({appointment.patientId?.gender || "Unknown"} &bull; Age {appointment.patientId?.age || "--"} &bull; {appointment.patientId?.bloodGroup || "Blood Group --"})
                </span>
              </div>
              <Badge variant="outline" className="text-[11px] font-semibold">
                Token #{appointment.queuePosition || 1}
              </Badge>
            </div>
          )}
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          {/* Diagnosis */}
          <div>
            <Label htmlFor="diagnosis-input" className="text-xs font-semibold mb-1 block">
              Clinical Diagnosis <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="diagnosis-input"
              placeholder="e.g., Acute Bronchitis, Patellofemoral Knee Sprain, Hypertension Stage 1..."
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              className="h-9 text-xs"
              required
            />
          </div>

          {/* 1. Medicines Section with Autocomplete */}
          <div className="space-y-3 p-3.5 rounded-xl border border-border/60 bg-muted/20">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                <Pill className="h-4 w-4 text-primary" />
                Prescribe Medicines (Live Autocomplete)
              </Label>
              <span className="text-[11px] text-muted-foreground">
                {medicines.length} medicine{medicines.length === 1 ? "" : "s"} added
              </span>
            </div>

            {/* Medicine Search & Input */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Type to search medicine (e.g. Paracetamol, Augmentin, Pantoprazole, Cetirizine...)"
                  value={medQuery}
                  onChange={(e) => {
                    setMedQuery(e.target.value);
                    setCurrentMed({ ...currentMed, name: e.target.value });
                  }}
                  className="pl-8 h-8 text-xs bg-background"
                />
                {searchingMeds && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                )}

                {/* Autocomplete Dropdown */}
                {medSuggestions.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-card border border-border rounded-xl shadow-lg overflow-hidden max-h-48 overflow-y-auto">
                    {medSuggestions.map((item, idx) => (
                      <div
                        key={idx}
                        onClick={() => selectMedicineSuggestion(item)}
                        className="p-2.5 text-xs hover:bg-primary/10 cursor-pointer border-b border-border/30 last:border-0 flex items-center justify-between"
                      >
                        <div>
                          <span className="font-semibold text-foreground">{item.name}</span>{" "}
                          <span className="text-muted-foreground">({item.form} &bull; {item.strength})</span>
                        </div>
                        <Badge variant="outline" className="text-[10px] font-normal">
                          {item.category}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Medicine dosage / frequency / duration / food row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <div>
                  <Label className="text-[10px] text-muted-foreground">Form</Label>
                  <Select
                    value={currentMed.form}
                    onValueChange={(val) => setCurrentMed({ ...currentMed, form: val })}
                  >
                    <SelectTrigger className="w-full h-7 px-2 text-[11px] rounded">
                      <SelectValue placeholder="Form" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Tablet" className="text-xs">Tablet</SelectItem>
                      <SelectItem value="Capsule" className="text-xs">Capsule</SelectItem>
                      <SelectItem value="Syrup" className="text-xs">Syrup</SelectItem>
                      <SelectItem value="Inhaler" className="text-xs">Inhaler</SelectItem>
                      <SelectItem value="Ointment" className="text-xs">Ointment / Cream</SelectItem>
                      <SelectItem value="Injection" className="text-xs">Injection</SelectItem>
                      <SelectItem value="Drops" className="text-xs">Eye/Ear Drops</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px] text-muted-foreground">Dosage / Strength</Label>
                  <Input
                    placeholder="e.g. 500mg, 10ml"
                    value={currentMed.dosage}
                    onChange={(e) => setCurrentMed({ ...currentMed, dosage: e.target.value })}
                    className="h-7 text-[11px]"
                  />
                </div>
                <div>
                  <Label className="text-[10px] text-muted-foreground">Frequency</Label>
                  <Input
                    placeholder="1-0-1, 1-1-1, BD"
                    value={currentMed.frequency}
                    onChange={(e) => setCurrentMed({ ...currentMed, frequency: e.target.value })}
                    className="h-7 text-[11px]"
                  />
                </div>
                <div>
                  <Label className="text-[10px] text-muted-foreground">Duration</Label>
                  <Input
                    placeholder="3 days, 5 days"
                    value={currentMed.duration}
                    onChange={(e) => setCurrentMed({ ...currentMed, duration: e.target.value })}
                    className="h-7 text-[11px]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex-1">
                  <Input
                    placeholder="Instructions (e.g. After meals, Before breakfast, At bedtime)"
                    value={currentMed.instructions}
                    onChange={(e) => setCurrentMed({ ...currentMed, instructions: e.target.value })}
                    className="h-7 text-[11px]"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={addMedicine}
                  disabled={!currentMed.name.trim()}
                  className="h-7 text-xs gap-1 font-medium shrink-0"
                >
                  <Plus className="h-3 w-3" />
                  Add Medicine
                </Button>
              </div>
            </div>

            {/* Added Medicines Table */}
            {medicines.length > 0 && (
              <div className="space-y-1.5 pt-2">
                {medicines.map((m, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-lg bg-card border border-border/50 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-foreground truncate">
                        {idx + 1}. {m.name} ({m.form} {m.dosage ? `• ${m.dosage}` : ""})
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Schedule: <span className="font-medium text-foreground">{m.frequency}</span> for{" "}
                        <span className="font-medium text-foreground">{m.duration}</span> &bull; {m.instructions}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeMedicine(idx)}
                      className="text-muted-foreground hover:text-rose-600 p-1 transition-colors"
                      title="Remove medicine"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. Diagnostic Lab Tests & Radiological Reports Section */}
          <div className="space-y-3 p-3.5 rounded-xl border border-border/60 bg-muted/20">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                <FileText className="h-4 w-4 text-primary" />
                Prescribe Diagnostic Tests & Lab Reports
              </Label>
              <span className="text-[11px] text-muted-foreground">
                {labTests.length} test{labTests.length === 1 ? "" : "s"} ordered
              </span>
            </div>

            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search diagnostic test (e.g. CBC, X-Ray Knee, Lipid Profile, MRI Brain, ECG, LFT...)"
                value={labQuery}
                onChange={(e) => setLabQuery(e.target.value)}
                className="pl-8 h-8 text-xs bg-background"
              />
              {searchingLabs && (
                <Loader2 className="h-3.5 w-3.5 animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              )}

              {/* Lab Test Autocomplete Dropdown */}
              {labSuggestions.length > 0 && (
                <div className="absolute z-50 w-full mt-1 bg-card border border-border rounded-xl shadow-lg overflow-hidden max-h-48 overflow-y-auto">
                  {labSuggestions.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => addLabTestSuggestion(item)}
                      className="p-2.5 text-xs hover:bg-primary/10 cursor-pointer border-b border-border/30 last:border-0 flex items-center justify-between"
                    >
                      <div>
                        <span className="font-semibold text-foreground">{item.name}</span>
                        <p className="text-[10px] text-muted-foreground">{item.description}</p>
                      </div>
                      <Badge variant="outline" className="text-[10px] font-normal">
                        {item.category}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* If user types custom test not in dictionary, allow 1-click addition */}
            {labQuery.trim() && labSuggestions.length === 0 && !searchingLabs && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={addCustomLabTest}
                  className="text-xs text-primary gap-1 h-7"
                >
                  <Plus className="h-3 w-3" />
                  Add "{labQuery.trim()}" as custom test
                </Button>
              </div>
            )}

            {/* Added Lab Tests */}
            {labTests.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {labTests.map((t, idx) => (
                  <div
                    key={idx}
                    className="pl-2.5 pr-1.5 py-1 rounded-lg bg-card border border-border/50 text-xs flex items-center gap-1.5 shadow-2xs"
                  >
                    <span className="font-medium text-foreground">{t.testName}</span>
                    <button
                      type="button"
                      onClick={() => removeLabTest(idx)}
                      className="text-muted-foreground hover:text-rose-600 rounded p-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Advice & Follow-up */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="advice-input" className="text-xs font-semibold mb-1 block">
                Doctor's Advice & Care Notes
              </Label>
              <Textarea
                id="advice-input"
                placeholder="e.g. Rest, cold compress, avoid strenuous exercise for 5 days..."
                value={advice}
                onChange={(e) => setAdvice(e.target.value)}
                className="h-16 text-xs resize-none"
              />
            </div>
            <div>
              <Label htmlFor="followup-input" className="text-xs font-semibold mb-1 block">
                Follow-up Date (Optional)
              </Label>
              <DatePicker
                id="followup-input" clearable
                value={followUpDate}
                onChange={(val) => setFollowUpDate(val)}
                minDate={hospitalDate()}
                placeholder="Select follow-up date..."
                className="h-9 text-xs w-full"
              />
              <p className="text-[10px] text-muted-foreground mt-1">
                Patients will see this recommended return date in their portal.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-border/40">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving || !diagnosis.trim() || (medicines.length === 0 && labTests.length === 0)}
              className="text-xs font-semibold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Issuing Digital Prescription...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Save & Issue Prescription
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
