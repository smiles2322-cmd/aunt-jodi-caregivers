import { localDay, useLocalDay } from "../daily";
import { useCallback, useEffect, useRef, useState } from "react";
import { Player } from "@remotion/player";
import { FORUM_ITEMS } from "../data";
import { InspirationVideo, DURATION, FPS } from "../components/InspirationVideo";
import { useStore, api, errText, fmtDay, fmtTime, ApiError } from "../store";
import Unlock from "../components/Unlock";
import { ILock, IMsg, IChevron } from "../components/Icons";

/** Local-calendar day number (days since 1970-01-01 on this device's local date); advances at local midnight. */
export function dayIndex(d = new Date()) {
  return localDay(d);
}

type Reply = { id: string; author: string; body: string; at: string; mine: boolean };
type Post = Reply & { pinned: boolean; replies: Reply[] };
type TopicMeta = { slug: string; title: string; description: string; builtin: boolean; pinned: boolean; created_by: string | null; created_at: string; mine: boolean; posts?: number; last_at?: string };
type View = "daily" | "topics";
const VIEW_KEY = "ajc-forum-view", TOPIC_KEY = "ajc-forum-topic";
// Shown to locked visitors (names only; topic contents need a PIN).
const BUILTIN_PREVIEW = [
  { title: "Prayer requests", description: "Share prayer requests for Aunt Jodi, your family, and each other." },
  { title: "The app (Technical issues, Q&A, suggestions, etc.)", description: "Something not working, a question about the app, or an idea to make it better? Post it here." },
];

export default function Forum() {
  const [view, setView] = useState<View>(() => {
    const v = sessionStorage.getItem(VIEW_KEY); if (v === "daily" || v === "topics") return v;
    const old = sessionStorage.getItem(TOPIC_KEY); return old && old !== "daily" ? "topics" : "daily";
  });
  const pick = (v: View) => { setView(v); sessionStorage.setItem(VIEW_KEY, v); };
  return (
    <div className="stack">
      <nav className="topic-tabs two" aria-label="Forum sections">
        <button className={"topic-tab" + (view === "daily" ? " active" : "")} onClick={() => pick("daily")} aria-current={view === "daily" ? "page" : undefined}>Daily inspiration</button>
        <button className={"topic-tab" + (view === "topics" ? " active" : "")} onClick={() => pick("topics")} aria-current={view === "topics" ? "page" : undefined}><ILock width={12} height={12} /> Team topics</button>
      </nav>
      {view === "daily" ? <Inspiration /> : <Board />}
    </div>
  );
}

