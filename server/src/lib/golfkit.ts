import type { CourseGeo, HoleGeo, LatLon } from "./courseHoles.js";
import { sendGolfkitLowBalanceEmail } from "./email.js";

/** GolfKit (api.golfkit.dev) — hole positions with explicit front/center/back
 * of each green, for the "distance to the green" feature. Pay-per-call from a
 * prepaid balance (about 2 cents to fetch one whole course). The key lives in
 * the GOLFKIT_API_KEY environment variable and is only ever used here, on the
 * server. Only a course's name and map position are sent — never anything
 * about a player.
 *
 * Its terms allow showing the data live and holding it for up to 24 hours,
 * but not building a stored database from it, so results live in memory only
 * and expire after a day. */
const BASE_URL = "https://api.golfkit.dev/v1/tools";
const KEEP_MS = 24 * 60 * 60 * 1000;
const MISS_MS = 5 * 60 * 1000;
const MIN_NAME_SCORE = 0.5;

// ---------------------------------------------------------------------------
// Low-balance heads-up. Every GolfKit reply says what's left, so the server
// can email the owner (GOLFKIT_ALERT_EMAIL) before the prepaid balance runs
// dry. At most one email a day.
// ---------------------------------------------------------------------------

const LOW_BALANCE_MICROS = 1_000_000; // $1.00, roughly 50 courses' worth
const ALERT_EVERY_MS = 24 * 60 * 60 * 1000;
let lastAlertAt = 0;

/** Pure so it can be tested: should this reply trigger a low-balance email? */
export function shouldAlertLowBalance(
  balanceMicros: number | null | undefined,
  status: number,
  lastSentAt: number,
  now: number,
): boolean {
  if (now - lastSentAt < ALERT_EVERY_MS) return false;
  if (status === 402) return true;
  return typeof balanceMicros === "number" && balanceMicros < LOW_BALANCE_MICROS;
}

function checkBalance(status: number, balanceMicros: number | undefined): void {
  const now = Date.now();
  if (!shouldAlertLowBalance(balanceMicros, status, lastAlertAt, now)) return;
  lastAlertAt = now;
  const to = process.env.GOLFKIT_ALERT_EMAIL;
  if (!to) {
    console.warn("GolfKit balance is low or empty. Set GOLFKIT_ALERT_EMAIL to get an email about it.");
    return;
  }
  sendGolfkitLowBalanceEmail(to, balanceMicros != null ? balanceMicros / 1_000_000 : null, status === 402).catch((err) =>
    console.error("Couldn't send the GolfKit low-balance email:", err),
  );
}

export function golfkitConfigured(): boolean {
  return Boolean(process.env.GOLFKIT_API_KEY);
}

interface ToolResult {
  status: number;
  data: any;
  retryAfterSeconds?: number;
}

