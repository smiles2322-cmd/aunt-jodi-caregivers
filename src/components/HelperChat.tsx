import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, getStore } from "../store";
import type { Shift } from "../store";
import { getMeds, dueItems, MED_LABEL, dueText } from "../meds";
import { DAYS, time12 } from "../clockout";
import { search, type Doc, type Link } from "../helperSearch";
import { SpeakerIcon } from "./Helper";

type Msg = { from: "me" | "bot"; text: string; best?: Doc; related?: Doc[]; contact?: boolean };

/** Problem with the app? Tammy's phone and email, only for reporting app problems. */
export function AppHelpContact() {
  return (
    <div className="helper-contact">
      <p className="helper-hit-kind">Problem with the app? Contact Tammy</p>
      <p className="helper-contact-line">(346) 824-3316 · smiles2322@gmail.com</p>
      <div className="helper-actions">
        <a className="helper-btn main" href="tel:+13468243316">Call</a>
        <a className="helper-btn" href="sms:+13468243316">Text</a>
        <a className="helper-btn" href={"mailto:smiles2322@gmail.com?subject=" + encodeURIComponent("Aunt Jodi's Caregivers app issue")}>Email</a>
      </div>
    </div>
  );
}
const APP_PROBLEM = /\b(tammy|tammys|bug|bugs|problem|problems|broken|issue|issues|glitch|error|crash|crashing|e-?mails?|contact)\b|not working|doesn'?t work|isn'?t working|won'?t work|stopped working/i;
const HELP = /\bhelp\b/i;

export function navTo(l: Link) {
  try { if (l.sub) sessionStorage.setItem(l.tab === "care" ? "ajc-care-view" : "ajc-forum-view", l.sub); } catch { /* */ }
  if (location.hash.replace("#", "") !== l.tab) location.hash = l.tab;
  setTimeout(() => {
    if (l.subLabel) ([...document.querySelectorAll(".topic-tabs button")] as HTMLButtonElement[]).find((b) => (b.textContent || "").includes(l.subLabel!))?.click();
    setTimeout(() => {
      const f = l.find?.toLowerCase();
      const h = f ? ([...document.querySelectorAll("main h2, main h3")] as HTMLElement[]).find((e) => (e.textContent || "").toLowerCase().includes(f)) : null;
      if (h) h.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
      else window.scrollTo({ top: 0 });
    }, 120);
  }, 120);
}

const HELLO = [
  "Hi there! Ask me anything about the app, like \"forum\" or \"trash\".",
  "Hello, friend! Type a question or a word, and I'll find it in the app for you.",
  "What can I help you find? Try \"log a med\", \"sign the checklist\", or \"schedule\".",
];
const FOUND = ["Here's what I found!", "Ooh, I know this one!", "Got it! Here you go.", "Happy to help! Here's the best match."];
const NONE = [
  "Hmm, I couldn't find that one. Try other words, or look in Care for tasks and meds, Training for lessons, or Menu for settings.",
  "Oh no, I came up empty! Try a simpler word like \"meds\", \"update\" or \"clock\". Care, Training and Menu are good places to look too.",
];
const SUGGEST: Record<string, string[]> = {
  home: ["Where is the Forum?", "Emergency training", "How do I add an update?", "Whiteboard photo"],
  care: ["Where do I log a med?", "Sign the checklist", "Trash"],
  forum: ["Start a topic", "Prayer requests", "Daily inspiration"],
  training: ["How do I pass Training?", "CPR", "Fire safety"],
  menu: ["Change my PIN", "Home Screen", "Lock / switch"],
};