function Board() {
  const s = useStore();
  const unlocked = !!s.server && !s.server.me.must_change;
  const [open, setOpen] = useState<string>(() => { const t = sessionStorage.getItem(TOPIC_KEY) || ""; return t === "daily" ? "" : t; });
  const openTopic = (slug: string) => { setOpen(slug); sessionStorage.setItem(TOPIC_KEY, slug); window.scrollTo({ top: 0 }); };
  const [topics, setTopics] = useState<TopicMeta[] | null>(null);
  const [err, setErr] = useState("");
  const [creating, setCreating] = useState(false);
  const load = useCallback(async () => {
    if (!unlocked) { setTopics(null); return; }
    try { setTopics(await api<TopicMeta[]>("forum-topics")); setErr(""); } catch (e) { setErr(errText(e)); }
  }, [unlocked]);
  useEffect(() => { load(); }, [load, s.server?.me.name]);

  if (!unlocked) {
    return (
      <>
        <section className="card topic-head">
          <p className="eyebrow">Forum</p>
          <h3 className="serif">Team topics</h3>
          <p className="muted">Prayer requests, questions about the app, and any topic the care team starts.</p>
          <p className="notice-text"><ILock width={14} height={14} /> Unlock with your name and PIN to read, post, or start a new topic. Topics are private to the care team.</p>
          <ul className="topic-list locked">{BUILTIN_PREVIEW.map((t) => <li key={t.title} className="topic-card"><div><strong>{t.title}</strong><span className="small muted">{t.description}</span></div><ILock width={16} height={16} /></li>)}</ul>
        </section>
        <Unlock compact />
      </>
    );
  }
  if (open) return <Topic key={open} slug={open} onBack={() => { openTopic(""); load(); }} />;
  return (
    <>
      <section className="card topic-head">
        <div className="row-between"><p className="eyebrow">Forum · Team topics</p><span className="chip soft">{topics?.length ?? 0}</span></div>
        <h3 className="serif">Topic board</h3>
        <p className="muted">Pick a topic, or start a new one for the team.</p>
        <button className="btn primary" onClick={() => setCreating(true)}>+ New topic</button>
        {err && <p className="error" role="alert">{err}</p>}
      </section>
      <section className="card">
        {topics === null ? <p className="muted">Loading…</p> : (
          <ul className="topic-list">
            {topics.map((t) => (
              <li key={t.slug}>
                <button className="topic-card" onClick={() => openTopic(t.slug)}>
                  <div>
                    <strong>{t.title}</strong>
                    {t.description && <span className="small muted">{t.description}</span>}
                    <span className="small topic-sub">{t.posts} {t.posts === 1 ? "post" : "posts"}{t.last_at && t.posts ? ` · ${fmtDay(t.last_at)}` : ""}{t.created_by ? ` · started by ${t.created_by}` : ""}</span>
                  </div>
                  <span className="topic-badges">{t.pinned && <span className="chip">Pinned</span>}<IChevron width={16} height={16} /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {creating && <NewTopic onClose={() => setCreating(false)} onCreated={(slug) => { setCreating(false); load(); openTopic(slug); }} />}
    </>
  );
}

function NewTopic({ onClose, onCreated }: { onClose: () => void; onCreated: (slug: string) => void }) {
  const s = useStore();
  const [title, setTitle] = useState(""); const [desc, setDesc] = useState(""); const [body, setBody] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function create() {
    setErr(""); if (title.trim().length < 3) return setErr("Give the topic a title (3 to 80 characters).");
    setBusy(true);
    try { const r = await api<{ slug: string }>("forum-topic-create", { title, description: desc, body }); onCreated(r.slug); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  }
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet new-topic" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="New topic">
        <div className="grab" />
        <button className="sheet-x" onClick={onClose} aria-label="Close">×</button>
        <div>
          <p className="eyebrow">New topic · as {s.server?.me.name}</p>
          <h3 className="sheet-title">Start a topic</h3>
          <label className="field">Title<input type="text" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Weekend coverage" /></label>
          <label className="field">Short description <span className="muted small">(optional)</span><input type="text" value={desc} maxLength={200} onChange={(e) => setDesc(e.target.value)} placeholder="What is this topic for?" /></label>
          <label className="field">First post <span className="muted small">(optional)</span><textarea value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} placeholder="Start the conversation" /></label>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn primary big" disabled={busy || title.trim().length < 3} onClick={create}>{busy ? "Creating…" : "Create topic"}</button>
        </div>
      </div>
    </div>
  );
}

function Topic({ slug, onBack }: { slug: string; onBack: () => void }) {
  const s = useStore();
  const srv = s.server!;
  const isAdmin = srv.me.role === "admin";
  const [meta, setMeta] = useState<TopicMeta | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const backRef = useRef(onBack); backRef.current = onBack;
  const load = useCallback(async () => {
    try { const r = await api<{ meta: TopicMeta; posts: Post[] }>("forum", undefined, `?topic=${encodeURIComponent(slug)}`); setMeta(r.meta); setPosts(r.posts); setErr(""); }
    catch (e) { if (e instanceof ApiError && e.code === "not_found") backRef.current(); else setErr(errText(e)); }
  }, [slug]);
  useEffect(() => { load(); }, [load]);
  async function post(body: string, parent?: string) {
    setBusy(true); setErr("");
    try { await api("forum-post", { topic: slug, body, parent }); await load(); if (parent) { setReply(""); setReplyTo(null); } else setDraft(""); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  }
  async function del(pid: string) { if (!confirm("Delete this post?")) return; try { await api("forum-delete", { id: pid }); await load(); } catch (e) { setErr(errText(e)); } }
  async function pin(pid: string, pinned: boolean) { try { await api("forum-pin", { id: pid, pinned }); await load(); } catch (e) { setErr(errText(e)); } }
  async function pinTopic() { try { await api("forum-topic-pin", { topic: slug, pinned: !meta?.pinned }); await load(); } catch (e) { setErr(errText(e)); } }
  async function delTopic() {
    if (!confirm(`Delete the topic "${meta?.title}" and all its posts?${meta?.builtin ? " This is a built-in topic." : ""}`)) return;
    try { await api("forum-topic-delete", { topic: slug }); onBack(); } catch (e) { setErr(errText(e)); }
  }
  const jodiMsg = posts?.find((p) => p.pinned && p.author === "Jodi");
  const canDeleteTopic = !!meta && (isAdmin || (meta.mine && !meta.builtin));

  return (
    <>
      <button className="link back-link" onClick={onBack}><IChevron width={14} height={14} style={{ transform: "rotate(180deg)" }} /> All topics</button>
      <section className="card topic-head">
        <p className="eyebrow">Forum{meta?.created_by ? ` · started by ${meta.created_by}` : ""}</p>
        <h3 className="serif">{meta?.title || "…"}</h3>
        {meta?.description && <p className="muted">{meta.description}</p>}
        {(isAdmin || canDeleteTopic) && (
          <div className="post-actions">
            {isAdmin && <button className="link" onClick={pinTopic}>{meta?.pinned ? "Unpin topic" : "Pin topic"}</button>}
            {canDeleteTopic && <button className="link" onClick={delTopic}>Delete topic</button>}
          </div>
        )}
      </section>
      {slug === "prayer" && (
        <section className={"card jodi-msg" + (jodiMsg ? "" : " empty")}>
          <div className="card-head"><h3>Jodi's message</h3>{jodiMsg && <span className="chip">Pinned</span>}</div>
          {jodiMsg ? <><p className="post-body serif">{jodiMsg.body}</p><p className="small muted">Jodi · {fmtDay(jodiMsg.at)} {fmtTime(jodiMsg.at)}</p></>
            : isAdmin ? <p className="muted small">Jodi, paste or write your message for the team below, tap <strong>Post</strong>, then tap <strong>Pin to top</strong> so it stays here.</p>
            : <p className="muted small">Jodi's message will appear here when she posts it.</p>}
        </section>
      )}
      <section className="card">
        <div className="card-head"><h3>New post</h3><span className="chip soft">as {srv.me.name}</span></div>
        <textarea value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} placeholder={slug === "prayer" ? "Share a prayer request" : slug === "app" ? "Describe the issue, question or suggestion" : "Write a post"} />
        <button className="btn primary" disabled={busy || !draft.trim()} onClick={() => post(draft)}><IMsg /> Post</button>
        {err && <p className="error" role="alert">{err}</p>}
      </section>
      <section className="card">
        <div className="card-head"><h3>Posts</h3><span className="chip soft">{posts?.length ?? 0}</span></div>
        {posts === null ? <p className="muted">Loading…</p> : posts.length === 0 ? <p className="muted">No posts yet. Be the first.</p> : (
          <ul className="posts">
            {posts.map((p) => (
              <li key={p.id} className={"post" + (p.pinned ? " pinned" : "")}>
                <div className="post-meta"><span className="avatar">{p.author[0]}</span><strong>{p.author}</strong><span className="small muted">{fmtDay(p.at)} {fmtTime(p.at)}</span>{p.pinned && <span className="chip">Pinned</span>}</div>
                <p className="post-body">{p.body}</p>
                {p.replies.length > 0 && (
                  <ul className="replies">{p.replies.map((r) => (
                    <li key={r.id}><div className="post-meta"><strong>{r.author}</strong><span className="small muted">{fmtDay(r.at)} {fmtTime(r.at)}</span></div><p className="post-body">{r.body}</p>
                      {(r.mine || isAdmin) && <button className="link small" onClick={() => del(r.id)}>Delete</button>}</li>
                  ))}</ul>
                )}
                <div className="post-actions">
                  <button className="link" onClick={() => { setReplyTo(replyTo === p.id ? null : p.id); setReply(""); }}>{slug === "prayer" ? "Reply / I'm praying" : "Reply"}</button>
                  {isAdmin && <button className="link" onClick={() => pin(p.id, !p.pinned)}>{p.pinned ? "Unpin" : "Pin to top"}</button>}
                  {(p.mine || isAdmin) && <button className="link" onClick={() => del(p.id)}>Delete</button>}
                </div>
                {replyTo === p.id && (
                  <div className="reply-box">
                    <textarea value={reply} maxLength={2000} onChange={(e) => setReply(e.target.value)} placeholder={`Reply as ${srv.me.name}`} />
                    <button className="btn primary" disabled={busy || !reply.trim()} onClick={() => post(reply, p.id)}>Send reply</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Inspiration() {
  const day = useLocalDay();
  const today = day % FORUM_ITEMS.length;
  const [chosen, setPick] = useState<number | null>(null); // null = follow today's rotation
  const pick = chosen ?? today;
  const item = FORUM_ITEMS[pick];
  const dateLabel = new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" });
  const [filter, setFilter] = useState<string>("All");
  const types = ["All", "Bible", "Affirmation", "Quote", "Inspiration"];

  return (
    <>
      <section className="video-card" data-today={today}>
        <Player
          key={pick}
          component={InspirationVideo}
          inputProps={{ item, dateLabel }}
          durationInFrames={DURATION}
          fps={FPS}
          compositionWidth={720}
          compositionHeight={720}
          style={{ width: "100%", aspectRatio: "1 / 1", borderRadius: 22, overflow: "hidden" }}
          autoPlay
          loop
          initiallyMuted
          acknowledgeRemotionLicense
        />
      </section>
      <div className="row-between">
        <p className="eyebrow">Daily inspiration</p>
        {pick !== today
          ? <button className="link" onClick={() => setPick(null)}>Back to today</button>
          : <button className="link" onClick={() => setPick((today + 1) % FORUM_ITEMS.length)}>Another</button>}
      </div>

      <section className="card">
        <div className="card-head"><h3>Encouragement for the team</h3><span className="chip soft">{FORUM_ITEMS.length}</span></div>
        <div className="pills scroll">
          {types.map((t) => <button key={t} className={"pill small" + (filter === t ? " active" : "")} onClick={() => setFilter(t)}>{t}</button>)}
        </div>
        <ul className="quotes">
          {FORUM_ITEMS.map((q, i) => ({ q, i })).filter(({ q }) => filter === "All" || q.type === filter).map(({ q, i }) => (
            <li key={i} className={"quote" + (i === pick ? " current" : "")} onClick={() => { setPick(i); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
              <span className={"tag " + q.type.toLowerCase()}>{q.type}</span>
              <p className="serif">{q.text}</p>
              {q.ref && <span className="ref">{q.ref}</span>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