async function callTool(tool: string, body: object): Promise<ToolResult> {
  const res = await fetch(`${BASE_URL}/${tool}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GOLFKIT_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const json = (await res.json().catch(() => null)) as {
    data?: unknown;
    usage?: { balanceMicros?: number };
    error?: { code?: string; retryAfterSeconds?: number; balanceMicros?: number };
  } | null;
  checkBalance(res.status, json?.usage?.balanceMicros ?? json?.error?.balanceMicros);
  if (!res.ok) {
    // Out of credit / rate limited / bad key all just mean "use the backup",
    // but say why in the server log so it gets noticed.
    console.error(`GolfKit ${tool} -> ${res.status} ${json?.error?.code ?? ""}`.trim());
  }
  return { status: res.status, data: json?.data, retryAfterSeconds: json?.error?.retryAfterSeconds };
}

// ---------------------------------------------------------------------------
// Matching one of our courses to GolfKit's
// ---------------------------------------------------------------------------

// Words that say "this is a golf course" but not which one.
const FILLER = new Set(["gc", "golf", "club", "course", "cc", "country", "the", "and", "at", "of", "links", "resort"]);

function nameTokens(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((t) => t && !FILLER.has(t)),
  );
}

/** How alike two course names are, 0–1 (overlap of their distinctive words).
 * If each name has a distinctive word the other lacks — "North" vs "South",
 * "Marina" vs "Tony Lema" — they're different courses, so it scores 0 however
 * much else they share. */
export function nameScore(a: string, b: string): number {
  const x = nameTokens(a);
  const y = nameTokens(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const t of x) if (y.has(t)) shared++;
  if (shared < x.size && shared < y.size) return 0;
  return shared / (x.size + y.size - shared);
}

interface SearchResult {
  id: string;
  name: string;
  city?: string;
  state?: string;
  holeGeometryAvailable?: boolean;
}

interface Place {
  city: string;
  state: string;
}

/** The best GolfKit course for `name` among results that actually have hole
 * positions — or null when nothing is close enough to be sure. A wrong course
 * would show wrong yardages, so "not sure" means "don't use it". */
export function pickGolfkitCourse(name: string, results: SearchResult[], place?: Place | null): SearchResult | null {
  let best: { r: SearchResult; score: number } | null = null;
  for (const r of results) {
    if (!r.holeGeometryAvailable) continue;
    // Without a map position to search around, the town has to agree too —
    // otherwise a same-named club on the other side of the world could match.
    if (place && !(same(r.city, place.city) && same(r.state, place.state))) continue;
    const score = nameScore(name, r.name);
    if (!best || score > best.score) best = { r, score };
  }
  return best && best.score >= MIN_NAME_SCORE ? best.r : null;
}

/** "Alameda, CA, United States" -> { city: "Alameda", state: "CA" }; null when
 * the course database doesn't actually know where it is ("Unknown, Unknown"). */
export function placeOf(location: string | null): Place | null {
  const [city, state] = (location ?? "").split(",").map((p) => p.trim());
  const known = (v: string | undefined) => Boolean(v) && v!.toLowerCase() !== "unknown";
  return known(city) && known(state) ? { city, state } : null;
}

const same = (a: string | undefined, b: string) => (a ?? "").trim().toLowerCase() === b.toLowerCase();

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

const point = (p: { latitude: number; longitude: number } | undefined): LatLon | null =>
  p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) ? { lat: p.latitude, lon: p.longitude } : null;

const cache = new Map<string, { at: number; geo: CourseGeo | null }>();
const inFlight = new Map<string, Promise<CourseGeo | null>>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One batch of holes, waiting out a rate limit once if GolfKit asks us to. */
async function fetchBatch(courseId: string, numbers: number[]): Promise<ToolResult[] | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const batch = await Promise.all(numbers.map((hole) => callTool("get_hole", { courseId, hole })));
    const throttled = batch.find((r) => r.status === 429);
    if (!throttled) return batch;
    await sleep(Math.min((throttled.retryAfterSeconds ?? 10) * 1000, 30000));
  }
  return null;
}

/** All of a course's holes, or null. It's all-or-nothing on errors: a course
 * with only some of its holes loaded (out of credit, throttled) must not be
 * kept as if it were complete — better to fall back to the free map data. */
async function fetchHoles(courseId: string): Promise<CourseGeo | null> {
  const holes: CourseGeo = {};
  const numbers = Array.from({ length: 18 }, (_, i) => i + 1);
  // Six at a time stays well under GolfKit's 60-calls-a-minute limit.
  for (let i = 0; i < numbers.length; i += 6) {
    const batchNumbers = numbers.slice(i, i + 6);
    const batch = await fetchBatch(courseId, batchNumbers);
    if (!batch) return null;
    for (let j = 0; j < batch.length; j++) {
      const res = batch[j];
      // 404 just means that hole isn't mapped; any other failure voids the lot.
      if (res.status !== 200 && res.status !== 404) return null;
      const green = res.data?.green;
      const center = point(green?.center);
      if (res.status !== 200 || !center) continue;
      const geo: HoleGeo = { green: center, outline: [] };
      const front = point(green.front);
      const back = point(green.back);
      if (front) geo.front = front;
      if (back) geo.back = back;
      holes[batchNumbers[j]] = geo;
    }
  }
  return Object.keys(holes).length > 0 ? holes : null;
}

export async function getGolfkitGeo(course: {
  name: string;
  location: string | null;
  latitude?: number | null;
  longitude?: number | null;
}): Promise<CourseGeo | null> {
  const key = `${course.name}|${course.latitude ?? ""},${course.longitude ?? ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.geo ? KEEP_MS : MISS_MS)) return hit.geo;
  const pending = inFlight.get(key);
  if (pending) return pending;

  const job = (async () => {
    const hasPosition = course.latitude != null && course.longitude != null;
    const place = placeOf(course.location);
    // Nothing to tell it apart from a same-named course elsewhere: don't guess.
    if (!hasPosition && !place) {
      cache.set(key, { at: Date.now(), geo: null });
      return null;
    }
    const search = await callTool("search_courses", {
      query: hasPosition || !place ? course.name : `${course.name} ${place.city} ${place.state}`,
      ...(hasPosition ? { latitude: course.latitude, longitude: course.longitude, radiusKm: 5 } : {}),
      limit: 10,
    });
    const match = search.status === 200 ? pickGolfkitCourse(course.name, search.data?.results ?? [], hasPosition ? null : place) : null;
    const geo = match ? await fetchHoles(match.id) : null;
    cache.set(key, { at: Date.now(), geo });
    return geo;
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}
