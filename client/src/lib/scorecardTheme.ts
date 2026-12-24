/** Class names for scorecard mode's "classic paper scorecard" look — see
 * components/ScorecardBackdrop.tsx for the scene they sit on. */

/** Card look to use in scorecard mode in place of the translucent dark glass
 * the other modes use over their dark scenes: dark-green "ink" panels with
 * light text, which stay legible on pale paper without every white-text
 * class on those screens needing a dark-on-light variant. */
export const SCORECARD_CARD_CLS = "bg-emerald-950/95 shadow-md";

/** Cream card-stock base color for a screen's root element. */
export const SCORECARD_BG_CLS = "bg-[#f3ecd9]";
