import { type Act, type SeasonId } from "./kit";
import { BASE_ACTS } from "./actsBase";
import { WINTER_ACTS } from "./actsWinter";
import { SEASON_ACTS } from "./actsSeason";
import "./acts.css";

export const ACTS: Act[] = [...BASE_ACTS, ...WINTER_ACTS, ...SEASON_ACTS];
export const ACT_BY_ID: Record<string, Act> = Object.fromEntries(ACTS.map((a) => [a.id, a]));
/** The actions he can pick from in a season: every everyday action plus that season's own. */
export const actsFor = (season: SeasonId) => ACTS.filter((a) => !a.seasons || a.seasons.includes(season));
/** Next action: random, never the same one twice in a row. Seasonal actions come up twice as often, and the scribble comes up most. */
export function nextAct(season: SeasonId, last: string): Act {
  const list = actsFor(season).filter((a) => a.id !== last);
  const wt = (a: Act) => (a.w ?? 1) * (a.seasons ? 2 : 1);
  let r = Math.random() * list.reduce((n, a) => n + wt(a), 0);
  for (const a of list) { r -= wt(a); if (r <= 0) return a; }
  return list[0];
}
