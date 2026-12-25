import { useEffect, useState } from "react";
import type { CurrentWeather } from "../lib/api";
import { loadCourseWeather } from "../lib/weather";

/** A small "☀️ 72°F · 5mph wind" chip for the course card in the Lobby —
 * fetched once per course, not live-updating. Silently renders nothing on
 * failure rather than showing an error for what's just a nice-to-have. */
export function WeatherChip({
  location,
  latitude = null,
  longitude = null,
}: {
  location: string | null;
  latitude?: number | null;
  longitude?: number | null;
}) {
  const [weather, setWeather] = useState<CurrentWeather | null>(null);

  useEffect(() => {
    setWeather(null);
    if (!location && (latitude == null || longitude == null)) return;
    let cancelled = false;
    loadCourseWeather(location, latitude, longitude)
      .then((w) => {
        if (!cancelled) setWeather(w);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [location, latitude, longitude]);

  if (!weather) return null;

  return (
    <div className="text-xs text-neutral-400 mt-0.5">
      {weather.emoji} {weather.tempF}°F, {weather.condition.toLowerCase()} · {weather.windMph}mph wind
    </div>
  );
}
