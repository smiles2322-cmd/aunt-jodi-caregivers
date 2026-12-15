import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useStore } from "../store";
import { getDraft } from "../draft";
import { CHECKLIST_SECTIONS, DAY_ONLY_ITEMS, isDayShiftStart, TRAINING } from "../data";
import { ct } from "../tz";
import HelperChat, { navTo, AppHelpContact } from "./HelperChat";
import "./Helper.css";
import { SCRIBE_CLIPS, SCRIBE_CAROLS } from "../scribeVoice";
import { ACT_BY_ID, nextAct } from "../scribe/acts";
import { currentSeason, previewParams, type SeasonId } from "../scribe/season";
import Hat from "../scribe/Hat";

/** A friendly, free, on-device helper (plain app logic, no AI service).
 *  It shows on every page with rotating tips for that page, speaks up on its own when something
 *  needs attention, and opens a small chat to search the app. */

type Mood = "happy" | "alert" | "thinking";
type Tip = { id: string; mood: Mood; face?: Expr; text: string; sit?: boolean; go?: { tab: string; label: string; sub?: string; subLabel?: string } };
type P = [string, Expr?];

const TUCK = "ajc-helper-tucked", ROT = "ajc-helper-rot", SAY = "ajc-helper-say", MUTE = "ajc-helper-muted", INTRO = "ajc-helper-intro";
/** Scribe introduces himself: the very first tip a caregiver sees on this phone, then one tip in the normal rotation, at most once a day. */
const INTRO_TIP = "Hello there, my name is Scribe! I give tips about the app, and I can answer any questions you have about the app. Just tap me to ask.";
const introMode = (): "first" | "rotate" | "off" => { const at = Number(ls.get(INTRO) || 0) || 0; return !at ? "first" : Date.now() - at > 24 * 3600e3 ? "rotate" : "off"; };
const HOUSE = ["Empty all trash cans into the big trash can.", "Clean the microwave.", "Dust the ceiling fan."];
const PASS = 80;
const ckey = (sec: string, i: number) => sec + "|" + i;
const mins = (ms: number) => Math.max(1, Math.round(ms / 60000));
const ls = { get(k: string) { try { return localStorage.getItem(k); } catch { return null; } }, set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* */ } } };
const ss = (k: string) => { try { return sessionStorage.getItem(k) || ""; } catch { return ""; } };
const rotMap = (): Record<string, number> => { try { return JSON.parse(ls.get(ROT) || "{}"); } catch { return {}; } };
const getRot = (k: string) => rotMap()[k] || 0;
const bumpRot = (k: string) => { const m = rotMap(); m[k] = (m[k] || 0) + 1; ls.set(ROT, JSON.stringify(m)); };
const getSay = () => Number(ls.get(SAY) || 0) || 0;
const bumpSay = () => ls.set(SAY, String(getSay() + 1));
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
const pick = (id: string, say: number, list: string[]) => list[(say + hash(id)) % list.length];
const listJoin = (a: string[]) => (a.length > 1 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a[0] || "");
const CARE = (sub: string, subLabel: string, label: string) => ({ tab: "care", sub, subLabel, label });

const MENU_COMMON: P[] = [
  ["Add the app to your Home Screen: in Safari tap Share, then Add to Home Screen."],
  ["Set Aunt Jodi's home spot here so arrival tracking knows when you reach the house."],
];
/** Tips for each page and section, each said once across the whole app. The face matches what the tip says. */
const POOLS: Record<string, P[]> = {
  "home": [
    ["Write what happened this shift in the Updates box, then tap Save so the team can read it."],
    ["The Care notes card has standing care info. Give it a quick read each shift."],
    ["Need someone fast? The Call card has the numbers you need.", "thinking"],
    ["The On now card shows who is on shift right now."],
    ["The Forum tab has Daily inspiration, plus Team topics where you can share prayer requests, ask a question about the app, or start a topic for the team. Unlock with your PIN to read and post."],
    ["Emergency training is required for every caregiver. We have all had it, but so Jodi has peace of mind, the Training tab is where each of us shows we can respond the right way in an emergency.", "happy"],
  ],
  "home-locked": [
    ["Typed something and got locked out? Unsaved words stay on this phone until you unlock and tap Save.", "thinking"],
  ],
  "pin": [
    ["Choose your own PIN, 4 to 6 digits. Pick something easy for you and hard for others to guess."],
    ["Type the new PIN twice so the app knows it matches."],
    ["Keep your PIN private. Never share it, even with the team."],
  ],
  "care-checklist": [
    ["Tap a section to open it and check off each task as you finish it. Your checks save as you tap."],
    ["When you're done, add your initials and sign the checklist at the bottom of this page."],
    ["Your signed checklists show up in My signed history at the bottom."],
    ["Once the tasks are done and Aunt Jodi is comfortable and safe, sit down and rest. You do not have to stay busy.", "happy"],
  ],
  "care-meds": [],
  "care-recipes": [
    ["Looking for meal ideas? Browse the recipes here for Aunt Jodi's meals and snacks.", "thinking"],
    ["Keep Aunt Jodi's drinking water refilled and within reach."],
    ["Breakfast is part of the morning routine, 4:30 to 6:00 AM."],
    ["Bed exercise moves are here too. Read Before you start first."],
  ],
  "care-purewick": [
    ["Aunt Jodi uses the moisture wick system. Check it and change it as needed."],
    ["Tap Log now on a task to record PureWick care."],
    ["Need a refresher? Open How to clean and maintain the PureWick.", "thinking"],
  ],
  "care-locked": [
    ["The Care tab holds the checklist, Med Alarms, Recipes and PureWick. Unlock on Home to use them."],
  ],
  "forum-daily": [
    ["A new encouragement shows up here every day. Take a breath and read it. You're doing important work.", "happy"],
    ["You can filter the encouragement by type to find what you need today."],
    ["Team topics are one tap away at the top of the Forum."],
  ],
  "forum-topics": [
    ["Tap a topic to read it, or tap New topic to start one for the team."],
    ["Share prayer requests with your family and each other in the Prayer requests topic."],
    ["Something not working in the app? Post it in The app topic.", "thinking"],
    ["Jodi's pinned message sits at the top of a topic. Check it first."],
  ],
  "forum-locked": [
    ["Team topics are private to the care team. Unlock on Home to read and post."],
    ["Daily inspiration is open to everyone. Tap it at the top of the Forum."],
  ],
  "training": [
    ["Read each lesson, then take the quiz. You pass with 80 percent."],
    ["CPR tip from the lessons: push hard and fast, at least 2 inches deep, 100 to 120 times a minute."],
    ["Fire safety: keep oxygen tubing away from flames, candles, and smoking materials."],
    ["Know two ways out of every room, and keep the paths clear."],
  ],
  "menu": [
    ["Handing the phone to someone else? Tap Lock / switch caregiver first.", "thinking"],
    ["Change my PIN lets you pick a new PIN any time."],
    ["Export my data downloads a copy of your own records."],
    ...MENU_COMMON,
  ],
  "menu-locked": [
    ["Unlock on Home to see your own records."],
    ...MENU_COMMON,
  ],
  "sheet-lesson": [
    ["Read this lesson all the way through, then close it and open the next one."],
  ],
  "sheet-quiz": [
    ["Take your time and pick the best answer for each question."],
    ["Missed it? Review the lessons and try the quiz again.", "thinking"],
  ],
  "sheet-topic": [
    ["Give your topic a short, clear title so the team knows what it's about."],
  ],
  "sheet": [["Finish here, then close this window to go back."]],
};

