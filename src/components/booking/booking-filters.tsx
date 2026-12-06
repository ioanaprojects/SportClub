"use client";

import { useRouter } from "next/navigation";

import type { BookableCourt } from "@/db/queries/availability";

export function BookingFilters({
  courts,
  players,
  courtId,
  userId,
  weekStart,
}: {
  courts: BookableCourt[];
  players: { id: string; name: string | null }[];
  courtId: string;
  userId: string;
  weekStart: string;
}) {
  const router = useRouter();

  function go(next: { court?: string; player?: string }) {
    const params = new URLSearchParams({
      court: next.court ?? courtId,
      player: next.player ?? userId,
      start: weekStart,
    });
    router.push(`/booking?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs">Court</span>
        <select
          value={courtId}
          onChange={(event) => go({ court: event.target.value })}
          className="bg-card border-border h-9 rounded-md border px-2.5"
        >
          {courts.map((court) => (
            <option key={court.id} value={court.id}>
              {court.clubName} · {court.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs">Booking as</span>
        <select
          value={userId}
          onChange={(event) => go({ player: event.target.value })}
          className="bg-card border-border h-9 rounded-md border px-2.5"
        >
          {players.map((player) => (
            <option key={player.id} value={player.id}>
              {player.name ?? "Unnamed player"}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
