import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CHECKLIST_SECTIONS, CHECKLIST_TOTAL, CARE_NOTES, FORUM_ITEMS } from "../data";
import { EXERCISES, EXERCISE_BASICS, MEALS, MEAL_TIPS, RECIPE_SECTIONS, todaysMenu } from "../recipes";
import { localDay } from "../daily";
import { DAYS, time12 } from "../clockout";
import { ctLongDate, fmtTimeZ, TZ } from "../tz";
import { errText } from "../store";

const LABELS: Record<string, string> = { lorazepam: "Lorazepam", morphine: "Morphine", hydrocodone: "Hydrocodone" };
const RANGES: { id: "today" | "7" | "30" | "all"; label: string }[] = [
  { id: "today", label: "Today" }, { id: "7", label: "Last 7 days" }, { id: "30", label: "Last 30 days" }, { id: "all", label: "All" },
];
const RANGE_PHRASE: Record<string, string> = { today: "today", "7": "the last 7 days", "30": "the last 30 days", all: "all dates" };

type PickState = {
  schedule: boolean;
  menu: boolean; recipes: boolean; exercise: boolean;
  checklist: boolean; signed: boolean;
  notes: boolean; meds: boolean; forum: boolean; training: boolean; checklists: boolean; purewick: boolean;
};
const ALL_ON: PickState = { schedule: true, menu: true, recipes: true, exercise: true, checklist: true, signed: true, notes: true, meds: true, forum: true, training: true, checklists: true, purewick: true };
const ALL_OFF: PickState = { schedule: false, menu: false, recipes: false, exercise: false, checklist: false, signed: false, notes: false, meds: false, forum: false, training: false, checklists: false, purewick: false };

type PrintData = {
  printed_at: string; range: string; since: string;
  schedule: { weekday: number; start: string; end: string; label: string; caregiver: string }[];
  notes: { caregiver: string; role: string; body: string; updated_at: string | null; log: { at: string; text: string }[] }[];
  handoffs: { from: string; to: string | null; at: string; auto: boolean; notes: string; quick: string | null }[];
  meds: {
    lorazepam: { every_h: number; last: { at: string; by: string | null; source?: string; med?: string } | null; due: string | null };
    rotation: { every_h: number; last: { at: string; by: string | null; source?: string; med: string } | null; next_med: string | null; due: string | null };
    log: { med: string; at: string; by: string | null; note: string; source: string }[];
  };
  signatures: { caregiver: string; initials: string; shift_date: string; start_time: string; end_time: string; at: string; done: number; total: number }[];
  training?: { name: string; role: string; modules: { id: string; score: number | null; passed: boolean; passed_at: string | null }[] }[];
  checklists?: { caregiver: string; at: string; signed: boolean; done: number; total: number; initials: string; shift_date: string; start_time: string; end_time: string; checked: string[]; source: string }[];
  purewick?: { task: string; caregiver: string; at: string; next_due: string; note: string }[];
  forum: { slug: string; title: string; description: string; pinned: boolean; posts: { author: string; body: string; pinned: boolean; at: string; replies: { author: string; body: string; at: string }[] }[] }[];
};

const stamp = (iso?: string | null) => (iso ? `${ctLongDate(new Date(iso))} · ${fmtTimeZ(iso)}` : "");
const srcNote = (s?: string) => (s === "note" ? " (from shift notes)" : "");