const isField = (el: EventTarget | null) => !!el && !(el instanceof Element && el.closest(".helper-chat"))
  && (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && !["checkbox", "radio", "range", "button", "submit"].includes(el.type)));

function useWatch() {
  const [, bump] = useState(0);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const b = () => bump((n) => n + 1);
    const t = setInterval(b, 10000);
    let q: number | undefined;
    const mo = new MutationObserver(() => { clearTimeout(q); q = window.setTimeout(b, 250); });
    mo.observe(document.body, { childList: true, subtree: true });
    const fi = (e: FocusEvent) => { if (isField(e.target)) setTyping(true); };
    const fo = () => setTimeout(() => setTyping(isField(document.activeElement)), 50);
    const cl = () => setTimeout(b, 60);
    document.addEventListener("focusin", fi); document.addEventListener("focusout", fo);
    document.addEventListener("click", cl); document.addEventListener("visibilitychange", b);
    return () => { clearInterval(t); mo.disconnect(); clearTimeout(q); document.removeEventListener("focusin", fi); document.removeEventListener("focusout", fo); document.removeEventListener("click", cl); document.removeEventListener("visibilitychange", b); };
  }, []);
  return typing;
}

/** Speaker icon for the Mute Scribe / Unmute Scribe button. */
export function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 4 }}>
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      {muted
        ? <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
        : <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />}
    </svg>
  );
}
// ---- Scribe's recorded voice: fixed lines recorded once with Kokoro and shipped in /scribe-voice. ----
const SILENT = "data:audio/mpeg;base64,SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/84TAAAAAAAAAAAAASW5mbwAAAA8AAAAHAAADYABVVVVVVVVVVVVVVVVVVXFxcXFxcXFxcXFxcXFxjo6Ojo6Ojo6Ojo6Ojo6qqqqqqqqqqqqqqqqqqqrHx8fHx8fHx8fHx8fHx+Pj4+Pj4+Pj4+Pj4+Pj//////////////////8AAAAATGF2YzYxLjE5AAAAAAAAAAAAAAAAJAQgAAAAAAAAA2CZUOnQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/80TEAAAAA0gAAAAATEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy7/80TEUwAAA0gAAAAAMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy7/80TEpgAAA0gAAAAAMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy7/80TErAAAA0gAAAAAMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy7/80TErAAAA0gAAAAAMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80TErAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80TErAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=";
const player: HTMLAudioElement | null = typeof Audio !== "undefined" ? new Audio() : null;
if (player) player.preload = "auto";
let audioUnlocked = false;
/** iPhone only lets a page play audio after a tap: play a tiny silent clip on the same player during the tap. */
function unlockAudio() {
  if (!player || audioUnlocked) return;
  if (!player.paused && !player.src.startsWith("data:")) return; // a line is playing; don't interrupt it
  try {
    player.src = SILENT;
    const p = player.play();
    if (p) p.then(() => { audioUnlocked = true; }).catch(() => { /* */ }); else audioUnlocked = true;
  } catch { /* fail silently */ }
}

