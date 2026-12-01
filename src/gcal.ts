/** One-tap "Open in Google Calendar": a pre-filled event with the exact update text. Works on iPhone without any login
 *  in this app (Google Calendar opens in Safari/the Calendar app and the caregiver taps Save). */
export function gcalLink(o: { title: string; details: string; start: Date; minutes?: number }) {
  const z = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = new Date(o.start.getTime() + (o.minutes ?? 5) * 60e3);
  const q = new URLSearchParams({ action: "TEMPLATE", text: o.title, details: o.details, dates: `${z(o.start)}/${z(end)}`, ctz: "America/Chicago" });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
/** New lines in `next` that weren't in `prev` (what the caregiver just added). */
export function addedText(prev: string, next: string) {
  const seen = new Map<string, number>();
  for (const l of (prev || "").split(/\r?\n/)) { const k = l.trim(); if (k) seen.set(k, (seen.get(k) || 0) + 1); }
  const out: string[] = [];
  for (const l of (next || "").split(/\r?\n/)) { const k = l.trim(); if (!k) continue; const n = seen.get(k) || 0; if (n > 0) seen.set(k, n - 1); else out.push(l.trimEnd()); }
  return out.join("\n");
}
export const APP_FOOT = (who: string) => `\n\n— ${who} · Aunt Jodi's Caregivers\nhttps://aunt-jodi-caregivers.vercel.app`;
