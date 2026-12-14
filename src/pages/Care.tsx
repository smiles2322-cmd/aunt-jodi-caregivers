import { useEffect, useMemo, useRef, useState } from "react";
import { CARE_NOTES, CHECKLIST_SECTIONS, CHECKLIST_TOTAL as ALL_TOTAL, DAY_ONLY_ITEMS, isDayShiftStart } from "../data";
import { ct } from "../tz";
import { useStore, act, api, refresh, fmtDay, fmtTime, errText } from "../store";
import SignaturePad from "../components/SignaturePad";
import Unlock from "../components/Unlock";
import Recipes from "./Recipes";
import MedAlarms from "../components/MedAlarms";
import PureWick from "../components/PureWick";
import { smsLink } from "../sms";
import { ICheck, IChevron, IMsg, IPen, ILock } from "../components/Icons";

const key = (sec: string, i: number) => `${sec}|${i}`;

export const CARE_VIEW_KEY = "ajc-care-view";

export default function Care() {
  type V = "checklist" | "meds" | "recipes" | "purewick";
  const [view, setView] = useState<V>(() => { const v = sessionStorage.getItem(CARE_VIEW_KEY); return v === "recipes" || v === "meds" || v === "purewick" ? v : "checklist"; });
  const pick = (v: V) => { setView(v); sessionStorage.setItem(CARE_VIEW_KEY, v); };
  return (
    <div className="stack">
      <nav className="topic-tabs four" aria-label="Care sections">
        <button className={"topic-tab" + (view === "checklist" ? " active" : "")} onClick={() => pick("checklist")} aria-current={view === "checklist" ? "page" : undefined}>Checklist</button>
        <button className={"topic-tab" + (view === "meds" ? " active" : "")} onClick={() => pick("meds")} aria-current={view === "meds" ? "page" : undefined}>Med Alarms</button>
        <button className={"topic-tab" + (view === "recipes" ? " active" : "")} onClick={() => pick("recipes")} aria-current={view === "recipes" ? "page" : undefined}>Recipes</button>
        <button className={"topic-tab" + (view === "purewick" ? " active" : "")} onClick={() => pick("purewick")} aria-current={view === "purewick" ? "page" : undefined}>PureWick</button>
      </nav>
      {view === "recipes" ? <Recipes /> : view === "meds" ? <MedAlarms /> : view === "purewick" ? <PureWick /> : <Checklist />}
    </div>
  );
}

function Checklist() {
  const s = useStore();
  if (!s.server || s.server.me.must_change) {
    return (
      <>
        <section className="card">
          <div className="card-head"><h3>Aunt Jodi's caregiver checklist</h3><span className="chip soft"><ILock width={13} height={13} /> Locked</span></div>
          <p className="muted">Unlock with your PIN to open your checklist, sign it, and see your history.</p>
          <ul className="locked-list">{CHECKLIST_SECTIONS.map((c) => <li key={c.id}><span>{c.title}</span><span className="chip soft">{c.items.length}</span></li>)}</ul>
          <p className="small muted">{CHECKLIST_SECTIONS.length} sections · {ALL_TOTAL} tasks</p>
        </section>
        {!s.server && <Unlock compact />}
      </>
    );
  }
  return <CareUnlocked />;
}

