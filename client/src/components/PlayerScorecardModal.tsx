import { AvatarIcon } from "./Avatars";
import { formatToPar } from "../lib/golfFormat";
import type { AvatarKey, HoleResult } from "../types";

function toParColor(diff: number): string {
  if (diff < 0) return "text-blue-600 dark:text-blue-400";
  if (diff > 0) return "text-danger-600 dark:text-danger-400";
  return "text-neutral-500";
}

interface SectionTotals {
  par: number;
  strokes: number;
  /** Strokes minus par over only the holes actually played — a hole with no
   * score yet shouldn't count as "par for free" or "a huge miss". */
  toPar: number;
  played: number;
  points: number;
}

function totalsFor(holes: HoleResult[], name: string): SectionTotals {
  const t: SectionTotals = { par: 0, strokes: 0, toPar: 0, played: 0, points: 0 };
  for (const h of holes) {
    t.par += h.par;
    const strokes = h.strokes[name] ?? 0;
    t.points += h.totalPoints[name] ?? 0;
    if (strokes > 0) {
      t.strokes += strokes;
      t.toPar += strokes - h.par;
      t.played += 1;
    }
  }
  return t;
}

function markFor(hole: HoleResult, name: string): string {
  const strokes = hole.strokes[name] ?? 0;
  if (hole.holeInOnePlayers.includes(name)) return "🎯";
  if (strokes > 0 && hole.par - strokes >= 2) return "🦅";
  if (strokes > 0 && hole.par - strokes === 1) return "🐦";
  return "";
}

function HoleRow({
  hole,
  name,
  showPoints,
  isCurrent,
}: {
  hole: HoleResult;
  name: string;
  showPoints: boolean;
  isCurrent: boolean;
}) {
  const strokes = hole.strokes[name] ?? 0;
  const diff = strokes - hole.par;
  const mark = markFor(hole, name);
  return (
    <tr
      className={`border-b border-neutral-100 dark:border-neutral-800 last:border-0 ${
        isCurrent ? "bg-primary-50 dark:bg-primary-950/40" : ""
      }`}
    >
      <td className="px-3 py-2 font-semibold whitespace-nowrap">
        {hole.holeNumber}
        {isCurrent && <span className="ml-1.5 text-[10px] font-bold uppercase text-primary-600">now</span>}
      </td>
      <td className="px-3 py-2 text-right text-neutral-500">{hole.yardage > 0 ? hole.yardage : "–"}</td>
      <td className="px-3 py-2 text-right text-neutral-500">{hole.par}</td>
      <td className="px-3 py-2 text-center font-bold">
        {strokes > 0 ? strokes : "–"}
        {mark && <span className="ml-1 text-xs font-normal">{mark}</span>}
      </td>
      <td className={`px-3 py-2 text-right font-semibold ${strokes > 0 ? toParColor(diff) : "text-neutral-400"}`}>
        {strokes > 0 ? formatToPar(diff) : "–"}
      </td>
      {showPoints && (
        <td className="px-3 py-2 text-right text-primary-600 dark:text-primary-400">
          {strokes > 0 ? (hole.totalPoints[name] ?? 0) : "–"}
        </td>
      )}
    </tr>
  );
}

function SectionHeaderRow({ label, columns }: { label: string; columns: number }) {
  return (
    <tr className="bg-neutral-100 dark:bg-neutral-800">
      <td
        colSpan={columns}
        className="px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-neutral-500 dark:text-neutral-400"
      >
        {label}
      </td>
    </tr>
  );
}

