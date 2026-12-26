/* Enterprise QR Studio Pro — Canvas Renderer, Vector SVG, Guides & Context Mockups */
window.EQR = window.EQR || {};

(function (EQR) {
  'use strict';

  EQR.renderToCanvas = function (canvas, s, qrObj, targetWidth, assets = {}) {
    const loadedBgImage = assets.bgImage || null;
    const loadedLogoImage = assets.logoImage || null;
    const baseQR = 1000;
    const layout = EQR.computeLayout(s, baseQR);
    const scale = targetWidth / layout.totalW;
    canvas.width = targetWidth;
    canvas.height = Math.round(layout.totalH * scale);
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(scale, scale);

    // 1. Background
    if (!s.bgTransparent) {
      ctx.fillStyle = s.bgColor;
      if (layout.outerRadius > 0) {
        const topOff = s.frameStyle === 'bubble' && layout.hasTop ? layout.textBarH + 26 : 0;
        EQR.canvasRoundRect(ctx, 0, topOff, layout.totalW, layout.totalH - topOff, layout.outerRadius);
        ctx.fill();
      } else {
        ctx.fillRect(0, 0, layout.totalW, layout.totalH);
      }
    }

    // 2. Frame
    if (s.frameStyle !== 'none') {
      if (s.frameStyle === 'bubble' && layout.hasTop) {
        const bh = layout.textBarH + 6;
        const bw = Math.min(layout.totalW - 60, Math.max(260, (s.frameTopText || '').length * s.frameFontSize * 0.65 + 100));
        const bx = (layout.totalW - bw) / 2;
        ctx.fillStyle = s.frameColor;
        EQR.canvasRoundRect(ctx, bx, 0, bw, bh, 22);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(layout.totalW / 2 - 22, bh);
        ctx.lineTo(layout.totalW / 2 + 22, bh);
        ctx.lineTo(layout.totalW / 2, bh + 22);
        ctx.closePath();
        ctx.fill();
      } else if (s.frameStyle === 'banner' && layout.hasBottom) {
        ctx.save();
        EQR.canvasRoundRect(ctx, 0, 0, layout.totalW, layout.totalH, layout.outerRadius);
        ctx.clip();
        ctx.fillStyle = s.frameColor;
        ctx.fillRect(0, layout.totalH - layout.textBarH - layout.fw, layout.totalW, layout.textBarH + layout.fw);
        ctx.restore();
      } else if (s.frameStyle === 'bars' || s.frameStyle === 'asset') {
        ctx.save();
        EQR.canvasRoundRect(ctx, 0, 0, layout.totalW, layout.totalH, layout.outerRadius);
        ctx.clip();
        ctx.fillStyle = s.frameColor;
        if (layout.hasTop) ctx.fillRect(0, 0, layout.totalW, layout.textBarH + layout.fw);
        if (layout.hasBottom) ctx.fillRect(0, layout.totalH - layout.textBarH - layout.fw, layout.totalW, layout.textBarH + layout.fw);
        ctx.restore();
      }

      if (s.frameStyle === 'brackets') {
        const bi = layout.fw / 2 + 6, bl = 140, br = 20;
        const t = bi, b = layout.totalH - bi, l = bi, r = layout.totalW - bi;
        ctx.strokeStyle = s.frameColor;
        ctx.lineWidth = Math.max(8, layout.fw);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(l, t + bl); ctx.lineTo(l, t + br); ctx.quadraticCurveTo(l, t, l + br, t); ctx.lineTo(l + bl, t); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(r - bl, t); ctx.lineTo(r - br, t); ctx.quadraticCurveTo(r, t, r, t + br); ctx.lineTo(r, t + bl); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(r, b - bl); ctx.lineTo(r, b - br); ctx.quadraticCurveTo(r, b, r - br, b); ctx.lineTo(r - bl, b); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(l + bl, b); ctx.lineTo(l + br, b); ctx.quadraticCurveTo(l, b, l, b - br); ctx.lineTo(l, b - bl); ctx.stroke();
      } else {
        const topOff = s.frameStyle === 'bubble' && layout.hasTop ? layout.textBarH + 26 : 0;
        const hf = layout.fw / 2;
        ctx.strokeStyle = s.frameColor;
        ctx.lineWidth = layout.fw;
        if (layout.outerRadius > 0) {
          EQR.canvasRoundRect(ctx, hf, topOff + hf, layout.totalW - layout.fw, layout.totalH - topOff - layout.fw, Math.max(0, layout.outerRadius - hf));
          ctx.stroke();
        } else {
          ctx.strokeRect(hf, topOff + hf, layout.totalW - layout.fw, layout.totalH - topOff - layout.fw);
        }
      }

      if (s.frameStyle === 'pill' && layout.hasBottom) {
        const pg = EQR.getPillGeo(layout, s);
        ctx.fillStyle = s.frameColor;
        EQR.canvasRoundRect(ctx, pg.pillX, pg.pillY, pg.pillW, pg.pillH, pg.pillR);
        ctx.fill();
      }
    }

    // 3. Background Image
    if (loadedBgImage && s.bgImageDataUrl) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(layout.qrX, layout.qrY, layout.qrSize, layout.qrSize);
      ctx.clip();
      ctx.globalAlpha = s.bgImageOpacity / 100;
      const ar = (loadedBgImage.width || 1) / (loadedBgImage.height || 1);
      let dw = layout.qrSize, dh = layout.qrSize, dx = layout.qrX, dy = layout.qrY;
      if (ar > 1) { dw = layout.qrSize * ar; dx = layout.qrX - (dw - layout.qrSize) / 2; }
      else if (ar < 1) { dh = layout.qrSize / ar; dy = layout.qrY - (dh - layout.qrSize) / 2; }
      ctx.drawImage(loadedBgImage, dx, dy, dw, dh);
      ctx.restore();
    }

    // 4. Foreground Fill
    let fgFill = s.fgColor;
    if (s.fgMode === 'gradient') {
      const cx = layout.qrX + layout.qrSize / 2, cy = layout.qrY + layout.qrSize / 2;
      let g;
      if (s.gradType === 'linear') {
        const rad = (s.gradAngle - 90) * Math.PI / 180, r = layout.qrSize / 2;
        g = ctx.createLinearGradient(cx - Math.cos(rad) * r, cy - Math.sin(rad) * r, cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
      } else {
        g = ctx.createRadialGradient(cx, cy, 0, cx, cy, layout.qrSize * 0.7);
      }
      g.addColorStop(0, s.gradColor1);
      if (s.gradUseMid) g.addColorStop(0.5, s.gradColorMid);
      g.addColorStop(1, s.gradColor2);
      fgFill = g;
    }

    // 5. Data Modules
    const count = qrObj.count;
    const modSize = layout.qrSize / (count + s.quietZone * 2);
    const ox = layout.qrX + s.quietZone * modSize, oy = layout.qrY + s.quietZone * modSize;
    const activeOv = EQR.hasActiveOverlay(s);

    ctx.fillStyle = fgFill;
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!EQR.isActiveModule(r, c, count, qrObj, ox, oy, modSize, layout, s, activeOv)) continue;
        const mx = ox + c * modSize, my = oy + r * modSize;
        const cx = mx + modSize / 2, cy = my + modSize / 2;

        if (s.moduleStyle === 'square') {
          ctx.fillRect(mx, my, modSize + 0.35, modSize + 0.35);
        } else if (s.moduleStyle === 'rounded') {
          EQR.canvasRoundRect(ctx, mx + modSize * 0.05, my + modSize * 0.05, modSize * 0.9, modSize * 0.9, modSize * 0.28);
          ctx.fill();
        } else if (s.moduleStyle === 'classy') {
          const rad = modSize * 0.42;
          EQR.canvasCustomRect(ctx, mx + modSize * 0.04, my + modSize * 0.04, modSize * 0.92, modSize * 0.92, [rad, 0, rad, 0]);
          ctx.fill();
        } else if (s.moduleStyle === 'liquid') {
          const top = EQR.isActiveModule(r - 1, c, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const right = EQR.isActiveModule(r, c + 1, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const bot = EQR.isActiveModule(r + 1, c, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const left = EQR.isActiveModule(r, c - 1, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const rad = modSize * 0.45;
          EQR.canvasCustomRect(ctx, mx, my, modSize + (right ? 0.4 : 0), modSize + (bot ? 0.4 : 0), [
            (!top && !left) ? rad : 0, (!top && !right) ? rad : 0,
            (!bot && !right) ? rad : 0, (!bot && !left) ? rad : 0
          ]);
          ctx.fill();
        } else if (s.moduleStyle === 'bars') {
          const top = EQR.isActiveModule(r - 1, c, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const bot = EQR.isActiveModule(r + 1, c, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const rad = modSize * 0.4;
          EQR.canvasCustomRect(ctx, mx + modSize * 0.09, my, modSize * 0.82, modSize + (bot ? 0.4 : 0), [!top ? rad : 0, !top ? rad : 0, !bot ? rad : 0, !bot ? rad : 0]);
          ctx.fill();
        } else if (s.moduleStyle === 'hbars') {
          const left = EQR.isActiveModule(r, c - 1, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const right = EQR.isActiveModule(r, c + 1, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const rad = modSize * 0.4;
          EQR.canvasCustomRect(ctx, mx, my + modSize * 0.09, modSize + (right ? 0.4 : 0), modSize * 0.82, [!left ? rad : 0, !right ? rad : 0, !right ? rad : 0, !left ? rad : 0]);
          ctx.fill();
        } else if (s.moduleStyle === 'dots') {
          ctx.beginPath(); ctx.arc(cx, cy, modSize * 0.465, 0, Math.PI * 2); ctx.fill();
        } else if (s.moduleStyle === 'rings') {
          ctx.strokeStyle = fgFill; ctx.lineWidth = modSize * 0.24;
          ctx.beginPath(); ctx.arc(cx, cy, modSize * 0.34, 0, Math.PI * 2); ctx.stroke();
        } else if (s.moduleStyle === 'diamond') {
          const hr = modSize * 0.48;
          ctx.beginPath(); ctx.moveTo(cx, cy - hr); ctx.lineTo(cx + hr, cy); ctx.lineTo(cx, cy + hr); ctx.lineTo(cx - hr, cy); ctx.closePath(); ctx.fill();
        } else if (s.moduleStyle === 'star') {
          const hr = modSize * 0.52, ir = modSize * 0.22;
          ctx.beginPath();
          ctx.moveTo(cx, cy - hr); ctx.lineTo(cx + ir, cy - ir); ctx.lineTo(cx + hr, cy); ctx.lineTo(cx + ir, cy + ir);
          ctx.lineTo(cx, cy + hr); ctx.lineTo(cx - ir, cy + ir); ctx.lineTo(cx - hr, cy); ctx.lineTo(cx - ir, cy - ir);
          ctx.closePath(); ctx.fill();
        }
      }
    }

    // 6. Finder Eyes
    const eyeOuter = s.customEyeColors ? s.eyeOuterColor : fgFill;
    const eyeInner = s.customEyeColors ? s.eyeInnerColor : fgFill;

    [[0, 0], [0, count - 7], [count - 7, 0]].forEach(([er, ec]) => {
      const ex = ox + ec * modSize, ey = oy + er * modSize;
      const oS = 7 * modSize, iS = 3 * modSize, ix = ex + 2 * modSize, iy = ey + 2 * modSize, hm = modSize / 2;
      const eCx = ix + iS / 2, eCy = iy + iS / 2;

      ctx.strokeStyle = eyeOuter; ctx.lineWidth = modSize;
      if (s.eyeFrameStyle === 'square') ctx.strokeRect(ex + hm, ey + hm, oS - modSize, oS - modSize);
      else if (s.eyeFrameStyle === 'rounded') { EQR.canvasRoundRect(ctx, ex + hm, ey + hm, oS - modSize, oS - modSize, modSize * 1.5); ctx.stroke(); }
      else if (s.eyeFrameStyle === 'leaf') { const lr = modSize * 2.2; EQR.canvasCustomRect(ctx, ex + hm, ey + hm, oS - modSize, oS - modSize, [lr, 0, lr, 0]); ctx.stroke(); }
      else if (s.eyeFrameStyle === 'ticket') { const lr = modSize * 2.4; EQR.canvasCustomRect(ctx, ex + hm, ey + hm, oS - modSize, oS - modSize, [0, lr, 0, lr]); ctx.stroke(); }
      else if (s.eyeFrameStyle === 'circle') { ctx.beginPath(); ctx.arc(ex + oS / 2, ey + oS / 2, (oS - modSize) / 2, 0, Math.PI * 2); ctx.stroke(); }
      else if (s.eyeFrameStyle === 'notch') {
        const x1 = ex + hm, y1 = ey + hm, sz = oS - modSize, k = modSize * 1.4;
        ctx.beginPath();
        ctx.moveTo(x1 + k, y1); ctx.lineTo(x1 + sz - k, y1); ctx.lineTo(x1 + sz, y1 + k); ctx.lineTo(x1 + sz, y1 + sz - k);
        ctx.lineTo(x1 + sz - k, y1 + sz); ctx.lineTo(x1 + k, y1 + sz); ctx.lineTo(x1, y1 + sz - k); ctx.lineTo(x1, y1 + k);
        ctx.closePath(); ctx.stroke();
      }

      ctx.fillStyle = eyeInner;
      if (s.eyeDotStyle === 'square') ctx.fillRect(ix, iy, iS, iS);
      else if (s.eyeDotStyle === 'rounded') { EQR.canvasRoundRect(ctx, ix, iy, iS, iS, modSize * 0.8); ctx.fill(); }
      else if (s.eyeDotStyle === 'circle') { ctx.beginPath(); ctx.arc(eCx, eCy, iS / 2, 0, Math.PI * 2); ctx.fill(); }
      else if (s.eyeDotStyle === 'diamond') {
        const hr = iS * 0.56;
        ctx.beginPath(); ctx.moveTo(eCx, eCy - hr); ctx.lineTo(eCx + hr, eCy); ctx.lineTo(eCx, eCy + hr); ctx.lineTo(eCx - hr, eCy); ctx.closePath(); ctx.fill();
      } else if (s.eyeDotStyle === 'star') {
        const hr = iS * 0.58, ir = iS * 0.25;
        ctx.beginPath();
        ctx.moveTo(eCx, eCy - hr); ctx.lineTo(eCx + ir, eCy - ir); ctx.lineTo(eCx + hr, eCy); ctx.lineTo(eCx + ir, eCy + ir);
        ctx.lineTo(eCx, eCy + hr); ctx.lineTo(eCx - ir, eCy + ir); ctx.lineTo(eCx - hr, eCy); ctx.lineTo(eCx - ir, eCy - ir);
        ctx.closePath(); ctx.fill();
      }
    });

    // 7. Center Overlay
    if (activeOv) {
      const lb = layout.qrSize * (s.logoSize / 100);
      const lx = layout.qrX + (layout.qrSize - lb) / 2, ly = layout.qrY + (layout.qrSize - lb) / 2;
      const rad = s.logoShape === 'circle' ? lb / 2 : (s.logoShape === 'rounded' ? lb * 0.2 : 0);

      if (s.logoBackingPlate) {
        const ps = lb + Math.min(s.logoPadding, 16);
        const pr = s.logoShape === 'circle' ? ps / 2 : (s.logoShape === 'rounded' ? ps * 0.2 : 0);
        ctx.fillStyle = s.logoBackingColor;
        EQR.canvasRoundRect(ctx, layout.qrX + (layout.qrSize - ps) / 2, layout.qrY + (layout.qrSize - ps) / 2, ps, ps, pr);
        ctx.fill();
      }

      if (s.overlayMode === 'image' && loadedLogoImage) {
        ctx.save();
        EQR.canvasRoundRect(ctx, lx, ly, lb, lb, rad);
        ctx.clip();
        const ar = loadedLogoImage.width / loadedLogoImage.height;
        let dw = lb, dh = lb, dx = lx, dy = ly;
        if (ar > 1) { dh = lb / ar; dy = ly + (lb - dh) / 2; }
        else if (ar < 1) { dw = lb * ar; dx = lx + (lb - dw) / 2; }
        ctx.drawImage(loadedLogoImage, dx, dy, dw, dh);
        ctx.restore();
      } else if (s.overlayMode === 'icon') {
        ctx.fillStyle = s.iconBgColor;
        EQR.canvasRoundRect(ctx, lx, ly, lb, lb, rad);
        ctx.fill();
        const ic = EQR.VECTOR_ICONS.find(v => v.id === s.iconId) || EQR.VECTOR_ICONS[0];
        const pad = lb * 0.22, sc = (lb - pad * 2) / 24;
        ctx.save(); ctx.translate(lx + pad, ly + pad); ctx.scale(sc, sc);
        ctx.strokeStyle = s.iconColor; ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ic.paths.forEach(d => ctx.stroke(new Path2D(d)));
        ctx.restore();
      } else if (s.overlayMode === 'text') {
        ctx.fillStyle = s.badgeBgColor;
        EQR.canvasRoundRect(ctx, lx, ly, lb, lb, rad);
        ctx.fill();
        ctx.fillStyle = s.badgeTextColor;
        const fp = Math.round(lb * (s.badgeFontSize / 100));
        ctx.font = `700 ${fp}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.badgeText || 'QR', lx + lb / 2, ly + lb / 2 + fp * 0.04, lb * 0.9);
      }
    }

    // 8. Frame Labels
    if (s.frameStyle !== 'none') {
      ctx.font = `${s.frameBold ? '700' : '400'} ${s.frameFontSize}px ${s.frameFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = s.frameTextColor;
      if (layout.hasTop) {
        const topY = s.frameStyle === 'bubble' ? (layout.textBarH + 6) / 2 :
          ((s.frameStyle === 'bars' || s.frameStyle === 'asset') ? (layout.textBarH + layout.fw) / 2 : layout.fw + 12 + layout.textBarH / 2);
        ctx.fillText(s.frameTopText, layout.totalW / 2, topY, layout.totalW - layout.fw * 2 - 20);
      }
      if (layout.hasBottom) {
        if (s.frameStyle === 'pill') {
          const pg = EQR.getPillGeo(layout, s);
          ctx.fillText(s.frameBottomText, layout.totalW / 2, pg.pillY + pg.pillH / 2, pg.pillW - 30);
        } else {
          const botY = (s.frameStyle === 'banner' || s.frameStyle === 'bars' || s.frameStyle === 'asset') ?
            layout.totalH - (layout.textBarH + layout.fw) / 2 : layout.totalH - layout.fw - 12 - layout.textBarH / 2;
          ctx.fillText(s.frameBottomText, layout.totalW / 2, botY, layout.totalW - layout.fw * 2 - 20);
        }
      }
    }
    ctx.restore();
  };

  EQR.generateSVG = function (s, qrObj) {
    const layout = EQR.computeLayout(s, 1000);
    const defs = [], parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${layout.totalW} ${layout.totalH}" width="${layout.totalW}" height="${layout.totalH}">`);
    parts.push(`<title>${EQR.escXml(s.projectTitle || 'Enterprise QR Code')}</title>`);

    let fgFill = s.fgColor;
    if (s.fgMode === 'gradient') {
      const cx = layout.qrX + layout.qrSize / 2, cy = layout.qrY + layout.qrSize / 2;
      const midStop = s.gradUseMid ? `<stop offset="50%" stop-color="${s.gradColorMid}"/>` : '';
      if (s.gradType === 'linear') {
        const rad = (s.gradAngle - 90) * Math.PI / 180, r = layout.qrSize / 2;
        defs.push(`<linearGradient id="qrGrad" gradientUnits="userSpaceOnUse" x1="${(cx - Math.cos(rad) * r).toFixed(2)}" y1="${(cy - Math.sin(rad) * r).toFixed(2)}" x2="${(cx + Math.cos(rad) * r).toFixed(2)}" y2="${(cy + Math.sin(rad) * r).toFixed(2)}"><stop offset="0%" stop-color="${s.gradColor1}"/>${midStop}<stop offset="100%" stop-color="${s.gradColor2}"/></linearGradient>`);
      } else {
        defs.push(`<radialGradient id="qrGrad" gradientUnits="userSpaceOnUse" cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(layout.qrSize * 0.7).toFixed(2)}"><stop offset="0%" stop-color="${s.gradColor1}"/>${midStop}<stop offset="100%" stop-color="${s.gradColor2}"/></radialGradient>`);
      }
      fgFill = 'url(#qrGrad)';
    }
    if (layout.outerRadius > 0) defs.push(`<clipPath id="fClip"><rect x="0" y="0" width="${layout.totalW}" height="${layout.totalH}" rx="${layout.outerRadius}"/></clipPath>`);
    if (s.bgImageDataUrl) defs.push(`<clipPath id="bgClip"><rect x="${layout.qrX}" y="${layout.qrY}" width="${layout.qrSize}" height="${layout.qrSize}"/></clipPath>`);
    const activeOv = EQR.hasActiveOverlay(s);
    const lb = layout.qrSize * (s.logoSize / 100), lx = layout.qrX + (layout.qrSize - lb) / 2, ly = layout.qrY + (layout.qrSize - lb) / 2;
    const lRad = s.logoShape === 'circle' ? lb / 2 : (s.logoShape === 'rounded' ? lb * 0.2 : 0);
    if (s.overlayMode === 'image' && s.logoDataUrl) defs.push(`<clipPath id="logoClip"><rect x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" width="${lb.toFixed(2)}" height="${lb.toFixed(2)}" rx="${lRad.toFixed(2)}"/></clipPath>`);
    if (defs.length) parts.push(`<defs>${defs.join('')}</defs>`);

    const topOff = s.frameStyle === 'bubble' && layout.hasTop ? layout.textBarH + 26 : 0;
    if (!s.bgTransparent) parts.push(`<rect x="0" y="${topOff}" width="${layout.totalW}" height="${layout.totalH - topOff}" rx="${layout.outerRadius}" fill="${s.bgColor}"/>`);

    if (s.frameStyle !== 'none') {
      const clip = layout.outerRadius > 0 ? ' clip-path="url(#fClip)"' : '';
      if (s.frameStyle === 'bubble' && layout.hasTop) {
        const bh = layout.textBarH + 6, bw = Math.min(layout.totalW - 60, Math.max(260, (s.frameTopText || '').length * s.frameFontSize * 0.65 + 100)), bx = (layout.totalW - bw) / 2;
        parts.push(`<rect x="${bx.toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${bh}" rx="22" fill="${s.frameColor}"/>`);
        parts.push(`<polygon points="${layout.totalW / 2 - 22},${bh} ${layout.totalW / 2 + 22},${bh} ${layout.totalW / 2},${bh + 22}" fill="${s.frameColor}"/>`);
      } else if (s.frameStyle === 'banner' && layout.hasBottom) {
        parts.push(`<rect x="0" y="${layout.totalH - layout.textBarH - layout.fw}" width="${layout.totalW}" height="${layout.textBarH + layout.fw}" fill="${s.frameColor}"${clip}/>`);
      } else if (s.frameStyle === 'bars' || s.frameStyle === 'asset') {
        if (layout.hasTop) parts.push(`<rect x="0" y="0" width="${layout.totalW}" height="${layout.textBarH + layout.fw}" fill="${s.frameColor}"${clip}/>`);
        if (layout.hasBottom) parts.push(`<rect x="0" y="${layout.totalH - layout.textBarH - layout.fw}" width="${layout.totalW}" height="${layout.textBarH + layout.fw}" fill="${s.frameColor}"${clip}/>`);
      }

      if (s.frameStyle === 'brackets') {
        const bi = layout.fw / 2 + 6, bl = 140, br = 20, t = bi, b = layout.totalH - bi, l = bi, r = layout.totalW - bi;
        const bp = `M${l},${t + bl} V${t + br} Q${l},${t} ${l + br},${t} H${l + bl} M${r - bl},${t} H${r - br} Q${r},${t} ${r},${t + br} V${t + bl} M${r},${b - bl} V${b - br} Q${r},${b} ${r - br},${b} H${r - bl} M${l + bl},${b} H${l + br} Q${l},${b} ${l},${b - br} V${b - bl}`;
        parts.push(`<path d="${bp}" fill="none" stroke="${s.frameColor}" stroke-width="${Math.max(8, layout.fw)}" stroke-linecap="round" stroke-linejoin="round"/>`);
      } else {
        const hf = layout.fw / 2;
        parts.push(`<rect x="${hf}" y="${topOff + hf}" width="${layout.totalW - layout.fw}" height="${layout.totalH - topOff - layout.fw}" rx="${Math.max(0, layout.outerRadius - hf)}" fill="none" stroke="${s.frameColor}" stroke-width="${layout.fw}"/>`);
      }
      if (s.frameStyle === 'pill' && layout.hasBottom) {
        const pg = EQR.getPillGeo(layout, s);
        parts.push(`<rect x="${pg.pillX.toFixed(1)}" y="${pg.pillY.toFixed(1)}" width="${pg.pillW.toFixed(1)}" height="${pg.pillH.toFixed(1)}" rx="${pg.pillR.toFixed(1)}" fill="${s.frameColor}"/>`);
      }
    }

    if (s.bgImageDataUrl) parts.push(`<image href="${s.bgImageDataUrl}" xlink:href="${s.bgImageDataUrl}" x="${layout.qrX}" y="${layout.qrY}" width="${layout.qrSize}" height="${layout.qrSize}" preserveAspectRatio="xMidYMid slice" clip-path="url(#bgClip)" opacity="${(s.bgImageOpacity / 100).toFixed(2)}"/>`);

    const count = qrObj.count, modSize = layout.qrSize / (count + s.quietZone * 2);
    const ox = layout.qrX + s.quietZone * modSize, oy = layout.qrY + s.quietZone * modSize;
    const els = [];
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!EQR.isActiveModule(r, c, count, qrObj, ox, oy, modSize, layout, s, activeOv)) continue;
        const mx = ox + c * modSize, my = oy + r * modSize, cx = mx + modSize / 2, cy = my + modSize / 2;
        if (s.moduleStyle === 'square') els.push(`<rect x="${mx.toFixed(2)}" y="${my.toFixed(2)}" width="${(modSize + 0.3).toFixed(2)}" height="${(modSize + 0.3).toFixed(2)}"/>`);
        else if (s.moduleStyle === 'rounded') els.push(`<rect x="${(mx + modSize * 0.05).toFixed(2)}" y="${(my + modSize * 0.05).toFixed(2)}" width="${(modSize * 0.9).toFixed(2)}" height="${(modSize * 0.9).toFixed(2)}" rx="${(modSize * 0.28).toFixed(2)}"/>`);
        else if (s.moduleStyle === 'classy') { const rad = modSize * 0.42; els.push(`<path d="${EQR.svgCustomRectPath(mx + modSize * 0.04, my + modSize * 0.04, modSize * 0.92, modSize * 0.92, [rad, 0, rad, 0])}"/>`); }
        else if (s.moduleStyle === 'liquid') {
          const t = EQR.isActiveModule(r - 1, c, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const ri = EQR.isActiveModule(r, c + 1, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const bo = EQR.isActiveModule(r + 1, c, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const le = EQR.isActiveModule(r, c - 1, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const rad = modSize * 0.45;
          els.push(`<path d="${EQR.svgCustomRectPath(mx, my, modSize + (ri ? 0.35 : 0), modSize + (bo ? 0.35 : 0), [(!t && !le) ? rad : 0, (!t && !ri) ? rad : 0, (!bo && !ri) ? rad : 0, (!bo && !le) ? rad : 0])}"/>`);
        } else if (s.moduleStyle === 'bars') {
          const t = EQR.isActiveModule(r - 1, c, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const bo = EQR.isActiveModule(r + 1, c, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const rad = modSize * 0.4;
          els.push(`<path d="${EQR.svgCustomRectPath(mx + modSize * 0.09, my, modSize * 0.82, modSize + (bo ? 0.35 : 0), [!t ? rad : 0, !t ? rad : 0, !bo ? rad : 0, !bo ? rad : 0])}"/>`);
        } else if (s.moduleStyle === 'hbars') {
          const le = EQR.isActiveModule(r, c - 1, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const ri = EQR.isActiveModule(r, c + 1, count, qrObj, ox, oy, modSize, layout, s, activeOv);
          const rad = modSize * 0.4;
          els.push(`<path d="${EQR.svgCustomRectPath(mx, my + modSize * 0.09, modSize + (ri ? 0.35 : 0), modSize * 0.82, [!le ? rad : 0, !ri ? rad : 0, !ri ? rad : 0, !le ? rad : 0])}"/>`);
        } else if (s.moduleStyle === 'dots') els.push(`<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(modSize * 0.465).toFixed(2)}"/>`);
        else if (s.moduleStyle === 'rings') els.push(`<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(modSize * 0.34).toFixed(2)}" fill="none" stroke="${fgFill}" stroke-width="${(modSize * 0.24).toFixed(2)}"/>`);
        else if (s.moduleStyle === 'diamond') { const hr = modSize * 0.48; els.push(`<polygon points="${cx.toFixed(2)},${(cy - hr).toFixed(2)} ${(cx + hr).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(cy + hr).toFixed(2)} ${(cx - hr).toFixed(2)},${cy.toFixed(2)}"/>`); }
        else if (s.moduleStyle === 'star') {
          const hr = modSize * 0.52, ir = modSize * 0.22;
          els.push(`<polygon points="${cx.toFixed(2)},${(cy - hr).toFixed(2)} ${(cx + ir).toFixed(2)},${(cy - ir).toFixed(2)} ${(cx + hr).toFixed(2)},${cy.toFixed(2)} ${(cx + ir).toFixed(2)},${(cy + ir).toFixed(2)} ${cx.toFixed(2)},${(cy + hr).toFixed(2)} ${(cx - ir).toFixed(2)},${(cy + ir).toFixed(2)} ${(cx - hr).toFixed(2)},${cy.toFixed(2)} ${(cx - ir).toFixed(2)},${(cy - ir).toFixed(2)}"/>`);
        }
      }
    }
    parts.push(`<g fill="${fgFill}">${els.join('')}</g>`);

    const eyeO = s.customEyeColors ? s.eyeOuterColor : fgFill;
    const eyeI = s.customEyeColors ? s.eyeInnerColor : fgFill;
    [[0, 0], [0, count - 7], [count - 7, 0]].forEach(([er, ec]) => {
      const ex = ox + ec * modSize, ey = oy + er * modSize, oS = 7 * modSize, iS = 3 * modSize, ix = ex + 2 * modSize, iy = ey + 2 * modSize, hm = modSize / 2;
      const eCx = ix + iS / 2, eCy = iy + iS / 2;
      if (s.eyeFrameStyle === 'square') parts.push(`<rect x="${(ex + hm).toFixed(2)}" y="${(ey + hm).toFixed(2)}" width="${(oS - modSize).toFixed(2)}" height="${(oS - modSize).toFixed(2)}" fill="none" stroke="${eyeO}" stroke-width="${modSize.toFixed(2)}"/>`);
      else if (s.eyeFrameStyle === 'rounded') parts.push(`<rect x="${(ex + hm).toFixed(2)}" y="${(ey + hm).toFixed(2)}" width="${(oS - modSize).toFixed(2)}" height="${(oS - modSize).toFixed(2)}" rx="${(modSize * 1.5).toFixed(2)}" fill="none" stroke="${eyeO}" stroke-width="${modSize.toFixed(2)}"/>`);
      else if (s.eyeFrameStyle === 'leaf') { const lr = modSize * 2.2; parts.push(`<path d="${EQR.svgCustomRectPath(ex + hm, ey + hm, oS - modSize, oS - modSize, [lr, 0, lr, 0])}" fill="none" stroke="${eyeO}" stroke-width="${modSize.toFixed(2)}"/>`); }
      else if (s.eyeFrameStyle === 'ticket') { const lr = modSize * 2.4; parts.push(`<path d="${EQR.svgCustomRectPath(ex + hm, ey + hm, oS - modSize, oS - modSize, [0, lr, 0, lr])}" fill="none" stroke="${eyeO}" stroke-width="${modSize.toFixed(2)}"/>`); }
      else if (s.eyeFrameStyle === 'circle') parts.push(`<circle cx="${(ex + oS / 2).toFixed(2)}" cy="${(ey + oS / 2).toFixed(2)}" r="${((oS - modSize) / 2).toFixed(2)}" fill="none" stroke="${eyeO}" stroke-width="${modSize.toFixed(2)}"/>`);
      else if (s.eyeFrameStyle === 'notch') {
        const x1 = ex + hm, y1 = ey + hm, sz = oS - modSize, k = modSize * 1.4;
        parts.push(`<polygon points="${(x1 + k).toFixed(2)},${y1.toFixed(2)} ${(x1 + sz - k).toFixed(2)},${y1.toFixed(2)} ${(x1 + sz).toFixed(2)},${(y1 + k).toFixed(2)} ${(x1 + sz).toFixed(2)},${(y1 + sz - k).toFixed(2)} ${(x1 + sz - k).toFixed(2)},${(y1 + sz).toFixed(2)} ${(x1 + k).toFixed(2)},${(y1 + sz).toFixed(2)} ${x1.toFixed(2)},${(y1 + sz - k).toFixed(2)} ${x1.toFixed(2)},${(y1 + k).toFixed(2)}" fill="none" stroke="${eyeO}" stroke-width="${modSize.toFixed(2)}"/>`);
      }

      if (s.eyeDotStyle === 'square') parts.push(`<rect x="${ix.toFixed(2)}" y="${iy.toFixed(2)}" width="${iS.toFixed(2)}" height="${iS.toFixed(2)}" fill="${eyeI}"/>`);
      else if (s.eyeDotStyle === 'rounded') parts.push(`<rect x="${ix.toFixed(2)}" y="${iy.toFixed(2)}" width="${iS.toFixed(2)}" height="${iS.toFixed(2)}" rx="${(modSize * 0.8).toFixed(2)}" fill="${eyeI}"/>`);
      else if (s.eyeDotStyle === 'circle') parts.push(`<circle cx="${eCx.toFixed(2)}" cy="${eCy.toFixed(2)}" r="${(iS / 2).toFixed(2)}" fill="${eyeI}"/>`);
      else if (s.eyeDotStyle === 'diamond') { const hr = iS * 0.56; parts.push(`<polygon points="${eCx.toFixed(2)},${(eCy - hr).toFixed(2)} ${(eCx + hr).toFixed(2)},${eCy.toFixed(2)} ${eCx.toFixed(2)},${(eCy + hr).toFixed(2)} ${(eCx - hr).toFixed(2)},${eCy.toFixed(2)}" fill="${eyeI}"/>`); }
      else if (s.eyeDotStyle === 'star') {
        const hr = iS * 0.58, ir = iS * 0.25;
        parts.push(`<polygon points="${eCx.toFixed(2)},${(eCy - hr).toFixed(2)} ${(eCx + ir).toFixed(2)},${(eCy - ir).toFixed(2)} ${(eCx + hr).toFixed(2)},${eCy.toFixed(2)} ${(eCx + ir).toFixed(2)},${(eCy + ir).toFixed(2)} ${eCx.toFixed(2)},${(eCy + hr).toFixed(2)} ${(eCx - ir).toFixed(2)},${(eCy + ir).toFixed(2)} ${(eCx - hr).toFixed(2)},${eCy.toFixed(2)} ${(eCx - ir).toFixed(2)},${(eCy - ir).toFixed(2)}" fill="${eyeI}"/>`);
      }
    });

    if (activeOv) {
      if (s.logoBackingPlate) {
        const ps = lb + Math.min(s.logoPadding, 16), pr = s.logoShape === 'circle' ? ps / 2 : (s.logoShape === 'rounded' ? ps * 0.2 : 0);
        parts.push(`<rect x="${(layout.qrX + (layout.qrSize - ps) / 2).toFixed(2)}" y="${(layout.qrY + (layout.qrSize - ps) / 2).toFixed(2)}" width="${ps.toFixed(2)}" height="${ps.toFixed(2)}" rx="${pr.toFixed(2)}" fill="${s.logoBackingColor}"/>`);
      }
      if (s.overlayMode === 'image' && s.logoDataUrl) parts.push(`<image href="${s.logoDataUrl}" xlink:href="${s.logoDataUrl}" x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" width="${lb.toFixed(2)}" height="${lb.toFixed(2)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#logoClip)"/>`);
      else if (s.overlayMode === 'icon') {
        parts.push(`<rect x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" width="${lb.toFixed(2)}" height="${lb.toFixed(2)}" rx="${lRad.toFixed(2)}" fill="${s.iconBgColor}"/>`);
        const ic = EQR.VECTOR_ICONS.find(v => v.id === s.iconId) || EQR.VECTOR_ICONS[0], pad = lb * 0.22, sc = (lb - pad * 2) / 24;
        parts.push(`<g transform="translate(${(lx + pad).toFixed(2)},${(ly + pad).toFixed(2)}) scale(${sc.toFixed(4)})" fill="none" stroke="${s.iconColor}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${ic.paths.map(d => `<path d="${d}"/>`).join('')}</g>`);
      } else if (s.overlayMode === 'text') {
        parts.push(`<rect x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" width="${lb.toFixed(2)}" height="${lb.toFixed(2)}" rx="${lRad.toFixed(2)}" fill="${s.badgeBgColor}"/>`);
        parts.push(`<text x="${(lx + lb / 2).toFixed(2)}" y="${(ly + lb / 2).toFixed(2)}" fill="${s.badgeTextColor}" font-family="Inter, sans-serif" font-weight="700" font-size="${Math.round(lb * s.badgeFontSize / 100)}" text-anchor="middle" dominant-baseline="central">${EQR.escXml(s.badgeText || 'QR')}</text>`);
      }
    }

    if (s.frameStyle !== 'none') {
      const fw = s.frameBold ? '700' : '400';
      if (layout.hasTop) {
        const topY = s.frameStyle === 'bubble' ? (layout.textBarH + 6) / 2 :
          ((s.frameStyle === 'bars' || s.frameStyle === 'asset') ? (layout.textBarH + layout.fw) / 2 : layout.fw + 12 + layout.textBarH / 2);
        parts.push(`<text x="${(layout.totalW / 2).toFixed(2)}" y="${topY.toFixed(2)}" fill="${s.frameTextColor}" font-family="${EQR.escXml(s.frameFont)}" font-weight="${fw}" font-size="${s.frameFontSize}" text-anchor="middle" dominant-baseline="central">${EQR.escXml(s.frameTopText)}</text>`);
      }
      if (layout.hasBottom) {
        const botY = s.frameStyle === 'pill' ? EQR.getPillGeo(layout, s).pillY + EQR.getPillGeo(layout, s).pillH / 2 :
          ((s.frameStyle === 'banner' || s.frameStyle === 'bars' || s.frameStyle === 'asset') ? layout.totalH - (layout.textBarH + layout.fw) / 2 : layout.totalH - layout.fw - 12 - layout.textBarH / 2);
        parts.push(`<text x="${(layout.totalW / 2).toFixed(2)}" y="${botY.toFixed(2)}" fill="${s.frameTextColor}" font-family="${EQR.escXml(s.frameFont)}" font-weight="${fw}" font-size="${s.frameFontSize}" text-anchor="middle" dominant-baseline="central">${EQR.escXml(s.frameBottomText)}</text>`);
      }
    }
    parts.push('</svg>');
    return parts.join('');
  };

  EQR.renderMockupHtml = function (mode, qrDataUrl, s) {
    const v = s.payloads.vcard || {};
    const name = EQR.escXml([v.first, v.last].filter(Boolean).join(' ') || 'Alex Mercer');
    const role = EQR.escXml(v.title || 'VP of Operations');
    const org = EQR.escXml(v.org || 'Acme Enterprise');
    const cta = EQR.escXml(s.frameBottomText || 'SCAN TO CONNECT');
    const gtin = EQR.escXml((s.payloads.gs1 && s.payloads.gs1.gtin) || '09506000134352');
    const urlLabel = EQR.escXml((s.payloads.url || 'acme.io').replace(/^https?:\/\//, ''));

    switch (mode) {
      case 'card':
        return `<div class="mockup-bcard w-full max-w-[390px] p-6 text-white flex items-center justify-between gap-5">
          <div class="space-y-1.5 min-w-0">
            <div class="text-[10px] font-mono-tech tracking-widest uppercase text-blue-400">${org}</div>
            <div class="text-lg font-bold truncate">${name}</div>
            <div class="text-xs text-slate-300 truncate">${role}</div>
            <div class="pt-3 text-[10px] font-mono-tech text-slate-400 truncate">${urlLabel}</div>
          </div>
          <div class="bg-white p-2 rounded-xl shrink-0 shadow-lg"><img src="${qrDataUrl}" class="w-24 h-24 object-contain" alt="Card QR" /></div>
        </div>`;
      case 'box':
        return `<div class="mockup-box w-full max-w-[360px] p-5 space-y-3 text-slate-900">
          <div class="flex justify-between items-center border-b border-[#d5c7b0] pb-2 font-mono-tech text-[10px] font-bold"><span>GTIN ${gtin}</span><span class="px-2 py-0.5 rounded bg-slate-900 text-white">GS1 VERIFIED</span></div>
          <div class="flex items-center gap-4">
            <div class="bg-white p-2 rounded-lg border border-slate-300 shrink-0"><img src="${qrDataUrl}" class="w-28 h-28 object-contain" alt="Box QR" /></div>
            <div class="space-y-1.5"><div class="text-sm font-bold leading-tight">Smart Packaging Traceability</div><p class="text-[11px] text-slate-600">Scan for batch origin, warranty, and SDS compliance documentation.</p></div>
          </div>
        </div>`;
      case 'tent':
        return `<div class="mockup-tent w-full max-w-[260px] p-6 text-center space-y-3 text-slate-900">
          <div class="text-[10px] font-mono-tech uppercase tracking-widest text-blue-700 font-bold">${org}</div>
          <img src="${qrDataUrl}" class="w-40 h-40 mx-auto object-contain" alt="Tent QR" />
          <div class="text-sm font-bold">${cta}</div>
          <div class="text-[11px] text-slate-500">Point your phone camera at the code above.</div>
        </div>`;
      case 'badge':
        return `<div class="mockup-badge w-full max-w-[250px] p-5 text-center space-y-3 text-slate-900 relative">
          <div class="w-10 h-1.5 rounded-full bg-white/40 mx-auto mb-1"></div>
          <div class="text-xs font-bold text-white tracking-wider uppercase pb-4">${org} SUMMIT</div>
          <div class="text-base font-bold pt-1 truncate">${name}</div>
          <div class="text-[11px] text-slate-500 -mt-2">${role}</div>
          <img src="${qrDataUrl}" class="w-32 h-32 mx-auto object-contain border border-slate-200 rounded-lg p-1 bg-white" alt="Badge QR" />
          <div class="text-[10px] font-mono-tech font-bold text-blue-700">PASS #2026-0419</div>
        </div>`;
      case 'thermal':
        return `<div class="mockup-thermal w-full max-w-[330px] p-4 font-mono-tech text-slate-950 space-y-2">
          <div class="flex justify-between text-[10px] font-bold border-b-2 border-slate-900 pb-1"><span>PRIORITY FREIGHT</span><span>ZONE 4B</span></div>
          <div class="flex items-center gap-3 pt-1">
            <img src="${qrDataUrl}" class="w-24 h-24 object-contain grayscale contrast-200" alt="Thermal QR" />
            <div class="text-[10px] space-y-1"><div class="font-bold text-xs">WT: 14.2 KG</div><div>HUB: ORD-09</div><div>SHIP: 01/14/27</div><div class="bg-slate-900 text-white px-1.5 py-0.5 inline-block mt-1">HANDLE CARE</div></div>
          </div>
        </div>`;
      case 'screen':
        return `<div class="mockup-screen w-[240px] p-4 text-center text-white space-y-4">
          <div class="w-14 h-1 bg-slate-700 rounded-full mx-auto"></div>
          <div class="text-[10px] font-mono-tech text-slate-400">DIGITAL WALLET PASS</div>
          <div class="bg-white p-3 rounded-2xl"><img src="${qrDataUrl}" class="w-36 h-36 mx-auto object-contain" alt="Phone QR" /></div>
          <div class="text-xs font-semibold truncate">${cta}</div>
        </div>`;
      default:
        return '';
    }
  };
})(window.EQR);
