/** Official BD PureWick™ at Home care intervals and how-to text.
 *  Every interval and cleaning step is taken from BD / PureWick at Home documentation.
 *  Sources: purewickathome.com FAQ, Tips & Troubleshooting, Urine Collection System IFU,
 *  Female External Catheter Instructions for Use / How to Use, and the Welcome Booklet.
 */
export type WickTaskId = "wick_change" | "canister_clean" | "canister_replace" | "base_wipe";

export type WickTask = {
  id: WickTaskId;
  name: string;
  every: string;
  /** Hours from last care until it first becomes due (stored next_due_at). */
  dueHours: number;
  /** Hours from last care until officially overdue, when the guidance is a window (wick 8–12 h). */
  overdueHours: number;
  soonHours: number;
  hint: string;
};

export const WICK_TASKS: WickTask[] = [
  {
    id: "wick_change",
    name: "Wick change",
    every: "Every 8–12 hours",
    dueHours: 8,
    overdueHours: 12,
    soonHours: 1,
    hint: "Replace the PureWick Female External Catheter at least every 8 to 12 hours, or right away if it is soiled with feces or blood. It is single-use — never wash, sanitize, or reuse a wick.",
  },
  {
    id: "canister_clean",
    name: "Empty & wash canister and tubing",
    every: "Daily, or at each use",
    dueHours: 24,
    overdueHours: 24,
    soonHours: 4,
    hint: "Empty the 2000 mL canister before the urine reaches 1800 mL, or sooner as needed. Clean and disinfect the canister, lid, collector tubing, and pump tubing at each use, or at least once a day.",
  },
  {
    id: "canister_replace",
    name: "Replace canister and tubing",
    every: "Every 60 days",
    dueHours: 60 * 24,
    overdueHours: 60 * 24,
    soonHours: 5 * 24,
    hint: "Replace the standard PureWick System Accessory Kit (canister and tubing) every 60 days, or sooner if it looks worn. A kit with a handle is rated for 90 days.",
  },
  {
    id: "base_wipe",
    name: "Clean the base unit and cord",
    every: "Daily, or at each use",
    dueHours: 24,
    overdueHours: 24,
    soonHours: 4,
    hint: "Turn the unit off and unplug it first. Clean and disinfect the collection-system base and power cord at each use, or at least once a day. Never put the base in water.",
  },
];

export const WICK_TASK_MAP = Object.fromEntries(WICK_TASKS.map((t) => [t.id, t])) as Record<WickTaskId, WickTask>;

export type GuideCard = { id: string; title: string; source: string; steps: string[] };

export const WICK_SAFETY = [
  "The wick stays on the outside of the body. Never insert it into the vagina, anus, or any other body opening.",
  "Keep the collection system (suction) on the whole time the wick is in place, and keep suction on until the wick is fully removed, so urine does not flow back.",
  "Check Aunt Jodi's skin and do perineal care before placing a new wick. BD also recommends checking the wick's position and the skin at least every 2 hours. If you see irritation or skin breakdown, do not place a new wick — call the hospice nurse.",
  "Never push, pull, or rub the wick against the skin when placing or taking it off. To remove it, gently pull it straight out once the legs and labia are separated.",
  "Do not use the wick with a bedpan or anything that blocks airflow. Do not block the vent. Barrier cream on the skin where the wick sits can reduce suction — do not use it there.",
  "The wick is single-use only. Never wash, sanitize, or reuse it. Throw used wicks away as directed by the care team.",
  "If Aunt Jodi's hospice or care-team orders differ from these steps, follow their orders.",
];