export default function Helper({ page }: { page: string }) {
  const s = useStore();
  const srv = s.server;
  const unlocked = !!srv && !srv.me.must_change;
  const typing = useWatch();
  const now = Date.now();

  // Which page or section is on screen right now.
  const sheetEl = document.querySelector(".sheet-wrap");
  const sheetTitle = sheetEl?.querySelector(".sheet-title")?.textContent || "";
  const cv = ss("ajc-care-view"), fv = ss("ajc-forum-view"), ft = ss("ajc-forum-topic");
  const pageKey = sheetEl
    ? (/Start a topic/i.test(sheetTitle) ? "sheet-topic" : /Check what you learned|Passed|%/.test(sheetTitle) ? "sheet-quiz" : page === "training" ? "sheet-lesson" : "sheet")
    : srv?.me.must_change ? "pin"
    : page === "care" ? (unlocked ? "care-" + (["meds", "recipes", "purewick"].includes(cv) ? cv : "checklist") : "care-locked")
    : page === "forum" ? (fv === "topics" || (!fv && ft && ft !== "daily") ? (unlocked ? "forum-topics" : "forum-locked") : "forum-daily")
    : page === "training" ? "training"
    : page === "menu" ? (srv ? "menu" : "menu-locked")
    : unlocked ? "home" : "home-locked";
  const inSheet = pageKey.startsWith("sheet");

  const [say, setSay] = useState(getSay);
  const [rot, setRot] = useState(() => getRot(pageKey));
  const [intro, setIntro] = useState(introMode);
  const [tucked, setTucked] = useState(() => ls.get(TUCK) === "1");
  const [chat, setChat] = useState(false);
  const [chatMood, setChatMood] = useState<Mood>("happy");
  const [idx, setIdx] = useState(0);
  const [peek, setPeek] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const bubbleBox = useRef<DOMRect | null>(null);
  const [wave, setWave] = useState(0);
  const known = useRef<Set<string> | null>(null);
  const lastKey = useRef("");

  const mine = srv?.mine;
  const checked = mine?.checklist || {};
  const open = mine?.clock.find((c) => !c.out_at);
  const draft = srv ? getDraft(srv.me.name) : null;
  const unsaved = !!(unlocked && draft && draft.text.trim() && draft.text !== (mine?.notes || ""));
  const minute = Math.floor(now / 60000);

  const tips = useMemo<Tip[]>(() => {
    const out: Tip[] = [];
    if (unlocked && mine && !inSheet) {
      if (unsaved) out.push({ id: "unsaved", mood: "alert", face: "alert", sit: true, go: page === "home" ? undefined : { tab: "home", label: "Go to Updates" }, text: pick("unsaved", say, ["You have words in the Updates box that aren't saved yet. Tap Save so the team can see them.", "Your update isn't saved yet. Head to the Updates box on Home and tap Save.", "Don't lose your note! The Updates box has unsaved words waiting for Save."]) });

      // Checklist items for this shift (day-only items on day shifts only, same rule as the Care tab).
      const sc = ct(open ? new Date(open.in_at) : new Date(now));
      const isDay = isDayShiftStart(sc.h, sc.mi);
      let left = 0, total = 0; const houseLeft: string[] = [];
      for (const sec of CHECKLIST_SECTIONS) sec.items.forEach((it, i) => {
        if (!isDay && DAY_ONLY_ITEMS.includes(it)) return;
        total++;
        if (!checked[ckey(sec.title, i)]) { left++; if (sec.id === "household" && (HOUSE.includes(it) || DAY_ONLY_ITEMS.includes(it))) houseLeft.push(it); }
      });
      const checkGo = pageKey === "care-checklist" ? undefined : CARE("checklist", "Checklist", "Open checklist");
      if (open) {
        const inAt = new Date(open.in_at).getTime();
        const nextAt = srv!.next_up?.at ? new Date(srv!.next_up.at).getTime() : 0;
        const end = open.planned_out_at ? new Date(open.planned_out_at).getTime()
          : nextAt > inAt && nextAt - inAt < 24 * 3600e3 ? nextAt : inAt + (srv!.max_shift_hours ?? 12) * 3600e3;
        const toEnd = end - now, id = "endshift|" + open.id, n = left + " checklist item" + (left === 1 ? "" : "s"), are = left === 1 ? " is" : " are", need = left === 1 ? " needs" : " need";
        if (left > 0 && toEnd <= 60 * 60000) out.push({ id, mood: "alert", face: "alert", sit: true, go: checkGo, text: toEnd > 0
          ? pick(id, say, ["About " + mins(toEnd) + " minutes left in your shift, and " + n + are + " still open. Check them off before you clock out.", "Almost done! " + n + are + " still open with about " + mins(toEnd) + " minutes to go.", "Before you head out, " + n + need + " a check on the Care tab."])
          : pick(id, say, ["Your shift is wrapping up, and " + n + are + " still open on the Care tab."]) });
        if (houseLeft.length && (page === "home" || pageKey === "care-checklist")) {
          const bits: string[] = [];
          if (houseLeft.includes(HOUSE[0])) bits.push("empty all trash cans into the big one");
          if (houseLeft.includes(HOUSE[1])) bits.push("clean the microwave");
          if (houseLeft.includes(HOUSE[2])) bits.push("dust the ceiling fan");
          const blue = houseLeft.some((it) => DAY_ONLY_ITEMS.includes(it)), hid = "house|" + open.id;
          const intro = pick(hid, say, ["Household reminder: ", "Quick house check: ", "Don't forget: "]);
          let t = bits.length ? intro + listJoin(bits) + "." : "";
          if (blue) t += (t ? " " : intro) + "Day shift: take the bag out of the big trash can and put it in the blue trash can outside.";
          out.push({ id: hid, mood: "happy", face: "gentle", sit: true, go: checkGo, text: t });
        }
      }
      if (pageKey === "care-checklist") {
        const done = total - left;
        out.push({ id: "progress", mood: "happy", face: left === 0 ? "cheer" : "happy", text: left === 0 ? "Every task on your checklist is checked. Wonderful work!" : pick("progress", say, [done + " of " + total + " tasks checked so far. Keep going!", "You're at " + done + " of " + total + ". Nice progress.", left + " task" + (left === 1 ? "" : "s") + " left on your checklist. You've got this."]) });
      }
    }
    if (pageKey === "training" && mine) {
      const passed = TRAINING.filter((m) => (mine.training?.[m.id]?.quizScore ?? 0) >= PASS).length;
      out.push({ id: "trainprog", mood: "happy", face: passed === TRAINING.length ? "cheer" : "happy", text: passed === TRAINING.length ? "All required training is complete. Great job!" : pick("trainprog", say, ["You've passed " + passed + " of " + TRAINING.length + " required trainings.", passed + " of " + TRAINING.length + " trainings done. Keep going!"]) });
    }
    // Rotating page tips: start where the last visit left off.
    let pool = POOLS[pageKey] || POOLS.home;
    // Scribe's introduction: first on his first appearance, then one of the rotating tips. Not on screens that have no tips, and not in pop-up windows.
    const hasIntro = pool.length > 0 && !inSheet && intro !== "off";
    if (hasIntro && intro === "first") out.unshift({ id: "intro", mood: "happy", face: "happy", text: INTRO_TIP }); // first of all, ahead of any reminder
    else if (hasIntro) pool = [...pool, [INTRO_TIP, "happy"]];
    const r = pool.length ? rot % pool.length : 0;
    for (let i = 0; i < pool.length; i++) { const k = (r + i) % pool.length; const [text, f] = pool[k]; out.push({ id: pageKey + "#" + k, mood: f === "thinking" ? "thinking" : "happy", face: f || "gentle", text }); }
    return out;
  }, [minute, unlocked, mine, srv, pageKey, page, inSheet, unsaved, say, rot, intro, JSON.stringify(checked)]); // eslint-disable-line react-hooks/exhaustive-deps

  // New page or section: rotate its tips so each visit shows something different.
  useEffect(() => {
    if (lastKey.current === pageKey) return;
    lastKey.current = pageKey;
    bumpRot(pageKey); bumpSay(); setSay(getSay()); setRot(getRot(pageKey)); setIntro(introMode()); setIdx(0); setPeek(false); setWave((w) => w + 1);
  }, [pageKey]);

  // Come back on its own when something new needs attention.
  useEffect(() => {
    const sit = tips.filter((t) => t.sit);
    if (!known.current) { known.current = new Set(sit.map((t) => t.id)); return; }
    const fresh = tips.findIndex((t) => t.sit && !known.current!.has(t.id));
    sit.forEach((t) => known.current!.add(t.id));
    if (fresh >= 0 && !inSheet && !chat) { setIdx(fresh); setTucked(false); ls.set(TUCK, "0"); setWave((w) => w + 1); }
  }, [tips, inSheet, chat]);

  const tip: Tip = tips[Math.min(idx, tips.length - 1)] || { id: "none", mood: "happy", text: "" };
  const alerts = tips.filter((t) => t.mood === "alert").length;
  // Never cover the unlock card (names, PIN pad and Unlock button): stay small there until the buddy is tapped.
  const lockCard = (!srv && page === "home") || !!document.querySelector(".unlock");
  // Never sit on top of a button, link or text box: stay small while one is under the tip bubble, and pop back up when it's clear.
  // Rotating tips never pop up on their own: the bubble opens only when Scribe is tapped, or when something real needs attention (an unsaved update, open checklist items near the end of a shift, a household reminder).
  const autoOpen = tips.some((t) => t.sit);
  const showBubble = tips.length > 0 && !tucked && !chat && (peek || (autoOpen && !lockCard && !blocked));
  const mood: Mood = chat ? chatMood : !showBubble ? (alerts ? "alert" : "happy") : tip.mood;

  // ---- expressions: talking, reactions, idle life, eyes that follow taps and scrolling ----
  const buddyRef = useRef<HTMLButtonElement>(null);
  const [look, setLook] = useState<{ x: number; y: number } | null>(null);
  const [scrolling, setScrolling] = useState(false);
  const [talking, setTalking] = useState(false);
  const [react, setReact] = useState("wave");
  const [idle, setIdle] = useState("");
  const [chatThink, setChatThink] = useState(false);
  const [contact, setContact] = useState(false);
  const prevShow = useRef(false);
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    let t1 = 0, t2 = 0, raf = 0, lastY = scrollY;
    const center = () => (buddyRef.current || document.querySelector(".helper-face"))?.getBoundingClientRect();
    const down = (e: PointerEvent) => {
      const b = center(); if (!b) return;
      const dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height * 0.4), d = Math.hypot(dx, dy) || 1;
      setLook({ x: (dx / d) * 2.8, y: (dy / d) * 2.6 }); clearTimeout(t1); t1 = window.setTimeout(() => setLook(null), 1500);
    };
    const sc = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0; const y = scrollY; if (y === lastY) return;
        setLook({ x: 0, y: y > lastY ? 2.6 : -2.6 }); lastY = y; setScrolling(true);
        clearTimeout(t1); clearTimeout(t2);
        t1 = window.setTimeout(() => setLook(null), 900); t2 = window.setTimeout(() => setScrolling(false), 700);
      });
    };
    const typed = (e: Event) => { if ((e.target as Element)?.closest?.(".helper-chat")) { setChatThink(true); clearTimeout(t2); t2 = window.setTimeout(() => setChatThink(false), 1200); } };
    addEventListener("pointerdown", down, { passive: true }); addEventListener("scroll", sc, { passive: true }); document.addEventListener("input", typed);
    return () => { clearTimeout(t1); clearTimeout(t2); cancelAnimationFrame(raf); removeEventListener("pointerdown", down); removeEventListener("scroll", sc); document.removeEventListener("input", typed); };
  }, []);
  // Scribe never stops: all day, on every screen, he picks his next action at random from a big pool (never the same one twice in a row).
  // The season (set by the date in Chicago, see scribe/season.ts) decides his hat and his seasonal actions.
  const season = useMemo(() => currentSeason(), [minute]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (reduced) return;
    const pv = previewParams();
    const ts: number[] = [];
    let alive = true, last = "";
    const run = () => {
      if (!alive) return;
      const a = (pv.act && ACT_BY_ID[pv.act]) || nextAct(season, last);
      last = a.id; setIdle(a.id);
      if (a.id === "look") { setLook({ x: -2.8, y: -0.6 }); ts.push(window.setTimeout(() => setLook({ x: 2.8, y: -0.6 }), 650), window.setTimeout(() => setLook(null), 1400)); }
      const finish = () => {
        if (!alive) return;
        if (carolLive.current) { ts.push(window.setTimeout(finish, 400)); return; } // let a carol finish
        setIdle("");
        ts.push(window.setTimeout(run, 400 + Math.random() * 900));
      };
      ts.push(window.setTimeout(finish, a.ms));
    };
    ts.push(window.setTimeout(run, pv.act ? 700 : 1500 + Math.random() * 1500));
    return () => { alive = false; ts.forEach(clearTimeout); };
  }, [reduced, season]);
  // Excited wave when it appears; a talking mouth while a new tip comes in.
  useEffect(() => {
    if (showBubble && !prevShow.current) setReact("wave");
    prevShow.current = showBubble;
  }, [showBubble]);
  useEffect(() => {
    if (!react) return;
    const t = setTimeout(() => setReact(""), 1700);
    return () => clearTimeout(t);
  }, [react]);
  // Scribe says the text out loud. The mouth keeps moving while the voice is playing and stops when it ends.
  const [voice, setVoice] = useState<"none" | "pending" | "playing" | "done">("none");
  const talkT = useRef<number | undefined>(undefined);
  const clipTok = useRef(0);
  const carolLive = useRef(false);
  const carolN = useRef(0);
  const stopClip = () => {
    clipTok.current++; carolLive.current = false;
    if (player) { try { player.onplaying = null; player.onended = null; player.onerror = null; player.pause(); } catch { /* */ } }
  };
  const stopVoice = () => {
    setVoice("none");
    stopClip();
  };
  // Mute Scribe: saved on this phone. The mouth still moves when muted, just silently.
  const [muted, setMuted] = useState(() => ls.get(MUTE) === "1");
  const mutedRef = useRef(muted);
  const toggleMute = () => {
    const m = !mutedRef.current;
    mutedRef.current = m; setMuted(m); ls.set(MUTE, m ? "1" : "0");
    if (m) stopVoice();
  };
  // Scribe only ever speaks with his own recorded voice (Kokoro, am_michael). A line with no recording, or a recording that
  // cannot play, stays silent: the phone's built-in robot voice is never used.
  const speak = (text: string) => {
    if (mutedRef.current) return;
    const file = SCRIBE_CLIPS[text];
    if (file && player) playClip(file); else { stopClip(); setVoice("none"); }
  };
  const playClip = (file: string) => {
    if (!player) return;
    stopClip();
    const tok = ++clipTok.current;
    const mine = () => clipTok.current === tok;
    const quiet = () => { if (mine()) setVoice("none"); };
    player.onplaying = () => { if (mine()) { audioUnlocked = true; setVoice("playing"); } };
    player.onended = () => { if (mine()) setVoice("done"); };
    player.onerror = () => quiet();
    setVoice("pending");
    try {
      player.src = "/scribe-voice/" + file;
      const p = player.play();
      if (p) p.catch(() => quiet());
    } catch { quiet(); }
  };
  // Tap Scribe while he is singing a carol and he sings it for you. Muted means silent. He never sings on his own.
  const playCarol = () => {
    if (!player) return;
    stopClip();
    const c = SCRIBE_CAROLS[(carolN.current++ + say) % SCRIBE_CAROLS.length];
    const tok = ++clipTok.current;
    const mine = () => clipTok.current === tok;
    const end = () => { if (mine()) carolLive.current = false; };
    carolLive.current = true;
    player.onplaying = () => { if (mine()) audioUnlocked = true; };
    player.onended = end; player.onerror = end;
    try { player.src = "/scribe-voice/" + c.file; const p = player.play(); if (p) p.catch(end); } catch { end(); }
  };
  const startTalk = (text: string) => {
    setTalking(true);
    clearTimeout(talkT.current);
    talkT.current = window.setTimeout(() => setTalking(false), Math.min(2600, 700 + text.length * 20));
    speak(text);
  };
  // Remember when the introduction was shown, so it is not repeated until tomorrow.
  useEffect(() => { if (showBubble && tip.text === INTRO_TIP) ls.set(INTRO, String(Date.now())); }, [showBubble, tip.id, tip.text]);
  useEffect(() => {
    if (!showBubble) { if (!chat) { setTalking(false); stopVoice(); } return; }
    startTalk(tip.text);
    return () => clearTimeout(talkT.current);
  }, [tip.id, wave, showBubble, chat]); // eslint-disable-line react-hooks/exhaustive-deps
  // Unlock the recorded voice on a tap (iPhone needs this once). Says nothing.
  useEffect(() => {
    if (!player || audioUnlocked) return;
    const evs = ["pointerdown", "touchend", "click", "keydown"];
    const off = () => evs.forEach((e) => document.removeEventListener(e, u, true));
    const u = () => { if (audioUnlocked) { off(); return; } unlockAudio(); };
    evs.forEach((e) => document.addEventListener(e, u, true));
    return off;
  }, []);
  // Stop talking when the page changes, when Scribe hides for typing, and when he goes away.
  useEffect(() => () => stopVoice(), [page]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (typing) stopVoice(); }, [typing]); // eslint-disable-line react-hooks/exhaustive-deps
  const mouth = voice === "playing" ? true : voice === "done" ? false : talking;
  const chatMoodIn = (m: Mood) => { setChatThink(true); setTimeout(() => { setChatThink(false); setChatMood(m); }, 1100); };
  // The face always matches the tip: raised brows, a knock on the glass and a point at the bubble for urgent tips, cheer for good news,
  // thinking for questions and search, a gentle smile for routine reminders.
  // Some actions are whole faces: a wave hello, chin-thinking, a glass knock with a point, a cheer.
  const actFace = !chat && !mouth && !react ? ACT_BY_ID[idle]?.face : undefined;
  let expr: Expr = chat ? (chatThink ? "thinking" : chatMood)
    : !showBubble ? (alerts ? "alert" : actFace || "gentle")
    : tip.face || (tip.mood === "thinking" ? "thinking" : "gentle");
  if (react === "wave" && (expr === "gentle" || expr === "happy")) expr = "wave";
  const idleOn = !mouth && !react && !chat && (expr === "gentle" || expr === "happy") ? idle : "";
  const eyes = look || (showBubble && !chat && expr !== "thinking" ? { x: -1.6, y: -1.9 } : null);
  const next = () => { setIdx((i) => (i + 1) % tips.length); if (!tip.sit) bumpRot(pageKey); setWave((w) => w + 1); };
  const tuck = () => { setTucked(true); setPeek(false); ls.set(TUCK, "1"); };
  const openChat = () => { setChatMood("happy"); setChat(true); setWave((w) => w + 1); };
  const closeChat = () => { setChat(false); bumpRot(pageKey); bumpSay(); setSay(getSay()); setRot(getRot(pageKey)); setIntro(introMode()); setIdx(0); };
  const show = () => { bumpRot(pageKey); bumpSay(); setSay(getSay()); setRot(getRot(pageKey)); setIntro(introMode()); setTucked(false); setPeek(true); ls.set(TUCK, "0"); setIdx(0); setWave((w) => w + 1); };

  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      const el = bubbleRef.current, box = el?.parentElement?.getBoundingClientRect();
      // Measure without the pop-in animation's scale: the bubble sits at the top right of the helper.
      if (el && box) bubbleBox.current = new DOMRect(box.right - el.offsetWidth, box.top, el.offsetWidth, el.offsetHeight);
      const b = bubbleBox.current;
      if (!b) return;
      let hit = false;
      for (const el of document.querySelectorAll<HTMLElement>("main button, main a[href], main input:not([type=hidden]), main textarea, main select, main label, main [role=button]")) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || r.bottom <= b.top + 2 || r.top >= b.bottom - 2 || r.right <= b.left + 2 || r.left >= b.right - 2) continue;
        if (getComputedStyle(el).visibility === "hidden") continue;
        hit = true; break;
      }
      setBlocked(hit);
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(check); };
    const onScroll = () => { setPeek(false); later(); };
    check();
    addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", later);
    return () => { cancelAnimationFrame(raf); removeEventListener("scroll", onScroll); removeEventListener("resize", later); };
  });

  if (chat) return <HelperChat page={page} say={say} onClose={closeChat} onMood={chatMoodIn} onSay={startTalk} muted={muted} onMute={toggleMute} face={<span className={"helper-face mood-" + mood} key={"f" + wave + mood}><Buddy expr={expr} talking={mouth} idle={idleOn} look={look} season={season} /></span>} />;
  if (typing) return null; // never cover a text box or the keyboard
  return (
    <div className={"helper " + (showBubble ? "open" : "tucked mini") + (inSheet ? " mini in-sheet" : "") + " mood-" + mood + (scrolling ? " scrolling" : "")} role="complementary" aria-label="Scribe">
      {showBubble && (
        <div className="helper-bubble" ref={bubbleRef} key={tip.id + wave} aria-live="polite">
          <p className="helper-who">Scribe{tips.length > 1 ? " · tip " + (Math.min(idx, tips.length - 1) + 1) + " of " + tips.length : ""}</p>
          <p className="helper-text">{tip.text}</p>
          {contact && <AppHelpContact />}
          <div className="helper-actions">
            {tip.go && !inSheet && <button className="helper-btn main" onClick={() => navTo(tip.go!)}>{tip.go.label}</button>}
            {tips.length > 1 && <button className="helper-btn" onClick={next}>Next tip</button>}
            <button className="helper-btn" onClick={openChat}>Ask me</button>
            <button className="helper-btn" onClick={() => { setContact((c) => !c); setPeek(true); }} aria-expanded={contact}>App problem?</button>
            <button className="helper-btn" onClick={toggleMute} aria-pressed={muted}><SpeakerIcon muted={muted} />{muted ? "Unmute Scribe" : "Mute Scribe"}</button>
            <button className="helper-btn" onClick={tuck} aria-label="Tuck Scribe away">Tuck away</button>
          </div>
        </div>
      )}
      <button className="helper-buddy" ref={buddyRef} key={"b" + wave} onClick={() => { if (idleOn === "carol" && !mutedRef.current && player) playCarol(); else if (showBubble) openChat(); else if (tips.length) show(); else openChat(); }} aria-label={showBubble ? "Ask Scribe a question" : "Open Scribe" + (alerts ? ", " + alerts + " thing" + (alerts === 1 ? "" : "s") + " need attention" : "")}>
        <Buddy expr={expr} talking={mouth} idle={idleOn} look={eyes} season={season} />
        {!showBubble && alerts > 0 && <span className="helper-badge">{alerts}</span>}
      </button>
    </div>
  );
}

