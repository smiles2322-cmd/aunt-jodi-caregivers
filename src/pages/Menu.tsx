import { useState } from "react";
import { useStore, setLocal, lock, fmtDay } from "../store";
import { isIOS } from "../sms";
import HomeAddress from "../components/HomeAddress";
import { ChangePin } from "../components/Unlock";
import { ILock } from "../components/Icons";
import CalendarFeed from "../components/CalendarFeed";
import PushAlerts from "../components/PushAlerts";

export default function Menu() {
  const s = useStore();
  const [showPin, setShowPin] = useState(false);
  const srv = s.server;
  const exportData = () => {
    if (!srv) return;
    const blob = new Blob([JSON.stringify({ caregiver: srv.me.name, exported: new Date().toISOString(), ...srv.mine }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `aunt-jodi-${srv.me.name.toLowerCase()}-my-data.json`;
    a.click();
  };
  return (
    <div className="stack">
      <section className="card">
        <div className="card-head"><h3>Menu</h3>{srv && <span className="chip ok">{srv.me.name}{srv.me.role === "admin" ? " · admin" : ""}</span>}</div>
        <p>Aunt Jodi's Caregivers, the app for the care team.</p>
        <p className="muted">Each caregiver unlocks with their own PIN. Your clock records, notes, checklists and training are private to you and Jodi. Location is only used when you clock in or out, or turn on arrival tracking, and it's only shared in the text you send to Jodi.</p>
        {srv ? (
          <>
            <button className="btn secondary" onClick={() => setShowPin(!showPin)}>Change my PIN</button>
            <button className="btn secondary" onClick={exportData}>Export my data</button>
            <button className="btn primary" onClick={lock}><ILock /> Lock / switch caregiver</button>
          </>
        ) : <p className="small muted">Locked. Unlock on Home to see your own records.</p>}
      </section>
      {srv && showPin && <ChangePin onDone={() => setShowPin(false)} />}
      {srv && !srv.me.must_change && <PushAlerts />}
      {srv?.me.role === "admin" && !srv.me.must_change && <CalendarFeed />}
      <section className="card">
        <div className="card-head"><h3>Aunt Jodi's home spot</h3></div>
        <p className="muted">{s.local.home ? `Saved on this phone ${fmtDay(s.local.home.setAt)}. Arrival circle: ${s.local.home.radius} m.` : "Not set yet. Type the address below, or set the spot from Home › Here while standing at the house."}</p>
        <HomeAddress compact />
        {s.local.home && (
          <>
            <label className="field">Arrival circle (meters)
              <input type="range" min={50} max={400} step={25} value={s.local.home.radius} onChange={(e) => setLocal((x) => ({ ...x, home: x.home && { ...x.home, radius: +e.target.value } }))} />
            </label>
            <button className="btn secondary" onClick={() => setLocal((x) => ({ ...x, home: undefined, geoAuto: false }))}>Forget home spot</button>
          </>
        )}
      </section>
      <section className="card">
        <div className="card-head"><h3>Put it on your Home Screen</h3></div>
        {isIOS()
          ? <p className="muted">In Safari tap the Share button, then <strong>Add to Home Screen</strong>. It opens full-screen like an app.</p>
          : <p className="muted">On iPhone: open this page in Safari, tap Share, then <strong>Add to Home Screen</strong>. On Android: browser menu › Install app.</p>}
      </section>
    </div>
  );
}
