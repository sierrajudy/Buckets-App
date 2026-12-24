/** "E" / "+3" / "-2" — the usual way a golf score is written against par. */
export function formatToPar(diff: number): string {
  if (diff === 0) return "E";
  return diff > 0 ? `+${diff}` : `${diff}`;
}
