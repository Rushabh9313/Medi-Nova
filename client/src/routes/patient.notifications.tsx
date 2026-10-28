import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bell,
  CalendarOff,
  Clock,
  FileHeart,
  CalendarCheck,
  CheckCheck,
  RefreshCw,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiRequest } from "@/lib/api";

export const Route = createFileRoute("/patient/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications & Alerts — MediNova" },
      { name: "description", content: "Stay informed on queue shifts, doctor leaves, and consultation reminders." },
      { property: "og:title", content: "Notifications & Alerts — MediNova" },
      { property: "og:description", content: "Stay informed on queue shifts, doctor leaves, and consultation reminders." },
    ],
  }),
  component: PatientNotificationsPage,
});

interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  type: "DoctorLeave" | "QueueShift" | "AppointmentConfirmation" | "PrescriptionIssued" | "General";
  relatedAppointmentId?: string;
  actionUrl?: string;
  isRead: boolean;
  createdAt: string;
}

function PatientNotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        data: { notifications: NotificationItem[]; unreadCount: number };
      }>("/api/notifications/my");

      if (res.success && res.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (err) {
      console.error("Error fetching notifications:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const handleMarkAsRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: "PATCH" });
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      console.error("Error marking notification read:", err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest("/api/notifications/read-all", { method: "PATCH" });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error("Error marking all read:", err);
    }
  };

  const filtered = notifications.filter((n) =>
    filter === "unread" ? !n.isRead : true
  );

  const getIcon = (type: NotificationItem["type"]) => {
    switch (type) {
      case "DoctorLeave":
        return <CalendarOff className="h-5 w-5 text-rose-500" />;
      case "QueueShift":
        return <Clock className="h-5 w-5 text-amber-500" />;
      case "PrescriptionIssued":
        return <FileHeart className="h-5 w-5 text-emerald-500" />;
      case "AppointmentConfirmation":
        return <CalendarCheck className="h-5 w-5 text-teal-500" />;
      default:
        return <Bell className="h-5 w-5 text-primary" />;
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <PageHeader
            title="Notifications & Clinical Alerts"
            description="Real-time notifications regarding queue position shifts, doctor scheduled leaves, electronic prescriptions, and appointment updates."
          />
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {unreadCount > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleMarkAllRead}
              className="text-xs h-9 gap-1.5"
            >
              <CheckCheck className="h-3.5 w-3.5 text-primary" />
              Mark all as read
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={fetchNotifications}
            disabled={loading}
            className="text-xs h-9 gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-border/60 pb-2">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`text-xs px-3 py-1.5 rounded-lg font-bold transition-colors ${
            filter === "all"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:bg-muted"
          }`}
        >
          All Notifications ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("unread")}
          className={`text-xs px-3 py-1.5 rounded-lg font-bold transition-colors ${
            filter === "unread"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:bg-muted"
          }`}
        >
          Unread Alerts ({unreadCount})
        </button>
      </div>

      {/* Notifications List */}
      {loading ? (
        <div className="py-16 text-center text-muted-foreground text-xs flex items-center justify-center gap-2">
          <RefreshCw className="h-4 w-4 animate-spin text-primary" />
          Loading notifications...
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-12 text-center border-dashed border-border/80 space-y-2">
          <Bell className="h-10 w-10 mx-auto text-muted-foreground/40" />
          <h4 className="text-sm font-bold text-foreground">No notifications to show</h4>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {filter === "unread"
              ? "You have no unread notifications right now."
              : "When your queue shifts, a doctor schedules leave, or a prescription is issued, updates will appear here."}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const timeAgo = new Date(item.createdAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            });

            const isDoctorLeave = item.type === "DoctorLeave";

            return (
              <Card
                key={item._id}
                className={`p-4 border transition-all flex items-start gap-4 ${
                  item.isRead
                    ? "bg-card border-border/60 opacity-80"
                    : "bg-card border-primary/40 shadow-xs"
                } ${
                  isDoctorLeave && !item.isRead
                    ? "border-rose-300 dark:border-rose-900/60 bg-rose-50/20 dark:bg-rose-950/10"
                    : ""
                }`}
              >
                <div
                  className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                    isDoctorLeave
                      ? "bg-rose-500/10 border border-rose-500/20"
                      : item.type === "QueueShift"
                      ? "bg-amber-500/10 border border-amber-500/20"
                      : item.type === "PrescriptionIssued"
                      ? "bg-emerald-500/10 border border-emerald-500/20"
                      : "bg-primary/10 border border-primary/20"
                  }`}
                >
                  {getIcon(item.type)}
                </div>

                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-foreground">
                        {item.title}
                      </span>
                      {!item.isRead && (
                        <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse"></span>
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground font-medium">
                      {timeAgo}
                    </span>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {item.message}
                  </p>

                  <div className="flex items-center justify-between pt-1 gap-2 flex-wrap">
                    {/* Action Link */}
                    {item.actionUrl ? (
                      <Link
                        to={item.actionUrl}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                      >
                        <span>
                          {isDoctorLeave
                            ? "Reschedule Consultation"
                            : item.type === "PrescriptionIssued"
                            ? "View Prescription"
                            : "View Details"}
                        </span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    ) : (
                      <div></div>
                    )}

                    {/* Mark read button */}
                    {!item.isRead && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleMarkAsRead(item._id)}
                        className="text-[11px] h-6 px-2 text-muted-foreground hover:text-foreground"
                      >
                        Mark as read
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
