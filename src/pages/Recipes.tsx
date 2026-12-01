import { useState } from "react";
import { RECIPE_SECTIONS, EXERCISES, EXERCISE_BASICS, LOW_GI, LOW_GI_TIPS, HEART, HEART_TIPS, type MealGroup, type RecipeSection } from "../recipes";
import { IChevron } from "../components/Icons";

type Sec = RecipeSection["id"];
export const RECIPES_SEC_KEY = "ajc-recipes-sec";

export default function Recipes() {
  const [sec, setSec] = useState<Sec>(() => (sessionStorage.getItem(RECIPES_SEC_KEY) as Sec) || "exercise");
  const pick = (s: Sec) => { setSec(s); sessionStorage.setItem(RECIPES_SEC_KEY, s); };
  const cur = RECIPE_SECTIONS.find((r) => r.id === sec) || RECIPE_SECTIONS[0];
  return (
    <>
      <nav className="pills recipe-pills" aria-label="Recipe sections">
        {RECIPE_SECTIONS.map((r) => (
          <button key={r.id} className={"pill small" + (r.id === cur.id ? " active" : "")} onClick={() => pick(r.id)} aria-current={r.id === cur.id ? "page" : undefined}>{r.tab}</button>
        ))}
      </nav>
      <section className="card recipe-head" data-section={cur.id}>
        <p className="eyebrow">Recipes</p>
        <h3 className="serif">{cur.title}</h3>
        <p className="muted">{cur.intro}</p>
        <p className="safety">{cur.note}</p>
      </section>
      {cur.id === "exercise" && <Exercises />}
      {cur.id === "lowgi" && <Meals groups={LOW_GI} tips={LOW_GI_TIPS} />}
      {cur.id === "heart" && <Meals groups={HEART} tips={HEART_TIPS} />}
    </>
  );
}

function Exercises() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <>
      <section className="card">
        <div className="card-head"><h3>Before you start</h3></div>
        <ul className="tips">{EXERCISE_BASICS.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>
      <section className="card flush">
        <div className="card-head pad"><h3>Moves</h3><span className="chip soft">{EXERCISES.length}</span></div>
        {EXERCISES.map((e, i) => (
          <div key={e.name} className={"acc" + (open === i ? " open" : "")}>
            <button className="acc-head" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
              <span className="num-badge">{i + 1}</span>
              <span className="acc-title">{e.name}</span>
              <IChevron className="acc-chev" width={18} height={18} />
            </button>
            {open === i && (
              <div className="acc-body">
                <p>{e.how}</p>
                <p className="reps">{e.reps}</p>
                {e.tip && <p className="small muted">{e.tip}</p>}
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  );
}

function Meals({ groups, tips }: { groups: MealGroup[]; tips: string[] }) {
  return (
    <>
      {groups.map((g) => (
        <section key={g.title} className="card meal-group">
          <div className="card-head"><h3>{g.title}</h3><span className="chip soft">{g.items.length}</span></div>
          <ul className="meals">{g.items.map((m) => <li key={m.name}><strong>{m.name}</strong><span>{m.prep}</span></li>)}</ul>
        </section>
      ))}
      <section className="card">
        <div className="card-head"><h3>Quick tips</h3></div>
        <ul className="tips">{tips.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>
    </>
  );
}
