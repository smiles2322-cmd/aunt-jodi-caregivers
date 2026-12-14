import { useEffect, useRef, useState } from "react";
import { errText } from "../store";
import { IPen } from "./Icons";

// Signing happens once, on purpose. The page only ever shows a locked picture of the saved signature
// (or a "Tap to sign" button). The drawing canvas exists only inside a full-screen sheet the person opens,
// so scrolling or tapping the page can never leave ink.
export default function SignaturePad({ saved, onSave }: { saved?: string; onSave: (dataUrl: string) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="sig-locked">
        {saved ? <img src={saved} alt="Saved signature" /> : <span className="muted small">No signature saved yet</span>}
      </div>
      <button type="button" className="btn secondary" onClick={() => setOpen(true)}><IPen /> {saved ? "Change signature" : "Tap to sign"}</button>
      {open && <SignSheet onCancel={() => setOpen(false)} onSave={async (d) => { await onSave(d); setOpen(false); }} />}
    </>
  );
}

function SignSheet({ onCancel, onSave }: { onCancel: () => void; onSave: (dataUrl: string) => Promise<unknown> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [inked, setInked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    const c = ref.current!;
    const dpr = window.devicePixelRatio || 1;
    const r = c.getBoundingClientRect();
    c.width = r.width * dpr; c.height = r.height * dpr;
    const ctx = c.getContext("2d")!;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 2.4; ctx.strokeStyle = "#2A1E17";
  }, []);

  const pt = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e: React.PointerEvent) => {
    e.preventDefault(); ref.current!.setPointerCapture(e.pointerId); drawing.current = true;
    const ctx = ref.current!.getContext("2d")!; const [x, y] = pt(e); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke();
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return; const ctx = ref.current!.getContext("2d")!; const [x, y] = pt(e); ctx.lineTo(x, y); ctx.stroke(); setInked(true);
  };
  const up = () => { drawing.current = false; };
  const clear = () => { const c = ref.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setInked(false); setErr(""); };
  const save = async () => {
    if (!inked || busy) return;
    setBusy(true); setErr("");
    try { await onSave(ref.current!.toDataURL("image/png")); } catch (e) { setErr(errText(e)); setBusy(false); }
  };

  return (
    <div className="sign-sheet" role="dialog" aria-modal="true" aria-label="Sign here">
      <div className="sign-sheet-in">
        <h3 className="serif">Sign here</h3>
        <p className="muted small">Draw your signature with your finger. Nothing is saved until you tap Save.</p>
        <div className="sigpad">
          <canvas ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Signature pad" />
          <div className="sigpad-line"><span>Sign here</span></div>
        </div>
        {err && <p className="error" role="alert">{err}</p>}
        <div className="sign-sheet-btns">
          <button type="button" className="btn secondary" onClick={clear} disabled={busy}>Clear</button>
          <button type="button" className="btn secondary" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="btn primary" onClick={save} disabled={!inked || busy}>{busy ? "Saving" : "Save"}</button>
        </div>
      </div>
    </div>
  );
}
