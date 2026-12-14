// Aunt Jodi's Caregivers API (Vercel Serverless Function).
// The browser only talks to /api/*. The session token lives in an HttpOnly cookie and is checked
// inside Postgres (Supabase) by SECURITY DEFINER functions, which only act on the session's own
// caregiver. Tables are not readable by the public key at all (RLS + no grants).
const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY;
const COOKIE = "ajc_session";
const WEEK = 7 * 24 * 3600;

const STATUS = { unauthorized: 401, bad_pin: 401, no_pin: 401, forbidden: 403, must_change: 403, locked: 429, already_setup: 409, bad_confirm: 403, not_found: 404, bad_input: 400, duplicate: 409 };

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
const slug = (v) => (typeof v === "string" ? v.slice(0, 48) : "");
const uuid = (v) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
const target = (v) => (typeof v === "string" && v ? v : null);


// ---- iPhone Calendar alarms (.ics). Calendar alerts ring even when Safari/the app is closed. ----
const MEDS = { lorazepam: "Lorazepam", morphine: "Morphine", hydrocodone: "Hydrocodone" };
/** Upcoming doses from the shared med state. scope "next" → the next dose (key lorazepam|rotation|all);
 *  scope "24h" → every projected dose in the next 24 hours (Morphine/Hydrocodone alternate every 4 h, Lorazepam every 8 h). */
import { parseMedText, newLines } from "./_medparse.js";
import { readWhiteboard } from "./_whiteboard.js";

const wbHits = new Map(); // best-effort per-caregiver limit on whiteboard photo reads (resets when the function instance restarts)
const wbOk = (who) => { const now = Date.now(); const a = (wbHits.get(who) || []).filter((x) => now - x < 3600e3); if (a.length >= 15) return false; a.push(now); wbHits.set(who, a); return true; };

/** Log every dose documented in new note/update text (source of truth for the med timers). Notes text itself is never shared. */
async function logFromText(t, text) {
  const logged = [];
  for (const d of parseMedText(text)) {
    try { await rpc("ajc_med_give", { ...t, p_med: d.med, p_note: "", p_at: new Date(d.at).toISOString(), p_source: "note", p_target: null }); logged.push({ med: d.med, at: new Date(d.at).toISOString(), explicit: d.explicit }); }
    catch (e) { if (!["duplicate", "bad_input"].includes(e.code)) throw e; }
  }
  return logged;
}

