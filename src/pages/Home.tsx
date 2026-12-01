import { useEffect, useRef, useState } from "react";
import { QUICK_ACTIONS } from "../data";
import { useStore, act, lock, setLocal, fmtTime, fmtDay, errText } from "../store";
import { getFix, lastFix, message, onGeo, startWatch, stopWatch, where } from "../geo";
import { isIOS, smsLink } from "../sms";
import { IClock, IMic, IMsg, IPhone, IPin, ILock } from "../components/Icons";
import Unlock, { ChangePin } from "../components/Unlock";
import TeamPanel from "../components/TeamPanel";

type Pending = { kind: "arrive" | "depart"; who: string; at: string; auto?: boolean };

export default function Home({ go }: { go: (p: string) => void }) {
  const s = useStore();
  const srv = s.server;
  if (!srv) return <LockedHome />;
  if (srv.me.must_change) return <div className="stack"><ChangePin forced /><button className="btn secondary" onClick={lock}><ILock /> Lock</button></div>;
  return <UnlockedHome go={go} />;
}

function LockedHome() {
  return (
    <div className="stack">
      <section className="hero">
        <div className="hero-top">
          <div>
            <p className="eyebrow light">{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
            <h2 className="hero-title">Welcome to Aunt Jodi's Caregivers.</h2>
            <p className="hero-sub">Unlock with your name and PIN to clock in, write your shift notes and sign your checklist.</p>
          </div>
          <span className="status-dot"><ILock width={13} height={13} /> Locked</span>
        </div>
        <p className="hero-note"><IMsg width={15} height={15} /> Clock in and out opens a text to Jodi. iPhone needs one tap on Send. A web app can't send a text silently.</p>
      </section>
      <Unlock />
      <section className="card">
        <div className="card-head"><h3>Open to everyone</h3></div>
        <p className="muted">The Forum's daily inspiration and the Required Training lessons are open without a PIN. Everything personal stays locked.</p>
      </section>
    </div>
  );
}

function UnlockedHome({ go }: { go: (p: string) => void }) {
  const s = useStore();
  const srv = s.server!;
  const me = srv.me.name;
  const mine = srv.mine;
  const [pending, setPending] = useState<Pending | null>(null);
  const [msg, setMsg] = useState("");
  const [draft, setDraft] = useState(mine.notes || "");
  const [saved, setSaved] = useState(false);
  const callRef = useRef<HTMLDivElement>(null);
  const myOpen = mine.clock.find((c) => !c.out_at);
  const meRef = useRef(me); meRef.current = me;
  const smsTo = srv.jodi_sms;

  useEffect(() => setDraft(mine.notes || ""), [me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (s.local.geoAuto) startWatch(); else stopWatch();
    return onGeo((e) => {
      if (e.kind === "arrive" || e.kind === "depart") {
        const at = new Date().toISOString();
        setPending({ kind: e.kind, who: meRef.current, at, auto: true });
        try { navigator.vibrate?.(200); } catch { /* */ }
        window.location.href = smsLink(message(meRef.current, e.kind, at), smsTo);
      }
      if (e.kind === "error") setMsg("Location: " + e.msg);
    });
  }, [s.local.geoAuto, smsTo]);

  function clock(kind: "arrive" | "depart") {
    const at = new Date().toISOString();
    setMsg("");
    // Open Messages inside the tap so iPhone allows it; uses the last known location.
    window.location.href = smsLink(message(me, kind, at, lastFix()), smsTo);
    setPending({ kind, who: me, at });
    act("clock", { kind: kind === "arrive" ? "in" : "out", pos: where() }).catch((e) => setMsg(errText(e)));
    getFix().then(() => setPending((p) => (p ? { ...p } : p)));
  }
  async function saveNotes() {
    try { await act("notes", { body: draft }); setSaved(true); setTimeout(() => setSaved(false), 1600); } catch (e) { setMsg(errText(e)); }
  }
  function speak() {
    const Rec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Rec) return alert("Speech recognition not supported in this browser.");
    const rec = new Rec();
    rec.onresult = (e: any) => setDraft((d) => (d + " " + e.results[0][0].transcript).trim());
    rec.start();
  }
  function quick(a: string) {
    if (a === "Add signature") return go("care");
    act("log", { text: a }).catch((e) => setMsg(errText(e)));
    if (a === "Call us first") callRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (a === "Bed workout" || a === "Meals and snacks") {
      // Still logged above; also open the matching Recipes section under Care.
      sessionStorage.setItem("ajc-care-view", "recipes");
      sessionStorage.setItem("ajc-recipes-sec", a === "Bed workout" ? "exercise" : "lowgi");
      setTimeout(() => go("care"), 350);
    }
  }
  const recent = mine.clock.slice(0, 5);
  const todayLog = mine.log.filter((l) => new Date(l.at).toDateString() === new Date().toDateString());

  return (
    <div className="stack">
      <section className="hero">
        <div className="hero-top">
          <div>
            <p className="eyebrow light">{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
            <h2 className="hero-title">{myOpen ? <>You're on, {me}.</> : <>Welcome, {me}.</>}</h2>
            <p className="hero-sub">{myOpen ? `Clocked in at ${fmtTime(myOpen.in_at)}` : "Tap Clock in when you arrive."}</p>
          </div>
          <span className={"status-dot" + (myOpen ? " on" : "")}>{myOpen ? "On shift" : "Off"}</span>
        </div>
        <div className="clock-row">
          <button className="btn primary big" onClick={() => clock("arrive")} disabled={!!myOpen}><IClock /> {myOpen ? "Clocked in" : "Clock in"}</button>
          <button className="btn ghost-light big" onClick={() => clock("depart")} disabled={!myOpen}>Clock out</button>
        </div>
        <p className="hero-note"><IMsg width={15} height={15} /> Clock in and out opens a text to Jodi. iPhone needs one tap on Send. A web app can't send a text silently.</p>
        <button className="lock-btn" onClick={lock}><ILock width={15} height={15} /> Lock / switch caregiver</button>
      </section>
      {msg && <p className="error" role="alert">{msg}</p>}

      {pending && (
        <section className="card notice">
          <p className="eyebrow">{pending.auto ? (pending.kind === "arrive" ? "Arrival detected" : "Departure detected") : "Text Jodi"}</p>
          <p className="notice-msg">"{message(pending.who, pending.kind, pending.at)}"</p>
          <a className="btn primary" href={smsLink(message(pending.who, pending.kind, pending.at), smsTo)}><IMsg /> Open Messages to Jodi</a>
          <div className="row-between small">
            <a className="link" href={smsLink(message(pending.who, pending.kind, pending.at), smsTo, isIOS() ? "std" : "ios")}>Messages didn't open? Try the other link</a>
            <button className="link" onClick={() => setPending(null)}>Done</button>
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-head"><h3>On now</h3><span className="chip soft">{srv.on_now.length} on shift</span></div>
        {srv.me.role !== "admin" && <p className="small muted">You see your own shift. Jodi sees the whole team.</p>}
        {srv.on_now.length ? (
          <ul className="onnow">{srv.on_now.map((c) => (
            <li key={c.name + c.in_at}><span className="avatar lg">{c.name[0]}</span><div><strong>{c.name}</strong><span className="muted"> since {fmtTime(c.in_at)}{c.via === "geo" ? " · auto" : ""}</span></div><span className="pulse" /></li>
          ))}</ul>
        ) : <p className="muted">No one clocked in</p>}
        {recent.length > 0 && (
          <details className="history"><summary>My recent clock records</summary>
            <ul>{recent.map((c) => <li key={c.id}>{fmtDay(c.in_at)}: {c.out_at ? `${me} clocked in at ${fmtTime(c.in_at)} and clocked out at ${fmtTime(c.out_at)}.` : `${me} clocked in at ${fmtTime(c.in_at)}.`}</li>)}</ul>
          </details>
        )}
      </section>

      <section className="card">
        <div className="card-head"><h3>Updates</h3>{saved && <span className="chip ok">Saved</span>}</div>
        <p className="muted">Write the shift, or speak it, then tap Save. You can leave and come back. The words stay in this box.</p>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="What happened this shift" />
        <div className="btn-row">
          <button className="btn secondary" onClick={speak}><IMic /> Speak</button>
          <button className="btn primary" onClick={saveNotes}>Save</button>
        </div>
        <div className="quick">
          {QUICK_ACTIONS.map((a) => <button key={a} className="pill small" onClick={() => quick(a)}>{a}</button>)}
        </div>
        {todayLog.length > 0 && <ul className="log">{todayLog.slice(0, 6).map((l, i) => <li key={i}><span>{fmtTime(l.at)}</span> {me}: {l.text} — noted for this shift.</li>)}</ul>}
      </section>

      <section className="card" ref={callRef}>
        <div className="card-head"><h3>Call</h3></div>
        <p className="muted">The number stays hidden in the shared view. Tap to call.</p>
        <div className="call-grid">
          {srv.phones.filter((c) => c.name !== me).map((c) => (
            <a key={c.name} className="call" href={`tel:${c.phone}`}><span className="avatar">{c.name[0]}</span><span>Call {c.name}</span><IPhone width={18} height={18} /></a>
          ))}
        </div>
        <a className="btn secondary textjodi" href={smsLink(`${me}: `, smsTo)}><IMsg /> Text Jodi</a>
      </section>

      <section className="card">
        <div className="card-head"><h3>Here</h3><span className={"chip " + (s.local.geoAuto ? "ok" : "soft")}>{s.local.geoAuto ? "Arrival tracking on" : "Tracking off"}</span></div>
        <p className="muted">Clock in and clock out are the record. Turn on arrival tracking and the app watches for you reaching or leaving Aunt Jodi's home while it is open and unlocked, then clocks you in or out and opens a text to Jodi.</p>
        <label className="toggle">
          <input type="checkbox" checked={s.local.geoAuto} onChange={(e) => { setLocal((l) => ({ ...l, geoAuto: e.target.checked })); if (e.target.checked) getFix(); }} />
          <span /> Watch for arrival and departure
        </label>
        <div className="geo-row">
          <IPin width={18} height={18} />
          <span className="muted">{s.local.home ? `Home spot saved ${fmtDay(s.local.home.setAt)} · ${s.local.home.radius} m circle` : "No home spot yet. Stand at Aunt Jodi's home and tap below."}</span>
        </div>
        <button className="btn secondary" onClick={async () => {
          const f = await getFix(12000);
          if (!f) return setMsg("Couldn't get location. Allow location for this site in Settings › Safari › Location.");
          setLocal((l) => ({ ...l, home: { lat: f.lat, lon: f.lon, radius: 150, setAt: new Date().toISOString() } }));
          setMsg("");
        }}>Set this spot as Aunt Jodi's home</button>
        <p className="small muted">iPhone only shares location while the app is open on screen. The home spot is saved on this phone only.</p>
      </section>

      {srv.me.role === "admin" && <TeamPanel />}
    </div>
  );
}
