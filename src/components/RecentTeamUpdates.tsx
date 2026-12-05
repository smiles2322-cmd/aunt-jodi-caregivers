import { useStore, fmtTime, fmtDay } from "../store";

/** Jodi-only: recent shift updates and quick logs from the whole team, kept current live, with a short poll as backup. */
export default function RecentTeamUpdates() {
  const s = useStore();
  const team = s.server?.team || [];
  const cutoff = Date.now() - 7 * 864e5;
  const rows = team
    .flatMap((p) => (p.log || []).map((l) => ({ name: p.name, at: l.at, text: l.text })))
    .filter((r) => r.at && Date.now() - new Date(r.at).getTime() < 8 * 864e5 && new Date(r.at).getTime() >= cutoff)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 20);
  const notes = team.filter((p) => (p.notes || "").trim()).map((p) => ({ name: p.name, notes: p.notes.trim() }));

  return (
    <section className="card recent-team-updates" data-recent-team-updates>
      <div className="card-head"><h3>Shift updates</h3><span className="chip soft">Admin</span></div>
      <p className="muted small">Latest saved updates and quick logs from the team, in America/Chicago time. This list updates as soon as someone saves, and also refreshes on its own.</p>
      {rows.length === 0 && notes.length === 0 && <p className="muted">No team updates in the last 7 days.</p>}
      {rows.length > 0 && (
        <ul className="team-update-log">
          {rows.map((r, i) => (
            <li key={r.name + r.at + i} data-team-update={`${r.name}|${r.at}`}>
              <span className="muted">{fmtDay(r.at)} {fmtTime(r.at)}</span>
              <strong>{r.name}</strong>
              <span>{r.text}</span>
            </li>
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <div className="team-running-notes">
          <p className="small"><strong>Current running shift notes</strong></p>
          <ul>
            {notes.map((n) => (
              <li key={n.name} data-team-notes={n.name}><strong>{n.name}</strong><span>{n.notes}</span></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
