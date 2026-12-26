/* Enterprise QR Studio Pro — Color, Binary, Validator & CSV Utilities */
window.EQR = window.EQR || {};

(function (EQR) {
  'use strict';

  EQR.cloneState = obj => JSON.parse(JSON.stringify(obj));

  EQR.escXml = s => String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

  EQR.escPdf = s => String(s || '')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

  // --- Color Space Helpers ---
  EQR.hexToRgb = function (hex) {
    const clean = String(hex || '#000000').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
    const n = parseInt(full, 16);
    if (isNaN(n)) return [0, 0, 0];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  EQR.rgbToHex = function (r, g, b) {
    return '#' + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  };

  EQR.rgbToCmyk = function (r, g, b, pureK = true) {
    if (pureK && r <= 20 && g <= 20 && b <= 20) return [0, 0, 0, 1];
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const k = 1 - Math.max(rn, gn, bn);
    if (k >= 0.999) return [0, 0, 0, 1];
    return [(1 - rn - k) / (1 - k), (1 - gn - k) / (1 - k), (1 - bn - k) / (1 - k), k];
  };

  EQR.hexToCmykStr = function (hex) {
    const [c, m, y, k] = EQR.rgbToCmyk(...EQR.hexToRgb(hex), true);
    return `C${Math.round(c * 100)} M${Math.round(m * 100)} Y${Math.round(y * 100)} K${Math.round(k * 100)}`;
  };

  EQR.hexToPdfColor = function (hex, isStroke, mode) {
    const [r, g, b] = EQR.hexToRgb(hex);
    if (mode === 'cmyk') {
      const [c, m, y, k] = EQR.rgbToCmyk(r, g, b, true);
      return `${c.toFixed(3)} ${m.toFixed(3)} ${y.toFixed(3)} ${k.toFixed(3)} ${isStroke ? 'K' : 'k'}`;
    }
    return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} ${isStroke ? 'RG' : 'rg'}`;
  };

  EQR.relLum = function (hex) {
    const [r, g, b] = EQR.hexToRgb(hex).map(v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  EQR.contrastRatio = function (h1, h2) {
    const l1 = EQR.relLum(h1), l2 = EQR.relLum(h2);
    return { ratio: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05), l1, l2 };
  };

  // --- Standard Check-Digit Validators ---
  EQR.isValidGtin = function (str) {
    const d = String(str || '').replace(/\D/g, '');
    if (![8, 12, 13, 14].includes(d.length)) return false;
    let sum = 0;
    for (let i = d.length - 2, m = 3; i >= 0; i--, m = m === 3 ? 1 : 3) {
      sum += parseInt(d[i], 10) * m;
    }
    return ((10 - (sum % 10)) % 10) === parseInt(d[d.length - 1], 10);
  };

  EQR.isValidIban = function (iban) {
    const clean = String(iban || '').replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(clean)) return false;
    const rearranged = clean.slice(4) + clean.slice(0, 4);
    const numeric = rearranged.replace(/[A-Z]/g, ch => String(ch.charCodeAt(0) - 55));
    let rem = 0;
    for (let i = 0; i < numeric.length; i++) rem = (rem * 10 + parseInt(numeric[i], 10)) % 97;
    return rem === 1;
  };

  // --- CRC32, PNG pHYs DPI Chunk & Pure-JS ZIP Builder ---
  const crcTable = (() => {
    const tbl = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      tbl[n] = c >>> 0;
    }
    return tbl;
  })();

  EQR.crc32 = function (bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  };

  EQR.injectPngDpi = function (pngBytes, dpi) {
    if (pngBytes.length < 33) return pngBytes;
    const ppm = Math.round(dpi / 0.0254);
    const chunk = new Uint8Array(21);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(0, 9, false);
    chunk[4] = 0x70; chunk[5] = 0x48; chunk[6] = 0x59; chunk[7] = 0x73; // pHYs
    dv.setUint32(8, ppm, false);
    dv.setUint32(12, ppm, false);
    chunk[16] = 1; // meter
    dv.setUint32(17, EQR.crc32(chunk.subarray(4, 17)), false);
    const out = new Uint8Array(pngBytes.length + 21);
    out.set(pngBytes.subarray(0, 33), 0);
    out.set(chunk, 33);
    out.set(pngBytes.subarray(33), 54);
    return out;
  };

  EQR.buildZipBlob = function (files) {
    const enc = new TextEncoder(), locals = [], centrals = [];
    let off = 0;
    files.forEach(f => {
      const nb = enc.encode(f.name), db = f.data, crc = EQR.crc32(db);
      const lh = new ArrayBuffer(30), lv = new DataView(lh);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, db.length, true); lv.setUint32(22, db.length, true); lv.setUint16(26, nb.length, true);
      locals.push(new Uint8Array(lh), nb, db);

      const ch = new ArrayBuffer(46), cv = new DataView(ch);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, db.length, true); cv.setUint32(24, db.length, true); cv.setUint16(28, nb.length, true); cv.setUint32(42, off, true);
      centrals.push(new Uint8Array(ch), nb);
      off += 30 + nb.length + db.length;
    });
    const cs = centrals.reduce((s, a) => s + a.length, 0);
    const eocd = new ArrayBuffer(22), ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cs, true); ev.setUint32(16, off, true);
    return new Blob([...locals, ...centrals, new Uint8Array(eocd)], { type: 'application/zip' });
  };

  EQR.parseCsvRow = function (line) {
    const cols = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (q && line[i + 1] === '"') { cur += '"'; i++; }
        else q = !q;
      } else if ((ch === ',' || ch === '\t') && !q) {
        cols.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  };
})(window.EQR);
