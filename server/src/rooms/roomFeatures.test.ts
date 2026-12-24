import { beforeAll, describe, expect, it } from "vitest";
import { registerCourse } from "./courses.js";
import { finalizeRound } from "./gameLogic.js";
import {
  addGuest,
  canStart,
  createRoom,
  joinRoom,
  serializeRoomState,
  recomputeAndMaybeFinish,
  removePlayer,
  setCourse,
  setGameMode,
  setSideGames,
  setWolfOrder,
  startGame,
} from "./roomStore.js";
import type { HoleResult, Player, Room } from "./types.js";

const COURSE_ID = "test-course-18";

beforeAll(() => {
  registerCourse({
    id: COURSE_ID,
    name: "Test Links",
    pars: Array.from({ length: 18 }, () => 4),
    yardages: Array.from({ length: 18 }, () => 400),
    handicaps: Array.from({ length: 18 }, (_, i) => i + 1),
    teeLabel: "White",
    totalYards: 7200,
    courseRating: 72,
    slopeRating: 130,
    location: null,
  });
});

/** A lobby room with `names.length` players (first is the host). */
function lobbyWith(names: string[]): { room: Room; players: Player[] } {
  const { room, player } = createRoom(names[0]);
  const players = [player];
  for (const n of names.slice(1)) {
    const res = joinRoom(room, n);
    if ("error" in res) throw new Error(res.error);
    players.push(res);
  }
  // Through setCourse (not by poking fields) so the hole entries get built.
  if (!setCourse(room, COURSE_ID)) throw new Error("test course not registered");
  return { room, players };
}

describe("wolf order", () => {
  const four = ["A", "B", "C", "D"];

  it("is rejected outside wolf mode", () => {
    const { room } = lobbyWith(four);
    expect(setWolfOrder(room, ["B", "A", "C", "D"])).toBe(false);
    expect(room.wolfOrder).toBeNull();
  });

  it("accepts a permutation of the four players and uses it at round start", () => {
    const { room } = lobbyWith(four);
    setGameMode(room, "wolf");
    expect(setWolfOrder(room, ["C", "A", "D", "B"])).toBe(true);
    expect(startGame(room)).toBe(true);
    expect(room.wolfOrder).toEqual(["C", "A", "D", "B"]);
  });

  it("rejects an order that isn't exactly the roster", () => {
    const { room } = lobbyWith(four);
    setGameMode(room, "wolf");
    expect(setWolfOrder(room, ["A", "A", "C", "D"])).toBe(false); // duplicate
    expect(setWolfOrder(room, ["A", "B", "C", "Z"])).toBe(false); // stranger
    expect(setWolfOrder(room, ["A", "B", "C"])).toBe(false); // too short
    expect(room.wolfOrder).toBeNull();
  });

  it("falls back to the roster order, last player wolf first, when never set", () => {
    const { room } = lobbyWith(four);
    setGameMode(room, "wolf");
    expect(startGame(room)).toBe(true);
    // Roster A,B,C,D: D tees off last so D is wolf on hole 1, then A, B, C.
    expect(room.wolfOrder).toEqual(["D", "A", "B", "C"]);
  });

  it("can be put back to the default with null", () => {
    const { room } = lobbyWith(four);
    setGameMode(room, "wolf");
    setWolfOrder(room, ["D", "C", "B", "A"]);
    expect(setWolfOrder(room, null)).toBe(true);
    expect(room.wolfOrder).toBeNull();
  });

  it("is wiped when the roster changes, so it can't go stale", () => {
    const { room, players } = lobbyWith(four);
    setGameMode(room, "wolf");
    setWolfOrder(room, ["D", "C", "B", "A"]);
    expect(room.wolfOrder).not.toBeNull();
    removePlayer(room, players[3].id);
    expect(room.wolfOrder).toBeNull();
  });

  it("is wiped when the mode changes", () => {
    const { room } = lobbyWith(four);
    setGameMode(room, "wolf");
    setWolfOrder(room, ["D", "C", "B", "A"]);
    setGameMode(room, "standard");
    expect(room.wolfOrder).toBeNull();
  });

  it("is exposed to clients", () => {
    const { room } = lobbyWith(four);
    setGameMode(room, "wolf");
    setWolfOrder(room, ["B", "C", "D", "A"]);
    expect(serializeRoomState(room).wolfOrder).toEqual(["B", "C", "D", "A"]);
  });
});

