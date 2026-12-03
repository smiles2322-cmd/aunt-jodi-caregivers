import { useState } from "react";
import { useStore, login, setupAdmin, errText, act, setLocal } from "../store";
import { ILock } from "./Icons";

function PinPad({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
  return (
    <div className="pinpad-wrap">
      <p className="small muted center">{label}</p>
      <div className="pin-dots" aria-label={`${value.length} digits entered`}>
        {Array.from({ length: 6 }).map((_, i) => <span key={i} className={i < value.length ? "on" : ""} />)}
      </div>
      <input className="pin-hidden" type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6}
        value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} aria-label={label} />
      <div className="pinpad">
        {keys.map((k, i) => k === "" ? <span key={i} /> : (
          <button key={i} type="button" className={"key" + (k === "⌫" ? " back" : "")}
            onClick={() => onChange(k === "⌫" ? value.slice(0, -1) : (value + k).slice(0, 6))}>{k}</button>
        ))}
      </div>
    </div>
  );
}

export default function Unlock({ compact }: { compact?: boolean }) {
  const s = useStore();
  const list = s.status?.caregivers || [];
  const [name, setName] = useState<string>(s.local.lastName || "");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const who = list.find((c) => c.name === name);
  const firstRun = who?.role === "admin" && !s.status?.admin_ready;

  async function go() {
    setErr(""); setBusy(true);
    try {
      if (firstRun) {
        if (pin.length < 4) throw new Error("pin");
        if (pin !== pin2) { setErr("The two PINs don't match."); return; }
        await setupAdmin(phone, pin);
      } else await login(name, pin);
      setPin(""); setPin2("");
    } catch (e) { setErr((e as Error).message === "pin" ? "Use 4 to 6 digits." : errText(e)); setPin(""); }
    finally { setBusy(false); }
  }

  if (s.offline && !s.status) return <section className="card"><p className="muted">Can't reach the server right now. Check your connection and try again.</p></section>;

  return (
    <section className={"card unlock" + (compact ? " compact" : "")}>
      <div className="card-head"><h3>Who's here?</h3><span className="chip soft"><ILock width={13} height={13} /> Private</span></div>
      <p className="muted small">Pick your name, then enter your own PIN. Your clock records, notes and checklist stay private to you and Jodi.</p>
      <div className="pills">
        {list.map((c) => (
          <button key={c.name} className={"pill" + (name === c.name ? " active" : "")} onClick={() => { setName(c.name); setPin(""); setErr(""); setLocal((l) => ({ ...l, lastName: c.name })); }}>
            <span className="avatar">{c.name[0]}</span>{c.name}{c.role === "admin" ? <span className="role"> · admin</span> : null}
          </button>
        ))}
        {!list.length && <p className="muted small">Loading caregivers…</p>}
      </div>
      {who && !firstRun && !who.has_pin && (
        <p className="notice-text">{who.name} doesn't have a PIN yet. Ask Jodi to set a temporary PIN for you from her Team page. You'll pick your own PIN the first time you unlock.</p>
      )}
      {who && firstRun && (
        <div className="setup">
          <p className="eyebrow">First-time setup for Jodi</p>
          <p className="small muted">Jodi, confirm your mobile number and create your own 4–6 digit PIN. After that you can set PINs for each caregiver.</p>
          <input type="tel" inputMode="tel" placeholder="Jodi's mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <PinPad value={pin} onChange={setPin} label="Create your PIN" />
          {pin.length >= 4 && <PinPad value={pin2} onChange={setPin2} label="Enter it again" />}
        </div>
      )}
      {who && !firstRun && who.has_pin && <PinPad value={pin} onChange={setPin} label={`${who.name}'s PIN`} />}
      {err && <p className="error" role="alert">{err}</p>}
      {who && (firstRun || who.has_pin) && (
        <button className="btn primary big" disabled={busy || pin.length < 4 || (firstRun && (pin2.length < 4 || phone.replace(/\D/g, "").length < 10))} onClick={go}>
          {busy ? "Checking…" : firstRun ? "Save my PIN and unlock" : "Unlock"}
        </button>
      )}
    </section>
  );
}

export function ChangePin({ forced, onDone }: { forced?: boolean; onDone?: () => void }) {
  const [old, setOld] = useState(""); const [pin, setPin] = useState(""); const [pin2, setPin2] = useState("");
  const [err, setErr] = useState(""); const [ok, setOk] = useState(false);
  async function go() {
    setErr("");
    if (pin !== pin2) return setErr("The two new PINs don't match.");
    try { await act("change-pin", { old, pin }); setOk(true); setOld(""); setPin(""); setPin2(""); onDone?.(); }
    catch (e) { setErr(errText(e)); }
  }
  return (
    <section className="card">
      <div className="card-head"><h3>{forced ? "Choose your own PIN" : "Change my PIN"}</h3></div>
      {forced && <p className="muted small">Jodi gave you a temporary PIN. Pick a new 4–6 digit PIN only you know.</p>}
      <input type="password" inputMode="numeric" pattern="[0-9]*" maxLength={6} placeholder={forced ? "Temporary PIN" : "Current PIN"} value={old} onChange={(e) => setOld(e.target.value.replace(/\D/g, ""))} />
      <input type="password" inputMode="numeric" pattern="[0-9]*" maxLength={6} placeholder="New PIN (4–6 digits)" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
      <input type="password" inputMode="numeric" pattern="[0-9]*" maxLength={6} placeholder="New PIN again" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} />
      {err && <p className="error">{err}</p>}
      {ok && <p className="small ok-text" role="status">✓ PIN saved.</p>}
      <button className="btn primary" disabled={old.length < 4 || pin.length < 4 || pin2.length < 4} onClick={go}>Save new PIN</button>
    </section>
  );
}
