import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  HeartPulse,
  Info,
  Loader2,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  User,
  ArrowRight,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/patient/triage")({
  head: () => ({
    meta: [
      { title: "AI Symptom Triage — MediNova" },
      {
        name: "description",
        content: "Describe your symptoms and receive instant department and doctor recommendations.",
      },
    ],
  }),
  component: Page,
});

interface DoctorItem {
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
    description?: string;
  };
}

interface TriageResult {
  department: string;
  urgency: "Emergency" | "High" | "Medium" | "Low";
  priority: "Emergency" | "High" | "Medium" | "Low";
  recommendation: string;
  matchedKeywords?: string[];
  engine?: string;
}

const SAMPLE_PROMPTS = [
  {
    label: "Chest Pain & Pressure",
    text: "Heavy chest pain radiating towards my left shoulder and arm, sweating and mild shortness of breath.",
    dept: "Cardiology",
  },
  {
    label: "Severe Knee Injury",
    text: "Severe knee pain, swelling and difficulty bending my leg after twisting it playing football.",
    dept: "Orthopedics",
  },
  {
    label: "Migraine & Aura",
    text: "Intense throbbing headache on one side of my head with sensitivity to bright light and nausea.",
    dept: "Neurology",
  },
  {
    label: "Skin Rash & Itch",
    text: "Red, itchy skin rash spreading across both arms with small bumps and mild burning sensation.",
    dept: "Dermatology",
  },
  {
    label: "Sore Throat & Ear Ache",
    text: "Painful sore throat making swallowing difficult, accompanied by mild fever and ear ache.",
    dept: "ENT",
  },
  {
    label: "Acid Reflux & Stomach Pain",
    text: "Burning pain in the upper stomach area after eating with acid reflux and indigestion.",
    dept: "Gastroenterology",
  },
];

