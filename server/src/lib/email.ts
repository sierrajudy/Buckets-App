const APP_URL = process.env.APP_URL || "https://buckets-7til.onrender.com";

async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn(`RESEND_API_KEY not set — skipping email to ${to}: ${subject}`);
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL || "Buckets <onboarding@resend.dev>",
      to,
      subject,
      html,
    }),
  });

  if (!res.ok) {
    console.error(`Failed to send email to ${to}:`, res.status, await res.text().catch(() => ""));
  }
}

/** Heads-up to the app's owner that the prepaid GolfKit balance (used for the
 * distance-to-the-green data) is running out. */
export async function sendGolfkitLowBalanceEmail(
  to: string,
  balanceDollars: number | null,
  outOfCredit: boolean,
): Promise<void> {
  const status = outOfCredit
    ? "The GolfKit balance has run out, so the app is using the free map data instead (fewer courses have distances)."
    : `The GolfKit balance is down to <strong>$${(balanceDollars ?? 0).toFixed(2)}</strong>.`;
  await sendEmail(
    to,
    outOfCredit ? "Buckets: GolfKit balance is empty" : "Buckets: GolfKit balance is running low",
    `
      <p>${status}</p>
      <p>Add credit at <a href="https://golfkit.dev/app?view=billing">golfkit.dev, Billing</a>. The smallest top-up is $5 and goes a long way: a whole course costs about 2 cents.</p>
      <p style="color: #888; font-size: 12px;">You'll get at most one of these a day.</p>
    `,
  );
}

export async function sendPasswordResetEmail(to: string, name: string, resetUrl: string): Promise<void> {
  await sendEmail(
    to,
    "Reset your Buckets password",
    `
      <p>Hi ${name},</p>
      <p>Someone requested a password reset for your Buckets account. Click below to set a new password — this link expires in 1 hour.</p>
      <p><a href="${resetUrl}">Reset your password</a></p>
      <p>If you didn't request this, you can safely ignore this email.</p>
    `,
  );
}

export async function sendRoundStartEmail(
  to: string,
  name: string,
  opts: { players: string[]; course: string; roomCode: string },
): Promise<void> {
  await sendEmail(
    to,
    `⛳ A round just started at ${opts.course}`,
    `
      <p>Hi ${name},</p>
      <p>${opts.players.join(", ")} just started a round at <strong>${opts.course}</strong>.</p>
      <p>Room code: <strong>${opts.roomCode}</strong></p>
      <p><a href="${APP_URL}">Open Buckets</a> and join as a spectator to watch the scorecard live.</p>
      <p style="color: #888; font-size: 12px;">You're getting this because you opted into round-start emails. Turn it off anytime in your Buckets profile.</p>
    `,
  );
}

/** Sent when a player adds a friend directly into their room (see
 * addFriendToRoom) and that friend isn't currently online to get the live
 * pop-up instead (see presence.ts). Unlike an old-style invite, there's
 * nothing to accept — they're already seated, this just tells them where.
 * The link carries ?code= the same way a shared room-code link already does
 * elsewhere in the app (see Home.tsx's codeFromLink), so opening it drops
 * the room code straight into the join form — plus ?role=, so Home
 * preselects "Just watching" for someone seated as a spectator (room was
 * full, or the round had already started past the lobby) instead of
 * defaulting to "Join as a player" and hitting a hard error when they just
 * click through without noticing they need to flip that toggle first. */
export async function sendAddedToRoundEmail(
  to: string,
  name: string,
  opts: { byName: string; roomCode: string; role: "player" | "spectator" },
): Promise<void> {
  const link = `${APP_URL}/?code=${opts.roomCode}&role=${opts.role}`;
  const action = opts.role === "player" ? "play in" : "spectate";
  await sendEmail(
    to,
    `⛳ ${opts.byName} added you to a round of Buckets`,
    `
      <p>Hi ${name},</p>
      <p>${opts.byName} added you to a round of Buckets — you're all set to ${action}, no need to accept anything, just hop in whenever you're ready.</p>
      <p>Room code: <strong>${opts.roomCode}</strong></p>
      <p><a href="${link}">${link}</a></p>
    `,
  );
}

export async function sendStandingsEmail(
  to: string,
  name: string,
  opts: { course: string; winner: string; players: { name: string; total: number }[] },
): Promise<void> {
  const rows = [...opts.players]
    .sort((a, b) => b.total - a.total)
    .map((p) => `<li>${p.name}${p.name === opts.winner ? " 🏆" : ""} — ${p.total} pts</li>`)
    .join("");

  await sendEmail(
    to,
    `🏆 ${opts.winner} won at ${opts.course}`,
    `
      <p>Hi ${name},</p>
      <p>A round just wrapped up at <strong>${opts.course}</strong>. Final standings:</p>
      <ul>${rows}</ul>
      <p><a href="${APP_URL}">Open Buckets</a> to see the full breakdown.</p>
      <p style="color: #888; font-size: 12px;">You're getting this because you opted into standings emails. Turn it off anytime in your Buckets profile.</p>
    `,
  );
}
