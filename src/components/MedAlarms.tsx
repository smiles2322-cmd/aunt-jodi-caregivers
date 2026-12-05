import { useEffect, useState } from "react";
import { api, errText, refresh, useStore, getStore } from "../store";
import { fmtTimeZ as fmtTime } from "../tz"; // every med time shows Aunt Jodi's time with CST/CDT
import Unlock from "./Unlock";
import { gcalLink, APP_FOOT } from "../gcal";
import { ILock } from "./Icons";
import {
  MED_LABEL, type Med, type DueItem, useMeds, loadMeds, dueItems, countdown, dueText,
  isArmed, setArmed, unlockAudio, audioReady, chime, snooze, snoozedUntil, notify,
  icsHref, reminderText, copyText, setLogged, useLogged, getMeds,
} from "../meds";

export type Logged = { med: Med; at: string };
/** After notes/updates are saved: refresh the shared med state and show the next-dose iPhone Calendar banner. */
export async function announceLogged(list: Logged[] | undefined) {
  if (!list?.length) return;
  await loadMeds();
  const last = [...list].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())[0];
  const next = dueItems(getMeds()).find((d) => d.key === (last.med === "lorazepam" ? "lorazepam" : "rotation")) || null;
  setLogged({ med: last.med, at: last.at, next, by: getStore().server?.me.name });
}

export async function giveMed(med: Med, note = "", at?: Date) {
  const r = await api<{ id: string }>("med-give", { med, note, at: at?.toISOString() });
  await loadMeds(); refresh();
  // Show the one-tap iPhone Calendar alarm for the NEXT dose right away.
  const next = dueItems(getMeds()).find((d) => d.key === (med === "lorazepam" ? "lorazepam" : "rotation")) || null;
  setLogged({ med, at: (at || new Date()).toISOString(), next, by: getStore().server?.me.name });
  return r;
}

export function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return n;
}

const LIMITS = "iPhone limits: the alarm sound plays while this app is open on screen. Home-Screen app notifications (iOS 16.4 or newer) work once you allow them, but iOS won't wake a closed or locked web app to ring a loud, repeating alarm by itself. Keep the app open on shift, or tap \"Add next alarm to iPhone Calendar\" as a backup alert.";

/** Care → Med Alarms */
export default function MedAlarms() {
  const s = useStore();
  if (!s.server || s.server.me.must_change) {
    return (
      <>
        <section className="card">
          <div className="card-head"><h3>Medication alarms</h3><span className="chip soft"><ILock width={13} height={13} /> Locked</span></div>
          <p className="muted">Unlock with your PIN to see when Aunt Jodi's medicines were last given, what's due next, and to log a dose.</p>
          <ul className="locked-list"><li><span>Lorazepam</span><span className="chip soft">every 8 hours</span></li><li><span>Morphine ↔ Hydrocodone</span><span className="chip soft">alternate every 4 hours</span></li></ul>
        </section>
        {!s.server && <Unlock compact />}
      </>
    );
  }
  return <MedUnlocked />;
}

