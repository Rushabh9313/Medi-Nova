import { createFileRoute } from "@tanstack/react-router";
import {
  Users,
  UserPlus,
  ShieldCheck,
  Clock,
  Sun,
  Sunset,
  Moon,
  Copy,
  Check,
  Search,
  KeyRound,
  AlertCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/admin/users")({
  head: () => ({
    meta: [
      { title: "Staff & Receptionists — MediNova" },
      {
        name: "description",
        content: "Manage 24/7 hospital reception shifts and access credentials.",
      },
    ],
  }),
  component: AdminUsersPage,
});

interface StaffAdmin {
  id: string;
  adminRecordId: string;
  name: string;
  email: string;
  phone?: string;
  status: string;
  adminId: string;
  isSuperAdmin: boolean;
  shift: "Morning" | "Evening" | "Night" | "General";
  mustChangePassword?: boolean;
  createdAt: string;
}

interface CreatedCredentials {
  name: string;
  email: string;
  adminId: string;
  shift: string;
  tempPassword: string;
}

function AdminUsersPage() {
  const [admins, setAdmins] = useState<StaffAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // New staff form state
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [shift, setShift] = useState<"Morning" | "Evening" | "Night" | "General">("Morning");

  // Option B Credentials Modal
  const [credentialsModal, setCredentialsModal] = useState<CreatedCredentials | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedPw, setCopiedPw] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);

  const fetchStaff = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ data: StaffAdmin[] }>("/api/auth/admins");
      setAdmins(res.data || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load staff list";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStaff();
  }, []);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        data: {
          admin: {
            name: string;
            email: string;
            adminId: string;
            shift: string;
            tempPassword: string;
          };
        };
      }>("/api/auth/admins", {
        method: "POST",
        body: {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          shift,
        },
      });

      const created = res.data?.admin;
      if (created) {
        setCredentialsModal({
          name: created.name,
          email: created.email,
          adminId: created.adminId,
          shift: created.shift,
          tempPassword: created.tempPassword,
        });
      }

      toast.success(`Receptionist account created for ${name}`);
      setAddModalOpen(false);
      setName("");
      setEmail("");
      setPhone("");
      setShift("Morning");
      fetchStaff();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to onboard receptionist";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const copyToClipboard = (text: string, type: "id" | "pw" | "all") => {
    navigator.clipboard.writeText(text);
    if (type === "id") {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } else if (type === "pw") {
      setCopiedPw(true);
      setTimeout(() => setCopiedPw(false), 2000);
    } else {
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    }
    toast.success("Copied to clipboard");
  };

  const filteredAdmins = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return admins;
    return admins.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.adminId.toLowerCase().includes(q)
    );
  }, [admins, search]);

  const stats = useMemo(() => {
    const morning = admins.filter((a) => a.shift === "Morning").length;
    const evening = admins.filter((a) => a.shift === "Evening").length;
    const night = admins.filter((a) => a.shift === "Night").length;
    return { total: admins.length, morning, evening, night };
  }, [admins]);

  const shiftBadge = (s: string) => {
    switch (s) {
      case "Morning":
        return (
          <Badge variant="outline" className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 font-medium">
            <Sun className="h-3 w-3" /> Morning (07:00-15:00)
          </Badge>
        );
      case "Evening":
        return (
          <Badge variant="outline" className="gap-1 border-amber-500/30 bg-amber-500/10 text-amber-600 font-medium">
            <Sunset className="h-3 w-3" /> Evening (15:00-23:00)
          </Badge>
        );
      case "Night":
        return (
          <Badge variant="outline" className="gap-1 border-indigo-500/30 bg-indigo-500/10 text-indigo-600 font-medium">
            <Moon className="h-3 w-3" /> Night (23:00-07:00)
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="gap-1 border-sky-500/30 bg-sky-500/10 text-sky-600 font-medium">
            <Clock className="h-3 w-3" /> General (09:00-18:00)
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="Staff & Receptionist Management"
          description="Manage 24/7 reception shifts, distribute credentials, and maintain administrative oversight."
        />
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchStaff}
            disabled={loading}
            className="h-10 rounded-xl"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button
            onClick={() => setAddModalOpen(true)}
            className="h-10 rounded-xl font-medium shadow-sm transition-all gap-2"
          >
            <UserPlus className="h-4 w-4" />
            Onboard Receptionist
          </Button>
        </div>
      </div>

      {/* 24/7 Shift Overview Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl border-border/60 bg-gradient-to-br from-card to-card/60 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Admin Staff
            </CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.total}</div>
            <p className="mt-1 text-xs text-muted-foreground">Unified 24/7 hospital access</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/60 bg-gradient-to-br from-card to-card/60 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Morning Shift
            </CardTitle>
            <Sun className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.morning}</div>
            <p className="mt-1 text-xs text-muted-foreground">07:00 — 15:00 desk cover</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/60 bg-gradient-to-br from-card to-card/60 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Evening Shift
            </CardTitle>
            <Sunset className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.evening}</div>
            <p className="mt-1 text-xs text-muted-foreground">15:00 — 23:00 desk cover</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/60 bg-gradient-to-br from-card to-card/60 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Night Shift
            </CardTitle>
            <Moon className="h-4 w-4 text-indigo-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.night}</div>
            <p className="mt-1 text-xs text-muted-foreground">23:00 — 07:00 emergency intake</p>
          </CardContent>
        </Card>
      </div>

      {/* Staff Roster Table Card */}
      <Card className="rounded-2xl border-border/60 shadow-sm">
        <CardHeader className="border-b border-border/50 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-lg font-semibold">Active Administrative Roster</CardTitle>
              <CardDescription className="text-xs">
                Each administrator logs in with their individual name and Admin ID. Reception workspaces show doctors whose schedules overlap the assigned shift.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search staff or ID…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 rounded-xl pl-9 text-sm"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-secondary/40 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/50">
                <tr>
                  <th className="px-6 py-3.5">Staff Member</th>
                  <th className="px-6 py-3.5">Admin ID</th>
                  <th className="px-6 py-3.5">Shift Window</th>
                  <th className="px-6 py-3.5">Security Status</th>
                  <th className="px-6 py-3.5">Contact</th>
                  <th className="px-6 py-3.5 text-right">Onboarded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="h-5 w-5 animate-spin text-primary" />
                        <span>Loading staff roster…</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredAdmins.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                      No administrative staff match your search.
                    </td>
                  </tr>
                ) : (
                  filteredAdmins.map((staff) => (
                    <tr key={staff.adminRecordId} className="hover:bg-secondary/20 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary font-semibold text-sm">
                            {staff.name
                              .split(" ")
                              .map((n) => n[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-foreground">{staff.name}</span>
                              {staff.isSuperAdmin && (
                                <Badge variant="secondary" className="text-[10px] bg-primary/15 text-primary border-primary/20">
                                  Super Admin
                                </Badge>
                              )}
                            </div>
                            <span className="text-xs text-muted-foreground">{staff.email}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-secondary text-foreground">
                          {staff.adminId}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {shiftBadge(staff.shift)}
                        {staff.status==="Inactive" ? <span className="block text-xs">Inactive</span> : !staff.isSuperAdmin && <Button type="button" variant="ghost" size="sm" onClick={async()=>{
                          if(!window.confirm("Deactivate "+staff.name+" and end their staff access?"))return;
                          try{await apiRequest("/api/auth/admins/"+staff.id+"/retire",{method:"PATCH"});await fetchStaff();toast.success("Reception account deactivated");}
                          catch{toast.error("Could not deactivate reception account");}
                        }}>Remove</Button>}
                      </td>
                      <td className="px-6 py-4">
                        {staff.mustChangePassword ? (
                          <Badge variant="outline" className="gap-1 border-amber-500/30 bg-amber-500/10 text-amber-600 text-xs">
                            <KeyRound className="h-3 w-3" /> Temp Password
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 text-xs">
                            <ShieldCheck className="h-3 w-3" /> Password Set
                          </Badge>
                        )}
                      </td>
                      <td className="px-6 py-4 text-xs text-muted-foreground">
                        {staff.phone && staff.phone !== "0000000000" ? staff.phone : "—"}
                      </td>
                      <td className="px-6 py-4 text-right text-xs text-muted-foreground">
                        {new Date(staff.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Onboard Receptionist Modal */}
      <Dialog open={addModalOpen} onOpenChange={setAddModalOpen}>
        <DialogContent className="sm:max-w-lg rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              Onboard Hospital Receptionist
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Register a new administrative receptionist for shift duty. The system will auto-generate an Admin ID and temporary password.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateStaff} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="staff-name" className="text-xs font-medium">
                Full Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="staff-name"
                required
                placeholder="e.g. Priya Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="staff-email" className="text-xs font-medium">
                Hospital Email <span className="text-destructive">*</span>
              </Label>
              <Input
                id="staff-email"
                type="email"
                required
                placeholder="e.g. priya.sharma@medinova.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="staff-shift" className="text-xs font-medium">
                  Assigned Shift
                </Label>
                <Select
                  value={shift}
                  onValueChange={(v: "Morning" | "Evening" | "Night" | "General") => setShift(v)}
                >
                  <SelectTrigger id="staff-shift" className="h-10 rounded-xl">
                    <SelectValue placeholder="Select shift" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Morning">Morning (07:00 — 15:00)</SelectItem>
                    <SelectItem value="Evening">Evening (15:00 — 23:00)</SelectItem>
                    <SelectItem value="Night">Night (23:00 — 07:00)</SelectItem>
                    <SelectItem value="General">General (09:00 — 18:00)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="staff-phone" className="text-xs font-medium">
                  Contact Phone (Optional)
                </Label>
                <Input
                  id="staff-phone"
                  placeholder="e.g. 9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>
            </div>

            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground flex gap-2.5">
              <AlertCircle className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>
                <strong>Option B Credential Delivery:</strong> Once submitted, generated credentials will display immediately on your screen with 1-click copy buttons for direct handoff.
              </span>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddModalOpen(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="rounded-xl font-medium gap-2"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? "Creating…" : "Generate Account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Option B: On-Screen Credentials Modal */}
      {credentialsModal && (
        <Dialog open={true} onOpenChange={() => setCredentialsModal(null)}>
          <DialogContent className="sm:max-w-md rounded-2xl p-6">
            <DialogHeader className="space-y-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600">
                <Check className="h-6 w-6" />
              </div>
              <DialogTitle className="text-xl font-semibold">
                Staff Credentials Generated
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Account created for <strong>{credentialsModal.name}</strong> ({credentialsModal.shift} shift).
                Please share these credentials directly with the receptionist.
              </DialogDescription>
            </DialogHeader>

            <div className="mt-4 space-y-3 rounded-2xl border border-border/80 bg-secondary/30 p-4">
              <div>
                <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Admin ID
                </Label>
                <div className="mt-1 flex items-center justify-between rounded-xl bg-background px-3 py-2 border border-border">
                  <span className="font-mono text-sm font-bold text-foreground">
                    {credentialsModal.adminId}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs gap-1"
                    onClick={() => copyToClipboard(credentialsModal.adminId, "id")}
                  >
                    {copiedId ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId ? "Copied" : "Copy"}
                  </Button>
                </div>
              </div>

              <div>
                <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Temporary Password
                </Label>
                <div className="mt-1 flex items-center justify-between rounded-xl bg-background px-3 py-2 border border-border">
                  <span className="font-mono text-sm font-bold text-primary">
                    {credentialsModal.tempPassword}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs gap-1"
                    onClick={() => copyToClipboard(credentialsModal.tempPassword, "pw")}
                  >
                    {copiedPw ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedPw ? "Copied" : "Copy"}
                  </Button>
                </div>
              </div>

              <div>
                <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Login Email
                </Label>
                <div className="mt-1 rounded-xl bg-background px-3 py-2 border border-border text-xs text-muted-foreground font-mono">
                  {credentialsModal.email}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-muted-foreground flex gap-2">
              <KeyRound className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                On their first sign-in, the receptionist will automatically be prompted to replace this temporary password with their permanent confidential password.
              </span>
            </div>

            <DialogFooter className="mt-4 flex flex-col sm:flex-row gap-2">
              <Button
                variant="outline"
                className="w-full sm:w-auto rounded-xl gap-1 text-xs"
                onClick={() => {
                  const summary = `MediNova Staff Account:\nName: ${credentialsModal.name}\nEmail: ${credentialsModal.email}\nAdmin ID: ${credentialsModal.adminId}\nTemporary Password: ${credentialsModal.tempPassword}\nPortal: ${window.location.origin}`;
                  copyToClipboard(summary, "all");
                }}
              >
                {copiedAll ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedAll ? "Copied Details" : "Copy All Details"}
              </Button>
              <Button
                onClick={() => setCredentialsModal(null)}
                className="w-full sm:w-auto rounded-xl"
              >
                Done
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
