import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ctLongDate, fmtTimeZ } from "../tz";

const PASS = 80;
const CW = 2000;
const CH = 1540; // landscape certificate, high resolution for Photos/Files

export type CertInfo = { name: string; module: string; score: number; at: string };

const stamp = (iso: string) => `${ctLongDate(new Date(iso))} · ${fmtTimeZ(iso)}`;
const fileName = (c: CertInfo) =>
  `Aunt-Jodi-Certificate-${c.name}-${c.module}`.replace(/[^\w]+/g, "-").replace(/-+/g, "-") + ".png";

/** Draw a crisp Certificate of Completion onto a canvas (no external libraries). */
export function drawCertificate(canvas: HTMLCanvasElement, c: CertInfo, logo?: HTMLImageElement | null) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.width = CW; canvas.height = CH;
  const w = CW, h = CH;
  ctx.fillStyle = "#FFFBF5"; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#3A271D"; ctx.lineWidth = 18; ctx.strokeRect(48, 48, w - 96, h - 96);
  ctx.lineWidth = 3; ctx.strokeRect(72, 72, w - 144, h - 144);
  // inner hairline
  ctx.strokeStyle = "#C4B6A4"; ctx.lineWidth = 2; ctx.strokeRect(96, 96, w - 192, h - 192);

  if (logo) {
    const s = 110;
    ctx.drawImage(logo, (w - s) / 2, 130, s, s);
  }

  const mid = w / 2;
  ctx.fillStyle = "#5A4030";
  ctx.font = "600 32px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.letterSpacing = "6px";
  ctx.fillText("AUNT JODI'S CAREGIVERS", mid, logo ? 280 : 220);
  ctx.letterSpacing = "0px";

  ctx.fillStyle = "#1A1410";
  ctx.font = "italic 86px Fraunces, Palatino, 'Times New Roman', serif";
  ctx.fillText("Certificate of Completion", mid, logo ? 400 : 360);

  ctx.fillStyle = "#5A4030";
  ctx.font = "28px Inter, system-ui, sans-serif";
  ctx.fillText("This certifies that", mid, 500);

  ctx.fillStyle = "#1A1410";
  ctx.font = "700 92px Fraunces, Palatino, 'Times New Roman', serif";
  ctx.fillText(c.name, mid, 630);
  // underline the name
  const nw = ctx.measureText(c.name).width;
  ctx.strokeStyle = "#C4B6A4"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(mid - nw / 2 - 20, 655); ctx.lineTo(mid + nw / 2 + 20, 655); ctx.stroke();

  ctx.fillStyle = "#2A221C";
  ctx.font = "32px Inter, system-ui, sans-serif";
  ctx.fillText("has successfully completed the required training", mid, 740);

  ctx.fillStyle = "#1A1410";
  ctx.font = "italic 48px Fraunces, Palatino, 'Times New Roman', serif";
  wrapCenter(ctx, c.module, mid, 830, w - 320, 60);

  ctx.font = "700 44px Inter, system-ui, sans-serif";
  ctx.fillText(`Score  ${c.score}%`, mid, 1000);

  ctx.fillStyle = "#5A4030";
  ctx.font = "28px Inter, system-ui, sans-serif";
  ctx.fillText(`Completed  ${stamp(c.at)}`, mid, 1085);

  ctx.font = "22px Inter, system-ui, sans-serif";
  ctx.fillText("Required training for the care team  ·  America/Chicago time", mid, 1320);
  ctx.fillText("Aunt Jodi's Caregivers", mid, 1365);
}

function wrapCenter(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const t = line ? line + " " + word : word;
    if (ctx.measureText(t).width > max && line) { lines.push(line); line = word; }
    else line = t;
  }
  if (line) lines.push(line);
  const start = y - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, x, start + i * lh));
}

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/icons/caring-hands-192-v3.png";
  });
}

