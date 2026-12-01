// Web Push: /api/push/vapid-key (public key only), /api/push/status, /api/push/subscribe, /api/push/unsubscribe.
// Subscriptions belong to the signed-in caregiver (PIN session cookie). Nothing here returns anyone else's data.
import { rpc, getToken, send, STATUS } from "../_db.js";

export default async function handler(req, res) {
  const op = req.query.op;
  const pub = process.env.VAPID_PUBLIC_KEY || "";
  try {
    if (op === "vapid-key" && req.method === "GET") return send(res, pub ? 200 : 503, { key: pub || null });
    const token = getToken(req);
    if (!token) return send(res, 401, { error: "unauthorized" });
    if (op === "status" && req.method === "GET") {
      const ep = typeof req.query.endpoint === "string" ? req.query.endpoint.slice(0, 1000) : null;
      return send(res, 200, { ...(await rpc("ajc_push_status", { p_token: token, p_endpoint: ep })), enabled: !!pub });
    }
    if (req.method !== "POST") return send(res, 405, { error: "method_not_allowed" });
    if (req.headers["x-ajc"] !== "1") return send(res, 403, { error: "forbidden" });
    const b = (req.body && typeof req.body === "object") ? req.body : {};
    const sub = b.subscription || {};
    const endpoint = typeof sub.endpoint === "string" ? sub.endpoint : "";
    if (op === "subscribe") {
      return send(res, 200, await rpc("ajc_push_subscribe", { p_token: token, p_endpoint: endpoint,
        p_p256dh: String(sub.keys?.p256dh || ""), p_auth: String(sub.keys?.auth || ""), p_ua: String(req.headers["user-agent"] || "").slice(0, 200) }));
    }
    if (op === "unsubscribe") return send(res, 200, await rpc("ajc_push_unsubscribe", { p_token: token, p_endpoint: endpoint }));
    return send(res, 404, { error: "not_found" });
  } catch (e) {
    const code = e.code || "server_error";
    return send(res, STATUS[code] || 500, { error: code });
  }
}
