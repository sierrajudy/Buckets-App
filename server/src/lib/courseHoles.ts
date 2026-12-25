/** Where each hole's green is, for the "how far am I" distance on the
 * scorecard. GolfCourseAPI has par/yardage but no hole positions, so this
 * reads them from OpenStreetMap (golf=hole lines and golf=green outlines),
 * which volunteers have mapped for a lot of courses. Coverage varies — a
 * course nobody mapped just gets no distances, never an error screen. */
import { getGolfkitGeo, golfkitConfigured } from "./golfkit.js";

export interface LatLon {
  lat: number;
  lon: number;
}

export interface HoleGeo {
  /** Middle of the green. */
  green: LatLon;
  /** The green's outline when it's mapped, so the client can work out front
   * and back of the green too. Empty when only the hole line is known. */
  outline: LatLon[];
  /** Explicit front/back of the green when the data source gives them
   * (GolfKit does), used instead of working them out from the outline. */
  front?: LatLon;
  back?: LatLon;
}

export type CourseGeo = Record<number, HoleGeo>;

interface OsmWay {
  type: string;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

const EARTH_RADIUS_M = 6371000;

export function distanceMeters(a: LatLon, b: LatLon): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

function centroid(points: LatLon[]): LatLon {
  // A closed way repeats its first point at the end; don't count it twice.
  const pts =
    points.length > 1 && points[0].lat === points[points.length - 1].lat && points[0].lon === points[points.length - 1].lon
      ? points.slice(0, -1)
      : points;
  return {
    lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length,
    lon: pts.reduce((s, p) => s + p.lon, 0) / pts.length,
  };
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
const clean = (p: LatLon): LatLon => ({ lat: round6(p.lat), lon: round6(p.lon) });

/** A mapped green has to sit this close to a hole line's end to count as that
 * hole's green. */
const GREEN_MATCH_METERS = 90;

/** Turns raw OpenStreetMap ways into one green per hole number. `center` is
 * the club's position: when several mapped holes claim the same number (two
 * courses side by side at one club) the one nearest the club wins. */
export function buildCourseGeo(elements: OsmWay[], center: LatLon): CourseGeo {
  const greens = elements
    .filter((e) => e.type === "way" && e.tags?.golf === "green" && (e.geometry?.length ?? 0) >= 3)
    .map((e) => {
      const outline = e.geometry!.map((g) => ({ lat: g.lat, lon: g.lon }));
      return { outline, middle: centroid(outline) };
    });

  const best = new Map<number, { geo: HoleGeo; fromCenter: number }>();

  for (const e of elements) {
    if (e.type !== "way" || e.tags?.golf !== "hole" || !e.geometry || e.geometry.length < 2) continue;
    const num = Number.parseInt(e.tags.ref ?? "", 10);
    if (!Number.isFinite(num) || num < 1 || num > 18) continue;

    const first = { lat: e.geometry[0].lat, lon: e.geometry[0].lon };
    const last = { lat: e.geometry[e.geometry.length - 1].lat, lon: e.geometry[e.geometry.length - 1].lon };

    // Hole lines are meant to be drawn tee → green, but not everyone does, so
    // let the nearest mapped green decide which end is the green end.
    let pick: { end: LatLon; green: (typeof greens)[number] | null; dist: number } = { end: last, green: null, dist: Infinity };
    for (const end of [last, first]) {
      for (const g of greens) {
        const d = distanceMeters(end, g.middle);
        if (d < pick.dist && d <= GREEN_MATCH_METERS) pick = { end, green: g, dist: d };
      }
    }

    const geo: HoleGeo = pick.green
      ? { green: clean(pick.green.middle), outline: pick.green.outline.map(clean) }
      : { green: clean(last), outline: [] };

    const fromCenter = distanceMeters(geo.green, center);
    const existing = best.get(num);
    if (!existing || fromCenter < existing.fromCenter) best.set(num, { geo, fromCenter });
  }

  const out: CourseGeo = {};
  for (const [num, { geo }] of best) out[num] = geo;
  return out;
}

// ---------------------------------------------------------------------------
// Fetching — one lookup per course, cached, spread across public mirrors.
// ---------------------------------------------------------------------------

const MIRRORS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const SEARCH_RADIUS_M = 2500;
const FOUND_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MISSED_TTL_MS = 2 * 60 * 1000;
/** The public map servers are free and sometimes busy, so a failed round of
 * mirrors gets one more try before giving up. */
const ROUNDS = 2;

const cache = new Map<string, { at: number; geo: CourseGeo | null }>();
const inFlight = new Map<string, Promise<CourseGeo | null>>();

async function queryMirrors(center: LatLon): Promise<OsmWay[] | null> {
  const query = `[out:json][timeout:25];(way[golf=hole](around:${SEARCH_RADIUS_M},${center.lat},${center.lon});way[golf=green](around:${SEARCH_RADIUS_M},${center.lat},${center.lon}););out geom tags;`;
  for (let round = 0; round < ROUNDS; round++) {
    if (round > 0) await new Promise((r) => setTimeout(r, 2000));
    for (const url of MIRRORS) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "User-Agent": "BucketsGolfApp/1.0", "Content-Type": "application/x-www-form-urlencoded" },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(25000),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { elements?: OsmWay[] };
        if (Array.isArray(data.elements)) return data.elements;
      } catch {
        // try the next mirror
      }
    }
  }
  return null;
}

/** Green positions for the course at `center`, or null when the map has none
 * (or every mirror is busy — a miss is only remembered for a few minutes so
 * the next request tries again). */
export async function getCourseGeo(center: LatLon): Promise<CourseGeo | null> {
  const key = `${center.lat.toFixed(3)},${center.lon.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.geo ? FOUND_TTL_MS : MISSED_TTL_MS)) return hit.geo;

  const pending = inFlight.get(key);
  if (pending) return pending;

  const job = (async () => {
    const elements = await queryMirrors(center);
    const built = elements ? buildCourseGeo(elements, center) : {};
    const geo = Object.keys(built).length > 0 ? built : null;
    cache.set(key, { at: Date.now(), geo });
    return geo;
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}

// ---------------------------------------------------------------------------
// The entry point the route uses: GolfKit first, free map data as the backup.
// ---------------------------------------------------------------------------

export interface CourseForGeo {
  name: string;
  location: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export async function getGeoForCourse(course: CourseForGeo): Promise<CourseGeo | null> {
  if (golfkitConfigured()) {
    try {
      const geo = await getGolfkitGeo(course);
      if (geo) return geo;
    } catch (err) {
      console.error("GolfKit lookup failed, falling back to OpenStreetMap:", err instanceof Error ? err.message : err);
    }
  }
  if (course.latitude != null && course.longitude != null) {
    return getCourseGeo({ lat: course.latitude, lon: course.longitude });
  }
  return null;
}
