import { useMemo } from "react";
import { DatePicker } from "@/components/ui/date-picker";

interface BookedDateItem {
  date: string;
  count: number;
}

export function DoctorCalendarPopover({
  selectedDate,
  onSelectDate,
  bookedDates,
}: {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  bookedDates: BookedDateItem[];
}) {
  const bookedDays = useMemo(
    () => new Map(bookedDates.map((day) => [day.date, day.count])),
    [bookedDates],
  );
  return (
    <DatePicker
      value={selectedDate}
      onChange={onSelectDate}
      bookedDays={bookedDays}
      placeholder="Select consultation date"
      className="w-auto"
    />
  );
}
