// Whiteboard photo: reads a photo of the caregiving whiteboard with the Google Gemini API (free tier, key in GEMINI_API_KEY)
// and returns one warm paragraph for the caregiver's Updates box. The image lives in memory for this one request only:
// it is never saved, stored, logged, or sent back. Nothing is saved here; the caregiver checks the words and taps Save.

export const MODEL = process.env.WHITEBOARD_MODEL || "gemini-flash-latest";
// Used once if the main model is busy or slow (the free tier sometimes answers "high demand").
export const FALLBACK = process.env.WHITEBOARD_FALLBACK_MODEL || "gemini-3.5-flash-lite";
const KEY = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";

const SYSTEM = `You read a photo of the caregiving whiteboard for Aunt Jodi and turn it into a shift update written by the caregiver who took the photo.
The board may have sections such as Caregiver name, Shift times, Notes (a date, then timed entries for medicines, vitals such as O2 and heart rate, and events), Food, Mood, Medical notes, Request off, and a medication timing box.
Rules:
- Use only what is written on the board. Never invent times, numbers, doses or events. If something is hard to read, say so in "unreadable" instead of guessing.
- Write "paragraph" in warm, plain English, first person ("I"), past tense, 4 to 9 sentences, in time order. Cover times, meds, vitals, meals, events, mood, any request off, and any instructions for the next shift.
- Write times like 2:00 PM. Write a medicine given at a time like "I gave Morphine at 2:00 PM."
- Aunt Jodi uses the moisture wick system. She does not have a catheter. If the board says catheter or cath, write "moisture wick system" instead.
- Never introduce yourself or say the caregiver's name ("My name is...", "This is...", "I'm Tammy and..."); start with the first thing that happened on the shift.
- Do not give medical advice and do not add opinions. Do not use em dashes or en dashes anywhere.
- Reply with one JSON object only, no markdown fence, shaped exactly like: {"paragraph":string,"unreadable":string|null}`;

// Drop a leading self-introduction such as "My name is Tammy and " so the update starts with the shift.
const INTRO = /^(?:[Hh][Ii],?\s*)?(?:[Mm][Yy] [Nn][Aa][Mm][Ee] [Ii][Ss]|[Tt][Hh][Ii][Ss] [Ii][Ss]|[Ii] [Aa][Mm]|[Ii]['\u2019][Mm])\s+[A-Z][a-z]+(?:,| and)\s+/;
export function stripIntro(p) {
  const rest = p.replace(INTRO, "");
  return rest === p || !rest ? p : rest.charAt(0).toUpperCase() + rest.slice(1);
}

function noDash(s) { return String(s ?? "").replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/,\s*,/g, ","); }

/** Returns { ok:true, data:{ paragraph, unreadable } } or { ok:false, error }. */
export async function readWhiteboard(image, nowMs = Date.now()) {
  const key = KEY();
  if (!key) return { ok: false, error: "ai_not_configured" };
  const m = /^data:(image\/jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(image || "");
  if (!m) return { ok: false, error: "bad_image" };
  const when = new Date(nowMs).toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "full", timeStyle: "short" });
  const ask = async (model, ms) => {
    try {
      return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(ms),
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: "user", parts: [
          { text: `Today is ${when} in Chicago. Read this whiteboard.` },
          { inline_data: { mime_type: m[1], data: m[2] } }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 2048, responseMimeType: "application/json" },
      }),
    });
    } catch { return null; }
  };
  let r = await ask(MODEL, 38000);
  if (!r || r.status === 429 || r.status === 503 || r.status === 404) r = (await ask(FALLBACK, 18000)) || r;
  if (!r || !r.ok) console.error("whiteboard upstream", r ? r.status : "no_response"); // status only: never the picture, the key or the text
  if (!r) return { ok: false, error: "ai_unreachable" };
  if (r.status === 429) return { ok: false, error: "ai_busy" };
  if (r.status === 400 || r.status === 401 || r.status === 403) {
    let reason = ""; try { reason = JSON.stringify((await r.json())?.error || {}); } catch { /* */ }
    return { ok: false, error: /API_KEY|api key/i.test(reason) ? "ai_key_bad" : "ai_unavailable" };
  }
  if (!r.ok) return { ok: false, error: "ai_failed" };
  let text = "";
  try { text = ((await r.json())?.candidates?.[0]?.content?.parts || []).map((p) => p?.text || "").join(""); } catch { /* */ }
  text = text.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  let raw; try { raw = JSON.parse(text); } catch { return { ok: false, error: "ai_unreadable" }; }
  const str = (v, n) => (typeof v === "string" && v.trim() ? noDash(v.trim()).slice(0, n) : null);
  let paragraph = str(raw?.paragraph, 2500);
  if (!paragraph) return { ok: false, error: "ai_unreadable" };
  paragraph = stripIntro(paragraph);
  return { ok: true, data: { paragraph, unreadable: str(raw?.unreadable, 300) } };
}