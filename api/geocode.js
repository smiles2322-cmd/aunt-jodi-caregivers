// Address lookup for Aunt Jodi's home spot. GET /api/geocode?q=
// Free providers only (US Census Bureau first, OpenStreetMap Nominatim fallback). No paid keys.
// Requires a session cookie so this is not an open proxy. Does not store the query.
import { getToken, send, STATUS } from "./_db.js";

const UA = "AuntJodisCaregivers/1.0 (https://aunt-jodi-caregivers.vercel.app; home-spot geocoding)";
// Brazoria County-ish viewbox for Nominatim (left,top,right,bottom)
const VIEWBOX = "-95.85,29.45,-95.05,28.80";

const SUFFIX = [
  ["drive", "dr"], ["street", "st"], ["avenue", "ave"], ["road", "rd"], ["lane", "ln"],
  ["court", "ct"], ["boulevard", "blvd"], ["circle", "cir"], ["parkway", "pkwy"],
  ["trail", "trl"], ["highway", "hwy"], ["place", "pl"], ["terrace", "ter"],
];
// If the last two words are both suffixes (e.g. "Place Drive"), also try dropping the last one.
const SUFFIX_WORDS = new Set(SUFFIX.flat());

function normalizeSuffix(s) {
  let out = s.trim().replace(/\s+/g, " ");
  const lower = out.toLowerCase();
  for (const [full, abbr] of SUFFIX) {
    const re = new RegExp(`\\b${full}\\.?$`, "i");
    if (re.test(out) && !lower.endsWith(" " + abbr) && !lower.endsWith(" " + abbr + ".")) {
      out = out.replace(re, abbr.charAt(0).toUpperCase() + abbr.slice(1));
      break;
    }
  }
  return out;
}

function dropTrailingDoubleSuffix(s) {
  const parts = s.trim().split(/\s+/);
  if (parts.length < 3) return null;
  const a = parts[parts.length - 2].toLowerCase().replace(/\./g, "");
  const b = parts[parts.length - 1].toLowerCase().replace(/\./g, "");
  if (SUFFIX_WORDS.has(a) && SUFFIX_WORDS.has(b)) return parts.slice(0, -1).join(" ");
  return null;
}

function hasRegion(s) {
  return /\b(TX|Tex\.?|Texas|77515|Angleton|Brazoria)\b/i.test(s);
}

function variants(q) {
  const raw = q.trim().replace(/\s+/g, " ");
  const seeds = [raw];
  const n = normalizeSuffix(raw);
  if (n !== raw) seeds.push(n);
  const dropped = dropTrailingDoubleSuffix(raw) || dropTrailingDoubleSuffix(n);
  if (dropped) {
    seeds.push(dropped);
    const dn = normalizeSuffix(dropped);
    if (dn !== dropped) seeds.push(dn);
  }
  const out = [];
  const seen = new Set();
  const add = (s) => { const k = s.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(s); } };
  for (const s of seeds) add(s);
  if (!hasRegion(raw)) {
    for (const s of [...seeds]) {
      add(`${s}, Angleton, TX`);
      add(`${s}, Angleton, TX 77515`);
      add(`${s}, TX 77515`);
    }
  }
  return out;
}

async function fetchJson(url, timeoutMs = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: ac.signal });
    if (!r.ok) throw new Error("http_" + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

function hit({ label, lat, lon, city, state, zip, source, street }) {
  if (lat == null || lon == null || !Number.isFinite(+lat) || !Number.isFinite(+lon)) return null;
  return {
    label: String(label || "").slice(0, 200),
    lat: +(+lat).toFixed(6),
    lon: +(+lon).toFixed(6),
    city: city || null,
    state: state || null,
    zip: zip || null,
    street: street || null,
    source,
  };
}

function inTexas(h) {
  const st = (h.state || "").toLowerCase();
  return st === "tx" || st === "texas" || (!st && h.zip && String(h.zip).startsWith("77"));
}

async function census(q) {
  const url = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?" + new URLSearchParams({
    address: q, benchmark: "Public_AR_Current", format: "json",
  });
  const data = await fetchJson(url, 10000);
  const matches = (((data || {}).result || {}).addressMatches) || [];
  return matches.map((m) => hit({
    label: m.matchedAddress,
    lat: (m.coordinates || {}).y,
    lon: (m.coordinates || {}).x,
    city: (m.addressComponents || {}).city,
    state: (m.addressComponents || {}).state,
    zip: (m.addressComponents || {}).zip,
    street: (m.addressComponents || {}).streetName
      ? `${(m.addressComponents || {}).streetName} ${(m.addressComponents || {}).suffixType || ""}`.trim()
      : null,
    source: "census",
  })).filter(Boolean);
}

async function nominatim(q) {
  const url = "https://nominatim.openstreetmap.org/search?" + new URLSearchParams({
    q, format: "jsonv2", addressdetails: "1", limit: "5", countrycodes: "us",
    viewbox: VIEWBOX, bounded: "0",
  });
  const data = await fetchJson(url, 10000);
  if (!Array.isArray(data)) return [];
  return data.map((it) => {
    const a = it.address || {};
    const city = a.city || a.town || a.village || a.hamlet || null;
    return hit({
      label: it.display_name,
      lat: it.lat,
      lon: it.lon,
      city,
      state: a.state,
      zip: a.postcode,
      street: a.road,
      source: "nominatim",
    });
  }).filter(Boolean).filter(inTexas);
}

// Keep house numbers; drop region words and suffix-only tokens for matching the street.
function streetTokens(q) {
  const drop = new Set(["tx", "texas", "usa", "us", "united", "states", "angleton", "brazoria", "county", "77515"]);
  return q.toLowerCase().replace(/[.,#]/g, " ").split(/\s+/).filter((w) => w && !drop.has(w) && !SUFFIX_WORDS.has(w));
}

function looksLikeQuery(h, q) {
  const tokens = streetTokens(q);
  const hay = `${h.label || ""} ${h.street || ""} ${h.city || ""}`.toLowerCase();
  // Require the non-suffix street words (e.g. "lawn") to appear, so we don't accept "South Shepherd Drive".
  const words = tokens.filter((w) => !/^\d+$/.test(w));
  if (!words.length) return false;
  return words.every((w) => hay.includes(w));
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") return send(res, 405, { error: "method_not_allowed" });
  if (!getToken(req)) return send(res, 401, { error: "unauthorized" });
  const q = String((req.query && req.query.q) || "").trim();
  if (q.length < 3 || q.length > 200) return send(res, 400, { error: "bad_input" });
  try {
    const qs = variants(q);
    const found = [];
    const seen = new Set();
    const add = (h) => {
      if (!h || !looksLikeQuery(h, q)) return;
      const k = `${h.lat.toFixed(5)},${h.lon.toFixed(5)}`;
      if (seen.has(k)) return;
      seen.add(k);
      found.push(h);
    };
    for (const v of qs) {
      try { (await census(v)).forEach(add); } catch { /* try next variant */ }
      if (found.length) break;
    }
    if (!found.length) {
      for (const v of qs.slice(0, 4)) {
        try { (await nominatim(v)).forEach(add); } catch { /* ignore */ }
        if (found.length) break;
        await new Promise((r) => setTimeout(r, 1100));
      }
    }
    return send(res, 200, {
      query: q,
      bias: "Angleton, TX 77515, United States",
      matches: found.slice(0, 5),
      // The typed text can always be saved even when no pin is found.
      can_save_as_typed: true,
    });
  } catch (e) {
    return send(res, STATUS.bad_input && 200, { query: q, matches: [], can_save_as_typed: true, error: "lookup_failed" });
  }
}
