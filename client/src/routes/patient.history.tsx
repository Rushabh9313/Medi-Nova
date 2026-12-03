import { createFileRoute } from "@tanstack/react-router";
import {
  FileHeart,
  Pill,
  FileText,
  Calendar,
  Clock,
  Printer,
  Download,
  Stethoscope,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  ExternalLink,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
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

export const Route = createFileRoute("/patient/history")({
  head: () => ({
    meta: [
      { title: "Digital Prescriptions & Lab Reports — MediNova" },
      {
        name: "description",
        content: "View and print your official doctor prescriptions and diagnostic lab test orders.",
      },
    ],
  }),
  component: Page,
});

interface Prescription {
  _id: string;
  diagnosis: string;
  advice?: string;
  followUpDate?: string;
  createdAt: string;
  medicines: Array<{
    name: string;
    form: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions: string;
  }>;
  labTests: Array<{
    testName: string;
    category: string;
    instructions: string;
    status: string;
  }>;
  doctorId?: {
    specialization: string;
    qualification?: string;
    userId?: {
      name: string;
      email: string;
      phone?: string;
    };
    departmentId?: {
      departmentName: string;
    };
  };
  appointmentId?: {
    appointmentDate: string;
    queuePosition: number;
    symptoms?: string;
  };
}

function Page() {
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"prescriptions" | "lab-tests">("prescriptions");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchPrescriptions = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; data: Prescription[] }>("/api/prescriptions/my");
      if (res.success && res.data) {
        setPrescriptions(res.data);
      }
    } catch (err: any) {
      toast.error("Failed to load medical history: " + (err.message || "Server error"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPrescriptions();
  }, []);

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

  // Flatten all lab tests across all prescriptions
  const allLabTests = useMemo(() => {
    const list: Array<{
      rxId: string;
      date: string;
      doctorName: string;
      department: string;
      testName: string;
      category: string;
      instructions: string;
      status: string;
    }> = [];

    for (const rx of prescriptions) {
      if (rx.labTests && rx.labTests.length > 0) {
        for (const t of rx.labTests) {
          list.push({
            rxId: rx._id,
            date: rx.createdAt,
            doctorName: rx.doctorId?.userId?.name || "Dr. Specialist",
            department: rx.doctorId?.departmentId?.departmentName || "General OPD",
            testName: t.testName,
            category: t.category || "Diagnostic",
            instructions: t.instructions,
            status: t.status || "Ordered",
          });
        }
      }
    }
    return list;
  }, [prescriptions]);

  const filteredPrescriptions = useMemo(() => {
    if (!searchQuery.trim()) return prescriptions;
    const q = searchQuery.toLowerCase();
    return prescriptions.filter(
      (rx) =>
        rx.diagnosis.toLowerCase().includes(q) ||
        rx.doctorId?.userId?.name?.toLowerCase().includes(q) ||
        rx.medicines?.some((m) => m.name.toLowerCase().includes(q))
    );
  }, [prescriptions, searchQuery]);

  const filteredLabTests = useMemo(() => {
    if (!searchQuery.trim()) return allLabTests;
    const q = searchQuery.toLowerCase();
    return allLabTests.filter(
      (t) =>
        t.testName.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.doctorName.toLowerCase().includes(q)
    );
  }, [allLabTests, searchQuery]);

  const handlePrint = (rxId: string) => {
    window.print();
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="Digital Prescriptions & Diagnostic Orders"
          description="Access your official verified medical prescriptions and diagnostic lab test referrals."
        />
        <div className="relative w-full sm:w-64">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search medicine, test, diagnosis..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 pl-8 text-xs bg-background"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-1.5 border-b border-border/60 pb-2 sm:flex sm:items-center">
        <button
          type="button"
          onClick={() => setActiveTab("prescriptions")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 ${
            activeTab === "prescriptions"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
          }`}
        >
          <Pill className="h-4 w-4" />
          Digital Prescriptions ({prescriptions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("lab-tests")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 ${
            activeTab === "lab-tests"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
          }`}
        >
          <FileText className="h-4 w-4" />
          Diagnostic Lab Orders ({allLabTests.length})
        </button>
      </div>

      {loading ? (
        <div className="py-24 text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-xs text-muted-foreground">Loading medical records...</p>
        </div>
      ) : activeTab === "prescriptions" ? (
        /* Prescriptions Tab */
        filteredPrescriptions.length === 0 ? (
          <EmptyState
            icon={FileHeart}
            title="No digital prescriptions found"
            description="When a specialist completes your consultation and issues a prescription, it will appear here."
          />
        ) : (
          <div className="space-y-6">
            {filteredPrescriptions.map((rx) => (
              <Card
                key={rx._id}
                className="border border-border/70 shadow-sm overflow-hidden bg-card hover:border-primary/40 transition-all"
              >
                {/* Official Prescription Header */}
                <div className="p-5 bg-gradient-to-r from-emerald-500/10 via-primary/5 to-transparent border-b border-border/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                        Rx
                      </span>
                      <h3 className="text-base font-bold text-foreground">
                        {rx.doctorId?.userId?.name || "Dr. Medical Specialist"}
                      </h3>
                      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300 text-[10px]">
                        Official Prescription
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {rx.doctorId?.specialization} &bull; {rx.doctorId?.departmentId?.departmentName || "General OPD"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDate(rx.createdAt)}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePrint(rx._id)}
                      className="text-xs h-8 gap-1.5"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print / Save Rx
                    </Button>
                  </div>
                </div>

                <CardContent className="p-5 space-y-4">
                  {/* Diagnosis */}
                  <div className="p-3 rounded-xl bg-secondary/30 border border-border/40 text-xs">
                    <span className="font-semibold text-muted-foreground uppercase tracking-wider block mb-0.5">
                      Clinical Diagnosis:
                    </span>
                    <span className="text-sm font-bold text-foreground">{rx.diagnosis}</span>
                  </div>

                  {/* Medicines Table */}
                  {rx.medicines && rx.medicines.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Pill className="h-3.5 w-3.5 text-primary" />
                        Prescribed Medications ({rx.medicines.length})
                      </h4>
                      <div className="overflow-x-auto border border-border/50 rounded-xl">
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-muted/30">
                              <TableHead className="w-12 text-center text-[11px]">#</TableHead>
                              <TableHead className="text-[11px]">Medicine & Form</TableHead>
                              <TableHead className="text-[11px]">Dosage / Strength</TableHead>
                              <TableHead className="text-[11px]">Frequency</TableHead>
                              <TableHead className="text-[11px]">Duration</TableHead>
                              <TableHead className="text-[11px]">Instructions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {rx.medicines.map((m, idx) => (
                              <TableRow key={idx}>
                                <TableCell className="text-center font-bold text-xs">{idx + 1}</TableCell>
                                <TableCell className="font-semibold text-xs text-foreground">
                                  {m.name} <span className="text-muted-foreground font-normal">({m.form})</span>
                                </TableCell>
                                <TableCell className="text-xs">{m.dosage || "--"}</TableCell>
                                <TableCell className="text-xs font-medium text-primary">{m.frequency}</TableCell>
                                <TableCell className="text-xs font-medium">{m.duration}</TableCell>
                                <TableCell className="text-xs text-muted-foreground">{m.instructions}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  )}

                  {/* Prescribed Lab Tests in this prescription */}
                  {rx.labTests && rx.labTests.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-sky-600" />
                        Required Diagnostic Investigations ({rx.labTests.length})
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {rx.labTests.map((t, idx) => (
                          <div
                            key={idx}
                            className="px-3 py-1.5 rounded-lg bg-sky-500/10 border border-sky-500/30 text-xs flex items-center gap-2"
                          >
                            <span className="font-semibold text-sky-700 dark:text-sky-300">{t.testName}</span>
                            <Badge variant="outline" className="text-[10px] bg-background">
                              {t.category || "Clinical Lab"}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Doctor's Advice & Follow-up */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs border-t border-border/40">
                    {rx.advice && (
                      <div>
                        <span className="font-semibold text-muted-foreground block mb-0.5">
                          Doctor's General Advice:
                        </span>
                        <p className="text-foreground leading-relaxed italic">"{rx.advice}"</p>
                      </div>
                    )}
                    {rx.followUpDate && (
                      <div className="sm:text-right">
                        <span className="font-semibold text-muted-foreground block mb-0.5">
                          Recommended Follow-Up Visit:
                        </span>
                        <span className="font-bold text-primary">{formatDate(rx.followUpDate)}</span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : (
        /* Lab Tests Tab */
        filteredLabTests.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No diagnostic lab tests ordered"
            description="When a doctor orders blood tests, X-rays, or imaging scans, they will be listed here."
          />
        ) : (
          <Card className="border border-border/60 shadow-sm overflow-hidden">
            <CardHeader className="bg-muted/20 pb-3 border-b border-border/40">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <FileText className="h-4 w-4 text-sky-600" />
                Prescribed Diagnostic Lab Tests & Radiological Investigations
              </CardTitle>
              <CardDescription className="text-xs">
                Take this list to the hospital diagnostic lab or pathology department to complete your tests.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Test / Investigation Name</TableHead>
                    <TableHead className="text-xs">Category</TableHead>
                    <TableHead className="text-xs">Prescribing Doctor</TableHead>
                    <TableHead className="text-xs">Date Ordered</TableHead>
                    <TableHead className="text-xs">Instructions / Notes</TableHead>
                    <TableHead className="text-xs text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLabTests.map((t, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-bold text-xs text-foreground">
                        {t.testName}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">
                          {t.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-medium text-foreground">{t.doctorName}</span>
                        <span className="text-muted-foreground block text-[11px]">{t.department}</span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDate(t.date)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {t.instructions || "Standard laboratory protocol"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400 text-[10px]">
                          {t.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )
      )}
    </div>
  );
}
