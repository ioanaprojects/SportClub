import { and, eq, gt, inArray, lt } from "drizzle-orm";

import { db } from "@/db";
import { bookings, clubs, courts, pricingRules } from "@/db/schema";
import { resolveActiveRule } from "@/lib/pricing-overlap";
import { zonedTimeToUtc } from "@/lib/timezone";

const HOLD_MINUTES = 10;

export type CreateBookingInput = {
  courtId: string;
  userId: string;
  date: string;
  time: string;
};

export type CreateBookingResult =
  | { ok: true; booking: { id: string; startsAt: Date; endsAt: Date; holdExpiresAt: Date | null } }
  | { ok: false; error: string };

function dayOfWeekOf(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)).getUTCDay();
}

export async function createBooking(input: CreateBookingInput): Promise<CreateBookingResult> {
  const [court] = await db
    .select({
      id: courts.id,
      clubId: courts.clubId,
      sportId: courts.sportId,
      slotMinutes: courts.slotMinutes,
      timezone: clubs.timezone,
    })
    .from(courts)
    .innerJoin(clubs, eq(clubs.id, courts.clubId))
    .where(eq(courts.id, input.courtId));
  if (!court) return { ok: false, error: "Court not found." };

  const startsAt = zonedTimeToUtc(input.date, input.time, court.timezone);
  const endsAt = new Date(startsAt.getTime() + court.slotMinutes * 60_000);
  const now = new Date();

  const [existing] = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        eq(bookings.courtId, court.id),
        lt(bookings.startsAt, endsAt),
        gt(bookings.endsAt, startsAt),
        inArray(bookings.status, ["pending", "confirmed"]),
      ),
    )
    .limit(1);
  if (existing) return { ok: false, error: "Slot is already booked." };

  const rules = await db
    .select({
      sportId: pricingRules.sportId,
      daysOfWeek: pricingRules.daysOfWeek,
      startTime: pricingRules.startTime,
      endTime: pricingRules.endTime,
      pricePerHourCents: pricingRules.pricePerHourCents,
      currency: pricingRules.currency,
    })
    .from(pricingRules)
    .where(eq(pricingRules.clubId, court.clubId));

  const rule = resolveActiveRule(
    { dayOfWeek: dayOfWeekOf(input.date), time: input.time, sportId: court.sportId },
    rules,
  );
  if (!rule) return { ok: false, error: "No price is set for this slot." };

  const [booking] = await db
    .insert(bookings)
    .values({
      courtId: court.id,
      userId: input.userId,
      startsAt,
      endsAt,
      status: "pending",
      priceCents: Math.round((rule.pricePerHourCents * court.slotMinutes) / 60),
      currency: rule.currency,
      holdExpiresAt: new Date(now.getTime() + HOLD_MINUTES * 60_000),
    })
    .returning({
      id: bookings.id,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      holdExpiresAt: bookings.holdExpiresAt,
    });
  if (!booking) return { ok: false, error: "Booking could not be created." };

  return { ok: true, booking };
}
