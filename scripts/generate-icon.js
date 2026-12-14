const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const crcTable = (() => {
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
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(size, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function insideRoundedRect(x, y, size, inset, radius) {
  const x0 = inset;
  const y0 = inset;
  const x1 = size - inset;
  const y1 = size - inset;
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.max(x0 + radius, Math.min(x, x1 - radius));
  const cy = Math.max(y0 + radius, Math.min(y, y1 - radius));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius || (x >= x0 + radius && x <= x1 - radius) || (y >= y0 + radius && y <= y1 - radius);
}

function render(size) {
  const s = size / 512;
  const rgba = Buffer.alloc(size * size * 4, 0);
  const inset = 14 * s;
  const radius = 104 * s;
  const borderW = Math.max(1, 7 * s);

  const bg = [24, 24, 27];
  const border = [82, 82, 91];
  const accent = [167, 139, 250];
  const accentSoft = [196, 181, 253];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!insideRoundedRect(x, y, size, inset, radius)) continue;
      let r = bg[0], g = bg[1], b = bg[2], a = 255;

      const nearEdge =
        x < inset + borderW || x > size - inset - borderW ||
        y < inset + borderW || y > size - inset - borderW;
      const onBorder = nearEdge && insideRoundedRect(x, y, size, inset + borderW, Math.max(0, radius - borderW)) === false;
      if (onBorder) { r = border[0]; g = border[1]; b = border[2]; }

      const inLeftStem = x >= 132 * s && x <= 180 * s && y >= 132 * s && y <= 368 * s;
      const inRightStem = x >= 332 * s && x <= 380 * s && y >= 132 * s && y <= 368 * s;
      let inDiagonal = false;
      if (x >= 132 * s && x <= 380 * s && y >= 132 * s && y <= 368 * s) {
        const t = (x - 132 * s) / (248 * s);
        const centerY = (156 + t * 188) * s;
        inDiagonal = Math.abs(y - centerY) <= 27 * s;
      }
      if (inLeftStem || inRightStem) { r = accent[0]; g = accent[1]; b = accent[2]; }
      if (inDiagonal) { r = accentSoft[0]; g = accentSoft[1]; b = accentSoft[2]; }

      if (x >= 208 * s && x <= 304 * s && y >= 404 * s && y <= 418 * s) {
        r = 63; g = 63; b = 70;
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = a;
    }
  }
  return rgba;
}

function main() {
  const assetsDir = path.join(__dirname, '..', 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });

  const png512 = encodePng(512, render(512));
  fs.writeFileSync(path.join(assetsDir, 'icon.png'), png512);

  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const images = sizes.map((size) => ({ size, data: encodePng(size, render(size)) }));
  const headerSize = 6 + images.length * 16;
  const icoHeader = Buffer.alloc(headerSize);
  icoHeader.writeUInt16LE(0, 0);
  icoHeader.writeUInt16LE(1, 2);
  icoHeader.writeUInt16LE(images.length, 4);
  let offset = headerSize;
  images.forEach((img, i) => {
    const entry = 6 + i * 16;
    icoHeader[entry] = img.size >= 256 ? 0 : img.size;
    icoHeader[entry + 1] = img.size >= 256 ? 0 : img.size;
    icoHeader[entry + 2] = 0;
    icoHeader[entry + 3] = 0;
    icoHeader.writeUInt16LE(1, entry + 4);
    icoHeader.writeUInt16LE(32, entry + 6);
    icoHeader.writeUInt32LE(img.data.length, entry + 8);
    icoHeader.writeUInt32LE(offset, entry + 12);
    offset += img.data.length;
  });
  fs.writeFileSync(path.join(assetsDir, 'icon.ico'), Buffer.concat([icoHeader, ...images.map((i) => i.data)]));
  console.log('Generated assets/icon.png (512x512) and assets/icon.ico (' + sizes.join(', ') + ')');
}

main();