/** Jodi-only Print Center: pick any combination, then Preview & Print. Hidden for everyone else. */
export default function PrintCenter() {
  const [pick, setPick] = useState<PickState>(ALL_ON);
  const [range, setRange] = useState<"today" | "7" | "30" | "all">("7");
  const [data, setData] = useState<PrintData | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const any = Object.values(pick).some(Boolean);
  const toggle = (k: keyof PickState) => setPick((p) => ({ ...p, [k]: !p[k] }));

  async function preview() {
    if (!any) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch(`/api/admin/print-data?range=${range}`, { credentials: "same-origin", cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 || r.status === 403) throw new Error(d.error === "forbidden" ? "Only Jodi can print from Admin." : "Please unlock as Jodi first.");
      if (!r.ok) throw new Error(d.error || `error ${r.status}`);
      let training = d.training; let checklists = d.checklists;
      try {
        const tr = await fetch("/api/admin/training", { credentials: "same-origin", cache: "no-store" });
        if (tr.ok) { const td = await tr.json(); training = td.caregivers || training; }
      } catch { /* print-data alone is enough if training report is down */ }
      try {
        const cr = await fetch("/api/admin/checklists", { credentials: "same-origin", cache: "no-store" });
        if (cr.ok) { const cd = await cr.json(); checklists = cd.items || checklists; }
      } catch { /* */ }
      let purewick = d.purewick;
      try {
        const pr = await fetch("/api/purewick", { credentials: "same-origin", cache: "no-store" });
        if (pr.ok) { const pd = await pr.json(); purewick = pd.logs || purewick; }
      } catch { /* */ }
      setData({ ...d, training, checklists, purewick } as PrintData); setOpen(true);
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  }
  useEffect(() => {
    if (!open) return;
    const prev = document.body.className;
    document.body.classList.add("printing-admin-report");
    document.body.classList.remove("printing-certificate");
    const onAfter = () => { /* stay in preview so Jodi can print again */ };
    addEventListener("afterprint", onAfter);
    return () => { document.body.className = prev; removeEventListener("afterprint", onAfter); };
  }, [open]);

  return (
    <section className="card print-center" data-print-center>
      <div className="card-head"><h3>Print Center</h3><span className="chip soft">Admin</span></div>
      <p className="muted small">Choose what to print. The printed page is a clean document — no buttons or navigation. Times are America/Chicago.</p>
      <div className="print-actions">
        <button type="button" className="link" onClick={() => setPick(ALL_ON)}>Select all</button>
        <button type="button" className="link" onClick={() => setPick(ALL_OFF)}>Clear</button>
      </div>
      <fieldset className="print-picks">
        <legend className="eyebrow">What to print</legend>
        <label><input type="checkbox" checked={pick.schedule} onChange={() => toggle("schedule")} /> Weekly Schedule</label>
        <div className="print-sub">
          <p className="eyebrow">Recipes &amp; Gentle Exercises</p>
          <label><input type="checkbox" checked={pick.menu} onChange={() => toggle("menu")} /> Today's Menu</label>
          <label><input type="checkbox" checked={pick.recipes} onChange={() => toggle("recipes")} /> All 24 Heart-Healthy &amp; Low-Glycemic Recipes</label>
          <label><input type="checkbox" checked={pick.exercise} onChange={() => toggle("exercise")} /> Gentle Exercises</label>
        </div>
        <div className="print-sub">
          <p className="eyebrow">Care Checklist</p>
          <label><input type="checkbox" checked={pick.checklist} onChange={() => toggle("checklist")} /> Blank checklist (7 sections, {CHECKLIST_TOTAL} items)</label>
          <label><input type="checkbox" checked={pick.signed} onChange={() => toggle("signed")} /> Recent signed checklists</label>
        </div>
        <label><input type="checkbox" checked={pick.notes} onChange={() => toggle("notes")} /> Shift Notes / Updates &amp; Handoffs</label>
        <label><input type="checkbox" checked={pick.meds} onChange={() => toggle("meds")} /> Med List / Next Due Times &amp; Recent Doses</label>
        <label><input type="checkbox" checked={pick.forum} onChange={() => toggle("forum")} /> Forum Topics</label>
        <label><input type="checkbox" checked={pick.training} onChange={() => toggle("training")} /> Training &amp; Quiz Passes</label>
        <label><input type="checkbox" checked={pick.checklists} onChange={() => toggle("checklists")} /> Completed Checklists</label>
        <label><input type="checkbox" checked={pick.purewick} onChange={() => toggle("purewick")} /> PureWick Care Log</label>
      </fieldset>
      <fieldset className="print-range">
        <legend className="eyebrow">Date range for shift notes, handoffs, med log and signed checklists</legend>
        {RANGES.map((r) => (
          <label key={r.id}><input type="radio" name="print-range" checked={range === r.id} onChange={() => setRange(r.id)} /> {r.label}</label>
        ))}
      </fieldset>
      <button className="btn primary print-go" disabled={!any || busy} onClick={preview}>{busy ? "Preparing…" : "Preview & Print"}</button>
      {err && <p className="error" role="alert">{err}</p>}
      {open && data && <PrintPreview pick={pick} data={data} onClose={() => { setOpen(false); setData(null); }} />}
    </section>
  );
}

function PrintPreview({ pick, data, onClose }: { pick: PickState; data: PrintData; onClose: () => void }) {
  const printed = stamp(data.printed_at);
  return createPortal((
    <div className="print-overlay" role="dialog" aria-modal="true" aria-label="Print preview">
      <div className="print-toolbar">
        <button type="button" className="btn primary" onClick={() => window.print()}>Print selected</button>
        <button type="button" className="btn secondary" onClick={onClose}>Close preview</button>
        <p className="small muted">On iPhone: tap Print selected, then Share → Print or Save as PDF.</p>
      </div>
      <article className="print-doc" id="print-root">
        <header className="print-mast">
          <p className="print-kicker">Aunt Jodi's Caregivers</p>
          <h1>Care team printout</h1>
          <p>Printed {printed}. All times are America/Chicago ({new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "short" }).formatToParts(new Date(data.printed_at)).find((x) => x.type === "timeZoneName")?.value || "CT"}).</p>
        </header>
        {pick.schedule && <SchedSection rows={data.schedule} />}
        {(pick.menu || pick.recipes || pick.exercise) && <RecipeSection menu={pick.menu} all={pick.recipes} exercise={pick.exercise} at={data.printed_at} />}
        {(pick.checklist || pick.signed) && <CheckSection blank={pick.checklist} signed={pick.signed ? data.signatures : []} range={data.range} />}
        {pick.notes && <NotesSection notes={data.notes} handoffs={data.handoffs} range={data.range} />}
        {pick.meds && <MedSection meds={data.meds} range={data.range} />}
        {pick.forum && <ForumSection topics={data.forum} at={data.printed_at} />}
        {pick.training && <TrainingPrintSection people={data.training || []} />}
        {pick.checklists && <ChecklistsPrintSection items={data.checklists || []} />}
        {pick.purewick && <PureWickPrintSection items={data.purewick || []} />}
        <footer className="print-foot">Aunt Jodi's Caregivers · printed {printed} · For the care team only</footer>
      </article>
    </div>
  ), document.body);
}

