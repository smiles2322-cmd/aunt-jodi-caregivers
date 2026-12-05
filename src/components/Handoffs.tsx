import { useStore, autoLabel, type Handoff, type HandoffPaths } from "../store";
import { smsGroupLink, smsLink } from "../sms";
import { fmtTimeZ } from "../tz";
import { fmtDay } from "../store";

/** Zero-tap shift handoffs. Shown at the top of Home to the incoming caregiver (handoffs given to them) and to Jodi (all). */
export default function Handoffs() {
  const s = useStore(); const srv = s.server;
  const list: Handoff[] = srv?.handoffs?.received || [];
  // Receipt for the caregiver who just left: their update already reached Jodi and the incoming caregiver.
  const sent = srv?.handoffs?.sent?.[0];
  const onShift = !!srv?.mine.clock.some((c) => !c.out_at);
  const receipt = sent && !onShift && Date.now() - new Date(sent.at).getTime() < 12 * 3600e3 ? (
    <section className="card handoff-receipt" role="status">
      <p><strong>✓ Your shift update was shared automatically at {fmtTimeZ(sent.at)}</strong> with Jodi{sent.to ? ` and ${sent.to}` : " and whoever takes over next"}{autoLabel(sent) ? (autoLabel(sent)!.startsWith("Auto") ? `, automatically (${autoLabel(sent)})` : ` (${autoLabel(sent)})`) : " when you clocked out"}. No tap was needed, even with your phone locked.</p>
      <Paths p={sent.paths} />
      {(() => {
        const me = srv!.me.name; const body = `Shift update from ${me} (Aunt Jodi):\n${srv!.mine.notes.trim() || "(no notes saved)"}`;
        const jodi = srv!.jodi_sms || ""; const next = sent.to ? (srv!.phones || []).find((x) => x.name === sent.to)?.phone : undefined;
        const to = [jodi, next || ""].filter(Boolean);
        return to.length ? <a className="btn secondary sms-backup" href={to.length > 1 ? smsGroupLink(body, to) : smsLink(body, to[0])}>Text Jodi & Next Caregiver (backup)</a> : null;
      })()}
    </section>
  ) : null;
  if (!srv || !list.length) return receipt;
  const admin = srv.me.role === "admin";
  return (<>
    {receipt}
    <section className="card handoff-card" aria-label="Shift handoffs">
      {list.slice(0, admin ? 6 : 3).map((h, i) => (
        <article key={h.id} className={"handoff" + (i ? " older" : "")}>
          <p className="eyebrow">Shift handoff{admin && h.to ? ` to ${h.to}` : ""}{h.auto || autoLabel(h)?.startsWith("Auto") ? <span className="chip auto"> {autoLabel(h) || "Auto"}</span> : null}</p>
          <h3 className="handoff-title">Shift Handoff from {h.from} at {fmtTimeZ(h.at)}{i ? ` · ${fmtDay(h.at)}` : ""}</h3>
          <p className="small muted">{autoLabel(h) ? (autoLabel(h)!.startsWith("Auto") ? `Shared automatically (${autoLabel(h)}).` : `${autoLabel(h)}. Shared in the app.`) : `Shared automatically when ${h.from} clocked out.`} No one had to tap anything.</p>
          <p className="handoff-notes">{h.notes.trim() || "(No shift notes were saved.)"}</p>
          {h.quick && <p className="small handoff-quick"><strong>Quick updates:</strong>{"\n"}{h.quick}</p>}
          <Paths p={h.paths} />
        </article>
      ))}
    </section>
  </>);
}

const PUSH: Record<string, string> = { sent: "sent", queued: "sending", sending: "sending", no_device: "alerts not turned on", failed: "failed", skipped: "skipped" };
const TXT: Record<string, string> = { sent: "sent", pending: "queued", no_contact: "needs email/carrier", failed: "failed", skipped: "skipped" };
/** Which delivery paths fired for this handoff (no phone numbers or emails are shown). */
function Paths({ p }: { p?: HandoffPaths }) {
  if (!p) return null;
  const who = (r: string) => (r === "jodi" ? "Jodi" : "Incoming");
  const part = (m: Record<string, string>, map: Record<string, string>) => Object.entries(m).map(([r, v]) => `${who(r)}: ${map[v] || v}`).join(" · ");
  const ok = (m: Record<string, string>) => Object.values(m).some((v) => v === "sent");
  return (
    <ul className="handoff-paths" aria-label="Delivery">
      <li className="ok">✓ In-app</li>
      <li className={ok(p.push) ? "ok" : ""}>Push{Object.keys(p.push).length ? ` (${part(p.push, PUSH)})` : ""}</li>
      <li className={ok(p.text_email) ? "ok" : ""}>Email/SMS gateway{Object.keys(p.text_email).length ? ` (${part(p.text_email, TXT)})` : ""}</li>
      <li className={p.calendar === "on_calendar" ? "ok" : ""}>Calendar ({p.calendar === "on_calendar" ? "on Google Calendar" : p.calendar === "queued" ? "syncing" : "—"})</li>
    </ul>
  );
}
