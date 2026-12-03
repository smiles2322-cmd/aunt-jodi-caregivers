import { useState } from "react";
import { useStore, act, fmtDay, fmtTime, errText, type Person } from "../store";
import { TRAINING } from "../data";
import { IUsers } from "./Icons";

function pinLabel(p: Person) {
  if (!p.has_pin) return { label: "No PIN set", cls: "", detail: "No PIN is saved for this person yet." };
  if (p.pin_temp) return { label: "Temp PIN (needs caregiver confirm)", cls: "soft", detail: "A temporary PIN is saved. They must choose their own PIN the first time they unlock." };
  return { label: "PIN confirmed", cls: "ok", detail: "✓ PIN saved and confirmed." };
}

export default function TeamPanel() {
  const s = useStore();
  const team = s.server?.team || [];
  return (
    <section className="card team" data-team-panel>
      <div className="card-head"><h3><IUsers width={20} height={20} /> Team (admin)</h3><span className="chip">{team.length}</span></div>
      <p className="muted small">Only you see this. Every caregiver's clock records, notes, signed checklists and training, plus PIN setup.</p>
      <p className="small muted pin-legend">PIN status: <span className="chip ok">PIN confirmed</span> saved by the caregiver · <span className="chip soft">Temp PIN (needs caregiver confirm)</span> waiting on them · <span className="chip">No PIN set</span></p>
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
  const [saved, setSaved] = useState(false);
  const on = p.clock.find((c) => !c.out_at);
  const passed = TRAINING.filter((m) => (p.training?.[m.id]?.quizScore ?? 0) >= 80).length;
  const st = pinLabel(p);
  async function setTemp() {
    setMsg(""); setSaved(false);
    try {
      await act("admin-pin", { target: p.name, pin });
      setPin("");
      setSaved(true);
      setMsg(`✓ PIN saved. Temporary PIN set for ${p.name}. Tell them in person; they will choose their own PIN when they unlock, and this will change to PIN confirmed.`);
    } catch (e) { setMsg(errText(e)); }
  }
  return (
    <div className={"member" + (open ? " open" : "")}>
      <button className="member-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="avatar lg">{p.name[0]}</span>
        <span className="member-name"><strong>{p.name}</strong>{p.role === "admin" ? " · admin" : ""}<br />
          <span className="small muted">{on ? `On shift since ${fmtTime(on.in_at)}` : "Off"} · {p.signatures.length} signed · training {passed}/{TRAINING.length}</span></span>
        <span className={"chip pin-chip " + st.cls}>{st.label}</span>
      </button>
      {open && (
        <div className="member-body">
          <p className={"small pin-detail" + (p.has_pin && !p.pin_temp ? " ok-text" : "")} role="status">{st.detail}</p>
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
          <ul className="mini">{TRAINING.map((m) => { const t = p.training?.[m.id]; return <li key={m.id}>{m.name}: {t?.quizScore != null ? `${t.quizScore}%${(t.quizScore ?? 0) >= 80 ? " · passed" : ""}` : `${t?.lessonsDone?.length || 0}/${m.lessons.length} lessons`}</li>; })}</ul>
          <Contact p={p} />
          {!isMe && (
            <div className="pin-admin">
              <p className="eyebrow">{p.has_pin ? (p.pin_temp ? "Replace temporary PIN" : "Reset PIN") : "Set a temporary PIN"}</p>
              <div className="pin-row">
                <input type="password" inputMode="numeric" pattern="[0-9]*" maxLength={6} placeholder="4–6 digits" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} aria-label={`Temporary PIN for ${p.name}`} />
                <button className="btn primary" disabled={pin.length < 4} onClick={setTemp}>Save PIN</button>
              </div>
              <p className="small muted">They must pick their own PIN the first time they unlock. Resetting signs them out everywhere.</p>
            </div>
          )}
          {msg && <p className={"small" + (saved ? " ok-text" : "")} role="status">{msg}</p>}
        </div>
      )}
    </div>
  );
}

const CARRIERS: [string, string][] = [["none", "Not set"], ["verizon", "Verizon"], ["tmobile", "T-Mobile"], ["mint", "Mint Mobile"], ["metro", "Metro by T-Mobile"],
  ["uscellular", "US Cellular"], ["boost", "Boost Mobile"], ["cricket", "Cricket"], ["googlefi", "Google Fi"], ["att_unsupported", "AT&T (no email-to-text)"]];
/** Jodi only: where automatic shift handoffs are emailed / texted (email-to-SMS gateway) for this person. */
function Contact({ p }: { p: Person }) {
  const [email, setEmail] = useState(p.email || ""); const [carrier, setCarrier] = useState(p.sms_carrier || "none");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true); setMsg("");
    try { const r = await act("admin-contact", { target: p.name, email, carrier });
      setMsg(`✓ Saved. Automatic handoffs go to ${p.name} by ${[r.email ? "email" : "", r.sms_gateway ? "text (email-to-SMS)" : ""].filter(Boolean).join(" and ") || "the app and lock-screen alerts only"}.`); }
    catch (e) { setMsg(errText(e)); } finally { setBusy(false); }
  }
  return (
    <div className="contact-admin">
      <p className="eyebrow">Automatic handoff delivery</p>
      <p className="small">Mobile: {p.phone || <span className="muted">none on file</span>} · Lock-screen alerts: {p.push_devices ? `on (${p.push_devices} device${p.push_devices > 1 ? "s" : ""})` : "not turned on yet"}</p>
      <label className="small">Email<input type="email" autoComplete="off" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="small">Mobile carrier (for text by email)<select value={carrier} onChange={(e) => setCarrier(e.target.value)}>{CARRIERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      {carrier === "att_unsupported" && <p className="small muted">AT&T ended email-to-text in 2025. Use email and lock-screen alerts for this person.</p>}
      {carrier === "verizon" && <p className="small muted">Verizon is retiring email-to-text by March 31, 2027. Add an email too.</p>}
      <button className="btn secondary contact-save" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save contact"}</button>
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  );
}
