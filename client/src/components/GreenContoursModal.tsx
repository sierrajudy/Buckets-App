import { useEffect, useRef, useState } from "react";
import type { HoleGeo } from "../lib/gps";

interface Contours {
  heightsCm: number[][];
  greenMask: string[];
  corners: { nw: [number, number]; ne: [number, number]; se: [number, number]; sw: [number, number] };
  reliefFt: number | null;
  slope: { percent: number; fallBearingDeg: number; compass: string; fallsToward: string } | null;
  attribution: string;
}

type Load = { state: "loading" } | { state: "none" } | { state: "ready"; contours: Contours };

const BANDS = 10;
const SIZE = 300;

/** Low ground blue, high ground red, in steps so the bands read as contours. */
function bandColor(t: number): string {
  const band = Math.min(BANDS - 1, Math.floor(t * BANDS));
  const hue = 220 - (band / (BANDS - 1)) * 220;
  return `hsl(${hue} 80% 52%)`;
}

/** Compass bearing (degrees clockwise from north) from one point to another. */
function bearingBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLon = (b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180);
  const dLat = b.lat - a.lat;
  return ((Math.atan2(dLon, dLat) * 180) / Math.PI + 360) % 360;
}

function draw(canvas: HTMLCanvasElement, c: Contours, playBearing: number | null) {
  const rows = c.heightsCm.length;
  const cols = c.heightsCm[0].length;

  let min = Infinity;
  let max = -Infinity;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      if (c.greenMask[r][k] !== "1") continue;
      min = Math.min(min, c.heightsCm[r][k]);
      max = Math.max(max, c.heightsCm[r][k]);
    }
  }
  const span = Math.max(1, max - min);

  // One pixel per grid cell, north-up, then scaled and rotated onto the canvas.
  const off = document.createElement("canvas");
  off.width = cols;
  off.height = rows;
  const octx = off.getContext("2d")!;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      if (c.greenMask[r][k] !== "1") continue;
      octx.fillStyle = bandColor((c.heightsCm[r][k] - min) / span);
      octx.fillRect(k, r, 1, 1);
    }
  }

  const dpr = window.devicePixelRatio || 1;
  canvas.width = SIZE * dpr;
  canvas.height = SIZE * dpr;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = "#14532d";
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Turn the green so the way you're playing points up the screen; north-up
  // when the approach direction isn't known.
  const theta = ((playBearing ?? 0) * Math.PI) / 180;
  const k = (SIZE * 0.92) / Math.hypot(cols, rows);
  ctx.save();
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.rotate(-theta);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, (-cols * k) / 2, (-rows * k) / 2, cols * k, rows * k);
  ctx.restore();

  // Arrow for the way the green falls.
  if (c.slope) {
    const a = ((c.slope.fallBearingDeg * Math.PI) / 180) - theta;
    const len = 58;
    const dx = Math.sin(a) * len;
    const dy = -Math.cos(a) * len;
    ctx.save();
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [width, color] of [
      [7, "rgba(0,0,0,0.55)"],
      [3.5, "#ffffff"],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(-dx / 2, -dy / 2);
      ctx.lineTo(dx / 2, dy / 2);
      const hx = dx / 2;
      const hy = dy / 2;
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx - Math.sin(a - 0.5) * 14, hy + Math.cos(a - 0.5) * 14);
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx - Math.sin(a + 0.5) * 14, hy + Math.cos(a + 0.5) * 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Which way is which.
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  if (playBearing != null) {
    ctx.fillText("BACK", SIZE / 2, 14);
    ctx.fillText("FRONT", SIZE / 2, SIZE - 6);
  } else {
    ctx.fillText("N", SIZE / 2, 14);
  }
}

export function GreenContoursModal({
  courseId,
  holeNumber,
  hole,
  onClose,
}: {
  courseId: string;
  holeNumber: number;
  /** The green's front/back points, when known, used to turn the picture to match how you play the hole. */
  hole?: HoleGeo;
  onClose: () => void;
}) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoad({ state: "loading" });
    fetch(`/api/green-contours?courseId=${encodeURIComponent(courseId)}&hole=${holeNumber}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ contours: Contours | null }>) : { contours: null }))
      .then(({ contours }) => {
        if (!cancelled) setLoad(contours ? { state: "ready", contours } : { state: "none" });
      })
      .catch(() => {
        if (!cancelled) setLoad({ state: "none" });
      });
    return () => {
      cancelled = true;
    };
  }, [courseId, holeNumber]);

  const playBearing = hole?.front && hole?.back ? bearingBetween(hole.front, hole.back) : null;

  useEffect(() => {
    if (load.state === "ready" && canvasRef.current) draw(canvasRef.current, load.contours, playBearing);
  }, [load, playBearing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const c = load.state === "ready" ? load.contours : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-label={`Hole ${holeNumber} green contours`}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-neutral-900 text-white border border-white/15 p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="font-extrabold text-lg">Hole {holeNumber} green</div>
          <button type="button" onClick={onClose} className="text-white/70 hover:text-white text-2xl leading-none px-2" aria-label="Close">
            ×
          </button>
        </div>

        {load.state === "loading" && <div className="py-16 text-center text-white/70">Loading the green…</div>}

        {load.state === "none" && (
          <div className="py-12 text-center text-white/70 text-sm">
            No contour survey is available for this green.
          </div>
        )}

        {c && (
          <>
            <canvas
              ref={canvasRef}
              style={{ width: SIZE, height: SIZE }}
              className="mx-auto rounded-lg block max-w-full"
              aria-label="Color map of the green, low ground blue and high ground red, with an arrow showing which way it falls"
            />
            <div
              className="mt-3 h-2.5 rounded-full"
              style={{
                background: `linear-gradient(to right, ${Array.from({ length: BANDS }, (_, i) => bandColor(i / BANDS + 0.001)).join(",")})`,
              }}
            />
            <div className="flex justify-between text-[11px] text-white/60 mt-1">
              <span>Low</span>
              <span>High{c.reliefFt != null && ` · ${c.reliefFt} ft higher`}</span>
            </div>
            <div className="mt-3 text-sm">
              {c.slope ? (
                <>
                  <span className="font-semibold">Falls to the {c.slope.fallsToward || c.slope.compass}</span>
                  <span className="text-white/70">
                    {" "}
                    ({c.slope.compass}) · {c.slope.percent}% overall slope
                  </span>
                </>
              ) : (
                <span className="text-white/70">Slope summary not available.</span>
              )}
            </div>
            <div className="mt-1 text-xs text-white/60">White arrow points downhill.</div>
            <div className="mt-3 text-[10px] text-white/40 leading-snug">
              {c.attribution}. Survey may predate recent changes to the green.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
