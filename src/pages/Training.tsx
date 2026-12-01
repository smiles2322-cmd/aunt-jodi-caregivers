import { useState } from "react";
import { TRAINING, type TrainingModule } from "../data";
import { useStore, fmtDay, act } from "../store";
import { IFlame, IHeartPulse, ICheck, IChevron } from "../components/Icons";
import Certificate from "../components/Certificate";

const PASS = 80;

export default function Training() {
  const s = useStore();
  const unlocked = !!s.server && !s.server.me.must_change;
  const me = s.server?.me.name;
  const [guest, setGuest] = useState<Record<string, { lessonsDone: number[]; quizScore?: number | null; passedAt?: string | null }>>({});
  const mine: Record<string, { lessonsDone: number[]; quizScore?: number | null; passedAt?: string | null }> = unlocked ? (s.server!.mine.training as any) : guest;
  const [open, setOpen] = useState<{ mod: TrainingModule; lesson: number | "quiz" } | null>(null);
  const passed = TRAINING.filter((m) => (mine[m.id]?.quizScore ?? 0) >= PASS).length;

  const markLesson = (mod: string, i: number) => {
    if (unlocked) { act("training", { module: mod, lessons: [i] }).catch(() => {}); return; }
    setGuest((g) => ({ ...g, [mod]: { ...(g[mod] || {}), lessonsDone: Array.from(new Set([...(g[mod]?.lessonsDone || []), i])) } }));
  };
  const saveQuiz = (mod: string, score: number) => {
    if (unlocked) { act("training", { module: mod, lessons: [], score }).catch(() => {}); return; }
    setGuest((g) => ({ ...g, [mod]: { ...(g[mod] || { lessonsDone: [] }), quizScore: Math.max(score, g[mod]?.quizScore ?? 0), passedAt: score >= PASS ? new Date().toISOString() : g[mod]?.passedAt } }));
  };

  return (
    <div className="stack">
      <section className="card progress-card">
        <div className="ring" style={{ ["--p" as any]: Math.round((passed / TRAINING.length) * 100) }}><span>{passed}/{TRAINING.length}</span></div>
        <div>
          <p className="eyebrow">Required Training{me ? ` · ${me}` : ""}</p>
          <h3 className="serif">{passed === TRAINING.length ? "All required training complete" : "Required for every caregiver"}</h3>
          <p className="muted small">Lessons and quizzes stay in the app. Pass with {PASS} percent.{unlocked ? "" : " Unlock on Home to save your progress."}</p>
        </div>
      </section>

      {TRAINING.map((mod) => {
        const p = mine[mod.id] || { lessonsDone: [] as number[] };
        const ld = p.lessonsDone?.length || 0;
        const ok = (p.quizScore ?? 0) >= PASS;
        const Icon = mod.id === "cpr" ? IHeartPulse : IFlame;
        return (
          <section key={mod.id} className="card module">
            <div className="module-head">
              <span className={"module-icon " + mod.id}><Icon width={24} height={24} /></span>
              <div>
                <h3 className="serif">{mod.name}</h3>
                <p className="muted small">{ok ? `Completed (${p.quizScore}%) · ${p.passedAt ? fmtDay(p.passedAt) : ""}` : p.quizScore != null ? `Last quiz ${p.quizScore}%. Review the lessons and try again.` : ld ? `${ld} of ${mod.lessons.length} lessons read` : `Not started. ${mod.lessons.length} lessons, then a quiz. Pass with ${PASS} percent.`}</p>
              </div>
              {ok && <span className="chip ok">Passed</span>}
            </div>
            <div className="bar"><span style={{ width: `${((ld + (ok ? 1 : 0)) / (mod.lessons.length + 1)) * 100}%` }} /></div>
            <ol className="lessons">
              {mod.lessons.map((l, i) => (
                <li key={l.title}>
                  <button onClick={() => { setOpen({ mod, lesson: i }); markLesson(mod.id, i); }}>
                    <span className={"num" + (p.lessonsDone?.includes(i) ? " done" : "")}>{p.lessonsDone?.includes(i) ? <ICheck width={13} height={13} /> : i + 1}</span>
                    <span>Lesson {i + 1}: {l.title}</span>
                    <IChevron width={16} height={16} />
                  </button>
                </li>
              ))}
            </ol>
            <button className="btn primary" onClick={() => setOpen({ mod, lesson: "quiz" })}>{ok ? "Retake quiz" : "Take quiz"}</button>
            {ok && unlocked && me && p.passedAt && (
              <Certificate info={{ name: me, module: mod.name, score: p.quizScore as number, at: p.passedAt }} compact />
            )}
          </section>
        );
      })}

      {open && <Sheet onClose={() => setOpen(null)}>
        {open.lesson === "quiz"
          ? <Quiz mod={open.mod} rec={mine[open.mod.id]} name={unlocked ? me : undefined} onDone={(sc) => saveQuiz(open.mod.id, sc)} />
          : <LessonView mod={open.mod} i={open.lesson} next={() => { const n = (open.lesson as number) + 1; if (n < open.mod.lessons.length) { setOpen({ mod: open.mod, lesson: n }); markLesson(open.mod.id, n); } else setOpen({ mod: open.mod, lesson: "quiz" }); }} />}
      </Sheet>}
    </div>
  );
}

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog">
        <div className="grab" />
        <button className="sheet-x" onClick={onClose} aria-label="Close">×</button>
        {children}
      </div>
    </div>
  );
}

