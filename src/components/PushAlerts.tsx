import { useEffect, useState } from "react";
import { isIOS } from "../sms";

/** One-tap lock-screen alerts (Web Push). Shift handoffs reach Jodi and the incoming caregiver even when the app is closed. */
const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const standalone = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
function b64ToBytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out;
}
async function post(path: string, body: unknown) {
  const r = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-AJC": "1" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || `error ${r.status}`); return d;
}

export default function PushAlerts({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<"loading" | "on" | "off" | "denied" | "unsupported" | "install">("loading");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  async function check() {
    if (!supported()) { setState(isIOS() && !standalone() ? "install" : "unsupported"); return; }
    if (Notification.permission === "denied") { setState("denied"); return; }
    try {
      const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
      if (!sub) { setState("off"); return; }
      const r = await fetch(`/api/push/status?endpoint=${encodeURIComponent(sub.endpoint)}`, { credentials: "same-origin", cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (r && r.this_device) setState("on");
      else { await post("/api/push/subscribe", { subscription: sub.toJSON() }); setState("on"); } // re-link this phone to whoever is unlocked
    } catch { setState("off"); }
  }
  useEffect(() => { check(); }, []);
  async function enable() {
    setBusy(true); setMsg("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const { key } = await fetch("/api/push/vapid-key", { cache: "no-store" }).then((r) => r.json());
      if (!key) throw new Error("Alerts aren't set up on the server yet.");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
      await post("/api/push/subscribe", { subscription: sub.toJSON() });
      setState("on"); setMsg("✓ Alerts are on for this phone. Shift handoffs will show on your lock screen, even with the app closed.");
    } catch (e) { setMsg(`Couldn't turn on alerts: ${(e as Error).message}`); }
    finally { setBusy(false); }
  }
  async function disable() {
    setBusy(true); setMsg("");
    try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
      if (sub) { await post("/api/push/unsubscribe", { subscription: { endpoint: sub.endpoint } }); await sub.unsubscribe(); }
      setState("off"); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <section className={"card push-alerts" + (compact ? " compact" : "")} data-push={state}>
      <div className="card-head"><h3>Lock-screen handoff alerts</h3><span className={"chip " + (state === "on" ? "ok" : "soft")}>{state === "on" ? "On" : state === "loading" ? "…" : "Off"}</span></div>
      {state === "on" && <p className="small">✓ On for this phone. When a shift ends, the outgoing caregiver's update pops up here automatically, even if the app is closed.</p>}
      {state === "off" && <><p className="small muted">Get each shift handoff on your lock screen the minute a shift ends, even with the app closed.</p>
        <button className="btn primary push-enable" disabled={busy} onClick={enable}>{busy ? "Turning on…" : "Turn on alerts for this phone"}</button></>}
      {state === "install" && <p className="small muted">On iPhone, first add this app to your Home Screen (Share → Add to Home Screen), open it from the icon, then turn on alerts here.</p>}
      {state === "denied" && <p className="small muted">Notifications are blocked for this app. Turn them on in iPhone Settings → Notifications → Aunt Jodi, then come back.</p>}
      {state === "unsupported" && <p className="small muted">This browser can't show lock-screen alerts. Handoffs still arrive in the app, by text/email and on Google Calendar.</p>}
      {state === "on" && !compact && <button className="link" disabled={busy} onClick={disable}>Turn off for this phone</button>}
      {msg && <p className="small" role="status">{msg}</p>}
    </section>
  );
}
