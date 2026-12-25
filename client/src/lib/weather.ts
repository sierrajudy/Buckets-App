import { fetchWeather, type CurrentWeather } from "./api";

/** Weather is looked up from each player's own phone rather than through our
 * server: Open-Meteo rate-limits by IP, and the shared IP our server runs on
 * was getting turned away, which is why the weather had stopped showing. The
 * server route stays as a last-resort fallback. */
const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

/** WMO weather codes, collapsed to the few worth showing. */
function describeWeatherCode(code: number): { condition: string; emoji: string } {
  if (code === 0) return { condition: "Clear", emoji: "☀️" };
  if (code <= 2) return { condition: "Partly cloudy", emoji: "🌤️" };
  if (code === 3) return { condition: "Cloudy", emoji: "☁️" };
  if (code <= 48) return { condition: "Foggy", emoji: "🌫️" };
  if (code <= 57) return { condition: "Drizzle", emoji: "🌦️" };
  if (code <= 67) return { condition: "Rain", emoji: "🌧️" };
  if (code <= 77) return { condition: "Snow", emoji: "❄️" };
  if (code <= 82) return { condition: "Showers", emoji: "🌦️" };
  if (code <= 99) return { condition: "Thunderstorms", emoji: "⛈️" };
  return { condition: "Unknown", emoji: "🌡️" };
}

async function geocodeCity(location: string): Promise<{ lat: number; lon: number } | null> {
  const city = location.split(",")[0]?.trim();
  if (!city) return null;
  const res = await fetch(`${GEOCODE_URL}?name=${encodeURIComponent(city)}&count=1`);
  if (!res.ok) return null;
  const data = (await res.json()) as { results?: { latitude: number; longitude: number }[] };
  const spot = data.results?.[0];
  return spot ? { lat: spot.latitude, lon: spot.longitude } : null;
}

async function forecastAt(lat: number, lon: number): Promise<CurrentWeather | null> {
  const res = await fetch(
    `${FORECAST_URL}?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph`,
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    current?: { temperature_2m: number; weather_code: number; wind_speed_10m: number };
  };
  if (!data.current) return null;
  const { condition, emoji } = describeWeatherCode(data.current.weather_code);
  return {
    tempF: Math.round(data.current.temperature_2m),
    windMph: Math.round(data.current.wind_speed_10m),
    condition,
    emoji,
  };
}

/** Current conditions at the course: its exact coordinates when we have them,
 * else its city looked up on the phone, else the server as a last resort.
 * Rejects if every route fails (the chip just stays hidden). */
export async function loadCourseWeather(
  location: string | null,
  latitude: number | null,
  longitude: number | null,
): Promise<CurrentWeather> {
  try {
    let spot = latitude != null && longitude != null ? { lat: latitude, lon: longitude } : null;
    if (!spot && location) spot = await geocodeCity(location);
    if (spot) {
      const weather = await forecastAt(spot.lat, spot.lon);
      if (weather) return weather;
    }
  } catch {
    // fall through to the server route
  }
  if (!location) throw new Error("No course location.");
  return fetchWeather(location);
}
