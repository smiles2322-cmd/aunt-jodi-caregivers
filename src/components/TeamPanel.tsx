import { useState } from "react";
import { useStore, act, fmtDay, fmtTime, errText, autoLabel, ctInputValue, type Person, type ClockRec } from "../store";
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
  const hours = s.server?.max_shift_hours ?? 12;
  const [hrs, setHrs] = useState(String(hours));
  const [hMsg, setHMsg] = useState("");
  const legacy = (s.server?.on_now || []).filter((c) => c.legacy_open);
  async function saveHours() {
    setHMsg("");
    try {
      await act("admin-max-shift", { hours: Number(hrs) });
      setHMsg(`✓ Auto clock-out after ${hrs} hours is saved.`);
    } catch (e) { setHMsg(errText(e)); }
  }
  return (
    <section className="card team" data-team-panel>
      <div className="card-head"><h3><IUsers width={20} height={20} /> Team (admin)</h3><span className="chip">{team.length}</span></div>
      <p className="muted small">Only you see this. Every caregiver's clock records, notes, signed checklists and training, plus PIN setup.</p>
      {legacy.length > 0 && (
        <p className="small legacy-banner" role="status">These clock-ins started before automatic clock-out was added, so the app will not close them on its own: {legacy.map((c) => c.name).join(", ")}. Open their name below and clock them out at the time they actually left (Central). Their shift update will then be shared as usual.</p>
      )}
      <div className="max-shift-admin">
        <p className="eyebrow">Auto clock-out after</p>
        <p className="small muted">If someone stays clocked in longer than this (and they are not one of the older open records above), the app clocks them out automatically and shares a handoff. You can set 4 to 24 hours.</p>
        <div className="pin-row">
          <label className="small">Hours <input type="number" min={4} max={24} value={hrs} onChange={(e) => setHrs(e.target.value)} aria-label="Maximum shift hours" /></label>
          <button className="btn secondary" disabled={Number(hrs) < 4 || Number(hrs) > 24 || Number(hrs) === hours} onClick={saveHours}>Save</button>
        </div>
        {hMsg && <p className="small ok-text" role="status">{hMsg}</p>}
      </div>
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
          {on?.legacy_open && <p className="small legacy-banner">This clock-in started before automatic clock-out was added. It stays open until you clock {p.name} out below, or they clock out themselves.</p>}
          {on && <AdminClockOut name={p.name} rec={on} />}
          <p className="eyebrow">Clock records</p>
          {p.clock.length ? <ul className="mini">{p.clock.slice(0, 8).map((c) => (
            <li key={c.id}>
              <div className="clock-line">{fmtDay(c.in_at)} · in {fmtTime(c.in_at)}{c.out_at ? ` · out ${fmtTime(c.out_at)}` : " · still on"}{autoLabel(c) ? <span className="chip auto">{autoLabel(c)}</span> : (c.via === "geo" ? <span className="chip auto">Auto</span> : null)}{c.out_edit_note ? <span className="small muted"> · {c.out_edit_note}</span> : null}</div>
              {c.out_at ? <EditOut rec={c} /> : null}
            </li>
          ))}</ul> : <p className="small muted">None yet.</p>}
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

function AdminClockOut({ name, rec }: { name: string; rec: ClockRec }) {
  const [out, setOut] = useState(ctInputValue());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    if (!confirm(`Clock out ${name} at this Central time? Their shift update will be shared with you and the incoming caregiver.`)) return;
    setBusy(true); setMsg("");
    try { await act("admin-clock-out", { target: name, out_local: out }); setMsg(`✓ ${name} was clocked out.`); }
    catch (e) { setMsg(errText(e)); } finally { setBusy(false); }
  }
  return (
    <div className="clock-admin">
      <p className="eyebrow">Clock {name} out</p>
      <p className="small muted">Choose the time they actually left, in Central Time. This does not change anyone else's records.</p>
      <div className="pin-row">
        <label className="small">Clock-out time (Central)<input type="datetime-local" value={out} onChange={(e) => setOut(e.target.value)} /></label>
        <button className="btn primary" disabled={busy} onClick={go}>{busy ? "Saving…" : "Clock out"}</button>
      </div>
      {rec.planned_out_at && <p className="small muted">A planned auto clock-out is already set for {fmtDay(rec.planned_out_at)} {fmtTime(rec.planned_out_at)} CT.</p>}
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  );
}

function EditOut({ rec }: { rec: ClockRec }) {
  const [out, setOut] = useState(ctInputValue(rec.out_at || undefined));
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  async function go() {
    setMsg("");
    try { await act("admin-edit-clock-out", { id: rec.id, out_local: out }); setMsg("✓ Out time updated. The change is noted on this record."); setOpen(false); }
    catch (e) { setMsg(errText(e)); }
  }
  if (!open) return <button className="btn secondary" onClick={() => setOpen(true)}>Edit out time</button>;
  return (
    <div className="edit-out">
      <div className="pin-row">
        <label className="small">New out time (Central)<input type="datetime-local" value={out} onChange={(e) => setOut(e.target.value)} /></label>
        <button className="btn primary" onClick={go}>Save time</button>
        <button className="btn secondary" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      {msg && <p className="small" role="status">{msg}</p>}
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