export const WICK_GUIDE: GuideCard[] = [
  {
    id: "wick",
    title: "Change the wick (Female External Catheter)",
    source: "BD PureWick Female External Catheter Instructions for Use and How to Use, plus the PureWick at Home FAQ.",
    steps: [
      "Replace the wick at least every 8 to 12 hours, or immediately if it is soiled with feces or blood.",
      "Wash your hands. If you are placing or removing the wick for Aunt Jodi, wear gloves.",
      "Make sure the collection system is on and all tubing connections are snug before you place a new wick.",
      "To remove the used wick: fully separate the legs, buttocks, and labia, keep suction on, and gently pull the wick straight out. Do not drag it against the skin.",
      "Look at the skin. Do perineal care before you place a new wick. If the skin is irritated or broken down, do not place a new wick — call the hospice nurse.",
      "Place the new wick on the outside of the body only, with the soft gauze (wicking) side toward Aunt Jodi. Align the far end at the gluteal cleft (the fold of the buttocks), tuck it gently between the labia, and line the top of the gauze up with the pubic bone. Slowly bring the legs back together. Do not cover the anus, and do not block the vent.",
      "Never wash or reuse a wick. Use a new one each time.",
    ],
  },
  {
    id: "empty",
    title: "Empty the collection canister",
    source: "BD PureWick at Home FAQ (Urine Collection System 2000 mL canister).",
    steps: [
      "The canister holds about 2000 mL. Empty it before the urine reaches 1800 mL, or sooner as needed.",
      "If the canister is not emptied, the system can stop suctioning at about 1800 mL, and urine may leak at the wick.",
      "Press the lid down securely when you put it back, and check that the tubing ports are connected correctly so suction is not lost.",
      "Wear gloves when you handle a used canister.",
    ],
  },
  {
    id: "wash",
    title: "Wash and disinfect the canister, lid, and tubing",
    source: "BD PureWick Urine Collection System Instructions for Use and the official Tips & Troubleshooting cleaning steps.",
    steps: [
      "Clean and disinfect the canister, lid, collector tubing (with the elbow connector), and pump tubing at each use, or at least once a day. Wear gloves. These parts are not dishwasher safe — heat and dishwasher chemicals can damage them. Do not use cleaning chemicals other than the soap and disinfectants listed here.",
      "After each use, rinse them with cool tap water to remove leftover urine or dirt. Flush cool water through the inside of the tubing.",
      "Make a soapy bath: 1 teaspoon (about 5 mL) of dish soap in 1 gallon (about 4 L) of cool tap water.",
      "Fully submerge the canister and lid. Soak at least 10 minutes. While they are in the soap, brush all reachable areas with a soft brush (a toothbrush works) for at least 1 minute.",
      "For the tubing: disconnect the collector tubing from the elbow and the elbow from the lid. Submerge the tubing and elbow, flush soap through the inside at the start of the soak, soak at least 10 minutes, and brush reachable surfaces for at least 1 minute.",
      "Rinse everything with cool tap water until no soap is left, flushing the inside of the tubing. Look closely — if any dirt remains, wash again.",
      "Disinfect: fully submerge in 70% isopropyl alcohol for at least 10 minutes (flush alcohol through the tubing before the 10 minutes start). Or use a 0.1% bleach solution (for example, 1/3 cup of 5.25% household bleach in 1 gallon of cool water) for at least 45 minutes.",
      "Rinse thoroughly with cool tap water, flushing the tubing. Dry the canister and lid with a clean low-lint cloth. Wipe the outside of the tubing dry and let the inside air-dry at room temperature for at least 30 minutes.",
    ],
  },
  {
    id: "replace",
    title: "Replace the canister and tubing",
    source: "BD PureWick at Home FAQ and Urine Collection System Instructions for Use.",
    steps: [
      "Replace the standard PureWick System Accessory Kit (canister and tubing, kit without a handle) every 60 days, or sooner if it is wearing out.",
      "The accessory kit with a handle is rated for 90 days, or sooner if it is wearing out.",
      "Replace immediately if: urine has built up and will not wash out; the canister or tubing looks cloudy or discolored; the canister is cracked; the tubing is torn; or the wick no longer connects securely to the collector tubing.",
      "Use only PureWick accessories with this system.",
    ],
  },
  {
    id: "base",
    title: "Clean the base unit (pump) and power cord",
    source: "BD PureWick Urine Collection System Instructions for Use and Welcome Booklet.",
    steps: [
      "Always turn the device off and unplug it before you clean it, and unplug it when it is not in use. Never put the base unit in water. Do not open or take the unit apart.",
      "If the unit ever falls into water, unplug it immediately. Do not reach into the water to get it.",
      "At the end of each use, wipe the base with a clean low-lint cloth dampened with cool tap water.",
      "At each use, or at least once a day, clean it properly: mix 1 teaspoon of dish soap in 1 gallon of cool tap water. Wipe the base and power cord with a cloth wet with that solution and keep them visibly wet for at least 10 minutes. Brush reachable areas with a soft brush for at least 1 minute.",
      "Wipe away all soap with a fresh cloth dampened with cool tap water. If dirt remains, clean again.",
      "Disinfect: wipe with a cloth wet with 70% isopropyl alcohol and keep the surface visibly wet for at least 10 minutes. (A 0.1% bleach wipe-down, kept wet for 45 minutes, is the official alternative.) Then wipe with cool water and dry with a clean low-lint cloth.",
      "Do not store the unit while parts are still wet. Keep it on a flat surface close to the bedside. Check that the cord is fully plugged in and not across a walkway. If the unit has a backup battery, it recharges whenever the device is plugged in; a full charge takes 12 hours and can cover up to about 8 hours if the power goes out.",
    ],
  },
];

