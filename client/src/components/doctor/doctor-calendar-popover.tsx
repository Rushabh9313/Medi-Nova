import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  Users,
} from "lucide-react";
import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";

interface BookedDateItem {
  date: string; // YYYY-MM-DD
  count: number;
  pending: number;
  completed: number;
}

interface DoctorCalendarPopoverProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (date: string) => void;
  bookedDates: BookedDateItem[];
}

export function DoctorCalendarPopover({
  selectedDate,
  onSelectDate,
  bookedDates,
}: DoctorCalendarPopoverProps) {
  const [open, setOpen] = useState(false);

  // Month navigation state
  const [viewDate, setViewDate] = useState(() => {
    return selectedDate ? new Date(selectedDate) : new Date();
  });

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const daysOfWeek = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

  // Create calendar grid for the month
  const calendarGrid = useMemo(() => {
    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 is Sun
    const adjustedFirstDay = (firstDayIndex + 6) % 7; // 0 is Mon
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const cells: {
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      booked?: BookedDateItem;
    }[] = [];

    // Prev month padding
    for (let i = adjustedFirstDay - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevMonth = month === 0 ? 11 : month - 1;
      const prevYear = month === 0 ? year - 1 : year;
      const dateStr = `${prevYear}-${String(prevMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({
        dateStr,
        dayNumber: d,
        isCurrentMonth: false,
      });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const booked = bookedDates.find((b) => b.date === dateStr);
      cells.push({
        dateStr,
        dayNumber: d,
        isCurrentMonth: true,
        booked,
      });
    }

    // Next month padding to fill complete weeks (rows of 7)
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const nextMonth = month === 11 ? 0 : month + 1;
      const nextYear = month === 11 ? year + 1 : year;
      const dateStr = `${nextYear}-${String(nextMonth + 1).padStart(2, "0")}-${String(i).padStart(2, "0")}`;
      cells.push({
        dateStr,
        dayNumber: i,
        isCurrentMonth: false,
      });
    }

    return cells;
  }, [year, month, bookedDates]);

  const prevMonth = () => {
    setViewDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setViewDate(new Date(year, month + 1, 1));
  };

  const todayStr = new Date().toISOString().split("T")[0];

  const formatHeaderLabel = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const currentSelectionBooked = bookedDates.find((b) => b.date === selectedDate);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-9 px-3 gap-2 border-border/70 bg-card hover:bg-card/80 text-xs shadow-2xs relative"
        >
          <CalendarIcon className="h-3.5 w-3.5 text-primary" />
          <span className="font-semibold text-foreground">
            {formatHeaderLabel(selectedDate)}
          </span>
          {currentSelectionBooked && currentSelectionBooked.count > 0 && (
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-80 p-3 shadow-xl rounded-2xl border-border/80 bg-card" align="end">
        <div className="space-y-3">
          {/* Calendar Header with Month/Year Navigation */}
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-bold text-foreground">
              {monthNames[month]} {year}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={prevMonth}
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={nextMonth}
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
            {daysOfWeek.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarGrid.map((cell, idx) => {
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === todayStr;
              const hasBookings = cell.booked && cell.booked.count > 0;

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    onSelectDate(cell.dateStr);
                    setOpen(false);
                  }}
                  className={`relative h-10 w-full rounded-xl flex flex-col items-center justify-center transition-all ${
                    !cell.isCurrentMonth ? "opacity-30 text-muted-foreground" : "text-foreground"
                  } ${
                    isSelected
                      ? "bg-primary text-primary-foreground font-bold shadow-xs scale-105 z-10"
                      : hasBookings
                      ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 font-semibold hover:bg-emerald-500/25"
                      : "hover:bg-secondary/60"
                  } ${isToday && !isSelected ? "ring-1 ring-primary/40 font-bold" : ""}`}
                >
                  <span className="text-xs leading-none">{cell.dayNumber}</span>

                  {/* Green indicator badge for days with appointments */}
                  {hasBookings && (
                    <span
                      className={`text-[9px] mt-0.5 px-1 rounded-full font-bold leading-none ${
                        isSelected
                          ? "bg-primary-foreground text-primary"
                          : "bg-emerald-500 text-white"
                      }`}
                    >
                      {cell.booked?.count} pt{cell.booked && cell.booked.count > 1 ? "s" : ""}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Footer Legend & Quick Actions */}
          <div className="pt-2 border-t border-border/40 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-2xs" />
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Green = Appointments Booked
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onSelectDate(todayStr);
                  setViewDate(new Date());
                  setOpen(false);
                }}
                className="text-primary hover:underline font-semibold"
              >
                Today
              </button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
