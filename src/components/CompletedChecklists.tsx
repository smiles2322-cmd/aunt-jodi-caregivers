import { useEffect, useState } from "react";
import { CHECKLIST_SECTIONS, CHECKLIST_TOTAL } from "../data";
import { ctLongDate, fmtTimeZ } from "../tz";

const key = (sec: string, i: number) => `${sec}|${i}`;
const stamp = (iso?: string | null) => (iso ? `${ctLongDate(new Date(iso))} · ${fmtTimeZ(iso)}` : "");

export type ShiftChecklist = {
  id: string; caregiver: string; at: string; source: "sign" | "clock_out"; signed: boolean;
  done: number; total: number; checked: string[]; initials: string; signature_img: string;
  shift_date: string; start_time: string; end_time: string; in_at: string | null; out_at: string | null;
};

/** Jodi-only: signed and end-of-shift checklists, newest first. Polls so a just-ended shift shows up right away. */
export default function CompletedChecklists() {
  const [items, setItems] = useState<ShiftChecklist[]>([]);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  async function load() {
    try {
      const r = await fetch("/api/admin/checklists", { credentials: "same-origin", cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 || r.status === 403) { setErr("Only Jodi can see completed checklists."); return; }
      if (!r.ok) throw new Error(d.error || `error ${r.status}`);
      setItems((d.items || []) as ShiftChecklist[]); setErr("");
    } catch { setErr("Couldn't load completed checklists right now."); }
  }
  useEffect(() => {
    load();
    const tick = () => { if (document.visibilityState === "visible") load(); };
    const t = setInterval(tick, 10 * 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("ajc-live", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); window.removeEventListener("focus", tick); window.removeEventListener("ajc-live", tick); };
  }, []);

  const recent = items.filter((x) => Date.now() - new Date(x.at).getTime() < 24 * 3600e3);

  return (
    <section className="card completed-checklists" data-completed-checklists>
      <div className="card-head">
        <h3>Completed Checklists</h3>
        <span className="chip soft">{items.length ? items.length : "Admin"}</span>
      </div>
      <p className="muted small">Signed checklists appear here right away. At the end of a shift, any checks saved for that shift are snapshotted automatically (America/Chicago times).</p>
      {recent.length > 0 && (
        <ul className="pass-notices" aria-live="polite">
          {recent.slice(0, 4).map((x) => (
            <li key={x.id} className="pass-notice">
              <strong>{x.caregiver}</strong> {x.signed ? "signed" : "ended a shift with"} the checklist at {stamp(x.at)} — {x.done}/{x.total || CHECKLIST_TOTAL} tasks.
            </li>
          ))}
        </ul>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      {!items.length && !err && <p className="small muted">No completed checklists yet.</p>}
      <ul className="clist-list">
        {items.map((x) => {
          const expanded = open === x.id;
          return (
            <li key={x.id} className={"clist-item" + (expanded ? " open" : "")}>
              <button type="button" className="clist-head" onClick={() => setOpen(expanded ? null : x.id)} aria-expanded={expanded}>
                <span>
                  <strong>{x.caregiver}</strong>
                  {x.signed ? <span className="chip ok">Signed{x.initials ? ` · ${x.initials}` : ""}</span> : <span className="chip soft">Saved at clock-out</span>}
                  <br />
                  <span className="small muted">{stamp(x.at)}{x.start_time && x.end_time ? ` · shift ${x.start_time}–${x.end_time}` : ""} · {x.done}/{x.total || CHECKLIST_TOTAL} tasks</span>
                </span>
              </button>
              {expanded && <ChecklistBody item={x} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ChecklistBody({ item }: { item: ShiftChecklist }) {
  const keys = new Set(item.checked || []);
  return (
    <div className="clist-body">
      {CHECKLIST_SECTIONS.map((sec) => (
        <div key={sec.id} className="clist-sec">
          <p className="eyebrow">{sec.title}</p>
          <ul className="clist-items">
            {sec.items.map((t, i) => {
              const on = keys.has(key(sec.title, i));
              return <li key={t} className={on ? "on" : "off"}><span aria-hidden>{on ? "☑" : "☐"}</span> {t}</li>;
            })}
          </ul>
        </div>
      ))}
      {item.signed && (
        <div className="clist-sig">
          <p className="eyebrow">Signature{item.initials ? ` · ${item.initials}` : ""}</p>
          {item.signature_img
            ? <img src={item.signature_img} alt={`Signature of ${item.caregiver}`} className="clist-sig-img" />
            : <p className="small muted">Signed with initials {item.initials || "on file"} (no drawing was saved).</p>}
        </div>
      )}
    </div>
  );
}
