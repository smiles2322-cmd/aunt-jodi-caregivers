import { lazy, Suspense, useEffect, useState } from "react";
import ChicagoClock from "./components/ChicagoClock";
import Home from "./pages/Home";
import Care from "./pages/Care";
import Training from "./pages/Training";
import Menu from "./pages/Menu";
import { IHome, ICare, IForum, ITraining, IMenu, ILock } from "./components/Icons";
import { useStore, boot, lock } from "./store";
import { refreshAll } from "./live";
import { MedRinger, MedLogged } from "./components/MedAlarms";
import Helper from "./components/Helper";

const Forum = lazy(() => import("./pages/Forum"));

const TABS = [
  { id: "home", label: "Home", Icon: IHome, title: "Home" },
  { id: "care", label: "Care", Icon: ICare, title: "Care" },
  { id: "forum", label: "Forum", Icon: IForum, title: "Forum" },
  { id: "training", label: "Training", Icon: ITraining, title: "Training" },
  { id: "menu", label: "Menu", Icon: IMenu, title: "Menu" },
] as const;

const initial = () => {
  const h = location.hash.replace("#", "");
  return TABS.some((t) => t.id === h) ? h : "home";
};

export default function App() {
  const [page, setPage] = useState<string>(initial);
  const s = useStore();
  useEffect(() => {
    boot();
    // Keep Jodi's dashboard (and every tab) current: live pulses, plus poll and refetch when the phone comes back.
    const tick = () => { if (document.visibilityState === "visible") refreshAll(); };
    const t = setInterval(tick, 30 * 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); window.removeEventListener("focus", tick); };
  }, []);
  useEffect(() => {
    const on = () => setPage(initial());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const go = (p: string) => { location.hash = p; setPage(p); window.scrollTo({ top: 0 }); };
  const tab = TABS.find((t) => t.id === page)!;
  const me = s.server?.me.name;
  const onShift = !!s.server?.mine.clock.some((c) => !c.out_at);

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <img src="/icons/caring-hands.svg" alt="" width={34} height={34} />
          <div>
            <p className="eyebrow">Aunt Jodi's Caregivers · <ChicagoClock /></p>
            <h1 className="serif">{tab.title}</h1>
          </div>
        </div>
        {me ? (
          <button className="who unlocked" onClick={() => { if (confirm(`Lock and switch caregiver? (${me})`)) { lock(); go("home"); } }} aria-label={`Unlocked as ${me}. Lock or switch caregiver`}>
            <span className="avatar">{me[0]}</span><span className="who-name">{me}</span><ILock width={15} height={15} />
            {onShift && <span className="dot" />}
          </button>
        ) : (
          <button className="who locked" onClick={() => go("home")} aria-label="Locked. Unlock on Home">
            <ILock width={16} height={16} /><span className="who-name">Unlock</span>
          </button>
        )}
      </header>
      {s.server && !s.server.me.must_change && <><MedRinger /><MedLogged /></>}
      <main key={page} className="page-anim">
        {page === "home" && <Home go={go} />}
        {page === "care" && <Care />}
        {page === "forum" && <Suspense fallback={<div className="video-skeleton" />}><Forum /></Suspense>}
        {page === "training" && <Training />}
        {page === "menu" && <Menu />}
      </main>
      <nav className="tabs" aria-label="Sections">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} className={page === id ? "active" : ""} onClick={() => go(id)} aria-current={page === id ? "page" : undefined}>
            <Icon /><span>{label}</span>
          </button>
        ))}
      </nav>
      <Helper page={page} />
    </div>
  );
}
