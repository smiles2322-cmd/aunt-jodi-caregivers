// Shared server helpers for the push + dispatch functions (files starting with "_" are not routes).
export const SUPA_URL = process.env.SUPABASE_URL;
export const SUPA_KEY = process.env.SUPABASE_ANON_KEY;
export async function rpc(fn, args) {
  const r = await fetch(`${SUPA_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args || {}),
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) { const code = (data && data.message) || "server_error"; const e = new Error(code); e.code = code; throw e; }
  return data;
}
export function getToken(req) {
  const m = (req.headers.cookie || "").match(/(?:^|;\s*)ajc_session=([a-f0-9]{64})/);
  return m ? m[1] : null;
}
export function send(res, status, body) { res.setHeader("Cache-Control", "no-store"); res.status(status).json(body); }
export const STATUS = { unauthorized: 401, forbidden: 403, must_change: 403, bad_input: 400, not_found: 404 };
