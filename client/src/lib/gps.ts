import { useCallback, useEffect, useRef, useState } from "react";

export interface LatLon {
  lat: number;
  lon: number;
}

export interface HoleGeo {
  green: LatLon;
  outline: LatLon[];
  /** Given directly by some data sources; otherwise worked out from the outline. */
  front?: LatLon;
  back?: LatLon;
}

export type CourseGeo = Record<number, HoleGeo>;

const EARTH_RADIUS_M = 6371000;
const YARDS_PER_METER = 1.09361;

export function distanceYards(a: LatLon, b: LatLon): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h)) * YARDS_PER_METER;
}

export interface GreenDistances {
  front: number | null;
  center: number;
  back: number | null;
}

/** Yards from `from` to the front, middle and back of a green. Front/back come
 * from the nearest/farthest point of the green's outline, so they're only
 * there when the green's shape is mapped. */
export function distancesToGreen(from: LatLon, hole: HoleGeo): GreenDistances {
  const center = distanceYards(from, hole.green);
  if (hole.front && hole.back) {
    // "Front" and "back" mean the near and far edges from where you're
    // standing, even if you come at the green from the side or the far end.
    const a = distanceYards(from, hole.front);
    const b = distanceYards(from, hole.back);
    return {
      front: Math.round(Math.min(center, a, b)),
      center: Math.round(center),
      back: Math.round(Math.max(center, a, b)),
    };
  }
  if (hole.outline.length < 3) return { front: null, center: Math.round(center), back: null };
  const edge = hole.outline.map((p) => distanceYards(from, p));
  return {
    front: Math.round(Math.min(center, ...edge)),
    center: Math.round(center),
    back: Math.round(Math.max(center, ...edge)),
  };
}

export type GpsStatus = "off" | "locating" | "on" | "denied" | "unavailable";

export interface GpsState {
  status: GpsStatus;
  position: LatLon | null;
  /** Meters, as reported by the phone. */
  accuracy: number | null;
}

const PREF_KEY = "buckets:gps";

export function gpsPreferred(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === "1";
  } catch {
    return false;
  }
}

/** This phone's own position, on demand. It's read only in the browser and
 * never sent anywhere — distances are worked out here, so nobody else in the
 * round (or on the server) ever sees where you are. */
export function useGps(): GpsState & { enable: () => void; disable: () => void } {
  const [state, setState] = useState<GpsState>({ status: "off", position: null, accuracy: null });
  const watchId = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
  }, []);

  const enable = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setState({ status: "unavailable", position: null, accuracy: null });
      return;
    }
    try {
      localStorage.setItem(PREF_KEY, "1");
    } catch {
      // storage blocked — works for this visit only
    }
    stop();
    setState((s) => ({ ...s, status: s.position ? "on" : "locating" }));
    watchId.current = navigator.geolocation.watchPosition(
      (pos) =>
        setState({
          status: "on",
          position: { lat: pos.coords.latitude, lon: pos.coords.longitude },
          accuracy: pos.coords.accuracy,
        }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          // Don't keep re-asking on every visit once the phone has said no.
          try {
            localStorage.removeItem(PREF_KEY);
          } catch {
            // ignore
          }
        }
        setState((s) =>
          err.code === err.PERMISSION_DENIED
            ? { status: "denied", position: null, accuracy: null }
            : // A timeout or a momentary no-signal shouldn't wipe a good reading.
              { ...s, status: s.position ? "on" : "unavailable" },
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  }, [stop]);

  const disable = useCallback(() => {
    stop();
    try {
      localStorage.removeItem(PREF_KEY);
    } catch {
      // ignore
    }
    setState({ status: "off", position: null, accuracy: null });
  }, [stop]);

  // Picking it up again on a later visit needs no extra tap once the phone
  // has already said yes.
  useEffect(() => {
    if (gpsPreferred()) enable();
    return stop;
  }, [enable, stop]);

  return { ...state, enable, disable };
}

const geoCache = new Map<string, CourseGeo | null>();
const geoPending = new Map<string, Promise<CourseGeo | null>>();

/** Green positions for the room's course (one lookup per course per visit). */
export function fetchCourseGeo(courseId: string): Promise<CourseGeo | null> {
  if (geoCache.has(courseId)) return Promise.resolve(geoCache.get(courseId)!);
  const pending = geoPending.get(courseId);
  if (pending) return pending;
  const job = fetch(`/api/course-holes?courseId=${encodeURIComponent(courseId)}`)
    .then((r) => (r.ok ? (r.json() as Promise<{ holes: Record<string, HoleGeo> | null }>) : { holes: null }))
    .then(({ holes }) => {
      const geo = holes ? (Object.fromEntries(Object.entries(holes).map(([k, v]) => [Number(k), v])) as CourseGeo) : null;
      // Only a real answer is remembered — a miss (a busy map server) can retry.
      if (geo) geoCache.set(courseId, geo);
      return geo;
    })
    .catch(() => null)
    .finally(() => geoPending.delete(courseId));
  geoPending.set(courseId, job);
  return job;
}

const surveyCache = new Map<string, number[]>();
const surveyPending = new Map<string, Promise<number[] | null>>();

/** Hole numbers of this course that have a green contour survey, or null when
 * unknown. Only a real answer is remembered, so a miss can retry. */
export function fetchSurveyedHoles(courseId: string): Promise<number[] | null> {
  const known = surveyCache.get(courseId);
  if (known) return Promise.resolve(known);
  const pending = surveyPending.get(courseId);
  if (pending) return pending;
  const job = fetch(`/api/green-contours/available?courseId=${encodeURIComponent(courseId)}`)
    .then((r) => (r.ok ? (r.json() as Promise<{ holes: number[] | null }>) : { holes: null }))
    .then(({ holes }) => {
      if (holes) surveyCache.set(courseId, holes);
      return holes;
    })
    .catch(() => null)
    .finally(() => surveyPending.delete(courseId));
  surveyPending.set(courseId, job);
  return job;
}
