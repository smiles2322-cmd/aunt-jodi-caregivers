import { useEffect, useState } from "react";
import { TZ, ctYMD, fmtTimeZ } from "./tz";
import { api, getStore, subscribe } from "./store";

export type Med = "lorazepam" | "morphine" | "hydrocodone";
export const MED_LABEL: Record<Med, string> = { lorazepam: "Lorazepam", morphine: "Morphine", hydrocodone: "Hydrocodone" };
export type MedEntry = { id: string; med: Med; at: string; by: string | null; note: string; source: string; mine: boolean };
export type MedState = {
  now: string;
  lorazepam: { every_h: 8; last: { at: string; by: string | null; note: string; source?: string } | null; next_med: "lorazepam"; due: string | null };
  rotation: { every_h: 4; last: { med: Med; at: string; by: string | null; note: string; source?: string } | null; next_med: Med | null; due: string | null };
  log: MedEntry[];
};
export type DueItem = { key: "lorazepam" | "rotation"; med: Med; due: Date; every: number; last?: { med: Med; at: string; by: string | null; source?: string } };

// ---------- shared, PIN-session-only med state (polled every 30 s while unlocked) ----------
let state: MedState | null = null; let err = ""; let timer: number | undefined; const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const getMeds = () => state;
export async function loadMeds() {
  const srv = getStore().server;
  if (!srv || srv.me.must_change) { state = null; emit(); return; }
  try { state = await api<MedState>("meds"); err = ""; } catch (e: any) { err = e?.code || "error"; if (e?.status === 401) state = null; }
  emit();
}
export function useMeds() {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((n) => n + 1); subs.add(f);
    if (subs.size === 1) {
      loadMeds(); timer = window.setInterval(() => { if (document.visibilityState === "visible") loadMeds(); }, 30000);
    }
    return () => { subs.delete(f); if (!subs.size) { clearInterval(timer); timer = undefined; } };
  }, []);
  return { meds: state, err };
}
// reload when the caregiver unlocks/locks
let lastWho: string | undefined;
subscribe(() => { const who = getStore().server?.me.name; if (who !== lastWho) { lastWho = who; if (!who) { state = null; emit(); } else if (subs.size) loadMeds(); } });

export function dueItems(m: MedState | null): DueItem[] {
  if (!m) return [];
  const out: DueItem[] = [];
  if (m.lorazepam.due) out.push({ key: "lorazepam", med: "lorazepam", due: new Date(m.lorazepam.due), every: 8, last: m.lorazepam.last ? { med: "lorazepam", ...m.lorazepam.last } : undefined });
  if (m.rotation.due && m.rotation.next_med) out.push({ key: "rotation", med: m.rotation.next_med, due: new Date(m.rotation.due), every: 4, last: m.rotation.last || undefined });
  return out.sort((a, b) => a.due.getTime() - b.due.getTime());
}

export function countdown(due: Date, now = Date.now()) {
  const ms = due.getTime() - now; const a = Math.abs(ms);
  const h = Math.floor(a / 3600e3), m = Math.floor((a % 3600e3) / 60e3), s = Math.floor((a % 60e3) / 1000);
  const txt = h ? `${h}h ${String(m).padStart(2, "0")}m` : m ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
  return ms >= 0 ? `in ${txt}` : `overdue by ${txt}`;
}
export const dueText = (d: Date) => {
  const today = ctYMD() === ctYMD(d);
  return (today ? "" : d.toLocaleDateString("en-US", { timeZone: TZ, weekday: "short" }) + " ") + fmtTimeZ(d);
};

// ---------- alarm sound (Web Audio; iPhone needs one tap first to allow sound) ----------
let ctx: AudioContext | null = null;
export function audioReady() { return !!ctx && ctx.state === "running"; }
export async function unlockAudio() {
  const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return false;
  if (!ctx) ctx = new AC(); try { await ctx!.resume(); } catch { /* */ }
  return audioReady();
}
export function chime() {
  if (!ctx) return;
  const t0 = ctx.currentTime;
  [[880, 0], [1175, 0.28], [1568, 0.56], [1175, 1.0], [1568, 1.28]].forEach(([f, d]) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.5, t0 + d + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.45);
    o.connect(g).connect(ctx!.destination); o.start(t0 + d); o.stop(t0 + d + 0.5);
  });
}

// ---------- arming / snooze (this phone only) ----------
const ARM = "ajc-med-armed", SNZ = "ajc-med-snooze";
export const isArmed = () => localStorage.getItem(ARM) === "1";
export const setArmed = (v: boolean) => { localStorage.setItem(ARM, v ? "1" : "0"); emit(); };
const snoozes = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(SNZ) || "{}"); } catch { return {}; } };
export const snoozeKey = (d: DueItem) => `${d.key}|${d.due.toISOString()}`;
export const snoozedUntil = (d: DueItem) => snoozes()[snoozeKey(d)] || 0;
export function snooze(d: DueItem, min = 10) {
  const s = snoozes(); s[snoozeKey(d)] = Date.now() + min * 60e3;
  const keep = Object.fromEntries(Object.entries(s).filter(([, v]) => v > Date.now() - 864e5));
  localStorage.setItem(SNZ, JSON.stringify(keep)); emit();
}

export function notify(title: string, body: string) {
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    navigator.serviceWorker?.getRegistration().then((r) => { if (r) return r.showNotification(title, { body, tag: "ajc-med", requireInteraction: true } as any); new Notification(title, { body, tag: "ajc-med" }); })
      .catch(() => { try { new Notification(title, { body }); } catch { /* */ } });
  } catch { /* */ }
}

// ---------- iPhone closed-app alarms ----------
/** Server-built .ics (alerts 5 min before and at the due time). Opening it on iPhone shows "Add to Calendar";
 *  Calendar alerts ring even when Safari / the app is closed and the phone is locked. PIN session required. */
export const icsHref = (scope: "next" | "24h", key: "lorazepam" | "rotation" | "all" = "all") => `/api/med-ics?scope=${scope}&key=${key}`;
export function reminderText(items: DueItem[]) {
  return items.map((d) => `Give ${MED_LABEL[d.med]} to Aunt Jodi at ${d.due.toLocaleString("en-US", { timeZone: TZ, weekday: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short" })}`).join("\n");
}
export async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { /* */ } ta.remove(); return ok;
  }
}

// ---------- "dose logged" confirmation (shown app-wide right after any dose is logged) ----------
export type LoggedBanner = { med: Med; at: string; next: DueItem | null; by?: string };
let logged: LoggedBanner | null = null;
export const getLogged = () => logged;
export function setLogged(l: LoggedBanner | null) { logged = l; emit(); }
export function useLogged() { useMeds(); return logged; }