function MedUnlocked() {
  const s = useStore(); const srv = s.server!;
  const { meds, err } = useMeds();
  const now = useNow();
  const onShift = srv.mine.clock.some((c) => !c.out_at);
  const items = dueItems(meds);
  const [armed, setA] = useState(isArmed());
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [noteText, setNoteText] = useState("");
  const [perm, setPerm] = useState(typeof Notification !== "undefined" ? Notification.permission : "unsupported");

  async function arm() {
    const ok = await unlockAudio(); chime();
    try { navigator.vibrate?.([200, 100, 200]); } catch { /* */ }
    setArmed(true); setA(true);
    setMsg(ok ? "Alarm armed on this phone. You should have heard a chime." : "Armed, but this browser blocked sound. Turn up the volume and tap again.");
  }
  async function askNotify() {
    if (!("Notification" in window)) return setMsg("Notifications aren't available here. On iPhone, add the app to your Home Screen first (Share → Add to Home Screen), then open it from there.");
    const p = await Notification.requestPermission(); setPerm(p);
    if (p === "granted") notify("Med alarms on", "You'll get an alert here when a dose is due while you're on shift.");
  }
  async function give(med: Med, at?: Date, note = notes[med] || "") {
    setBusy(med); setMsg("");
    try { await giveMed(med, note, at); setNotes({ ...notes, [med]: "" }); setMsg(`${MED_LABEL[med]} logged${at ? " for " + fmtTime(at.toISOString()) : ""}. Next due time updated.`); }
    catch (e) { setMsg(errText(e)); } finally { setBusy(""); }
  }
  async function undo(id: string) {
    if (!confirm("Remove this dose from the log?")) return;
    try { await api("med-delete", { id }); await loadMeds(); refresh(); } catch (e) { setMsg(errText(e)); }
  }
  const rot = meds?.rotation; const lz = meds?.lorazepam;
  const dueCard = (d: DueItem | undefined, title: string, sub: string, lastTxt: string, buttons: Med[]) => (
    <section className={"card med-card" + (d && d.due.getTime() <= now ? " overdue" : "")} data-med={title}>
      <div className="card-head"><h3>{title}</h3><span className="chip soft">{sub}</span></div>
      {d ? (
        <div className="med-next">
          <p className="med-next-label">Next: <strong className="med-next-name">{MED_LABEL[d.med]}</strong></p>
          <p className="med-due">Due {dueText(d.due)} <span className="med-count">{countdown(d.due, now)}</span></p>
          {snoozedUntil(d) > now && <p className="small muted">Snoozed on this phone until {fmtTime(new Date(snoozedUntil(d)).toISOString())}</p>}
        </div>
      ) : <p className="muted small">No dose logged yet. Log the first dose to start the timer.</p>}
      <p className="small muted med-last">{lastTxt}</p>
      {d && <a className="btn secondary med-ics" data-ics={d.key} href={icsHref("next", d.key)}>Add next {MED_LABEL[d.med]} alarm to iPhone Calendar</a>}
      {buttons.map((m) => (
        <div key={m} className="med-give">
          <input className="med-note" placeholder={`Optional note for ${MED_LABEL[m]}`} maxLength={300} value={notes[m] || ""} onChange={(e) => setNotes({ ...notes, [m]: e.target.value })} />
          <button className={"btn " + (d?.med === m ? "primary" : "secondary") + " med-btn"} data-give={m} disabled={busy === m} onClick={() => give(m)}>Log {MED_LABEL[m]} given</button>
        </div>
      ))}
    </section>
  );
  return (
    <>
      <section className="card med-arm">
        <div className="card-head"><h3>Alarms on this phone</h3><span className={"chip " + (armed && onShift ? "ok" : "soft")}>{armed ? (onShift ? "Armed · on shift" : "Armed · rings when you're clocked in") : "Not armed"}</span></div>
        <p className="small muted">Alarms ring on the phone of the caregiver who is clocked in. Everyone on the team sees the same shared med times.</p>
        <div className="med-arm-btns">
          <button className="btn primary med-arm-btn" onClick={arm}>{armed ? "Test sound" : "Test sound / Arm alarm"}</button>
          {perm !== "granted" ? <button className="btn secondary" onClick={askNotify}>Allow notifications</button> : <span className="chip ok">Notifications on</span>}
          {armed && <button className="link" onClick={() => { setArmed(false); setA(false); }}>Turn off on this phone</button>}

        </div>
        {!audioReady() && armed && <p className="small warn">Tap "Test sound" once each time you open the app so iPhone allows the alarm sound.</p>}
        <p className="small muted med-limits">{LIMITS}</p>
      </section>
      <IPhoneAlarms items={items} />
      {err && <p className="error">{errText({ code: err } as any)}</p>}
      {dueCard(items.find((i) => i.key === "rotation"), "Morphine & Hydrocodone", "alternate every 4 h",
        rot?.last ? `Last: ${MED_LABEL[rot.last.med]} at ${dueText(new Date(rot.last.at))} by ${rot.last.by || "a former caregiver"}${rot.last.note ? ` · "${rot.last.note}"` : ""}. After Hydrocodone comes Morphine; after Morphine comes Hydrocodone.` : "After Hydrocodone comes Morphine; after Morphine comes Hydrocodone, every 4 hours.",
        rot?.next_med === "hydrocodone" ? ["hydrocodone", "morphine"] : ["morphine", "hydrocodone"])}
      {dueCard(items.find((i) => i.key === "lorazepam"), "Lorazepam", "every 8 h",
        lz?.last ? `Last: ${dueText(new Date(lz.last.at))} by ${lz.last.by || "a former caregiver"}${lz.last.note ? ` · "${lz.last.note}"` : ""}` : "", ["lorazepam"])}
      <section className="card med-from-note">
        <div className="card-head"><h3>Write it in your updates</h3></div>
        <p className="small muted">Your shift notes are the source of truth. Any saved note or update that names Lorazepam, Morphine or Hydrocodone sets the timer: Lorazepam → Lorazepam 8 h later; Hydrocodone → Morphine 4 h later; Morphine → Hydrocodone 4 h later. Use the time you write ("Gave morphine at 2:15 PM"), or the save time if you don't write one.</p>
        <textarea className="med-note-text" value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Gave hydrocodone at 10:05 AM" />
        <button className="btn secondary med-parse" disabled={!noteText.trim() || busy === "note"} onClick={async () => {
          setBusy("note"); setMsg("");
          try {
            const r = await api<{ meds_logged?: Logged[] }>("log", { text: noteText.trim() }); refresh();
            if (r.meds_logged?.length) { await announceLogged(r.meds_logged); setNoteText(""); }
            else setMsg("Saved to your updates. No dose found: include Lorazepam, Morphine or Hydrocodone (and a time if it wasn't just now).");
          } catch (e) { setMsg(errText(e)); } finally { setBusy(""); }
        }}>Save to my updates</button>
      </section>
      <section className="card">
        <div className="card-head"><h3>Med log</h3><span className="chip soft">{meds?.log.length ?? "…"}</span></div>
        {meds && meds.log.length === 0 && <p className="small muted">Nothing logged yet.</p>}
        <ul className="med-log" data-med-log>{(meds?.log || []).map((e) => (
          <li key={e.id} data-med-id={e.id} data-med={e.med}><span className="med-log-time">{dueText(new Date(e.at))}</span><span><strong>{MED_LABEL[e.med]}</strong> · {e.by || "former caregiver"}{e.note ? ` · ${e.note}` : ""}{e.source === "note" ? " (from shift note)" : ""}</span>
            {(srv.me.role === "admin" || (e.mine && now - new Date(e.at).getTime() < 30 * 60e3)) && <button className="link danger" onClick={() => undo(e.id)}>Undo</button>}</li>
        ))}</ul>
      </section>
      {msg && <p className="small notice-inline">{msg}</p>}
      <p className="safety">Give medicines only as prescribed by Aunt Jodi's hospice/care team. This app keeps track of times. It doesn't decide doses. If you're unsure, call the hospice nurse before giving.</p>
    </>
  );
}

