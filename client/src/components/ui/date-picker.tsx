"use client";

import { useId, useMemo, useState, type ComponentProps } from "react";
import { format, isValid, parseISO, startOfDay } from "date-fns";
import { CalendarDays, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { hospitalDate } from "@/lib/hospital-date";
import { Button } from "@/components/ui/button";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useIsMobile } from "@/hooks/use-mobile";

type Precision = "day" | "month" | "year";
const patterns = { day: "dd/MM/yyyy", month: "MM/yyyy", year: "yyyy" };
const canonical = { day: "yyyy-MM-dd", month: "yyyy-MM", year: "yyyy" };

function readDate(text: string, precision: Precision) {
  let iso = text.trim();
  if (precision === "day")
    iso = iso.replace(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
      (_, d: string, m: string, y: string) =>
        y + "-" + m.padStart(2, "0") + "-" + d.padStart(2, "0"),
    );
  if (precision === "month")
    iso = iso.replace(
      /^(\d{1,2})\/(\d{4})$/,
      (_, m: string, y: string) => y + "-" + m.padStart(2, "0"),
    );
  const date = parseISO(iso);
  return isValid(date) && format(date, canonical[precision]) === iso ? date : undefined;
}

export interface DatePickerProps {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  minDate?: Date | string;
  maxDate?: Date | string;
  disabled?: boolean;
  clearable?: boolean;
  precision?: Precision;
  bookedDays?: ReadonlyMap<string, number>;
}

