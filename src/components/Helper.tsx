import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store";
import { useMeds, dueItems, MED_LABEL, dueText } from "../meds";
import { getDraft } from "../draft";
import { CHECKLIST_SECTIONS, DAY_ONLY_ITEMS, isDayShiftStart, TRAINING } from "../data";
import { ct } from "../tz";
import HelperChat, { navTo } from "./HelperChat";
import "./Helper.css";

/** A friendly, free, on-device helper (plain app logic, no AI service).
 *  It shows on every page with rotating tips for that page, speaks up on its own when something
 *  needs attention, and opens a small chat to search the app. */

type Mood = "happy" | "alert" | "thinking";
type Tip = { id: string; mood: Mood; text: string; sit?: boolean; go?: { tab: string; label: string; sub?: string; subLabel?: string } };
type P = [string, Mood?];

const TUCK = "ajc-helper-tucked", ROT = "ajc-helper-rot", SAY = "ajc-helper-say";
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

/** Tips for each page and section. Facts come from what the app already says on that page. */
const POOLS: Record<string, P[]> = {
  "home": [
    ["Write what happened this shift in the Updates box, then tap Save so the team can read it."],
    ["Arriving? Tap Clock in. Leaving? Tap Clock out. Those taps are the record of your shift."],
    ["Turn on arrival tracking in the Here card, and the app can clock you in when you reach Aunt Jodi's home while it's open and unlocked.", "thinking"],
    ["The Care notes card has standing care info. Give it a quick read each shift."],
    ["Need someone fast? The Call card has the numbers you need."],
    ["The On now card shows who is on shift right now."],
    ["Clocking in and out opens a text to Jodi. On iPhone, tap Send to finish it.", "thinking"],
    ["Tap me any time and ask a question, like \"how do I clock out\"."],
  ],
  "home-locked": [
    ["Welcome! Pick your name and type your PIN to unlock."],
    ["Once you unlock, you can clock in, write your shift update, and sign your checklist."],
    ["Your PIN is yours alone. Never share it, even with the team.", "thinking"],
    ["Typed something and got locked out? Unsaved words stay on this phone until you unlock and tap Save."],
  ],
  "pin": [
    ["Choose your own PIN, 4 to 6 digits. Pick something easy for you and hard for others to guess."],
    ["Type the new PIN twice so the app knows it matches.", "thinking"],
    ["Keep your PIN private. You'll use it every time you unlock."],
  ],
  "care-checklist": [
    ["Tap a section to open it, then check off each task as you finish it."],
    ["When you're done, add your initials and sign the checklist at the bottom of this page.", "thinking"],
    ["Your checks save as you tap, so switching tabs won't lose them."],
    ["Your signed checklists show up in My signed history at the bottom."],
    ["Once the tasks are done and Aunt Jodi is comfortable and safe, sit down and rest. You do not have to stay busy."],
  ],
  "care-meds": [
    ["Turn on the alarm on this phone here. iPhone needs one tap first to allow sound.", "thinking"],
    ["Keep the app open on screen during your shift so the med alarm can ring."],
    ["As a backup, add the next alarm to your iPhone Calendar."],
    ["Follow the current hospice orders and medication labels. Never give a dose early or more often than prescribed.", "thinking"],
    ["Lorazepam is every 8 hours and hydrocodone every 4 hours, only as prescribed."],
    ["Logged a dose by mistake? Find it in the Med log and tap Undo."],
  ],
  "care-recipes": [
    ["Looking for meal ideas? Browse the recipes here for Aunt Jodi's meals and snacks."],
    ["Keep Aunt Jodi's drinking water refilled and within reach."],
    ["Breakfast is part of the morning routine, 4:30 to 6:00 AM.", "thinking"],
    ["Bed exercise moves are here too. Read Before you start first."],
  ],
  "care-purewick": [
    ["Aunt Jodi uses the moisture wick system and no longer has a catheter."],
    ["Check the moisture wick system and change it as needed.", "thinking"],
    ["Tap Log now on a task to record PureWick care."],
    ["Need a refresher? Open How to clean and maintain the PureWick."],
  ],
  "care-locked": [
    ["Unlock on Home with your PIN to open your checklist."],
    ["After you unlock, you can check off tasks, sign, and see your history.", "thinking"],
  ],
  "forum-daily": [
    ["A new encouragement shows up here every day."],
    ["Take a breath and read today's encouragement. You're doing important work."],
    ["You can filter the encouragement by type to find what you need today.", "thinking"],
    ["Team topics are one tap away at the top of the Forum."],
  ],
  "forum-topics": [
    ["Tap a topic to read it, or tap New topic to start one for the team."],
    ["Prayer requests for Aunt Jodi, your family, and each other go in Prayer requests."],
    ["Something not working in the app? Post it in The app topic.", "thinking"],
    ["Jodi's pinned message sits at the top of a topic. Check it first."],
  ],
  "forum-locked": [
    ["Unlock with your name and PIN to read and post in team topics."],
    ["Team topics are private to the care team.", "thinking"],
    ["Daily inspiration is open to everyone. Tap it at the top of the Forum."],
  ],
  "training": [
    ["Open a lesson and read it all the way through. Each lesson you open gets a check."],
    ["Finish the lessons, then take the quiz. You pass with 80 percent.", "thinking"],
    ["Didn't pass yet? Review the lessons and try the quiz again."],
    ["CPR tip from the lessons: push hard and fast, at least 2 inches deep, 100 to 120 times a minute."],
    ["Fire safety: keep oxygen tubing away from flames, candles, and smoking materials.", "thinking"],
    ["Know two ways out of every room, and keep the paths clear."],
  ],
  "menu": [
    ["Handing the phone to someone else? Tap Lock / switch caregiver first."],
    ["You can change your PIN here any time. Keep it private.", "thinking"],
    ["Add the app to your Home Screen: in Safari tap Share, then Add to Home Screen."],
    ["Set Aunt Jodi's home spot here so arrival tracking knows when you reach the house."],
    ["Export my data downloads a copy of your own records."],
  ],
  "menu-locked": [
    ["Unlock on Home to see your own records."],
    ["Add the app to your Home Screen: in Safari tap Share, then Add to Home Screen.", "thinking"],
    ["Set Aunt Jodi's home spot here so arrival tracking knows when you reach the house."],
  ],
  "sheet-lesson": [
    ["Read this lesson all the way through, then close it and open the next one."],
    ["When every lesson is done, take the quiz. You pass with 80 percent.", "thinking"],
  ],
  "sheet-quiz": [
    ["Take your time and pick the best answer for each question.", "thinking"],
    ["You pass with 80 percent. If you miss it, review the lessons and try again."],
  ],
  "sheet-topic": [
    ["Give your topic a short, clear title so the team knows what it's about.", "thinking"],
    ["Topics are private to the care team."],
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
        out.push({ id, mood: "alert", sit: true, go: medGo, text: left < 0
          ? pick(id, say, [M + " was due at " + t + ". If it was given, log it so the next dose time stays right.", "Heads up: " + M + " came due at " + t + ". Check the hospice order, and log it once it's given.", M + " is past due. It was due at " + t + ". If it's been given, please log it."])
          : pick(id, say, [M + " is due at " + t + ", in about " + mins(left) + " minutes. Follow the hospice order and log it once it's given.", "Coming up: " + M + " at " + t + ". That's about " + mins(left) + " minutes from now.", "Get ready, " + M + " is due in about " + mins(left) + " minutes, at " + t + "."]) });
      }
      if (unsaved) out.push({ id: "unsaved", mood: "alert", sit: true, go: page === "home" ? undefined : { tab: "home", label: "Go to Updates" }, text: pick("unsaved", say, ["You have words in the Updates box that aren't saved yet. Tap Save so the team can see them.", "Your update isn't saved yet. Head to the Updates box on Home and tap Save.", "Don't lose your note! The Updates box has unsaved words waiting for Save."]) });
      if (!open && srv!.me.role !== "admin") out.push({ id: "clockin", mood: "alert", sit: true, go: page === "home" ? undefined : { tab: "home", label: "Go to Home" }, text: pick("clockin", say, ["You're not clocked in yet. When your shift starts, tap Clock in on Home.", "Psst, the app doesn't have you on the clock yet. Tap Clock in on Home when you arrive.", "Just arrived? Don't forget to clock in on Home so your shift is on the record."]) });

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
        if (left > 0 && toEnd <= 60 * 60000) out.push({ id, mood: "alert", sit: true, go: checkGo, text: toEnd > 0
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
          out.push({ id: hid, mood: "thinking", sit: true, go: checkGo, text: t });
        }
      }
      if (pageKey === "care-checklist") {
        const done = total - left;
        out.push({ id: "progress", mood: "happy", text: left === 0 ? "Every task on your checklist is checked. Wonderful work! Don't forget to sign." : pick("progress", say, [done + " of " + total + " tasks checked so far. Keep going!", "You're at " + done + " of " + total + ". Nice progress.", left + " task" + (left === 1 ? "" : "s") + " left on your checklist. You've got this."]) });
      }
      const soon = due.find((d) => { const l = d.due.getTime() - now; return l > 15 * 60000 && l <= 2 * 3600e3; });
      if (soon) { const id = "med-soon|" + soon.key + "|" + soon.due.toISOString(), M = MED_LABEL[soon.med], t = dueText(soon.due);
        out.push({ id, mood: "thinking", sit: true, go: medGo, text: pick(id, say, ["Heads up: the next " + M + " dose is due at " + t + ".", "Later this shift: " + M + " at " + t + ".", "Plan ahead, " + M + " is due at " + t + "."]) }); }
      if (pageKey === "care-meds" && !soon && due[0] && due[0].due.getTime() - now > 2 * 3600e3) out.push({ id: "med-next", mood: "happy", text: "Next up: " + MED_LABEL[due[0].med] + " at " + dueText(due[0].due) + "." });
    }
    if (pageKey === "training" && mine) {
      const passed = TRAINING.filter((m) => (mine.training?.[m.id]?.quizScore ?? 0) >= PASS).length;
      out.push({ id: "trainprog", mood: "happy", text: passed === TRAINING.length ? "All required training is complete. Great job!" : pick("trainprog", say, ["You've passed " + passed + " of " + TRAINING.length + " required trainings.", passed + " of " + TRAINING.length + " trainings done. Keep going!"]) });
    }
    // Rotating page tips: start where the last visit left off.
    const pool = POOLS[pageKey] || POOLS.home;
    const r = rot % pool.length;
    for (let i = 0; i < pool.length; i++) { const k = (r + i) % pool.length; const [text, m] = pool[k]; out.push({ id: pageKey + "#" + k, mood: m || "happy", text }); }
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

  if (chat) return <HelperChat page={page} say={say} onClose={closeChat} onMood={setChatMood} face={<span className={"helper-face mood-" + mood} key={"f" + wave + mood}><Buddy mood={mood} /></span>} />;
  if (typing) return null; // never cover a text box or the keyboard
  return (
    <div className={"helper " + (showBubble ? "open" : "tucked mini") + (inSheet ? " mini in-sheet" : "") + " mood-" + mood} role="complementary" aria-label="Helper">
      {showBubble && (
        <div className="helper-bubble" ref={bubbleRef} key={tip.id + wave} aria-live="polite">
          <p className="helper-who">Helper{tips.length > 1 ? " · tip " + (Math.min(idx, tips.length - 1) + 1) + " of " + tips.length : ""}</p>
          <p className="helper-text">{tip.text}</p>
          <div className="helper-actions">
            {tip.go && !inSheet && <button className="helper-btn main" onClick={() => navTo(tip.go!)}>{tip.go.label}</button>}
            {tips.length > 1 && <button className="helper-btn" onClick={next}>Next tip</button>}
            <button className="helper-btn" onClick={openChat}>Ask me</button>
            <button className="helper-btn" onClick={tuck} aria-label="Tuck the helper away">Tuck away</button>
          </div>
        </div>
      )}
      <button className="helper-buddy" key={"b" + wave} onClick={showBubble ? openChat : show} aria-label={showBubble ? "Ask the helper a question" : "Open the helper" + (alerts ? ", " + alerts + " thing" + (alerts === 1 ? "" : "s") + " need attention" : "")}>
        <Buddy mood={mood} />
        {!showBubble && alerts > 0 && <span className="helper-badge">{alerts}</span>}
      </button>
    </div>
  );
}

