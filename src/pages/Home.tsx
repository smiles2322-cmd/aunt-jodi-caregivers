import { useEffect, useRef, useState } from "react";
import { QUICK_ACTIONS } from "../data";
import { useStore, act, api, lock, setLocal, fmtTime, fmtDay, errText, saveErrText, refresh, ApiError } from "../store";
import { getDraft, putDraft, clearDraft, draftOwners } from "../draft";
import { getFix, lastFix, message, onGeo, startWatch, stopWatch, where } from "../geo";
import { isIOS, smsGroupLink, smsLink } from "../sms";
import { departText } from "../clockout";
import Schedule from "../components/Schedule";
import { gcalLink, addedText, APP_FOOT } from "../gcal";
import { MedStatus, announceLogged, type Logged } from "../components/MedAlarms";
import { MED_LABEL, type Med } from "../meds";
import { IClock, IMic, IMsg, IPhone, IPin, ILock } from "../components/Icons";
import Unlock, { ChangePin } from "../components/Unlock";
import TeamPanel from "../components/TeamPanel";

type Pending = { kind: "arrive" | "depart"; who: string; at: string; auto?: boolean; sched?: boolean };
const ACK = "ajc-sched-ack";
const acked = (): string[] => { try { return JSON.parse(localStorage.getItem(ACK) || "[]"); } catch { return []; } };
const ack = (k: string) => { try { localStorage.setItem(ACK, JSON.stringify([k, ...acked()].slice(0, 40))); } catch { /* */ } };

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
      {draftOwners().length > 0 && (
        <p className="save-warn" role="alert"><strong>Unsaved words are kept on this phone</strong> for {draftOwners().join(", ")}. Unlock with that name and tap Save to send them to the database.</p>
      )}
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
  const local0 = getDraft(me);
  const [draft, setDraftState] = useState(local0 && local0.text !== (mine.notes || "") ? local0.text : (mine.notes || ""));
  const [restored, setRestored] = useState(!!(local0 && local0.text !== (mine.notes || "")));
  /** Every keystroke is backed up on this phone until the database confirms the save. */
  const setDraft = (v: string | ((d: string) => string)) => setDraftState((d) => { const n = typeof v === "function" ? v(d) : v; putDraft(me, n); return n; });
  const [saving, setSaving] = useState(false);
  const [ok, setOk] = useState<{ what: string; at: string; text: string; cal: boolean } | null>(null);
  const [saveErr, setSaveErr] = useState("");
  const [upd, setUpdState] = useState(getDraft(me, "update")?.text || "");
  const setUpd = (v: string) => { setUpdState(v); putDraft(me, v, "update"); };
  const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const [medAt, setMedAt] = useState(nowHM);
  const [gcal, setGcal] = useState<{ title: string; text: string; at: string } | null>(null);
  const [medAtSet, setMedAtSet] = useState(false); // until the caregiver picks a time, use "now"
  /** Quick-insert: adds "Gave Morphine at 2:15 PM." to the note. Saving the note logs it and sets the next alarm. */
  function insertMed(m: Med) {
    const [h, mi] = ((medAtSet && medAt) || nowHM()).split(":").map(Number);
    const t = `${((h + 11) % 12) + 1}:${String(mi).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
    setDraft((d) => (d.trimEnd() ? d.trimEnd() + "\n" : "") + `Gave ${MED_LABEL[m]} at ${t}.`);
  }
  const [saved, setSaved] = useState(false);
  const callRef = useRef<HTMLDivElement>(null);
  const myOpen = mine.clock.find((c) => !c.out_at);
  const meRef = useRef(me); meRef.current = me;
  const smsTo = srv.jodi_sms;
  const srvRef = useRef(srv); srvRef.current = srv;
  const notesRef = useRef(mine.notes || ""); notesRef.current = draft || mine.notes || "";
  /** The text for a pending clock event. Clock out goes to Jodi + the next scheduled caregiver. */
  const textFor = (kind: "arrive" | "depart", who: string, at: string, sched?: boolean) =>
    kind === "depart" ? departText(srvRef.current, who, at, sched ? "skip" : lastFix(), notesRef.current)
      : sched ? { body: `${who} was clocked in automatically for Aunt Jodi's scheduled shift at ${fmtTime(at)}.`, to: [{ name: "Jodi", phone: smsTo }], next: null, why: "" }
      : { body: message(who, kind, at, lastFix()), to: [{ name: "Jodi", phone: smsTo }], next: null, why: "" };
  const linkFor = (t: { body: string; to: { phone: string }[] }) =>
    t.to.length > 1 ? smsGroupLink(t.body, t.to.map((x) => x.phone)) : smsLink(t.body, smsTo);

  // Never let polling overwrite typing: the box only reloads from the server when the caregiver changes,
  // and an unsaved backup on this phone always wins.
  useEffect(() => { const d = getDraft(me); setDraftState(d && d.text !== (mine.notes || "") ? d.text : (mine.notes || "")); }, [me]); // eslint-disable-line react-hooks/exhaustive-deps
  // Keep "who is up next" current for the clock-out text.
  useEffect(() => {
    // Every minute while open: the server also runs the schedule (auto clock in/out) on each state load.
    const t = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 60 * 1000);
    const v = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, []);
  // Schedule-based clock events (made by the server at the shift's start/end time).
  useEffect(() => {
    const recent = (iso: string | null | undefined) => !!iso && Date.now() - new Date(iso).getTime() < 12 * 3600e3;
    const done = acked();
    // Only the most recent scheduled clock-out opens a handoff text; older ones are marked handled.
    const outs = mine.clock.filter((c) => c.out_pos === "Scheduled shift end" && recent(c.out_at) && !done.includes(c.id + ":out"))
      .sort((a, b) => new Date(b.out_at!).getTime() - new Date(a.out_at!).getTime());
    const out = outs[0];
    if (out) {
      outs.forEach((c) => ack(c.id + ":out"));
      const p: Pending = { kind: "depart", who: me, at: out.out_at!, auto: true, sched: true };
      setPending(p);
      try { navigator.vibrate?.(200); } catch { /* */ }
      // Try to open Messages right away; if the phone blocks it without a tap, the buttons below do it in one tap.
      try { window.location.href = linkFor(textFor("depart", me, p.at, true)); } catch { /* */ }
      return;
    }
    const inn = mine.clock.find((c) => c.via === "schedule" && !c.out_at && recent(c.in_at) && !done.includes(c.id + ":in"));
    if (inn) { ack(inn.id + ":in"); setPending({ kind: "arrive", who: me, at: inn.in_at, auto: true, sched: true }); }
  }, [mine.clock, me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (s.local.geoAuto) startWatch(); else stopWatch();
    return onGeo((e) => {
      if (e.kind === "arrive" || e.kind === "depart") {
        const at = new Date().toISOString();
        setPending({ kind: e.kind, who: meRef.current, at, auto: true });
        try { navigator.vibrate?.(200); } catch { /* */ }
        window.location.href = linkFor(textFor(e.kind, meRef.current, at));
      }
      if (e.kind === "error") setMsg("Location: " + e.msg);
    });
  }, [s.local.geoAuto, smsTo]);

  function clock(kind: "arrive" | "depart") {
    const at = new Date().toISOString();
    setMsg("");
    // Open Messages inside the tap so iPhone allows it; uses the last known location.
    window.location.href = linkFor(textFor(kind, me, at));
    setPending({ kind, who: me, at });
    act("clock", { kind: kind === "arrive" ? "in" : "out", pos: where() }).catch((e) => setMsg(errText(e)));
    getFix().then(() => setPending((p) => (p ? { ...p } : p)));
  }
  async function saveNotes() {
    if (saving) return;
    const body = draft; const prev = mine.notes || "";
    setSaving(true); setSaveErr(""); setOk(null);
    try {
      const r = await api<{ saved?: { body: string; updated_at: string }; calendar?: { exact: boolean; deleted: boolean } | null; meds_logged?: Logged[] }>("notes", { body });
      if (!r?.saved || r.saved.body !== body.slice(0, 20000)) throw new ApiError("not_confirmed", 500);
      clearDraft(me); setRestored(false); setSaved(true); setTimeout(() => setSaved(false), 1600);
      const added = addedText(prev, body).trim();
      setOk({ what: body.trim() ? "Shift notes" : "Cleared shift notes", at: r.saved.updated_at, text: added || body.trim(), cal: !!r.calendar?.exact || !body.trim() });
      if (body.trim()) setGcal({ title: `Shift notes: ${me} for Aunt Jodi`, text: added || body.trim(), at: r.saved.updated_at });
      refresh(); // background only; never touches the text box
      await announceLogged(r?.meds_logged);
    } catch (e) { setSaveErr(saveErrText(e)); }
    finally { setSaving(false); }
  }
  async function addUpdate(text: string, typed: boolean) {
    if (saving || !text.trim()) return;
    setSaving(true); setSaveErr(""); setOk(null);
    try {
      const r = await api<{ saved?: { text: string; at: string }; calendar?: { exact: boolean } | null; meds_logged?: Logged[] }>("log", { text });
      if (!r?.saved || r.saved.text !== text.slice(0, 2000)) throw new ApiError("not_confirmed", 500);
      if (typed) { setUpdState(""); clearDraft(me, "update"); }
      setOk({ what: "Shift update", at: r.saved.at, text, cal: !!r.calendar?.exact });
      setGcal({ title: `Update from ${me}: ${text.slice(0, 60)}`, text, at: r.saved.at });
      refresh();
      await announceLogged(r?.meds_logged);
    } catch (e) { setSaveErr(saveErrText(e)); }
    finally { setSaving(false); }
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
    addUpdate(a, false);
    if (a === "Call us first") callRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (a === "Bed workout" || a === "Meals and snacks") {
      // Still logged above; also open the matching Recipes section under Care.
      sessionStorage.setItem("ajc-care-view", "recipes");
      sessionStorage.setItem("ajc-recipes-sec", a === "Bed workout" ? "exercise" : "meals");
      setTimeout(() => go("care"), 350);
    }
  }
  const others = [srv.next_up?.name, ...srv.on_now.map((o) => o.name)].filter((n): n is string => !!n && n !== me && n !== "Jodi");
  const textTo = [{ name: "Jodi", phone: smsTo }, ...[...new Set(others)].map((n) => ({ name: n, phone: srv.phones.find((p) => p.name === n)?.phone || (srv.next_up?.name === n ? srv.next_up?.phone || "" : "") })).filter((x) => x.phone)];
  const textNames = textTo.map((x) => x.name).join(" & ");
  const textLink = (t: string) => { const body = `${me}, Aunt Jodi update (${fmtTime(new Date().toISOString())}):\n${t}`; return textTo.length > 1 ? smsGroupLink(body, textTo.map((x) => x.phone)) : smsLink(body, smsTo); };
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
          {(() => {
            const t = textFor(pending.kind, pending.who, pending.at, pending.sched);
            const group = t.to.length > 1;
            const other = t.to[1];
            return (<>
              <p className="eyebrow">{pending.sched ? (pending.kind === "arrive" ? "Clocked in from the schedule" : "Shift ended: clocked out from the schedule") : pending.auto ? (pending.kind === "arrive" ? "Arrival detected" : "Departure detected") : pending.kind === "depart" ? "Clock out text" : "Text Jodi"}</p>
              <p className="notice-msg">"{t.body}"</p>
              {t.why && <p className="small muted sms-why">{t.why}</p>}
              {pending.kind === "depart" && <p className="small muted sms-why">iPhone doesn't let a web app send a text by itself (that needs a paid texting service), so Messages opens already filled in. Just tap Send.</p>}
              {group ? (<>
                <a className="btn primary sms-group" href={smsGroupLink(t.body, t.to.map((x) => x.phone))}><IMsg /> Text Jodi + {other.name} together</a>
                <div className="sms-split">
                  <a className="btn secondary sms-jodi" href={smsLink(t.body, smsTo)}>Text Jodi</a>
                  <a className="btn secondary sms-next" href={smsLink(t.body, other.phone)}>Text {other.name}</a>
                </div>
                <div className="row-between small">
                  <a className="link" href={smsGroupLink(t.body, t.to.map((x) => x.phone), isIOS() ? "alt" : "ios")}>Group text didn't open? Try the other link</a>
                  <button className="link" onClick={() => setPending(null)}>Done</button>
                </div>
              </>) : (<>
                <a className="btn primary sms-jodi" href={smsLink(t.body, smsTo)}><IMsg /> Open Messages to Jodi</a>
                <div className="row-between small">
                  <a className="link" href={smsLink(t.body, smsTo, isIOS() ? "std" : "ios")}>Messages didn't open? Try the other link</a>
                  <button className="link" onClick={() => setPending(null)}>Done</button>
                </div>
              </>)}
            </>);
          })()}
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

      <MedStatus open={() => { sessionStorage.setItem("ajc-care-view", "meds"); go("care"); }} />

      <Schedule />

      <section className="card">
        <div className="card-head"><h3>Updates</h3>{saved ? <span className="chip ok">Saved</span> : draft !== (mine.notes || "") ? <span className="chip warn unsaved-chip">Not saved yet</span> : null}</div>
        <p className="muted">Write the shift, or speak it, then tap Save. Your typing is kept on this phone until the database confirms it's saved.</p>
        {restored && <p className="save-warn small">Your unsaved words from {fmtTime(local0?.at || new Date().toISOString())} were kept on this phone. Tap Save to send them.</p>}
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="What happened this shift" />
        <div className="btn-row">
          <button className="btn secondary" onClick={speak}><IMic /> Speak</button>
          <button className="btn primary save-notes" onClick={saveNotes} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
        </div>
        <div className="update-row">
          <input className="update-input" value={upd} maxLength={2000} onChange={(e) => setUpd(e.target.value)} placeholder="Or add a separate quick update…" onKeyDown={(e) => { if (e.key === "Enter") addUpdate(upd, true); }} />
          <button className="btn secondary add-update" disabled={saving || !upd.trim()} onClick={() => addUpdate(upd, true)}>Add update</button>
        </div>
        {saveErr && <div className="save-error" role="alert"><strong>Not saved.</strong> {saveErr} <button className="link" onClick={() => setSaveErr("")}>OK</button></div>}
        {ok && (
          <div className="save-ok" role="status">
            <p><strong>✓ Saved to database at {fmtTime(ok.at)}</strong> · {ok.what}{ok.cal ? " · queued for Google Calendar with your exact words" : ""}</p>
          </div>
        )}
        {gcal && (
          <div className="gcal-saved">
            <p className="small">Share it now with your exact words:</p>
            <div className="gcal-row">
              <a className="btn secondary text-update" href={textLink(gcal.text)}><IMsg /> Text {textNames}</a>
              <a className="btn secondary gcal-open" target="_blank" rel="noopener" href={gcalLink({ title: gcal.title, details: gcal.text + APP_FOOT(me), start: new Date(gcal.at) })}>Open in Google Calendar</a>
              <button className="link" onClick={() => { setGcal(null); setOk(null); }}>Done</button>
            </div>
          </div>
        )}
        <div className="med-insert" aria-label="Add a medicine to your note">
          <p className="small"><strong>Add a med to your note</strong> · saving sets the next alarm</p>
          <div className="med-insert-row">
            <input type="time" className="med-insert-time" value={medAt} onFocus={() => { if (!medAtSet) setMedAt(nowHM()); }} onChange={(e) => { setMedAt(e.target.value); setMedAtSet(true); }} aria-label="Time given" />
            {(["lorazepam", "morphine", "hydrocodone"] as Med[]).map((m) => <button key={m} className="pill small med-insert-btn" data-med={m} onClick={() => insertMed(m)}>+ {MED_LABEL[m]}</button>)}
          </div>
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
