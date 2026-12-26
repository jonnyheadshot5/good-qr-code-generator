/* Enterprise QR Studio Pro — Matrix, Layout, Excavation & Path Geometry */
window.EQR = window.EQR || {};

(function (EQR) {
  'use strict';

  EQR.computeQR = function (payload, ecLevel, minVersion) {
    const text = payload || ' ';
    let qr = null;
    try {
      qr = window.qrcode(minVersion, ecLevel);
      qr.addData(text, 'Byte');
      qr.make();
    } catch (err) {
      if (minVersion > 0) {
        qr = window.qrcode(0, ecLevel);
        qr.addData(text, 'Byte');
        qr.make();
      } else {
        throw err;
      }
    }
    const count = qr.getModuleCount();
    return { qr, count, actualVersion: Math.round((count - 17) / 4) };
  };

  EQR.isFinderPattern = (r, c, count) =>
    (r < 7 && c < 7) || (r < 7 && c >= count - 7) || (r >= count - 7 && c < 7);

  EQR.hasActiveOverlay = s =>
    s.overlayMode === 'text' || s.overlayMode === 'icon' || (s.overlayMode === 'image' && Boolean(s.logoDataUrl));

  EQR.isModuleExcavated = function (mx, my, modSize, layout, s) {
    const logoBox = layout.qrSize * (s.logoSize / 100);
    const excSize = logoBox + s.logoPadding * 2;
    const cx = layout.qrX + layout.qrSize / 2, cy = layout.qrY + layout.qrSize / 2;
    const halfExc = excSize / 2;
    const clX = Math.max(mx, Math.min(cx, mx + modSize));
    const clY = Math.max(my, Math.min(cy, my + modSize));
    if (s.logoShape === 'circle') return (clX - cx) ** 2 + (clY - cy) ** 2 <= halfExc ** 2;
    const overlaps = (mx + modSize > cx - halfExc) && (mx < cx + halfExc) &&
                     (my + modSize > cy - halfExc) && (my < cy + halfExc);
    if (!overlaps) return false;
    if (s.logoShape === 'square') return true;
    const rad = excSize * 0.2, ih = halfExc - rad;
    const dx = Math.max(0, Math.abs(clX - cx) - ih);
    const dy = Math.max(0, Math.abs(clY - cy) - ih);
    return dx * dx + dy * dy <= rad * rad;
  };

  EQR.isActiveModule = function (r, c, count, qrObj, ox, oy, modSize, layout, s, activeOv) {
    if (r < 0 || r >= count || c < 0 || c >= count) return false;
    if (!qrObj.qr.isDark(r, c) || EQR.isFinderPattern(r, c, count)) return false;
    if (activeOv && EQR.isModuleExcavated(ox + c * modSize, oy + r * modSize, modSize, layout, s)) return false;
    return true;
  };

  EQR.computeLayout = function (s, baseQRSize) {
    const fw = s.frameStyle === 'none' ? 0 : s.frameWidth;
    const hasTop = s.frameStyle !== 'none' && (s.frameTopText || '').trim().length > 0;
    const hasBottom = s.frameStyle !== 'none' && (s.frameBottomText || '').trim().length > 0;
    const textBarH = Math.round(s.frameFontSize * 1.9);
    let pL = 0, pR = 0, pT = 0, pB = 0, outerRadius = 0;

    switch (s.frameStyle) {
      case 'border': pL = pR = fw + 20; pT = fw + 20 + (hasTop ? textBarH : 0); pB = fw + 20 + (hasBottom ? textBarH : 0); break;
      case 'card': pL = pR = fw + 28; pT = fw + 28 + (hasTop ? textBarH : 0); pB = fw + 28 + (hasBottom ? textBarH : 0); outerRadius = 48; break;
      case 'banner': pL = pR = fw + 16; pT = fw + 16 + (hasTop ? textBarH : 0); pB = fw + (hasBottom ? textBarH + 16 : 16); outerRadius = 32; break;
      case 'bars': pL = pR = fw + 16; pT = fw + (hasTop ? textBarH + 12 : 16); pB = fw + (hasBottom ? textBarH + 12 : 16); outerRadius = 24; break;
      case 'brackets': pL = pR = fw + 28; pT = fw + 28 + (hasTop ? textBarH : 0); pB = fw + 28 + (hasBottom ? textBarH : 0); outerRadius = 24; break;
      case 'pill': pL = pR = fw + 28; pT = fw + 28 + (hasTop ? textBarH : 0); pB = fw + 28 + (hasBottom ? textBarH + 18 : 0); outerRadius = 44; break;
      case 'asset': pL = pR = fw + 20; pT = fw + (hasTop ? textBarH + 14 : 18); pB = fw + (hasBottom ? textBarH + 16 : 18); outerRadius = 16; break;
      case 'bubble': pL = pR = fw + 24; pT = fw + (hasTop ? textBarH + 46 : 24); pB = fw + 24 + (hasBottom ? textBarH : 0); outerRadius = 36; break;
      case 'badge': pL = pR = fw + 24; pT = fw + 24 + (hasTop ? textBarH : 0); pB = fw + 24 + (hasBottom ? textBarH + 12 : 0); outerRadius = 40; break;
    }
    return { totalW: baseQRSize + pL + pR, totalH: baseQRSize + pT + pB, qrX: pL, qrY: pT, qrSize: baseQRSize, fw, hasTop, hasBottom, textBarH, outerRadius };
  };

  EQR.computeExcavationStats = function (s, qrObj) {
    const layout = EQR.computeLayout(s, 1000);
    const modSize = layout.qrSize / (qrObj.count + s.quietZone * 2);
    const ox = layout.qrX + s.quietZone * modSize, oy = layout.qrY + s.quietZone * modSize;
    const active = EQR.hasActiveOverlay(s);
    let total = 0, exc = 0;
    for (let r = 0; r < qrObj.count; r++) {
      for (let c = 0; c < qrObj.count; c++) {
        if (EQR.isFinderPattern(r, c, qrObj.count)) continue;
        total++;
        if (active && EQR.isModuleExcavated(ox + c * modSize, oy + r * modSize, modSize, layout, s)) exc++;
      }
    }
    return { total, exc, pct: total ? (exc / total) * 100 : 0 };
  };

  EQR.getPillGeo = function (layout, s) {
    const pillH = Math.round(s.frameFontSize * 1.75);
    const len = (s.frameBottomText || '').trim().length;
    const pillW = Math.min(layout.totalW - layout.fw * 2 - 48, Math.max(240, len * s.frameFontSize * 0.62 + 90));
    return { pillX: (layout.totalW - pillW) / 2, pillY: layout.totalH - layout.fw - 18 - pillH, pillW, pillH, pillR: pillH / 2 };
  };

  EQR.canvasCustomRect = function (ctx, x, y, w, h, radii) {
    const maxR = Math.min(w, h) / 2;
    const [rTL, rTR, rBR, rBL] = radii.map(r => Math.max(0, Math.min(r, maxR)));
    ctx.beginPath();
    ctx.moveTo(x + rTL, y);
    ctx.lineTo(x + w - rTR, y);
    if (rTR > 0) ctx.quadraticCurveTo(x + w, y, x + w, y + rTR);
    ctx.lineTo(x + w, y + h - rBR);
    if (rBR > 0) ctx.quadraticCurveTo(x + w, y + h, x + w - rBR, y + h);
    ctx.lineTo(x + rBL, y + h);
    if (rBL > 0) ctx.quadraticCurveTo(x, y + h, x, y + h - rBL);
    ctx.lineTo(x, y + rTL);
    if (rTL > 0) ctx.quadraticCurveTo(x, y, x + rTL, y);
    ctx.closePath();
  };

  EQR.canvasRoundRect = (ctx, x, y, w, h, r) => EQR.canvasCustomRect(ctx, x, y, w, h, [r, r, r, r]);

  EQR.svgCustomRectPath = function (x, y, w, h, radii) {
    const maxR = Math.min(w, h) / 2;
    const [rTL, rTR, rBR, rBL] = radii.map(r => Math.max(0, Math.min(r, maxR)));
    const f = n => n.toFixed(2);
    return [
      `M${f(x + rTL)},${f(y)}`,
      `H${f(x + w - rTR)}`,
      rTR > 0 ? `Q${f(x + w)},${f(y)} ${f(x + w)},${f(y + rTR)}` : '',
      `V${f(y + h - rBR)}`,
      rBR > 0 ? `Q${f(x + w)},${f(y + h)} ${f(x + w - rBR)},${f(y + h)}` : '',
      `H${f(x + rBL)}`,
      rBL > 0 ? `Q${f(x)},${f(y + h)} ${f(x)},${f(y + h - rBL)}` : '',
      `V${f(y + rTL)}`,
      rTL > 0 ? `Q${f(x)},${f(y)} ${f(x + rTL)},${f(y)}` : '',
      'Z'
    ].filter(Boolean).join('');
  };
})(window.EQR);
