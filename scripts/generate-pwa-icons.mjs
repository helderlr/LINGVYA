import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "icons");
mkdirSync(outDir, { recursive: true });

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

/** PNG RGB simples: fundo teal + quadrado claro central (marca). */
function makePng(size) {
  const row = Buffer.alloc(1 + size * 3);
  const rows = [];
  const margin = Math.floor(size * 0.22);
  for (let y = 0; y < size; y += 1) {
    const line = Buffer.from(row);
    line[0] = 0;
    for (let x = 0; x < size; x += 1) {
      const i = 1 + x * 3;
      const inner = x >= margin && x < size - margin && y >= margin && y < size - margin;
      if (inner) {
        line[i] = 244;
        line[i + 1] = 241;
        line[i + 2] = 234;
      } else {
        line[i] = 15;
        line[i + 1] = 118;
        line[i + 2] = 110;
      }
    }
    rows.push(line);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = deflateSync(Buffer.concat(rows), { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) {
  const file = join(outDir, `icon-${size}.png`);
  writeFileSync(file, makePng(size));
  console.log("wrote", file);
}

writeFileSync(
  join(outDir, "icon.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="LINGVYA">
  <rect width="512" height="512" rx="96" fill="#0f766e"/>
  <rect x="112" y="112" width="288" height="288" rx="48" fill="#f4f1ea"/>
  <text x="256" y="310" text-anchor="middle" font-family="Georgia, serif" font-size="180" fill="#0f766e">L</text>
</svg>
`,
);
console.log("wrote icon.svg");
