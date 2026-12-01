import { useEffect, useState } from "react";
import { ct } from "./tz";

/** Days since 1970-01-01 for the device's LOCAL calendar date. Changes at local midnight. */
export function localDay(d = new Date()) {
  const c = ct(d); // Aunt Jodi's calendar day (America/Chicago), not the phone's
  return Math.floor(Date.UTC(c.y, c.m - 1, c.d) / 864e5);
}
/** Today's pick from a list: advances one step every local day and wraps around. */
export function dailyPick(len: number, offset = 0, d = new Date()) {
  return len ? (localDay(d) + offset) % len : 0;
}
/** Re-renders when the local date changes (app left open overnight, or reopened the next day). */
export function useLocalDay() {
  const [day, setDay] = useState(localDay());
  useEffect(() => {
    const tick = () => setDay(localDay());
    const t = setInterval(tick, 60 * 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return day;
}
