import { useEffect, useState } from "react";
import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { api, getStore, refresh, subscribe } from "./store";
import { loadMeds } from "./meds";

/** Shared live-reload: Realtime pulse plus the existing 30s / focus fallback. */
let client: SupabaseClient | null = null;
let channel: RealtimeChannel | null = null;
let wanted = false;
let liveOn = false;
let debounce: number | undefined;
const liveSubs = new Set<() => void>();
const emitLive = () => liveSubs.forEach((f) => f());
export const isLive = () => liveOn;
export function useLiveOn() {
  const [on, setOn] = useState(liveOn);
  useEffect(() => { const f = () => setOn(liveOn); liveSubs.add(f); return () => { liveSubs.delete(f); }; }, []);
  return on;
}

export async function refreshAll() {
  await Promise.all([refresh(), loadMeds()]);
  window.dispatchEvent(new Event("ajc-live"));
}

function setLive(v: boolean) {
  if (liveOn === v) return;
  liveOn = v;
  emitLive();
}

async function connect() {
  if (!wanted || channel) return;
  const srv = getStore().server;
  if (!srv || srv.me.must_change) return;
  try {
    const cfg = await api<{ url: string; key: string }>("live-config");
    if (!cfg?.url || !cfg?.key || !wanted) return;
    client = createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const kick = () => {
      if (debounce) window.clearTimeout(debounce);
      debounce = window.setTimeout(() => { if (document.visibilityState === "visible") refreshAll(); }, 150);
    };
    channel = client.channel("ajc-dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "ajc_live" }, kick)
      .subscribe((status) => {
        setLive(status === "SUBSCRIBED");
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setLive(false);
          // Polling fallback stays running; retry the socket in a bit if we still want it.
          if (wanted) window.setTimeout(() => { if (wanted && !liveOn) { teardown(); connect(); } }, 5000);
        }
      });
  } catch {
    setLive(false);
  }
}

function teardown() {
  if (debounce) { window.clearTimeout(debounce); debounce = undefined; }
  if (channel) { try { client?.removeChannel(channel); } catch { /* */ } }
  channel = null;
  client = null;
  setLive(false);
}

export function startLive() {
  wanted = true;
  connect();
}

export function stopLive() {
  wanted = false;
  teardown();
}

// Keep the socket tied to unlock / lock without each page wiring it.
let lastWho: string | undefined;
subscribe(() => {
  const who = getStore().server?.me.name;
  const must = !!getStore().server?.me.must_change;
  if (!who || must) { lastWho = who; stopLive(); return; }
  if (who !== lastWho) { lastWho = who; stopLive(); startLive(); }
});