function SchedSection({ rows }: { rows: PrintData["schedule"] }) {
  return (
    <section className="print-sec">
      <h2>Weekly Schedule</h2>
      <p className="print-lead">Recurring weekly shifts. The new week starts Monday, December 7, 2026 at 6:00 AM CT. Until then, only Sharon's Wednesday 2–6 PM Mid Shift was already on the app schedule. Times are America/Chicago. Overnight shifts are listed on the day they begin.</p>
      {!rows.length ? <p>No weekly shifts have been added yet.</p> : (
        <table className="print-table">
          <thead><tr><th>Day</th><th>Time</th><th>Caregiver</th><th>Shift</th></tr></thead>
          <tbody>
            {DAYS.flatMap((day, d) => rows.filter((r) => r.weekday === d).map((r, i) => (
              <tr key={day + r.start + r.caregiver + i}>
                <td>{i === 0 ? day : ""}</td>
                <td>{time12(r.start)} – {time12(r.end)}</td>
                <td>{r.caregiver}</td>
                <td>{r.label || "—"}</td>
              </tr>
            )))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function RecipeSection({ menu, all, exercise, at }: { menu: boolean; all: boolean; exercise: boolean; at: string }) {
  const day = localDay(new Date(at));
  const today = todaysMenu(day);
  const meals = RECIPE_SECTIONS.find((s) => s.id === "meals")!;
  const ex = RECIPE_SECTIONS.find((s) => s.id === "exercise")!;
  return (
    <section className="print-sec">
      <h2>Recipes &amp; Gentle Exercises</h2>
      {menu && (
        <div className="print-block">
          <h3>Today's Menu · {ctLongDate(new Date(at))}</h3>
          <p className="print-lead">{meals.intro}</p>
          {today.map((m) => (
            <div key={m.title} className="print-card">
              <p className="print-card-k">{m.title === "Lunch & Dinner" ? "Today's Lunch/Dinner" : m.title === "Snacks" ? "Today's Snack" : "Today's Breakfast"}</p>
              <p><strong>{m.item.name}.</strong> {m.item.prep}</p>
            </div>
          ))}
        </div>
      )}
      {all && (
        <div className="print-block">
          <h3>All 24 Heart-Healthy &amp; Low-Glycemic Recipes</h3>
          <p className="print-lead">{meals.intro}</p>
          {MEALS.map((g) => (
            <div key={g.title} className="print-group">
              <h4>{g.title}</h4>
              {g.items.map((it) => (
                <div key={it.name} className="print-card">
                  <p><strong>{it.name}.</strong> {it.prep}</p>
                </div>
              ))}
            </div>
          ))}
          <ul className="print-tips">{MEAL_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
          <p className="print-note">{meals.note}</p>
        </div>
      )}
      {exercise && (
        <div className="print-block">
          <h3>{ex.title}</h3>
          <p className="print-lead">{ex.intro}</p>
          <ul className="print-tips">{EXERCISE_BASICS.map((t) => <li key={t}>{t}</li>)}</ul>
          {EXERCISES.map((x) => (
            <div key={x.name} className="print-card">
              <p><strong>{x.name}.</strong> {x.how} <em>{x.reps}.</em>{x.tip ? ` ${x.tip}` : ""}</p>
            </div>
          ))}
          <p className="print-note">{ex.note}</p>
        </div>
      )}
    </section>
  );
}

function CheckSection({ blank, signed, range }: { blank: boolean; signed: PrintData["signatures"]; range: string }) {
  return (
    <section className="print-sec">
      <h2>Care Checklist</h2>
      {blank && (
        <div className="print-block">
          <p className="print-lead">Blank printable checklist · {CHECKLIST_SECTIONS.length} sections, {CHECKLIST_TOTAL} items. Caregiver: ______________  Date: ______________  Shift: ______________</p>
          {CHECKLIST_SECTIONS.map((s) => (
            <div key={s.id} className="print-group">
              <h3>{s.title}</h3>
              <ul className="print-checks">
                {s.items.map((it) => <li key={it}><span className="box" aria-hidden>☐</span> {it}</li>)}
              </ul>
            </div>
          ))}
          {CARE_NOTES.map((n) => <p key={n} className="print-note">{n}</p>)}
        </div>
      )}
      {signed && (
        <div className="print-block">
          <h3>Recent signed checklists{range !== "all" ? ` · ${RANGE_PHRASE[range]}` : ""}</h3>
          {!signed.length ? <p>No signed checklists in this date range.</p> : (
            <table className="print-table">
              <thead><tr><th>When</th><th>Caregiver</th><th>Shift date</th><th>Hours</th><th>Done</th></tr></thead>
              <tbody>{signed.map((s, i) => (
                <tr key={s.at + s.caregiver + i}>
                  <td>{stamp(s.at)}</td><td>{s.caregiver} ({s.initials})</td>
                  <td>{s.shift_date || "—"}</td>
                  <td>{s.start_time && s.end_time ? `${s.start_time}–${s.end_time}` : "—"}</td>
                  <td>{s.done}/{s.total}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

function NotesSection({ notes, handoffs, range }: { notes: PrintData["notes"]; handoffs: PrintData["handoffs"]; range: string }) {
  const has = notes.some((n) => n.body || n.log.length) || handoffs.length;
  return (
    <section className="print-sec">
      <h2>Shift Notes, Updates &amp; Handoffs</h2>
      <p className="print-lead">From {RANGE_PHRASE[range]}.</p>
      {!has ? <p>No shift notes, updates or handoffs in this date range.</p> : (
        <>
          {notes.filter((n) => n.body || n.log.length).map((n) => (
            <div key={n.caregiver} className="print-card">
              <h3>{n.caregiver}{n.role === "admin" ? " · admin" : ""}</h3>
              {n.body ? <><p className="print-card-k">Saved update{n.updated_at ? ` · ${stamp(n.updated_at)}` : ""}</p><p className="print-notes">{n.body}</p></> : <p>No saved shift update.</p>}
              {n.log.length > 0 && (
                <><p className="print-card-k">Quick updates</p>
                <ul>{n.log.map((l, i) => <li key={l.at + i}><span className="print-when">{stamp(l.at)}</span> — {l.text}</li>)}</ul></>
              )}
            </div>
          ))}
          {handoffs.length > 0 && (
            <div className="print-block">
              <h3>Clock-out handoffs</h3>
              {handoffs.map((h, i) => (
                <div key={h.at + h.from + i} className="print-card">
                  <p className="print-card-k">{h.from} → {h.to || "next caregiver"} · {stamp(h.at)}{h.auto ? " · scheduled" : ""}</p>
                  <p className="print-notes">{h.notes.trim() || "(No shift notes were saved.)"}</p>
                  {h.quick && <p><strong>Quick updates:</strong> {h.quick}</p>}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function MedSection({ meds, range }: { meds: PrintData["meds"]; range: string }) {
  const lz = meds?.lorazepam; const rot = meds?.rotation;
  return (
    <section className="print-sec">
      <h2>Med List / Next Due Times &amp; Recent Doses</h2>
      <p className="print-lead">Lorazepam every 8 hours. Morphine and Hydrocodone alternate every 4 hours. Give only as prescribed by the hospice/care team. Times are America/Chicago.</p>
      <div className="print-card">
        <h3>Lorazepam · every 8 hours</h3>
        {lz?.last ? <p>Last: Lorazepam at {stamp(lz.last.at)}{lz.last.by ? ` by ${lz.last.by}` : ""}{srcNote(lz.last.source)}.</p> : <p>No Lorazepam dose has been logged yet.</p>}
        {lz?.due && <p><strong>Next: Lorazepam due {stamp(lz.due)}.</strong></p>}
      </div>
      <div className="print-card">
        <h3>Morphine &amp; Hydrocodone · 4-hour rotation</h3>
        {rot?.last ? <p>Last: {LABELS[rot.last.med] || rot.last.med} at {stamp(rot.last.at)}{rot.last.by ? ` by ${rot.last.by}` : ""}{srcNote(rot.last.source)}.</p> : <p>No Morphine or Hydrocodone dose has been logged yet.</p>}
        {rot?.due && rot.next_med && <p><strong>Next: {LABELS[rot.next_med] || rot.next_med} due {stamp(rot.due)}.</strong></p>}
      </div>
      <h3>Recent doses · {RANGE_PHRASE[range]}</h3>
      {!meds?.log?.length ? <p>No doses in this date range.</p> : (
        <table className="print-table">
          <thead><tr><th>When</th><th>Medicine</th><th>By</th><th>Source</th></tr></thead>
          <tbody>{meds.log.map((l, i) => (
            <tr key={l.at + l.med + i}>
              <td>{stamp(l.at)}</td><td>{LABELS[l.med] || l.med}</td>
              <td>{l.by || "—"}</td><td>{l.source === "note" ? "Shift notes" : "Med Alarms"}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <p className="print-note">Give medicines only as prescribed by Aunt Jodi's hospice/care team. This list keeps track of times. It doesn't decide doses.</p>
    </section>
  );
}

function ForumSection({ topics, at }: { topics: PrintData["forum"]; at: string }) {
  const today = useMemo(() => FORUM_ITEMS[localDay(new Date(at)) % FORUM_ITEMS.length], [at]);
  return (
    <section className="print-sec">
      <h2>Forum Topics</h2>
      <div className="print-block">
        <h3>Daily inspiration · {ctLongDate(new Date(at))}</h3>
        <div className="print-card">
          <p className="print-card-k">Today · {today.type}</p>
          <p>“{today.text}”{today.ref ? ` — ${today.ref}` : ""}</p>
        </div>
        <h4>All daily inspiration</h4>
        {FORUM_ITEMS.map((it, i) => (
          <p key={i} className="print-inspire"><strong>{it.type}.</strong> “{it.text}”{it.ref ? ` — ${it.ref}` : ""}</p>
        ))}
      </div>
      <div className="print-block">
        <h3>Team topics</h3>
        {!topics.length ? <p>No team topics yet.</p> : topics.map((t) => (
          <div key={t.slug} className="print-group">
            <h4>{t.title}{t.pinned ? " · pinned" : ""}</h4>
            {t.description && <p className="print-lead">{t.description}</p>}
            {!t.posts.length ? <p>No posts yet.</p> : t.posts.map((p, i) => (
              <div key={p.at + p.author + i} className="print-card">
                <p className="print-card-k">{p.author} · {stamp(p.at)}{p.pinned ? " · pinned" : ""}</p>
                <p className="print-notes">{p.body}</p>
                {p.replies?.map((r, j) => (
                  <p key={r.at + j} className="print-reply"><strong>{r.author}</strong> · {stamp(r.at)} — {r.body}</p>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function TrainingPrintSection({ people }: { people: NonNullable<PrintData["training"]> }) {
  const mods = [
    { id: "cpr", name: "Adult First Aid, CPR, and AED" },
    { id: "fire", name: "Home Fire Safety and Evacuation" },
  ];
  return (
    <section className="print-sec">
      <h2>Training &amp; Quiz Passes</h2>
      <p className="print-lead">Required quizzes. Pass with 80%. Completion times are America/Chicago.</p>
      {!people.length ? <p>No training records yet.</p> : (
        <table className="print-table">
          <thead><tr><th>Caregiver</th>{mods.map((m) => <th key={m.id}>{m.name}</th>)}</tr></thead>
          <tbody>{people.map((p) => (
            <tr key={p.name}>
              <td>{p.name}{p.role === "admin" ? " · admin" : ""}</td>
              {mods.map((m) => {
                const row = (p.modules || []).find((x) => x.id === m.id);
                if (row?.passed) return <td key={m.id}>Passed {row.score}%{row.passed_at ? ` · ${stamp(row.passed_at)}` : ""}</td>;
                if (row?.score != null) return <td key={m.id}>Last {row.score}% · not yet passed</td>;
                return <td key={m.id}>Pending</td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}

function ChecklistsPrintSection({ items }: { items: NonNullable<PrintData["checklists"]> }) {
  return (
    <section className="print-sec">
      <h2>Completed Checklists</h2>
      <p className="print-lead">Signed during a shift, or snapshotted automatically at clock-out. Times are America/Chicago.</p>
      {!items.length ? <p>No completed checklists yet.</p> : (
        <table className="print-table">
          <thead><tr><th>When</th><th>Caregiver</th><th>Tasks</th><th>Status</th><th>Shift</th></tr></thead>
          <tbody>{items.map((x, i) => (
            <tr key={x.at + x.caregiver + i}>
              <td>{stamp(x.at)}</td>
              <td>{x.caregiver}{x.initials ? ` (${x.initials})` : ""}</td>
              <td>{x.done}/{x.total || 39}</td>
              <td>{x.signed ? "Signed" : "Saved at clock-out"}</td>
              <td>{x.start_time && x.end_time ? `${x.start_time}–${x.end_time}` : (x.shift_date || "—")}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}

const PW_LABEL: Record<string, string> = {
  wick_change: "Wick change",
  canister_clean: "Empty & wash canister and tubing",
  canister_replace: "Replace canister and tubing",
  base_wipe: "Clean the base unit and cord",
};

function PureWickPrintSection({ items }: { items: NonNullable<PrintData["purewick"]> }) {
  return (
    <section className="print-sec">
      <h2>PureWick Care Log</h2>
      <p className="print-lead">Shared care log for the PureWick system. Times are America/Chicago.</p>
      {!items.length ? <p>No PureWick care has been logged yet.</p> : (
        <table className="print-table">
          <thead><tr><th>When</th><th>Task</th><th>Caregiver</th><th>Next due</th><th>Note</th></tr></thead>
          <tbody>{items.map((x) => (
            <tr key={x.at + x.task + x.caregiver}>
              <td>{stamp(x.at)}</td>
              <td>{PW_LABEL[x.task] || x.task}</td>
              <td>{x.caregiver}</td>
              <td>{x.next_due ? stamp(x.next_due) : "—"}</td>
              <td>{x.note || "—"}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}