function CareUnlocked() {
  const s = useStore();
  const srv = s.server!;
  const me = srv.me.name;
  const mine = srv.mine;
  const [checked, setChecked] = useState<Record<string, boolean>>(mine.checklist || {});
  // Day-only items show when the current shift started in the daytime (clock-in time, or now if not clocked in).
  const shiftStart = mine.clock.find((c) => !c.out_at);
  const sc = ct(shiftStart ? new Date(shiftStart.in_at) : new Date());
  const isDay = isDayShiftStart(sc.h, sc.mi);
  const shown = (item: string) => isDay || !DAY_ONLY_ITEMS.includes(item);
  const TOTAL = ALL_TOTAL - (isDay ? 0 : DAY_ONLY_ITEMS.length);
  const [initials, setInitials] = useState(mine.initials || "");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [vouch, setVouch] = useState(false);
  const [openSec, setOpenSec] = useState<Record<string, boolean>>({ daily: true });
  const [last, setLast] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => { setChecked(mine.checklist || {}); }, [mine.checklist]);
  const done = useMemo(() => Object.values(checked).filter(Boolean).length, [checked]);
  const pct = Math.round((done / TOTAL) * 100);
  const savedInit = mine.initials;

  // One save path for every checklist change: a single box or a whole section.
  const save = (next: Record<string, boolean>) => {
    setChecked(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => api("checklist", { checked: next }).catch((e) => setErr(errText(e))), 350);
  };
  const toggle = (k: string) => {
    const next = { ...checked, [k]: !checked[k] };
    if (!next[k]) delete next[k];
    save(next);
  };
  // Select all / Unselect all for the items shown in one section.
  const setAll = (keys: string[], on: boolean) => {
    const next = { ...checked };
    for (const k of keys) { if (on) next[k] = true; else delete next[k]; }
    save(next);
  };
  const saveSig = () => act("profile", { initials: initials.trim(), signature: mine.signature_img || "" }).then(() => setErr("")).catch((e) => setErr(errText(e)));
  const saveNewSig = (signature: string) => act("profile", { initials: initials.trim(), signature });

  async function sign() {
    setErr("");
    if (!savedInit) return setErr("Please save initials first.");
    if (!vouch) return setErr("Tick the box to vouch that you did the checklist for this shift.");
    try {
      window.clearTimeout(timer.current);
      await api("checklist", { checked });
      const date = new Date().toLocaleDateString(undefined, { timeZone: "America/Chicago" });
      const r = await api<{ done: number }>("sign", { date, start, end, total: TOTAL });
      await refresh();
      setLast(`Signed by ${savedInit} (${me}) on ${date}. ${r.done} of ${TOTAL} tasks checked.`);
      setVouch(false);
    } catch (e) { setErr(errText(e)); }
  }
  const latest = mine.signatures[0];
  const summary = latest ? `${me} (${latest.initials}) signed Aunt Jodi's checklist on ${latest.shift_date}${latest.start_time ? `, shift ${latest.start_time}–${latest.end_time}` : ""}: ${latest.done} of ${latest.total} tasks done.` : "";

  return (
    <>
      <section className="card progress-card">
        <div className="ring" style={{ ["--p" as any]: pct }}><span>{pct}%</span></div>
        <div>
          <p className="eyebrow">{me} · this shift</p>
          <h3 className="serif">{done} of {TOTAL} tasks</h3>
          <p className="muted small">{CHECKLIST_SECTIONS.length} sections · checks save to your private record as you go.</p>
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h3>Sign and add initials</h3>{savedInit && <span className="chip ok">Saved: {savedInit}</span>}</div>
        <p className="muted">Do this once. Then the checklist can be signed with one tap.</p>
        <input type="text" value={initials} maxLength={5} onChange={(e) => setInitials(e.target.value.toUpperCase())} placeholder="Initials" aria-label="Initials" />
        <SignaturePad saved={mine.signature_img} onSave={saveNewSig} />
        <button className="btn primary" onClick={saveSig}><IPen /> Save signature and initials</button>
        <p className="small muted">{savedInit ? `Saved: ${savedInit}` : "No initials saved yet."}</p>
      </section>

      <section className="card flush">
        <div className="card-head pad"><h3>Aunt Jodi's caregiver checklist</h3></div>
        {CHECKLIST_SECTIONS.map((sec) => {
          const vis = sec.items.filter(shown);
          const n = sec.items.filter((it, i) => shown(it) && checked[key(sec.title, i)]).length;
          const isOpen = openSec[sec.id] ?? false;
          return (
            <div key={sec.id} className={"acc" + (isOpen ? " open" : "")}>
              <button className="acc-head" onClick={() => setOpenSec((o) => ({ ...o, [sec.id]: !isOpen }))} aria-expanded={isOpen}>
                <span className="acc-title">{sec.title}</span>
                <span className={"chip " + (n === vis.length ? "ok" : "soft")}>{n}/{vis.length}</span>
                <IChevron className="acc-chev" width={18} height={18} />
              </button>
              {isOpen && vis.length > 0 && (() => {
                const keys = sec.items.map((it, i) => (shown(it) ? key(sec.title, i) : "")).filter(Boolean);
                const all = n === vis.length;
                return (
                  <div className="checks-all">
                    <button className="btn secondary small" onClick={() => setAll(keys, !all)}>{all ? "Unselect all" : "Select all"}</button>
                  </div>
                );
              })()}
              {isOpen && (
                <ul className="checks">
                  {sec.items.map((item, i) => {
                    if (!shown(item)) return null;
                    const k = key(sec.title, i), on = !!checked[k];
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
        <p className="muted">{new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", weekday: "long", month: "long", day: "numeric" })}</p>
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
          {mine.signature_img ? <img src={mine.signature_img} alt="Saved signature" /> : <span className="muted small">No signature saved yet</span>}
          <span className="initials">{savedInit || "—"}</span>
        </div>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary big" onClick={sign}>Sign and Send</button>
        {last && (
          <div className="notice inline">
            <p>{last}</p>
            <a className="btn secondary" href={smsLink(summary, srv.jodi_sms)}><IMsg /> Text Jodi the signed checklist</a>
          </div>
        )}
      </section>

      {mine.signatures.length > 0 && (
        <section className="card">
          <div className="card-head"><h3>My signed history</h3><span className="chip soft">{mine.signatures.length}</span></div>
          <ul className="sig-history">
            {mine.signatures.slice(0, 20).map((r) => (
              <li key={r.id}>
                <div><strong>{me}</strong> <span className="muted">· {r.initials}</span><br /><span className="small muted">{fmtDay(r.at)} {fmtTime(r.at)}{r.start_time ? ` · ${r.start_time}–${r.end_time}` : ""} · {r.done}/{r.total}</span></div>
                {r.signature_img && <img src={r.signature_img} alt="" />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
