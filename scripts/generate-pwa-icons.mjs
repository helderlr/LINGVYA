import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "icons");
mkdirSync(outDir, { recursive: true });

const TEAL = [15, 118, 110];
const CREAM = [244, 241, 234];

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
    }
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function fillRect(pixels, size, x0, y0, x1, y1, color, round = 0) {
  const r = Math.max(0, Math.floor(round));
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      let inside = true;
      if (r > 0) {
        const lx = x - x0;
        const ly = y - y0;
        const rx = x1 - 1 - x;
        const ry = y1 - 1 - y;
        if (lx < r && ly < r && (lx - r) ** 2 + (ly - r) ** 2 > r * r) inside = false;
        if (rx < r && ly < r && (rx - r) ** 2 + (ly - r) ** 2 > r * r) inside = false;
        if (lx < r && ry < r && (lx - r) ** 2 + (ry - r) ** 2 > r * r) inside = false;
        if (rx < r && ry < r && (rx - r) ** 2 + (ry - r) ** 2 > r * r) inside = false;
      }
      if (!inside) continue;
      const i = (y * size + x) * 3;
      pixels[i] = color[0];
      pixels[i + 1] = color[1];
      pixels[i + 2] = color[2];
    }
  }
}

/** Ícone PWA: fundo teal, painel cream e barras de áudio (marca Lingvya). */
function makePng(size, { maskable = false } = {}) {
  const pixels = Buffer.alloc(size * size * 3);
  for (let i = 0; i < pixels.length; i += 3) {
    pixels[i] = TEAL[0];
    pixels[i + 1] = TEAL[1];
    pixels[i + 2] = TEAL[2];
  }

  // Safe zone maior em maskable (~80%); any usa painel um pouco maior.
  const inset = Math.floor(size * (maskable ? 0.18 : 0.14));
  const panelRound = Math.floor(size * 0.12);
  fillRect(pixels, size, inset, inset, size - inset, size - inset, CREAM, panelRound);

  const cx = size / 2;
  const cy = size / 2;
  const barW = Math.max(2, Math.floor(size * 0.045));
  const gap = Math.max(2, Math.floor(size * 0.055));
  const heights = [0.28, 0.48, 0.72, 0.42, 0.58];
  const totalW = heights.length * barW + (heights.length - 1) * gap;
  let x = Math.floor(cx - totalW / 2);

  for (const h of heights) {
    const barH = Math.floor(size * h * (maskable ? 0.42 : 0.48));
    const y0 = Math.floor(cy - barH / 2);
    const y1 = y0 + barH;
    fillRect(pixels, size, x, y0, x + barW, y1, TEAL, Math.floor(barW / 2));
    x += barW + gap;
  }

  const rows = [];
  for (let y = 0; y < size; y += 1) {
    const line = Buffer.alloc(1 + size * 3);
    line[0] = 0;
    pixels.copy(line, 1, y * size * 3, (y + 1) * size * 3);
    rows.push(line);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;

  const idat = deflateSync(Buffer.concat(rows), { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const targets = [
  { name: "icon-180.png", size: 180, maskable: false },
  { name: "icon-192.png", size: 192, maskable: false },
  { name: "icon-512.png", size: 512, maskable: false },
  { name: "icon-maskable-512.png", size: 512, maskable: true },
];

for (const target of targets) {
  const file = join(outDir, target.name);
  writeFileSync(file, makePng(target.size, { maskable: target.maskable }));
  console.log("wrote", file);
}

writeFileSync(
  join(outDir, "icon.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="LINGVYA">
  <rect width="512" height="512" rx="96" fill="#0f766e"/>
  <rect x="72" y="72" width="368" height="368" rx="64" fill="#f4f1ea"/>
  <g fill="#0f766e">
    <rect x="156" y="210" width="28" height="92" rx="14"/>
    <rect x="208" y="168" width="28" height="176" rx="14"/>
    <rect x="260" y="128" width="28" height="256" rx="14"/>
    <rect x="312" y="184" width="28" height="144" rx="14"/>
    <rect x="364" y="156" width="28" height="200" rx="14"/>
  </g>
</svg>
`,
);
console.log("wrote icon.svg");
