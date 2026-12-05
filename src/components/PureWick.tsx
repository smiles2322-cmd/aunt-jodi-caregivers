import { useEffect, useState } from "react";
import { useStore, errText } from "../store";
import Unlock from "./Unlock";
import { ILock } from "./Icons";
import { ctHM, ctLongDate, ctYMD, ctZone, fmtTimeZ, TZ } from "../tz";
import { WICK_GUIDE, WICK_SAFETY, WICK_SOURCES, WICK_TASKS, WICK_TASK_MAP, chicagoStamp, wickCountdown, wickStatus, type WickTaskId } from "../purewick";

type Last = { id: string; task: WickTaskId; caregiver: string; at: string; next_due: string; note: string };
type State = { at: string; latest: Partial<Record<WickTaskId, Last>>; logs: Last[] };

const stamp = (iso: string) => `${ctLongDate(new Date(iso))} · ${fmtTimeZ(iso)}`;

export default function PureWick() {
  const s = useStore();
  const locked = !s.server || s.server.me.must_change;
  return (
    <div className="stack wick-page">
      {locked ? (
        <section className="card">
          <div className="card-head"><h3>PureWick care log</h3><span className="chip soft"><ILock width={13} height={13} /> Locked</span></div>
          <p className="muted">Unlock with your PIN to see when the PureWick was last cared for, log a change, and leave a note for the next caregiver. The cleaning guide below stays open for everyone.</p>
          {!s.server && <Unlock compact />}
        </section>
      ) : <WickBoard />}
      <WickGuide />
    </div>
  );
}

