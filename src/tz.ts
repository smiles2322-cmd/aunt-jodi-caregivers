/** Aunt Jodi's home time zone. Every time and date the app shows or computes uses this, never the phone's own zone. */
export const TZ = "America/Chicago";
const partsFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
const DOW: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
/** Wall-clock parts in Chicago. */
export function ct(d: Date = new Date()) {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, dow: DOW[p.weekday as string] ?? 0 };
}
/** "2026-12-01" for the Chicago calendar day. */
export const ctYMD = (d: Date = new Date()) => { const c = ct(d); return `${c.y}-${String(c.m).padStart(2, "0")}-${String(c.d).padStart(2, "0")}`; };
/** "07:35" (24h) Chicago wall time, for <input type="time">. */
export const ctHM = (d: Date = new Date()) => { const c = ct(d); return `${String(c.h).padStart(2, "0")}:${String(c.mi).padStart(2, "0")}`; };
/** "CST" or "CDT". */
export const ctZone = (d: Date = new Date()) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "short" }).formatToParts(d).find((x) => x.type === "timeZoneName")?.value || "CT";
/** "7:35 AM CST" */
export const fmtTimeZ = (iso: string | Date) => new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit", timeZoneName: "short" });
/** "Tuesday, December 1" in Chicago. */
export const ctLongDate = (d: Date = new Date()) => d.toLocaleDateString("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric" });
