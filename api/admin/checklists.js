// Jodi-only completed shift checklists. GET /api/admin/checklists
// Requires Jodi's admin session cookie. Unauthenticated → 401, non-admin → 403.
import { rpc, getToken, send, STATUS } from "../_db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") return send(res, 405, { error: "method_not_allowed" });
  const token = getToken(req);
  if (!token) return send(res, 401, { error: "unauthorized" });
  try {
    return send(res, 200, await rpc("ajc_shift_checklists", { p_token: token }));
  } catch (e) {
    const code = e.code || "server_error";
    return send(res, STATUS[code] || 500, { error: code });
  }
}
