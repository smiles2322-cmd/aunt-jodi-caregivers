// Jodi-only Print Center data. GET /api/admin/print-data?range=today|7|30|all
// Requires Jodi's admin session cookie. Unauthenticated → 401, non-admin → 403.
// Never returns phone numbers, emails or other contact details.
import { rpc, getToken, send, STATUS } from "../_db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") return send(res, 405, { error: "method_not_allowed" });
  const token = getToken(req);
  if (!token) return send(res, 401, { error: "unauthorized" });
  const range = typeof req.query.range === "string" ? req.query.range : "7";
  try {
    return send(res, 200, await rpc("ajc_print_data", { p_token: token, p_range: range }));
  } catch (e) {
    const code = e.code || "server_error";
    return send(res, STATUS[code] || 500, { error: code });
  }
}
