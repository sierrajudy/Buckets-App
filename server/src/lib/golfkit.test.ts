import { describe, expect, it } from "vitest";
import { holesWithSurvey, nameScore, pickGolfkitCourse, placeOf, shapeContours, shouldAlertLowBalance } from "./golfkit.js";

const r = (id: string, name: string, holeGeometryAvailable = true) => ({ id, name, holeGeometryAvailable });

describe("nameScore", () => {
  it("treats punctuation, case and filler words as equal", () => {
    expect(nameScore("Corica Park Gc - North", "Corica Park GC – North")).toBe(1);
    expect(nameScore("Stonebrae (Tpc)", "Stonebrae (TPC)")).toBe(1);
  });

  it("keeps two courses at one club apart", () => {
    expect(nameScore("Corica Park Gc - North", "Corica Park GC – South")).toBe(0);
  });
});

describe("pickGolfkitCourse", () => {
  const corica = [r("1", "Corica Park GC – South"), r("2", "Corica Park GC – North"), r("3", "Corica Park GC – Par 3 Course", false)];

  it("picks the right course at a club with several", () => {
    expect(pickGolfkitCourse("Corica Park Gc - North", corica)?.id).toBe("2");
    expect(pickGolfkitCourse("Corica Park Gc - South", corica)?.id).toBe("1");
  });

  it("ignores courses with no hole positions", () => {
    expect(pickGolfkitCourse("Corica Park Gc - Par 3 Course", corica)).toBeNull();
  });

  it("refuses a different course at the same club rather than guess", () => {
    // Marina has no positions; Tony Lema does, but it isn't the course asked for.
    const monarch = [r("a", "Monarch Bay GC – Tony Lema"), r("b", "Monarch Bay GC – Marina", false)];
    expect(pickGolfkitCourse("Monarch Bay Gc - Marina", monarch)).toBeNull();
  });

  it("returns null for no results", () => {
    expect(pickGolfkitCourse("Anywhere", [])).toBeNull();
  });
});

describe("matching without a map position", () => {
  const results = [
    { id: "au", name: "The Metropolitan GC", city: "Melbourne", state: "AU-VIC", holeGeometryAvailable: true },
    { id: "us", name: "Metropolitan Golf Links", city: "Oakland", state: "CA", holeGeometryAvailable: true },
  ];

  it("only accepts a course in the same town and state", () => {
    expect(pickGolfkitCourse("Metropolitan Golf Club", results, { city: "Oakland", state: "CA" })?.id).toBe("us");
    expect(pickGolfkitCourse("Metropolitan Golf Club", results, { city: "Hayward", state: "CA" })).toBeNull();
  });

  it("reads the place from a course location, and treats Unknown as no place", () => {
    expect(placeOf("Alameda, CA, United States")).toEqual({ city: "Alameda", state: "CA" });
    expect(placeOf("Unknown, Unknown")).toBeNull();
    expect(placeOf(null)).toBeNull();
  });
});

describe("shouldAlertLowBalance", () => {
  const DAY = 24 * 60 * 60 * 1000;

  it("stays quiet while the balance is healthy", () => {
    expect(shouldAlertLowBalance(4_000_000, 200, 0, DAY * 5)).toBe(false);
  });

  it("alerts when the balance drops under a dollar", () => {
    expect(shouldAlertLowBalance(900_000, 200, 0, DAY * 5)).toBe(true);
  });

  it("alerts when GolfKit says there is no credit left", () => {
    expect(shouldAlertLowBalance(undefined, 402, 0, DAY * 5)).toBe(true);
  });

  it("sends at most one a day", () => {
    expect(shouldAlertLowBalance(100_000, 200, DAY * 5, DAY * 5 + 1000)).toBe(false);
    expect(shouldAlertLowBalance(100_000, 200, DAY * 5, DAY * 6 + 1000)).toBe(true);
  });
});

describe("shapeContours", () => {
  const threeD = {
    grid: {
      heightsCm: [
        [0, 5],
        [10, 20],
      ],
      greenMask: ["01", "11"],
      cornersLngLat: { nw: [-122.1, 37.2], ne: [-122.0, 37.2], se: [-122.0, 37.1], sw: [-122.1, 37.1] },
    },
    reliefOnGreenFt: 2.6,
    elevationAttribution: "Elevation: U.S. Geological Survey 3D Elevation Program",
  };
  const slope = { overallSlopePercent: 2.4, fallLine: { bearingDeg: 271, compass: "W", fallsToward: "left" } };

  it("keeps what the contour view needs", () => {
    const out = shapeContours(threeD, slope)!;
    expect(out.heightsCm).toEqual([[0, 5], [10, 20]]);
    expect(out.greenMask).toEqual(["01", "11"]);
    expect(out.reliefFt).toBe(2.6);
    expect(out.slope).toEqual({ percent: 2.4, fallBearingDeg: 271, compass: "W", fallsToward: "left" });
    expect(out.attribution).toBe("Elevation: U.S. Geological Survey 3D Elevation Program");
  });

  it("still works when the slope summary is missing", () => {
    expect(shapeContours(threeD, null)!.slope).toBeNull();
  });

  it("rejects a malformed height map instead of drawing nonsense", () => {
    expect(shapeContours({ grid: { heightsCm: [[1, 2], [3]], greenMask: ["11", "1"], cornersLngLat: threeD.grid.cornersLngLat } }, null)).toBeNull();
    expect(shapeContours({ grid: { heightsCm: [[1]], greenMask: ["1"] } }, null)).toBeNull();
    expect(shapeContours(null, null)).toBeNull();
  });
});

describe("holesWithSurvey", () => {
  it("lists only holes flagged as having a green survey", () => {
    const data = {
      holes: [
        { number: 1, coverage: { green3d: true } },
        { number: 2, coverage: { green3d: false } },
        { number: 3, coverage: { green3d: true } },
        { number: 4 },
      ],
    };
    expect(holesWithSurvey(data)).toEqual([1, 3]);
  });

  it("returns an empty list when no hole has one, and null when it can't tell", () => {
    expect(holesWithSurvey({ holes: [{ number: 1, coverage: { green3d: false } }] })).toEqual([]);
    expect(holesWithSurvey({ holes: [] })).toBeNull();
    expect(holesWithSurvey(null)).toBeNull();
  });
});