function Page() {
  const navigate = useNavigate();
  const [symptoms, setSymptoms] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<TriageResult | null>(null);
  const [recommendedDoctors, setRecommendedDoctors] = useState<DoctorItem[]>([]);

  const handleTriage = async (customText?: string) => {
    const textToAnalyze = (customText !== undefined ? customText : symptoms).trim();
    if (!textToAnalyze) {
      toast.error("Please enter a description of your symptoms.");
      return;
    }

    setAnalyzing(true);
    setResult(null);
    setRecommendedDoctors([]);

    try {
      const response = await apiRequest<{
        success: boolean;
        message: string;
        data: {
          triage: TriageResult;
          doctors: DoctorItem[];
        };
      }>("/api/ai/triage", {
        method: "POST",
        body: { symptoms: textToAnalyze },
      });

      if (response.success && response.data) {
        setResult(response.data.triage);
        setRecommendedDoctors(response.data.doctors || []);
        toast.success("AI Triage assessment completed");
      } else {
        toast.error(response.message || "Unable to complete triage.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to analyze symptoms. Please try again.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleProceedToBooking = (doctor?: DoctorItem) => {
    const params = new URLSearchParams();
    if (result) {
      params.set("department", result.department);
      params.set("urgency", result.urgency);
      params.set("symptoms", symptoms);
    }
    if (doctor) {
      params.set("doctorId", doctor._id);
    }
    navigate({ to: `/patient/book?${params.toString()}` as any });
  };

  const getUrgencyBadge = (urgency: string) => {
    switch (urgency) {
      case "Emergency":
        return (
          <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 px-3 py-1 font-semibold flex items-center gap-1.5 animate-pulse">
            <ShieldAlert className="h-4 w-4 text-rose-500" />
            Emergency — Immediate Care Required
          </Badge>
        );
      case "High":
        return (
          <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 px-3 py-1 font-semibold flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            High Urgency
          </Badge>
        );
      case "Medium":
        return (
          <Badge className="bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 px-3 py-1 font-semibold flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-sky-500" />
            Medium Urgency
          </Badge>
        );
      default:
        return (
          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 px-3 py-1 font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            Standard OPD / Low Urgency
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PageHeader
        title="AI Symptom Triage & Specialist Referral"
        description="Describe how you are feeling in plain words. MediNova's clinical AI evaluates urgency, suggests the appropriate medical department, and pairs you with available doctors."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Input and Quick Chips */}
        <div className="lg:col-span-6 space-y-6">
          <Card className="border border-border/60 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Bot className="h-5 w-5 text-primary" />
                  Describe Your Symptoms
                </CardTitle>
                <Badge variant="outline" className="text-xs font-normal">
                  Confidential & Secure
                </Badge>
              </div>
              <CardDescription>
                Provide details like location, intensity, onset duration, or sensations.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative">
                <Textarea
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="e.g., I have had a severe throbbing headache on my right side since yesterday, with blurry vision and sensitivity to bright light..."
                  className="min-h-[140px] resize-y pr-4 leading-relaxed"
                  disabled={analyzing}
                />
                <div className="mt-1.5 flex justify-between items-center text-xs text-muted-foreground">
                  <span>Characters: {symptoms.length}</span>
                  {symptoms.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSymptoms("")}
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                    >
                      Clear text
                    </button>
                  )}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  Or click a sample clinical scenario to test:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_PROMPTS.map((prompt) => (
                    <button
                      key={prompt.label}
                      type="button"
                      onClick={() => {
                        setSymptoms(prompt.text);
                        handleTriage(prompt.text);
                      }}
                      className="text-xs px-2.5 py-1.5 rounded-lg bg-secondary/60 hover:bg-primary/10 hover:text-primary transition-all border border-border/40 text-left"
                    >
                      {prompt.label}
                    </button>
                  ))}
                </div>
              </div>

              <Button
                onClick={() => handleTriage()}
                disabled={analyzing || !symptoms.trim()}
                className="w-full h-11 text-sm font-medium gap-2 shadow-sm"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing Symptoms with Clinical Engine...
                  </>
                ) : (
                  <>
                    <HeartPulse className="h-4 w-4" />
                    Analyze Symptoms & Recommend Specialist
                  </>
                )}
              </Button>

              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/40 text-xs text-muted-foreground border border-border/40">
                <Info className="h-4 w-4 shrink-0 text-primary mt-0.5" />
                <p>
                  MediNova AI Triage uses an evidence-based clinical classification engine. For
                  life-threatening medical emergencies, please proceed immediately to the nearest
                  emergency room or dial emergency services.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: AI Triage Assessment Results */}
        <div className="lg:col-span-6 space-y-6">
          {!result && !analyzing && (
            <Card className="border border-dashed border-border/80 h-full flex flex-col justify-center items-center py-16 px-6 text-center">
              <div className="h-16 w-16 rounded-2xl bg-primary/10 text-primary grid place-items-center mb-4">
                <HeartPulse className="h-8 w-8" />
              </div>
              <h3 className="text-base font-semibold">Ready for Clinical Evaluation</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                Enter your symptoms on the left or select a sample scenario to view recommended
                departments, clinical urgency, and available doctors.
              </p>
            </Card>
          )}

          {analyzing && (
            <Card className="border border-border/60 p-8 text-center space-y-4">
              <div className="flex justify-center">
                <div className="relative">
                  <div className="h-16 w-16 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                  <HeartPulse className="h-6 w-6 text-primary absolute inset-0 m-auto" />
                </div>
              </div>
              <div>
                <h3 className="text-base font-semibold">Evaluating Symptom Profile</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Cross-referencing symptom markers across Cardiology, Neurology, Orthopedics, and 6
                  other clinical specialties...
                </p>
              </div>
            </Card>
          )}

          {result && (
            <div className="space-y-4 animate-in fade-in-50 duration-300">
              {/* Emergency Banner if applicable */}
              {result.urgency === "Emergency" && (
                <div className="p-4 rounded-xl bg-rose-500/10 border-2 border-rose-500/40 text-rose-800 dark:text-rose-200 flex items-start gap-3">
                  <ShieldAlert className="h-6 w-6 text-rose-600 shrink-0 mt-0.5 animate-bounce" />
                  <div className="text-sm">
                    <p className="font-bold text-base">EMERGENCY PROTOCOL TRIGGERED</p>
                    <p className="mt-1 text-xs leading-relaxed">
                      Critical acute symptom indicators detected. Do not wait for a scheduled visit
                      if symptoms are worsening. Please proceed immediately to the Hospital
                      Emergency Ward.
                    </p>
                  </div>
                </div>
              )}

              {/* Assessment Card */}
              <Card className="border border-border/60 shadow-sm overflow-hidden">
                <CardHeader className="bg-primary/5 pb-4 border-b border-border/40">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <p className="text-xs uppercase tracking-wider font-semibold text-primary">
                        Clinical Recommendation
                      </p>
                      <CardTitle className="text-xl mt-0.5 flex items-center gap-2">
                        <Stethoscope className="h-5 w-5 text-primary" />
                        Department: {result.department}
                      </CardTitle>
                    </div>
                    {getUrgencyBadge(result.urgency)}
                  </div>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                  <div>
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Clinical Advisory
                    </h4>
                    <p className="text-sm leading-relaxed text-foreground bg-secondary/30 p-3 rounded-lg border border-border/30">
                      {result.recommendation}
                    </p>
                  </div>

                  {result.matchedKeywords && result.matchedKeywords.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                        Matched Clinical Indicators
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {result.matchedKeywords.map((kw, i) => (
                          <Badge
                            key={i}
                            variant="secondary"
                            className="text-xs px-2 py-0.5 capitalize bg-secondary/70 border border-border/50"
                          >
                            {kw}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-semibold flex items-center gap-1.5">
                        <User className="h-4 w-4 text-primary" />
                        Available Specialists in {result.department}
                      </h4>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleProceedToBooking()}
                        className="text-xs text-primary hover:text-primary"
                      >
                        Browse all doctors &rarr;
                      </Button>
                    </div>

                    {recommendedDoctors.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No doctors currently registered for this specialty. You can select another
                        department in the booking section.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {recommendedDoctors.map((doc) => (
                          <div
                            key={doc._id}
                            className="p-3 rounded-xl border border-border/60 hover:border-primary/50 transition-all bg-card/50 hover:bg-card flex items-center justify-between gap-3 shadow-2xs"
                          >
                            <div className="min-w-0">
                              <h5 className="text-sm font-semibold truncate">
                                {doc.userId?.name || "Dr. Specialist"}
                              </h5>
                              <p className="text-xs text-muted-foreground truncate">
                                {doc.specialization} &bull; {doc.qualification}
                              </p>
                              <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  Shift: {doc.shiftStart} – {doc.shiftEnd}
                                </span>
                                <span>Fee: ₹{doc.consultationFee}</span>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              onClick={() => handleProceedToBooking(doc)}
                              className="shrink-0 text-xs gap-1.5 h-8"
                            >
                              Book Now
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-border/40 flex justify-end">
                    <Button
                      onClick={() => handleProceedToBooking()}
                      className="gap-2 text-xs font-medium"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Proceed with Custom Booking
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
