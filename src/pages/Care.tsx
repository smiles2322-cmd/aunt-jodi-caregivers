import { useMemo, useState } from "react";
import { CARE_NOTES, CHECKLIST_SECTIONS } from "../data";
import { useStore, uid, fmtDay, fmtTime } from "../store";
import SignaturePad from "../components/SignaturePad";
import { smsLink } from "../sms";
import { ICheck, IChevron, IMsg, IPen } from "../components/Icons";

const key = (sec: string, i: number) => `${sec}|${i}`;
const TOTAL = CHECKLIST_SECTIONS.reduce((n, s) => n + s.items.length, 0);

export default function Care() {
  const [s, set] = useStore();
  const me = s.caregiver;
  const [initials, setInitials] = useState(s.initials[me] || "");
  const [sig, setSig] = useState(s.signatureImg[me] || "");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [vouch, setVouch] = useState(false);
  const [openSec, setOpenSec] = useState<Record<string, boolean>>({ daily: true });
  const [last, setLast] = useState<string | null>(null);
  const done = useMemo(() => Object.entries(s.checklist).filter(([, v]) => v).length, [s.checklist]);
  const pct = Math.round((done / TOTAL) * 100);
  const savedInit = s.initials[me];

  const toggle = (k: string) => set((x) => ({ ...x, checklist: { ...x.checklist, [k]: !x.checklist[k] } }));
  const saveSig = () => set((x) => ({ ...x, initials: { ...x.initials, [me]: initials.trim() }, signatureImg: { ...x.signatureImg, [me]: sig } }));

  function sign() {
    if (!s.initials[me]) return alert("Please save initials first.");
    if (!vouch) return alert("Tick the box to vouch that you did the checklist for this shift.");
    const checked = Object.entries(s.checklist).filter(([, v]) => v).map(([k]) => k);
    const rec = { id: uid(), caregiver: me, initials: s.initials[me], signature: s.signatureImg[me], date: new Date().toLocaleDateString(), start, end, at: new Date().toISOString(), done: checked.length, total: TOTAL, checked };
    set((x) => ({ ...x, signatures: [...x.signatures, rec], checklist: {} }));
    setLast(`Signed by ${rec.initials} (${me}) on ${rec.date}. ${rec.done} of ${TOTAL} tasks checked.`);
    setVouch(false);
  }
  const summary = (r = s.signatures[s.signatures.length - 1]) =>
    r ? `${r.caregiver} (${r.initials}) signed Aunt Jodi's checklist on ${r.date}${r.start ? `, shift ${r.start}–${r.end}` : ""}: ${r.done} of ${r.total} tasks done.` : "";

  return (
    <div className="stack">
      <section className="card progress-card">
        <div className="ring" style={{ ["--p" as any]: pct }}><span>{pct}%</span></div>
        <div>
          <p className="eyebrow">This shift</p>
          <h3 className="serif">{done} of {TOTAL} tasks</h3>
          <p className="muted small">{CHECKLIST_SECTIONS.length} sections · checks save on this phone as you go.</p>
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h3>Sign and add initials</h3>{savedInit && <span className="chip ok">Saved: {savedInit}</span>}</div>
        <p className="muted">Do this once. Then the checklist can be signed with one tap.</p>
        <input type="text" value={initials} maxLength={5} onChange={(e) => setInitials(e.target.value.toUpperCase())} placeholder="Initials" aria-label="Initials" />
        <SignaturePad value={sig} onChange={setSig} />
        <button className="btn primary" onClick={saveSig}><IPen /> Save signature and initials</button>
        <p className="small muted">{savedInit ? `Saved: ${savedInit}` : "No initials saved yet."}</p>
      </section>

      <section className="card flush">
        <div className="card-head pad"><h3>Aunt Jodi's caregiver checklist</h3></div>
        {CHECKLIST_SECTIONS.map((sec) => {
          const n = sec.items.filter((_, i) => s.checklist[key(sec.title, i)]).length;
          const isOpen = openSec[sec.id] ?? false;
          return (
            <div key={sec.id} className={"acc" + (isOpen ? " open" : "")}>
              <button className="acc-head" onClick={() => setOpenSec((o) => ({ ...o, [sec.id]: !isOpen }))} aria-expanded={isOpen}>
                <span className="acc-title">{sec.title}</span>
                <span className={"chip " + (n === sec.items.length ? "ok" : "soft")}>{n}/{sec.items.length}</span>
                <IChevron className="acc-chev" width={18} height={18} />
              </button>
              {isOpen && (
                <ul className="checks">
                  {sec.items.map((item, i) => {
                    const k = key(sec.title, i), on = !!s.checklist[k];
                    return (
                      <li key={k}>
                        <label className={"check" + (on ? " on" : "")}>
                          <input type="checkbox" checked={on} onChange={() => toggle(k)} />
                          <span className="box"><ICheck width={14} height={14} /></span>
                          <span>{item}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
        <div className="pad notes">
          {CARE_NOTES.map((n) => <p key={n} className="note">{n}</p>)}
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h3>Sign the checklist</h3></div>
        <p className="muted">{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
        <div className="two">
          <label className="field">Shift starts<input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="field">Shift ends<input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        <label className={"check vouch" + (vouch ? " on" : "")}>
          <input type="checkbox" checked={vouch} onChange={() => setVouch(!vouch)} />
          <span className="box"><ICheck width={14} height={14} /></span>
          <span>I vouch that I did the checklist for this shift.</span>
        </label>
        <div className="sig-preview">
          {s.signatureImg[me] ? <img src={s.signatureImg[me]} alt="Saved signature" /> : <span className="muted small">No signature saved yet</span>}
          <span className="initials">{savedInit || "—"}</span>
        </div>
        <button className="btn primary big" onClick={sign}>Sign and Send</button>
        {last && (
          <div className="notice inline">
            <p>{last}</p>
            <a className="btn secondary" href={smsLink(summary())}><IMsg /> Text Jodi the signed checklist</a>
          </div>
        )}
      </section>

      {s.signatures.length > 0 && (
        <section className="card">
          <div className="card-head"><h3>Signed history</h3><span className="chip soft">{s.signatures.length}</span></div>
          <ul className="sig-history">
            {[...s.signatures].reverse().slice(0, 20).map((r) => (
              <li key={r.id}>
                <div><strong>{r.caregiver}</strong> <span className="muted">· {r.initials}</span><br /><span className="small muted">{fmtDay(r.at)} {fmtTime(r.at)}{r.start ? ` · ${r.start}–${r.end}` : ""} · {r.done}/{r.total || TOTAL}</span></div>
                {r.signature && <img src={r.signature} alt="" />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
