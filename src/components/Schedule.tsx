import { useEffect, useState } from "react";
import { ct, ctYMD } from "../tz";
import { api, errText, refresh, useStore, type Shift } from "../store";
import { DAYS, nextLine, time12 } from "../clockout";

const ORDER = (today: number) => Array.from({ length: 7 }, (_, i) => (today + i) % 7);

/** Weekly work schedule. Unlocked caregivers can view it; only Jodi (admin) can add or remove shifts.
 *  The server uses it to work out who is next in line for the clock-out text. */
export default function Schedule() {
  const s = useStore();
  const srv = s.server!;
  const admin = srv.me.role === "admin";
  const [rows, setRows] = useState<Shift[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ weekday: ct().dow, start: "08:00", end: "16:00", label: "", caregiver: "" });
  const [busy, setBusy] = useState(false);
  const names = (s.status?.caregivers || []).map((c) => c.name);

  async function load() {
    try { setRows(await api<Shift[]>("schedule")); setErr(""); } catch (e) { setErr(errText(e)); }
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


  async function add() {
    if (!f.caregiver) return setErr("Pick a caregiver.");
    setBusy(true);
    try { await api("schedule-add", f); await load(); await refresh(); setErr(""); setF({ ...f, label: "" }); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  }
  async function del(id: string) {
    if (!confirm("Remove this shift from the schedule?")) return;
    try { await api("schedule-delete", { id }); await load(); await refresh(); } catch (e) { setErr(errText(e)); }
  }

  const today = ct().dow;
  const n = srv.next_up;
  return (
    <section className="card schedule">
      <div className="card-head"><h3>Work schedule</h3><span className="chip soft">{rows ? rows.length : "…"} shifts</span></div>
      {(() => {
        const start = (rows || []).map((r) => r.effective_from).filter((d): d is string => !!d).sort()[0];
        return start && start > ctYMD() ? (
          <p className="small sched-start" role="status">The new weekly shifts start Monday, December 7, 2026 at 6:00 AM CT. Until then, only the previous app schedule applies — Sharon's Wednesday 2–6 PM Mid Shift. There are no Saturday or Sunday auto clock-ins this weekend.</p>
        ) : null;
      })()}
      <p className="small up-next">{n ? <><strong>Up next after you:</strong> {nextLine(n)}{n.phone ? "" : " (no phone on file, so clock-out texts go to Jodi only)"}</>
        : "No one is scheduled after you yet, so clock-out texts go to Jodi only."}</p>
      <details className="sched-how small">
        <summary>How automatic clock in / out works</summary>
        <p>At each shift's start time the caregiver is clocked in automatically, and at the end time they're clocked out automatically. This runs on the server every minute, even when nobody has the app open.</p>
        <p>Clock In and Clock Out on Home still work any time, for starting or finishing early or late.</p>
        <p>At clock out (automatic or by hand) the app opens Messages already filled in to Jodi and whoever is up next. iPhone doesn't let a web app send a text by itself (that would need a paid texting service like Twilio), so the caregiver taps Send once.</p>
      </details>
      {rows && rows.length === 0 && <p className="small muted">{admin ? "No shifts yet. Add the team's regular weekly shifts below." : "Jodi hasn't added the weekly shifts yet."}</p>}
      {rows && rows.length > 0 && (
        <div className="sched-days">
          {ORDER(today).filter((d) => rows.some((r) => r.weekday === d)).map((d) => (
            <div key={d} className="sched-day">
              <p className="sched-dayname">{DAYS[d]}{d === today ? " · today" : ""}</p>
              {rows.filter((r) => r.weekday === d).map((r) => (
                <div key={r.id} className={"sched-row" + (r.caregiver === srv.me.name ? " me" : "")}>
                  <span className="sched-time">{time12(r.start)} – {time12(r.end)}</span>
                  <span className="sched-who">{r.caregiver}{r.label ? <span className="muted"> · {r.label}</span> : null}{r.effective_from && r.effective_from > ctYMD() ? <span className="chip soft">starts Dec 7</span> : null}</span>
                  {admin && <button className="link danger sched-del" onClick={() => del(r.id)} aria-label={`Remove ${r.caregiver} ${DAYS[d]} shift`}>Remove</button>}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      {admin && (open ? (
        <div className="sched-form">
          <div className="sched-grid">
            <label className="field"><span>Day</span>
              <select value={f.weekday} onChange={(e) => setF({ ...f, weekday: Number(e.target.value) })}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
            <label className="field"><span>Caregiver</span>
              <select value={f.caregiver} onChange={(e) => setF({ ...f, caregiver: e.target.value })}><option value="">Choose…</option>{names.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Start</span><input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label>
            <label className="field"><span>End</span><input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
          </div>
          <label className="field"><span>Shift name (optional)</span><input maxLength={40} placeholder="e.g. Morning, Evening, Overnight" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
          <div className="row-between">
            <button className="btn primary sched-add" disabled={busy} onClick={add}>Add shift</button>
            <button className="link" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      ) : <button className="btn secondary sched-open" onClick={() => setOpen(true)}>Edit schedule</button>)}
      {err && <p className="small error">{err}</p>}
    </section>
  );
}
