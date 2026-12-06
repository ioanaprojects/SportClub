import { and, asc, eq, gt, lt } from "drizzle-orm";

import { db } from "@/db";
import { bookings, clubs, courts, openingHours, pricingRules, sports, users } from "@/db/schema";
import { resolveActiveRule } from "@/lib/pricing-overlap";
import { buildWeekSlots } from "@/lib/slot-grid";
import { zonedTimeToUtc } from "@/lib/timezone";

export type BookableCourt = {
  id: string;
  name: string;
  clubName: string;
  sportName: string;
};

export type WeekCell =
  | { kind: "closed" }
  | { kind: "past" }
  | { kind: "taken" }
  | {
      kind: "free";
      endTime: string;
      rateLabel: string;
      ratePerHourCents: number;
      currency: string;
      totalCents: number;
    };

export type WeekDay = { date: string; label: string; longLabel: string };

export type WeekBooking = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  playerName: string | null;
};

export type CourtWeek = {
  court: { id: string; name: string; clubName: string; sportName: string; timezone: string };
  weekStart: string;
  previousWeek: string;
  nextWeek: string;
  days: WeekDay[];
  times: string[];
  cells: Record<string, WeekCell>;
  bookings: WeekBooking[];
};

export async function listBookableCourts(): Promise<BookableCourt[]> {
  return db
    .select({
      id: courts.id,
      name: courts.name,
      clubName: clubs.name,
      sportName: sports.name,
    })
    .from(courts)
    .innerJoin(clubs, eq(clubs.id, courts.clubId))
    .innerJoin(sports, eq(sports.id, courts.sportId))
    .where(and(eq(courts.isActive, true), eq(clubs.isPublished, true)))
    .orderBy(asc(clubs.name), asc(courts.name))
    .limit(30);
}

export async function listPlayers() {
  return db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.role, "player"))
    .orderBy(asc(users.name))
    .limit(10);
}

export function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + days))
    .toISOString()
    .slice(0, 10);
}

function formatDay(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

function localTime(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(instant);
}

function localDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(instant);
}

export async function getCourtWeek(
  courtId: string,
  start: string | null,
): Promise<CourtWeek | null> {
  const [court] = await db
    .select({
      id: courts.id,
      name: courts.name,
      clubId: courts.clubId,
      sportId: courts.sportId,
      slotMinutes: courts.slotMinutes,
      clubName: clubs.name,
      sportName: sports.name,
      timezone: clubs.timezone,
    })
    .from(courts)
    .innerJoin(clubs, eq(clubs.id, courts.clubId))
    .innerJoin(sports, eq(sports.id, courts.sportId))
    .where(eq(courts.id, courtId));
  if (!court) return null;

  const weekStart = start ?? todayIn(court.timezone);
  const rangeStart = zonedTimeToUtc(weekStart, "00:00", court.timezone);
  const rangeEnd = zonedTimeToUtc(addDays(weekStart, 7), "00:00", court.timezone);

  const [hours, weekBookings, rules] = await Promise.all([
    db
      .select({
        dayOfWeek: openingHours.dayOfWeek,
        opensAt: openingHours.opensAt,
        closesAt: openingHours.closesAt,
      })
      .from(openingHours)
      .where(eq(openingHours.clubId, court.clubId)),
    db
      .select({
        id: bookings.id,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        status: bookings.status,
        holdExpiresAt: bookings.holdExpiresAt,
        playerName: users.name,
      })
      .from(bookings)
      .leftJoin(users, eq(users.id, bookings.userId))
      .where(
        and(
          eq(bookings.courtId, court.id),
          lt(bookings.startsAt, rangeEnd),
          gt(bookings.endsAt, rangeStart),
        ),
      )
      .orderBy(asc(bookings.startsAt), asc(bookings.createdAt)),
    db
      .select({
        label: pricingRules.label,
        sportId: pricingRules.sportId,
        daysOfWeek: pricingRules.daysOfWeek,
        startTime: pricingRules.startTime,
        endTime: pricingRules.endTime,
        pricePerHourCents: pricingRules.pricePerHourCents,
        currency: pricingRules.currency,
      })
      .from(pricingRules)
      .where(eq(pricingRules.clubId, court.clubId)),
  ]);

  const now = new Date();
  const blocking = weekBookings.filter(
    (booking) =>
      booking.status === "confirmed" ||
      (booking.status === "pending" &&
        booking.holdExpiresAt !== null &&
        booking.holdExpiresAt > now),
  );

  const week = buildWeekSlots({
    weekStart,
    timezone: court.timezone,
    slotMinutes: court.slotMinutes,
    openingHours: hours,
    bookings: blocking,
  });

  const cells: Record<string, WeekCell> = {};
  const times = new Set<string>();

  for (const day of week) {
    for (const slot of day.slots) {
      times.add(slot.time);
      const key = `${day.date} ${slot.time}`;
      if (slot.status === "taken") {
        cells[key] = { kind: "taken" };
        continue;
      }

      const slotStart = zonedTimeToUtc(day.date, slot.time, court.timezone);
      if (slotStart <= now) {
        cells[key] = { kind: "past" };
        continue;
      }

      const rule = resolveActiveRule(
        { dayOfWeek: day.dayOfWeek, time: slot.time, sportId: court.sportId },
        rules,
      );
      if (!rule) {
        cells[key] = { kind: "closed" };
        continue;
      }

      const slotEnd = new Date(slotStart.getTime() + court.slotMinutes * 60_000);
      cells[key] = {
        kind: "free",
        endTime: localTime(slotEnd, court.timezone),
        rateLabel: rule.label,
        ratePerHourCents: rule.pricePerHourCents,
        currency: rule.currency,
        totalCents: Math.round((rule.pricePerHourCents * court.slotMinutes) / 60),
      };
    }
  }

  return {
    court: {
      id: court.id,
      name: court.name,
      clubName: court.clubName,
      sportName: court.sportName,
      timezone: court.timezone,
    },
    weekStart,
    previousWeek: addDays(weekStart, -7),
    nextWeek: addDays(weekStart, 7),
    days: week.map((day) => ({
      date: day.date,
      label: formatDay(day.date, { weekday: "short", day: "numeric" }),
      longLabel: formatDay(day.date, { weekday: "short", day: "numeric", month: "short" }),
    })),
    times: [...times].sort(),
    cells,
    bookings: weekBookings.map((booking) => ({
      id: booking.id,
      date: localDate(booking.startsAt, court.timezone),
      startTime: localTime(booking.startsAt, court.timezone),
      endTime: localTime(booking.endsAt, court.timezone),
      status: booking.status,
      playerName: booking.playerName,
    })),
  };
}