export default function HelperChat({ page, say, onClose, onMood, onSay, muted = false, onMute, face }: { page: string; say: number; onClose: () => void; onMood: (m: "happy" | "alert" | "thinking") => void; onSay?: (text: string) => void; muted?: boolean; onMute?: () => void; face: ReactNode }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ from: "bot", text: HELLO[say % HELLO.length] }]);
  const [q, setQ] = useState("");
  const [kb, setKb] = useState(0);
  const [vh, setVh] = useState(0);
  const shifts = useRef<Shift[] | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // Keep the chat box above the iPhone keyboard.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => { setKb(Math.max(0, window.innerHeight - vv.height - vv.offsetTop)); setVh(vv.height); };
    on(); vv.addEventListener("resize", on); vv.addEventListener("scroll", on);
    return () => { vv.removeEventListener("resize", on); vv.removeEventListener("scroll", on); };
  }, []);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [msgs, kb]);
  // Scribe answers out loud: say each new helper message once.
  const said = useRef(0);
  useEffect(() => {
    if (msgs.length <= said.current) return;
    said.current = msgs.length;
    const last = msgs[msgs.length - 1];
    if (last.from === "bot") onSay?.(last.text);
  }, [msgs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const srv = getStore().server;
    if (srv && !srv.me.must_change) api<Shift[]>("schedule").then((r) => { shifts.current = r; }).catch(() => { /* schedule stays in the FAQ */ });
  }, []);

  function live(): Doc[] {
    const out: Doc[] = [];
    const srv = getStore().server;
    if (!srv || srv.me.must_change) return out;
    for (const d of dueItems(getMeds())) out.push({ kind: "Live", title: "Next " + MED_LABEL[d.med] + " dose: " + dueText(d.due), keys: "med next due when dose " + d.med, text: (d.key === "lorazepam" ? "Lorazepam is every 8 hours" : "Hydrocodone or morphine, every 4 hours on the rotation") + ", only as the hospice order says.", link: { tab: "care", sub: "meds", subLabel: "Med Alarms", label: "Open Med Alarms" } });
    const now = new Date().toISOString().slice(0, 10);
    for (const s of shifts.current || []) {
      if (s.effective_until && s.effective_until < now) continue;
      out.push({ kind: "Live", title: DAYS[s.weekday] + " " + time12(s.start) + " to " + time12(s.end) + ": " + s.caregiver + (s.label ? " (" + s.label + ")" : ""), keys: "schedule shift who works work " + DAYS[s.weekday] + " " + s.caregiver + " " + (s.label || ""), text: "From the Work schedule on Home.", link: { tab: "home", find: "Work schedule", label: "Open Work schedule" } });
    }
    return out;
  }

  function ask(text: string) {
    const t = text.trim(); if (!t) return;
    const n = msgs.length;
    if (/\bpins?\b/i.test(t) && /\b(what|whats|tell|show|give|is)\b/i.test(t) && !/\b(change|forgot|forget|reset|new|lost)\b/i.test(t)) {
      setMsgs((m) => [...m, { from: "me", text: t }, { from: "bot", text: "PINs are private, so I never show them. To change yours, open Menu and tap Change my PIN. Forgot it? Ask Jodi for a temporary one.", best: undefined }]);
      onMood("alert"); setQ(""); return;
    }
    const hits = search(t, live());
    const seen = new Set<string>(); const top: Doc[] = [];
    for (const h of hits) { if (seen.has(h.doc.title)) continue; seen.add(h.doc.title); top.push(h.doc); if (top.length === 3) break; }
    if (APP_PROBLEM.test(t)) {
      // A problem with the app: show only the contact card, no search results.
      setMsgs((m) => [...m, { from: "me", text: t }, { from: "bot", text: "Something not working in the app? Tammy can help. Call, text or email her here.", contact: true }]);
      onMood("happy"); setQ(""); return;
    }
    if (HELP.test(t)) {
      setMsgs((m) => [...m, { from: "me", text: t }, { from: "bot", text: "Something not working in the app? Tammy can help. Call, text or email her here.", contact: true, best: top[0], related: top.slice(1, 3) }]);
      onMood("happy"); setQ(""); return;
    }
    const bot: Msg = top.length
      ? { from: "bot", text: FOUND[(say + n) % FOUND.length], best: top[0], related: top.slice(1) }
      : { from: "bot", text: NONE[(say + n) % NONE.length] };
    setMsgs((m) => [...m, { from: "me", text: t }, bot]);
    onMood(top.length ? "happy" : "thinking"); setQ("");
  }
  const go = (l: Link) => { onClose(); navTo(l); };

  const style = kb > 60 ? { bottom: kb + 8, maxHeight: Math.max(220, vh - 16) } : undefined;
  return (
    <div className="helper-chat" style={style} role="dialog" aria-label="Ask Scribe">
      <div className="helper-chat-head">
        <div className="helper-chat-title">{face}<p className="helper-who">Ask Scribe</p></div>
        <div className="helper-chat-tools">
          <button className="helper-btn" onClick={() => ask("Problem with the app")}>App problem?</button>
          {onMute && <button className="helper-btn" onClick={onMute} aria-pressed={muted}><SpeakerIcon muted={muted} />{muted ? "Unmute Scribe" : "Mute Scribe"}</button>}
          <button className="helper-btn" onClick={onClose} aria-label="Close the chat">Close</button>
        </div>
      </div>
      <div className="helper-chat-list" ref={list} aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={"helper-msg " + m.from}>
            <p>{m.text}</p>
            {m.contact && <AppHelpContact />}
            {m.best && (
              <div className="helper-hit">
                <p className="helper-hit-kind">{m.best.kind === "Live" ? "Right now" : m.best.kind}</p>
                <p className="helper-hit-title">{m.best.title}</p>
                {m.best.text && <p className="helper-hit-text">{m.best.text}</p>}
                <button className="helper-btn main" onClick={() => go(m.best!.link)}>{m.best.link.label}</button>
              </div>
            )}
            {!!m.related?.length && (
              <div className="helper-related">
                <p className="helper-hit-kind">Related</p>
                {m.related.map((d) => <button key={d.title} className="helper-link" onClick={() => go(d.link)}>{d.title}</button>)}
              </div>
            )}
          </div>
        ))}
        {msgs.length === 1 && (
          <div className="helper-suggest">{(SUGGEST[page] || SUGGEST.home).map((s) => <button key={s} className="helper-btn" onClick={() => ask(s)}>{s}</button>)}</div>
        )}
      </div>
      <form className="helper-chat-form" onSubmit={(e) => { e.preventDefault(); ask(q); input.current?.focus(); }}>
        <input ref={input} type="search" enterKeyHint="search" placeholder="Ask a question or search the app" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Ask a question or search the app" autoComplete="off" />
        <button className="helper-btn main" type="submit" disabled={!q.trim()}>Ask</button>
      </form>
    </div>
  );
}
