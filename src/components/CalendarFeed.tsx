import { useState } from "react";
import { api, errText } from "../store";
import { copyText } from "../meds";

/** Jodi (admin): private calendar feed link with every caregiver update (exact text) + upcoming med due times. */
export default function CalendarFeed() {
  const [url, setUrl] = useState(""); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const make = (t: string) => `${location.origin}/api/calendar-feed?token=${t}`;
  async function show(rotate = false) {
    if (rotate && !confirm("Make a new link? Calendars using the old link will stop updating until you add the new one.")) return;
    setBusy(true); setMsg("");
    try { const r = await api<{ token: string }>("cal-feed-token", rotate ? { rotate: true } : undefined); setUrl(make(r.token)); if (rotate) setMsg("New link made. The old one no longer works."); }
    catch (e) { setMsg(errText(e)); } finally { setBusy(false); }
  }
  return (
    <section className="card cal-feed">
      <div className="card-head"><h3>Google Calendar</h3><span className="chip soft">admin</span></div>
      <p className="small muted">The family Google Calendar gets each caregiver's shift handoff when they clock out (their saved shift update, word for word), every weekly shift from the Work schedule, and each medicine dose. It syncs automatically every few minutes.</p>
      <p className="small muted">Optional: subscribe to the private live feed below. Keep this link private; anyone with it can read the updates. You can make a new link at any time.</p>
      {!url ? <button className="btn secondary cal-feed-show" disabled={busy} onClick={() => show(false)}>Show private calendar feed link</button> : (
        <>
          <input className="feed-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Private calendar feed link" />
          <div className="btn-row">
            <button className="btn secondary" onClick={async () => setMsg((await copyText(url)) ? "Copied." : "Long-press the link to copy it.")}>Copy link</button>
            <a className="btn secondary" href={url.replace(/^https:/, "webcal:")}>Subscribe on iPhone</a>
          </div>
          <ol className="steps small">
            <li>Google Calendar (on a computer): Other calendars → + → From URL → paste the link → Add calendar.</li>
            <li>iPhone: tap <em>Subscribe on iPhone</em> → Subscribe.</li>
            <li>Google can take several hours to refresh a subscribed calendar; the automatic sync (every 5 minutes) and the "Open in Google Calendar" button are much faster.</li>
          </ol>
          <button className="link danger" onClick={() => show(true)}>Make a new link (turns off the old one)</button>
        </>
      )}
      {msg && <p className="small notice-inline">{msg}</p>}
    </section>
  );
}
