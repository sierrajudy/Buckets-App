import { AvatarIcon } from "./Avatars";
import { formatToPar } from "../lib/golfFormat";
import type { AvatarKey, HoleResult } from "../types";

interface SectionTotals {
  par: number;
  strokes: number;
  /** Strokes minus par over only the holes actually played — a hole with no
   * score yet shouldn't count as "par for free" or "a huge miss". */
  toPar: number;
  played: number;
}

function totalsFor(holes: HoleResult[], name: string): SectionTotals {
  const t: SectionTotals = { par: 0, strokes: 0, toPar: 0, played: 0 };
  for (const h of holes) {
    t.par += h.par;
    const strokes = h.strokes[name] ?? 0;
    if (strokes > 0) {
      t.strokes += strokes;
      t.toPar += strokes - h.par;
      t.played += 1;
    }
  }
  return t;
}

/** One hole's score the way a paper card marks it: a circle for a birdie or
 * better, a square for a bogey or worse, plain for par. */
function ScoreMark({ strokes, par }: { strokes: number; par: number }) {
  if (strokes <= 0) return <span className="text-neutral-300 dark:text-neutral-600">–</span>;
  const diff = strokes - par;
  const shape =
    diff < 0
      ? "rounded-full border border-blue-500 text-blue-600 dark:text-blue-400"
      : diff > 0
        ? "rounded-sm border border-danger-500 text-danger-600 dark:text-danger-400"
        : "";
  return (
    <span className={`inline-flex items-center justify-center w-6 h-6 font-bold ${shape}`}>{strokes}</span>
  );
}

const LABEL_CELL =
  "px-1 py-1.5 text-left text-[10px] font-bold uppercase tracking-wide text-neutral-500 dark:text-neutral-400 whitespace-nowrap";

/** One nine-hole block of the grid — hole numbers across the top, then
 * yardage, par and the player's score, with a subtotal column at the end.
 * When it's the last block of the card, `grandTotal` adds a TOT column too. */
function NineBlock({
  holes,
  name,
  subtotalLabel,
  currentHoleNumber,
  grandTotal,
}: {
  holes: HoleResult[];
  name: string;
  subtotalLabel: string;
  currentHoleNumber?: number;
  grandTotal?: SectionTotals;
}) {
  const sub = totalsFor(holes, name);
  const border = "border-r border-neutral-200 dark:border-neutral-700";
  const shade = (h: HoleResult) =>
    h.holeNumber === currentHoleNumber ? "bg-primary-100 dark:bg-primary-950/60" : "";
  const totalCell = "px-1 py-1.5 font-extrabold bg-neutral-100 dark:bg-neutral-800";

  return (
    <div className="rounded-lg border border-neutral-300 dark:border-neutral-700 overflow-hidden">
      <table className="w-full table-fixed border-collapse text-center text-xs sm:text-sm">
        <colgroup>
          <col style={{ width: "2.75rem" }} />
          {holes.map((h) => (
            <col key={h.holeNumber} />
          ))}
          <col style={{ width: "2.5rem" }} />
          {grandTotal && <col style={{ width: "2.5rem" }} />}
        </colgroup>
        <thead>
          <tr className="bg-primary-700 text-white">
            <th className="px-1 py-1.5 text-left text-[10px] font-bold uppercase tracking-wide">Hole</th>
            {holes.map((h) => (
              <th key={h.holeNumber} className={`py-1.5 font-bold ${shade(h) && "bg-primary-500"}`}>
                {h.holeNumber}
              </th>
            ))}
            <th className="py-1.5 text-[10px] font-bold uppercase">{subtotalLabel}</th>
            {grandTotal && <th className="py-1.5 text-[10px] font-bold uppercase">Tot</th>}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-neutral-200 dark:border-neutral-700 text-neutral-500">
            <td className={LABEL_CELL}>Yds</td>
            {holes.map((h) => (
              <td key={h.holeNumber} className={`py-1.5 text-[10px] sm:text-xs ${shade(h)}`}>
                {h.yardage > 0 ? h.yardage : "–"}
              </td>
            ))}
            <td className="bg-neutral-100 dark:bg-neutral-800" />
            {grandTotal && <td className="bg-neutral-100 dark:bg-neutral-800" />}
          </tr>
          <tr className="border-b border-neutral-200 dark:border-neutral-700">
            <td className={LABEL_CELL}>Par</td>
            {holes.map((h) => (
              <td key={h.holeNumber} className={`py-1.5 text-neutral-600 dark:text-neutral-300 ${shade(h)}`}>
                {h.par}
              </td>
            ))}
            <td className={`${totalCell} text-neutral-600 dark:text-neutral-300`}>{sub.par}</td>
            {grandTotal && (
              <td className={`${totalCell} text-neutral-600 dark:text-neutral-300`}>{grandTotal.par}</td>
            )}
          </tr>
          <tr>
            <td className={`${LABEL_CELL} text-neutral-900 dark:text-neutral-100`}>Score</td>
            {holes.map((h) => (
              <td key={h.holeNumber} className={`py-1.5 ${border} last:border-r-0 ${shade(h)}`}>
                <ScoreMark strokes={h.strokes[name] ?? 0} par={h.par} />
              </td>
            ))}
            <td className={totalCell}>{sub.played > 0 ? sub.strokes : "–"}</td>
            {grandTotal && <td className={totalCell}>{grandTotal.played > 0 ? grandTotal.strokes : "–"}</td>}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** A paper-style scorecard grid for ONE player — holes across, Front 9 on one
 * line and Back 9 on the next, with yardage, par and strokes for each hole and
 * OUT / IN / TOT subtotals. Strokes only: no points, in any game mode. Opened
 * by tapping a player's name during a round, so anyone (including spectators)
 * can check how a player's round is going without leaving the scorecard.
 * Holes are shown in course order (1-18) regardless of which hole the round
 * started on. */
export function PlayerScorecardModal({
  name,
  avatar,
  costume,
  course,
  holes,
  currentHoleNumber,
  onClose,
}: {
  name: string;
  avatar: AvatarKey | null;
  costume?: string | null;
  course?: string | null;
  holes: HoleResult[];
  currentHoleNumber?: number;
  onClose: () => void;
}) {
  const ordered = [...holes].sort((a, b) => a.holeNumber - b.holeNumber);
  const frontHoles = ordered.filter((h) => h.holeNumber <= 9);
  const backHoles = ordered.filter((h) => h.holeNumber > 9);
  const hasBackNine = backHoles.length > 0;
  const total = totalsFor(ordered, name);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3" onClick={onClose}>
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-2xl shadow-lg border border-primary-100 dark:border-primary-900 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`${name}'s scorecard`}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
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

        <div className="overflow-auto p-3 space-y-3">
          <NineBlock
            holes={frontHoles}
            name={name}
            subtotalLabel={hasBackNine ? "Out" : "Tot"}
            currentHoleNumber={currentHoleNumber}
          />
          {hasBackNine && (
            <NineBlock
              holes={backHoles}
              name={name}
              subtotalLabel="In"
              currentHoleNumber={currentHoleNumber}
              grandTotal={total}
            />
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 shrink-0">
          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-blue-500 text-blue-600 text-[9px] align-middle mr-1">
            3
          </span>
          birdie or better ·{" "}
          <span className="inline-flex items-center justify-center w-4 h-4 rounded-sm border border-danger-500 text-danger-600 text-[9px] align-middle mr-1">
            6
          </span>
          over par · shaded column = current hole
        </div>
      </div>
    </div>
  );
}
