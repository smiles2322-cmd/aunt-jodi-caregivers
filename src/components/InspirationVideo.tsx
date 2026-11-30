import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import type { Inspiration } from "../data";

export const FPS = 30;
export const DURATION = 330;

export function InspirationVideo({ item, dateLabel }: { item: Inspiration; dateLabel: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = item.text.split(" ");
  const bgShift = interpolate(frame, [0, DURATION], [0, 40]);
  const glow = interpolate(Math.sin(frame / 22), [-1, 1], [0.35, 0.6]);
  const kicker = spring({ frame: frame - 4, fps, config: { damping: 200 } });
  const refIn = spring({ frame: frame - (14 + words.length * 3.2 + 10), fps, config: { damping: 18, mass: 0.7 } });
  const rule = interpolate(frame, [8, 40], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const fadeOut = interpolate(frame, [DURATION - 18, DURATION], [1, 0.0], { extrapolateLeft: "clamp" });
  const size = item.text.length > 110 ? 30 : item.text.length > 70 ? 35 : 40;

  return (
    <AbsoluteFill style={{ background: `linear-gradient(${150 + bgShift}deg, #3A271D 0%, #6E4330 48%, #B8704A 100%)`, fontFamily: "'Fraunces Variable', Georgia, serif", color: "#FFF6EA", opacity: fadeOut }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 78% 18%, rgba(255,226,196,${glow}) 0%, rgba(255,226,196,0) 45%)` }} />
      {[...Array(14)].map((_, i) => {
        const x = (i * 97) % 100, y0 = (i * 53) % 100;
        const y = (y0 - frame * (0.05 + (i % 4) * 0.02) + 100) % 100;
        return <div key={i} style={{ position: "absolute", left: `${x}%`, top: `${y}%`, width: 3 + (i % 3), height: 3 + (i % 3), borderRadius: 99, background: "#FFE7CC", opacity: 0.18 + (i % 4) * 0.08 }} />;
      })}
      <div style={{ position: "absolute", inset: 0, padding: "54px 56px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ fontFamily: "'Inter Variable', system-ui, sans-serif", fontSize: 17, letterSpacing: 3.2, textTransform: "uppercase", fontWeight: 600, opacity: kicker, transform: `translateY(${(1 - kicker) * 12}px)`, color: "#F5D9BC" }}>
          {item.type === "Bible" ? "Verse of the day" : "Today's encouragement"} · {dateLabel}
        </div>
        <div style={{ height: 2, width: 110 * rule, background: "#F0C9A3", margin: "18px 0 26px", borderRadius: 2 }} />
        <div style={{ fontSize: size, lineHeight: 1.28, fontWeight: 520, letterSpacing: -0.3 }}>
          {words.map((w, i) => {
            const t = spring({ frame: frame - (14 + i * 3.2), fps, config: { damping: 200 } });
            return <span key={i} style={{ display: "inline-block", marginRight: "0.26em", opacity: t, transform: `translateY(${(1 - t) * 14}px)`, filter: `blur(${(1 - t) * 4}px)` }}>{w}</span>;
          })}
        </div>
        {item.ref && (
          <div style={{ marginTop: 26, fontFamily: "'Inter Variable', system-ui, sans-serif", fontSize: 20, fontWeight: 600, letterSpacing: 0.4, color: "#F5D9BC", opacity: refIn, transform: `translateX(${(1 - refIn) * -16}px)` }}>
            — {item.ref}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
}
