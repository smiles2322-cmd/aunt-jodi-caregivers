import { CHECKLIST_SECTIONS, CARE_NOTES, TRAINING } from "./data";

/** Free, on-device search and answers for the helper chat. Plain keyword matching over the app's own
 *  content. Nothing leaves the phone and no AI service is used. PINs are never indexed. */

export type Link = { tab: string; sub?: string; subLabel?: string; find?: string; label: string };
export type Doc = { title: string; text: string; link: Link; kind: string; keys?: string };

const L = {
  home: (find?: string, label = "Open Home"): Link => ({ tab: "home", find, label }),
  check: (find?: string): Link => ({ tab: "care", sub: "checklist", subLabel: "Checklist", find, label: "Open the checklist" }),
  meds: (find?: string): Link => ({ tab: "care", sub: "meds", subLabel: "Med Alarms", find, label: "Open Med Alarms" }),
  recipes: (): Link => ({ tab: "care", sub: "recipes", subLabel: "Recipes", label: "Open Recipes" }),
  wick: (find?: string): Link => ({ tab: "care", sub: "purewick", subLabel: "PureWick", find, label: "Open PureWick" }),
  daily: (): Link => ({ tab: "forum", sub: "daily", subLabel: "Daily inspiration", label: "Open Daily inspiration" }),
  topics: (): Link => ({ tab: "forum", sub: "topics", subLabel: "Team topics", label: "Open Team topics" }),
  training: (find?: string): Link => ({ tab: "training", find, label: "Open Training" }),
  menu: (find?: string): Link => ({ tab: "menu", find, label: "Open Menu" }),
};