describe("side games", () => {
  it("default to both on", () => {
    const { room } = createRoom("A");
    expect(room.sideGames).toEqual({ buckets: true, pge: true });
  });

  it("can be switched off individually in the lobby", () => {
    const { room } = createRoom("A");
    expect(setSideGames(room, { pge: false })).toBe(true);
    expect(room.sideGames).toEqual({ buckets: true, pge: false });
    expect(setSideGames(room, { buckets: false })).toBe(true);
    expect(room.sideGames).toEqual({ buckets: false, pge: false });
  });

  it("are locked once the round has started", () => {
    const { room } = lobbyWith(["A", "B"]);
    expect(startGame(room)).toBe(true);
    expect(setSideGames(room, { buckets: false })).toBe(false);
    expect(room.sideGames.buckets).toBe(true);
  });
});

describe("scorecard mode", () => {
  it("starts with a single player", () => {
    const { room } = lobbyWith(["A"]);
    setGameMode(room, "scorecard");
    expect(canStart(room)).toBe(true);
  });

  it("starts with anywhere from one to four players", () => {
    for (const names of [["A"], ["A", "B"], ["A", "B", "C"], ["A", "B", "C", "D"]]) {
      const { room } = lobbyWith(names);
      setGameMode(room, "scorecard");
      expect(canStart(room)).toBe(true);
    }
  });

  it("still lets friends and guests fill the other seats", () => {
    const { room } = lobbyWith(["A"]);
    setGameMode(room, "scorecard");
    expect("error" in joinRoom(room, "B")).toBe(false);
    expect("error" in addGuest(room, "G")).toBe(false);
    expect(room.players).toHaveLength(3);
  });

  it("never goes to a putt-off, even if everyone ties", async () => {
    const { room } = lobbyWith(["A", "B"]);
    setGameMode(room, "scorecard");
    expect(startGame(room)).toBe(true);
    for (const entry of Object.values(room.entries)) {
      entry.strokes = { A: 4, B: 4 };
    }
    await recomputeAndMaybeFinish(room);
    expect(room.phase).toBe("playing");
  });

  it("the same all-tied round DOES go to a putt-off in Buckets mode", async () => {
    const { room } = lobbyWith(["A", "B"]);
    expect(startGame(room)).toBe(true);
    for (const entry of Object.values(room.entries)) {
      entry.strokes = { A: 4, B: 4 };
    }
    await recomputeAndMaybeFinish(room);
    expect(room.phase).toBe("puttoff");
  });

  it("finishes with no winner, no losers, and no ace win", () => {
    const hole: HoleResult = {
      holeNumber: 1,
      par: 4,
      yardage: 400,
      handicap: 1,
      strokes: { A: 1 },
      isBirdie: false,
      isEagle: false,
      isHoleInOne: true,
      holeInOnePlayers: ["A"],
      holeWinners: ["A"],
      holePoints: { A: 2 },
      bucketWinners: [],
      bucketPoints: { A: 0 },
      pgeEnabled: false,
      pgeWinners: [],
      pgePoints: { A: 0 },
      totalPoints: { A: 2 },
    };
    const round = finalizeRound({
      course: "Test Links",
      hostName: "A",
      players: ["A"],
      startingHole: 1,
      holes: [hole],
      holeInOnePlayer: "A",
      puttOffWinner: null,
      gameMode: "scorecard",
    });
    expect(round.gameMode).toBe("scorecard");
    expect(round.winners).toEqual([]);
    expect(round.losers).toEqual([]);
    expect(round.holeInOnePlayer).toBeNull();
    expect(round.puttOff.used).toBe(false);
  });
});
