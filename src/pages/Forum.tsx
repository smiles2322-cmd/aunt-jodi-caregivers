import { useCallback, useEffect, useState } from "react";
import { Player } from "@remotion/player";
import { FORUM_ITEMS } from "../data";
import { InspirationVideo, DURATION, FPS } from "../components/InspirationVideo";
import { useStore, api, errText, fmtDay, fmtTime } from "../store";
import Unlock from "../components/Unlock";
import { ILock, IMsg } from "../components/Icons";

export function dayIndex(d = new Date()) {
  const start = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d.getTime() - start.getTime()) / 86400000);
}

type Reply = { id: string; author: string; body: string; at: string; mine: boolean };
type Post = Reply & { pinned: boolean; replies: Reply[] };
type TopicId = "daily" | "prayer" | "app";
const TOPICS: { id: TopicId; title: string; short: string; about: string }[] = [
  { id: "daily", title: "Daily inspiration", short: "Daily inspiration", about: "Bible verses, affirmations and encouragement for the team. Open to everyone." },
  { id: "prayer", title: "Prayer requests", short: "Prayer requests", about: "Share prayer requests for Aunt Jodi, your family, and each other. Only the care team can read this, after unlocking." },
  { id: "app", title: "The app (Technical issues, Q&A, suggestions, etc.)", short: "The app", about: "Something not working, a question about the app, or an idea to make it better? Post it here. Only the care team can read this, after unlocking." },
];

export default function Forum() {
  const [topic, setTopic] = useState<TopicId>(() => (sessionStorage.getItem("ajc-forum-topic") as TopicId) || "daily");
  const pickTopic = (t: TopicId) => { setTopic(t); sessionStorage.setItem("ajc-forum-topic", t); };
  const cur = TOPICS.find((t) => t.id === topic)!;
  return (
    <div className="stack">
      <nav className="topic-tabs" aria-label="Forum topics">
        {TOPICS.map((t) => (
          <button key={t.id} className={"topic-tab" + (t.id === topic ? " active" : "")} onClick={() => pickTopic(t.id)} aria-current={t.id === topic ? "page" : undefined}>
            {t.id !== "daily" && <ILock width={12} height={12} />}{t.short}
          </button>
        ))}
      </nav>
      {topic === "daily" ? <Inspiration /> : <Topic key={topic} id={topic} title={cur.title} about={cur.about} />}
    </div>
  );
}

function Topic({ id, title, about }: { id: "prayer" | "app"; title: string; about: string }) {
  const s = useStore();
  const srv = s.server;
  const unlocked = !!srv && !srv.me.must_change;
  const isAdmin = srv?.me.role === "admin";
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!unlocked) { setPosts(null); return; }
    try { const r = await api<{ posts: Post[] }>("forum", undefined, `?topic=${id}`); setPosts(r.posts); setErr(""); }
    catch (e) { setErr(errText(e)); }
  }, [id, unlocked]);
  useEffect(() => { load(); }, [load, srv?.me.name]);
  async function post(body: string, parent?: string) {
    setBusy(true); setErr("");
    try { await api("forum-post", { topic: id, body, parent }); await load(); if (parent) { setReply(""); setReplyTo(null); } else setDraft(""); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  }
  async function del(pid: string) { if (!confirm("Delete this post?")) return; try { await api("forum-delete", { id: pid }); await load(); } catch (e) { setErr(errText(e)); } }
  async function pin(pid: string, pinned: boolean) { try { await api("forum-pin", { id: pid, pinned }); await load(); } catch (e) { setErr(errText(e)); } }
  const jodiMsg = posts?.find((p) => p.pinned && p.author === "Jodi");

  return (
    <>
      <section className="card topic-head">
        <p className="eyebrow">Forum</p>
        <h3 className="serif">{title}</h3>
        <p className="muted">{about}</p>
        {!unlocked && <p className="notice-text"><ILock width={14} height={14} /> Unlock with your name and PIN to read and post. Posts are private to the care team.</p>}
      </section>
      {!unlocked ? <Unlock compact /> : (
        <>
          {id === "prayer" && (
            <section className={"card jodi-msg" + (jodiMsg ? "" : " empty")}>
              <div className="card-head"><h3>Jodi's message</h3>{jodiMsg && <span className="chip">Pinned</span>}</div>
              {jodiMsg ? <><p className="post-body serif">{jodiMsg.body}</p><p className="small muted">Jodi · {fmtDay(jodiMsg.at)} {fmtTime(jodiMsg.at)}</p></>
                : isAdmin ? <p className="muted small">Jodi, write your message for the team below, then tap <strong>Pin to top</strong> so it stays here.</p>
                : <p className="muted small">Jodi's message will appear here when she posts it.</p>}
            </section>
          )}
          <section className="card">
            <div className="card-head"><h3>New post</h3><span className="chip soft">as {srv!.me.name}</span></div>
            <textarea value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} placeholder={id === "prayer" ? "Share a prayer request" : "Describe the issue, question or suggestion"} />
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
                      <button className="link" onClick={() => { setReplyTo(replyTo === p.id ? null : p.id); setReply(""); }}>{id === "prayer" ? "Reply / I'm praying" : "Reply"}</button>
                      {isAdmin && <button className="link" onClick={() => pin(p.id, !p.pinned)}>{p.pinned ? "Unpin" : "Pin to top"}</button>}
                      {(p.mine || isAdmin) && <button className="link" onClick={() => del(p.id)}>Delete</button>}
                    </div>
                    {replyTo === p.id && (
                      <div className="reply-box">
                        <textarea value={reply} maxLength={2000} onChange={(e) => setReply(e.target.value)} placeholder={`Reply as ${srv!.me.name}`} />
                        <button className="btn primary" disabled={busy || !reply.trim()} onClick={() => post(reply, p.id)}>Send reply</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}

function Inspiration() {
  const today = dayIndex() % FORUM_ITEMS.length;
  const [pick, setPick] = useState(today);
  const item = FORUM_ITEMS[pick];
  const dateLabel = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const [filter, setFilter] = useState<string>("All");
  const types = ["All", "Bible", "Affirmation", "Quote", "Inspiration"];

  return (
    <>
      <section className="video-card">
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
          ? <button className="link" onClick={() => setPick(today)}>Back to today</button>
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