/** Original character: a lively pen buddy drawn in SVG. Face, arms and body move with CSS only. */
export type Expr = Mood | "gentle" | "cheer" | "wave";
type Look = { x: number; y: number } | null;
const BROWS: Record<Expr, [string, string]> = {
  happy: ["M19 30 Q27 24 37 28", "M43 28 Q53 24 61 30"],
  gentle: ["M19 30 Q27 26 37 29", "M43 29 Q53 26 61 30"],
  wave: ["M19 27 Q27 19 37 24", "M43 24 Q53 19 61 27"],
  cheer: ["M19 27 Q27 19 37 24", "M43 24 Q53 19 61 27"],
  alert: ["M19 24 Q27 13 37 21", "M43 21 Q53 13 61 24"],
  thinking: ["M19 31 L37 30", "M43 26 Q53 18 61 25"],
};
const star = (x: number, y: number, r: number) => "M" + x + " " + (y - r) + " Q" + x + " " + y + " " + (x + r) + " " + y + " Q" + x + " " + y + " " + x + " " + (y + r) + " Q" + x + " " + y + " " + (x - r) + " " + y + " Q" + x + " " + y + " " + x + " " + (y - r) + " Z";
const INK = "#3A271D", TONGUE = "#E58F7A", GOLD = "#E0A458", CLAY = "#B5653F";

