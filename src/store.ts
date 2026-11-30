import { useCallback, useEffect, useState } from "react";

export type ClockRecord = { id: string; name: string; inAt: string; outAt?: string; inPos?: string; outPos?: string; via?: "button" | "geo" };
export type LogEntry = { at: string; who: string; text: string };
export type Signed = {
  id: string; caregiver: string; initials: string; signature?: string; date: string;
  start: string; end: string; at: string; done: number; total: number; checked: string[];
};
export type HomeSpot = { lat: number; lon: number; radius: number; setAt: string };
export type Training = Record<string, { lessonsDone: number[]; quizScore?: number; passedAt?: string }>;

export type State = {
  caregiver: string;
  clock: ClockRecord[];
  notes: Record<string, string>;
  log: LogEntry[];
  checklist: Record<string, boolean>;
  initials: Record<string, string>;
  signatureImg: Record<string, string>;
  signatures: Signed[];
  training: Record<string, Training>;
  home?: HomeSpot;
  geoAuto: boolean;
};

const KEY = "ajc-state-v2";
const LEGACY = "ajc-state"; // original single-file app

const blank = (): State => ({
  caregiver: "Tammy", clock: [], notes: {}, log: [], checklist: {}, initials: {}, signatureImg: {},
  signatures: [], training: {}, geoAuto: false,
});

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...blank(), ...JSON.parse(raw) };
    // Carry over data from the original app on this device, if any.
    const old = JSON.parse(localStorage.getItem(LEGACY) || "null");
    if (old) {
      const s = blank();
      if (old.caregiver) s.caregiver = old.caregiver;
      if (old.notes) s.notes[s.caregiver] = old.notes;
      if (old.initials) s.initials[s.caregiver] = old.initials;
      if (Array.isArray(old.signatures))
        s.signatures = old.signatures.map((r: any, i: number) => ({
          id: "legacy-" + i, caregiver: r.caregiver, initials: r.initials, date: r.date, start: r.start || "", end: r.end || "",
          at: r.timestamp || new Date().toISOString(), done: 0, total: 0, checked: [],
        }));
      return s;
    }
  } catch { /* ignore */ }
  return blank();
}

let state: State = load();
const subs = new Set<() => void>();
export function getState() { return state; }
export function setState(fn: (s: State) => State) {
  state = fn(state);
  localStorage.setItem(KEY, JSON.stringify(state));
  subs.forEach((f) => f());
}
export function useStore(): [State, typeof setState] {
  const [, force] = useState(0);
  const rerender = useCallback(() => force((n) => n + 1), []);
  useEffect(() => { subs.add(rerender); return () => { subs.delete(rerender); }; }, [rerender]);
  return [state, setState];
}
export function resetAll() { localStorage.removeItem(KEY); localStorage.removeItem(LEGACY); state = blank(); subs.forEach((f) => f()); }
export const uid = () => Math.random().toString(36).slice(2, 10);
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
export const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