function LessonView({ mod, i, next }: { mod: TrainingModule; i: number; next: () => void }) {
  const l = mod.lessons[i];
  return (
    <div>
      <p className="eyebrow">{mod.name} · Lesson {i + 1} of {mod.lessons.length}</p>
      <h2 className="serif sheet-title">{l.title}</h2>
      <p className="lesson-body">{l.body}</p>
      <button className="btn primary big" onClick={next}>{i + 1 < mod.lessons.length ? "Next lesson" : "Take the quiz"}</button>
    </div>
  );
}

function Quiz({ mod, rec, name, onDone }: { mod: TrainingModule; rec?: { quizScore?: number | null; passedAt?: string | null }; name?: string; onDone: (score: number) => void }) {
  const [ans, setAns] = useState<number[]>([]);
  const [score, setScore] = useState<number | null>(null);
  const justPassed = (score ?? 0) >= PASS;
  const passedAt = rec?.passedAt || (justPassed ? new Date().toISOString() : null);
  const shownScore = justPassed ? (score as number) : (rec?.quizScore ?? 0);
  const submit = () => {
    const right = mod.quiz.filter((q, i) => ans[i] === q.answer).length;
    const sc = Math.round((right / mod.quiz.length) * 100);
    setScore(sc); onDone(sc);
  };
  return (
    <div>
      <p className="eyebrow">{mod.name} · Quiz</p>
      <h2 className="serif sheet-title">{score == null ? "Check what you learned" : score >= PASS ? `Passed! ${score}%` : `${score}%. Review the lessons and try again.`}</h2>
      <ol className="quiz">
        {mod.quiz.map((q, qi) => (
          <li key={qi}>
            <p>{q.q}</p>
            {q.options.map((o, oi) => {
              const chosen = ans[qi] === oi;
              const cls = score != null ? (oi === q.answer ? " right" : chosen ? " wrong" : "") : chosen ? " chosen" : "";
              return <button key={oi} className={"opt" + cls} disabled={score != null} onClick={() => setAns((a) => { const n = [...a]; n[qi] = oi; return n; })}>{o}</button>;
            })}
          </li>
        ))}
      </ol>
      {score == null
        ? <button className="btn primary big" disabled={ans.filter((x) => x != null).length < mod.quiz.length} onClick={submit}>Submit quiz</button>
        : <button className="btn secondary big" onClick={() => { setAns([]); setScore(null); }}>Try again</button>}
      {justPassed && name && passedAt && (
        <Certificate info={{ name, module: mod.name, score: shownScore, at: passedAt }} />
      )}
      {justPassed && !name && <p className="small muted">Unlock on Home to save this score and to save or print your certificate.</p>}
    </div>
  );
}
