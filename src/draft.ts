/** Unsaved-typing backup on this phone, per caregiver. Kept until the database confirms the save,
 *  so a refresh, poll, lock, lost session or iPhone backgrounding never loses what was typed. */
export type Draft = { text: string; at: string };
const key = (who: string, box: string) => `ajc-draft:${box}:${who}`;
export function getDraft(who: string, box = "notes"): Draft | null {
  try { const d = JSON.parse(localStorage.getItem(key(who, box)) || "null"); return d && typeof d.text === "string" ? d : null; } catch { return null; }
}
export function putDraft(who: string, text: string, box = "notes") {
  try { localStorage.setItem(key(who, box), JSON.stringify({ text, at: new Date().toISOString() })); } catch { /* storage full or blocked */ }
}
export function clearDraft(who: string, box = "notes") { try { localStorage.removeItem(key(who, box)); } catch { /* */ } }
/** Names that have unsaved typing on this phone (shown on the lock screen). */
export function draftOwners(): string[] {
  const out = new Set<string>();
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ""; const m = k.match(/^ajc-draft:[a-z]+:(.+)$/); if (m && getDraft(m[1], k.split(":")[1])?.text.trim()) out.add(m[1]); } } catch { /* */ }
  return [...out];
}

/** Whiteboard photo paragraph added this shift, per caregiver. A later photo in the SAME shift replaces it instead of repeating it. */
type Wb = { shift: string; text: string };
const wbKey = (who: string) => "ajc-wb:" + who;
export function getWb(who: string): Wb | null {
  try { const d = JSON.parse(localStorage.getItem(wbKey(who)) || "null"); return d && typeof d.text === "string" && typeof d.shift === "string" ? d : null; } catch { return null; }
}
export function putWb(who: string, shift: string, text: string) {
  try { localStorage.setItem(wbKey(who), JSON.stringify({ shift, text })); } catch { /* storage full or blocked */ }
}
/** Put a new whiteboard paragraph in the box: replace this shift's earlier whiteboard paragraph if it is still there word for word, otherwise add it at the end. */
export function withWhiteboard(box: string, prev: string | null, next: string): string {
  const old = (prev || "").trim();
  const at = old ? box.indexOf(old) : -1;
  if (at >= 0) return box.slice(0, at) + next + box.slice(at + old.length);
  return (box.trimEnd() ? box.trimEnd() + "\n\n" : "") + next;
}

