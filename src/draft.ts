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
