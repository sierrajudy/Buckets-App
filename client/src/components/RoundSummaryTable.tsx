import type { RoundPlayerSummary } from "../types";
import { EmptyState } from "./EmptyState";
import { PointsBar } from "./PointsBar";

function formatDate(value: string): string {
  if (value === "now") return "Today";
  const d = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function RoundSummaryTable({
  date,
  course,
  players,
  emptyMessage,
  showPoints = true,
  showBuckets = true,
  showPge = true,
}: {
  date: string;
  course?: string | null;
  players: RoundPlayerSummary[];
  emptyMessage?: string;
  /** Off for a scorecard-mode round (no points, holes won, or winner) — just strokes. */
  showPoints?: boolean;
  /** Off when the host switched that side game off (or in scorecard mode). */
  showBuckets?: boolean;
  showPge?: boolean;
}) {
  if (players.length === 0) {
    return <EmptyState message={emptyMessage ?? "No round to show yet."} />;
  }

  const sorted = [...players].sort((a, b) => (showPoints ? b.total - a.total : a.strokes - b.strokes));
  const maxTotal = Math.max(...players.map((p) => p.total), 1);

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
      <div className="px-4 pt-3 pb-1 text-sm text-neutral-500">
        Date: {formatDate(date)}
        {course && (
          <>
            {" · "}
            <span className="font-bold text-neutral-700 dark:text-neutral-300">{course}</span>
          </>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
              <th className="px-4 py-2.5 font-semibold">Player</th>
              {showPoints && (
                <>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Total points</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Holes won</th>
                </>
              )}
              {showBuckets && <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Buckets won</th>}
              {showPge && <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">PG&amp;E</th>}
              <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Front 9</th>
              <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Back 9</th>
              <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Total strokes</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => (
              <tr
                key={p.name}
                className={`border-b border-neutral-100 dark:border-neutral-800 last:border-0 ${
                  p.won ? "bg-primary-50 dark:bg-primary-950/40" : ""
                }`}
              >
                <td className="px-4 py-2.5 font-semibold">
                  {p.name}
                  {p.won && <span className="ml-1.5 text-primary-600">🏆</span>}
                </td>
                {showPoints && (
                  <>
                    <td className="px-3 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className="w-14">
                          <PointsBar value={p.total} max={maxTotal} color={p.won ? "bg-warning-500" : "bg-primary-500"} />
                        </span>
                        <span className="font-bold w-6 text-right">{p.total}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">{p.holesWon}</td>
                  </>
                )}
                {showBuckets && <td className="px-3 py-2.5 text-right">{p.buckets}</td>}
                {showPge && <td className="px-3 py-2.5 text-right">{p.pge}</td>}
                <td className="px-3 py-2.5 text-right">{p.frontStrokes}</td>
                <td className="px-3 py-2.5 text-right">{p.backStrokes ?? "–"}</td>
                <td className="px-3 py-2.5 text-right">{p.strokes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
