import { useStore, type Handoff } from "../store";
import { fmtTimeZ } from "../tz";
import { fmtDay } from "../store";

/** Zero-tap shift handoffs. Shown at the top of Home to the incoming caregiver (handoffs given to them) and to Jodi (all). */
export default function Handoffs() {
  const s = useStore(); const srv = s.server;
  const list: Handoff[] = srv?.handoffs?.received || [];
  if (!srv || !list.length) return null;
  const admin = srv.me.role === "admin";
  return (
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
  );
}