function Buddy({ expr = "happy", talking = false, idle = "", look = null, season = "christmas" }: { expr?: Expr; talking?: boolean; idle?: string; look?: Look; season?: SeasonId }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const def: Look = expr === "thinking" ? { x: -2.2, y: -3.2 } : null;
  const act = ACT_BY_ID[idle];
  const sing = act?.mouth === "sing";
  const lk = look || act?.eyes || def;
  const lx = lk?.x ?? 0, ly = lk?.y ?? 0;
  const pr = 5;
  const [bl, br] = BROWS[expr];
  const mouth = talking || sing ? <g className="pen-talk"><ellipse cx="40" cy="64" rx="6.4" ry="5.8" fill={"url(#" + uid + "mouth)"} /><ellipse cx="40" cy="67.5" rx="3.6" ry="1.8" fill={TONGUE} /></g>
    : act?.mouth === "yawn" ? <g><ellipse cx="40" cy="68" rx="6.4" ry="8.4" fill={"url(#" + uid + "mouth)"} /><ellipse cx="40" cy="74" rx="3.8" ry="2.4" fill={TONGUE} /></g>
    : act?.mouth === "o" ? <g><ellipse cx="40" cy="66" rx="3.4" ry="4" fill={"url(#" + uid + "mouth)"} /></g>
    : expr === "alert" ? <g><path d="M30 61 Q40 73 50 61 Q40 64.5 30 61 Z" fill={"url(#" + uid + "mouth)"} /><ellipse cx="40" cy="66.4" rx="3.6" ry="1.6" fill={TONGUE} /></g>
    : expr === "gentle" ? <path d="M30.5 62.5 Q40 70.5 49.5 62.5" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
    : expr === "thinking" ? <path d="M32 66 q7 3 13 -2.6" stroke={INK} strokeWidth="2.8" fill="none" strokeLinecap="round" />
    : <g><path d="M27 60 Q40 77 53 60 Q40 64 27 60 Z" fill={"url(#" + uid + "mouth)"} /><ellipse cx="40" cy="66.6" rx="5.2" ry="2.2" fill={TONGUE} /></g>;
  const u = (n: string) => "url(#" + uid + n + ")";
  const eye = (cx: number, side: string) => (
    <g className={"pen-eye pen-eye-" + side}>
      <clipPath id={uid + side}><ellipse cx={cx} cy="44" rx="9.5" ry="11" /></clipPath>
      <ellipse cx={cx} cy="45.2" rx="10.6" ry="12" fill={u("sock")} />
      <ellipse cx={cx} cy="44" rx="9.5" ry="11" fill={u("white")} />
      <g clipPath={"url(#" + uid + side + ")"}>
        <g className="pen-look" style={{ transform: "translate(" + lx + "px, " + ly + "px)" }}>
          <circle cx={cx} cy="45" r={pr + 2.2} fill={u("iris")} />
          <circle cx={cx} cy="45.3" r={pr - 1.2} fill="#1A100B" />
          <ellipse cx={cx - 2.4} cy="42" rx="2.5" ry="2.3" fill="#fff" />
          <circle cx={cx + 2.3} cy="47.6" r="1" fill="#fff" opacity=".85" />
        </g>
        <ellipse cx={cx} cy="38" rx="9.5" ry="5" fill="rgba(58,39,29,.12)" />
        <rect className="pen-lid" x={cx - 10.5} y="32.8" width="21" height="22.4" fill={u("lid")} />
        <rect className="pen-lid-low" x={cx - 10.5} y="32.8" width="21" height="22.4" fill={u("lidlow")} />
      </g>
      <ellipse cx={cx} cy="44" rx="9.5" ry="11" fill="none" stroke={INK} strokeWidth="1" strokeOpacity=".4" />
    </g>
  );
  const arm = (d: string, hx: number, hy: number) => <>
    <path d={d} stroke="#4A3328" strokeWidth="4.6" fill="none" strokeLinecap="round" />
    <path d={d} stroke="#9C7A66" strokeWidth="1.4" fill="none" strokeLinecap="round" opacity=".7" transform="translate(-.6 -.8)" />
    <circle cx={hx} cy={hy} r="4.3" fill={u("hand")} />
    <circle cx={hx - 1.3} cy={hy - 1.5} r="1.3" fill="#fff" opacity=".8" />
  </>;
  return (
    <svg className={"buddy-svg pen expr-" + expr + (talking ? " talking" : "") + (sing ? " singing" : "") + (idle ? " idle-" + idle : "")} viewBox="-14 -16 108 132" width="90" height="110" aria-hidden="true">
      <defs>
        <radialGradient id={uid + "shadow"}><stop offset="0" stopColor="#3A271D" stopOpacity=".38" /><stop offset=".6" stopColor="#3A271D" stopOpacity=".16" /><stop offset="1" stopColor="#3A271D" stopOpacity="0" /></radialGradient>
        <linearGradient id={uid + "body"} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#E3CFB8" /><stop offset=".18" stopColor="#FFF8EE" /><stop offset=".34" stopColor="#FFFFFF" /><stop offset=".7" stopColor="#FBEEDD" /><stop offset=".92" stopColor="#E2C8AA" /><stop offset="1" stopColor="#D2B492" /></linearGradient>
        <linearGradient id={uid + "bodyao"} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#7A4A2E" stopOpacity=".22" /><stop offset=".12" stopColor="#7A4A2E" stopOpacity="0" /><stop offset=".82" stopColor="#7A4A2E" stopOpacity="0" /><stop offset="1" stopColor="#7A4A2E" stopOpacity=".2" /></linearGradient>
        <linearGradient id={uid + "cap"} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#84401F" /><stop offset=".22" stopColor="#D9875A" /><stop offset=".4" stopColor="#E89A6C" /><stop offset=".72" stopColor="#BB643C" /><stop offset="1" stopColor="#7C3B1D" /></linearGradient>
        <linearGradient id={uid + "capv"} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#4A2010" stopOpacity=".28" /></linearGradient>
        <linearGradient id={uid + "band"} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#5E2C15" /><stop offset=".3" stopColor="#A9592F" /><stop offset=".7" stopColor="#8A4422" /><stop offset="1" stopColor="#552712" /></linearGradient>
        <linearGradient id={uid + "clip"} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#3B271D" /><stop offset=".45" stopColor="#8A6551" /><stop offset="1" stopColor="#3B271D" /></linearGradient>
        <linearGradient id={uid + "wood"} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#B07B55" /><stop offset=".3" stopColor="#F6DDBE" /><stop offset=".45" stopColor="#FBE7CF" /><stop offset=".8" stopColor="#D2A47C" /><stop offset="1" stopColor="#A06A45" /></linearGradient>
        <linearGradient id={uid + "ferrule"} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#F7EDE0" /><stop offset=".5" stopColor="#E3D2BD" /><stop offset="1" stopColor="#BFA486" /></linearGradient>
        <radialGradient id={uid + "nib"} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#7A5847" /><stop offset=".5" stopColor="#3A271D" /><stop offset="1" stopColor="#140C08" /></radialGradient>
        <radialGradient id={uid + "white"} cx=".42" cy=".36" r=".7"><stop offset="0" stopColor="#FFFFFF" /><stop offset=".7" stopColor="#FBF7F2" /><stop offset="1" stopColor="#E4D8CC" /></radialGradient>
        <radialGradient id={uid + "sock"}><stop offset=".72" stopColor="#7A4A2E" stopOpacity=".18" /><stop offset="1" stopColor="#7A4A2E" stopOpacity="0" /></radialGradient>
        <radialGradient id={uid + "iris"} cx=".5" cy=".62" r=".6"><stop offset="0" stopColor="#B9794B" /><stop offset=".55" stopColor="#7C4527" /><stop offset="1" stopColor="#3A1F12" /></radialGradient>
        <linearGradient id={uid + "lid"} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#E8CDB0" /><stop offset="1" stopColor="#F8E8D6" /></linearGradient>
        <linearGradient id={uid + "lidlow"} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#FBEEDF" /><stop offset="1" stopColor="#ECD5BC" /></linearGradient>
        <radialGradient id={uid + "cheek"}><stop offset="0" stopColor="#F29A86" stopOpacity=".85" /><stop offset="1" stopColor="#F29A86" stopOpacity="0" /></radialGradient>
        <radialGradient id={uid + "hand"} cx=".38" cy=".34" r=".7"><stop offset="0" stopColor="#FFF4EA" /><stop offset=".6" stopColor="#F1D6C2" /><stop offset="1" stopColor="#C99D82" /></radialGradient>
        <radialGradient id={uid + "mouth"} cx=".5" cy=".3" r=".8"><stop offset="0" stopColor="#5C3526" /><stop offset="1" stopColor="#2A170F" /></radialGradient>
      </defs>
      <ellipse className="pen-shadow" cx="40" cy="111" rx="22" ry="4.6" fill={u("shadow")} />
      {(expr === "cheer" || expr === "wave") && <g className="pen-sparkles">
        <path d={star(-6, 10, 7)} fill={GOLD} /><path d={star(86, 0, 6)} fill={CLAY} /><path d={star(-8, 48, 5)} fill={CLAY} /><path d={star(88, 52, 7)} fill={GOLD} />
      </g>}
      {act?.back?.()}
      <g className="pen-root">
        <g className="pen-tilt">
          <path d="M14.5 79 L65.5 79 Q66 83 63 86 L48 99 Q40 104 32 99 L17 86 Q14 83 14.5 79 Z" fill={u("wood")} />
          <path d="M18 85 Q40 91 62 85" stroke="#7A4A2E" strokeOpacity=".18" strokeWidth="2" fill="none" />
          <path d="M31.6 98.4 Q40 103 48.4 98.4 L42.2 106 Q40 108.4 37.8 106 Z" fill={u("nib")} />
          <ellipse cx="37.6" cy="101.4" rx="1.6" ry="1" fill="#fff" opacity=".55" />
          <path d="M14 30 Q14 18 26 18 L54 18 Q66 18 66 30 L66 78 Q66 82 62 82 L18 82 Q14 82 14 78 Z" fill={u("body")} />
          <path d="M14 30 Q14 18 26 18 L54 18 Q66 18 66 30 L66 78 Q66 82 62 82 L18 82 Q14 82 14 78 Z" fill={u("bodyao")} stroke="#A67C5B" strokeOpacity=".55" strokeWidth="1.2" />
          <path d="M62.6 28 L62.6 74" stroke="#fff" strokeOpacity=".55" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="14.6" y="73.6" width="50.8" height="7.6" rx="3.2" fill={u("ferrule")} />
          <path d="M17 75 L63 75" stroke="#fff" strokeOpacity=".7" strokeWidth="1" strokeLinecap="round" />
          <rect x="12.6" y="1.4" width="54.8" height="21" rx="10" fill={u("cap")} />
          <rect x="12.6" y="1.4" width="54.8" height="21" rx="10" fill={u("capv")} />
          <ellipse cx="34" cy="6.4" rx="12" ry="2.6" fill="#fff" opacity=".42" />
          <circle cx="56" cy="6.6" r="1.6" fill="#fff" opacity=".5" />
          <rect x="12.6" y="16.6" width="54.8" height="5.6" rx="2.6" fill={u("band")} />
          <path d="M16 17.8 L64 17.8" stroke="#fff" strokeOpacity=".3" strokeWidth=".9" strokeLinecap="round" />
          <rect x="15" y="-1" width="6" height="31" rx="3" fill={u("clip")} />
          <path d="M17.4 1 L17.4 26" stroke="#fff" strokeOpacity=".45" strokeWidth="1" strokeLinecap="round" />
          <circle cx="18" cy="29" r="2.8" fill={u("clip")} />
          <circle cx="17.2" cy="28.2" r=".9" fill="#fff" opacity=".6" />
          <Hat season={season} uid={uid} />
          <g className="pen-face">
            <g className="pen-brows">
              <path d={bl} stroke={INK} strokeWidth="3.4" fill="none" strokeLinecap="round" />
              <path d={br} stroke={INK} strokeWidth="3.4" fill="none" strokeLinecap="round" />
            </g>
            {eye(30, "l")}{eye(50, "r")}
            <ellipse className="pen-cheek" cx="19.5" cy="60" rx="6" ry="3.8" fill={u("cheek")} />
            <ellipse className="pen-cheek" cx="60.5" cy="60" rx="6" ry="3.8" fill={u("cheek")} />
            <g className="pen-mouth">{mouth}</g>
          </g>
          {act?.under?.()}
          <g className="pen-arm-l">{arm("M14 54 q-9 5 -8 15", 6, 69)}{act?.hl?.()}</g>
          <g className="pen-arm-r">{arm("M66 52 q10 -6 9 -17", 75, 35)}{act?.hr?.()}</g>
          {act?.over?.()}
          {(expr === "alert" || idle === "tap") && <g className="pen-knock" stroke={CLAY} strokeWidth="2.4" fill="none" strokeLinecap="round"><path d="M80 14 q6 6 0 12" /><path d="M85 10 q10 10 0 20" /><path d="M63 14 q-6 6 0 12" /></g>}
          {expr === "thinking" && <g className="pen-dots" fill={CLAY}><circle cx="72" cy="6" r="2.2" /><circle cx="79" cy="-1" r="3" /><circle cx="87" cy="-9" r="4" /></g>}
        </g>
      </g>
      {act?.front?.()}
    </svg>
  );
}
