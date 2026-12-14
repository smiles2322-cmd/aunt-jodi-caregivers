import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useStore } from "../store";
import { useMeds, dueItems, MED_LABEL, dueText } from "../meds";
import { getDraft } from "../draft";
import { CHECKLIST_SECTIONS, DAY_ONLY_ITEMS, isDayShiftStart, TRAINING } from "../data";
import { ct } from "../tz";
import HelperChat, { navTo, AppHelpContact } from "./HelperChat";
import "./Helper.css";
import { SCRIBE_CLIPS } from "../scribeVoice";

/** A friendly, free, on-device helper (plain app logic, no AI service).
 *  It shows on every page with rotating tips for that page, speaks up on its own when something
 *  needs attention, and opens a small chat to search the app. */

type Mood = "happy" | "alert" | "thinking";
type Tip = { id: string; mood: Mood; face?: Expr; text: string; sit?: boolean; go?: { tab: string; label: string; sub?: string; subLabel?: string } };
type P = [string, Expr?];

const TUCK = "ajc-helper-tucked", ROT = "ajc-helper-rot", SAY = "ajc-helper-say", MUTE = "ajc-helper-muted";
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
    ["Clock in when you arrive and clock out when you leave. Each one opens a text to Jodi, and on iPhone you tap Send to finish it."],
    ["Turn on arrival tracking in the Here card, and the app can clock you in when you reach Aunt Jodi's home while it's open and unlocked."],
    ["The Care notes card has standing care info. Give it a quick read each shift."],
    ["Need someone fast? The Call card has the numbers you need.", "thinking"],
    ["The On now card shows who is on shift right now."],
    ["Tap me any time and ask a question, like \"how do I clock out\".", "happy"],
  ],
  "home-locked": [
    ["Welcome! Pick your name and type your PIN. Then you can clock in, write your update, and sign your checklist.", "happy"],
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
  "care-meds": [
    ["Turn on the alarm on this phone and keep the app open on screen during your shift. iPhone needs one tap first to allow sound."],
    ["As a backup, add the next alarm to your iPhone Calendar."],
    ["Follow the current hospice orders and medication labels. Never give a dose early or more often than prescribed."],
    ["Lorazepam is every 8 hours and hydrocodone every 4 hours, only as prescribed."],
    ["Logged a dose by mistake? Find it in the Med log and tap Undo.", "thinking"],
  ],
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
    ["Prayer requests for Aunt Jodi, your family, and each other go in Prayer requests."],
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

// ---- Scribe's voice: the browser's free built-in speech. No service, no keys, nothing hosted. ----
const synth = typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined" ? window.speechSynthesis : null;
let primed = false;
let voicePick: SpeechSynthesisVoice | null | undefined;
// Pick the most natural free voice this phone or computer already has.
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|fred|kathy|grandma|grandpa|rocko|shelley|sandy|reed|eddy|flo/i;
const NICE = /samantha|ava|allison|zoe|nicky|evan|tom|susan|google us english|aria|jenny|guy|michelle|libby|sonia|emma|ana\b/i;
function voiceScore(v: SpeechSynthesisVoice) {
  const id = v.name + " " + v.voiceURI;
  if (NOVELTY.test(v.name)) return -100;
  let sc = 0;
  if (/^en[-_]US/i.test(v.lang)) sc += 30; else if (/^en/i.test(v.lang)) sc += 10; else return -50;
  if (/natural|neural/i.test(id)) sc += 40;
  if (/premium/i.test(id)) sc += 35;
  if (/enhanced/i.test(id)) sc += 30;
  if (/online|network/i.test(id)) sc += 15;
  if (NICE.test(v.name)) sc += 20;
  if (/compact|eloquence/i.test(id)) sc -= 20;
  return sc;
}
function pickVoice() {
  if (!synth) return null;
  if (voicePick !== undefined) return voicePick;
  let vs: SpeechSynthesisVoice[] = [];
  try { vs = synth.getVoices() || []; } catch { /* */ }
  if (!vs.length) return null; // voices not loaded yet; try again next time
  const best = vs.map((v) => ({ v, sc: voiceScore(v) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc)[0];
  voicePick = best ? best.v : null;
  return voicePick;
}
if (synth) { try { synth.addEventListener?.("voiceschanged", () => { voicePick = undefined; }); } catch { /* */ } }
/** Make tip text sound natural: no emoji or symbols, times read right, never a PIN. */
function speakable(text: string) {
  let t = text
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, " ")
    .replace(/\b(\d{1,2}):(\d{2})\s*([AaPp])\.?\s*[Mm]\b\.?/g, (_m, h: string, mm: string, ap: string) => (mm === "00" ? h : h + ":" + mm) + " " + ap.toUpperCase() + "M")
    .replace(/\s*·\s*/g, ", ")
    .replace(/\s*&\s*/g, " and ")
    .replace(/[*#_~^|<>[\]{}•→←↑↓✓✔✗“”"]/g, " ");
  if (/\bpins?\b/i.test(t)) t = t.replace(/\b\d{4,8}\b/g, " ");
  return t.replace(/\s+/g, " ").trim();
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
function primeSpeech() {
  if (!synth || primed) return;
  primed = true;
  try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synth.speak(u); } catch { /* fail silently */ }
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
  const { meds } = useMeds();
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
      const due = dueItems(meds);
      const medGo = pageKey === "care-meds" ? undefined : CARE("meds", "Med Alarms", "Open Med Alarms");
      // Meds due now or overdue (same next-dose logic as the med alarms).
      for (const d of due) {
        const left = d.due.getTime() - now, M = MED_LABEL[d.med], t = dueText(d.due), id = "med-now|" + d.key + "|" + d.due.toISOString();
        if (left > 15 * 60000) continue;
        out.push({ id, mood: "alert", face: "alert", sit: true, go: medGo, text: left < 0
          ? pick(id, say, [M + " was due at " + t + ". If it was given, log it so the next dose time stays right.", "Heads up: " + M + " came due at " + t + ". Check the hospice order, and log it once it's given.", M + " is past due. It was due at " + t + ". If it's been given, please log it."])
          : pick(id, say, [M + " is due at " + t + ", in about " + mins(left) + " minutes. Follow the hospice order and log it once it's given.", "Coming up: " + M + " at " + t + ". That's about " + mins(left) + " minutes from now.", "Get ready, " + M + " is due in about " + mins(left) + " minutes, at " + t + "."]) });
      }
      if (unsaved) out.push({ id: "unsaved", mood: "alert", face: "alert", sit: true, go: page === "home" ? undefined : { tab: "home", label: "Go to Updates" }, text: pick("unsaved", say, ["You have words in the Updates box that aren't saved yet. Tap Save so the team can see them.", "Your update isn't saved yet. Head to the Updates box on Home and tap Save.", "Don't lose your note! The Updates box has unsaved words waiting for Save."]) });
      if (!open && srv!.me.role !== "admin") out.push({ id: "clockin", mood: "alert", face: "alert", sit: true, go: page === "home" ? undefined : { tab: "home", label: "Go to Home" }, text: pick("clockin", say, ["You're not clocked in yet. When your shift starts, tap Clock in on Home.", "Psst, the app doesn't have you on the clock yet. Tap Clock in on Home when you arrive.", "Just arrived? Don't forget to clock in on Home so your shift is on the record."]) });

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
          : pick(id, say, ["Your shift is wrapping up, and " + n + are + " still open on the Care tab.", "Before you clock out, " + n + need + " a check on the Care tab."]) });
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
      const soon = due.find((d) => { const l = d.due.getTime() - now; return l > 15 * 60000 && l <= 2 * 3600e3; });
      if (soon) { const id = "med-soon|" + soon.key + "|" + soon.due.toISOString(), M = MED_LABEL[soon.med], t = dueText(soon.due);
        out.push({ id, mood: "happy", face: "gentle", sit: true, go: medGo, text: pick(id, say, ["Heads up: the next " + M + " dose is due at " + t + ".", "Later this shift: " + M + " at " + t + ".", "Plan ahead, " + M + " is due at " + t + "."]) }); }
      if (pageKey === "care-meds" && !soon && due[0] && due[0].due.getTime() - now > 2 * 3600e3) out.push({ id: "med-next", mood: "happy", face: "gentle", text: "Next up: " + MED_LABEL[due[0].med] + " at " + dueText(due[0].due) + "." });
    }
    if (pageKey === "training" && mine) {
      const passed = TRAINING.filter((m) => (mine.training?.[m.id]?.quizScore ?? 0) >= PASS).length;
      out.push({ id: "trainprog", mood: "happy", face: passed === TRAINING.length ? "cheer" : "happy", text: passed === TRAINING.length ? "All required training is complete. Great job!" : pick("trainprog", say, ["You've passed " + passed + " of " + TRAINING.length + " required trainings.", passed + " of " + TRAINING.length + " trainings done. Keep going!"]) });
    }
    // Rotating page tips: start where the last visit left off.
    const pool = POOLS[pageKey] || POOLS.home;
    const r = rot % pool.length;
    for (let i = 0; i < pool.length; i++) { const k = (r + i) % pool.length; const [text, f] = pool[k]; out.push({ id: pageKey + "#" + k, mood: f === "thinking" ? "thinking" : "happy", face: f || "gentle", text }); }
    return out;
  }, [meds, minute, unlocked, mine, srv, pageKey, page, inSheet, unsaved, say, rot, JSON.stringify(checked)]); // eslint-disable-line react-hooks/exhaustive-deps

  // New page or section: rotate its tips so each visit shows something different.
  useEffect(() => {
    if (lastKey.current === pageKey) return;
    lastKey.current = pageKey;
    bumpRot(pageKey); bumpSay(); setSay(getSay()); setRot(getRot(pageKey)); setIdx(0); setPeek(false); setWave((w) => w + 1);
  }, [pageKey]);

  // Come back on its own when something new needs attention.
  useEffect(() => {
    const sit = tips.filter((t) => t.sit);
    if (!known.current) { known.current = new Set(sit.map((t) => t.id)); return; }
    const fresh = tips.findIndex((t) => t.sit && !known.current!.has(t.id));
    sit.forEach((t) => known.current!.add(t.id));
    if (fresh >= 0 && !inSheet && !chat) { setIdx(fresh); setTucked(false); ls.set(TUCK, "0"); setWave((w) => w + 1); }
  }, [tips, inSheet, chat]);

  const tip = tips[Math.min(idx, tips.length - 1)];
  const alerts = tips.filter((t) => t.mood === "alert").length;
  // Never cover the unlock card (names, PIN pad and Unlock button): stay small there until the buddy is tapped.
  const lockCard = (!srv && page === "home") || !!document.querySelector(".unlock");
  // Never sit on top of a button, link or text box: stay small while one is under the tip bubble, and pop back up when it's clear.
  const showBubble = !tucked && !chat && (peek || (!lockCard && !blocked));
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
  // Idle life every few seconds, so it never sits still.
  useEffect(() => {
    if (reduced) return;
    const IDLES = ["look", "brows", "tap", "scribble", "stretch", "nod", "look", "brows", "scribble"];
    const ts: number[] = [];
    let alive = true;
    const loop = () => {
      ts.push(window.setTimeout(() => {
        if (!alive) return;
        const p = IDLES[Math.floor(Math.random() * IDLES.length)];
        setIdle(p);
        if (p === "look") { setLook({ x: -2.8, y: -0.6 }); ts.push(window.setTimeout(() => setLook({ x: 2.8, y: -0.6 }), 650), window.setTimeout(() => setLook(null), 1400)); }
        ts.push(window.setTimeout(() => setIdle(""), 1750));
        loop();
      }, 3200 + Math.random() * 2800));
    };
    loop();
    return () => { alive = false; ts.forEach(clearTimeout); };
  }, [reduced]);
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
  const utter = useRef<SpeechSynthesisUtterance | null>(null);
  const talkT = useRef<number | undefined>(undefined);
  const clipTok = useRef(0);
  const stopClip = () => {
    clipTok.current++;
    if (player) { try { player.onplaying = null; player.onended = null; player.onerror = null; player.pause(); } catch { /* */ } }
  };
  const stopVoice = () => {
    utter.current = null; setVoice("none");
    stopClip();
    if (synth) { try { synth.cancel(); } catch { /* */ } }
  };
  // Mute Scribe: saved on this phone. The mouth still moves when muted, just silently.
  const [muted, setMuted] = useState(() => ls.get(MUTE) === "1");
  const mutedRef = useRef(muted);
  const toggleMute = () => {
    const m = !mutedRef.current;
    mutedRef.current = m; setMuted(m); ls.set(MUTE, m ? "1" : "0");
    if (m) stopVoice();
  };
  // A line with a recording plays the recording; anything else (live details, chat answers) uses the built-in voice.
  const speak = (text: string) => {
    if (mutedRef.current) return;
    const file = SCRIBE_CLIPS[text];
    if (file && player) playClip(text, file); else speakSynth(text);
  };
  const playClip = (text: string, file: string) => {
    if (!player) return;
    stopClip(); utter.current = null;
    if (synth) { try { synth.cancel(); } catch { /* */ } }
    const tok = ++clipTok.current;
    const mine = () => clipTok.current === tok;
    const fallback = () => { if (mine()) speakSynth(text); };
    player.onplaying = () => { if (mine()) { audioUnlocked = true; setVoice("playing"); } };
    player.onended = () => { if (mine()) setVoice("done"); };
    player.onerror = () => fallback();
    setVoice("pending");
    try {
      player.src = "/scribe-voice/" + file;
      const p = player.play();
      if (p) p.catch((e: unknown) => { if ((e as { name?: string })?.name !== "AbortError") fallback(); });
    } catch { fallback(); }
  };
  const speakSynth = (text: string) => {
    stopClip();
    if (!synth || !primed || mutedRef.current) return;
    const words = speakable(text);
    try { synth.cancel(); } catch { /* */ }
    if (!words) { utter.current = null; setVoice("none"); return; }
    try {
      const u = new SpeechSynthesisUtterance(words);
      const v = pickVoice();
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
      u.pitch = 1.05; u.rate = 1;
      const mine = () => utter.current === u;
      u.onstart = () => { if (mine()) setVoice("playing"); };
      u.onboundary = () => { if (mine()) setVoice("playing"); };
      u.onend = () => { if (mine()) { utter.current = null; setVoice("done"); } };
      u.onerror = () => { if (mine()) { utter.current = null; setVoice("done"); } };
      utter.current = u; setVoice("pending");
      synth.speak(u);
    } catch { utter.current = null; setVoice("none"); }
  };
  const startTalk = (text: string) => {
    setTalking(true);
    clearTimeout(talkT.current);
    talkT.current = window.setTimeout(() => setTalking(false), Math.min(2600, 700 + text.length * 20));
    speak(text);
  };
  useEffect(() => {
    if (!showBubble) { if (!chat) { setTalking(false); stopVoice(); } return; }
    startTalk(tip.text);
    return () => clearTimeout(talkT.current);
  }, [tip.id, wave, showBubble, chat]); // eslint-disable-line react-hooks/exhaustive-deps
  // Prime speech on the caregiver's first tap (iPhone and Safari need a tap first). Says nothing.
  useEffect(() => {
    if (!synth || primed) return;
    const p = () => { primeSpeech(); document.removeEventListener("pointerdown", p, true); document.removeEventListener("keydown", p, true); };
    document.addEventListener("pointerdown", p, true); document.addEventListener("keydown", p, true);
    return () => { document.removeEventListener("pointerdown", p, true); document.removeEventListener("keydown", p, true); };
  }, []);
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
  let expr: Expr = chat ? (chatThink ? "thinking" : chatMood)
    : !showBubble ? (alerts ? "alert" : "gentle")
    : tip.face || (tip.mood === "thinking" ? "thinking" : "gentle");
  if (react === "wave" && (expr === "gentle" || expr === "happy")) expr = "wave";
  const idleOn = !mouth && !react && (expr === "gentle" || expr === "happy") ? idle : "";
  const eyes = look || (showBubble && !chat && expr !== "thinking" ? { x: -1.6, y: -1.9 } : null);
  const next = () => { setIdx((i) => (i + 1) % tips.length); if (!tip.sit) bumpRot(pageKey); setWave((w) => w + 1); };
  const tuck = () => { setTucked(true); setPeek(false); ls.set(TUCK, "1"); };
  const openChat = () => { setChatMood("happy"); setChat(true); setWave((w) => w + 1); };
  const closeChat = () => { setChat(false); bumpRot(pageKey); bumpSay(); setSay(getSay()); setRot(getRot(pageKey)); setIdx(0); };
  const show = () => { bumpRot(pageKey); bumpSay(); setSay(getSay()); setRot(getRot(pageKey)); setTucked(false); setPeek(true); ls.set(TUCK, "0"); setIdx(0); setWave((w) => w + 1); };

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

  if (chat) return <HelperChat page={page} say={say} onClose={closeChat} onMood={chatMoodIn} onSay={startTalk} muted={muted} onMute={toggleMute} face={<span className={"helper-face mood-" + mood} key={"f" + wave + mood}><Buddy expr={expr} talking={mouth} idle={idleOn} look={look} /></span>} />;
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
      <button className="helper-buddy" ref={buddyRef} key={"b" + wave} onClick={showBubble ? openChat : show} aria-label={showBubble ? "Ask Scribe a question" : "Open Scribe" + (alerts ? ", " + alerts + " thing" + (alerts === 1 ? "" : "s") + " need attention" : "")}>
        <Buddy expr={expr} talking={mouth} idle={idleOn} look={eyes} />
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
const INK = "#3A271D", LID = "#F3DCC4", TONGUE = "#E58F7A", GOLD = "#E0A458", CLAY = "#B5653F";

