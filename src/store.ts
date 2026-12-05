import { useCallback, useEffect, useState } from "react";

// ---------- server data shapes ----------
export type ClockRec = { id: string; in_at: string; out_at: string | null; in_pos?: string; out_pos?: string; via: string; out_via?: string | null; legacy_open?: boolean; planned_out_at?: string | null; out_edit_note?: string | null };
export type Signed = { id: string; initials: string; signature_img: string; shift_date: string; start_time: string; end_time: string; at: string; done: number; total: number; checked: string[] };
export type TrainingRec = Record<string, { lessonsDone: number[]; quizScore: number | null; passedAt: string | null }>;
export type Person = {
  name: string; clock: ClockRec[]; notes: string; log: { at: string; text: string }[]; checklist: Record<string, boolean>;
  initials: string; signature_img: string; signatures: Signed[]; training: TrainingRec;
  has_pin?: boolean; pin_temp?: boolean; role?: string;
  phone?: string; email?: string | null; sms_carrier?: string; push_devices?: number;
};
export type Server = {
  me: { name: string; role: "admin" | "caregiver"; must_change: boolean };
  mine: Person; phones: { name: string; phone: string }[]; jodi_sms: string;
  on_now: { name: string; in_at: string; via: string; legacy_open?: boolean; planned_out_at?: string | null; id?: string }[]; team?: Person[];
  next_up?: NextUp | null;
  max_shift_hours?: number;
  handoffs?: { received: Handoff[]; sent: { to: string | null; at: string; auto: boolean; out_via?: string | null; reason?: string | null; paths?: HandoffPaths }[] };
};
export type HandoffPaths = { in_app: boolean; push: Record<string, string>; text_email: Record<string, string>; calendar: string | null };
export type Handoff = { id: string; from: string; to: string | null; at: string; auto: boolean; notes: string; quick: string | null; out_via?: string | null; reason?: string | null; paths?: HandoffPaths };
export type NextUp = { name: string; label: string; weekday: number; start: string; end: string; at: string; phone: string | null };
export type Shift = { id: string; weekday: number; start: string; end: string; label: string; caregiver: string; effective_from?: string | null; effective_until?: string | null };
export type Status = { caregivers: { name: string; role: string; has_pin: boolean }[]; admin_ready: boolean };
export type HomeSpot = { lat?: number; lon?: number; radius: number; setAt: string; address?: string };
export type Local = { lastName?: string; home?: HomeSpot; geoAuto: boolean };

type Store = { status: Status | null; server: Server | null; loading: boolean; offline: boolean; syncedAt: string | null; local: Local };

const LKEY = "ajc-device-v3"; // device settings only (no personal records)
// Remove data left on this device by older, unprotected versions of the app.
try { localStorage.removeItem("ajc-state"); localStorage.removeItem("ajc-state-v2"); } catch { /* */ }
const loadLocal = (): Local => { try { return { geoAuto: false, ...JSON.parse(localStorage.getItem(LKEY) || "{}") }; } catch { return { geoAuto: false }; } };

let store: Store = { status: null, server: null, loading: true, offline: false, syncedAt: null, local: loadLocal() };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const getStore = () => store;
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
function patch(p: Partial<Store>) { store = { ...store, ...p }; emit(); }
export function setLocal(fn: (l: Local) => Local) {
  const local = fn(store.local); localStorage.setItem(LKEY, JSON.stringify(local)); patch({ local });
}
export function useStore(): Store {
  const [, force] = useState(0);
  const r = useCallback(() => force((n) => n + 1), []);
  useEffect(() => { subs.add(r); return () => { subs.delete(r); }; }, [r]);
  return store;
}

