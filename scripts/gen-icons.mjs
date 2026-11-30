// Renders the SVG app icon to the PNG sizes iPhone / PWA installs need.
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";
const full = readFileSync("public/icons/icon-full.svg", "utf8");
const round = readFileSync("public/icons/icon.svg", "utf8");
const out = [
  [full, 180, "public/apple-touch-icon.png"],
  [full, 180, "public/icons/apple-touch-icon-180.png"],
  [full, 192, "public/icons/icon-192.png"],
  [full, 512, "public/icons/icon-512.png"],
  [full, 512, "public/icons/icon-maskable-512.png"],
  [round, 64, "public/icons/favicon-64.png"],
];
for (const [svg, size, path] of out) {
  const png = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
  writeFileSync(path, png);
}
console.log("icons generated");
