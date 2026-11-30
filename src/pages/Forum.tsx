import { useState } from "react";
import { Player } from "@remotion/player";
import { FORUM_ITEMS } from "../data";
import { InspirationVideo, DURATION, FPS } from "../components/InspirationVideo";

export function dayIndex(d = new Date()) {
  const start = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d.getTime() - start.getTime()) / 86400000);
}

export default function Forum() {
  const today = dayIndex() % FORUM_ITEMS.length;
  const [pick, setPick] = useState(today);
  const item = FORUM_ITEMS[pick];
  const dateLabel = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const [filter, setFilter] = useState<string>("All");
  const types = ["All", "Bible", "Affirmation", "Quote", "Inspiration"];

  return (
    <div className="stack">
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
    </div>
  );
}
