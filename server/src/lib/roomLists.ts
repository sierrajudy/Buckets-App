import type { Room } from "../rooms/types.js";

/** Most rooms either Home list will ever show — see routes/rooms.ts. */
export const MAX_ROOMS_LISTED = 5;

/** Which rooms the "Watch a live game" list offers: only games actually
 * being played right now — in progress (or in a putt-off) AND with at least
 * one player still connected — newest first, cut off at `limit`. Finished
 * ("celebration") rooms stay in memory indefinitely and abandoned rounds
 * linger until the 24-hour cleanup, so without both filters the list just
 * piled up with games nobody was playing anymore. */
export function selectWatchableRooms(rooms: Room[], limit: number = MAX_ROOMS_LISTED): Room[] {
  return rooms
    .filter((r) => (r.phase === "playing" || r.phase === "puttoff") && r.players.some((p) => p.connected))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

/** Whether a finished round belongs on someone's "recent finished games":
 * they played in it, or a friend of theirs did. Rounds only record players by
 * name (not account id), so this matches on names — same as every other
 * round-history lookup. */
export function roundInvolvesAnyone(roundPlayers: string[], names: Set<string>): boolean {
  return roundPlayers.some((name) => names.has(name));
}