const FAQ: Doc[] = [
  { kind: "How to", title: "Where is the Forum?", keys: "forum team topics prayer requests daily inspiration encouragement find open", text: "Tap Forum in the bottom bar. It has two sections: Daily inspiration, with a new encouragement every day, and Team topics, where you can read and post prayer requests for Aunt Jodi, ask questions about the app, or start a topic for the care team. Team topics are private, so unlock with your name and PIN first.", link: { tab: "forum", label: "Open the Forum" } },
  { kind: "How to", title: "Emergency training", keys: "emergency training required cpr aed fire safety first aid lessons quiz certificate", text: "Training is required for every caregiver. We have all had it, but so Jodi has peace of mind, the Training tab is where each of us shows we can respond the right way in an emergency. It has Adult First Aid, CPR, and AED, and Home Fire Safety and Evacuation. Read each lesson, then take the quiz and pass with 80 percent.", link: L.training() },
  { kind: "How to", title: "How do I clock in?", keys: "start arrive arrival shift begin", text: "On Home, tap Clock in when you arrive. It opens a text to Jodi. On iPhone, tap Send to finish it.", link: L.home() },
  { kind: "How to", title: "How do I clock out?", keys: "leave leaving end finish shift depart go home", text: "On Home, tap Clock out when you leave. It opens a text to Jodi and the next caregiver. On iPhone, tap Send to finish it.", link: L.home() },
  { kind: "How to", title: "How do I add an update?", keys: "note notes write shift log report save", text: "On Home, type in the Updates box or tap Speak, then tap Save. Keep adding lines through your shift and tap Save again. When your shift ends, it's shared in the app with Jodi and the caregivers.", link: L.home("Updates") },
  { kind: "How to", title: "How do I turn the whiteboard into an update?", keys: "photo picture camera board white", text: "In the Updates box on Home, tap Whiteboard photo. The app reads the board and puts a paragraph in the Updates box for you to check. Then tap Save. The photo is not kept. If it says it isn't switched on yet, type your update instead.", link: L.home("Updates") },
  { kind: "How to", title: "Where do I log a med?", keys: "medicine medication dose give gave given record pill lorazepam morphine hydrocodone", text: "Open Care, then Med Alarms, and tap Log (medicine) given. Or in the Updates box on Home, pick the time, tap + Lorazepam, + Morphine or + Hydrocodone, then Save. Saving sets the next alarm.", link: L.meds() },
  { kind: "How to", title: "How do I turn on the med alarm?", keys: "alarm sound ring notification reminder alert", text: "Open Care, then Med Alarms, and turn on the alarm on this phone. iPhone needs one tap first to allow sound, and the app must be open on screen to ring. As a backup, add the next alarm to iPhone Calendar.", link: L.meds("Alarms on this phone") },
  { kind: "How to", title: "What do I do when the med alarm rings?", keys: "ringing snooze alarm going off", text: "Follow the hospice order. Once it's given, tap Mark given. Need a few minutes? Tap Snooze 10 min.", link: L.meds() },
  { kind: "How to", title: "How do I undo a med I logged by mistake?", keys: "mistake wrong delete remove undo", text: "Open Care, then Med Alarms. Find it in the Med log and tap Undo.", link: L.meds("Med log") },
  { kind: "How to", title: "How do I use the checklist?", keys: "tasks task chores to do todo check off", text: "Open Care, then Checklist. Tap a section to open it and check off tasks as you finish them. Your checks save as you tap.", link: L.check() },
  { kind: "How to", title: "How do I sign the checklist?", keys: "signature initials sign submit finish", text: "At the bottom of Care, Checklist, add your initials and signature, then sign the checklist. Your signed ones show in My signed history.", link: L.check("Sign the checklist") },
  { kind: "How to", title: "How do I lock or switch caregivers?", keys: "logout log out sign out switch user lock", text: "Tap your name at the top right, or open Menu and tap Lock / switch caregiver.", link: L.menu() },
  { kind: "How to", title: "How do I unlock the app?", keys: "login log in sign in unlock name", text: "On Home, pick your name and type your PIN.", link: L.home() },
  { kind: "How to", title: "How do I change my PIN?", keys: "pin password code change new", text: "Open Menu and tap Change my PIN. Your PIN is private, so never share it.", link: L.menu() },
  { kind: "How to", title: "I forgot my PIN", keys: "forgot lost reset pin password code", text: "Ask Jodi. She can set a temporary PIN for you, and you'll choose your own the first time you unlock. I never show PINs.", link: L.home() },
  { kind: "How to", title: "How does arrival tracking work?", keys: "location gps geo tracking arrive automatic auto clock", text: "On Home, in the Here card, turn on arrival tracking. While the app is open and unlocked, it watches for you reaching or leaving Aunt Jodi's home and clocks you in or out. If location is blocked, allow it in your phone's settings, then tap Try again.", link: L.home("Here") },
  { kind: "How to", title: "How do I set Aunt Jodi's home spot?", keys: "address house location spot circle", text: "Open Menu, then Aunt Jodi's home spot. Type the address, or set the spot from Home, Here while standing at the house.", link: L.menu("home spot") },
  { kind: "How to", title: "How do I put the app on my Home Screen?", keys: "install icon home screen add app", text: "In Safari, tap Share, then Add to Home Screen. It opens full screen like an app.", link: L.menu("Home Screen") },
  { kind: "How to", title: "How do I get handoff alerts on my phone?", keys: "push notifications notify lock screen alerts handoff", text: "Turn on Lock-screen handoff alerts on Home or in Menu, and allow notifications when your phone asks.", link: L.menu("handoff alerts") },
  { kind: "How to", title: "Where is the work schedule?", keys: "schedule shifts who works when calendar week", text: "On Home, the Work schedule card shows the weekly shifts. Only Jodi can add or remove shifts.", link: L.home("Work schedule") },
  { kind: "How to", title: "How do I request days off?", keys: "day off time off vacation request", text: "In the Updates box on Home, tap Request days off, write the days, then tap Save.", link: L.home("Updates") },
  { kind: "How to", title: "How do I pass Training?", keys: "training quiz test certificate pass lesson", text: "Open Training, read each lesson, then take the quiz. You pass with 80 percent, and your certificate shows once you pass.", link: L.training() },
  { kind: "How to", title: "How do I start a Forum topic?", keys: "forum topic post new question prayer", text: "Open Forum, then Team topics, and tap New topic.", link: L.topics() },
  { kind: "How to", title: "Where are recipes and exercises?", keys: "food meal meals breakfast lunch dinner snack recipe menu exercise workout moves", text: "Open Care, then Recipes. You'll find meal ideas, today's heart-healthy, low-glycemic menu, and bed exercise moves.", link: L.recipes() },
  { kind: "How to", title: "How do I log PureWick care?", keys: "purewick wick moisture urine output clean", text: "Open Care, then PureWick. Tap Log now on a task. There's also a how-to on cleaning and maintaining the PureWick. Aunt Jodi uses the moisture wick system.", link: L.wick() },
  { kind: "How to", title: "How do I call someone?", keys: "call phone number contact emergency hospice", text: "On Home, the Call card has the numbers you need. In an emergency, call 911.", link: L.home("Call") },
  { kind: "How to", title: "Who is on shift right now?", keys: "who on now working here", text: "On Home, the On now card shows who is on shift.", link: L.home("On now") },
  { kind: "How to", title: "Did I lose what I typed?", keys: "lost typing unsaved draft disappeared", text: "Unsaved words stay on this phone until you unlock and tap Save in the Updates box.", link: L.home("Updates") },
];

