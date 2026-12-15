import { GOLD, RED, PINK, heart, star5, type SeasonId } from "./kit";

/** The hat or accessory for each season. Drawn on top of the pen cap, with the same soft shading as the rest of Scribe. */
const lg = (id: string, a: string, b: string, c: string, d: string) => <linearGradient id={id} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor={a} /><stop offset=".3" stopColor={c} /><stop offset=".62" stopColor={b} /><stop offset="1" stopColor={d} /></linearGradient>;
export default function Hat({ season, uid }: { season: SeasonId; uid: string }) {
  const g = (n: string) => "url(#" + uid + n + ")";
  const shade = <linearGradient id={uid + "hv"} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".22" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#2A1010" stopOpacity=".3" /></linearGradient>;
  const furG = lg(uid + "fur", "#D9CDBB", "#F4EDE0", "#FFFFFF", "#D2C4AE");
  switch (season) {
    case "christmas": {
      const hatD = "M67 -1 C64 -13 46 -19 30 -14 C18 -10 9 -3 4 7 C9 9 13 5 16 1 L16 -1 Z";
      return <g className="pen-hat"><defs>{shade}{furG}{lg(uid + "red", "#8E1420", "#D8323F", "#FF6A70", "#A51B28")}<radialGradient id={uid + "pom"} cx=".38" cy=".34" r=".75"><stop offset="0" stopColor="#fff" /><stop offset=".7" stopColor="#F2EADB" /><stop offset="1" stopColor="#CDBFA8" /></radialGradient></defs>
        <path d={hatD} fill={g("red")} /><path d={hatD} fill={g("hv")} /><path d="M22 -11 C34 -17 50 -15 60 -7" stroke="#fff" strokeOpacity=".4" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <rect x="9" y="-5" width="62" height="10" rx="5" fill={g("fur")} stroke="#CDBFA8" strokeWidth=".7" /><path d="M15 -2.2 H65" stroke="#fff" strokeOpacity=".9" strokeWidth="1.4" strokeLinecap="round" /><path d="M13 3 H67" stroke="#BFAF96" strokeOpacity=".5" strokeWidth="1" strokeLinecap="round" />
        <circle cx="4" cy="8" r="5.8" fill={g("pom")} stroke="#CDBFA8" strokeWidth=".7" /><circle cx="2.4" cy="6.2" r="1.6" fill="#fff" opacity=".85" /></g>;
    }
    case "newyear":
      return <g className="pen-hat" transform="rotate(8 40 2)"><defs>{shade}{lg(uid + "pty", "#4B2BA6", "#7B4FD6", "#A98BF0", "#4B2BA6")}</defs>
        <path d="M23 3 L40 -17 L57 3 Z" fill={g("pty")} /><path d="M23 3 L40 -17 L57 3 Z" fill={g("hv")} /><path d="M29.5 -4 L50.5 -4 M34.5 -10.5 L45.5 -10.5" stroke={GOLD} strokeWidth="2.4" /><circle cx="33" cy="-0.2" r="1.3" fill={GOLD} /><circle cx="47" cy="-0.2" r="1.3" fill={GOLD} /><circle cx="40" cy="-6" r="1.2" fill="#fff" />
        <ellipse cx="40" cy="3" rx="19" ry="3" fill="#F5C242" /><path d={star5(40, -18, 4.2)} fill={GOLD} stroke="#C98E2C" strokeWidth=".7" /></g>;
    case "winter":
      return <g className="pen-hat"><defs>{shade}{lg(uid + "bn", "#2C5F9E", "#4A90D9", "#8CC0F2", "#2C5F9E")}</defs>
        <path d="M13 3 C13 -9 25 -13 40 -13 C55 -13 67 -9 67 3 Z" fill={g("bn")} /><path d="M13 3 C13 -9 25 -13 40 -13 C55 -13 67 -9 67 3 Z" fill={g("hv")} />
        <rect x="11" y="-2" width="58" height="9" rx="4" fill="#E9F1FA" stroke="#B8CCE2" strokeWidth=".7" />{[17, 24, 31, 38, 45, 52, 59, 65].map((x) => <path key={x} d={"M" + x + " -1 V6"} stroke="#B8CCE2" strokeWidth="1" />)}<path d="M18 -9 C26 -12 36 -12 44 -11" stroke="#fff" strokeOpacity=".45" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <circle cx="40" cy="-14" r="5" fill="#fff" stroke="#D5E2F0" strokeWidth=".8" /><circle cx="38.4" cy="-15.6" r="1.4" fill="#fff" /></g>;
    case "valentine":
      return <g className="pen-hat"><path d="M15 7 Q40 -7 65 7" stroke="#F28FB1" strokeWidth="3.2" fill="none" strokeLinecap="round" /><path d="M28 -0.4 Q23 -6 27 -11 M52 -0.4 Q57 -6 53 -11" stroke="#E56BA2" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d={heart(27, -13, 4.6)} fill={RED} /><path d={heart(53, -13, 4.6)} fill={PINK} /><circle cx="25.4" cy="-15" r="1.2" fill="#fff" opacity=".7" /><circle cx="51.4" cy="-15" r="1.2" fill="#fff" opacity=".7" /></g>;
    case "stpat":
      return <g className="pen-hat"><defs>{shade}{lg(uid + "gh", "#1E6B3E", "#2E9E5B", "#59C98A", "#1E6B3E")}</defs>
        <rect x="24" y="-14" width="32" height="17" rx="3" fill={g("gh")} /><rect x="24" y="-14" width="32" height="17" rx="3" fill={g("hv")} /><rect x="24" y="-4.4" width="32" height="5" fill="#16502E" /><rect x="35.4" y="-5.4" width="9.2" height="7" rx="1.4" fill={GOLD} stroke="#C98E2C" strokeWidth=".7" /><rect x="38.4" y="-3" width="3.2" height="2.4" fill="#16502E" />
        <ellipse cx="40" cy="3" rx="29" ry="4.4" fill="#2E9E5B" stroke="#1E6B3E" strokeWidth=".8" /><path d="M16 2 Q40 6 64 2" stroke="#fff" strokeOpacity=".3" strokeWidth="1" fill="none" /></g>;
    case "spring":
      return <g className="pen-hat"><defs>{lg(uid + "ear", "#E4D6C8", "#FFFFFF", "#FFF8F0", "#DCCBB8")}</defs>
        <g transform="rotate(-12 28 6)"><ellipse cx="28" cy="-4" rx="6.4" ry="13" fill={g("ear")} stroke="#D9CBB8" strokeWidth=".8" /><ellipse cx="28" cy="-3" rx="3.2" ry="9.6" fill="#F7B2C4" /></g>
        <g transform="rotate(14 52 6)"><ellipse cx="52" cy="-4" rx="6.4" ry="13" fill={g("ear")} stroke="#D9CBB8" strokeWidth=".8" /><ellipse cx="52" cy="-3" rx="3.2" ry="9.6" fill="#F7B2C4" /></g>
        <path d="M14 6 Q40 -2 66 6" stroke="#F28FB1" strokeWidth="3" fill="none" strokeLinecap="round" /></g>;
    case "summer":
      return <g className="pen-hat"><defs>{lg(uid + "sg", "#1B1B27", "#3A3A55", "#6B6B92", "#1B1B27")}</defs>
        <path d="M15 -1 Q40 -9 65 -1" stroke="#222" strokeWidth="1.6" fill="none" /><rect x="16" y="-8" width="21" height="12" rx="5.6" fill={g("sg")} stroke="#222" strokeWidth="1.4" /><rect x="43" y="-8" width="21" height="12" rx="5.6" fill={g("sg")} stroke="#222" strokeWidth="1.4" /><path d="M37 -3 Q40 -5 43 -3" stroke="#222" strokeWidth="1.8" fill="none" />
        <path d="M20 -5 L26 -5 M47 -5 L53 -5" stroke="#fff" strokeOpacity=".6" strokeWidth="1.6" strokeLinecap="round" /></g>;
    case "july4":
      return <g className="pen-hat"><defs>{shade}{lg(uid + "ub", "#1F3A82", "#2D4B9C", "#5C7BD6", "#1F3A82")}</defs>
        <rect x="24" y="-15" width="32" height="18" rx="3" fill={g("ub")} /><rect x="24" y="-15" width="32" height="18" rx="3" fill={g("hv")} /><rect x="24" y="-5" width="32" height="6" fill="#fff" /><path d="M24 -2 H56" stroke={RED} strokeWidth="2.4" /><path d={star5(33, -10, 2.6)} fill="#fff" /><path d={star5(47, -10, 2.6)} fill="#fff" />
        <ellipse cx="40" cy="3" rx="29" ry="4.4" fill="#D6303B" stroke="#9E1F2B" strokeWidth=".8" /></g>;
    case "backtoschool":
      return <g className="pen-hat"><defs>{shade}</defs><rect x="26" y="-3" width="28" height="9" rx="3" fill="#232C4A" /><path d="M9 -4 L40 -14 L71 -4 L40 6 Z" fill="#2E3A59" stroke="#1B223A" strokeWidth=".8" /><path d="M9 -4 L40 -14 L71 -4 L40 6 Z" fill={g("hv")} /><path d="M20 -8 L40 -13" stroke="#fff" strokeOpacity=".3" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="40" cy="-4" r="1.8" fill={GOLD} /><g className="a-tassel"><path d="M40 -4 L66 -3 V8" stroke={GOLD} strokeWidth="1.4" fill="none" /><rect x="64" y="7" width="4" height="7" rx="1.2" fill={GOLD} /></g></g>;
    case "fall":
      return <g className="pen-hat">{[[18, 2, -60, "#C9462C"], [28, -3, -30, "#E8832A"], [40, -5, 0, "#F0B13A"], [52, -3, 30, "#C9462C"], [62, 2, 60, "#E8832A"]].map(([x, y, r, c], i) => <g key={i} transform={"translate(" + x + " " + y + ") rotate(" + r + ")"}><path d="M0 0 C-5 -4 -3 -12 0 -15 C3 -12 5 -4 0 0 Z" fill={c as string} stroke="#7A3A0E" strokeWidth=".5" strokeOpacity=".5" /><path d="M0 -1 V-11" stroke="#7A3A0E" strokeOpacity=".5" strokeWidth=".8" /></g>)}</g>;
    case "halloween":
      return <g className="pen-hat"><defs>{shade}{lg(uid + "wz", "#4B2A7A", "#7A4FB5", "#A57DDA", "#4B2A7A")}</defs>
        <path d="M24 3 C30 -3 33 -10 46 -18 C44 -9 49 -3 56 3 Z" fill={g("wz")} /><path d="M24 3 C30 -3 33 -10 46 -18 C44 -9 49 -3 56 3 Z" fill={g("hv")} /><path d="M27 -1 H54" stroke={GOLD} strokeWidth="3" /><rect x="36.4" y="-3.4" width="7.6" height="5.6" rx="1.2" fill="none" stroke="#C98E2C" strokeWidth="1.2" />
        <ellipse cx="40" cy="3" rx="27" ry="4.2" fill="#6A3FA6" stroke="#4B2A7A" strokeWidth=".8" /><path d={star5(38, -10, 3.2)} fill="#FFE27A" /></g>;
    case "thanksgiving":
      return <g className="pen-hat"><defs>{shade}{lg(uid + "pg", "#17171C", "#2B2B33", "#4B4B58", "#17171C")}</defs>
        <path d="M25 3 L28 -14 H52 L55 3 Z" fill={g("pg")} /><path d="M25 3 L28 -14 H52 L55 3 Z" fill={g("hv")} /><path d="M25.6 -1 H54.4 V-6 H26.6 Z" fill="#E9DFC9" /><rect x="35.4" y="-7" width="9.2" height="8" rx="1" fill="none" stroke={GOLD} strokeWidth="1.6" /><path d="M33 -12 H47" stroke="#fff" strokeOpacity=".2" strokeWidth="1.4" strokeLinecap="round" />
        <ellipse cx="40" cy="3" rx="28" ry="4.4" fill="#25252C" stroke="#111" strokeWidth=".8" /></g>;
  }
}
