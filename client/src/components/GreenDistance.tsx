import { useEffect, useState } from "react";
import { distancesToGreen, fetchCourseGeo, fetchSurveyedHoles, useGps, type CourseGeo } from "../lib/gps";
import { GreenContoursModal } from "./GreenContoursModal";

/** How far this player is from the green on the current hole, worked out from
 * this phone's own GPS. Each person sees their own number; nothing about
 * where anyone is leaves their device. */
export function GreenDistance({
  courseId,
  holeNumber,
  cardCls,
}: {
  courseId: string;
  holeNumber: number;
  /** The surrounding screen's card background + border, so this matches every game mode's theme. */
  cardCls: string;
}) {
  const gps = useGps();
  const [geo, setGeo] = useState<CourseGeo | null | undefined>(undefined);
  const [contoursOpen, setContoursOpen] = useState(false);
  const [surveyed, setSurveyed] = useState<number[] | null>(null);

  // The map lookup only starts once someone actually asks for distances.
  const wanted = gps.status !== "off";
  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    fetchCourseGeo(courseId).then((g) => {
      if (!cancelled) setGeo(g);
    });
    return () => {
      cancelled = true;
    };
  }, [wanted, courseId]);

  // Which holes have a contour survey, so the link only shows where there's one.
  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    fetchSurveyedHoles(courseId).then((h) => {
      if (!cancelled) setSurveyed(h);
    });
    return () => {
      cancelled = true;
    };
  }, [wanted, courseId]);

  const box = `rounded-xl border ${cardCls} px-3 py-2 text-sm text-white/90`;

  if (gps.status === "off") {
    return (
      <button type="button" onClick={gps.enable} className={`${box} w-full text-left font-semibold hover:brightness-110`}>
        📍 Show distance to the green
      </button>
    );
  }

  const turnOff = (
    <button type="button" onClick={gps.disable} className="text-xs text-white/60 underline underline-offset-2 shrink-0">
      Turn off
    </button>
  );

  let body: React.ReactNode;
  let side: React.ReactNode = null;
  const hole = geo?.[holeNumber];

  if (gps.status === "denied") {
    body = "Location is blocked for this site. Allow it in your browser's settings, then tap Turn off and try again.";
  } else if (gps.status === "unavailable") {
    body = "Couldn't get a GPS signal. Make sure Location is on and you're outside.";
  } else if (geo === null) {
    body = "No hole map for this course yet, so no distance to show.";
  } else if (geo === undefined || gps.status === "locating" || !gps.position) {
    body = "📍 Finding you…";
  } else if (!hole) {
    body = `No green is mapped for hole ${holeNumber}.`;
  } else {
    const d = distancesToGreen(gps.position, hole);
    if (d.center > 3000) {
      body = "📍 You don't seem to be at the course.";
    } else {
      const slop = gps.accuracy != null && gps.accuracy > 25 ? Math.round(gps.accuracy * 1.09361) : null;
      body = (
        <span className="flex items-baseline gap-1.5">
          <span className="text-2xl font-extrabold leading-none">{d.center}</span>
          <span className="font-semibold">yds to center</span>
        </span>
      );
      side = (
        <span className="text-xs text-white/70 text-right leading-tight">
          {d.front != null && d.back != null && (
            <>
              F {d.front} · B {d.back}
            </>
          )}
          {slop != null && <span className="block text-white/50">GPS ±{slop}</span>}
        </span>
      );
    }
  }

  return (
    <>
      <div className={box}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">{body}</div>
          {side}
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
          {hole && surveyed?.includes(holeNumber) ? (
            <button
              type="button"
              onClick={() => setContoursOpen(true)}
              className="font-semibold text-white/90 underline underline-offset-2 shrink-0"
            >
              Green contours ›
            </button>
          ) : (
            <span />
          )}
          {/* Required credit: the hole map data comes from OpenStreetMap. */}
          <span className="text-[10px] text-white/40 truncate">© OpenStreetMap contributors</span>
          {turnOff}
        </div>
      </div>
      {contoursOpen && hole && surveyed?.includes(holeNumber) && (
        <GreenContoursModal
          courseId={courseId}
          holeNumber={holeNumber}
          hole={hole}
          onClose={() => setContoursOpen(false)}
        />
      )}
    </>
  );
}
