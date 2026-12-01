import { useStore, type Handoff } from "../store";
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
      <p><strong>✓ Your shift update was shared automatically at {fmtTimeZ(sent.at)}</strong> with Jodi{sent.to ? ` and ${sent.to}` : " and whoever takes over next"}{sent.auto ? ", the minute your scheduled shift ended" : " when you clocked out"}. No tap was needed, even with your phone locked.</p>
    </section>
  ) : null;
  if (!srv || !list.length) return receipt;
  const admin = srv.me.role === "admin";
  return (<>
    {receipt}
    <section className="card handoff-card" aria-label="Shift handoffs">
      {list.slice(0, admin ? 6 : 3).map((h, i) => (
        <article key={h.id} className={"handoff" + (i ? " older" : "")}>
          <p className="eyebrow">Shift handoff{admin && h.to ? ` to ${h.to}` : ""}</p>
          <h3 className="handoff-title">Shift Handoff from {h.from} at {fmtTimeZ(h.at)}{i ? ` · ${fmtDay(h.at)}` : ""}</h3>
          <p className="small muted">{h.auto ? "Shared automatically the minute the scheduled shift ended." : `Shared automatically when ${h.from} clocked out.`} No one had to tap anything.</p>
          <p className="handoff-notes">{h.notes.trim() || "(No shift notes were saved.)"}</p>
          {h.quick && <p className="small handoff-quick"><strong>Quick updates:</strong>{"\n"}{h.quick}</p>}
        </article>
      ))}
    </section>
  </>);
}