// ---------- API ----------
export class ApiError extends Error {
  code: string; status: number;
  constructor(code: string, status: number) { super(code); this.code = code; this.status = status; }
}
export async function api<T = any>(action: string, body?: unknown, query = ""): Promise<T> {
  const r = await fetch(`/api/${action}${query}`, body === undefined
    ? { credentials: "same-origin", cache: "no-store" }
    : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-AJC": "1" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && action !== "login" && action !== "setup") patch({ server: null });
    throw new ApiError(data.error || "error", r.status);
  }
  return data as T;
}
export async function refreshStatus() {
  try { patch({ status: await api<Status>("status"), offline: false }); } catch { patch({ offline: true }); }
}
export async function refresh() {
  try { patch({ server: await api<Server>("state"), loading: false, offline: false, syncedAt: new Date().toISOString() }); }
  catch (e) {
    // Only a real "session ended" (401) locks the screen. A network blip (iPhone waking up, weak signal)
    // or a server hiccup keeps the caregiver's screen and typing exactly as it is.
    if (e instanceof ApiError && e.status === 401) patch({ server: null, loading: false });
    else patch({ loading: false, offline: !(e instanceof ApiError) || store.offline });
  }
}
export async function login(name: string, pin: string) {
  const r = await api<{ name: string; must_change: boolean }>("login", { name, pin });
  setLocal((l) => ({ ...l, lastName: name }));
  await refresh(); return r;
}
export async function setupAdmin(phone: string, pin: string) {
  await api("setup", { phone, pin }); await refreshStatus(); await refresh();
}
export async function lock() {
  try { await api("logout", {}); } catch { /* */ }
  patch({ server: null }); refreshStatus();
}
/** Call a write endpoint, then reload this caregiver's state from the server. */
export async function act(action: string, body: unknown) {
  const r = await api(action, body); await refresh(); return r;
}
export function boot() { refreshStatus(); refresh(); }

// ---------- formatting ----------
// All app times are Aunt Jodi's time (America/Chicago), whatever zone the phone is set to.
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" });
export const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric" });
/** datetime-local value in America/Chicago. */
export function ctInputValue(iso?: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(iso ? new Date(iso) : new Date());
  const g = (ty: string) => parts.find((p) => p.type === ty)?.value || "";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}
type AutoSrc = { auto?: boolean; out_via?: string | null; reason?: string | null; out_pos?: string; via?: string };
export function autoLabel(x: AutoSrc): string | null {
  if (x.reason) return x.reason;
  const via = x.out_via || "";
  if (via === "auto-next-caregiver") return "Auto · next caregiver clocked in";
  if (via === "auto-max-12h") return "Auto · max shift";
  if (via === "auto-shift-end") return "Auto · planned shift end";
  if (via === "schedule" || x.out_pos === "Scheduled shift end") return "Auto · scheduled shift end";
  if (via === "admin") return "Clocked out by Jodi";
  if (via === "geo" || x.via === "geo") return "Auto · departure detected";
  if (x.auto) return "Auto";
  return null;
}

export const ERR: Record<string, string> = {
  bad_pin: "That PIN didn't match. Try again.", locked: "Too many tries. This name is locked for 15 minutes.",
  no_pin: "No PIN yet. Ask Jodi to set a temporary PIN for you.", pin_format: "Use 4 to 6 digits.",
  bad_confirm: "That isn't Jodi's mobile number on file.", already_setup: "Jodi's PIN is already set.",
  forbidden: "You can only change your own records.", unauthorized: "Please unlock with your PIN again.",
  must_change: "Please choose your own PIN first.", bad_input: "Please write 1 to 2,000 characters.", not_found: "That topic or post was removed.", duplicate: "A topic with that name already exists.",
  already_in: "You're already clocked in.", not_in: "You're not clocked in.", no_initials: "Please save initials first.",
};
export const errText = (e: unknown) => (e instanceof ApiError ? ERR[e.code] || "Something went wrong. Try again." : "Can't reach the server. Check your connection.");
/** Plain words for a save that did NOT reach the database. */
export const saveErrText = (e: unknown) => e instanceof ApiError
  ? (e.status === 401 ? "Your unlock ended, so this was NOT saved. Your words are kept on this phone. Unlock with your PIN and tap Save again." : `NOT saved: ${ERR[e.code] || "the server had a problem (" + e.status + ")"}. Your words are still here. Tap Save again.`)
  : "NOT saved: no connection to the server. Your words are kept on this phone. Tap Save again when you have signal.";
