import type { CSSProperties, ReactNode } from "react";

/** Shared pieces for Scribe's actions: colors, small drawing helpers and the Act type. Everything is plain SVG shapes, animated with CSS. */
export type SeasonId = "christmas" | "newyear" | "winter" | "valentine" | "stpat" | "spring" | "summer" | "july4" | "backtoschool" | "fall" | "halloween" | "thanksgiving";
export type Act = {
  id: string;
  ms: number;                 // how long this action lasts
  w?: number;                 // how often it comes up (default 1)
  seasons?: SeasonId[];       // only in these seasons (none listed = every season)
  face?: "wave" | "thinking" | "cheer" | "alert"; // plays one of his whole-body faces
  mouth?: "sing" | "yawn" | "o";
  eyes?: { x: number; y: number };
  back?: () => ReactNode;     // drawn behind him, in the scene
  under?: () => ReactNode;    // on his body, under his hands
  over?: () => ReactNode;     // on his body, over his hands
  hl?: () => ReactNode;       // held in his left hand (moves with the arm)
  hr?: () => ReactNode;       // held in his right hand (moves with the arm)
  front?: () => ReactNode;    // in front, in the scene
};

export const INK = "#3A271D", CLAY = "#B5653F", GOLD = "#E0A458", RED = "#D6303B", GRN = "#2E8B57", BLU = "#4A90D9", PINK = "#F28FB1", ICE = "#7FB8E6", WOOD = "#B07B55";
export const S = (o: Record<string, string | number>) => o as CSSProperties;
export const star = (x: number, y: number, r: number) => "M" + x + " " + (y - r) + " Q" + x + " " + y + " " + (x + r) + " " + y + " Q" + x + " " + y + " " + x + " " + (y + r) + " Q" + x + " " + y + " " + (x - r) + " " + y + " Q" + x + " " + y + " " + x + " " + (y - r) + " Z";
export const heart = (x: number, y: number, s: number) => "M" + x + " " + (y + s * 0.9) + " C" + (x - s * 1.6) + " " + (y - s * 0.2) + " " + (x - s * 0.9) + " " + (y - s * 1.3) + " " + x + " " + (y - s * 0.4) + " C" + (x + s * 0.9) + " " + (y - s * 1.3) + " " + (x + s * 1.6) + " " + (y - s * 0.2) + " " + x + " " + (y + s * 0.9) + " Z";
/** Five point star outline (for a star placed on a tree, a flag, a wand). */
export const star5 = (x: number, y: number, r: number) => { const p: string[] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r; p.push((x + rr * Math.cos(a)).toFixed(1) + " " + (y + rr * Math.sin(a)).toFixed(1)); } return "M" + p.join(" L") + " Z"; };

export const Sparkle = ({ x, y, s = 4, c = GOLD, d = 0 }: { x: number; y: number; s?: number; c?: string; d?: number }) => <path className="a-spark" style={S({ "--d": d + "s" })} d={star(x, y, s)} fill={c} />;
export const Note = ({ x, y, d = 0, c = INK }: { x: number; y: number; d?: number; c?: string }) => (
  <g transform={"translate(" + x + " " + y + ")"}><g className="a-float" style={S({ "--d": d + "s", "--fy": "-22px" })}>
    <ellipse cx="0" cy="0" rx="2.8" ry="2.1" fill={c} transform="rotate(-20)" /><path d="M2.4 -0.4 V-9 q3.4 1 3.4 5" stroke={c} strokeWidth="1.5" fill="none" strokeLinecap="round" />
  </g></g>
);
export const Notes = ({ x = 74, y = 40, c = INK }: { x?: number; y?: number; c?: string }) => <g><Note x={x} y={y} c={c} /><Note x={x + 8} y={y + 8} d={0.8} c={c} /><Note x={x - 6} y={y + 14} d={1.5} c={c} /></g>;
export const Flake = ({ x, d = 0, s = 1 }: { x: number; d?: number; s?: number }) => (
  <g transform={"translate(" + x + " -6) scale(" + s + ")"}><g className="a-fall" style={S({ "--d": d + "s" })}><path d="M0 -3.4 V3.4 M-3 -1.7 L3 1.7 M-3 1.7 L3 -1.7" stroke={ICE} strokeWidth="1.3" strokeLinecap="round" /></g></g>
);
export const Pop = ({ d = 0, children }: { d?: number; children: ReactNode }) => <g className="a-pop" style={S({ "--d": d + "s" })}>{children}</g>;
