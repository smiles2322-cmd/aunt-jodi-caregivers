import { useState } from "react";
import { useStore, setLocal, fmtDay } from "../store";
import { lookupAddress, mapsLinks, type GeoMatch } from "../address";

/** Type Aunt Jodi's home address on this phone. Lookup is biased to the Angleton, TX area; the typed address can always be saved even if no map pin is found. */
export default function HomeAddress({ compact = false }: { compact?: boolean }) {
  const s = useStore();
  const home = s.local.home;
  const [q, setQ] = useState(home?.address || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [matches, setMatches] = useState<GeoMatch[] | null>(null);

  const pin = home && home.lat != null && home.lon != null;
  const maps = (home?.address || q.trim()) ? mapsLinks((home?.address || q).trim(), home?.lat, home?.lon) : null;

  function save(address: string, lat?: number, lon?: number) {
    const text = address.trim();
    if (!text) return setMsg("Type the address first.");
    setLocal((l) => ({
      ...l,
      home: {
        radius: l.home?.radius || 150,
        setAt: new Date().toISOString(),
        address: text,
        lat: lat ?? l.home?.lat,
        lon: lon ?? l.home?.lon,
      },
    }));
    setQ(text);
    setMatches(null);
    setMsg(lat != null ? "Saved this address and the map pin on this phone." : (pin || (lat != null) ? "Saved this address on this phone." : "Saved this address on this phone. Arrival tracking still needs a map pin or for you to stand at the house and set the spot."));
  }

  async function find() {
    const text = q.trim();
    if (text.length < 3) return setMsg("Type a bit more of the address.");
    setBusy(true); setMsg(""); setMatches(null);
    try {
      const r = await lookupAddress(text);
      setMatches(r.matches);
      if (r.matches.length) setMsg(`Found ${r.matches.length} match${r.matches.length === 1 ? "" : "es"} near Angleton, TX. Tap one to save it, or save the address as you typed it.`);
      else setMsg("Couldn't pin this on the map. You can still save the address as you typed it, and open it in Apple or Google Maps.");
    } catch {
      setMatches([]);
      setMsg("Couldn't reach the address lookup. You can still save the address as you typed it, and open it in Apple or Google Maps.");
    } finally { setBusy(false); }
  }

  return (
    <div className="home-address" data-home-address>
      {!compact && <p className="muted">You can type Aunt Jodi's home address. The app looks it up in the Angleton, Texas area. If the map service can't pin it, you can still save what you typed and open it in Maps.</p>}
      <label className="field">Home address
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Street, city, or ZIP"
          autoComplete="street-address"
          enterKeyHint="search"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); find(); } }}
        />
      </label>
      <div className="btn-row">
        <button className="btn secondary" type="button" onClick={find} disabled={busy}>{busy ? "Looking…" : "Find address"}</button>
        <button className="btn primary" type="button" onClick={() => save(q)} disabled={!q.trim()}>Save address as typed</button>
      </div>
      {msg && <p className="small" role="status">{msg}</p>}
      {matches && matches.length > 0 && (
        <ul className="addr-matches">
          {matches.map((m, i) => (
            <li key={m.lat + "," + m.lon + i}>
              <button type="button" className="btn secondary addr-match" onClick={() => save(q.trim() || m.label, m.lat, m.lon)}>
                Use pin: {m.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {home?.address && (
        <p className="small">Saved address{home.setAt ? ` · ${fmtDay(home.setAt)}` : ""}: <strong>{home.address}</strong>{pin ? ` · pin saved` : " · no map pin yet"}</p>
      )}
      {maps && (
        <div className="btn-row addr-maps">
          <a className="btn secondary" href={maps.apple} target="_blank" rel="noreferrer">Open in Apple Maps</a>
          <a className="btn secondary" href={maps.google} target="_blank" rel="noreferrer">Open in Google Maps</a>
        </div>
      )}
    </div>
  );
}
