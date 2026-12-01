// Reads medicine doses out of caregiver shift notes / updates. Shared by the API (source of truth) and the UI preview.
// A line counts when it names Lorazepam, Morphine or Hydrocodone and isn't about a future/skipped dose
// ("due", "next", "not", "refused", "skip", "held", "will"). The time is the clock time written on the line
// (e.g. "2:15 PM", "4pm", "16:00") in America/Chicago, or the note's save time when no time is written.
const MEDS = ["lorazepam", "morphine", "hydrocodone"];
// Common misspellings caregivers type on a phone (e.g. "Lorazapam") still count.
const SPELL = { lorazepam: /\blor[ae]z[aei]?pa[mn]\b/, morphine: /\bmor(ph|f)[ei]ne?\b/, hydrocodone: /\bhydr[oa]cod[oa]ne?\b/ };
const NEG = /\b(not|didn'?t|did not|don'?t|no|never|skip|skipped|refused|declined|held|hold|due|next|will|should|need|needs|later|ask|asked|call)\b/;
const TZ = "America/Chicago";

function tzOffsetMin(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}
/** Epoch ms for wall-clock h:m on the Chicago calendar day containing `ref` (days back by `back`). */
function chicagoAt(ref, h, m, back = 0) {
  const off = tzOffsetMin(ref);
  const local = new Date(ref + off * 60000); // Chicago wall time, read via UTC getters
  const guess = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - back, h, m) - off * 60000;
  return guess + (off - tzOffsetMin(guess)) * 60000; // DST-safe
}

export function parseMedText(text, nowMs = Date.now()) {
  const out = [];
  for (const raw of String(text || "").split(/\r?\n|(?<=[.;!])\s+/)) {
    const line = raw.trim(); if (!line || line.length > 400) continue;
    const l = line.toLowerCase();
    const meds = MEDS.filter((m) => SPELL[m].test(l));
    if (!meds.length || NEG.test(l)) continue;
    let at = nowMs, explicit = false;
    const t = l.match(/\b(\d{1,2}):(\d{2})\s*(a\.?m\.?|p\.?m\.?)?/) || l.match(/\b(\d{1,2})\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/);
    if (t) {
      let h = +t[1], mi = 0, ap = "";
      if (t[3] !== undefined || /^\d{2}$/.test(t[2] || "")) { mi = +t[2]; ap = (t[3] || "").replace(/\./g, ""); } else ap = (t[2] || "").replace(/\./g, "");
      if (h > 23 || mi > 59 || (ap && (h < 1 || h > 12))) continue;
      if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0;
      let c = chicagoAt(nowMs, h, mi);
      if (!ap && h >= 1 && h <= 12) { // no AM/PM: take the most recent of the two readings
        const alt = chicagoAt(nowMs, (h % 12) + 12 === 24 ? 12 : (h % 12) + 12, mi);
        const am = chicagoAt(nowMs, h % 12, mi);
        c = [alt, am].filter((x) => x <= nowMs + 5 * 60e3).sort((a, b) => b - a)[0] ?? am;
      }
      if (c > nowMs + 5 * 60e3) c = chicagoAt(nowMs, h, mi, 1); // later than now → yesterday
      at = c; explicit = true;
    }
    if (nowMs - at > 12 * 3600e3) continue;
    for (const med of meds) out.push({ med, at, explicit, line });
  }
  return out;
}

/** Lines in `next` that weren't in `prev` (multiset diff), so re-saving the same notes never logs a dose twice. */
export function newLines(prev, next) {
  const seen = new Map();
  for (const l of String(prev || "").split(/\r?\n/)) { const k = l.trim(); if (k) seen.set(k, (seen.get(k) || 0) + 1); }
  const out = [];
  for (const l of String(next || "").split(/\r?\n/)) { const k = l.trim(); if (!k) continue; const n = seen.get(k) || 0; if (n > 0) seen.set(k, n - 1); else out.push(k); }
  return out.join("\n");
}