export function planDoses(m, scope, key, now = Date.now()) {
  const out = []; const H = 3600e3;
  const add = (k, first, med, every, alt) => {
    if (!first || !med) return;
    let t = new Date(first).getTime(), cur = med;
    if (scope === "next") { out.push({ key: k, med: cur, at: t }); return; }
    while (t < now + 24 * H) { if (t >= now - H) out.push({ key: k, med: cur, at: t }); t += every * H; if (alt) cur = cur === "morphine" ? "hydrocodone" : "morphine"; }
  };
  if (key !== "lorazepam") add("rotation", m?.rotation?.due, m?.rotation?.next_med, 4, true);
  if (key !== "rotation") add("lorazepam", m?.lorazepam?.due, "lorazepam", 8, false);
  return out.sort((a, b) => a.at - b.at);
}
export function icsText(doses, now = Date.now()) {
  const z = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (v) => String(v).replace(/[\\;,]/g, (c) => "\\" + c);
  const ev = doses.map((d) => {
    const name = MEDS[d.med];
    const why = d.key === "rotation" ? "Morphine and Hydrocodone alternate every 4 hours" : "Lorazepam every 8 hours";
    return ["BEGIN:VEVENT", `UID:ajc-${d.key}-${z(d.at)}@aunt-jodi-caregivers.vercel.app`, `DTSTAMP:${z(now)}`,
      `DTSTART:${z(d.at)}`, `DTEND:${z(d.at + 15 * 60e3)}`, `SUMMARY:${esc(name + " due for Aunt Jodi")}`,
      `DESCRIPTION:${esc(name + " is due (" + why + "). Give only as prescribed by the hospice team, then log it in the caregiver app.")}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(name + " due in 5 minutes")}`, "TRIGGER:-PT5M", "END:VALARM",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(name + " due now for Aunt Jodi")}`, "TRIGGER:PT0M", "END:VALARM",
      "END:VEVENT"].join("\r\n");
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Aunt Jodi's Caregivers//Med alarms//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Aunt Jodi meds", ...ev, "END:VCALENDAR"].join("\r\n") + "\r\n";
}

// ---- Private calendar feed (subscribe in Google Calendar "From URL" or iPhone "Add Subscription Calendar") ----
const fold = (line) => { const out = []; let s = line; while (Buffer.byteLength(s) > 74) { let n = 74; while (Buffer.byteLength(s.slice(0, n)) > 74) n--; out.push(s.slice(0, n)); s = " " + s.slice(n); } out.push(s); return out.join("\r\n"); };
const icsEsc = (v) => String(v ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
export function feedText(rows, now = Date.now()) {
  const z = (v) => new Date(v).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const ev = [];
  const foot = (r) => `\n\n— ${r.caregiver || "Caregiver"} · Aunt Jodi's Caregivers\nhttps://aunt-jodi-caregivers.vercel.app`;
  for (const r of rows) {
    if (r.kind === "due") continue; // due reminders come from the alarm events below (with alerts)
    const at = new Date(r.at).getTime(); const end = r.ends_at ? new Date(r.ends_at).getTime() : at + 5 * 60e3;
    ev.push(["BEGIN:VEVENT", `UID:ajc-${r.id}@aunt-jodi-caregivers.vercel.app`, `DTSTAMP:${z(now)}`, `LAST-MODIFIED:${z(r.updated_at || r.at)}`,
      `DTSTART:${z(at)}`, `DTEND:${z(end)}`, ...(r.recurrence ? [r.recurrence] : []), `SUMMARY:${icsEsc(r.title)}`, `DESCRIPTION:${icsEsc(r.body + foot(r))}`, "END:VEVENT"]);
  }
  // Upcoming med due times (latest dose of each schedule only) with alerts 5 min before and at the due time.
  const latest = {};
  for (const r of rows) if (r.kind === "med" && r.next_due) { const k = r.next_med === "lorazepam" ? "lorazepam" : "rotation"; if (!latest[k] || new Date(r.at) > new Date(latest[k].at)) latest[k] = r; }
  for (const [k, r] of Object.entries(latest)) {
    const due = new Date(r.next_due).getTime(); if (due < now - 3600e3) continue;
    const name = MEDS[r.next_med] || r.next_med;
    ev.push(["BEGIN:VEVENT", `UID:ajc-due-${k}-${z(due)}@aunt-jodi-caregivers.vercel.app`, `DTSTAMP:${z(now)}`, `DTSTART:${z(due)}`, `DTEND:${z(due + 15 * 60e3)}`,
      `SUMMARY:${icsEsc(name + " due for Aunt Jodi")}`, `DESCRIPTION:${icsEsc(r.body + foot(r))}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEsc(name + " due in 5 minutes")}`, "TRIGGER:-PT5M", "END:VALARM",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEsc(name + " due now")}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"]);
  }
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Aunt Jodi's Caregivers//Updates feed//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Aunt Jodi caregiver updates", "X-WR-TIMEZONE:America/Chicago", "REFRESH-INTERVAL;VALUE=DURATION:PT15M", "X-PUBLISHED-TTL:PT15M",
    ...ev.map((e) => e.map(fold).join("\r\n")), "END:VCALENDAR"].join("\r\n") + "\r\n";
}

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
    if (action === "calendar-feed" && isGet) {
      // Secret-token feed: no PIN cookie (calendar apps can't log in). The token is 48 hex chars, rotatable by Jodi.
      const ft = typeof req.query.token === "string" && /^[a-f0-9]{48}$/.test(req.query.token) ? req.query.token : null;
      if (!ft) return send(res, 401, { error: "unauthorized" });
      const rows = await rpc("ajc_cal_feed", { p_feed: ft });
      res.setHeader("Content-Type", "text/calendar; charset=utf-8");
      res.setHeader("Content-Disposition", 'inline; filename="aunt-jodi-updates.ics"');
      res.statusCode = 200; return res.end(feedText(rows || []));
    }
    // ---- everything below needs a valid session ----
    if (!token) return send(res, 401, { error: "unauthorized" });
    const t = { p_token: token };
    switch (isGet ? `GET ${action}` : action) {
      case "GET live-config": {
        // Unlocked session only. The anon key is used for Realtime pulses; care tables stay RPC-only (no anon SELECT).
        await rpc("ajc_next_up", t);
        return send(res, 200, { url: URL_, key: KEY });
      }
      case "GET state": {
        try { await rpc("ajc_schedule_sync", t); } catch { /* auth errors surface from ajc_state below */ }
        const st = await rpc("ajc_state", { ...t, p_target: target(req.query.caregiver) });
        let next_up = null; try { next_up = await rpc("ajc_next_up", t); } catch { next_up = null; }
        // Zero-tap shift handoffs: only Jodi and the incoming caregiver receive the outgoing caregiver's update.
        let handoffs = { received: [], sent: [] }; try { handoffs = await rpc("ajc_handoffs", t); } catch { /* must_change etc. */ }
        return send(res, 200, { ...st, next_up, handoffs });
      }
      case "schedule-sync": return send(res, 200, await rpc("ajc_schedule_sync", t));
      case "GET cal-feed-token": return send(res, 200, await rpc("ajc_cal_feed_token", { ...t, p_rotate: false }));
      case "cal-feed-token": return send(res, 200, await rpc("ajc_cal_feed_token", { ...t, p_rotate: b.rotate === true }));
      case "GET meds": return send(res, 200, await rpc("ajc_meds", t));
      case "GET med-ics": {
        const scope = req.query.scope === "24h" ? "24h" : "next";
        const key = ["lorazepam", "rotation"].includes(req.query.key) ? req.query.key : "all";
        const doses = planDoses(await rpc("ajc_meds", t), scope, key);
        if (!doses.length) return send(res, 404, { error: "not_found" });
        const name = scope === "24h" ? "aunt-jodi-meds-next-24h" : `${MEDS[doses[0].med]}-due`;
        res.setHeader("Content-Type", "text/calendar; charset=utf-8");
        res.setHeader("Content-Disposition", `inline; filename="${name}.ics"`);
        res.statusCode = 200; return res.end(icsText(doses));
      }
      case "med-give": {
        const at = b.at ? new Date(String(b.at)) : null;
        return send(res, 200, await rpc("ajc_med_give", { ...t, p_med: String(b.med || ""), p_note: String(b.note || "").slice(0, 400),
          p_at: at && !isNaN(at.getTime()) ? at.toISOString() : null, p_source: "button", p_target: target(b.caregiver) }));
      }
      case "med-delete": return send(res, 200, await rpc("ajc_med_delete", { ...t, p_id: uuid(b.id) }));
      case "GET schedule": return send(res, 200, await rpc("ajc_schedule", t));
      case "schedule-add": return send(res, 200, await rpc("ajc_schedule_add", { ...t, p_weekday: Number.isInteger(b.weekday) ? b.weekday : -1, p_start: String(b.start || ""), p_end: String(b.end || ""), p_label: String(b.label || ""), p_caregiver: String(b.caregiver || "") }));
      case "schedule-delete": return send(res, 200, await rpc("ajc_schedule_delete", { ...t, p_id: uuid(b.id) }));
      case "clock": return send(res, 200, await rpc("ajc_clock", { ...t, p_kind: b.kind, p_pos: b.pos || null, p_via: b.via || "button", p_target: target(b.caregiver) }));
      case "notes": {
        const body = String(b.body || "");
        let prev = ""; try { prev = (await rpc("ajc_state", { ...t, p_target: null }))?.mine?.notes || ""; } catch (e) { if (e?.code === "unauthorized") throw e; }
        const r = await rpc("ajc_save_notes", { ...t, p_body: body, p_target: target(b.caregiver) });
        // The note is already saved; a dose-parsing problem must never turn a saved note into an error.
        let meds_logged = []; try { meds_logged = await logFromText(t, newLines(prev, body)); } catch (e) { console.error("med parse (notes)", e?.code || e?.message); }
        return send(res, 200, { ...r, meds_logged });
      }
      case "whiteboard-read": {
        // Whiteboard photo: read the picture and return a paragraph. Nothing is saved, stored, logged or echoed back.
        const st = await rpc("ajc_state", { ...t, p_target: null });
        if (st?.me?.must_change) return send(res, 403, { error: "must_change" });
        const img = typeof b.image === "string" ? b.image : "";
        if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > 3_500_000) return send(res, 400, { error: "bad_image" });
        if (!wbOk(st?.me?.name || "?")) return send(res, 429, { error: "slow_down" });
        const out = await readWhiteboard(img);
        if (!out.ok) return send(res, out.error === "ai_not_configured" ? 503 : 502, { error: out.error });
        return send(res, 200, out.data);
      }
      case "log": {
        const text = String(b.text || "");
        const r = await rpc("ajc_log", { ...t, p_text: text, p_target: target(b.caregiver) });
        let meds_logged = []; try { meds_logged = await logFromText(t, text); } catch (e) { console.error("med parse (log)", e?.code || e?.message); }
        return send(res, 200, { ...r, meds_logged });
      }
      case "checklist": return send(res, 200, await rpc("ajc_set_checklist", { ...t, p_checked: b.checked || {}, p_target: target(b.caregiver) }));
      case "profile": return send(res, 200, await rpc("ajc_save_profile", { ...t, p_initials: String(b.initials || ""), p_signature: String(b.signature || ""), p_target: target(b.caregiver) }));
      case "sign": return send(res, 200, await rpc("ajc_sign", { ...t, p_date: String(b.date || ""), p_start: String(b.start || ""), p_end: String(b.end || ""), p_total: Number(b.total) || 0, p_target: target(b.caregiver) }));
      case "training": return send(res, 200, await rpc("ajc_training", { ...t, p_module: String(b.module || ""), p_lessons: Array.isArray(b.lessons) ? b.lessons.map(Number).filter(Number.isInteger) : [], p_score: b.score == null ? null : Number(b.score), p_target: target(b.caregiver) }));
      case "change-pin": return send(res, 200, await rpc("ajc_change_pin", { ...t, p_old: String(b.old || ""), p_new: String(b.pin || "") }));
      case "admin-pin": return send(res, 200, await rpc("ajc_admin_set_pin", { ...t, p_target: String(b.target || ""), p_pin: String(b.pin || "") }));
      case "admin-contact": return send(res, 200, await rpc("ajc_admin_contact", { ...t, p_target: String(b.target || ""), p_email: String(b.email || "").slice(0, 200), p_carrier: String(b.carrier || "none").slice(0, 20) }));
      case "admin-clock-out": return send(res, 200, await rpc("ajc_admin_clock_out", { ...t, p_target: String(b.target || ""), p_out_local: String(b.out_local || "") }));
      case "admin-edit-clock-out": return send(res, 200, await rpc("ajc_admin_edit_clock_out", { ...t, p_id: uuid(b.id), p_out_local: String(b.out_local || "") }));
      case "admin-plan-clock-out": return send(res, 200, await rpc("ajc_admin_plan_clock_out", { ...t, p_id: uuid(b.id), p_out_local: String(b.out_local || "") }));
      case "admin-max-shift": return send(res, 200, await rpc("ajc_admin_set_max_shift_hours", { ...t, p_hours: Number(b.hours) }));
      case "GET forum": return send(res, 200, await rpc("ajc_forum_list", { ...t, p_topic: slug(req.query.topic) }));
      case "GET forum-topics": return send(res, 200, await rpc("ajc_forum_topics", t));
      case "forum-topic-create": return send(res, 200, await rpc("ajc_forum_topic_create", { ...t, p_title: String(b.title || ""), p_description: String(b.description || ""), p_body: String(b.body || ""), p_target: target(b.caregiver) }));
      case "forum-topic-delete": return send(res, 200, await rpc("ajc_forum_topic_delete", { ...t, p_slug: slug(b.topic) }));
      case "forum-topic-pin": return send(res, 200, await rpc("ajc_forum_topic_pin", { ...t, p_slug: slug(b.topic), p_pinned: !!b.pinned }));
      case "forum-post": return send(res, 200, await rpc("ajc_forum_post", { ...t, p_topic: slug(b.topic), p_body: String(b.body || ""), p_parent: uuid(b.parent), p_target: target(b.caregiver) }));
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
