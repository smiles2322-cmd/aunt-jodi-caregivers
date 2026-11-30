import { useStore, resetAll, fmtDay } from "../store";
import { isIOS } from "../sms";

export default function Menu() {
  const [s, set] = useStore();
  const exportData = () => {
    const blob = new Blob([JSON.stringify(s, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "aunt-jodi-caregivers-data.json";
    a.click();
  };
  return (
    <div className="stack">
      <section className="card">
        <div className="card-head"><h3>Menu</h3></div>
        <p>Aunt Jodi's Caregivers — standalone version for the care team.</p>
        <p className="muted">All data stays on this device (localStorage). Location is used only when you clock in or out, or turn on arrival tracking, and it is only shared in the text you send to Jodi.</p>
        <button className="btn secondary" onClick={exportData}>Export all data</button>
        <button className="btn secondary danger" onClick={() => { if (confirm("Clear all local data?")) { resetAll(); location.reload(); } }}>Clear local data</button>
      </section>
      <section className="card">
        <div className="card-head"><h3>Aunt Jodi's home spot</h3></div>
        <p className="muted">{s.home ? `Saved ${fmtDay(s.home.setAt)}. Arrival circle: ${s.home.radius} m.` : "Not set. Set it from Home › Here while standing at the house."}</p>
        {s.home && (
          <>
            <label className="field">Arrival circle (meters)
              <input type="range" min={50} max={400} step={25} value={s.home.radius} onChange={(e) => set((x) => ({ ...x, home: x.home && { ...x.home, radius: +e.target.value } }))} />
            </label>
            <button className="btn secondary" onClick={() => set((x) => ({ ...x, home: undefined, geoAuto: false }))}>Forget home spot</button>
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