/** Global ringer: when this caregiver is clocked in and has armed this phone, ring for any due dose. */
export function MedRinger() {
  const s = useStore(); const srv = s.server;
  const { meds } = useMeds();
  const now = useNow(5000);
  const onShift = !!srv?.mine.clock.some((c) => !c.out_at);
  const ringing = onShift && isArmed() ? dueItems(meds).filter((d) => d.due.getTime() <= now && snoozedUntil(d) <= now) : [];
  const key = ringing.map((d) => d.key + d.due.toISOString()).join(",");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!ringing.length) return;
    const ring = () => { chime(); try { navigator.vibrate?.([400, 200, 400]); } catch { /* */ } };
    ring(); const t = setInterval(ring, 4000);
    const seen = sessionStorage.getItem("ajc-med-notified");
    if (seen !== key) { sessionStorage.setItem("ajc-med-notified", key); notify("Medicine due for Aunt Jodi", ringing.map((d) => `${MED_LABEL[d.med]} due ${fmtTime(d.due.toISOString())}`).join(" · ")); }
    return () => clearInterval(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ringing.length) return null;
  return (
    <div className="med-ring" role="alertdialog" aria-live="assertive">
      {ringing.map((d) => (
        <div key={d.key} className="med-ring-row">
          <p><strong>{MED_LABEL[d.med]} is due</strong> <span>(due {fmtTime(d.due.toISOString())})</span></p>
          <div className="med-ring-btns">
            <button className="btn primary ring-given" disabled={busy} onClick={async () => { setBusy(true); try { await giveMed(d.med); } catch (e) { alert(errText(e)); } finally { setBusy(false); } }}>Mark given</button>
            <button className="btn secondary ring-snooze" onClick={() => snooze(d, 10)}>Snooze 10 min</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Home status card for the clocked-in caregiver (and Jodi). */
export function MedStatus({ open }: { open: () => void }) {
  const s = useStore(); const srv = s.server!;
  const { meds } = useMeds(); const now = useNow(15000);
  const onShift = srv.mine.clock.some((c) => !c.out_at);
  if (!onShift && srv.me.role !== "admin") return null;
  const items = dueItems(meds);
  return (
    <section className="card med-status">
      <div className="card-head"><h3>Medicines</h3><span className={"chip " + (isArmed() ? "ok" : "soft")}>{isArmed() ? "Alarm armed" : "Alarm off"}</span></div>
      {items.length === 0 ? <p className="small muted">No doses logged yet.</p> : (
        <ul className="med-status-list">{items.map((d) => (
          <li key={d.key} className={d.due.getTime() <= now ? "overdue" : ""}>
            <strong>Next: {MED_LABEL[d.med]}</strong><span>due {dueText(d.due)} · {countdown(d.due, now)}</span>
            {d.last && <span className="med-documented">Last: {MED_LABEL[d.last.med]} at {fmtTime(d.last.at)}{d.last.by ? ` by ${d.last.by}` : ""}{d.last.source === "note" ? " (from shift notes)" : ""} · {d.every === 8 ? "every 8 h" : "4-hour rotation"}</span>}
          </li>
        ))}</ul>
      )}
      <button className="btn secondary med-open" onClick={open}>Open Med Alarms</button>
    </section>
  );
}

/** Closed-app iPhone alarms: Calendar (.ics) files + Reminders / Clock guide. */
function IPhoneAlarms({ items }: { items: DueItem[] }) {
  const [copied, setCopied] = useState("");
  return (
    <section className="card iphone-alarms">
      <div className="card-head"><h3>iPhone alarms when the app is closed</h3></div>
      <p className="small muted">Calendar alerts ring even when Safari and this app are closed and the phone is locked. Add one each time you log a dose.</p>
      {items.length === 0 ? <p className="small muted">Log a dose first. Then the next alarm can be added here.</p> : (
        <div className="iphone-btns">
          {items.map((d) => <a key={d.key} className="btn primary med-ics" data-ics={d.key} href={icsHref("next", d.key)}>Add next {MED_LABEL[d.med]} alarm to iPhone Calendar</a>)}
          <a className="btn secondary med-ics-24" href={icsHref("24h")}>Add next 24h schedule to Calendar</a>
          <button className="btn secondary med-copy" onClick={async () => setCopied((await copyText(reminderText(items))) ? "Copied. Paste it into Reminders or a Clock alarm label." : "Couldn't copy. Long-press the text below to copy it.")}>Copy for iOS Reminders / Shortcut</button>
          <pre className="reminder-text">{reminderText(items)}</pre>
          {copied && <p className="small notice-inline">{copied}</p>}
        </div>
      )}
      <details className="sched-how small" open>
        <summary>How to set it up on iPhone (3 steps)</summary>
        <p><strong>Calendar alert (works with the app closed)</strong></p>
        <ol className="steps">
          <li>Right after you log a dose, tap <em>Add next … alarm to iPhone Calendar</em> (or <em>Add next 24h schedule</em>).</li>
          <li>iPhone shows the event. Tap <em>Add to Calendar</em> (or <em>Add All</em>).</li>
          <li>Once: Settings → Notifications → Calendar → Allow Notifications, with Sounds on. You'll get an alert 5 minutes before and at the due time.</li>
        </ol>
        <p><strong>Louder option: Reminders or a Clock alarm</strong></p>
        <ol className="steps">
          <li>Tap <em>Copy for iOS Reminders / Shortcut</em>.</li>
          <li>Open Reminders → New Reminder → paste → tap ⓘ → turn on Date and Time and set the time shown. Or open Clock → Alarm → + → set the time, paste as the label, Save. Clock alarms ring even on silent.</li>
          <li>Or just say: "Hey Siri, set an alarm for" the due time shown above.</li>
        </ol>
      </details>
    </section>
  );
}

/** App-wide confirmation right after a dose is logged, with the one-tap iPhone Calendar alarm for the next dose. */
export function MedLogged() {
  const l = useLogged();
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [l]);
  if (!l) return null;
  const n = l.next;
  return (
    <div className="med-logged" role="status">
      <p className="med-logged-title"><strong>{MED_LABEL[l.med]} logged</strong> at {fmtTime(l.at)}.{n ? <> Next: <strong>{MED_LABEL[n.med]}</strong> due {dueText(n.due)}.</> : null}</p>
      {n && <a className="btn primary med-logged-ics" href={icsHref("next", n.key)}>Add next {MED_LABEL[n.med]} alarm to iPhone Calendar</a>}
      {n && <a className="btn secondary med-logged-gcal" target="_blank" rel="noopener" href={gcalLink({
        title: `${MED_LABEL[n.med]} due for Aunt Jodi`, start: n.due, minutes: 15,
        details: `${MED_LABEL[l.med]} given at ${fmtTime(l.at)} by ${l.by || "caregiver"}. Next: ${MED_LABEL[n.med]} due at ${fmtTime(n.due.toISOString())}.` + APP_FOOT(l.by || "Caregiver") })}>Open in Google Calendar</a>}
      <div className="med-logged-row">
        <a className="btn secondary med-logged-24" href={icsHref("24h")}>Add next 24h schedule to Calendar</a>
        {n && <button className="btn secondary med-logged-copy" onClick={async () => setCopied(await copyText(reminderText([n])))}>{copied ? "Copied" : "Copy for Reminders"}</button>}
      </div>
      <p className="small">Calendar alerts ring even when the app is closed.</p>
      <button className="link med-logged-close" onClick={() => setLogged(null)}>Done</button>
    </div>
  );
}
