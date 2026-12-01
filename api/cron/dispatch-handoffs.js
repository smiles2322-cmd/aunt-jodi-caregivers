// Called by Supabase (pg_net) the moment a shift handoff is created at the scheduled clock-out minute, and every
// minute by a pg_cron backup sweep. Authenticated with HANDOFF_DISPATCH_SECRET (also stored in Supabase Vault).
// Sends Web Push to Jodi and the incoming caregiver right away (works with the app closed), plus email and
// carrier email-to-SMS when an outbound mail key (RESEND_API_KEY + RESEND_FROM) is configured; otherwise the
// Google routine sends those from the handoff_deliveries queue.
import crypto from "node:crypto";
import webpush from "web-push";
import { rpc, send } from "../_db.js";

const same = (a, b) => { const x = Buffer.from(String(a || "")); const y = Buffer.from(String(b || "")); return x.length === y.length && x.length >= 32 && crypto.timingSafeEqual(x, y); };

async function sendMail(to, subject, text) {
  const r = await fetch("https://api.resend.com/emails", { method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.RESEND_FROM, to, subject, text }) });
  if (!r.ok) throw new Error(`mail ${r.status}`);
}

export default async function handler(req, res) {
  const secret = process.env.HANDOFF_DISPATCH_SECRET;
  const given = req.headers["x-dispatch-secret"] || String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!secret || !same(given, secret)) return send(res, 401, { error: "unauthorized" });
  if (!["POST", "GET"].includes(req.method)) return send(res, 405, { error: "method_not_allowed" });
  const vapidOk = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
  if (vapidOk) webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:smiles2322@gmail.com", process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  const withEmail = !!(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
  try {
    const job = await rpc("ajc_dispatch_claim", { p_secret: secret, p_with_email: withEmail });
    const results = [];
    for (const d of job.push || []) {
      if (!d.subs.length) { results.push({ id: d.id, push: "no_device", detail: "no device has turned on alerts yet" }); continue; }
      if (!vapidOk) { results.push({ id: d.id, push: "failed", detail: "push keys not configured" }); continue; }
      const payload = JSON.stringify({ title: d.title, body: d.body, tag: d.tag, url: d.url });
      const ok = [], gone = [], errs = [];
      await Promise.all(d.subs.map(async (s) => {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "high", topic: String(d.tag).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) }); ok.push(s.id); }
        catch (e) { if ([404, 410].includes(e.statusCode)) gone.push(s.id); errs.push(String(e.statusCode || e.message || "error")); }
      }));
      results.push({ id: d.id, push: ok.length ? "sent" : "failed", ok, gone, detail: ok.length ? `${ok.length} device(s)` : `failed: ${errs.join(",")}`.slice(0, 300) });
    }
    const email = [];
    for (const m of job.email || []) {
      try { await sendMail(m.to, m.subject, m.body); email.push({ id: m.id, ok: true }); }
      catch (e) { email.push({ id: m.id, ok: false, error: String(e.message || e) }); }
    }
    if (results.length || email.length) await rpc("ajc_dispatch_report", { p_secret: secret, p_results: results, p_email: email });
    console.log("dispatch-handoffs", JSON.stringify({ push: results.map((r) => ({ id: r.id, push: r.push, detail: r.detail })), email: email.length }));
    return send(res, 200, { ok: true, push: results.map((r) => ({ id: r.id, push: r.push, detail: r.detail })), email: email.length, email_api: withEmail });
  } catch (e) {
    console.error("dispatch-handoffs failed", e.code || e.message);
    return send(res, 500, { error: e.code || "server_error" });
  }
}
