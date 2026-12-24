import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { AvatarIcon } from "./Avatars";
import type { RoomState } from "../types";

const ORDINALS = ["1st", "2nd", "3rd", "4th"];

/** Lobby card for Wolf mode: who's wolf on the first hole, and the order
 * the role rotates in after that. Left alone, the server rolls a random
 * order when the round starts; the host can instead pick it by hand here
 * (and put it back to random if they change their mind). The server wipes a
 * hand-picked order whenever the roster changes, so it can never go stale
 * against who's actually in the room. */
export function WolfOrderPicker({
  state,
  isHost,
  onSetOrder,
}: {
  state: RoomState;
  isHost: boolean;
  onSetOrder: (order: string[] | null) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cardCls = "bg-black/30 backdrop-blur-sm rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4";

  if (state.players.length !== 4) {
    return (
      <div className={`${cardCls} text-center text-sm text-white`}>
        Waiting for 4 players to set the wolf order ({state.players.length}/4)
      </div>
    );
  }

  const order = state.wolfOrder;

  async function apply(next: string[] | null) {
    setBusy(true);
    setError(null);
    const res = await onSetOrder(next);
    setBusy(false);
    if (!res.ok) setError(res.error || "Couldn't set the wolf order.");
  }

  function move(index: number, delta: -1 | 1) {
    if (!order) return;
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    apply(next);
  }

  function avatarFor(name: string) {
    return state.players.find((p) => p.name === name)?.avatar ?? null;
  }

  return (
    <div className={cardCls}>
      <div className="text-sm font-semibold text-white mb-1">🐺 Wolf order</div>

      {!order ? (
        <>
          <p className="text-xs text-white/70">
            {isHost
              ? "Left as is, the first wolf is picked at random when the round starts."
              : "The first wolf is picked at random when the round starts, unless the host sets an order."}
          </p>
          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={() => apply(state.players.map((p) => p.name))}
              className="mt-3 rounded-lg border border-white/40 text-white hover:bg-white/10 disabled:opacity-50 px-3 py-2 text-sm font-semibold"
            >
              Choose the order myself
            </button>
          )}
        </>
      ) : (
        <>
          <p className="text-xs text-white/70 mb-3">
            {isHost
              ? "Whoever's first is wolf on the opening hole, then it passes down the list and loops back around."
              : "The host set the wolf order. First is wolf on the opening hole, then it passes down the list."}
          </p>
          <div className="space-y-2">
            {order.map((name, i) => (
              <div key={name} className="flex items-center gap-2 rounded-lg px-2 py-1.5 bg-white/5">
                <span className="w-8 shrink-0 text-xs font-bold uppercase tracking-wide text-white/70">
                  {ORDINALS[i]}
                </span>
                <AvatarIcon avatar={avatarFor(name)} className="w-7 h-7 shrink-0" />
                <span className="text-sm font-medium text-white truncate flex-1">{name}</span>
                {isHost && (
                  <span className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={busy || i === 0}
                      onClick={() => move(i, -1)}
                      aria-label={`Move ${name} up`}
                      className="rounded-md border border-white/30 text-white disabled:opacity-30 hover:bg-white/10 p-1.5"
                    >
                      <ArrowUp size={14} aria-hidden />
                    </button>
                    <button
                      type="button"
                      disabled={busy || i === order.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label={`Move ${name} down`}
                      className="rounded-md border border-white/30 text-white disabled:opacity-30 hover:bg-white/10 p-1.5"
                    >
                      <ArrowDown size={14} aria-hidden />
                    </button>
                  </span>
                )}
              </div>
            ))}
          </div>
          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={() => apply(null)}
              className="mt-3 text-xs font-semibold text-white/70 hover:text-white underline underline-offset-2 disabled:opacity-50"
            >
              Back to random
            </button>
          )}
        </>
      )}

      {error && <p className="text-xs text-danger-400 mt-2">{error}</p>}
    </div>
  );
}
