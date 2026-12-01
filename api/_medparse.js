// Reads medicine doses out of caregiver shift notes / updates. Shared by the API (source of truth) and the UI preview.
// A line counts when it names Lorazepam, Morphine or Hydrocodone and isn't about a future/skipped dose
// ("due", "next", "not", "refused", "skip", "held", "will"). The time is the clock time written on the line
// (e.g. "2:15 PM", "4pm", "16:00") in America/Chicago, or the note's save time when no time is written.
const MEDS = ["lorazepam", "morphine", "hydrocodone"];
// Names caregivers actually type, including common phone misspellings and brand names:
// Lorazepam: Lorazapam, Lorazpam, Lorazepan, Lorezepam, Ativan · Morphine: Morphin, Morfine, Morphene
// Hydrocodone: Hydrocodne, Hydrocodon, Hydrocodene, Norco, Vicodin
const SPELL = {
  lorazepam: /\b(lor[aeiou]?z[aeiou]?p[aeiou]?[mn]e?|ativan)\b/g,
  morphine: /\b(mor(ph|f)[aeiou]?n[e]?|mso4)\b/g,
  hydrocodone: /\b(hydr[aeiou]?c[aeiou]?d[aeiou]?ne?|norco|vicodin)\b/g,
};
// Negation / not-given / future words count ONLY when attached to the medicine itself
// ("did not give Morphine", "refused Lorazepam", "no morphine", "Hydrocodone due at 10", "next Morphine",
// "Lorazepam was held"). Words elsewhere in the sentence ("...was not ready to eat") never cancel a dose.
const NEG_BEFORE = /\b(did\s*n[o']?t(\s+(give|get|take))?|didnt(\s+(give|get|take))?|not(\s+(give|given|take|taken))?|no|never|refused|refuses|declined|held|hold|holding|skip|skipped|skipping|won'?t|will(\s+(give|get))?|should(\s+(give|get))?|needs?(\s+to\s+(give|get|have))?|due|next|later|ask(ed)?(\s+about)?|call(ed)?(\s+about)?|remind(er)?|missed|without)\s+(her\s+|the\s+|a\s+|any\s+|more\s+|dose\s+of\s+|of\s+)*$/;
const NEG_AFTER = /^\s*(dose\s+)?((was|is|has\s+been|were|still|will\s+be)\s+)?(not\s+(given|taken|due|needed|yet|until)|(is|was|were|has|had)\s*n[o']?t\s+(been\s+)?(given|taken|due|needed)|(isnt|wasnt|hasnt)\s+(been\s+)?(given|taken|due|needed)|refused|declined|held|skipped|missed|due|next|later|needed|pending|scheduled|coming\s+up)\b/;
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

function readTime(seg, nowMs) {
  const t = seg.match(/\b(\d{1,2}):(\d{2})\s*(a\.?m\.?|p\.?m\.?)?/) || seg.match(/\b(\d{1,2})\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/);
  if (!t) return null;
  let h = +t[1], mi = 0, ap = "";
  if (t[3] !== undefined || /^\d{2}$/.test(t[2] || "")) { mi = +t[2]; ap = (t[3] || "").replace(/\./g, ""); } else ap = (t[2] || "").replace(/\./g, "");
  if (h > 23 || mi > 59 || (ap && (h < 1 || h > 12))) return null;
  if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0;
  let c = chicagoAt(nowMs, h, mi);
  if (!ap && h >= 1 && h <= 12) { // no AM/PM: take the most recent of the two readings
    const alt = chicagoAt(nowMs, (h % 12) + 12 === 24 ? 12 : (h % 12) + 12, mi);
    const am = chicagoAt(nowMs, h % 12, mi);
    c = [alt, am].filter((x) => x <= nowMs + 5 * 60e3).sort((a, b) => b - a)[0] ?? am;
  }
  if (c > nowMs + 5 * 60e3) c = chicagoAt(nowMs, h, mi, 1); // later than now → yesterday
  return c;
}

export function parseMedText(text, nowMs = Date.now()) {
  const out = [];
  for (const raw of String(text || "").split(/\r?\n|(?<=[.;!])\s+/)) {
    const line = raw.trim(); if (!line || line.length > 400) continue;
    const l = line.toLowerCase();
    // Every medicine mention in the sentence, in order.
    const hits = [];
    for (const med of MEDS) for (const m of l.matchAll(SPELL[med])) hits.push({ med, i: m.index, end: m.index + m[0].length });
    hits.sort((a, b) => a.i - b.i);
    const seen = new Set();
    hits.forEach((h, k) => {
      const before = l.slice(Math.max(0, h.i - 40), h.i);
      const after = l.slice(h.end, h.end + 30);
      if (NEG_BEFORE.test(before) || NEG_AFTER.test(after)) return;
      // Time written for THIS medicine: right after it (up to the next medicine), else earlier in the sentence.
      const nextI = k + 1 < hits.length ? hits[k + 1].i : l.length;
      const own = readTime(l.slice(h.end, nextI), nowMs) ?? readTime(l.slice(k ? hits[k - 1].end : 0, h.i), nowMs);
      const at = own ?? nowMs;
      if (nowMs - at > 12 * 3600e3) return;
      const key = h.med + "@" + at; if (seen.has(key)) return; seen.add(key);
      out.push({ med: h.med, at, explicit: own != null, line });
    });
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
