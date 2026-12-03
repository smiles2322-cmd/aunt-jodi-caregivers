// Shared PureWick care log. GET/POST /api/purewick
// Requires a caregiver session cookie. Unauthenticated → 401. No phone or email is returned.
import { rpc, getToken, send, STATUS } from "./_db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET" && req.method !== "POST") return send(res, 405, { error: "method_not_allowed" });
  const token = getToken(req);
  if (!token) return send(res, 401, { error: "unauthorized" });
  try {
    if (req.method === "GET") return send(res, 200, await rpc("ajc_purewick_state", { p_token: token }));
    if (req.headers["x-ajc"] !== "1") return send(res, 403, { error: "forbidden" });
    const b = (req.body && typeof req.body === "object") ? req.body : {};
    return send(res, 200, await rpc("ajc_purewick_log", {
      p_token: token,
      p_task: String(b.task || ""),
      p_note: typeof b.note === "string" ? b.note : "",
      p_at: typeof b.at === "string" && b.at ? b.at : null,
    }));
  } catch (e) {
    const code = e.code || "server_error";
    return send(res, STATUS[code] || 500, { error: code });
  }
}
