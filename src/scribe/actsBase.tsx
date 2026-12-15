import { type Act, INK, CLAY, GOLD, RED, GRN, BLU, PINK, WOOD, S, heart, Sparkle, Notes, Pop } from "./kit";

const duster = ["#F28FB1", "#FFD27F", "#9BD3F2", "#B6E3A8"];
/** Actions that stay in every season: scribble, small idle moves, exercise, chores, talents and little life moments. */
export const BASE_ACTS: Act[] = [
  // ---- the pen scribbling in the air (he does this often) ----
  { id: "scribble", ms: 3400, w: 4, front: () => <g>
      <path className="a-draw" pathLength={100} d="M56 104 q4 -11 8 0 t8 0 t8 0 t8 -3" stroke={INK} strokeWidth="2.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path className="a-draw" style={S({ "--d": "1s" })} pathLength={100} d="M60 90 c6 -11 12 7 18 -4 s9 7 15 -3" stroke={CLAY} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path className="a-draw" style={S({ "--d": "1.9s" })} pathLength={100} d="M62 76 q8 -9 14 0 q5 8 11 -2" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <Sparkle x={90} y={98} s={4.5} d={1.2} /><Sparkle x={92} y={70} s={3.4} d={2.4} c={CLAY} /></g> },
  // ---- small idle moves ----
  { id: "wavehi", ms: 2000, face: "wave" }, { id: "think", ms: 3200, face: "thinking" }, { id: "cheer", ms: 3400, face: "cheer" }, { id: "knock", ms: 3000, face: "alert" },
  { id: "look", ms: 1750 }, { id: "brows", ms: 1500 }, { id: "tap", ms: 1900 }, { id: "stretch", ms: 1900 }, { id: "nod", ms: 1400 },
  // ---- exercise ----
  { id: "jacks", ms: 3400 }, { id: "squat", ms: 3300 }, { id: "pump", ms: 3000 }, { id: "bend", ms: 3400 },
  { id: "march", ms: 3000 },
  // ---- chores ----
  { id: "sweep", ms: 3600,
    hl: () => <g><path d="M6 62 L5 103" stroke={WOOD} strokeWidth="2.6" strokeLinecap="round" /><path d="M-3 103 L13 103 L15 113 L-5 113 Z" fill={GOLD} /><path d="M0 106 L-1 112 M4 106 L4 112 M8 106 L9 112" stroke="#B5833A" strokeWidth=".9" /></g>,
    back: () => <g><circle className="a-float" style={S({ "--d": "0s", "--fy": "-8px" })} cx="-4" cy="110" r="2.4" fill="#E4D8CA" /><circle className="a-float" style={S({ "--d": "0.7s", "--fy": "-8px" })} cx="6" cy="110" r="2" fill="#E4D8CA" /><circle className="a-float" style={S({ "--d": "1.4s", "--fy": "-8px" })} cx="14" cy="110" r="2.6" fill="#E4D8CA" /></g> },
  { id: "dust", ms: 3400,
    hr: () => <g><path d="M75 35 L83 22" stroke={WOOD} strokeWidth="2.4" strokeLinecap="round" /><g transform="rotate(32 84 20)">{duster.map((c, i) => <ellipse key={c} cx={80.6 + i * 2.3} cy="14" rx="1.9" ry="7" fill={c} />)}</g></g>,
    front: () => <g><circle className="a-float" style={S({ "--d": "0s", "--fy": "-10px" })} cx="84" cy="30" r="1.6" fill="#D9CBB8" /><circle className="a-float" style={S({ "--d": "0.8s", "--fy": "-10px" })} cx="90" cy="24" r="1.3" fill="#D9CBB8" /><Sparkle x={90} y={34} s={3} d={1.1} /></g> },
  { id: "water", ms: 3800,
    hr: () => <g><rect x="71" y="30" width="13" height="10" rx="3" fill={BLU} /><path d="M71 33 L64 27 L66 25 L72 30 Z" fill={BLU} /><path d="M84 33 q6 2 0 8" stroke={BLU} strokeWidth="2" fill="none" /><path d="M73 32 H80" stroke="#fff" strokeOpacity=".5" strokeWidth="1.4" strokeLinecap="round" /></g>,
    back: () => <g><path d="M77 100 H91 L89 111 H79 Z" fill="#C9744A" /><rect x="76" y="98" width="16" height="4" rx="1.6" fill="#D98A5E" /><g className="a-grow"><path d="M84 98 V84" stroke={GRN} strokeWidth="2" strokeLinecap="round" /><path d="M84 90 q-9 -2 -8 -9 q8 0 8 9 Z" fill="#4CB070" /><path d="M84 86 q9 -2 8 -9 q-8 0 -8 9 Z" fill="#3E9A5E" /></g></g>,
    front: () => <g>{[0, 0.5, 1].map((d) => <ellipse key={d} className="a-drop" style={S({ "--d": d + "s" })} cx="79" cy="58" rx="1.2" ry="2" fill="#6FB4F0" />)}</g> },
  { id: "fold", ms: 3400,
    over: () => <g><g className="a-fold"><rect x="22" y="63" width="36" height="14" rx="2.4" fill="#6FB7C9" /><path d="M22 70 H58" stroke="#fff" strokeOpacity=".45" strokeWidth="1.2" /><path d="M40 63 V77" stroke="#4E98AB" strokeWidth="1" /></g></g> },
  { id: "wipe", ms: 3400,
    hr: () => <g><rect x="70" y="30" width="10" height="7" rx="2.4" fill="#FFE27A" stroke="#E0B84A" strokeWidth=".8" /></g>,
    front: () => <g><rect x="73" y="26" width="21" height="42" rx="3" fill="#CDEBFA" fillOpacity=".55" stroke="#8FC6E8" strokeWidth="1.6" /><path d="M77 32 L88 50 M77 42 L84 54" stroke="#fff" strokeOpacity=".8" strokeWidth="1.6" strokeLinecap="round" /><Sparkle x={89} y={31} s={4} d={2} c="#fff" /></g> },
  { id: "trash", ms: 3600,
    hl: () => <g><path d="M-3 72 C-8 85 -5 95 6 96 C17 95 17 85 11 72 Z" fill="#55646E" /><path d="M0 72 L6 64 L12 72 Z" fill="#6A7C88" /><path d="M-1 80 Q4 76 8 82" stroke="#fff" strokeOpacity=".3" strokeWidth="1.4" fill="none" /></g> },
  // ---- talents ----
  { id: "juggle", ms: 3600, front: () => <g><g className="a-orbit">{[RED, GOLD, BLU].map((c, i) => <g key={c} transform={"rotate(" + i * 120 + " 80 52)"}><circle cx="80" cy="40" r="3.8" fill={c} /><circle cx="78.8" cy="38.6" r="1.2" fill="#fff" opacity=".7" /></g>)}</g></g> },
  { id: "dance", ms: 3600, front: () => <Notes x={76} y={44} c={CLAY} /> },
  { id: "flip", ms: 2200, front: () => <g><Sparkle x={-4} y={96} s={4} d={1.7} /><Sparkle x={86} y={96} s={4} d={1.9} c={CLAY} /></g> },
  { id: "cartwheel", ms: 2600, front: () => <g><Sparkle x={-4} y={90} s={3.6} d={1.2} /><Sparkle x={88} y={90} s={3.6} d={1.5} c={CLAY} /></g> },
  { id: "guitar", ms: 4000,
    under: () => <g><path d="M36 84 L5 68" stroke="#6B4630" strokeWidth="3.6" strokeLinecap="round" /><path d="M3 66 L-3 63 L-1 59 L6 63 Z" fill="#6B4630" /><path d="M42 70 C54 68 56 80 52 86 C56 92 48 96 40 92 C30 94 26 84 32 80 C28 74 34 70 42 70 Z" fill="#D9985F" stroke="#9A6234" strokeWidth="1.2" /><circle cx="42" cy="81" r="4.2" fill="#4A2D1C" /><path d="M32 86 L52 78" stroke="#fff" strokeOpacity=".7" strokeWidth=".9" /><path d="M36 76 q5 -3 10 -1" stroke="#fff" strokeOpacity=".4" strokeWidth="1.6" fill="none" strokeLinecap="round" /></g>,
    front: () => <Notes x={74} y={48} c={INK} /> },
  { id: "drum", ms: 3600,
    under: () => <g><ellipse cx="40" cy="73" rx="19" ry="4.4" fill="#F4EBDD" stroke="#C9B79C" strokeWidth="1" /><path d="M21 73 V85 Q40 94 59 85 V73 Q40 80 21 73 Z" fill={RED} /><path d="M26 76 L30 88 M34 79 L37 91 M43 79 L43 91 M52 77 L49 90" stroke="#fff" strokeOpacity=".6" strokeWidth="1.2" /><path d="M21 80 Q40 89 59 80" stroke="#8E1E27" strokeWidth="1.1" fill="none" /></g>,
    hl: () => <path d="M5 70 L-2 79" stroke="#F1D6B0" strokeWidth="2.2" strokeLinecap="round" />,
    hr: () => <path d="M75 35 L79 27" stroke="#F1D6B0" strokeWidth="2.2" strokeLinecap="round" />,
    front: () => <Notes x={74} y={46} c={CLAY} /> },
  { id: "magic", ms: 3600,
    hr: () => <g><path d="M75 35 L87 21" stroke={INK} strokeWidth="2.6" strokeLinecap="round" /><path d="M84 24 L87 21" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></g>,
    front: () => <g><Sparkle x={88} y={16} s={5.5} d={0} /><Sparkle x={80} y={8} s={3.4} d={0.5} c="#E56BA2" /><Sparkle x={92} y={30} s={3.4} d={0.9} c="#5BB6E8" /><Sparkle x={74} y={20} s={3} d={1.3} c={GRN} /><Sparkle x={86} y={4} s={3} d={1.7} c={RED} /></g> },
  { id: "airheart", ms: 3400, front: () => <g><path className="a-draw" pathLength={100} d={heart(80, 62, 9)} stroke={PINK} strokeWidth="3" fill="none" strokeLinejoin="round" /><path className="a-fadein" style={S({ "--d": "1.7s" })} d={heart(80, 62, 9)} fill={PINK} /><Sparkle x={92} y={50} s={3.4} d={2} /></g> },
  { id: "airstar", ms: 3400, front: () => <g><path className="a-draw" pathLength={100} d={"M80 50 L83.4 59 L92 59.6 L85.4 65.4 L87.6 74 L80 69.2 L72.4 74 L74.6 65.4 L68 59.6 L76.6 59 Z"} stroke={GOLD} strokeWidth="3" fill="none" strokeLinejoin="round" /><path className="a-fadein" style={S({ "--d": "1.7s" })} d="M80 50 L83.4 59 L92 59.6 L85.4 65.4 L87.6 74 L80 69.2 L72.4 74 L74.6 65.4 L68 59.6 L76.6 59 Z" fill={GOLD} /></g> },
  { id: "balance", ms: 3600, front: () => <g><Sparkle x={52} y={110} s={3.4} d={0.4} /><Sparkle x={28} y={110} s={3} d={1.4} c={CLAY} /></g> },
  // ---- little life moments ----
  { id: "yawn", ms: 3000, mouth: "yawn" },
  { id: "cocoa", ms: 4000,
    hr: () => <g><path d="M70 31 H82 V40 Q82 43 79 43 H73 Q70 43 70 40 Z" fill="#FFFFFF" stroke="#D9CBB8" strokeWidth="1" /><path d="M82 33 q5 1 0 7" stroke="#D9CBB8" strokeWidth="1.8" fill="none" /><rect x="71" y="32" width="10" height="3" rx="1.4" fill="#6B3E26" /><circle cx="74" cy="32" r="1.8" fill="#fff" /><circle cx="78" cy="32.4" r="1.6" fill="#FFE9F0" /><rect x="70" y="37" width="12" height="2.4" fill={RED} /></g>,
    front: () => <g><path className="a-float" style={S({ "--fy": "-14px" })} d="M74 24 q-3 -4 0 -8" stroke="#C9BFB1" strokeWidth="1.6" fill="none" strokeLinecap="round" /><path className="a-float" style={S({ "--d": "0.9s", "--fy": "-14px" })} d="M79 24 q-3 -4 0 -8" stroke="#C9BFB1" strokeWidth="1.6" fill="none" strokeLinecap="round" /></g> },
  { id: "book", ms: 4200, eyes: { x: 0, y: 2.8 },
    under: () => <g><path d="M21 68 Q31 63 40 68 V87 Q31 82 21 87 Z" fill="#FFF8EA" stroke="#C9B79C" strokeWidth="1" /><path d="M59 68 Q49 63 40 68 V87 Q49 82 59 87 Z" fill="#FFF8EA" stroke="#C9B79C" strokeWidth="1" /><path d="M25 72 Q31 70 36 72 M25 76 Q31 74 36 76 M25 80 Q31 78 36 80 M44 72 Q49 70 55 72 M44 76 Q49 74 55 76" stroke="#C9B79C" strokeWidth="1" fill="none" /><g className="a-page"><path d="M59 68 Q49 63 40 68 V87 Q49 82 59 87 Z" fill="#FFFDF6" stroke="#C9B79C" strokeWidth="1" /></g><path d="M19 87 Q31 83 40 88 Q49 83 61 87" stroke="#9C3B2E" strokeWidth="2" fill="none" /></g> },
  { id: "hello", ms: 2600, front: () => <g><Sparkle x={86} y={22} s={4} d={0.3} /><Sparkle x={92} y={36} s={3} d={0.9} c={CLAY} /></g> },
  { id: "sneeze", ms: 3000, mouth: "o", front: () => <g>{[0, 1, 2].map((i) => <circle key={i} className="a-puff" style={S({ "--d": "1.15s", "--py": i * 4 - 4 + "px" })} cx="58" cy="66" r={2.2 - i * 0.3} fill="#E9F1F7" stroke="#C5D6E3" strokeWidth=".6" />)}</g> },
  { id: "bulb", ms: 2800, front: () => <g><Pop d={0.2}><circle cx="82" cy="-2" r="6.2" fill="#FFE27A" /><path d="M79 6 H85 V9 H79 Z" fill="#B8B0A4" /><circle cx="80" cy="-4" r="1.8" fill="#fff" opacity=".8" /></Pop><path className="a-spark" d="M82 -12 V-16 M91 -4 H95 M73 -4 H69 M89 -10 L92 -13 M75 -10 L72 -13" stroke="#E0B84A" strokeWidth="1.6" strokeLinecap="round" /></g> },
  { id: "hum", ms: 3600, front: () => <Notes x={76} y={40} c={BLU} /> },
  { id: "peek", ms: 2600 },
];