const PAGES: Doc[] = [
  { kind: "Page", title: "Home", keys: "main start dashboard clock", text: "Clock in and out, handoffs, the work schedule, Care notes, Updates, Call, and Here.", link: L.home() },
  { kind: "Page", title: "Updates box", keys: "notes update save speak", text: "Your running shift update on Home.", link: L.home("Updates") },
  { kind: "Page", title: "Care notes", keys: "standing info", text: "Standing care info on Home.", link: L.home("Care notes") },
  { kind: "Page", title: "Work schedule", keys: "shifts", text: "Weekly shifts on Home.", link: L.home("Work schedule") },
  { kind: "Page", title: "Care, Checklist", keys: "tasks", text: "Aunt Jodi's caregiver checklist. Check off tasks and sign.", link: L.check() },
  { kind: "Page", title: "Care, Med Alarms", keys: "medicine medication meds alarms log", text: "Next doses, alarms on this phone, and the med log.", link: L.meds() },
  { kind: "Page", title: "Care, Recipes", keys: "meals food exercise", text: "Meal ideas, today's menu, and bed exercise moves.", link: L.recipes() },
  { kind: "Page", title: "Care, PureWick", keys: "moisture wick", text: "PureWick status, care log, and how to clean it.", link: L.wick() },
  { kind: "Page", title: "Forum, Daily inspiration", keys: "encouragement bible quote affirmation", text: "A new encouragement every day.", link: L.daily() },
  { kind: "Page", title: "Forum, Team topics", keys: "prayer requests app questions", text: "Private topics for the care team.", link: L.topics() },
  { kind: "Page", title: "Training", keys: "lessons quiz certificate cpr fire", text: "Required training with lessons and quizzes.", link: L.training() },
  { kind: "Page", title: "Menu", keys: "settings pin lock export home screen", text: "Change my PIN, export my data, lock, home spot, Home Screen.", link: L.menu() },
];

function build(): Doc[] {
  const out: Doc[] = [...FAQ, ...PAGES];
  for (const sec of CHECKLIST_SECTIONS) for (const it of sec.items) out.push({ kind: "Checklist, " + sec.title, title: it, text: "", link: L.check() });
  CARE_NOTES.forEach((n) => out.push({ kind: "Care note", title: n, text: "", link: L.home("Care notes") }));
  for (const m of TRAINING) m.lessons.forEach((l) => out.push({ kind: "Training, " + m.name, title: l.title, text: l.body, link: L.training(m.name) }));
  return out;
}
let INDEX: Doc[] | null = null;

const STOP = new Set("a an the i me my we to do does did how what where when who why is are am be can could should would of in on at for with it this that and or if please you your there here get got find show tell about need want".split(" "));
const SYN: Record<string, string> = { medicine: "med", medication: "med", meds: "med", pill: "med", pills: "med", dose: "med", doses: "med", drug: "med",
  notes: "update", note: "update", updates: "update", login: "unlock", signin: "unlock", logout: "lock", password: "pin", passcode: "pin",
  garbage: "trash", rubbish: "trash", bin: "trash", picture: "photo", pic: "photo", camera: "photo", leave: "out", quit: "out", arrive: "in",
  food: "meal", meals: "meal", eat: "meal", schedule: "schedule", shifts: "shift", alarm: "alarm", alarms: "alarm", wick: "purewick" };
const stem = (w: string) => w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w;
export const tokens = (s: string, both = false) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)).flatMap((w) => (SYN[w] ? (both ? [stem(SYN[w]), stem(w)] : [stem(SYN[w])]) : [stem(w)]));
function lev(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return d[b.length];
}
function tokScore(q: string, words: string[]) {
  let best = 0;
  for (const w of words) {
    if (w === q) return 3;
    if (q.length >= 3 && (w.startsWith(q) || q.startsWith(w) && w.length >= 3)) best = Math.max(best, 2);
    else if (q.length >= 4 && lev(q, w) <= (q.length >= 7 ? 2 : 1)) best = Math.max(best, 1.5);
    else if (q.length >= 4 && w.includes(q)) best = Math.max(best, 1);
  }
  return best;
}
export type Hit = { doc: Doc; score: number };
export function search(q: string, extra: Doc[] = []): Hit[] {
  if (!INDEX) INDEX = build();
  const qt = [...new Set(tokens(q))];
  if (!qt.length) return [];
  const hits: Hit[] = [];
  for (const doc of [...extra, ...INDEX]) {
    const tw = tokens(doc.title + " " + (doc.keys || ""), true), bw = tokens(doc.text + " " + doc.kind, true);
    let s = 0, matched = 0;
    for (const t of qt) { const a = tokScore(t, tw) * 2, b = tokScore(t, bw); const m = Math.max(a, b); if (m) matched++; s += m; }
    if (!matched) continue;
    s = s * (matched / qt.length) + (doc.kind === "How to" ? 0.6 : 0) + (doc.kind === "Live" ? 1 : 0);
    hits.push({ doc, score: s });
  }
  return hits.sort((a, b) => b.score - a.score);
}
