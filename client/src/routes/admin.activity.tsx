import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  Calendar,
  Clock,
  User,
  Shield,
  Stethoscope,
  Flame,
  Ticket,
  PhoneCall,
  CalendarOff,
  Search,
  RefreshCw,
  Filter,
  CheckCircle2,
  FileText,
  AlertTriangle,
  ChevronDown,
  Layers,
  Sparkles,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/admin/activity")({
  head: () => ({
    meta: [
      { title: "Hospital Activity Log & Audit Trail — MediNova" },
      {
        name: "description",
        content: "Real-time cross-role audit log of clinical, administrative, emergency, and PRCS activities.",
      },
    ],
  }),
  component: Page,
});

interface ActivityItem {
  _id: string;
  userName: string;
  userRole: "Admin" | "Doctor" | "Patient" | "System";
  action: string;
  category: "Clinical" | "Administrative" | "Queue" | "PRCS" | "Leave" | "Auth";
  description: string;
  metadata?: Record<string, any>;
  ipAddress?: string;
  createdAt: string;
}

interface ActivityStats {
  totalLogs: number;
  clinicalCount: number;
  queueCount: number;
  prcsCount: number;
  leaveCount: number;
  adminCount: number;
}

function Page() {
  const [logs, setLogs] = useState<ActivityItem[]>([]);
  const [stats, setStats] = useState<ActivityStats>({
    totalLogs: 0,
    clinicalCount: 0,
    queueCount: 0,
    prcsCount: 0,
    leaveCount: 0,
    adminCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [roleFilter, setRoleFilter] = useState<string>("All");
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchLogs = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        data: ActivityItem[];
        stats: ActivityStats;
      }>("/api/activity/stream?limit=100");

      if (res.success && res.data) {
        setLogs(res.data);
        if (res.stats) setStats(res.stats);
      }
    } catch (err: any) {
      if (!silent) toast.error("Failed to load activity stream: " + (err.message || "Server error"));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  // Live polling every 12 seconds when autoRefresh is enabled
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchLogs(true);
    }, 12000);
    return () => clearInterval(interval);
  }, [autoRefresh]);

  // Format relative time
  const formatTimeAgo = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;

    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  // Helper for category styling & icon
  const getCategoryMeta = (category: string) => {
    switch (category) {
      case "Clinical":
        return {
          icon: Stethoscope,
          badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
          iconBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
        };
      case "Queue":
        return {
          icon: Flame,
          badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
          iconBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
        };
      case "PRCS":
        return {
          icon: PhoneCall,
          badgeClass: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
          iconBg: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
        };
      case "Leave":
        return {
          icon: CalendarOff,
          badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
          iconBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
        };
      case "Administrative":
        return {
          icon: Shield,
          badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
          iconBg: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
        };
      default:
        return {
          icon: Activity,
          badgeClass: "bg-muted text-muted-foreground",
          iconBg: "bg-muted text-muted-foreground border-border",
        };
    }
  };

  // Helper for role pill
  const getRoleBadge = (role: string) => {
    switch (role) {
      case "Admin":
        return <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/30">Admin</Badge>;
      case "Doctor":
        return <Badge variant="outline" className="text-[10px] bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/30">Doctor</Badge>;
      case "Patient":
        return <Badge variant="outline" className="text-[10px] bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30">Patient</Badge>;
      default:
        return <Badge variant="outline" className="text-[10px] bg-muted text-muted-foreground">System</Badge>;
    }
  };

  // Filter logs
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (categoryFilter !== "All" && log.category !== categoryFilter) return false;
      if (roleFilter !== "All" && log.userRole !== roleFilter) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        log.userName.toLowerCase().includes(q) ||
        log.description.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.category.toLowerCase().includes(q)
      );
    });
  }, [logs, categoryFilter, roleFilter, searchQuery]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="Hospital Activity Log & Audit Trail"
          description="Real-time chronological audit trail of clinical consultations, emergency queue shifts, doctor absences, and PRCS outreach."
        />
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`text-xs h-9 gap-1.5 transition-colors ${
              autoRefresh ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-300 bg-emerald-500/5" : ""
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${autoRefresh ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"}`} />
            {autoRefresh ? "Live Stream Active" : "Stream Paused"}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchLogs(false)}
            disabled={loading}
            className="text-xs h-9 gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <Card className="border border-border/70 shadow-sm bg-card/60 backdrop-blur-sm">
          <CardContent className="p-3.5">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
              Total Recorded Events
            </span>
            <div className="text-2xl font-black text-foreground mt-1">
              {stats.totalLogs}
            </div>
          </CardContent>
        </Card>

        <Card className="border border-emerald-500/30 bg-emerald-500/5 shadow-sm">
          <CardContent className="p-3.5">
            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block">
              Clinical & Bookings
            </span>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              {stats.clinicalCount}
            </div>
          </CardContent>
        </Card>

        <Card className="border border-rose-500/30 bg-rose-500/5 shadow-sm">
          <CardContent className="p-3.5">
            <span className="text-[10px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider block">
              Queue & Emergencies
            </span>
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
              {stats.queueCount}
            </div>
          </CardContent>
        </Card>

        <Card className="border border-indigo-500/30 bg-indigo-500/5 shadow-sm">
          <CardContent className="p-3.5">
            <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider block">
              PRCS Follow-Ups
            </span>
            <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
              {stats.prcsCount}
            </div>
          </CardContent>
        </Card>

        <Card className="border border-amber-500/30 bg-amber-500/5 shadow-sm col-span-2 sm:col-span-1">
          <CardContent className="p-3.5">
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider block">
              Doctor Leaves
            </span>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
              {stats.leaveCount}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
        {/* Category Pills */}
        <div className="flex items-center gap-1 overflow-x-auto p-1 bg-muted/60 border border-border/80 rounded-xl max-w-full">
          {["All", "Clinical", "Queue", "PRCS", "Leave", "Administrative"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all shrink-0 ${
                categoryFilter === cat
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/80"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Role & Search Filters */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger className="h-9 w-36 rounded-xl text-xs shrink-0">
              <SelectValue placeholder="All Actors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All" className="text-xs">All Actors</SelectItem>
              <SelectItem value="Admin" className="text-xs">Admin / Staff</SelectItem>
              <SelectItem value="Doctor" className="text-xs">Doctors</SelectItem>
              <SelectItem value="Patient" className="text-xs">Patients</SelectItem>
              <SelectItem value="System" className="text-xs">System Engine</SelectItem>
            </SelectContent>
          </Select>

          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search user, action, detail..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-9 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Activity Timeline List */}
      <Card className="border border-border/70 shadow-sm overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <div className="py-24 text-center space-y-2">
              <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary" />
              <p className="text-xs text-muted-foreground">Streaming real-time hospital activity...</p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No Activities Found"
              description="No hospital activity matches your active search and category filters."
            />
          ) : (
            <div className="divide-y divide-border/60">
              {filteredLogs.map((log) => {
                const catMeta = getCategoryMeta(log.category);
                const IconComponent = catMeta.icon;

                return (
                  <div
                    key={log._id}
                    className="p-4 hover:bg-muted/30 transition-colors flex items-start gap-3.5 sm:gap-4"
                  >
                    {/* Category Icon */}
                    <div
                      className={`h-10 w-10 rounded-xl border grid place-items-center shrink-0 mt-0.5 ${catMeta.iconBg}`}
                    >
                      <IconComponent className="h-5 w-5" />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-foreground">
                            {log.userName}
                          </span>
                          {getRoleBadge(log.userRole)}
                          <Badge variant="outline" className={`text-[10px] font-semibold ${catMeta.badgeClass}`}>
                            {log.category}
                          </Badge>
                          <span className="font-mono text-[10px] text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded-sm">
                            {log.action}
                          </span>
                        </div>

                        <span
                          className="text-[11px] text-muted-foreground shrink-0 font-medium"
                          title={new Date(log.createdAt).toLocaleString()}
                        >
                          {formatTimeAgo(log.createdAt)}
                        </span>
                      </div>

                      <p className="text-xs text-foreground/90 leading-relaxed font-normal">
                        {log.description}
                      </p>

                      {/* Metadata Chips if present */}
                      {log.metadata && Object.keys(log.metadata).length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                          {log.metadata.token && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-muted text-foreground">
                              Token #{log.metadata.token}
                            </span>
                          )}
                          {log.metadata.ticket && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              Ticket: {log.metadata.ticket}
                            </span>
                          )}
                          {log.metadata.urgency && (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-700 dark:text-sky-300">
                              Urgency: {log.metadata.urgency}
                            </span>
                          )}
                          {log.metadata.outcome && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              Outcome: {log.metadata.outcome}
                            </span>
                          )}
                          {log.metadata.medicineCount !== undefined && (
                            <span className="text-[10px] px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-medium">
                              💊 {log.metadata.medicineCount} Medicines
                            </span>
                          )}
                          {log.metadata.labTestCount !== undefined && (
                            <span className="text-[10px] px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-700 dark:text-teal-300 font-medium">
                              🔬 {log.metadata.labTestCount} Lab Tests
                            </span>
                          )}
                          {log.metadata.durationDays && (
                            <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium">
                              Duration: {log.metadata.durationDays} Day(s)
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
