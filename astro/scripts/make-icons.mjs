// Génère les icônes de l'application à partir du logo : npm run icons
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const SRC = "public/images/LogoDompierre.png";
const BG = { r: 11, g: 61, b: 42, alpha: 1 }; // vert foncé du club
mkdirSync("public/icons", { recursive: true });

for (const [name, size, pad] of [["icon-192", 192, 0.1], ["icon-512", 512, 0.1], ["maskable-512", 512, 0.22], ["apple-touch-icon", 180, 0.1]]) {
  const inner = Math.round(size * (1 - 2 * pad));
  const logo = await sharp(SRC).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: logo, gravity: "centre" }]).png().toFile(`public/icons/${name}.png`);
  console.log("✓", name);
}
