import { useEffect, useState } from "react";
import { fetchMyRounds, fetchStandings } from "../lib/api";
import { useRoom } from "../store";
import { RoundSummaryTable } from "./RoundSummaryTable";
import { PointsBar } from "./PointsBar";
import { HoleBreakdownModal } from "./HoleBreakdownModal";
import { SkeletonRows } from "./Skeleton";
import { EmptyState } from "./EmptyState";

const MEDALS = ["🥇", "🥈", "🥉"];
import type { RoomState, RoundHistoryRow, RoundPlayerSummary, StandingsRow } from "../types";

function buildCurrentGamePlayers(state: RoomState | null): RoundPlayerSummary[] {
  if (!state || state.phase === "lobby") return [];
  const winners = state.phase === "celebration" ? (state.finishedRound?.winners ?? []) : [];
  const hasBackNine = state.results.some((r) => r.holeNumber > 9);

  return state.players.map((p) => ({
    name: p.name,
    total: state.totals[p.name] ?? 0,
    holesWon: state.results.filter((r) => r.holeWinners.includes(p.name)).length,
    buckets: state.results.filter((r) => r.bucketWinners.includes(p.name)).length,
    pge: state.results.filter((r) => r.pgeEnabled && r.pgeWinners.includes(p.name)).length,
    won: winners.includes(p.name),
    strokes: state.results.reduce((sum, r) => sum + (r.strokes[p.name] ?? 0), 0),
    frontStrokes: state.results
      .filter((r) => r.holeNumber <= 9)
      .reduce((sum, r) => sum + (r.strokes[p.name] ?? 0), 0),
    backStrokes: hasBackNine
      ? state.results.filter((r) => r.holeNumber > 9).reduce((sum, r) => sum + (r.strokes[p.name] ?? 0), 0)
      : null,
  }));
}