export function DatePicker({
  id,
  value = "",
  onChange,
  placeholder = "Select date",
  className,
  minDate,
  maxDate,
  disabled,
  clearable,
  precision = "day",
  bookedDays,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [month, setMonth] = useState(new Date());
  const entryId = useId();
  const selected = readDate(value, precision);
  const lower =
    minDate === undefined
      ? undefined
      : startOfDay(typeof minDate === "string" ? parseISO(minDate) : minDate);
  const upper =
    maxDate === undefined
      ? undefined
      : startOfDay(typeof maxDate === "string" ? parseISO(maxDate) : maxDate);
  const today = parseISO(hospitalDate());
  const startYear = lower?.getFullYear() ?? Math.min(1900, month.getFullYear());
  const endYear = upper?.getFullYear() ?? Math.max(today.getFullYear() + 100, month.getFullYear());
  const allowed = (date: Date) => (!lower || date >= lower) && (!upper || date <= upper);

  function changeOpen(next: boolean) {
    if (next) {
      const current = selected ?? today;
      setMonth(lower && current < lower ? lower : upper && current > upper ? upper : current);
      setDraft(selected ? format(selected, patterns[precision]) : "");
      setError("");
    }
    setOpen(next);
  }

  function choose(date: Date) {
    onChange?.(format(date, canonical[precision]));
    setOpen(false);
  }

  function applyTyped() {
    const date = readDate(draft, precision);
    if (!date) setError("Enter a valid " + patterns[precision].toUpperCase() + ".");
    else if (lower && date < lower)
      setError("Choose " + format(lower, patterns[precision]) + " or later.");
    else if (upper && date > upper)
      setError("Choose " + format(upper, patterns[precision]) + " or earlier.");
    else choose(date);
  }

  const components = useMemo(
    () =>
      bookedDays
        ? {
            DayButton: ({ children, ...props }: ComponentProps<typeof CalendarDayButton>) => {
              const count = bookedDays.get(format(props.day.date, "yyyy-MM-dd"));
              return (
                <CalendarDayButton
                  {...props}
                  aria-label={
                    count
                      ? props["aria-label"] + ", " + count + " appointments"
                      : props["aria-label"]
                  }
                >
                  {children}
                  {!!count && (
                    <small className="rounded bg-emerald-100 px-1 text-[9px] leading-tight text-emerald-900">
                      {count}
                    </small>
                  )}
                </CalendarDayButton>
              );
            },
          }
        : {},
    [bookedDays],
  );

  const mobile = useIsMobile();
  const Root = mobile ? Dialog : Popover;
  const Trigger = mobile ? DialogTrigger : PopoverTrigger;
  const Panel = mobile ? DialogContent : PopoverContent;
  return (
    <Root open={open} onOpenChange={changeOpen}>
      <Trigger asChild>
        <Button
          type="button"
          id={id}
          variant="outline"
          disabled={disabled}
          aria-label={placeholder + (selected ? ", " + format(selected, patterns[precision]) : "")}
          className={cn(
            "h-10 w-full min-w-0 justify-between gap-2 rounded-xl bg-background px-3 text-sm font-normal",
            className,
          )}
        >
          <CalendarDays className="shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate text-left">
            {selected
              ? format(
                  selected,
                  precision === "day"
                    ? "dd MMM yyyy"
                    : precision === "month"
                      ? "MMMM yyyy"
                      : "yyyy",
                )
              : placeholder}
          </span>
          {!!bookedDays?.get(value) && (
            <span className="size-2 shrink-0 rounded-full bg-emerald-600" />
          )}
          <ChevronDown className="shrink-0 text-muted-foreground" />
        </Button>
      </Trigger>
      <Panel
        {...(mobile
          ? { "aria-describedby": undefined }
          : { align: "start" as const, collisionPadding: 8 })}
        aria-label={placeholder}
        tabIndex={-1}
        onOpenAutoFocus={(event) => {
          if (
            window.matchMedia("(pointer: coarse)").matches &&
            event.currentTarget instanceof HTMLElement
          ) {
            event.preventDefault();
            event.currentTarget.focus({ preventScroll: true });
          }
        }}
        className={cn(
          "block overflow-y-auto rounded-2xl border-border bg-card p-3 shadow-lg",
          mobile
            ? "max-w-xs p-4"
            : "max-h-[var(--radix-popover-content-available-height)] w-72 max-w-[calc(100vw-1rem)]",
        )}
      >
        {mobile && (
          <DialogTitle className="mb-3 pr-7 text-base">
            {placeholder.replace(/\.{3}$/, "")}
          </DialogTitle>
        )}
        <label htmlFor={entryId} className="text-xs font-semibold">
          Type {precision === "day" ? "date" : precision} ({patterns[precision].toUpperCase()})
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id={entryId}
            autoComplete="off"
            value={draft}
            placeholder={patterns[precision].toUpperCase()}
            aria-invalid={!!error}
            aria-describedby={error ? entryId + "-error" : undefined}
            className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-base focus-visible:outline-primary"
            onChange={(e) => {
              setDraft(e.target.value);
              setError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyTyped();
              }
            }}
          />
          <Button type="button" size="sm" onClick={applyTyped}>
            Apply
          </Button>
        </div>
        {error && (
          <p id={entryId + "-error"} role="alert" className="mt-1 text-xs text-destructive">
            {error}
          </p>
        )}
        {precision === "day" ? (
          <Calendar
            mode="single"
            weekStartsOn={1}
            captionLayout="dropdown"
            month={month}
            onMonthChange={setMonth}
            startMonth={lower ?? new Date(startYear, 0, 1)}
            endMonth={upper ?? new Date(endYear, 11, 31)}
            selected={selected}
            onSelect={(date) => date && choose(date)}
            disabled={(date) => !allowed(date)}
            components={components}
            className="mx-auto mt-2 max-w-full rounded-xl bg-card p-1"
          />
        ) : (
          <div className="mt-3">
            <select
              aria-label="Choose year"
              value={month.getFullYear()}
              className="h-9 w-full rounded-lg border bg-background px-2"
              onChange={(e) => {
                const date = new Date(Number(e.target.value), month.getMonth(), 1);
                if (precision === "year") choose(date);
                else setMonth(date);
              }}
            >
              {Array.from({ length: endYear - startYear + 1 }, (_, i) => startYear + i).map(
                (year) => (
                  <option key={year}>{year}</option>
                ),
              )}
            </select>
            {precision === "month" && (
              <div className="mt-2 grid grid-cols-3 gap-1">
                {Array.from({ length: 12 }, (_, i) => new Date(month.getFullYear(), i, 1)).map(
                  (date) => (
                    <Button
                      key={date.getMonth()}
                      type="button"
                      size="sm"
                      variant={format(date, "yyyy-MM") === value ? "default" : "ghost"}
                      disabled={!allowed(date)}
                      onClick={() => choose(date)}
                    >
                      {format(date, "MMM")}
                    </Button>
                  ),
                )}
              </div>
            )}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t pt-2">
          {bookedDays && (
            <span className="text-xs text-emerald-700">Green counts show booked visits</span>
          )}
          {allowed(today) && (
            <Button type="button" variant="secondary" size="sm" onClick={() => choose(today)}>
              {precision === "day" ? "Today" : precision === "month" ? "This month" : "This year"}
            </Button>
          )}
          {clearable && value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange?.("");
                setOpen(false);
              }}
            >
              Clear
            </Button>
          )}
        </div>
      </Panel>
    </Root>
  );
}
