const KEY = "buckets:topClear";

/** Some phones (a foldable's cover screen, for one) draw the clock and Wi-Fi
 * indicator on top of the app's top-right buttons. This is a per-device
 * switch, kept in this browser only, that adds blank space above every
 * screen so those buttons sit clear of it — it never touches anyone else's
 * phone or the shared game. */
export function isTopClearOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setTopClear(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked — still apply it for this visit.
  }
  applyTopClear();
}

export function applyTopClear(): void {
  document.documentElement.classList.toggle("top-clear", isTopClearOn());
}