function SubtotalRow({
  label,
  holes,
  name,
  showPoints,
  emphasize = false,
}: {
  label: string;
  holes: HoleResult[];
  name: string;
  showPoints: boolean;
  emphasize?: boolean;
}) {
  const t = totalsFor(holes, name);
  return (
    <tr
      className={`border-b-2 font-bold ${
        emphasize
          ? "border-primary-200 dark:border-primary-900 bg-primary-50 dark:bg-primary-950/40"
          : "border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/60"
      }`}
    >
      <td className="px-3 py-2 whitespace-nowrap">{label}</td>
      <td className="px-3 py-2" />
      <td className="px-3 py-2 text-right">{t.par}</td>
      <td className="px-3 py-2 text-center">{t.played > 0 ? t.strokes : "–"}</td>
      <td className={`px-3 py-2 text-right ${t.played > 0 ? toParColor(t.toPar) : "text-neutral-400"}`}>
        {t.played > 0 ? formatToPar(t.toPar) : "–"}
      </td>
      {showPoints && <td className="px-3 py-2 text-right text-primary-600 dark:text-primary-400">{t.points}</td>}
    </tr>
  );
}

/** A full paper-style scorecard for ONE player — every hole's par, yardage,
 * strokes and score against par, with Front 9 / Back 9 subtotals and a
 * grand total. Opened by tapping a player's name during a round, so
 * anyone (including spectators) can check how a player's round is going
 * without leaving the scorecard. Holes are shown in course order (1-18)
 * regardless of which hole the round started on. */
export function PlayerScorecardModal({
  name,
  avatar,
  costume,
  course,
  holes,
  currentHoleNumber,
  showPoints = true,
  onClose,
}: {
  name: string;
  avatar: AvatarKey | null;
  costume?: string | null;
  course?: string | null;
  holes: HoleResult[];
  currentHoleNumber?: number;
  showPoints?: boolean;
  onClose: () => void;
}) {
  const ordered = [...holes].sort((a, b) => a.holeNumber - b.holeNumber);
  const frontHoles = ordered.filter((h) => h.holeNumber <= 9);
  const backHoles = ordered.filter((h) => h.holeNumber > 9);
  const hasBackNine = backHoles.length > 0;
  const total = totalsFor(ordered, name);
  const columns = showPoints ? 6 : 5;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg max-h-[85vh] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-2xl shadow-lg border border-primary-100 dark:border-primary-900 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`${name}'s scorecard`}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarIcon avatar={avatar} className="w-10 h-10 shrink-0" costume={costume} />
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-primary-700 dark:text-primary-400 truncate">{name}</h2>
              {course && <p className="text-xs text-neutral-500 truncate">{course}</p>}
            </div>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="text-xl font-extrabold leading-none">{total.played > 0 ? total.strokes : "–"}</div>
              <div className="text-[10px] uppercase tracking-wide text-neutral-500">
                {total.played > 0 ? `${formatToPar(total.toPar)} thru ${total.played}` : "no scores yet"}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 text-2xl leading-none"
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>

        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800 sticky top-0 bg-white dark:bg-neutral-900">
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Hole</th>
                <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Yds</th>
                <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Par</th>
                <th className="px-3 py-2.5 font-semibold text-center whitespace-nowrap">Score</th>
                <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">+/-</th>
                {showPoints && <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Pts</th>}
              </tr>
            </thead>
            <tbody>
              {hasBackNine && <SectionHeaderRow label="Front 9" columns={columns} />}
              {frontHoles.map((h) => (
                <HoleRow
                  key={h.holeNumber}
                  hole={h}
                  name={name}
                  showPoints={showPoints}
                  isCurrent={h.holeNumber === currentHoleNumber}
                />
              ))}
              {hasBackNine && <SubtotalRow label="OUT" holes={frontHoles} name={name} showPoints={showPoints} />}
              {hasBackNine && <SectionHeaderRow label="Back 9" columns={columns} />}
              {backHoles.map((h) => (
                <HoleRow
                  key={h.holeNumber}
                  hole={h}
                  name={name}
                  showPoints={showPoints}
                  isCurrent={h.holeNumber === currentHoleNumber}
                />
              ))}
              {hasBackNine && <SubtotalRow label="IN" holes={backHoles} name={name} showPoints={showPoints} />}
              <SubtotalRow label="Total" holes={ordered} name={name} showPoints={showPoints} emphasize />
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 shrink-0">
          🦅 eagle · 🐦 birdie · 🎯 hole in one · blue = under par · red = over par
        </div>
      </div>
    </div>
  );
}
