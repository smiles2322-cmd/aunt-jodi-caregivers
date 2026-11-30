import { useEffect, useRef, useState } from "react";
import { CAREGIVERS, QUICK_ACTIONS } from "../data";
import { useStore, uid, fmtTime, fmtDay } from "../store";
import { getFix, lastFix, message, onGeo, startWatch, stopWatch, where } from "../geo";
import { isIOS, smsLink } from "../sms";
import { IClock, IMic, IMsg, IPhone, IPin } from "../components/Icons";

type Pending = { kind: "arrive" | "depart"; who: string; at: string; auto?: boolean };

export default function Home({ go }: { go: (p: string) => void }) {
  const [s, set] = useStore();
  const [pending, setPending] = useState<Pending | null>(null);
  const [geoMsg, setGeoMsg] = useState("");
  const [draft, setDraft] = useState(s.notes[s.caregiver] || "");
  const [saved, setSaved] = useState(false);
  const callRef = useRef<HTMLDivElement>(null);
  const me = s.caregiver;
  const open = s.clock.filter((c) => !c.outAt);
  const myOpen = open.find((c) => c.name === me);
  const meRef = useRef(me);
  meRef.current = me;
  const getWho = () => meRef.current;

  useEffect(() => setDraft(s.notes[me] || ""), [me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (s.geoAuto) startWatch(); else stopWatch();
    return onGeo((e) => {
      if (e.kind === "arrive" || e.kind === "depart") {
        const at = new Date().toISOString();
        setPending({ kind: e.kind, who: getWho(), at, auto: true });
        try { navigator.vibrate?.(200); } catch { /* */ }
        // Try to open Messages right away; iPhone still needs the caregiver to tap Send.
        window.location.href = smsLink(message(getWho(), e.kind, at));
      }
      if (e.kind === "error") setGeoMsg("Location: " + e.msg);
      if (e.kind === "fix") setGeoMsg("");
    });
  }, [s.geoAuto]);

  function clock(kind: "arrive" | "depart") {
    const at = new Date().toISOString();
    if (kind === "arrive") {
      if (myOpen) return setGeoMsg(`${me} is already clocked in.`);
      set((x) => ({ ...x, clock: [...x.clock, { id: uid(), name: me, inAt: at, inPos: where(), via: "button" }] }));
    } else {
      if (!myOpen) return setGeoMsg("No open clock-in for " + me);
      set((x) => ({ ...x, clock: x.clock.map((c) => (c.id === myOpen.id ? { ...c, outAt: at, outPos: where() } : c)) }));
    }
    setPending({ kind, who: me, at });
    // Open Messages inside the tap so iPhone allows it; uses the last known location.
    window.location.href = smsLink(message(me, kind, at, lastFix()));
    getFix().then(() => setPending((p) => (p ? { ...p } : p)));
  }

  function saveNotes() {
    set((x) => ({ ...x, notes: { ...x.notes, [me]: draft } }));
    setSaved(true); setTimeout(() => setSaved(false), 1600);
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
    set((x) => ({ ...x, log: [...x.log, { at: new Date().toISOString(), who: me, text: a }] }));
    if (a === "Call us first") callRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  const recent = [...s.clock].reverse().slice(0, 5);
  const todayLog = s.log.filter((l) => new Date(l.at).toDateString() === new Date().toDateString()).reverse();

  return (
    <div className="stack">
      <section className="hero">
        <div className="hero-top">
          <div>
            <p className="eyebrow light">{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
            <h2 className="hero-title">{myOpen ? <>You're on, {me}.</> : <>Welcome, {me}.</>}</h2>
            <p className="hero-sub">{myOpen ? `Clocked in at ${fmtTime(myOpen.inAt)}` : "Tap Clock in when you arrive."}</p>
          </div>
          <span className={"status-dot" + (myOpen ? " on" : "")}>{myOpen ? "On shift" : "Off"}</span>
        </div>
        <div className="clock-row">
          <button className="btn primary big" onClick={() => clock("arrive")} disabled={!!myOpen}><IClock /> {myOpen ? "Clocked in" : "Clock in"}</button>
          <button className="btn ghost-light big" onClick={() => clock("depart")} disabled={!myOpen}>Clock out</button>
        </div>
        <p className="hero-note"><IMsg width={15} height={15} /> Clock in and out opens a text to Jodi. iPhone needs one tap on Send. A web app can't send a text silently.</p>
      </section>

      {pending && (
        <section className="card notice">
          <p className="eyebrow">{pending.auto ? (pending.kind === "arrive" ? "Arrival detected" : "Departure detected") : "Text Jodi"}</p>
          <p className="notice-msg">"{message(pending.who, pending.kind, pending.at)}"</p>
          <a className="btn primary" href={smsLink(message(pending.who, pending.kind, pending.at))}><IMsg /> Open Messages to Jodi</a>
          <div className="row-between small">
            <a className="link" href={smsLink(message(pending.who, pending.kind, pending.at), undefined, isIOS() ? "std" : "ios")}>Messages didn't open? Try the other link</a>
            <button className="link" onClick={() => setPending(null)}>Done</button>
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-head"><h3>Who is writing</h3><span className="chip">{me}</span></div>
        <div className="pills">
          {CAREGIVERS.map((c) => (
            <button key={c.name} className={"pill" + (me === c.name ? " active" : "")} onClick={() => set((x) => ({ ...x, caregiver: c.name }))}>
              <span className="avatar">{c.name[0]}</span>{c.name}{c.role ? <span className="role"> · {c.role}</span> : null}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h3>On now</h3><span className="chip soft">{open.length} on shift</span></div>
        {open.length ? (
          <ul className="onnow">{open.map((c) => (
            <li key={c.id}><span className="avatar lg">{c.name[0]}</span><div><strong>{c.name}</strong><span className="muted"> since {fmtTime(c.inAt)}{c.via === "geo" ? " · auto" : ""}</span></div><span className="pulse" /></li>
          ))}</ul>
        ) : <p className="muted">No one clocked in</p>}
        {recent.length > 0 && (
          <details className="history"><summary>Recent clock records</summary>
            <ul>{recent.map((c) => <li key={c.id}>{fmtDay(c.inAt)}: {c.outAt ? `${c.name} clocked in at ${fmtTime(c.inAt)} and clocked out at ${fmtTime(c.outAt)}.` : `${c.name} clocked in at ${fmtTime(c.inAt)}.`}</li>)}</ul>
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
        {todayLog.length > 0 && <ul className="log">{todayLog.slice(0, 6).map((l, i) => <li key={i}><span>{fmtTime(l.at)}</span> {l.who}: {l.text} — noted for this shift.</li>)}</ul>}
      </section>

      <section className="card" ref={callRef}>
        <div className="card-head"><h3>Call</h3></div>
        <p className="muted">The number stays hidden in the shared view. Tap to call.</p>
        <div className="call-grid">
          {CAREGIVERS.filter((c) => c.phone).map((c) => (
            <a key={c.name} className="call" href={`tel:${c.phone}`}><span className="avatar">{c.name[0]}</span><span>Call {c.name}</span><IPhone width={18} height={18} /></a>
          ))}
        </div>
        <a className="btn secondary textjodi" href={smsLink(`${me}: `)}><IMsg /> Text Jodi</a>
      </section>

      <section className="card">
        <div className="card-head"><h3>Here</h3><span className={"chip " + (s.geoAuto ? "ok" : "soft")}>{s.geoAuto ? "Arrival tracking on" : "Tracking off"}</span></div>
        <p className="muted">Clock in and clock out are the record. Turn on arrival tracking and the app watches for you reaching or leaving Aunt Jodi's home while it is open, then opens a text to Jodi.</p>
        <label className="toggle">
          <input type="checkbox" checked={s.geoAuto} onChange={(e) => { set((x) => ({ ...x, geoAuto: e.target.checked })); if (e.target.checked) getFix(); }} />
          <span /> Watch for arrival and departure
        </label>
        <div className="geo-row">
          <IPin width={18} height={18} />
          <span className="muted">{s.home ? `Home spot saved ${fmtDay(s.home.setAt)} · ${s.home.radius} m circle` : "No home spot yet. Stand at Aunt Jodi's home and tap below."}</span>
        </div>
        <button className="btn secondary" onClick={async () => {
          const f = await getFix(12000);
          if (!f) return setGeoMsg("Couldn't get location. Allow location for this site in Settings › Safari › Location.");
          set((x) => ({ ...x, home: { lat: f.lat, lon: f.lon, radius: 150, setAt: new Date().toISOString() } }));
          setGeoMsg("Saved this spot as Aunt Jodi's home (on this phone only).");
        }}>Set this spot as Aunt Jodi's home</button>
        {geoMsg && <p className="small muted">{geoMsg}</p>}
        <p className="small muted">iPhone only shares location while the app is open on screen. Keep it open on arrival; each text still needs a tap on Send.</p>
      </section>
    </div>
  );
}