function Buddy({ expr = "happy", talking = false, idle = "", look = null }: { expr?: Expr; talking?: boolean; idle?: string; look?: Look }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const def: Look = expr === "thinking" ? { x: -2.2, y: -3.2 } : null;
  const lx = (look || def)?.x ?? 0, ly = (look || def)?.y ?? 0;
  const pr = 5;
  const [bl, br] = BROWS[expr];
  const mouth = talking ? <g className="pen-talk"><ellipse cx="40" cy="64" rx="6.4" ry="5.8" fill={INK} /><ellipse cx="40" cy="67.5" rx="3.6" ry="1.8" fill={TONGUE} /></g>
    : expr === "alert" ? <g><path d="M30 61 Q40 73 50 61 Q40 64.5 30 61 Z" fill={INK} /><ellipse cx="40" cy="66.4" rx="3.6" ry="1.6" fill={TONGUE} /></g>
    : expr === "gentle" ? <path d="M30.5 62.5 Q40 70.5 49.5 62.5" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
    : expr === "thinking" ? <path d="M32 66 q7 3 13 -2.6" stroke={INK} strokeWidth="2.8" fill="none" strokeLinecap="round" />
    : <g><path d="M27 60 Q40 77 53 60 Q40 64 27 60 Z" fill={INK} /><ellipse cx="40" cy="66.6" rx="5.2" ry="2.2" fill={TONGUE} /></g>;
  const eye = (cx: number, side: string) => (
    <g className={"pen-eye pen-eye-" + side}>
      <clipPath id={uid + side}><ellipse cx={cx} cy="44" rx="9.5" ry="11" /></clipPath>
      <ellipse cx={cx} cy="44" rx="9.5" ry="11" fill="#fff" />
      <g clipPath={"url(#" + uid + side + ")"}>
        <g className="pen-look" style={{ transform: "translate(" + lx + "px, " + ly + "px)" }}>
          <circle cx={cx} cy="45" r={pr} fill={INK} /><circle cx={cx - 1.8} cy="42.6" r="1.8" fill="#fff" />
        </g>
        <rect className="pen-lid" x={cx - 10.5} y="32.8" width="21" height="22.4" fill={LID} />
        <rect className="pen-lid-low" x={cx - 10.5} y="32.8" width="21" height="22.4" fill={LID} />
      </g>
      <ellipse cx={cx} cy="44" rx="9.5" ry="11" fill="none" stroke={INK} strokeWidth="2" />
    </g>
  );
  return (
    <svg className={"buddy-svg pen expr-" + expr + (talking ? " talking" : "") + (idle ? " idle-" + idle : "")} viewBox="-14 -16 108 132" width="90" height="110" aria-hidden="true">
      <ellipse className="pen-shadow" cx="40" cy="111" rx="20" ry="3.5" fill="rgba(58,39,29,.2)" />
      {(expr === "cheer" || expr === "wave") && <g className="pen-sparkles">
        <path d={star(-6, 10, 7)} fill={GOLD} /><path d={star(86, 0, 6)} fill={CLAY} /><path d={star(-8, 48, 5)} fill={CLAY} /><path d={star(88, 52, 7)} fill={GOLD} />
      </g>}
      {idle === "scribble" && <g className="pen-scribble"><path d="M52 113 q4 -7 8 0 t8 0 t8 0 t7 -1" stroke={CLAY} strokeWidth="2.4" fill="none" strokeLinecap="round" /><path d={star(89, 106, 4.5)} fill={GOLD} /></g>}
      <g className="pen-root">
        <g className="pen-tilt">
          <path d="M14 80 L66 80 L49 97 L31 97 Z" fill="#E9C9A6" stroke="#8A5A3C" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M31 97 L49 97 L40 107 Z" fill={INK} />
          <rect x="14" y="18" width="52" height="64" rx="5" fill="#FFFCF7" stroke="#8A5A3C" strokeWidth="2.4" />
          <rect x="15.2" y="74" width="49.6" height="6.6" fill="#EFE5D7" />
          <rect x="13" y="2" width="54" height="20" rx="9" fill={CLAY} />
          <rect x="13" y="17" width="54" height="5" rx="1.5" fill="#96502F" />
          <rect x="15" y="-1" width="6" height="31" rx="3" fill="#5C4033" />
          <circle cx="18" cy="29" r="2.6" fill="#5C4033" />
          <g className="pen-face">
            <g className="pen-brows">
              <path d={bl} stroke={INK} strokeWidth="3.4" fill="none" strokeLinecap="round" />
              <path d={br} stroke={INK} strokeWidth="3.4" fill="none" strokeLinecap="round" />
            </g>
            {eye(30, "l")}{eye(50, "r")}
            <ellipse className="pen-cheek" cx="19" cy="60" rx="4.6" ry="2.8" fill="#F0B9A0" />
            <ellipse className="pen-cheek" cx="61" cy="60" rx="4.6" ry="2.8" fill="#F0B9A0" />
            <g className="pen-mouth">{mouth}</g>
          </g>
          <g className="pen-arm-l"><path d="M14 54 q-9 5 -8 15" stroke="#5C4033" strokeWidth="4.2" fill="none" strokeLinecap="round" /><circle cx="6" cy="69" r="3.8" fill="#F4E1D3" stroke="#5C4033" strokeWidth="2" /></g>
          <g className="pen-arm-r"><path d="M66 52 q10 -6 9 -17" stroke="#5C4033" strokeWidth="4.2" fill="none" strokeLinecap="round" /><circle cx="75" cy="35" r="3.8" fill="#F4E1D3" stroke="#5C4033" strokeWidth="2" /></g>
          {(expr === "alert" || idle === "tap") && <g className="pen-knock" stroke={CLAY} strokeWidth="2.4" fill="none" strokeLinecap="round"><path d="M80 14 q6 6 0 12" /><path d="M85 10 q10 10 0 20" /><path d="M63 14 q-6 6 0 12" /></g>}
          {expr === "thinking" && <g className="pen-dots" fill={CLAY}><circle cx="72" cy="6" r="2.2" /><circle cx="79" cy="-1" r="3" /><circle cx="87" cy="-9" r="4" /></g>}
        </g>
      </g>
    </svg>
  );
}
