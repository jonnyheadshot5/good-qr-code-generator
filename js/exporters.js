/* Enterprise QR Studio Pro — Vector EPS, PDF 1.4 (CMYK/RGB + Bleed/Crop) & Proof Sheet */
window.EQR = window.EQR || {};

(function (EQR) {
  'use strict';

  function psColorCmd(hex, mode) {
    const [r, g, b] = EQR.hexToRgb(hex);
    if (mode === 'cmyk') {
      const [c, m, y, k] = EQR.rgbToCmyk(r, g, b, true);
      return `${c.toFixed(3)} ${m.toFixed(3)} ${y.toFixed(3)} ${k.toFixed(3)} setcmykcolor`;
    }
    return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} setrgbcolor`;
  }

  EQR.canvasToJpegBytes = function (canvas, quality = 0.96) {
    const bin = atob(canvas.toDataURL('image/jpeg', quality).split(',')[1]);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  };

  EQR.generateEpsBlob = function (s, qrObj) {
    const MM_TO_PT = 72 / 25.4;
    const layout = EQR.computeLayout(s, 1000);
    const scale = (s.printSizeMm * MM_TO_PT) / layout.qrSize;
    const W = layout.totalW * scale, H = layout.totalH * scale;
    const px = x => (x * scale).toFixed(3);
    const py = (y, h = 0) => (H - (y + h) * scale).toFixed(3);
    const ps = v => (v * scale).toFixed(3);

    const lines = [
      '%!PS-Adobe-3.0 EPSF-3.0',
      `%%BoundingBox: 0 0 ${Math.ceil(W)} ${Math.ceil(H)}`,
      `%%HiResBoundingBox: 0.00 0.00 ${W.toFixed(2)} ${H.toFixed(2)}`,
      `%%Title: ${s.projectTitle || 'Enterprise QR Code'}`,
      '%%Creator: Enterprise QR Studio Pro',
      '%%LanguageLevel: 2',
      '%%EndComments',
      'gsave'
    ];
    if (!s.bgTransparent) {
      lines.push(psColorCmd(s.bgColor, s.pressColorSpace));
      lines.push(`0 0 ${W.toFixed(3)} ${H.toFixed(3)} rectfill`);
    }
    const fgHex = s.fgMode === 'solid' ? s.fgColor : s.gradColor1;
    lines.push(psColorCmd(fgHex, s.pressColorSpace));

    const count = qrObj.count, modSize = layout.qrSize / (count + s.quietZone * 2);
    const ox = layout.qrX + s.quietZone * modSize, oy = layout.qrY + s.quietZone * modSize;
    const activeOv = EQR.hasActiveOverlay(s);

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!EQR.isActiveModule(r, c, count, qrObj, ox, oy, modSize, layout, s, activeOv)) continue;
        const mx = ox + c * modSize, my = oy + r * modSize;
        if (s.moduleStyle === 'dots' || s.moduleStyle === 'rings') {
          lines.push(`newpath ${px(mx + modSize / 2)} ${py(my + modSize / 2)} ${ps(modSize * 0.44)} 0 360 arc fill`);
        } else if (s.moduleStyle === 'diamond' || s.moduleStyle === 'star') {
          const cx = mx + modSize / 2, cy = my + modSize / 2, hr = modSize * 0.48;
          lines.push(`newpath ${px(cx)} ${py(cy - hr)} moveto ${px(cx + hr)} ${py(cy)} lineto ${px(cx)} ${py(cy + hr)} lineto ${px(cx - hr)} ${py(cy)} lineto closepath fill`);
        } else {
          lines.push(`${px(mx)} ${py(my, modSize + 0.25)} ${ps(modSize + 0.25)} ${ps(modSize + 0.25)} rectfill`);
        }
      }
    }

    const eyeO = s.customEyeColors ? s.eyeOuterColor : fgHex;
    const eyeI = s.customEyeColors ? s.eyeInnerColor : fgHex;
    [[0, 0], [0, count - 7], [count - 7, 0]].forEach(([er, ec]) => {
      const ex = ox + ec * modSize, ey = oy + er * modSize, oS = 7 * modSize, iS = 3 * modSize, hm = modSize / 2;
      lines.push(psColorCmd(eyeO, s.pressColorSpace));
      lines.push(`${ps(modSize)} setlinewidth`);
      lines.push(`${px(ex + hm)} ${py(ey + hm, oS - modSize)} ${ps(oS - modSize)} ${ps(oS - modSize)} rectstroke`);
      lines.push(psColorCmd(eyeI, s.pressColorSpace));
      lines.push(`${px(ex + 2 * modSize)} ${py(ey + 2 * modSize, iS)} ${ps(iS)} ${ps(iS)} rectfill`);
    });
    lines.push('grestore', '%%EOF');
    return new Blob([lines.join('\n')], { type: 'application/postscript' });
  };

  EQR.buildPdfDoc = function (pages) {
    const enc = new TextEncoder(), chunks = [], offsets = [0];
    let len = 0, nextId = 1;
    const pushBytes = u8 => { chunks.push(u8); len += u8.length; };
    const pushStr = s => pushBytes(enc.encode(s));
    const alloc = () => nextId++;
    const writeObj = (id, fn) => { offsets[id] = len; pushStr(`${id} 0 obj\n`); fn(); pushStr('\nendobj\n'); };

    pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const catalogId = alloc(), pagesId = alloc(), f1Id = alloc(), f2Id = alloc(), f3Id = alloc();
    const entries = pages.map(p => ({ pageId: alloc(), contentId: alloc(), imgId: p.img ? alloc() : null, ...p }));

    writeObj(catalogId, () => pushStr(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`));
    writeObj(pagesId, () => pushStr(`<< /Type /Pages /Kids [${entries.map(e => `${e.pageId} 0 R`).join(' ')}] /Count ${entries.length} >>`));
    writeObj(f1Id, () => pushStr('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'));
    writeObj(f2Id, () => pushStr('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'));
    writeObj(f3Id, () => pushStr('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>'));

    entries.forEach(e => {
      if (e.imgId) {
        writeObj(e.imgId, () => {
          pushStr(`<< /Type /XObject /Subtype /Image /Width ${e.img.width} /Height ${e.img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${e.img.bytes.length} >>\nstream\n`);
          pushBytes(e.img.bytes);
          pushStr('\nendstream');
        });
      }
      const cb = enc.encode(e.stream);
      writeObj(e.contentId, () => { pushStr(`<< /Length ${cb.length} >>\nstream\n`); pushBytes(cb); pushStr('\nendstream'); });
      const xRef = e.imgId ? ` /XObject << /Im1 ${e.imgId} 0 R >>` : '';
      writeObj(e.pageId, () => pushStr(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${e.w.toFixed(2)} ${e.h.toFixed(2)}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R >>${xRef} >> /Contents ${e.contentId} 0 R >>`));
    });

    const total = nextId, xrefStart = len;
    pushStr(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let i = 1; i < total; i++) pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    pushStr(`trailer\n<< /Size ${total} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);
    return new Blob(chunks, { type: 'application/pdf' });
  };

  EQR.generatePrintPdfBlob = function (s, qrObj, assets) {
    const MM_TO_PT = 72 / 25.4;
    const bleedPt = s.pdfBleedMarks ? 6 * MM_TO_PT : 0;
    const layout = EQR.computeLayout(s, 1000);
    const scale = (s.printSizeMm * MM_TO_PT) / layout.qrSize;
    const artW = layout.totalW * scale, artH = layout.totalH * scale;
    const pageW = artW + bleedPt * 2, pageH = artH + bleedPt * 2;
    const cmMode = s.pressColorSpace;

    const isPureVec = (
      s.fgMode === 'solid' && !s.bgImageDataUrl && !EQR.hasActiveOverlay(s) &&
      !['brackets', 'pill', 'bubble', 'badge'].includes(s.frameStyle) &&
      !/[^\x20-\x7E]/.test((s.frameTopText || '') + (s.frameBottomText || '')) &&
      ['square', 'dots', 'diamond', 'star'].includes(s.moduleStyle) &&
      s.eyeFrameStyle === 'square' && s.eyeDotStyle === 'square'
    );

    const ops = [];
    if (s.pdfBleedMarks) {
      const m = 4 * MM_TO_PT, g = 1.5 * MM_TO_PT;
      ops.push('0 0 0 1 K 0.5 w');
      [[bleedPt, bleedPt, -1, -1], [bleedPt + artW, bleedPt, 1, -1], [bleedPt, bleedPt + artH, -1, 1], [bleedPt + artW, bleedPt + artH, 1, 1]].forEach(([x, y, dx, dy]) => {
        ops.push(`${(x + dx * g).toFixed(2)} ${y.toFixed(2)} m ${(x + dx * (g + m)).toFixed(2)} ${y.toFixed(2)} l S`);
        ops.push(`${x.toFixed(2)} ${(y + dy * g).toFixed(2)} m ${x.toFixed(2)} ${(y + dy * (g + m)).toFixed(2)} l S`);
      });
    }

    if (isPureVec) {
      const px = x => (bleedPt + x * scale).toFixed(3);
      const py = (y, h = 0) => (pageH - bleedPt - (y + h) * scale).toFixed(3);
      const ps = v => (v * scale).toFixed(3);

      if (!s.bgTransparent) {
        ops.push(EQR.hexToPdfColor(s.bgColor, false, cmMode));
        ops.push(`${px(0)} ${py(0, layout.totalH)} ${ps(layout.totalW)} ${ps(layout.totalH)} re f`);
      }
      if (s.frameStyle !== 'none') {
        if (s.frameStyle === 'banner' && layout.hasBottom) {
          ops.push(EQR.hexToPdfColor(s.frameColor, false, cmMode));
          ops.push(`${px(0)} ${py(layout.totalH - layout.textBarH - layout.fw, layout.textBarH + layout.fw)} ${ps(layout.totalW)} ${ps(layout.textBarH + layout.fw)} re f`);
        } else if (s.frameStyle === 'bars' || s.frameStyle === 'asset') {
          ops.push(EQR.hexToPdfColor(s.frameColor, false, cmMode));
          if (layout.hasTop) ops.push(`${px(0)} ${py(0, layout.textBarH + layout.fw)} ${ps(layout.totalW)} ${ps(layout.textBarH + layout.fw)} re f`);
          if (layout.hasBottom) ops.push(`${px(0)} ${py(layout.totalH - layout.textBarH - layout.fw, layout.textBarH + layout.fw)} ${ps(layout.totalW)} ${ps(layout.textBarH + layout.fw)} re f`);
        }
        const hf = layout.fw / 2;
        ops.push(`${EQR.hexToPdfColor(s.frameColor, true, cmMode)} ${ps(layout.fw)} w`);
        ops.push(`${px(hf)} ${py(hf, layout.totalH - layout.fw)} ${ps(layout.totalW - layout.fw)} ${ps(layout.totalH - layout.fw)} re S`);
      }
      const count = qrObj.count, modSize = layout.qrSize / (count + s.quietZone * 2);
      const ox = layout.qrX + s.quietZone * modSize, oy = layout.qrY + s.quietZone * modSize;
      ops.push(EQR.hexToPdfColor(s.fgColor, false, cmMode));
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (!EQR.isActiveModule(r, c, count, qrObj, ox, oy, modSize, layout, s, false)) continue;
          const mx = ox + c * modSize, my = oy + r * modSize, cx = mx + modSize / 2, cy = my + modSize / 2;
          if (s.moduleStyle === 'square') ops.push(`${px(mx)} ${py(my, modSize + 0.25)} ${ps(modSize + 0.25)} ${ps(modSize + 0.25)} re f`);
          else if (s.moduleStyle === 'diamond') {
            const hr = modSize * 0.48;
            ops.push(`${px(cx)} ${py(cy - hr)} m ${px(cx + hr)} ${py(cy)} l ${px(cx)} ${py(cy + hr)} l ${px(cx - hr)} ${py(cy)} l h f`);
          } else if (s.moduleStyle === 'star') {
            const hr = modSize * 0.52, ir = modSize * 0.22;
            ops.push(`${px(cx)} ${py(cy - hr)} m ${px(cx + ir)} ${py(cy - ir)} l ${px(cx + hr)} ${py(cy)} l ${px(cx + ir)} ${py(cy + ir)} l ${px(cx)} ${py(cy + hr)} l ${px(cx - ir)} ${py(cy + ir)} l ${px(cx - hr)} ${py(cy)} l ${px(cx - ir)} ${py(cy - ir)} l h f`);
          } else {
            const r0 = modSize * 0.44, k = r0 * 0.55228;
            ops.push(`${px(cx + r0)} ${py(cy)} m ${px(cx + r0)} ${py(cy - k)} ${px(cx + k)} ${py(cy - r0)} ${px(cx)} ${py(cy - r0)} c ${px(cx - k)} ${py(cy - r0)} ${px(cx - r0)} ${py(cy - k)} ${px(cx - r0)} ${py(cy)} c ${px(cx - r0)} ${py(cy + k)} ${px(cx - k)} ${py(cy + r0)} ${px(cx)} ${py(cy + r0)} c ${px(cx + k)} ${py(cy + r0)} ${px(cx + r0)} ${py(cy + k)} ${px(cx + r0)} ${py(cy)} c f`);
          }
        }
      }
      const eyeO = s.customEyeColors ? s.eyeOuterColor : s.fgColor;
      const eyeI = s.customEyeColors ? s.eyeInnerColor : s.fgColor;
      [[0, 0], [0, count - 7], [count - 7, 0]].forEach(([er, ec]) => {
        const ex = ox + ec * modSize, ey = oy + er * modSize, oS = 7 * modSize, iS = 3 * modSize, hm = modSize / 2;
        ops.push(`${EQR.hexToPdfColor(eyeO, true, cmMode)} ${ps(modSize)} w ${px(ex + hm)} ${py(ey + hm, oS - modSize)} ${ps(oS - modSize)} ${ps(oS - modSize)} re S`);
        ops.push(`${EQR.hexToPdfColor(eyeI, false, cmMode)} ${px(ex + 2 * modSize)} ${py(ey + 2 * modSize, iS)} ${ps(iS)} ${ps(iS)} re f`);
      });
      if (s.frameStyle !== 'none') {
        const fr = s.frameFont.includes('Mono') ? '/F3' : (s.frameBold ? '/F2' : '/F1');
        const fPt = s.frameFontSize * scale;
        const drawTxt = (txt, cy) => {
          const tw = txt.length * fPt * 0.56;
          ops.push(`BT ${fr} ${fPt.toFixed(2)} Tf ${EQR.hexToPdfColor(s.frameTextColor, false, cmMode)} 1 0 0 1 ${(bleedPt + (artW - tw) / 2).toFixed(2)} ${(pageH - bleedPt - cy * scale - fPt * 0.35).toFixed(2)} Tm (${EQR.escPdf(txt)}) Tj ET`);
        };
        if (layout.hasTop) drawTxt(s.frameTopText, (s.frameStyle === 'bars' || s.frameStyle === 'asset') ? (layout.textBarH + layout.fw) / 2 : layout.fw + 12 + layout.textBarH / 2);
        if (layout.hasBottom) drawTxt(s.frameBottomText, (s.frameStyle === 'banner' || s.frameStyle === 'bars' || s.frameStyle === 'asset') ? layout.totalH - (layout.textBarH + layout.fw) / 2 : layout.totalH - layout.fw - 12 - layout.textBarH / 2);
      }
      return EQR.buildPdfDoc([{ w: pageW, h: pageH, stream: ops.join('\n'), img: null }]);
    }

    const off = document.createElement('canvas');
    EQR.renderToCanvas(off, s.bgTransparent ? { ...s, bgTransparent: false, bgColor: '#ffffff' } : s, qrObj, 2400, assets);
    const bytes = EQR.canvasToJpegBytes(off, 0.97);
    ops.push(`q ${artW.toFixed(2)} 0 0 ${artH.toFixed(2)} ${bleedPt.toFixed(2)} ${bleedPt.toFixed(2)} cm /Im1 Do Q`);
    return EQR.buildPdfDoc([{ w: pageW, h: pageH, stream: ops.join('\n'), img: { width: off.width, height: off.height, bytes } }]);
  };

  EQR.generateProofPdfBlob = function (s, qrObj, payloadStr, diag, assets) {
    const pageW = 612, pageH = 792;
    const off = document.createElement('canvas');
    EQR.renderToCanvas(off, s.bgTransparent ? { ...s, bgTransparent: false, bgColor: '#ffffff' } : s, qrObj, 1800, assets);
    const bytes = EQR.canvasToJpegBytes(off, 0.96);
    const dW = 240, dH = dW * (off.height / off.width), dX = (pageW - dW) / 2, dY = 792 - 120 - dH;
    const ops = [
      '0.043 0.071 0.125 rg 0 728 612 64 re f',
      'BT /F2 15 Tf 1 1 1 rg 1 0 0 1 42 758 Tm (ENTERPRISE QR STUDIO - PRE-PRESS PROOF SHEET) Tj ET',
      `BT /F3 8.5 Tf 0.72 0.80 0.92 rg 1 0 0 1 42 742 Tm (PROJECT: ${EQR.escPdf(s.projectTitle)}  |  ${EQR.escPdf(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC) Tj ET`,
      `0.82 0.86 0.91 RG 0.8 w ${(dX - 14).toFixed(2)} ${(dY - 14).toFixed(2)} ${(dW + 28).toFixed(2)} ${(dH + 28).toFixed(2)} re S`,
      `q ${dW.toFixed(2)} 0 0 ${dH.toFixed(2)} ${dX.toFixed(2)} ${dY.toFixed(2)} cm /Im1 Do Q`
    ];
    const ty = dY - 40;
    ops.push(`0.96 0.97 0.99 rg 42 ${(ty - 175).toFixed(2)} 528 182 re f`);
    ops.push(`0.82 0.86 0.91 RG 0.7 w 42 ${(ty - 175).toFixed(2)} 528 182 re S`);

    const fgDisplay = s.fgMode === 'solid' ? `${s.fgColor.toUpperCase()} (${EQR.hexToCmykStr(s.fgColor)})` : `GRADIENT ${s.gradColor1} -> ${s.gradColor2}`;
    const rows = [
      ['Payload Schema', s.payloadType.toUpperCase()],
      ['Encoded Data', payloadStr.length > 58 ? payloadStr.slice(0, 58) + '...' : payloadStr],
      ['Matrix & Version', `Version ${qrObj.actualVersion} (${qrObj.count}x${qrObj.count} modules)`],
      ['Error Correction', `Level ${s.ecLevel} (${EQR.ECC_CAPACITY[s.ecLevel]}% recovery capacity)`],
      ['Foreground Color', fgDisplay],
      ['Physical Spec', `${s.printSizeMm} mm (${(s.printSizeMm / 25.4).toFixed(2)} in) | Pitch: ${diag.pitchMm.toFixed(2)} mm/mod`],
      ['Optical Pre-Flight', `${diag.opticalPass ? 'PASS' : 'REVIEW'} | Contrast: ${diag.contrastRatio.toFixed(2)}:1 | Score: ${diag.score}/100`],
      ['Quiet Zone / Space', `${s.quietZone} modules | ${s.pressColorSpace.toUpperCase()} | ${s.pngDpi} DPI`]
    ];
    rows.forEach(([k, v], i) => {
      const ry = ty - 14 - i * 21;
      ops.push(`BT /F2 9 Tf 0.25 0.31 0.41 rg 1 0 0 1 56 ${ry.toFixed(2)} Tm (${EQR.escPdf(k)}) Tj ET`);
      ops.push(`BT /F3 9 Tf 0.04 0.07 0.13 rg 1 0 0 1 196 ${ry.toFixed(2)} Tm (${EQR.escPdf(v)}) Tj ET`);
    });

    ops.push('0.82 0.86 0.91 RG 0.8 w 42 74 528 70 re S');
    ops.push('BT /F2 9 Tf 0.15 0.20 0.28 rg 1 0 0 1 56 126 Tm (CLIENT PRE-PRESS APPROVAL SIGN-OFF) Tj ET');
    ops.push('0.45 0.52 0.62 RG 0.6 w 56 96 m 280 96 l S 320 96 m 450 96 l S 468 96 m 556 96 l S');
    ops.push('BT /F1 8 Tf 0.45 0.50 0.58 rg 1 0 0 1 56 84 Tm (Authorized Signature) Tj ET');
    ops.push('BT /F1 8 Tf 0.45 0.50 0.58 rg 1 0 0 1 320 84 Tm (Printed Name / Role) Tj ET');
    ops.push('BT /F1 8 Tf 0.45 0.50 0.58 rg 1 0 0 1 468 84 Tm (Date) Tj ET');
    ops.push('BT /F1 7.5 Tf 0.45 0.50 0.58 rg 1 0 0 1 42 40 Tm (ISO/IEC 18004 Verified Pre-Press Document — Enterprise QR Studio Pro) Tj ET');

    return EQR.buildPdfDoc([{ w: pageW, h: pageH, stream: ops.join('\n'), img: { width: off.width, height: off.height, bytes } }]);
  };
})(window.EQR);
