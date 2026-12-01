import { fmtTime, type NextUp, type Server } from "./store";
import { where, type Fix } from "./geo";

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "17:00" -> "5:00 PM" */
export function time12(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "today", "tomorrow" or the weekday name for the next shift's local start (America/Chicago, from the server). */
export function whenWord(n: NextUp) {
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const t = new Date(); const tm = new Date(t.getTime() + 864e5);
  const day = n.at.slice(0, 10);
  return day === ymd(t) ? "today" : day === ymd(tm) ? "tomorrow" : DAYS[n.weekday];
}

export function nextLine(n: NextUp) {
  const shift = n.label ? ` for the ${n.label.toLowerCase().replace(/ shift$/, "")} shift` : "";
  return `${n.name} is up next${shift}, ${whenWord(n)} at ${time12(n.start)}.`;
}

function noteSummary(notes: string) {
  // The caregiver's saved shift update, word for word (lines joined), capped only to keep the text message sendable.
  const one = (notes || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(" ").trim();
  return one.length > 1500 ? one.slice(0, 1497).trimEnd() + "..." : one;
}

export type ClockText = { body: string; to: { name: string; phone: string }[]; next: NextUp | null; why: string };

/** Clock-out text: goes to Jodi and the next scheduled caregiver (phone comes from the server only after unlock). */
export function departText(srv: Server, who: string, iso: string, fix: Fix | null | "skip", notes: string): ClockText {
  const next = srv.next_up || null;
  const jodi = { name: "Jodi", phone: srv.jodi_sms };
  const nextIsJodi = next && next.name.toLowerCase() === "jodi";
  const withNext = !!(next && next.phone && !nextIsJodi);
  const to = withNext ? [jodi, { name: next!.name, phone: next!.phone! }] : [jodi];
  const greet = withNext ? `Hi Jodi and ${next!.name},` : "Hi Jodi,";
  const note = noteSummary(notes);
  const body = (fix === "skip"
      ? `${greet} ${who}'s scheduled shift for Aunt Jodi ended at ${fmtTime(iso)} and ${who} is clocked out.`
      : `${greet} ${who} is clocking out for Aunt Jodi at ${fmtTime(iso)}${where(fix)}.`)
    + (note ? ` Shift update: ${/[.!?…]$/.test(note) ? note : note + "."}` : "")
    + (next ? ` ${nextLine(next)}` : "");
  const why = !next
    ? "No one is on the work schedule after you yet, so this text goes to Jodi only. Jodi can add shifts under Work schedule."
    : nextIsJodi ? "Jodi is up next, so this text goes to Jodi only."
    : !next.phone ? `${next.name} is up next but has no phone number on file, so this text goes to Jodi only.`
    : `This text goes to Jodi and ${next.name} (up next) in one group message.`;
  return { body, to, next, why };
}
