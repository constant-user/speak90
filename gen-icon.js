/* Генератор PNG-иконок для PWA (без зависимостей) */
const zlib = require("zlib"), fs = require("fs"), path = require("path");

const table = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  t[n] = c >>> 0; } return t; })();
function crc32(buf){ let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0; }
function chunk(type, data){
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
function encodePNG(px, w, h){
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++){
    raw[y * (w * 4 + 1)] = 0;
    px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, {level: 9})),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function setPx(px, size, x, y, r, g, b){
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const i = (y * size + x) * 4; px[i] = r; px[i+1] = g; px[i+2] = b; px[i+3] = 255;
}
function roundRect(px, size, x, y, w, h, rad, col){
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){
    const dx = Math.max(rad - i, i - (w - 1 - rad), 0);
    const dy = Math.max(rad - j, j - (h - 1 - rad), 0);
    if (dx * dx + dy * dy <= rad * rad) setPx(px, size, x + i, y + j, col[0], col[1], col[2]);
  }
}
function makeIcon(size, maskable){
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++){
    const t = (x + y) / (2 * size);
    setPx(px, size, x, y,
      Math.round(232 + (46 - 232) * t),
      Math.round(80 + (204 - 80) * t),
      Math.round(58 + (143 - 58) * t));
  }
  const s = size * (maskable ? 0.68 : 1); // под maskable — содержимое к центру
  const ox = (size - s) / 2, oy = (size - s) / 2;
  const R = size * 0.055;
  // верхняя карточка (китайский — красная линия текста)
  const x1 = Math.round(ox + 0.14 * s), y1 = Math.round(oy + 0.20 * s);
  const w = Math.round(0.48 * s), h = Math.round(0.34 * s);
  roundRect(px, size, x1, y1, w, h, Math.round(R), [255, 255, 255]);
  for (let k = 0; k < 3; k++)
    roundRect(px, size, x1 + Math.round(0.07 * s), y1 + Math.round((0.08 + k * 0.09) * s),
      Math.round((k === 2 ? 0.28 : 0.34) * s), Math.round(0.045 * s), Math.round(0.02 * s), [232, 80, 58]);
  // нижняя карточка (арабский — зелёная)
  const x2 = Math.round(ox + 0.38 * s), y2 = Math.round(oy + 0.46 * s);
  roundRect(px, size, x2, y2, w, h, Math.round(R), [255, 255, 255]);
  roundRect(px, size, x2 + Math.round(0.07 * s), y2 + Math.round(0.10 * s),
    Math.round(0.34 * s), Math.round(0.045 * s), Math.round(0.02 * s), [46, 204, 143]);
  roundRect(px, size, x2 + Math.round(0.07 * s), y2 + Math.round(0.20 * s),
    Math.round(0.22 * s), Math.round(0.045 * s), Math.round(0.02 * s), [46, 204, 143]);
  return encodePNG(px, size, size);
}

const outDir = path.join(__dirname, "icons");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "icon-192.png"), makeIcon(192, false));
fs.writeFileSync(path.join(outDir, "icon-512.png"), makeIcon(512, false));
fs.writeFileSync(path.join(outDir, "icon-maskable-512.png"), makeIcon(512, true));
console.log("icons OK");
