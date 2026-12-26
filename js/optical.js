/* Enterprise QR Studio Pro — Optical jsQR Decoder, 6-Point Stress Lab & Logo Color Extractor */
window.EQR = window.EQR || {};

(function (EQR) {
  'use strict';

  EQR.decodeCanvasOptical = function (srcCanvas, wOverride, filterFn) {
    if (typeof window.jsQR !== 'function' || !srcCanvas || !srcCanvas.width) return null;
    const w = wOverride || srcCanvas.width;
    const h = Math.max(1, Math.round(srcCanvas.height * (w / srcCanvas.width)));
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const ctx = tmp.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    if (filterFn) filterFn(ctx, w, h, srcCanvas);
    else ctx.drawImage(srcCanvas, 0, 0, w, h);

    const img = ctx.getImageData(0, 0, w, h);
    let d = null;
    let inverted = false;
    try {
      d = window.jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
      if (!d) {
        d = window.jsQR(img.data, w, h, { inversionAttempts: 'onlyInvert' });
        if (d) inverted = true;
      }
    } catch {
      d = null;
    }
    return { decoded: d ? d.data : null, inverted, canvas: tmp };
  };

  EQR.extractBrandColors = function (img) {
    try {
      const c = document.createElement('canvas');
      const sz = 48;
      c.width = sz;
      c.height = sz;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, sz, sz);
      const data = ctx.getImageData(0, 0, sz, sz).data;
      const buckets = new Map();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 180) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r > 240 && g > 240 && b > 240) continue;
        const key = `${Math.round(r / 24) * 24},${Math.round(g / 24) * 24},${Math.round(b / 24) * 24}`;
        const cur = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
        cur.count++; cur.r += r; cur.g += g; cur.b += b;
        buckets.set(key, cur);
      }
      const sorted = [...buckets.values()].sort((a, b) => b.count - a.count);
      const picked = [];
      for (const item of sorted) {
        const hex = EQR.rgbToHex(item.r / item.count, item.g / item.count, item.b / item.count);
        if (!picked.some(p => {
          const [pr, pg, pb] = EQR.hexToRgb(p);
          const [nr, ng, nb] = EQR.hexToRgb(hex);
          return Math.hypot(pr - nr, pg - ng, pb - nb) < 55;
        })) {
          picked.push(hex);
          if (picked.length >= 5) break;
        }
      }
      return picked;
    } catch {
      return [];
    }
  };

  EQR.STRESS_TESTS = [
    { name: 'Baseline (100%)', w: 420, fn: null },
    { name: 'Distance (190px)', w: 190, fn: null },
    { name: 'Focus Blur', w: 320, fn: (ctx, w, h, c) => { ctx.filter = 'blur(1.4px)'; ctx.drawImage(c, 0, 0, w, h); ctx.filter = 'none'; } },
    { name: 'Glare / Low-C', w: 320, fn: (ctx, w, h, c) => { ctx.drawImage(c, 0, 0, w, h); ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.fillRect(0, 0, w, h); } },
    { name: 'Scuff Damage', w: 320, fn: (ctx, w, h, c) => { ctx.drawImage(c, 0, 0, w, h); ctx.fillStyle = '#ffffff'; ctx.fillRect(w * 0.42, h * 0.42, w * 0.14, h * 0.14); ctx.fillRect(w * 0.25, h * 0.62, w * 0.08, h * 0.06); } },
    { name: 'Skew Tilt (25°)', w: 360, fn: (ctx, w, h, c) => { ctx.translate(w / 2, h / 2); ctx.rotate(25 * Math.PI / 180); ctx.scale(0.72, 0.72); ctx.drawImage(c, -w / 2, -h / 2, w, h); } }
  ];
})(window.EQR);
