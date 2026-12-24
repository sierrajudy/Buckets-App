import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { AvatarIcon } from "./Avatars";
import type { RoomState } from "../types";

const ORDINALS = ["1st", "2nd", "3rd"];

/** The lobby list is the TEE-OFF order, top to bottom. The server stores the
 * wolf rotation instead: who's wolf on the first hole played, then the next,
 * and so on. The wolf tees off last, so the bottom of the list is wolf on
 * the opening hole, then it passes to the top of the list and works down:
 * list [A, B, C, D] <-> rotation [D, A, B, C]. */
function toWolfRotation(tee: string[]): string[] {
  return [tee[3], tee[0], tee[1], tee[2]];
}
function toTeeOrder(rotation: string[]): string[] {
  return [rotation[1], rotation[2], rotation[3], rotation[0]];
}

/** Lobby card for Wolf mode: the host drags players (or taps the arrows) into
 * the order they'll tee off — whoever ends up at the bottom is wolf on the
 * opening hole. Untouched, it's simply the order people joined the room in
 * (last to join is wolf first). The server wipes a hand-picked order whenever
 * the roster changes, so it can never go stale against who's actually in the
 * room, and it can be changed any time before the round starts. */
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

  // The list is laid out ONCE, in the order the server has (`tee`), and never
  // re-ordered in the page while you drag — rows just slide up and down with
  // CSS transforms. That matters on phones: a touch is bound to the element it
  // started on, and the moment that element is moved in the page (which is
  // what re-sorting a list does) the browser stops sending its touch events,
  // so a re-sorting list can't be dragged with a finger.
  const tee = state.wolfOrder ? toTeeOrder(state.wolfOrder) : state.players.map((p) => p.name);
  const teeKey = tee.join("|");
  // Where the rows are shown while dragging (`preview`) and for the moment
  // after letting go until the server confirms the new order (`pending`), so
  // nothing snaps back and forth waiting on the network.
  const [dragName, setDragName] = useState<string | null>(null);
  const [preview, setPreview] = useState<string[] | null>(null);
  const [pending, setPending] = useState<string[] | null>(null);
  // Each row slot's resting top (px), measured when a drag starts.
  const [slots, setSlots] = useState<number[]>([]);
  const previewRef = useRef<string[] | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const listRef = useRef<HTMLDivElement | null>(null);
  const slotsRef = useRef<number[]>([]);

  // Tracked on `window`, so a finger or mouse that wanders off the row keeps
  // dragging it.
  const dragRef = useRef<{ name: string; start: string[] } | null>(null);
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanupRef.current?.(), []);
  useEffect(() => {
    // The server's order caught up with what we're showing — drop the stopgap.
    if (pending && pending.join("|") === teeKey) setPending(null);
  }, [pending, teeKey]);

  const cardCls = "bg-black/30 backdrop-blur-sm rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4";

  if (state.players.length !== 4) {
    return (
      <div className={`${cardCls} text-center text-sm text-white`}>
        Waiting for 4 players to set the wolf order ({state.players.length}/4)
      </div>
    );
  }

  const shown = preview ?? pending ?? tee;
  const isCustom = state.wolfOrder !== null;

  async function apply(nextTee: string[] | null) {
    setBusy(true);
    setError(null);
    if (nextTee) {
      // Measure now so the rows can slide to their new places (arrows too).
      if (slotsRef.current.length !== 4) measureSlots();
      setPending(nextTee);
    }
    const res = await onSetOrder(nextTee ? toWolfRotation(nextTee) : null);
    setBusy(false);
    if (!res.ok) {
      setPending(null);
      setError(res.error || "Couldn't set the wolf order.");
    }
  }

  function measureSlots() {
    const tops = tee.map((n) => rowRefs.current[n]?.offsetTop ?? 0);
    slotsRef.current = tops;
    setSlots(tops);
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= tee.length) return;
    const base = pending ?? tee;
    const next = [...base];
    [next[index], next[target]] = [next[target], next[index]];
    apply(next);
  }

  /** The slot a pointer at `clientY` is over (the last slot whose top it has
   * passed), measured against the list's fixed resting positions. */
  function slotAt(clientY: number): number {
    const top = listRef.current?.getBoundingClientRect().top ?? 0;
    const rel = clientY - top;
    let idx = 0;
    slotsRef.current.forEach((slotTop, k) => {
      if (rel >= slotTop) idx = k;
    });
    return idx;
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>, name: string) {
    if (!isHost || busy || dragRef.current) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const start = pending ?? tee;
    measureSlots();
    dragRef.current = { name, start };
    previewRef.current = start;
    setDragName(name);
    setPreview(start);

    function onMove(ev: PointerEvent) {
      const drag = dragRef.current;
      const current = previewRef.current;
      if (!drag || !current) return;
      const without = current.filter((n) => n !== drag.name);
      const idx = slotAt(ev.clientY);
      const next = [...without.slice(0, idx), drag.name, ...without.slice(idx)];
      if (next.some((n, i) => n !== current[i])) {
        previewRef.current = next;
        setPreview(next);
      }
    }
    function finish() {
      cleanupRef.current?.();
      const drag = dragRef.current;
      const finalOrder = previewRef.current;
      dragRef.current = null;
      previewRef.current = null;
      setDragName(null);
      setPreview(null);
      if (drag && finalOrder && finalOrder.some((n, i) => n !== drag.start[i])) applyRef.current(finalOrder);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    cleanupRef.current = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      cleanupRef.current = null;
    };
  }

  function avatarFor(name: string) {
    return state.players.find((p) => p.name === name)?.avatar ?? null;
  }

  return (
    <div className={cardCls}>
      <div className="text-sm font-semibold text-white mb-1">🐺 Wolf order</div>
      <p className="text-xs text-white/70 mb-3">
        {isHost
          ? "Drag players into the order they'll tee off. Whoever's at the bottom is the wolf on the opening hole, then it passes to the top of the list and works down. You can change this any time before the round starts."
          : "The host picks the tee-off order. Whoever's at the bottom is the wolf on the opening hole, then it passes to the top and works down."}
      </p>

      <div ref={listRef} className="relative space-y-2">
        {tee.map((name, baseIdx) => {
          const i = shown.indexOf(name);
          const isWolf = i === shown.length - 1;
          const dragging = dragName === name;
          const dy = slots.length === 4 ? slots[i] - slots[baseIdx] : 0;
          return (
            <div
              key={name}
              ref={(el) => {
                rowRefs.current[name] = el;
              }}
              style={{ transform: dy ? `translateY(${dy}px)` : undefined }}
              className={`flex items-center gap-2 rounded-lg px-2 py-1.5 transition-[transform,background-color] duration-150 ${
                dragging
                  ? "relative z-10 bg-white/25 ring-2 ring-white/60 shadow-lg"
                  : isWolf
                    ? "bg-indigo-400/20"
                    : "bg-white/5"
              }`}
            >
              {/* The drag handle is the whole left side — grip, avatar and name.
                  touch-none stops the page scrolling away under a finger that
                  started on it; the rest of the row still scrolls normally. */}
              <div
                className={`flex items-center gap-2 flex-1 min-w-0 select-none ${
                  isHost ? "cursor-grab active:cursor-grabbing touch-none" : ""
                }`}
                style={{ WebkitTouchCallout: "none" }}
                onContextMenu={(e) => isHost && e.preventDefault()}
                onPointerDown={(e) => onPointerDown(e, name)}
              >
                {isHost && <GripVertical size={16} className="text-white/50 shrink-0" aria-hidden />}
                <span className="w-9 shrink-0 text-xs font-bold uppercase tracking-wide text-white/70">
                  {isWolf ? "🐺" : ORDINALS[i]}
                </span>
                <AvatarIcon avatar={avatarFor(name)} className="w-7 h-7 shrink-0" />
                <span className="text-sm font-medium text-white truncate">{name}</span>
                {isWolf && (
                  <span className="shrink-0 rounded-full bg-indigo-300/30 text-indigo-100 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5">
                    Wolf
                  </span>
                )}
              </div>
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
                    disabled={busy || i === shown.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label={`Move ${name} down`}
                    className="rounded-md border border-white/30 text-white disabled:opacity-30 hover:bg-white/10 p-1.5"
                  >
                    <ArrowDown size={14} aria-hidden />
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>

      {isHost && isCustom && (
        <button
          type="button"
          disabled={busy}
          onClick={() => apply(null)}
          className="mt-3 text-xs font-semibold text-white/70 hover:text-white underline underline-offset-2 disabled:opacity-50"
        >
          Reset to the order everyone joined in
        </button>
      )}

      {error && <p className="text-xs text-danger-400 mt-2">{error}</p>}
    </div>
  );
}
