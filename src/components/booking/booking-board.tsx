"use client";

import { Check, CircleAlert, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { WeekCell, WeekDay } from "@/db/queries/availability";
import { cn } from "@/lib/utils";

type Notice = { tone: "hold"; expiresAt: number } | { tone: "error"; message: string };

type FreeCell = Extract<WeekCell, { kind: "free" }>;
type Summary = { date: string; time: string; dayLabel: string; cell: FreeCell };

function formatMoney(cents: number, currency: string) {
  return `${(cents / 100).toFixed(0)} ${currency}`;
}

function formatCountdown(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function HoldCountdown({ expiresAt }: { expiresAt: number }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remaining = expiresAt - now;
  return (
    <>{remaining > 0 ? `Slot held for ${formatCountdown(remaining)}` : "Your hold has expired"}</>
  );
}

function Toast({ notice }: { notice: Notice }) {
  return (
    <div
      role="status"
      className="bg-card border-border flex w-full max-w-[300px] items-start gap-2.5 rounded-md border px-3.5 py-3 text-sm shadow-[0_4px_12px_rgba(0,0,0,0.1)]"
    >
      {notice.tone === "hold" ? (
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" />
      ) : (
        <CircleAlert className="text-destructive mt-0.5 size-4 shrink-0" />
      )}
      <span>
        {notice.tone === "hold" ? <HoldCountdown expiresAt={notice.expiresAt} /> : notice.message}
      </span>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function BookingBoard({
  courtId,
  courtName,
  userId,
  timezone,
  days,
  times,
  cells,
}: {
  courtId: string;
  courtName: string;
  userId: string;
  timezone: string;
  days: WeekDay[];
  times: string[];
  cells: Record<string, WeekCell>;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<{ date: string; time: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [held, setHeld] = useState<Summary | null>(null);

  const selectedCell = selected ? cells[`${selected.date} ${selected.time}`] : undefined;
  const selectedDay = selected ? days.find((day) => day.date === selected.date) : undefined;
  const isHeld = held !== null;
  const summary: Summary | null =
    held ??
    (selected && selectedCell?.kind === "free" && selectedDay
      ? { ...selected, dayLabel: selectedDay.longLabel, cell: selectedCell }
      : null);

  function select(date: string, time: string) {
    if (isHeld) return;
    setSelected({ date, time });
    setNotice(null);
  }

  async function book() {
    if (!summary) return;
    const booking = summary;
    setSubmitting(true);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courtId, userId, date: booking.date, time: booking.time }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        booking?: { holdExpiresAt: string | null };
      };
      if (response.ok && data.booking?.holdExpiresAt) {
        setHeld(booking);
        setNotice({ tone: "hold", expiresAt: new Date(data.booking.holdExpiresAt).getTime() });
      } else {
        setNotice({ tone: "error", message: data.error ?? "Something went wrong." });
        setSelected(null);
      }
    } catch {
      setNotice({ tone: "error", message: "Something went wrong." });
    } finally {
      setSubmitting(false);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {notice && <Toast notice={notice} />}

      <div className="flex flex-col items-start gap-6 lg:flex-row">
        <div className="w-full min-w-0 flex-1 overflow-x-auto">
          <div className="flex min-w-[640px] flex-col gap-1.5">
            <div className="flex gap-1.5 text-xs">
              <span className="text-muted-foreground w-14 shrink-0">Time</span>
              {days.map((day) => (
                <span key={day.date} className="min-w-0 flex-1">
                  {day.label}
                </span>
              ))}
            </div>

            {times.length === 0 && (
              <p className="text-muted-foreground py-6 text-sm">The club is closed all week.</p>
            )}

            {times.map((time) => (
              <div key={time} className="flex items-center gap-1.5">
                <span className="text-muted-foreground w-14 shrink-0 text-xs">{time}</span>
                {days.map((day) => {
                  const cell = cells[`${day.date} ${time}`] ?? { kind: "closed" };
                  const isSelected = selected?.date === day.date && selected.time === time;

                  if (held?.date === day.date && held.time === time) {
                    return (
                      <div
                        key={day.date}
                        className="bg-primary border-primary text-primary-foreground flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border py-3 text-xs"
                      >
                        <Check className="size-3.5" />
                        Held
                      </div>
                    );
                  }

                  if (cell.kind !== "free") {
                    return (
                      <div
                        key={day.date}
                        className="bg-muted border-border text-muted-foreground flex min-w-0 flex-1 items-center justify-center rounded-md border py-3 text-xs"
                      >
                        {cell.kind === "taken"
                          ? "Booked"
                          : cell.kind === "past"
                            ? "Past"
                            : "Closed"}
                      </div>
                    );
                  }

                  return (
                    <button
                      key={day.date}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`${day.longLabel}, ${time}, ${isSelected ? "selected" : "free"}`}
                      disabled={isHeld}
                      onClick={() => select(day.date, time)}
                      className={cn(
                        "flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border py-3 text-xs transition-colors",
                        isSelected
                          ? "bg-primary border-primary text-primary-foreground"
                          : "bg-card border-border hover:border-input",
                      )}
                    >
                      {isSelected && <Check className="size-3.5" />}
                      {isSelected ? "Selected" : "Free"}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <aside className="bg-card border-border flex w-full shrink-0 flex-col gap-2 rounded-lg border p-4 lg:w-[340px]">
          <h2 className="text-lg leading-[26px] font-medium">Your booking</h2>
          {summary ? (
            <>
              <SummaryRow label="Court" value={courtName} />
              <SummaryRow label="Date" value={summary.dayLabel} />
              <SummaryRow label="Time" value={`${summary.time}–${summary.cell.endTime}`} />
              <SummaryRow
                label="Rate"
                value={`${summary.cell.rateLabel} · ${formatMoney(summary.cell.ratePerHourCents, summary.cell.currency)} / h`}
              />
              <div className="flex justify-between gap-4 text-base">
                <span className="text-muted-foreground">Total</span>
                <span>{formatMoney(summary.cell.totalCents, summary.cell.currency)}</span>
              </div>
              <Button className="mt-1 h-10 w-full" disabled={submitting || isHeld} onClick={book}>
                {isHeld ? "Slot held" : submitting ? "Holding…" : "Continue"}
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground text-sm">Pick a free slot to see the price.</p>
          )}
          <p className="text-muted-foreground text-xs">
            Times shown in club local time ({timezone}).
          </p>
        </aside>
      </div>
    </div>
  );
}
