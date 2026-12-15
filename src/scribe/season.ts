import type { SeasonId } from "./kit";
export type { SeasonId } from "./kit";

/** ONE place for the season calendar. Dates are Aunt Jodi's local dates (America/Chicago). Edit this table to move a season.
 *  A date is [month, day]; easter(n) is n days from Easter Sunday; thanks(n) is n days from Thanksgiving Day (4th Thursday of November). */
type D = [number, number] | { easter: number } | { thanks: number };
export const SEASON_TABLE: { id: SeasonId; label: string; from: D; to: D }[] = [
  { id: "newyear", label: "New Year's", from: [12, 26], to: [1, 1] },
  { id: "winter", label: "Winter", from: [1, 2], to: [1, 31] },
  { id: "valentine", label: "Valentine's Day", from: [2, 1], to: [2, 14] },
  { id: "stpat", label: "St. Patrick's Day", from: [2, 15], to: [3, 17] },
  { id: "spring", label: "Spring and Easter", from: [3, 18], to: { easter: 1 } },
  { id: "summer", label: "Summer", from: { easter: 2 }, to: [6, 27] },
  { id: "july4", label: "Fourth of July", from: [6, 28], to: [7, 5] },
  { id: "backtoschool", label: "Late summer and back to school", from: [7, 6], to: [8, 31] },
  { id: "fall", label: "Fall", from: [9, 1], to: [9, 30] },
  { id: "halloween", label: "Halloween", from: [10, 1], to: [10, 31] },
  { id: "thanksgiving", label: "Thanksgiving", from: [11, 1], to: { thanks: 0 } },
  { id: "christmas", label: "Christmas", from: { thanks: 1 }, to: [12, 25] },
];

const dayNum = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m - 1, d) / 864e5);
/** Easter Sunday (Gregorian), as a day number. */
function easterDay(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return dayNum(y, month, day);
}
/** Thanksgiving Day: the fourth Thursday of November. */
function thanksDay(y: number) {
  const first = new Date(Date.UTC(y, 10, 1)).getUTCDay();
  return dayNum(y, 11, 1 + ((4 - first + 7) % 7) + 21);
}
const at = (y: number, d: D) => Array.isArray(d) ? dayNum(y, d[0], d[1]) : "easter" in d ? easterDay(y) + d.easter : thanksDay(y) + d.thanks;

/** Today's calendar date in Chicago. */
function chicagoToday(now: Date) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
  const g = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return { y: g("year"), m: g("month"), d: g("day") };
}
export function seasonFor(now: Date): SeasonId {
  const t = chicagoToday(now), today = dayNum(t.y, t.m, t.d);
  for (const y of [t.y - 1, t.y]) for (const s of SEASON_TABLE) {
    const from = at(y, s.from); let to = at(y, s.to);
    if (to < from) to = at(y + 1, s.to); // runs over New Year's Day
    if (today >= from && today <= to) return s.id;
  }
  return "winter";
}
const IDS = SEASON_TABLE.map((s) => s.id) as string[];
/** Hidden test switch: add ?scribeSeason=newyear (or a date like 2027-02-10) to the address to preview a season. Add ?scribeAct=snowman to repeat one action. */
export function previewParams() {
  try {
    const q = new URLSearchParams(location.search), s = q.get("scribeSeason"), a = q.get("scribeAct");
    let season: SeasonId | null = null;
    if (s && IDS.includes(s)) season = s as SeasonId;
    else if (s && /^\d{4}-\d{2}-\d{2}$/.test(s)) season = seasonFor(new Date(s + "T18:00:00Z"));
    return { season, act: a };
  } catch { return { season: null, act: null }; }
}
export const currentSeason = (): SeasonId => previewParams().season || seasonFor(new Date());
