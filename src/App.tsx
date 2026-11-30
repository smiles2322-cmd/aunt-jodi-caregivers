import { lazy, Suspense, useEffect, useState } from "react";
import Home from "./pages/Home";
import Care from "./pages/Care";
import Training from "./pages/Training";
import Menu from "./pages/Menu";
import { IHome, ICare, IForum, ITraining, IMenu } from "./components/Icons";
import { useStore } from "./store";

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
  const [s] = useStore();
  useEffect(() => {
    const on = () => setPage(initial());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const go = (p: string) => { location.hash = p; setPage(p); window.scrollTo({ top: 0 }); };
  const tab = TABS.find((t) => t.id === page)!;
  const onShift = s.clock.some((c) => !c.outAt);

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <img src="/icons/caring-hands.svg" alt="" width={34} height={34} />
          <div>
            <p className="eyebrow">Aunt Jodi's Caregivers</p>
            <h1 className="serif">{tab.title}</h1>
          </div>
        </div>
        <button className="who" onClick={() => go("home")} aria-label="Caregiver">
          <span className="avatar">{s.caregiver[0]}</span>
          {onShift && <span className="dot" />}
        </button>
      </header>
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
    </div>
  );
}