export function Standings({ onBack }: { onBack: () => void }) {
  const { state } = useRoom();
  const [rows, setRows] = useState<StandingsRow[] | null>(null);
  const [myRounds, setMyRounds] = useState<RoundHistoryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCurrentBreakdown, setShowCurrentBreakdown] = useState(false);
  const [showLastBreakdown, setShowLastBreakdown] = useState(false);

  useEffect(() => {
    fetchStandings()
      .then(setRows)
      .catch(() => setError("Couldn't load standings."));
    fetchMyRounds()
      .then(setMyRounds)
      .catch(() => {
        // personal history is a nice-to-have on this screen — the leaderboard still works without it
      });
  }, []);

  const currentGamePlayers = buildCurrentGamePlayers(state);
  // The round just finished is already persisted by the time this screen can
  // show it, so it's also myRounds[0] — skip it here so "last round played"
  // means the one before it, not a duplicate of "current round".
  const justFinished = state?.phase === "celebration" && Boolean(state.finishedRound);
  const lastGameIndex = justFinished ? 1 : 0;
  const lastGame = myRounds && myRounds.length > lastGameIndex ? myRounds[lastGameIndex] : null;
  // What each table gets to show. A scorecard-mode round has no points, winner or side
  // games — only strokes — and in Buckets mode the host can have switched a
  // side game off, in which case its column would just be a wall of zeros.
  // (The last round's own side-game settings aren't stored with it, so only
  // scorecard mode is hidden there.)
  const currentIsScorecard = state?.gameMode === "scorecard";
  const currentIsBuckets = state?.gameMode === "standard";
  const lastIsScorecard = lastGame?.gameMode === "scorecard";

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 p-4 pt-[calc(1rem+var(--status-clear))]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-primary-700 dark:text-primary-400">Standings</h1>
          <button
            onClick={onBack}
            className="rounded-lg border border-neutral-300 dark:border-neutral-700 px-3 py-1.5 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Back
          </button>
        </div>

        {currentGamePlayers.length > 0 && (
          <div>
            <div className="text-sm font-semibold text-neutral-500 mb-2">Current Round</div>
            <RoundSummaryTable
              date="now"
              course={state?.course}
              players={currentGamePlayers}
              showPoints={!currentIsScorecard}
              showBuckets={!currentIsScorecard && (!currentIsBuckets || Boolean(state?.sideGames.buckets))}
              showPge={!currentIsScorecard && (!currentIsBuckets || Boolean(state?.sideGames.pge))}
            />
            {state && state.results.some((r) => Object.values(r.strokes).some((s) => s > 0)) && (
              <button
                type="button"
                onClick={() => setShowCurrentBreakdown(true)}
                className="mt-2 text-sm font-semibold text-primary-700 dark:text-primary-400 hover:underline"
              >
                See hole-by-hole breakdown →
              </button>
            )}
          </div>
        )}

        <div>
          <div className="text-sm font-semibold text-neutral-500 mb-2 flex items-center gap-2">
            Last Round Played
            {!lastGame && <span className="text-xs font-normal text-neutral-400">Not enough data, play again</span>}
          </div>
          {lastGame && (
            <>
              <RoundSummaryTable
                date={lastGame.date}
                course={lastGame.course}
                players={lastGame.players}
                showPoints={!lastIsScorecard}
                showBuckets={!lastIsScorecard}
                showPge={!lastIsScorecard}
              />
              <button
                type="button"
                onClick={() => setShowLastBreakdown(true)}
                className="mt-2 text-sm font-semibold text-primary-700 dark:text-primary-400 hover:underline"
              >
                See hole-by-hole breakdown →
              </button>
            </>
          )}
        </div>

        <div>
          <div className="text-sm font-semibold text-neutral-500 mb-2">All-time leaderboard</div>

          {error && <p className="text-sm text-danger-500">{error}</p>}

          {!rows && !error && <SkeletonRows count={5} withAvatar={false} />}

          {rows && rows.length === 0 && (
            <EmptyState message="No rounds recorded yet. Play a round to start building history." />
          )}

          {rows && rows.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                    <th className="px-3 py-2.5 font-semibold">Player</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Rounds</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Wins</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Holes won</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Buckets</th>
                    <th className="px-3 py-2.5 font-semibold text-right">PG&amp;E</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Total pts</th>
                    <th className="px-3 py-2.5 font-semibold text-right">🍺 Owed</th>
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .slice()
                    .sort((a, b) => b.matchWins - a.matchWins || b.totalPoints - a.totalPoints)
                    .map((r, i) => {
                      const maxTotal = Math.max(...rows.map((row) => row.totalPoints), 1);
                      return (
                        <tr key={r.name} className="border-b border-neutral-100 dark:border-neutral-800 last:border-0">
                          <td className="px-3 py-2.5 font-semibold">
                            {MEDALS[i] && <span className="mr-1">{MEDALS[i]}</span>}
                            {r.name}
                          </td>
                          <td className="px-3 py-2.5 text-right">{r.roundsPlayed}</td>
                          <td className="px-3 py-2.5 text-right text-primary-700 dark:text-primary-400 font-semibold">
                            {r.matchWins}
                          </td>
                          <td className="px-3 py-2.5 text-right">{r.holesWon}</td>
                          <td className="px-3 py-2.5 text-right">{r.bucketsWon}</td>
                          <td className="px-3 py-2.5 text-right">{r.pgeWon}</td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <span className="w-14">
                                <PointsBar value={r.totalPoints} max={maxTotal} />
                              </span>
                              <span className="w-8 text-right">{r.totalPoints}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right">{r.beersOwed}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {showCurrentBreakdown && state && (
        <HoleBreakdownModal
          course={state.course}
          players={state.players.map((p) => p.name)}
          holes={state.results}
          showPoints={!currentIsScorecard}
          onClose={() => setShowCurrentBreakdown(false)}
        />
      )}

      {showLastBreakdown && lastGame && (
        <HoleBreakdownModal
          course={lastGame.course}
          players={lastGame.players.map((p) => p.name)}
          holes={lastGame.holes}
          showPoints={!lastIsScorecard}
          onClose={() => setShowLastBreakdown(false)}
        />
      )}
    </div>
  );
}