export const WICK_SOURCES = [
  { name: "PureWick at Home FAQ", href: "https://www.purewickathome.com/faq.html" },
  { name: "Tips & Troubleshooting (official cleaning steps)", href: "https://www.purewickathome.com/troubleshooting.html" },
  { name: "How to use the Female External Catheter", href: "https://www.purewickathome.com/how-to-use-purewick.html" },
];

export type WickStatus = "none" | "ok" | "soon" | "overdue";

export function wickStatus(task: WickTask, lastAt: string | null, now = Date.now()): { kind: WickStatus; due: Date | null; label: string } {
  if (!lastAt) return { kind: "none", due: null, label: "Not logged yet" };
  const start = new Date(lastAt).getTime();
  const due = new Date(start + task.dueHours * 3600e3);
  const late = new Date(start + task.overdueHours * 3600e3);
  if (now >= late.getTime()) return { kind: "overdue", due, label: "Overdue" };
  if (now >= due.getTime() - task.soonHours * 3600e3) return { kind: "soon", due, label: now >= due.getTime() ? "Due now" : "Due soon" };
  return { kind: "ok", due, label: "On track" };
}

export function wickCountdown(due: Date, now = Date.now()) {
  const ms = due.getTime() - now;
  const a = Math.abs(ms);
  const d = Math.floor(a / 86400e3), h = Math.floor((a % 86400e3) / 3600e3), m = Math.floor((a % 3600e3) / 60e3);
  const txt = d ? `${d}d ${h}h` : h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
  return ms >= 0 ? `in ${txt}` : `overdue by ${txt}`;
}

/** Turn a Chicago calendar date + 24h time into an ISO timestamp. */
export function chicagoStamp(ymd: string, hm: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || "");
  const t = /^(\d{1,2}):(\d{2})$/.exec(hm || "");
  if (!m || !t) return null;
  const y = +m[1], mo = +m[2], d = +m[3], h = +t[1], mi = +t[2];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const want = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
  let ms = Date.UTC(y, mo - 1, d, h + 6, mi); // first guess (CST is UTC-6)
  for (let i = 0; i < 4; i++) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
    const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
    const have = `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
    if (have === want) return new Date(ms).toISOString();
    const dt = Date.parse(`${want}:00-06:00`) - Date.parse(`${have}:00-06:00`);
    ms += dt;
  }
  return new Date(ms).toISOString();
}