function WickBoard() {
  const me = useStore().server!.me.name;
  const [data, setData] = useState<State | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<WickTaskId | null>(null);

  async function load() {
    try {
      const r = await fetch("/api/purewick", { credentials: "same-origin", cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { setErr("Unlock to see the shared PureWick log."); return; }
      if (!r.ok) throw new Error(d.error || `error ${r.status}`);
      setData(d as State); setErr("");
    } catch (e) { setErr(errText(e)); }
  }
  useEffect(() => {
    load();
    const tick = () => { if (document.visibilityState === "visible") load(); };
    const t = setInterval(tick, 30 * 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("ajc-live", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); window.removeEventListener("focus", tick); window.removeEventListener("ajc-live", tick); };
  }, []);

  return (
    <>
      <section className="card wick-dash" data-purewick-dash>
        <div className="card-head"><h3>PureWick status</h3><span className="chip soft">Shared</span></div>
        <p className="muted small">The whole care team sees this. Times are America/Chicago ({ctZone()}). Log each care so the next person knows when it was done and when it is due again.</p>
        {err && <p className="error" role="alert">{err}</p>}
        <div className="wick-tasks">
          {WICK_TASKS.map((task) => {
            const last = data?.latest?.[task.id] || null;
            const st = wickStatus(task, last?.at || null);
            return (
              <article key={task.id} className={"wick-task" + (st.kind === "overdue" ? " overdue" : st.kind === "soon" ? " soon" : "")} data-wick-task={task.id}>
                <div className="wick-task-head">
                  <h4>{task.name}</h4>
                  <span className={"chip " + (st.kind === "ok" ? "ok" : st.kind === "overdue" ? "warn" : "soft")}>{st.label}</span>
                </div>
                <p className="small muted">{task.every}</p>
                {last ? (
                  <>
                    <p><span className="eyebrow">Last cared for</span><br />{last.caregiver} · {stamp(last.at)}{last.note ? ` · “${last.note}”` : ""}</p>
                    <p><span className="eyebrow">Next due</span><br />{stamp(last.next_due)}{st.due ? ` · ${wickCountdown(st.due)}` : ""}{task.id === "wick_change" ? " (replace by 12 hours)" : ""}</p>
                  </>
                ) : <p className="small muted">No one has logged this yet. Log the last time it was cared for so the next due time can be tracked.</p>}
                <button type="button" className="btn primary" onClick={() => setOpen(task.id)}>Log now</button>
              </article>
            );
          })}
        </div>
      </section>
      <section className="card" data-purewick-log>
        <div className="card-head"><h3>Recent PureWick care</h3><span className="chip soft">{data?.logs.length || 0}</span></div>
        <p className="muted small">Outgoing and incoming caregivers can read this at a glance.</p>
        {!data?.logs.length && <p className="small muted">Nothing logged yet.</p>}
        <ul className="wick-log">
          {(data?.logs || []).map((l) => (
            <li key={l.id}>
              <strong>{WICK_TASK_MAP[l.task]?.name || l.task}</strong>
              <span className="small muted"> · {l.caregiver} · {stamp(l.at)}</span>
              {l.note ? <div className="small">“{l.note}”</div> : null}
            </li>
          ))}
        </ul>
      </section>
      {open && <LogSheet task={open} me={me} onClose={() => setOpen(null)} onSaved={(d) => { setData(d); setOpen(null); }} />}
    </>
  );
}

function LogSheet({ task, me, onClose, onSaved }: { task: WickTaskId; me: string; onClose: () => void; onSaved: (d: State) => void }) {
  const info = WICK_TASK_MAP[task];
  const [note, setNote] = useState("");
  const [useCustom, setUseCustom] = useState(false);
  const [ymd, setYmd] = useState(ctYMD());
  const [hm, setHm] = useState(ctHM());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save() {
    setErr(""); setBusy(true);
    try {
      const body: { task: string; note: string; at?: string } = { task, note: note.trim() };
      if (useCustom) {
        const at = chicagoStamp(ymd, hm);
        if (!at) throw new Error("bad_input");
        body.at = at;
      }
      const r = await fetch("/api/purewick", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-AJC": "1" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `error ${r.status}`);
      onSaved(d as State);
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  }
  return (
    <div className="sheet-wrap" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Log ${info.name}`}>
      <div className="sheet wick-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="card-head"><h3>Log: {info.name}</h3><button type="button" className="link" onClick={onClose}>Close</button></div>
        <p className="small muted">{info.hint} Logged as {me}. Times are {TZ.replace("_", " ")} ({ctZone()}).</p>
        <label className="small">Optional note
          <input value={note} maxLength={300} placeholder='e.g. "Skin clear, 400 mL"' onChange={(e) => setNote(e.target.value)} />
        </label>
        <label className="small check-row"><input type="checkbox" checked={useCustom} onChange={() => setUseCustom(!useCustom)} /> Log a time in the past (Chicago time)</label>
        {useCustom && (
          <div className="wick-when">
            <label className="small">Date<input type="date" value={ymd} onChange={(e) => setYmd(e.target.value)} /></label>
            <label className="small">Time<input type="time" value={hm} onChange={(e) => setHm(e.target.value)} /></label>
          </div>
        )}
        {err && <p className="error" role="alert">{err}</p>}
        <button type="button" className="btn primary big" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save to the shared log"}</button>
      </div>
    </div>
  );
}

function WickGuide() {
  const [open, setOpen] = useState<string | null>("safety");
  return (
    <section className="card wick-guide" data-purewick-guide>
      <div className="card-head"><h3>How to clean and maintain the PureWick</h3></div>
      <p className="muted small">This guide is from official BD PureWick at Home and Instructions for Use information. It is here for every caregiver, even before they unlock. If hospice orders differ, follow those orders.</p>
      <div className="wick-safety" role="note">
        <p className="eyebrow">Safety and skin check</p>
        <ul>{WICK_SAFETY.map((s) => <li key={s}>{s}</li>)}</ul>
      </div>
      {WICK_GUIDE.map((g) => {
        const on = open === g.id;
        return (
          <div key={g.id} className="wick-howto">
            <button type="button" className="wick-howto-h" aria-expanded={on} onClick={() => setOpen(on ? null : g.id)}>
              <strong>{g.title}</strong>
              <span className="small muted">{on ? "Hide steps" : "Show steps"}</span>
            </button>
            {on && (
              <div className="wick-howto-b">
                <ol>{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                <p className="small muted">Source: {g.source}</p>
              </div>
            )}
          </div>
        );
      })}
      <p className="small muted wick-src">Official sources: {WICK_SOURCES.map((s, i) => <span key={s.href}>{i ? " · " : ""}<a href={s.href} target="_blank" rel="noopener noreferrer">{s.name}</a></span>)}. This in-app guide is a care-team aid, not a substitute for the printed Instructions for Use that come with the device.</p>
    </section>
  );
}