async function blobOf(c: CertInfo): Promise<Blob> {
  const canvas = document.createElement("canvas");
  const logo = await loadLogo();
  drawCertificate(canvas, c, logo);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), "image/png"));
  if (!blob || blob.size < 1000) throw new Error("Couldn't create the certificate image.");
  return blob;
}

/** On-screen certificate plus Save (PNG) and Print, for a caregiver who has passed this module. */
export default function Certificate({ info, compact = false }: { info: CertInfo; compact?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let url: string | null = null; let cancelled = false;
    (async () => {
      try {
        const logo = await loadLogo();
        if (canvasRef.current) drawCertificate(canvasRef.current, info, logo);
        const blob = await blobOf(info);
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      } catch { /* the canvas still shows if draw succeeded */ }
    })();
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [info.name, info.module, info.score, info.at]);

  async function save() {
    setBusy(true); setMsg("");
    try {
      const blob = await blobOf(info);
      const file = new File([blob], fileName(info), { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[]; title?: string }) => Promise<void> };
      if (typeof nav.canShare === "function" && nav.canShare({ files: [file] }) && nav.share) {
        try { await nav.share({ files: [file], title: "Certificate of Completion" }); setMsg("✓ Certificate ready. Choose Save Image to keep it in Photos."); setBusy(false); return; }
        catch (e) { if ((e as Error).name === "AbortError") { setBusy(false); return; } }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = fileName(info);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setMsg("✓ Certificate saved. On iPhone, if you don't see the file, long-press the certificate and choose Save to Photos.");
    } catch (e) { setMsg((e as Error).message || "Couldn't save the certificate."); }
    finally { setBusy(false); }
  }

  function printCert() { setPrinting(true); }

  useEffect(() => {
    if (!printing) return;
    const prev = document.body.className;
    document.body.classList.add("printing-certificate");
    document.body.classList.remove("printing-admin-report", "print-mode");
    const t = window.setTimeout(() => window.print(), 250);
    const onAfter = () => { /* stay open so they can print again */ };
    addEventListener("afterprint", onAfter);
    return () => { window.clearTimeout(t); document.body.className = prev; removeEventListener("afterprint", onAfter); };
  }, [printing]);

  if (info.score < PASS) return null;

  return (
    <div className={"certificate-block" + (compact ? " compact" : "")} data-certificate>
      <p className="eyebrow">Certificate of Completion</p>
      <canvas ref={canvasRef} className="cert-canvas" width={CW} height={CH} aria-label={`Certificate of Completion for ${info.name}, ${info.module}, ${info.score}%`} />
      <div className="cert-actions">
        <button type="button" className="btn primary cert-save" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save Certificate"}</button>
        <button type="button" className="btn secondary cert-print" onClick={printCert}>Print Certificate</button>
      </div>
      {msg && <p className="small" role="status">{msg}</p>}
      {printing && createPortal(
        <div className="cert-print-overlay" role="dialog" aria-label="Print certificate">
          <div className="cert-toolbar">
            <button type="button" className="btn primary" onClick={() => window.print()}>Print</button>
            <button type="button" className="btn secondary" onClick={() => setPrinting(false)}>Close</button>
            <p className="small muted">On iPhone: tap Print, then Share → Print or Save as PDF.</p>
          </div>
          <article id="cert-print-root" className="cert-print-doc">
            {previewUrl
              ? <img src={previewUrl} alt={`Certificate of Completion: ${info.name}, ${info.module}, ${info.score}%, ${stamp(info.at)}`} />
              : <div className="cert-fallback">
                  <p className="print-kicker">Aunt Jodi's Caregivers</p>
                  <h1>Certificate of Completion</h1>
                  <p>This certifies that</p>
                  <p className="cert-name">{info.name}</p>
                  <p>has successfully completed the required training</p>
                  <p className="cert-mod">{info.module}</p>
                  <p><strong>Score {info.score}%</strong></p>
                  <p>Completed {stamp(info.at)}</p>
                </div>}
          </article>
        </div>,
        document.body,
      )}
    </div>
  );
}
