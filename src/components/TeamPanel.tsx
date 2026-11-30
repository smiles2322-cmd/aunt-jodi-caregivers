import { useState } from "react";
import { useStore, act, fmtDay, fmtTime, errText, type Person } from "../store";
import { TRAINING } from "../data";
import { IUsers } from "./Icons";

export default function TeamPanel() {
  const s = useStore();
  const team = s.server?.team || [];
  return (
    <section className="card team">
      <div className="card-head"><h3><IUsers width={20} height={20} /> Team (admin)</h3><span className="chip">{team.length}</span></div>
      <p className="muted small">Only you see this. Every caregiver's clock records, notes, signed checklists and training, plus PIN setup.</p>
      {team.map((p) => <Member key={p.name} p={p} />)}
    </section>
  );
}

function Member({ p }: { p: Person }) {
  const s = useStore();
  const isMe = p.name === s.server?.me.name;
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState("");
  const on = p.clock.find((c) => !c.out_at);
  const passed = TRAINING.filter((m) => (p.training[m.id]?.quizScore ?? 0) >= 80).length;
  async function setTemp() {
    setMsg("");
    try { await act("admin-pin", { target: p.name, pin }); setPin(""); setMsg(`Temporary PIN set. Tell ${p.name} in person; they'll choose their own PIN when they unlock.`); }
    catch (e) { setMsg(errText(e)); }
  }
  return (
    <div className={"member" + (open ? " open" : "")}>
      <button className="member-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="avatar lg">{p.name[0]}</span>
        <span className="member-name"><strong>{p.name}</strong>{p.role === "admin" ? " · admin" : ""}<br />
          <span className="small muted">{on ? `On shift since ${fmtTime(on.in_at)}` : "Off"} · {p.signatures.length} signed · training {passed}/{TRAINING.length}</span></span>
        <span className={"chip " + (p.has_pin ? (p.pin_temp ? "soft" : "ok") : "")}>{p.has_pin ? (p.pin_temp ? "Temp PIN" : "PIN set") : "No PIN"}</span>
      </button>
      {open && (
        <div className="member-body">
          <p className="eyebrow">Clock records</p>
          {p.clock.length ? <ul className="mini">{p.clock.slice(0, 8).map((c) => <li key={c.id}>{fmtDay(c.in_at)} · in {fmtTime(c.in_at)}{c.out_at ? ` · out ${fmtTime(c.out_at)}` : " · still on"}{c.via === "geo" ? " · auto" : ""}</li>)}</ul> : <p className="small muted">None yet.</p>}
          <p className="eyebrow">Shift notes</p>
          <p className="small notes-view">{p.notes || <span className="muted">No notes.</span>}</p>
          {p.log.length > 0 && <ul className="mini">{p.log.slice(0, 6).map((l, i) => <li key={i}>{fmtDay(l.at)} {fmtTime(l.at)} · {l.text}</li>)}</ul>}
          <p className="eyebrow">Signed checklists</p>
          {p.signatures.length ? (
            <ul className="sig-history">{p.signatures.slice(0, 6).map((r) => (
              <li key={r.id}><div><strong>{r.initials}</strong> <span className="small muted">· {fmtDay(r.at)} {fmtTime(r.at)}{r.start_time ? ` · ${r.start_time}–${r.end_time}` : ""} · {r.done}/{r.total}</span></div>{r.signature_img && <img src={r.signature_img} alt="" />}</li>
            ))}</ul>
          ) : <p className="small muted">None yet.</p>}
          <p className="eyebrow">Training</p>
          <ul className="mini">{TRAINING.map((m) => { const t = p.training[m.id]; return <li key={m.id}>{m.name}: {t?.quizScore != null ? `${t.quizScore}%${(t.quizScore ?? 0) >= 80 ? " · passed" : ""}` : `${t?.lessonsDone?.length || 0}/${m.lessons.length} lessons`}</li>; })}</ul>
          {!isMe && (
            <div className="pin-admin">
              <p className="eyebrow">{p.has_pin ? "Reset PIN" : "Set a temporary PIN"}</p>
              <div className="pin-row">
                <input type="password" inputMode="numeric" pattern="[0-9]*" maxLength={6} placeholder="4–6 digits" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
                <button className="btn primary" disabled={pin.length < 4} onClick={setTemp}>Save</button>
              </div>
              <p className="small muted">They must pick their own PIN the first time they unlock. Resetting signs them out everywhere.</p>
            </div>
          )}
          {msg && <p className="small">{msg}</p>}
        </div>
      )}
    </div>
  );
}
