// Turns Scribe's recorded lines (stored as base64 text in scribe-voice-src) into mp3 files in public/scribe-voice at build time.
// The recordings were made once with Kokoro (free, Apache-2.0), voice am_michael.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
const src = new URL("../scribe-voice-src/", import.meta.url);
const out = new URL("../public/scribe-voice/", import.meta.url);
mkdirSync(out, { recursive: true });
let n = 0;
for (const f of readdirSync(src)) {
  if (!f.endsWith(".mp3.b64")) continue;
  writeFileSync(new URL(f.replace(/\.b64$/, ""), out), Buffer.from(readFileSync(new URL(f, src), "utf8"), "base64"));
  n++;
}
console.log("Scribe voice: " + n + " recorded lines");
