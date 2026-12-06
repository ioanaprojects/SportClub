"use client";

import { ChevronDown } from "lucide-react";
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
        <span className="relative">
          <select
            value={courtId}
            onChange={(event) => go({ court: event.target.value })}
            className="bg-card border-border h-9 w-full appearance-none rounded-md border pr-9 pl-2.5"
          >
            {courts.map((court) => (
              <option key={court.id} value={court.id}>
                {court.clubName} · {court.name}
              </option>
            ))}
          </select>
          <ChevronDown className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
        </span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs">Booking as</span>
        <span className="relative">
          <select
            value={userId}
            onChange={(event) => go({ player: event.target.value })}
            className="bg-card border-border h-9 w-full appearance-none rounded-md border pr-9 pl-2.5"
          >
            {players.map((player) => (
              <option key={player.id} value={player.id}>
                {player.name ?? "Unnamed player"}
              </option>
            ))}
          </select>
          <ChevronDown className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
        </span>
      </label>
    </div>
  );
}
