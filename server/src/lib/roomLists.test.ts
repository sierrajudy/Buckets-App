import { describe, expect, it } from "vitest";
import { createRoom } from "../rooms/roomStore.js";
import { roundInvolvesAnyone, selectWatchableRooms } from "./roomLists.js";
import type { Room, RoomPhase } from "../rooms/types.js";

function roomAt(phase: RoomPhase, createdAt: number, connected = true): Room {
  const { room } = createRoom(`host-${Math.random()}`);
  room.phase = phase;
  room.createdAt = createdAt;
  room.players[0].connected = connected;
  return room;
}

describe("selectWatchableRooms", () => {
  it("never returns more than 5 by default", () => {
    const rooms = Array.from({ length: 12 }, (_, i) => roomAt("playing", i));
    expect(selectWatchableRooms(rooms)).toHaveLength(5);
  });

  it("only offers games being played right now", () => {
    const rooms = [
      roomAt("lobby", 100),
      roomAt("celebration", 90),
      roomAt("playing", 10),
      roomAt("puttoff", 20),
    ];
    expect(selectWatchableRooms(rooms).map((r) => r.phase)).toEqual(["puttoff", "playing"]);
  });

  it("leaves out a game nobody is connected to anymore", () => {
    const abandoned = roomAt("playing", 50, false);
    const live = roomAt("playing", 10, true);
    expect(selectWatchableRooms([abandoned, live])).toEqual([live]);
  });

  it("lists the newest live game first", () => {
    const older = roomAt("playing", 10);
    const newer = roomAt("playing", 20);
    expect(selectWatchableRooms([older, newer])).toEqual([newer, older]);
  });

  it("many finished rooms never crowd out a live one", () => {
    const live = roomAt("playing", 1);
    const finished = Array.from({ length: 8 }, (_, i) => roomAt("celebration", 100 + i));
    expect(selectWatchableRooms([...finished, live])).toEqual([live]);
  });
});

describe("roundInvolvesAnyone", () => {
  const names = new Set(["Me", "Friend"]);

  it("matches a round the user played", () => {
    expect(roundInvolvesAnyone(["Me", "Stranger"], names)).toBe(true);
  });

  it("matches a round only a friend played", () => {
    expect(roundInvolvesAnyone(["Friend", "Stranger"], names)).toBe(true);
  });

  it("ignores rounds between strangers", () => {
    expect(roundInvolvesAnyone(["Stranger", "Other"], names)).toBe(false);
  });
});
