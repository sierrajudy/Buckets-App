import { describe, expect, it } from "vitest";
import { buildCourseGeo, distanceMeters } from "./courseHoles.js";

const way = (tags: Record<string, string>, pts: [number, number][]) => ({
  type: "way",
  tags,
  geometry: pts.map(([lat, lon]) => ({ lat, lon })),
});

// ~0.0003 degrees of latitude is about 33 m.
const greenAt = (lat: number, lon: number) =>
  way({ golf: "green" }, [
    [lat + 0.0001, lon - 0.0001],
    [lat + 0.0001, lon + 0.0001],
    [lat - 0.0001, lon + 0.0001],
    [lat - 0.0001, lon - 0.0001],
    [lat + 0.0001, lon - 0.0001],
  ]);

const center = { lat: 37.0, lon: -122.0 };

describe("buildCourseGeo", () => {
  it("uses the green's middle and outline for a hole drawn tee to green", () => {
    const geo = buildCourseGeo(
      [way({ golf: "hole", ref: "1" }, [[37.0, -122.0], [37.002, -122.0]]), greenAt(37.002, -122.0)],
      center,
    );
    expect(geo[1].green.lat).toBeCloseTo(37.002, 5);
    expect(geo[1].outline.length).toBe(5);
  });

  it("finds the green even when the hole line was drawn green to tee", () => {
    const geo = buildCourseGeo(
      [way({ golf: "hole", ref: "2" }, [[37.002, -122.0], [37.0, -122.0]]), greenAt(37.002, -122.0)],
      center,
    );
    expect(geo[2].green.lat).toBeCloseTo(37.002, 5);
  });

  it("falls back to the end of the hole line when no green is mapped", () => {
    const geo = buildCourseGeo([way({ golf: "hole", ref: "3" }, [[37.0, -122.0], [37.002, -122.001]])], center);
    expect(geo[3].green).toEqual({ lat: 37.002, lon: -122.001 });
    expect(geo[3].outline).toEqual([]);
  });

  it("keeps the hole nearest the club when two courses share a hole number", () => {
    const geo = buildCourseGeo(
      [
        way({ golf: "hole", ref: "4" }, [[37.0, -122.0], [37.001, -122.0]]),
        way({ golf: "hole", ref: "4" }, [[37.01, -122.0], [37.011, -122.0]]),
      ],
      center,
    );
    expect(geo[4].green.lat).toBeCloseTo(37.001, 5);
  });

  it("ignores holes without a usable number", () => {
    const geo = buildCourseGeo(
      [way({ golf: "hole" }, [[37.0, -122.0], [37.001, -122.0]]), way({ golf: "hole", ref: "x" }, [[37.0, -122.0], [37.001, -122.0]])],
      center,
    );
    expect(geo).toEqual({});
  });
});

describe("distanceMeters", () => {
  it("is about 111 km per degree of latitude", () => {
    expect(distanceMeters({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeGreaterThan(110000);
    expect(distanceMeters({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeLessThan(112500);
  });
});
