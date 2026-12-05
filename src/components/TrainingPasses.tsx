import { useEffect, useState } from "react";
import { TRAINING } from "../data";
import { useStore } from "../store";
import { ctLongDate, fmtTimeZ } from "../tz";

const PASS = 80;
const stamp = (iso?: string | null) => (iso ? `${ctLongDate(new Date(iso))} · ${fmtTimeZ(iso)}` : "");

type ModRow = { id: string; name?: string; score: number | null; passed: boolean; passed_at: string | null; lessons_done?: number[] };
type PersonRow = { name: string; role: string; modules: ModRow[] };
type Report = { at: string; pass_score: number; modules: { id: string; name: string }[]; caregivers: PersonRow[] };

/** Jodi-only: who has passed each required quiz, their score and completion time in CST, and what's still pending. */
export default function TrainingPasses() {
  const s = useStore();
  const [report, setReport] = useState<Report | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const r = await fetch("/api/admin/training", { credentials: "same-origin", cache: "no-store" });
        const d = await r.json().catch(() => ({}));
        if (r.status === 401 || r.status === 403) { if (!cancelled) setErr("Only Jodi can see training passes."); return; }
        if (!r.ok) throw new Error(d.error || `error ${r.status}`);
        if (!cancelled) { setReport(d as Report); setErr(""); }
      } catch (e) {
        // Fall back to the team data already on this screen so Jodi still sees passes if the extra endpoint hiccups.
        if (cancelled) return;
        const team = s.server?.team || [];
        setReport({
          at: new Date().toISOString(), pass_score: PASS,
          modules: TRAINING.map((m) => ({ id: m.id, name: m.name })),
          caregivers: team.map((p) => ({
            name: p.name, role: p.role || "caregiver",
            modules: TRAINING.map((m) => {
              const t = p.training?.[m.id];
              const score = t?.quizScore ?? null;
              return { id: m.id, name: m.name, score, passed: (score ?? 0) >= PASS, passed_at: t?.passedAt || null, lessons_done: t?.lessonsDone };
            }),
          })),
        });
        setErr("");
      }
    }
    load();
    const tick = () => { if (document.visibilityState === "visible") load(); };
    const t = setInterval(tick, 30 * 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("ajc-live", tick);
    return () => { cancelled = true; clearInterval(t); document.removeEventListener("visibilitychange", tick); window.removeEventListener("focus", tick); window.removeEventListener("ajc-live", tick); };
  }, [s.server?.team]);

  const mods = report?.modules?.length ? report.modules : TRAINING.map((m) => ({ id: m.id, name: m.name }));
  const people = report?.caregivers || [];
  const recent = people.flatMap((p) =>
    (p.modules || []).filter((m) => m.passed && m.passed_at && Date.now() - new Date(m.passed_at).getTime() < 14 * 864e5)
      .map((m) => ({ name: p.name, module: mods.find((x) => x.id === m.id)?.name || m.id, score: m.score, at: m.passed_at! }))
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
  );

  return (
    <section className="card training-passes" data-training-passes>
      <div className="card-head"><h3>Training &amp; Quiz Passes</h3><span className="chip soft">Admin</span></div>
      <p className="muted small">Required quizzes (pass with {PASS}%). Scores and completion times are America/Chicago.</p>
      {recent.length > 0 && (
        <ul className="pass-notices" aria-live="polite">
          {recent.map((r, i) => (
            <li key={r.name + r.module + i} className="pass-notice">
              <strong>{r.name}</strong> passed {r.module} with <strong>{r.score}%</strong> on {stamp(r.at)}.
            </li>
          ))}
        </ul>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      <div className="pass-table-wrap">
        <table className="pass-table">
          <thead>
            <tr>
              <th>Caregiver</th>
              {mods.map((m) => <th key={m.id}>{m.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.name}>
                <td><strong>{p.name}</strong>{p.role === "admin" ? " · admin" : ""}</td>
                {mods.map((m) => {
                  const row = (p.modules || []).find((x) => x.id === m.id);
                  if (row?.passed) return <td key={m.id} className="ok"><span className="chip ok">Passed {row.score}%</span><br /><span className="small muted">{stamp(row.passed_at)}</span></td>;
                  if (row?.score != null) return <td key={m.id}>Last {row.score}% · not yet passed</td>;
                  const n = row?.lessons_done?.length || 0;
                  return <td key={m.id} className="pending">{n ? `${n} lessons started` : "Pending"}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