/** Original character: a little pen buddy drawn in SVG. */
function Buddy({ mood }: { mood: Mood }) {
  const mouth = mood === "alert" ? <ellipse cx="40" cy="55" rx="4" ry="4.6" fill="#3A271D" />
    : mood === "thinking" ? <path d="M34 56 q6 -3 12 0" stroke="#3A271D" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    : <path d="M32 52 q8 9 16 0" stroke="#3A271D" strokeWidth="2.8" fill="none" strokeLinecap="round" />;
  const browL = mood === "alert" ? "M27 33 l8 -3" : mood === "thinking" ? "M27 35 l8 0" : "M27 35 q4 -3 8 0";
  const browR = mood === "alert" ? "M45 30 l8 3" : mood === "thinking" ? "M45 32 l8 -2" : "M45 35 q4 -3 8 0";
  const look = mood === "thinking" ? -2.5 : 0;
  return (
    <svg className="buddy-svg" viewBox="0 0 80 96" width="64" height="77" aria-hidden="true">
      <ellipse className="buddy-shadow" cx="40" cy="92" rx="20" ry="3.5" fill="rgba(58,39,29,.18)" />
      <g className="buddy-body">
        <g className="buddy-arm-l"><path d="M12 50 q-8 6 -6 14" stroke="#5C4033" strokeWidth="4" fill="none" strokeLinecap="round" /></g>
        <g className="buddy-arm-r"><path d="M68 48 q9 -6 8 -16" stroke="#5C4033" strokeWidth="4" fill="none" strokeLinecap="round" /><circle cx="76" cy="31" r="3.6" fill="#F4E1D3" stroke="#5C4033" strokeWidth="2" /></g>
        <path d="M14 68 L66 68 L49 83 L31 83 Z" fill="#E9C9A6" stroke="#8A5A3C" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M31 83 L49 83 L40 92 Z" fill="#3A271D" />
        <rect x="14" y="20" width="52" height="50" rx="5" fill="#FFFCF7" stroke="#8A5A3C" strokeWidth="2.4" />
        <rect x="15.2" y="60" width="49.6" height="8.8" fill="#EFE5D7" />
        <path d="M15.2 60 h49.6" stroke="#E6DACB" strokeWidth="1.6" />
        <rect x="13" y="4" width="54" height="20" rx="9" fill="#B5653F" />
        <rect x="13" y="19" width="54" height="5" rx="1.5" fill="#96502F" />
        <rect x="15" y="1" width="6" height="32" rx="3" fill="#5C4033" />
        <circle cx="18" cy="31" r="2.6" fill="#5C4033" />
        <path d={browL} stroke="#3A271D" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d={browR} stroke="#3A271D" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <g className="buddy-eyes">
          <ellipse cx={31 + look / 2} cy={42 + look} rx="4" ry={mood === "alert" ? 5.4 : 4.6} fill="#3A271D" />
          <ellipse cx={49 + look / 2} cy={42 + look} rx="4" ry={mood === "alert" ? 5.4 : 4.6} fill="#3A271D" />
          <circle cx={32.4 + look / 2} cy={40.4 + look} r="1.3" fill="#fff" />
          <circle cx={50.4 + look / 2} cy={40.4 + look} r="1.3" fill="#fff" />
        </g>
        <ellipse cx="24" cy="51" rx="4" ry="2.6" fill="#F0B9A0" opacity=".8" />
        <ellipse cx="56" cy="51" rx="4" ry="2.6" fill="#F0B9A0" opacity=".8" />
        {mouth}
      </g>
      {mood === "alert" && <g className="buddy-mark"><rect x="72" y="2" width="5" height="12" rx="2.5" fill="#B5653F" /><circle cx="74.5" cy="18" r="2.6" fill="#B5653F" /></g>}
      {mood === "thinking" && <g className="buddy-dots" fill="#B5653F"><circle cx="66" cy="8" r="2.2" /><circle cx="72" cy="4" r="2.8" /><circle cx="78" cy="2" r="1.6" /></g>}
    </svg>
  );
}
