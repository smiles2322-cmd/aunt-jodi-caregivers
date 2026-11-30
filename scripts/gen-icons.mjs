// Renders the caring-hands SVG app icon to the PNG sizes iPhone / PWA installs need.
// File names carry a version (v3) so iPhones and browsers fetch the new icon instead of a cached one.
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";
const full = readFileSync("public/icons/caring-hands-full.svg", "utf8");
const round = readFileSync("public/icons/caring-hands.svg", "utf8");
const out = [
  [full, 180, "public/apple-touch-icon.png"],
  [full, 180, "public/icons/caring-hands-180-v3.png"],
  [full, 192, "public/icons/caring-hands-192-v3.png"],
  [full, 512, "public/icons/caring-hands-512-v3.png"],
  [full, 512, "public/icons/caring-hands-maskable-512-v3.png"],
  [round, 64, "public/icons/caring-hands-64-v3.png"],
];
for (const [svg, size, path] of out) {
  writeFileSync(path, new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng());
}
console.log("caring-hands icons generated");
