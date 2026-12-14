import { getStore, act, fmtTime } from "./store";

export type Fix = { lat: number; lon: number; acc: number; at: number };
let last: Fix | null = null;
let watchId: number | null = null;
let inside: boolean | null = null;
type Listener = (e: { kind: "fix" | "arrive" | "depart" | "error"; fix?: Fix; msg?: string; code?: number }) => void;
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
  const home = getStore().local.home;
  if (home && home.lat != null && home.lon != null) {
    const d = Math.round(distanceM(f.lat, f.lon, home.lat, home.lon));
    if (d <= home.radius) return ` (at Aunt Jodi's home, near ${f.lat.toFixed(4)}, ${f.lon.toFixed(4)})`;
    return ` (${d >= 1000 ? (d / 1609).toFixed(1) + " mi" : d + " m"} from Aunt Jodi's home, near ${f.lat.toFixed(4)}, ${f.lon.toFixed(4)})`;
  }
  return ` (near ${f.lat.toFixed(4)}, ${f.lon.toFixed(4)})`;
}

export function message(who: string, kind: "arrive" | "depart", iso: string, f: Fix | null = last) {
  return `${who} ${kind === "arrive" ? "arrived" : "departed"} for Aunt Jodi at ${fmtTime(iso)}${where(f)}.`;
}

export function getFix(timeout = 20000): Promise<Fix | null> {
  return new Promise((res) => {
    if (!("geolocation" in navigator)) return res(null);
    navigator.geolocation.getCurrentPosition(
      (p) => { last = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; emit({ kind: "fix", fix: last }); res(last); },
      (e) => { emit({ kind: "error", msg: e.message, code: e.code }); res(null); },
      { enableHighAccuracy: true, timeout: Math.max(timeout, 20000), maximumAge: 120000 },
    );
  });
}

/** What the phone says about location for this site: "granted", "prompt", "denied", or "unknown" if the phone can't say. */
export async function permState(): Promise<string> {
  try { const p = await navigator.permissions?.query({ name: "geolocation" as PermissionName }); return p ? p.state : "unknown"; } catch { return "unknown"; }
}
export function onPermChange(cb: (state: string) => void): () => void {
  let st: PermissionStatus | null = null; let off = false;
  const h = () => { if (st) cb(st.state); };
  navigator.permissions?.query({ name: "geolocation" as PermissionName }).then((p) => { if (off) return; st = p; p.addEventListener("change", h); }).catch(() => {});
  return () => { off = true; st?.removeEventListener("change", h); };
}

/** Call straight from a tap. Asks the phone for location right inside the tap (iPhone needs that), and starts watching only after it works. */
export function askFromTap() {
  if (!("geolocation" in navigator)) return emit({ kind: "error", msg: "This browser has no location feature", code: 2 });
  stopWatch();
  navigator.geolocation.getCurrentPosition(
    (p) => { last = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; emit({ kind: "fix", fix: last }); startWatch(); },
    (e) => emit({ kind: "error", msg: e.message, code: e.code }),
    { enableHighAccuracy: true, timeout: 30000, maximumAge: 120000 },
  );
}

export function startWatch() {
  if (watchId != null || !("geolocation" in navigator)) return;
  watchId = navigator.geolocation.watchPosition(
    (p) => {
      last = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
      emit({ kind: "fix", fix: last });
      const s = getStore();
      if (!s.local.home || s.local.home.lat == null || s.local.home.lon == null || !s.server) return; // only while a caregiver is unlocked and a pin exists
      const d = distanceM(last.lat, last.lon, s.local.home.lat, s.local.home.lon);
      const r = s.local.home.radius;
      const nowInside = inside === null ? d <= r : inside ? d <= r * 1.5 : d <= r;
      if (inside !== null && nowInside !== inside) {
        const kind = nowInside ? "arrive" : "depart";
        const open = s.server.mine.clock.some((c) => !c.out_at);
        if ((kind === "arrive" && !open) || (kind === "depart" && open))
          act("clock", { kind: kind === "arrive" ? "in" : "out", pos: where(), via: "geo" }).catch(() => {});
        emit({ kind, fix: last });
      }
      inside = nowInside;
    },
    (e) => {
      // Permission denied ends the watch on iPhone. Clear it so "Try again" can start a fresh watch.
      if (e.code === 1 && watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; inside = null; }
      emit({ kind: "error", msg: e.message, code: e.code });
    },
    { enableHighAccuracy: true, maximumAge: 30000, timeout: 60000 },
  );
}
export function stopWatch() { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; inside = null; }
