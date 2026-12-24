/** Scorecard mode's theme: a classic paper golf scorecard — warm cream card
 * stock with faint printed grid lines, a double-ruled border, a green
 * margin line down the left like the hole-number column, and a pencil
 * resting in the bottom corner. Like the other backdrops it's pinned to the
 * viewport (position: fixed) so it stays put while the page scrolls over it.
 *
 * Callers pair it with SCORECARD_BG_CLS on their own root element and
 * SCORECARD_CARD_CLS for their cards (see lib/scorecardTheme.ts). */

export function ScorecardBackdrop() {
  const line = "rgba(30, 64, 175, 0.10)"; // faded blue-ink printing
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden>
      {/* printed grid */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `repeating-linear-gradient(0deg, ${line} 0px, ${line} 1px, transparent 1px, transparent 28px), repeating-linear-gradient(90deg, ${line} 0px, ${line} 1px, transparent 1px, transparent 28px)`,
        }}
      />
      {/* soft aged-paper vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(255,255,255,0.35) 0%, rgba(180,150,90,0.0) 55%, rgba(140,110,60,0.22) 100%)",
        }}
      />
      {/* double-ruled border */}
      <div className="absolute inset-2 border-2 border-emerald-900/40" />
      <div className="absolute inset-3 border border-emerald-900/30" />
      {/* green hole-number margin line */}
      <div className="absolute top-0 bottom-0 left-6 w-px bg-emerald-800/40" />
      <div className="absolute top-0 bottom-0 left-[26px] w-px bg-emerald-800/25" />
      {/* a pencil in the corner */}
      <svg
        viewBox="0 0 220 40"
        className="absolute -right-6 bottom-10 w-56 rotate-[-18deg] opacity-80"
        style={{ height: "auto" }}
      >
        <polygon points="0,20 24,8 24,32" fill="#e8c39a" stroke="#6b4f2a" strokeWidth="1.5" />
        <polygon points="0,20 8,16 8,24" fill="#1f2937" />
        <rect x="24" y="8" width="150" height="24" fill="#facc15" stroke="#a16207" strokeWidth="1.5" />
        <line x1="24" y1="16" x2="174" y2="16" stroke="#a16207" strokeWidth="1" opacity="0.5" />
        <line x1="24" y1="24" x2="174" y2="24" stroke="#a16207" strokeWidth="1" opacity="0.5" />
        <rect x="174" y="8" width="14" height="24" fill="#9ca3af" stroke="#4b5563" strokeWidth="1.5" />
        <rect x="188" y="8" width="26" height="24" rx="5" fill="#f472b6" stroke="#9d174d" strokeWidth="1.5" />
      </svg>
    </div>
  );
}
