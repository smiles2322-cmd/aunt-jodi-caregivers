import { getState, setState, uid, fmtTime } from "./store";
import { smsLink } from "./sms";

export type Fix = { lat: number; lon: number; acc: number; at: number };
let last: Fix | null = null;
let watchId: number | null = null;
let inside: boolean | null = null;
type Listener = (e: { kind: "fix" | "arrive" | "depart" | "error"; fix?: Fix; msg?: string }) => void;
const listeners = new Set<Listener>();
export const onGeo = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l); }; };
const emit: Listener = (e) => listeners.forEach((l) => l(e));
export const lastFix = () => last;

export function distanceM(aLat: number, aLon: number, bLat: number, bLon: number) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (bLat - aLat) * r, dLon = (bLon - aLon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function where(f: Fix | null = last): string {
  if (!f) return " (location not available)";
  const home = getState().home;
  if (home) {
    const d = Math.round(distanceM(f.lat, f.lon, home.lat, home.lon));
    if (d <= home.radius) return ` (at Aunt Jodi's home, near ${f.lat.toFixed(4)}, ${f.lon.toFixed(4)})`;
    return ` (${d >= 1000 ? (d / 1609).toFixed(1) + " mi" : d + " m"} from Aunt Jodi's home, near ${f.lat.toFixed(4)}, ${f.lon.toFixed(4)})`;
  }
  return ` (near ${f.lat.toFixed(4)}, ${f.lon.toFixed(4)})`;
}

export function message(who: string, kind: "arrive" | "depart", iso: string, f: Fix | null = last) {
  return `${who} ${kind === "arrive" ? "arrived" : "departed"} for Aunt Jodi at ${fmtTime(iso)}${where(f)}.`;
}
export const messageLink = (who: string, kind: "arrive" | "depart", iso: string) => smsLink(message(who, kind, iso));

export function getFix(timeout = 8000): Promise<Fix | null> {
  return new Promise((res) => {
    if (!("geolocation" in navigator)) return res(null);
    navigator.geolocation.getCurrentPosition(
      (p) => { last = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; emit({ kind: "fix", fix: last }); res(last); },
      (e) => { emit({ kind: "error", msg: e.message }); res(null); },
      { enableHighAccuracy: true, timeout, maximumAge: 60000 },
    );
  });
}

export function startWatch() {
  if (watchId != null || !("geolocation" in navigator)) return;
  watchId = navigator.geolocation.watchPosition(
    (p) => {
      last = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
      emit({ kind: "fix", fix: last });
      const s = getState();
      if (!s.home) return;
      const d = distanceM(last.lat, last.lon, s.home.lat, s.home.lon);
      // hysteresis so GPS jitter at the edge doesn't flap
      const nowInside = inside === null ? d <= s.home.radius : inside ? d <= s.home.radius * 1.5 : d <= s.home.radius;
      if (inside !== null && nowInside !== inside) {
        const kind = nowInside ? "arrive" : "depart";
        autoClock(kind);
        emit({ kind, fix: last });
      }
      inside = nowInside;
    },
    (e) => emit({ kind: "error", msg: e.message }),
    { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 },
  );
}
export function stopWatch() { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; inside = null; }

function autoClock(kind: "arrive" | "depart") {
  const now = new Date().toISOString();
  setState((s) => {
    const who = s.caregiver;
    if (kind === "arrive") {
      if (s.clock.some((c) => c.name === who && !c.outAt)) return s;
      return { ...s, clock: [...s.clock, { id: uid(), name: who, inAt: now, inPos: where(), via: "geo" }] };
    }
    const clock = s.clock.map((c) => (c.name === who && !c.outAt ? { ...c, outAt: now, outPos: where(), via: "geo" as const } : c));
    return { ...s, clock };
  });
}
