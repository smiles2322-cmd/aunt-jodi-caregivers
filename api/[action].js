// Aunt Jodi's Caregivers API (Vercel Serverless Function).
// The browser only talks to /api/*. The session token lives in an HttpOnly cookie and is checked
// inside Postgres (Supabase) by SECURITY DEFINER functions, which only act on the session's own
// caregiver. Tables are not readable by the public key at all (RLS + no grants).
const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY;
const COOKIE = "ajc_session";
const WEEK = 7 * 24 * 3600;

const STATUS = { unauthorized: 401, bad_pin: 401, no_pin: 401, forbidden: 403, must_change: 403, locked: 429, already_setup: 409, bad_confirm: 403, not_found: 404, bad_input: 400 };

async function rpc(fn, args) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args || {}),
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) { const code = (data && data.message) || "server_error"; const e = new Error(code); e.code = code; throw e; }
  return data;
}
function getToken(req) {
  const m = (req.headers.cookie || "").match(/(?:^|;\s*)ajc_session=([a-f0-9]{64})/);
  return m ? m[1] : null;
}
function setCookie(res, token, maxAge) {
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);
}
function send(res, status, body) { res.status(status).json(body); }
const uuid = (v) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
const target = (v) => (typeof v === "string" && v ? v : null);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!URL_ || !KEY) return send(res, 500, { error: "not_configured" });
  const action = req.query.action;
  const isGet = req.method === "GET";
  if (!isGet) {
    if (req.method !== "POST") return send(res, 405, { error: "method_not_allowed" });
    // CSRF guard: only our own fetch() sends this header (cookies are also SameSite=Lax).
    if (req.headers["x-ajc"] !== "1") return send(res, 403, { error: "forbidden" });
  }
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const token = getToken(req);
  try {
    // ---- public endpoints ----
    if (action === "status" && isGet) return send(res, 200, await rpc("ajc_status"));
    if (action === "login" && !isGet) {
      const r = await rpc("ajc_login", { p_name: String(b.name || ""), p_pin: String(b.pin || "") });
      if (r.error) return send(res, STATUS[r.error] || 401, { error: r.error });
      setCookie(res, r.token, WEEK);
      return send(res, 200, { name: r.name, must_change: r.must_change });
    }
    if (action === "setup" && !isGet) {
      const r = await rpc("ajc_setup_admin", { p_phone: String(b.phone || ""), p_pin: String(b.pin || "") });
      setCookie(res, r.token, WEEK);
      return send(res, 200, { name: r.name });
    }
    if (action === "logout" && !isGet) {
      if (token) await rpc("ajc_logout", { p_token: token });
      setCookie(res, "", 0);
      return send(res, 200, { ok: true });
    }
    // ---- everything below needs a valid session ----
    if (!token) return send(res, 401, { error: "unauthorized" });
    const t = { p_token: token };
    switch (isGet ? `GET ${action}` : action) {
      case "GET state": return send(res, 200, await rpc("ajc_state", { ...t, p_target: target(req.query.caregiver) }));
      case "clock": return send(res, 200, await rpc("ajc_clock", { ...t, p_kind: b.kind, p_pos: b.pos || null, p_via: b.via || "button", p_target: target(b.caregiver) }));
      case "notes": return send(res, 200, await rpc("ajc_save_notes", { ...t, p_body: String(b.body || ""), p_target: target(b.caregiver) }));
      case "log": return send(res, 200, await rpc("ajc_log", { ...t, p_text: String(b.text || ""), p_target: target(b.caregiver) }));
      case "checklist": return send(res, 200, await rpc("ajc_set_checklist", { ...t, p_checked: b.checked || {}, p_target: target(b.caregiver) }));
      case "profile": return send(res, 200, await rpc("ajc_save_profile", { ...t, p_initials: String(b.initials || ""), p_signature: String(b.signature || ""), p_target: target(b.caregiver) }));
      case "sign": return send(res, 200, await rpc("ajc_sign", { ...t, p_date: String(b.date || ""), p_start: String(b.start || ""), p_end: String(b.end || ""), p_total: Number(b.total) || 0, p_target: target(b.caregiver) }));
      case "training": return send(res, 200, await rpc("ajc_training", { ...t, p_module: String(b.module || ""), p_lessons: Array.isArray(b.lessons) ? b.lessons.map(Number).filter(Number.isInteger) : [], p_score: b.score == null ? null : Number(b.score), p_target: target(b.caregiver) }));
      case "change-pin": return send(res, 200, await rpc("ajc_change_pin", { ...t, p_old: String(b.old || ""), p_new: String(b.pin || "") }));
      case "admin-pin": return send(res, 200, await rpc("ajc_admin_set_pin", { ...t, p_target: String(b.target || ""), p_pin: String(b.pin || "") }));
      case "GET forum": return send(res, 200, await rpc("ajc_forum_list", { ...t, p_topic: String(req.query.topic || "") }));
      case "forum-post": return send(res, 200, await rpc("ajc_forum_post", { ...t, p_topic: String(b.topic || ""), p_body: String(b.body || ""), p_parent: uuid(b.parent), p_target: target(b.caregiver) }));
      case "forum-delete": return send(res, 200, await rpc("ajc_forum_delete", { ...t, p_id: uuid(b.id) }));
      case "forum-pin": return send(res, 200, await rpc("ajc_forum_pin", { ...t, p_id: uuid(b.id), p_pinned: !!b.pinned }));
      default: return send(res, 404, { error: "not_found" });
    }
  } catch (e) {
    const code = e.code || "server_error";
    if (code === "unauthorized") setCookie(res, "", 0);
    return send(res, STATUS[code] || (code === "server_error" ? 500 : 400), { error: code });
  }
}
