import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { BookingBoard } from "@/components/booking/booking-board";
import { BookingFilters } from "@/components/booking/booking-filters";
import { SiteHeader } from "@/components/site-header";
import { getCourtWeek, listBookableCourts, listPlayers } from "@/db/queries/availability";

export const dynamic = "force-dynamic";

function single(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function bookingHref(court: string, player: string, start: string) {
  return `/booking?${new URLSearchParams({ court, player, start }).toString()}`;
}

export default async function BookingPage({ searchParams }: PageProps<"/booking">) {
  const params = await searchParams;
  const [courtOptions, players] = await Promise.all([listBookableCourts(), listPlayers()]);

  const courtId = single(params.court) ?? courtOptions[0]?.id ?? null;
  const userId = single(params.player) ?? players[0]?.id ?? null;
  const week = courtId ? await getCourtWeek(courtId, single(params.start)) : null;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-8">
        {!week || !userId ? (
          <p className="text-muted-foreground">No court to show.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-muted-foreground text-sm">
                  {week.court.clubName} · {week.court.sportName}
                </p>
                <h1 className="text-[28px] leading-9 font-medium">{week.court.name}</h1>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <BookingFilters
                  courts={courtOptions}
                  players={players}
                  courtId={week.court.id}
                  userId={userId}
                  weekStart={week.weekStart}
                />
                <div className="flex gap-1">
                  <Link
                    href={bookingHref(week.court.id, userId, week.previousWeek)}
                    aria-label="Previous 7 days"
                    className="bg-card border-border hover:border-input flex size-9 items-center justify-center rounded-md border"
                  >
                    <ChevronLeft className="size-4" />
                  </Link>
                  <Link
                    href={bookingHref(week.court.id, userId, week.nextWeek)}
                    aria-label="Next 7 days"
                    className="bg-card border-border hover:border-input flex size-9 items-center justify-center rounded-md border"
                  >
                    <ChevronRight className="size-4" />
                  </Link>
                </div>
              </div>
            </div>

            <BookingBoard
              key={`${week.court.id}-${week.weekStart}-${userId}`}
              courtId={week.court.id}
              courtName={week.court.name}
              userId={userId}
              timezone={week.court.timezone}
              days={week.days}
              times={week.times}
              cells={week.cells}
            />

            <section className="bg-card border-border rounded-lg border p-4">
              <h2 className="mb-3 text-lg leading-[26px] font-medium">Bookings this week</h2>
              {week.bookings.length === 0 ? (
                <p className="text-muted-foreground text-sm">No bookings yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-muted-foreground text-left text-xs">
                    <tr className="border-border border-b">
                      <th className="py-2 pr-6 font-normal">Date</th>
                      <th className="py-2 pr-6 font-normal">Time</th>
                      <th className="py-2 pr-6 font-normal">Player</th>
                      <th className="py-2 font-normal">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {week.bookings.map((booking) => (
                      <tr key={booking.id} className="border-border border-b last:border-0">
                        <td className="py-2 pr-6">
                          {week.days.find((day) => day.date === booking.date)?.longLabel ??
                            booking.date}
                        </td>
                        <td className="py-2 pr-6">
                          {booking.startTime}–{booking.endTime}
                        </td>
                        <td className="py-2 pr-6">{booking.playerName ?? "Unknown"}</td>
                        <td className="py-2">
                          <span className="bg-muted rounded-sm px-2 py-0.5 text-xs capitalize">
                            {booking.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
