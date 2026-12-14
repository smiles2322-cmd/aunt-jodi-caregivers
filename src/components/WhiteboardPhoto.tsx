import { useRef, useState } from "react";
import { api, ApiError } from "../store";

/** Open the picture. Camera photos from newer phones open best with createImageBitmap; the <img> way is the fallback. */
async function openPicture(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; close: () => void }> {
  try {
    const b = await createImageBitmap(file);
    return { src: b, w: b.width, h: b.height, close: () => b.close() };
  } catch { /* fall back to the <img> way */ }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch (e) { URL.revokeObjectURL(url); throw e; }
}

/** Draw the picture onto a canvas at most 1600 px on the long side and return a JPEG data URL. The picture is released right away. */
async function toJpeg(file: File): Promise<string> {
  const pic = await openPicture(file);
  const c = document.createElement("canvas");
  try {
    const max = 1600; const k = Math.min(1, max / Math.max(pic.w, pic.h));
    c.width = Math.round(pic.w * k); c.height = Math.round(pic.h * k);
    const g = c.getContext("2d"); if (!g) throw new Error("canvas");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic.src, 0, 0, c.width, c.height);
    let q = 0.82, out = c.toDataURL("image/jpeg", q);
    while (out.length > 2_800_000 && q > 0.4) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
    return out;
  } finally { pic.close(); c.width = 0; c.height = 0; }
}

const ERR: Record<string, string> = {
  ai_not_configured: "Whiteboard photo reading isn't switched on yet. It needs a free Google Gemini key added to the app. Please type your update for now.",
  ai_key_bad: "The Google Gemini key for photo reading isn't working. Please type your update for now and let Tammy know.",
  ai_busy: "The free photo reader is busy right now. Wait a minute and try again, or type your update.",
  ai_unavailable: "Photo reading isn't available right now. Please type your update for now.",
  ai_unreachable: "Couldn't reach the photo reader. Check your signal and try again.",
  ai_failed: "The photo reader had a problem. Try again in a minute.",
  ai_unreadable: "I couldn't read that board. Try a closer, brighter photo with the whole board in view.",
  bad_image: "That picture couldn't be used. Try taking it again.",
  slow_down: "That's a lot of photos in a short time. Please wait a little and try again.",
  unauthorized: "Please unlock with your PIN again.",
};

/** Whiteboard photo button for the Updates box. Opens the camera, reads the board, and puts a paragraph in the Updates box.
 *  The photo is never saved or stored: it is sent once to be read, then cleared from the phone's page right away. */
export default function WhiteboardPhoto({ onText }: { onText: (paragraph: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  const cam = useRef<HTMLInputElement>(null);

  async function onFile(input: HTMLInputElement) {
    const f = input.files?.[0];
    if (!f) return;
    setErr(""); setDone(""); setBusy(true);
    let image = ""; let opened = false;
    try {
      image = await toJpeg(f); opened = true;
      input.value = "";
      const r = await api<{ paragraph: string; unreadable: string | null }>("whiteboard-read", { image });
      image = "";
      onText(r.paragraph);
      setDone("Added to your Updates box from the whiteboard. Check the words, then tap Save." + (r.unreadable ? " Hard to read on the board: " + r.unreadable + "." : "") + " The photo was not kept.");
    } catch (e) {
      setErr(e instanceof ApiError ? ERR[e.code] || "Something went wrong. Try again." : opened ? "Couldn't send the picture. Check your signal and try again." : "That picture couldn't be opened. Try taking it again.");
    } finally { image = ""; input.value = ""; setBusy(false); }
  }

  return (
    <div className="wb" data-whiteboard-photo>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.currentTarget)} />
      <button className="btn secondary wb-open" disabled={busy} onClick={() => cam.current?.click()}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.6" /></svg>
        {busy ? "Reading the whiteboard…" : "Whiteboard photo"}
      </button>
      {busy && <p className="small wb-busy" role="status">Reading the whiteboard. This takes about 10 seconds.</p>}
      {done && <p className="save-ok small wb-done" role="status">{done}</p>}
      {err && <p className="save-error small" role="alert">{err}</p>}
    </div>
  );
}
