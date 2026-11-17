// 生成 PWA 图标：品牌渐变底 + 深青圆角卡片 + 三条清单线。
// 零依赖：手写 PNG 编码，图形用圆角矩形 SDF 解析抗锯齿。
// 用法：npm run icons  （改了配色或图形后重跑一次）

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..', 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

const MINT = [0xcf, 0xff, 0xbd];
const SKY = [0xb9, 0xdf, 0xff];
const INK = [0x0f, 0x5c, 0x57];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// 圆角矩形有向距离场：小于 0 在内部，单位是像素
function roundRect(px, py, halfW, halfH, r) {
  const qx = Math.abs(px) - (halfW - r);
  const qy = Math.abs(py) - (halfH - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// 以 512 为设计基准，按比例缩放到目标尺寸
function render(size) {
  const s = size / 512;
  const c = size / 2;
  const px = new Uint8Array(size * size * 4);

  const cardHalf = 150 * s;
  const cardR = 76 * s;
  const lineH = 26 * s;
  const lineGap = 34 * s;
  const lineR = lineH / 2;
  const widths = [150, 150, 92].map((w) => (w * s) / 2);
  const stackH = lineH * 3 + lineGap * 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;

      // 底：150° 对角渐变
      const t = clamp((x / size + y / size) / 2, 0, 1);
      let color = mix(MINT, SKY, t);

      const card = clamp(0.5 - roundRect(dx, dy, cardHalf, cardHalf, cardR), 0, 1);
      if (card > 0) {
        let line = 0;
        for (let i = 0; i < 3; i++) {
          const ly = -stackH / 2 + lineH / 2 + i * (lineH + lineGap);
          const d = roundRect(dx, dy - ly, widths[i], lineR, lineR);
          line = Math.max(line, clamp(0.5 - d, 0, 1));
        }
        color = mix(color, mix(INK, MINT, line), card);
      }

      const i = (y * size + x) * 4;
      px[i] = color[0];
      px[i + 1] = color[1];
      px[i + 2] = color[2];
      px[i + 3] = 255;
    }
  }
  return px;
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function toPng(size, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // 每通道 8 位
  ihdr[9] = 6;  // RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    rows[y * (size * 4 + 1)] = 0; // 不使用行过滤
    Buffer.from(pixels.buffer, y * size * 4, size * 4).copy(rows, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const targets = [
  [512, 'icon-512.png'],
  [192, 'icon-192.png'],
  [180, 'apple-touch-icon.png'],
  [32, 'favicon-32.png'],
];

for (const [size, name] of targets) {
  const file = path.join(outDir, name);
  fs.writeFileSync(file, toPng(size, render(size)));
  console.log(`${name}  ${size}×${size}  ${(fs.statSync(file).size / 1024).toFixed(1)} KB`);
}
