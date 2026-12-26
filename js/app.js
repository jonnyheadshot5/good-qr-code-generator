/* Enterprise QR Studio Pro — Application State, Flow Controller & UI Bindings */
(function (EQR) {
  'use strict';

  if (typeof window.qrcode !== 'function') {
    document.getElementById('libWarningBanner').classList.remove('hidden');
    return;
  }
  if (window.qrcode.stringToBytesFuncs && window.qrcode.stringToBytesFuncs['UTF-8']) {
    window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
  }

  const { cloneState, escXml, escPdf, ECC_CAPACITY, FLOW_ORDER, FLOW_LABELS } = EQR;

  // Populate Min QR Version dropdown (1..40)
  const minVerSelect = document.getElementById('minVersion');
  for (let v = 1; v <= 40; v++) {
    const opt = document.createElement('option');
    opt.value = String(v);
    opt.textContent = `V${v} (${17 + v * 4}x${17 + v * 4})`;
    minVerSelect.appendChild(opt);
  }

  let state = cloneState(EQR.DEFAULT_STATE);
  let undoStack = [];
  let redoStack = [];
  let isRestoring = false;
  let lastCommittedJson = JSON.stringify(state);
  let historyTimer = null;
  let currentPane = 'content';
  let currentMockup = 'studio';
  let showGuides = false;
  let showCompare = false;
  let zoomLevel = 1;
  let loadedBgImage = null;
  let loadedLogoImage = null;
  let extractedPalette = [];
  let currentQR = null;
  let currentPayloadStr = '';
  let frameTextManuallyEdited = false;
  let verifyTimer = null;
  let cameraStream = null;
  let cameraRaf = null;
  let lastDiag = { score: 100, opticalPass: false, stressPass: false, contrastRatio: 21, excavationPct: 0, pitchMm: 1.21, isInverted: false };

  const getAssets = () => ({ bgImage: loadedBgImage, logoImage: loadedLogoImage });

  // --- Undo / Redo ---
  function pushHistory() {
    if (isRestoring) return;
    const snap = JSON.stringify(state);
    if (snap === lastCommittedJson) return;
    undoStack.push(lastCommittedJson);
    if (undoStack.length > 50) undoStack.shift();
    redoStack = [];
    lastCommittedJson = snap;
    updateUndoRedo();
  }
  function scheduleHistory() { clearTimeout(historyTimer); historyTimer = setTimeout(pushHistory, 350); }
  function updateUndoRedo() {
    document.getElementById('btnUndo').disabled = !undoStack.length;
    document.getElementById('btnRedo').disabled = !redoStack.length;
  }

  // --- Toast ---
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  // --- Workspace Flow Navigation (6 clean tabs, 5-step guided footer) ---
  function updateFlowFooter() {
    const footer = document.getElementById('inspectorFlowFooter');
    const prevBtn = document.getElementById('btnFlowPrev');
    const nextBtn = document.getElementById('btnFlowNext');
    const stepText = document.getElementById('flowStepIndicator');
    const idx = FLOW_ORDER.indexOf(currentPane);

    if (idx === -1) {
      footer.classList.add('hidden');
      return;
    }
    footer.classList.remove('hidden');
    stepText.textContent = `${idx + 1} / ${FLOW_ORDER.length}`;
    if (idx === 0) {
      prevBtn.disabled = true;
      prevBtn.textContent = 'Start';
    } else {
      prevBtn.disabled = false;
      prevBtn.textContent = `\u2190 ${FLOW_LABELS[FLOW_ORDER[idx - 1]]}`;
    }
    if (idx === FLOW_ORDER.length - 1) {
      nextBtn.disabled = true;
      nextBtn.textContent = 'Ready';
    } else {
      nextBtn.disabled = false;
      nextBtn.textContent = `${FLOW_LABELS[FLOW_ORDER[idx + 1]]} \u2192`;
    }
  }

  function openPane(paneId) {
    currentPane = paneId;
    document.querySelectorAll('.pane-panel').forEach(p => p.classList.toggle('hidden', p.id !== `pane-${paneId}`));
    document.querySelectorAll('.rail-btn').forEach(b => b.dataset.active = b.dataset.pane === paneId ? 'true' : 'false');
    const scroller = document.getElementById('inspectorScroll');
    if (scroller) scroller.scrollTop = 0;
    updateFlowFooter();
    if (paneId === 'verify' && currentQR) runStressLab();
    if (paneId === 'library') { renderSavedTemplatesList(); renderHistoryGrid(); }
  }

  document.querySelectorAll('.rail-btn').forEach(b => b.addEventListener('click', () => openPane(b.dataset.pane)));
  document.getElementById('btnFlowPrev').addEventListener('click', () => {
    const idx = FLOW_ORDER.indexOf(currentPane);
    if (idx > 0) openPane(FLOW_ORDER[idx - 1]);
  });
  document.getElementById('btnFlowNext').addEventListener('click', () => {
    const idx = FLOW_ORDER.indexOf(currentPane);
    if (idx >= 0 && idx < FLOW_ORDER.length - 1) openPane(FLOW_ORDER[idx + 1]);
  });

  // --- Vector Icon Gallery ---
  const iconGrid = document.getElementById('vectorIconGrid');
  EQR.VECTOR_ICONS.forEach(ic => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.icon = ic.id;
    btn.title = ic.label;
    btn.className = 'opt-card vec-icon-btn p-1.5 rounded-lg flex items-center justify-center';
    btn.innerHTML = `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ic.paths.map(d => `<path d="${d}"/>`).join('')}</svg>`;
    btn.addEventListener('click', () => {
      state.iconId = ic.id;
      state.overlayMode = 'icon';
      autoUpgradeEcc();
      syncUI();
      updateAll();
      pushHistory();
    });
    iconGrid.appendChild(btn);
  });

  function autoUpgradeEcc() {
    if (state.ecLevel !== 'H') {
      state.ecLevel = 'H';
      document.getElementById('autoEccNotice').classList.remove('hidden');
      showToast('Error correction auto-locked to H (30%)');
    }
  }

  // --- Extracted Brand Swatches UI ---
  function renderExtractedSwatches(colors) {
    extractedPalette = colors;
    const box = document.getElementById('extractedPaletteBox');
    const wrap = document.getElementById('extractedSwatches');
    if (!colors.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    wrap.innerHTML = '';
    colors.forEach(hex => {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = `Use ${hex} for foreground`;
      b.className = 'w-6 h-6 rounded-md border border-slate-300 shadow-sm hover:scale-110 transition-transform';
      b.style.background = hex;
      b.addEventListener('click', () => {
        state.fgMode = 'solid'; state.fgColor = hex; state.frameColor = hex;
        syncUI(); updateAll(); pushHistory();
        showToast(`Applied ${hex}`);
      });
      wrap.appendChild(b);
    });
  }

  // --- Optical Stress Lab ---
  function runStressLab() {
    const src = document.getElementById('qrCanvas');
    if (!src || !src.width || !currentQR) return;
    const grid = document.getElementById('stressLabGrid');
    grid.innerHTML = '';
    let passed = 0;

    EQR.STRESS_TESTS.forEach(t => {
      const res = EQR.decodeCanvasOptical(src, t.w, t.fn);
      const ok = Boolean(res && res.decoded === currentPayloadStr);
      if (ok) passed++;
      const card = document.createElement('div');
      card.className = `p-2 rounded-lg border text-center space-y-1.5 ${ok ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-red-500/40 bg-red-500/5'}`;
      const img = document.createElement('img');
      img.src = res ? res.canvas.toDataURL('image/png') : '';
      img.alt = t.name;
      img.className = 'w-full h-20 object-contain rounded bg-white border border-slate-200';
      const lbl = document.createElement('div');
      lbl.className = 'text-[10px] font-semibold flex items-center justify-between px-0.5';
      lbl.innerHTML = `<span class="truncate">${t.name}</span><span class="${ok ? 'text-emerald-600' : 'text-red-600'} font-mono-tech">${ok ? 'PASS' : 'FAIL'}</span>`;
      card.appendChild(img); card.appendChild(lbl);
      grid.appendChild(card);
    });

    const pct = Math.round((passed / EQR.STRESS_TESTS.length) * 100);
    const pill = document.getElementById('labScorePill');
    pill.textContent = `${passed}/${EQR.STRESS_TESTS.length} PASS`;
    pill.className = `font-mono-tech text-xs font-bold px-2.5 py-1 rounded text-white ${pct >= 83 ? 'bg-emerald-600' : pct >= 50 ? 'bg-amber-600' : 'bg-red-600'}`;

    const eccCap = ECC_CAPACITY[state.ecLevel];
    const checks = [
      { label: 'ISO Quiet Zone \u2265 4 modules', ok: state.quietZone >= 4, val: `${state.quietZone} mod` },
      { label: 'WCAG / Print Contrast \u2265 4.5:1', ok: lastDiag.contrastRatio >= 4.5, val: `${lastDiag.contrastRatio.toFixed(1)}:1` },
      { label: 'Non-Inverted Dark-on-Light', ok: !lastDiag.isInverted, val: lastDiag.isInverted ? 'Inverted' : 'Standard' },
      { label: 'Module Pitch \u2265 0.35 mm', ok: lastDiag.pitchMm >= 0.35, val: `${lastDiag.pitchMm.toFixed(2)} mm` },
      { label: 'Cutout Within ECC Budget', ok: lastDiag.excavationPct < eccCap * 0.85, val: `${lastDiag.excavationPct.toFixed(1)}% / ${eccCap}%` },
      { label: '6-Point Stress Resilience', ok: passed >= 5, val: `${passed}/6 passed` }
    ];
    document.getElementById('complianceChecklist').innerHTML = checks.map(c => `
      <div class="flex items-center justify-between p-2 rounded-lg border border-ui surface-well">
        <span class="font-medium">${c.ok ? '\u2713' : '\u26A0'} ${c.label}</span>
        <span class="font-mono-tech font-semibold ${c.ok ? 'text-emerald-600' : 'text-amber-600'}">${c.val}</span>
      </div>`).join('');
  }

  // --- Stage Guides, Compare & Mockups ---
  function renderGuides() {
    const g = document.getElementById('guideCanvas');
    const m = document.getElementById('qrCanvas');
    if (!showGuides || !currentQR || currentMockup !== 'studio') { g.classList.add('hidden'); return; }
    g.classList.remove('hidden');
    g.width = m.width; g.height = m.height;
    const layout = EQR.computeLayout(state, 1000);
    const sc = g.width / layout.totalW;
    const ctx = g.getContext('2d');
    ctx.clearRect(0, 0, g.width, g.height);
    ctx.save(); ctx.scale(sc, sc);
    const modSize = layout.qrSize / (currentQR.count + state.quietZone * 2);
    const ox = layout.qrX + state.quietZone * modSize, oy = layout.qrY + state.quietZone * modSize;
    ctx.strokeStyle = 'rgba(29,78,216,0.9)'; ctx.lineWidth = 3; ctx.setLineDash([10, 6]);
    ctx.strokeRect(layout.qrX, layout.qrY, layout.qrSize, layout.qrSize);
    ctx.strokeStyle = 'rgba(4,120,87,0.9)';
    ctx.strokeRect(ox, oy, currentQR.count * modSize, currentQR.count * modSize);
    if (EQR.hasActiveOverlay(state)) {
      const es = layout.qrSize * (state.logoSize / 100) + state.logoPadding * 2;
      ctx.strokeStyle = 'rgba(217,119,6,0.95)';
      ctx.strokeRect(layout.qrX + (layout.qrSize - es) / 2, layout.qrY + (layout.qrSize - es) / 2, es, es);
    }
    ctx.restore();
  }

  function renderCompareBaseline() {
    const ov = document.getElementById('compareOverlay');
    const div = document.getElementById('compareDivider');
    const bar = document.getElementById('compareSliderBar');
    if (!showCompare || !currentQR || currentMockup !== 'studio') {
      ov.classList.add('hidden'); div.classList.add('hidden'); bar.classList.add('hidden'); return;
    }
    ov.classList.remove('hidden'); div.classList.remove('hidden'); bar.classList.remove('hidden');
    const plain = { ...EQR.DEFAULT_STATE, ecLevel: state.ecLevel, quietZone: state.quietZone, minVersion: state.minVersion, fgColor: '#000000', bgColor: '#ffffff' };
    EQR.renderToCanvas(document.getElementById('baselineCanvas'), plain, currentQR, 640);
  }

  function renderMockups() {
    const card = document.getElementById('studioStageCard');
    const host = document.getElementById('mockupViewWrap');
    if (currentMockup === 'studio') { card.classList.remove('hidden'); host.classList.add('hidden'); return; }
    card.classList.add('hidden'); host.classList.remove('hidden');
    host.innerHTML = EQR.renderMockupHtml(currentMockup, document.getElementById('qrCanvas').toDataURL('image/png'), state);
  }

  // --- Diagnostics & Main Render Loop ---
  function updateDiagnostics(qrObj, payloadStr) {
    const bytes = new TextEncoder().encode(payloadStr).length;
    document.getElementById('byteBadge').textContent = `${bytes} B`;
    document.getElementById('metaVersion').textContent = qrObj.actualVersion;
    document.getElementById('metaMatrix').textContent = `${qrObj.count}x${qrObj.count}`;
    document.getElementById('metaEC').textContent = state.ecLevel;

    const bgHex = state.bgTransparent ? '#ffffff' : state.bgColor;
    const cands = state.fgMode === 'gradient'
      ? [EQR.contrastRatio(state.gradColor1, bgHex), EQR.contrastRatio(state.gradColor2, bgHex), ...(state.gradUseMid ? [EQR.contrastRatio(state.gradColorMid, bgHex)] : [])]
      : [EQR.contrastRatio(state.fgColor, bgHex)];
    if (state.customEyeColors) cands.push(EQR.contrastRatio(state.eyeOuterColor, bgHex), EQR.contrastRatio(state.eyeInnerColor, bgHex));
    const cMin = cands.reduce((a, b) => a.ratio < b.ratio ? a : b);
    lastDiag.contrastRatio = cMin.ratio;
    lastDiag.isInverted = cMin.l1 > cMin.l2;
    document.getElementById('metaContrast').textContent = `${cMin.ratio.toFixed(1)}:1`;

    const exc = EQR.computeExcavationStats(state, qrObj);
    lastDiag.excavationPct = exc.pct;
    const eccCap = ECC_CAPACITY[state.ecLevel];
    document.getElementById('metaExcavation').textContent = `${exc.pct.toFixed(1)}%`;

    const brandCutoutEl = document.getElementById('brandCutoutReadout');
    if (brandCutoutEl) {
      brandCutoutEl.textContent = `${exc.pct.toFixed(1)}% / ${eccCap}% ECC (${state.ecLevel})`;
      brandCutoutEl.className = `font-mono-tech font-semibold ${exc.pct >= eccCap * 0.85 ? 'text-red-600' : exc.pct >= eccCap * 0.6 ? 'text-amber-600' : 'text-emerald-600'}`;
    }

    const pitchMm = state.printSizeMm / (qrObj.count + state.quietZone * 2);
    lastDiag.pitchMm = pitchMm;
    const distCm = Math.round(state.printSizeMm);
    document.getElementById('rulerBadge').textContent = `${state.printSizeMm} mm \u00D7 ${state.printSizeMm} mm \u00B7 ${pitchMm.toFixed(2)} mm/mod`;
    const calcPitchEl = document.getElementById('calcPitch');
    calcPitchEl.textContent = `${pitchMm.toFixed(2)} mm`;
    calcPitchEl.className = pitchMm < 0.25 ? 'text-red-600' : pitchMm < 0.35 ? 'text-amber-600' : '';
    document.getElementById('calcRange').textContent = `\u2264 ${distCm >= 100 ? (distCm / 100).toFixed(1) + ' m' : distCm + ' cm'}`;
    document.getElementById('pdfMetaSub').textContent = `${state.printSizeMm}mm \u00B7 ${state.pressColorSpace.toUpperCase()}`;
    document.getElementById('epsMetaSub').textContent = `${state.pressColorSpace.toUpperCase()} Vector`;
    document.getElementById('fgCmykReadout').textContent = EQR.hexToCmykStr(state.fgColor);

    if (state.payloadType === 'gs1') {
      const ok = EQR.isValidGtin(state.payloads.gs1.gtin);
      const b = document.getElementById('gs1CheckBadge');
      b.textContent = ok ? 'GTIN MOD-10 OK' : 'CHECK DIGIT';
      b.className = `font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 rounded text-white ${ok ? 'bg-emerald-600' : 'bg-amber-600'}`;
    }
    if (state.payloadType === 'epc') {
      const raw = (state.payloads.epc.iban || '').trim();
      const b = document.getElementById('ibanCheckBadge');
      if (!raw) { b.textContent = 'Enter IBAN'; b.className = 'font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-500 text-white'; }
      else {
        const ok = EQR.isValidIban(raw);
        b.textContent = ok ? 'IBAN MOD-97 OK' : 'INVALID IBAN';
        b.className = `font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 rounded text-white ${ok ? 'bg-emerald-600' : 'bg-red-600'}`;
      }
    }
  }

  function updateScore() {
    let sc = 0;
    if (lastDiag.opticalPass) sc += 35;
    if (lastDiag.stressPass) sc += 15;
    if (lastDiag.contrastRatio >= 4.5) sc += 20; else if (lastDiag.contrastRatio >= 3) sc += 10;
    if (state.quietZone >= 4) sc += 15;
    if (lastDiag.excavationPct < ECC_CAPACITY[state.ecLevel] * 0.85) sc += 15;
    lastDiag.score = sc;
    document.getElementById('headerScoreText').textContent = `${sc}/100`;
    const pill = document.getElementById('headerCompliancePill');
    const dot = document.getElementById('headerDot');
    if (sc >= 85) { pill.className = 'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-pointer'; dot.className = 'w-1.5 h-1.5 rounded-full bg-emerald-600'; }
    else if (sc >= 60) { pill.className = 'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 cursor-pointer'; dot.className = 'w-1.5 h-1.5 rounded-full bg-amber-600'; }
    else { pill.className = 'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-50 text-red-800 border border-red-200 cursor-pointer'; dot.className = 'w-1.5 h-1.5 rounded-full bg-red-600'; }
  }

  function runQuickVerify(expected) {
    const src = document.getElementById('qrCanvas');
    const full = EQR.decodeCanvasOptical(src, src.width);
    const dist = EQR.decodeCanvasOptical(src, 210);
    lastDiag.opticalPass = Boolean(full && full.decoded === expected);
    lastDiag.stressPass = Boolean(dist && dist.decoded === expected);
    const dot = document.getElementById('dockVerifyDot');
    const txt = document.getElementById('dockVerifyText');
    if (lastDiag.opticalPass) {
      dot.className = 'w-2 h-2 rounded-full bg-emerald-500';
      txt.textContent = lastDiag.stressPass ? 'Verified Scannable (Distance OK)' : 'Verified (Close Range)';
    } else {
      dot.className = 'w-2 h-2 rounded-full bg-red-500';
      txt.textContent = 'Scan Check Failed \u2014 Fix in Verify';
    }
    updateScore();
    if (currentPane === 'verify') runStressLab();
  }

  function updateAll() {
    try {
      if (state.policyGuardrail) {
        if (state.quietZone < 4) state.quietZone = 4;
        if (state.ecLevel === 'L' || state.ecLevel === 'M') state.ecLevel = 'Q';
      }
      currentPayloadStr = EQR.buildPayload(state);
      document.getElementById('rawPayloadPreview').textContent = currentPayloadStr;
      const u = state.payloads.utm || {};
      document.getElementById('utmActiveBadge').classList.toggle('hidden', !((u.source || '').trim() || (u.medium || '').trim() || (u.campaign || '').trim() || (u.content || '').trim()));
      document.getElementById('btnTestOpenUrl').href = /^https?:\/\//i.test(currentPayloadStr) ? currentPayloadStr : '#';

      currentQR = EQR.computeQR(currentPayloadStr, state.ecLevel, state.minVersion);
      EQR.renderToCanvas(document.getElementById('qrCanvas'), state, currentQR, 640, getAssets());
      renderGuides();
      renderCompareBaseline();
      renderMockups();
      updateDiagnostics(currentQR, currentPayloadStr);

      clearTimeout(verifyTimer);
      verifyTimer = setTimeout(() => runQuickVerify(currentPayloadStr), 110);
    } catch (err) {
      document.getElementById('dockVerifyDot').className = 'w-2 h-2 rounded-full bg-red-500';
      document.getElementById('dockVerifyText').textContent = err.message || 'Payload error';
    }
  }

  // --- Sync UI ---
  function syncUI() {
    document.getElementById('projectTitleInput').value = state.projectTitle || 'Untitled Campaign';
    document.querySelectorAll('.ptype-btn').forEach(b => b.dataset.active = b.dataset.ptype === state.payloadType ? 'true' : 'false');
    document.querySelectorAll('.payload-form').forEach(f => f.classList.add('hidden'));
    const af = document.getElementById(`form-${state.payloadType}`);
    if (af) af.classList.remove('hidden');

    const p = state.payloads;
    document.getElementById('val-url').value = p.url;
    document.getElementById('val-utm-source').value = p.utm.source || '';
    document.getElementById('val-utm-medium').value = p.utm.medium || '';
    document.getElementById('val-utm-campaign').value = p.utm.campaign || '';
    document.getElementById('val-utm-content').value = p.utm.content || '';
    document.getElementById('val-text').value = p.text;
    document.getElementById('val-wifi-ssid').value = p.wifi.ssid;
    document.getElementById('val-wifi-pass').value = p.wifi.pass;
    document.getElementById('val-wifi-enc').value = p.wifi.enc;
    document.getElementById('val-wifi-hidden').checked = p.wifi.hidden;
    document.getElementById('val-vc-first').value = p.vcard.first;
    document.getElementById('val-vc-last').value = p.vcard.last;
    document.getElementById('val-vc-phone').value = p.vcard.phone;
    document.getElementById('val-vc-email').value = p.vcard.email;
    document.getElementById('val-vc-org').value = p.vcard.org;
    document.getElementById('val-vc-title').value = p.vcard.title;
    document.getElementById('val-vc-url').value = p.vcard.url;
    document.getElementById('val-vc-adr').value = p.vcard.adr;
    document.getElementById('val-vc-note').value = p.vcard.note || '';
    document.getElementById('val-mc-first').value = (p.mecard && p.mecard.first) || '';
    document.getElementById('val-mc-last').value = (p.mecard && p.mecard.last) || '';
    document.getElementById('val-mc-phone').value = (p.mecard && p.mecard.phone) || '';
    document.getElementById('val-mc-email').value = (p.mecard && p.mecard.email) || '';
    document.getElementById('val-mc-org').value = (p.mecard && p.mecard.org) || '';
    document.getElementById('val-mc-url').value = (p.mecard && p.mecard.url) || '';
    document.getElementById('val-gs1-domain').value = p.gs1.domain || 'https://id.gs1.org';
    document.getElementById('val-gs1-gtin').value = p.gs1.gtin || '';
    document.getElementById('val-gs1-lot').value = p.gs1.lot || '';
    document.getElementById('val-gs1-serial').value = p.gs1.serial || '';
    document.getElementById('val-gs1-exp').value = p.gs1.exp || '';
    document.getElementById('val-epc-name').value = p.epc.name || '';
    document.getElementById('val-epc-iban').value = p.epc.iban || '';
    document.getElementById('val-epc-bic').value = p.epc.bic || '';
    document.getElementById('val-epc-amount').value = p.epc.amount || '';
    document.getElementById('val-epc-ref').value = p.epc.ref || '';
    document.getElementById('val-upi-pa').value = (p.upi && p.upi.pa) || '';
    document.getElementById('val-upi-pn').value = (p.upi && p.upi.pn) || '';
    document.getElementById('val-upi-am').value = (p.upi && p.upi.am) || '';
    document.getElementById('val-upi-tn').value = (p.upi && p.upi.tn) || '';
    document.getElementById('val-email-to').value = p.email.to;
    document.getElementById('val-email-sub').value = p.email.sub;
    document.getElementById('val-email-body').value = p.email.body;
    document.getElementById('val-sms-phone').value = p.sms.phone;
    document.getElementById('val-sms-msg').value = p.sms.msg;
    document.getElementById('val-tel-phone').value = p.tel.phone;
    document.getElementById('val-wa-phone').value = p.whatsapp.phone;
    document.getElementById('val-wa-msg').value = p.whatsapp.msg;
    document.getElementById('val-geo-lat').value = p.geo.lat;
    document.getElementById('val-geo-lng').value = p.geo.lng;
    document.getElementById('val-ev-title').value = p.vevent.title;
    document.getElementById('val-ev-loc').value = p.vevent.loc;
    document.getElementById('val-ev-start').value = p.vevent.start;
    document.getElementById('val-ev-end').value = p.vevent.end;
    document.getElementById('val-ev-desc').value = p.vevent.desc;

    document.querySelectorAll('.mod-btn').forEach(b => b.dataset.active = b.dataset.val === state.moduleStyle ? 'true' : 'false');
    document.querySelectorAll('.eye-frame-btn').forEach(b => b.dataset.active = b.dataset.val === state.eyeFrameStyle ? 'true' : 'false');
    document.querySelectorAll('.eye-dot-btn').forEach(b => b.dataset.active = b.dataset.val === state.eyeDotStyle ? 'true' : 'false');
    document.querySelectorAll('.frame-btn').forEach(b => b.dataset.active = b.dataset.val === state.frameStyle ? 'true' : 'false');
    document.querySelectorAll('.ec-btn').forEach(b => b.dataset.active = b.dataset.ec === state.ecLevel ? 'true' : 'false');
    document.querySelectorAll('.vec-icon-btn').forEach(b => b.dataset.active = b.dataset.icon === state.iconId ? 'true' : 'false');

    document.querySelectorAll('.fg-mode-btn').forEach(b => b.className = b.dataset.fgmode === state.fgMode ? 'fg-mode-btn px-2.5 py-1 rounded-md font-semibold surface-panel shadow-sm' : 'fg-mode-btn px-2.5 py-1 rounded-md font-medium text-muted');
    document.getElementById('fgSolidPanel').classList.toggle('hidden', state.fgMode !== 'solid');
    document.getElementById('fgGradientPanel').classList.toggle('hidden', state.fgMode !== 'gradient');
    document.getElementById('fgColorPicker').value = state.fgColor;
    document.getElementById('fgColorHex').value = state.fgColor;
    document.getElementById('gradType').value = state.gradType;
    document.getElementById('gradAngle').value = state.gradAngle;
    document.getElementById('gradAngleVal').textContent = `${state.gradAngle}\u00B0`;
    document.getElementById('gradAngleWrap').classList.toggle('hidden', state.gradType !== 'linear');
    document.getElementById('gradColor1').value = state.gradColor1;
    document.getElementById('gradColor1Hex').value = state.gradColor1;
    document.getElementById('gradColor2').value = state.gradColor2;
    document.getElementById('gradColor2Hex').value = state.gradColor2;
    document.getElementById('gradUseMid').checked = state.gradUseMid;
    document.getElementById('gradMidWrap').classList.toggle('hidden', !state.gradUseMid);
    document.getElementById('gradColorMid').value = state.gradColorMid;
    document.getElementById('gradColorMidHex').value = state.gradColorMid;

    document.getElementById('customEyeColors').checked = state.customEyeColors;
    document.getElementById('eyeColorsPanel').classList.toggle('hidden', !state.customEyeColors);
    document.getElementById('eyeOuterColor').value = state.eyeOuterColor;
    document.getElementById('eyeOuterHex').value = state.eyeOuterColor;
    document.getElementById('eyeInnerColor').value = state.eyeInnerColor;
    document.getElementById('eyeInnerHex').value = state.eyeInnerColor;

    document.getElementById('bgColorPicker').value = state.bgColor;
    document.getElementById('bgColorHex').value = state.bgColor;
    document.getElementById('bgTransparent').checked = state.bgTransparent;
    document.getElementById('bgImageOpacity').value = state.bgImageOpacity;
    document.getElementById('bgImageOpacityVal').textContent = `${state.bgImageOpacity}%`;
    document.getElementById('btnClearBgImage').classList.toggle('hidden', !state.bgImageDataUrl);
    document.getElementById('bgImageOpacityWrap').classList.toggle('hidden', !state.bgImageDataUrl);

    document.querySelectorAll('.ov-mode-btn').forEach(b => b.className = b.dataset.ovmode === state.overlayMode ? 'ov-mode-btn flex-1 py-1.5 rounded-md font-semibold surface-panel shadow-sm' : 'ov-mode-btn flex-1 py-1.5 rounded-md font-medium text-muted');
    document.getElementById('overlayImagePanel').classList.toggle('hidden', state.overlayMode !== 'image');
    document.getElementById('overlayIconPanel').classList.toggle('hidden', state.overlayMode !== 'icon');
    document.getElementById('overlayTextPanel').classList.toggle('hidden', state.overlayMode !== 'text');
    document.getElementById('overlaySharedControls').classList.toggle('hidden', state.overlayMode === 'none');
    if (state.overlayMode === 'none') document.getElementById('autoEccNotice').classList.add('hidden');
    document.getElementById('iconColor').value = state.iconColor;
    document.getElementById('iconBgColor').value = state.iconBgColor;
    document.getElementById('badgeText').value = state.badgeText;
    document.getElementById('badgeTextColor').value = state.badgeTextColor;
    document.getElementById('badgeBgColor').value = state.badgeBgColor;
    document.getElementById('badgeFontSize').value = state.badgeFontSize;
    document.getElementById('badgeFontSizeVal').textContent = `${state.badgeFontSize}%`;
    document.getElementById('logoShape').value = state.logoShape;
    document.getElementById('logoSize').value = state.logoSize;
    document.getElementById('logoSizeVal').textContent = `${state.logoSize}%`;
    document.getElementById('logoPadding').value = state.logoPadding;
    document.getElementById('logoPaddingVal').textContent = `${state.logoPadding}px`;
    document.getElementById('logoBackingPlate').checked = state.logoBackingPlate;
    document.getElementById('backingColorWrap').classList.toggle('hidden', !state.logoBackingPlate);
    document.getElementById('logoBackingColor').value = state.logoBackingColor;

    const thumb = document.getElementById('logoThumb');
    if (state.logoDataUrl) { thumb.src = state.logoDataUrl; thumb.classList.remove('hidden'); document.getElementById('btnClearLogo').classList.remove('hidden'); }
    else { thumb.classList.add('hidden'); document.getElementById('btnClearLogo').classList.add('hidden'); }

    document.getElementById('frameOptionsWrap').classList.toggle('hidden', state.frameStyle === 'none');
    document.getElementById('frameColor').value = state.frameColor;
    document.getElementById('frameColorHex').value = state.frameColor;
    document.getElementById('frameWidth').value = state.frameWidth;
    document.getElementById('frameWidthVal').textContent = `${state.frameWidth}px`;
    document.getElementById('frameTopText').value = state.frameTopText;
    document.getElementById('frameBottomText').value = state.frameBottomText;
    document.getElementById('frameFont').value = state.frameFont;
    document.getElementById('frameFontSize').value = state.frameFontSize;
    document.getElementById('frameFontSizeVal').textContent = state.frameFontSize;
    document.getElementById('frameTextColor').value = state.frameTextColor;
    document.getElementById('frameBold').checked = state.frameBold;

    document.getElementById('quietZone').value = state.quietZone;
    document.getElementById('quietZoneVal').textContent = `${state.quietZone} mod`;
    document.getElementById('minVersion').value = state.minVersion;
    document.getElementById('printSizeMm').value = state.printSizeMm;
    document.getElementById('printSizeReadout').textContent = `${state.printSizeMm} mm (${(state.printSizeMm / 25.4).toFixed(2)} in)`;
    document.getElementById('pressColorSpace').value = state.pressColorSpace;
    document.getElementById('pngDpi').value = String(state.pngDpi);
    document.getElementById('pdfBleedMarks').checked = state.pdfBleedMarks;
    document.getElementById('policyGuardrail').checked = state.policyGuardrail;
    document.getElementById('policyActiveBadge').classList.toggle('hidden', !state.policyGuardrail);

    document.querySelectorAll('.mockup-btn').forEach(b => {
      b.className = b.dataset.mockup === currentMockup ? 'mockup-btn px-2 py-1 rounded font-semibold surface-panel shadow-sm' : 'mockup-btn px-2 py-1 rounded font-medium text-muted';
    });
  }

  function bind(id, fn, evt = 'input') {
    document.getElementById(id).addEventListener(evt, e => { fn(e.target); updateAll(); if (evt === 'change') pushHistory(); else scheduleHistory(); });
  }
  function bindColor(pId, hId, fn) {
    const p = document.getElementById(pId), h = document.getElementById(hId);
    p.addEventListener('input', () => { h.value = p.value; fn(p.value); updateAll(); scheduleHistory(); });
    h.addEventListener('input', () => { const v = h.value.trim(); if (/^#[0-9a-fA-F]{6}$/.test(v)) { p.value = v; fn(v); updateAll(); scheduleHistory(); } });
  }

  // --- Wire Content Inputs ---
  bind('projectTitleInput', el => state.projectTitle = el.value);
  document.querySelectorAll('.ptype-btn').forEach(b => b.addEventListener('click', () => { state.payloadType = b.dataset.ptype; syncUI(); updateAll(); pushHistory(); }));
  document.getElementById('btnPrependHttps').addEventListener('click', () => { if (!/^https?:\/\//i.test(state.payloads.url.trim())) { state.payloads.url = 'https://' + state.payloads.url.trim(); syncUI(); updateAll(); pushHistory(); } });
  document.querySelectorAll('.utm-preset-btn').forEach(b => b.addEventListener('click', () => {
    const m = { flyer: { source: 'flyer', medium: 'qr_print', campaign: 'local_promo', content: 'hero' }, packaging: { source: 'box', medium: 'qr_label', campaign: 'packaging_2026', content: 'back' }, expo: { source: 'trade_show', medium: 'qr_booth', campaign: 'expo_leads', content: 'banner' }, tent: { source: 'table_tent', medium: 'qr_venue', campaign: 'in_store', content: 'qr' }, clear: { source: '', medium: '', campaign: '', content: '' } };
    state.payloads.utm = m[b.dataset.utmpreset]; syncUI(); updateAll(); pushHistory();
  }));
  document.getElementById('btnToggleWifiPass').addEventListener('click', e => { const i = document.getElementById('val-wifi-pass'); i.type = i.type === 'text' ? 'password' : 'text'; e.target.textContent = i.type === 'text' ? 'Hide' : 'Show'; });
  document.getElementById('btnUseMyGeo').addEventListener('click', () => navigator.geolocation && navigator.geolocation.getCurrentPosition(pos => { state.payloads.geo.lat = pos.coords.latitude.toFixed(6); state.payloads.geo.lng = pos.coords.longitude.toFixed(6); syncUI(); updateAll(); pushHistory(); showToast('GPS updated'); }, () => showToast('Location denied')));
  document.getElementById('btnCopyRawPayload').addEventListener('click', async e => { e.preventDefault(); e.stopPropagation(); try { await navigator.clipboard.writeText(currentPayloadStr); showToast('Raw payload copied'); } catch {} });

  bind('val-url', el => state.payloads.url = el.value);
  bind('val-utm-source', el => state.payloads.utm.source = el.value);
  bind('val-utm-medium', el => state.payloads.utm.medium = el.value);
  bind('val-utm-campaign', el => state.payloads.utm.campaign = el.value);
  bind('val-utm-content', el => state.payloads.utm.content = el.value);
  bind('val-text', el => state.payloads.text = el.value);
  bind('val-wifi-ssid', el => state.payloads.wifi.ssid = el.value);
  bind('val-wifi-pass', el => state.payloads.wifi.pass = el.value);
  bind('val-wifi-enc', el => state.payloads.wifi.enc = el.value, 'change');
  bind('val-wifi-hidden', el => state.payloads.wifi.hidden = el.checked, 'change');
  bind('val-vc-first', el => state.payloads.vcard.first = el.value);
  bind('val-vc-last', el => state.payloads.vcard.last = el.value);
  bind('val-vc-phone', el => state.payloads.vcard.phone = el.value);
  bind('val-vc-email', el => state.payloads.vcard.email = el.value);
  bind('val-vc-org', el => state.payloads.vcard.org = el.value);
  bind('val-vc-title', el => state.payloads.vcard.title = el.value);
  bind('val-vc-url', el => state.payloads.vcard.url = el.value);
  bind('val-vc-adr', el => state.payloads.vcard.adr = el.value);
  bind('val-vc-note', el => state.payloads.vcard.note = el.value);
  bind('val-mc-first', el => state.payloads.mecard.first = el.value);
  bind('val-mc-last', el => state.payloads.mecard.last = el.value);
  bind('val-mc-phone', el => state.payloads.mecard.phone = el.value);
  bind('val-mc-email', el => state.payloads.mecard.email = el.value);
  bind('val-mc-org', el => state.payloads.mecard.org = el.value);
  bind('val-mc-url', el => state.payloads.mecard.url = el.value);
  bind('val-gs1-domain', el => state.payloads.gs1.domain = el.value);
  bind('val-gs1-gtin', el => state.payloads.gs1.gtin = el.value);
  bind('val-gs1-lot', el => state.payloads.gs1.lot = el.value);
  bind('val-gs1-serial', el => state.payloads.gs1.serial = el.value);
  bind('val-gs1-exp', el => state.payloads.gs1.exp = el.value);
  bind('val-epc-name', el => state.payloads.epc.name = el.value);
  bind('val-epc-iban', el => state.payloads.epc.iban = el.value);
  bind('val-epc-bic', el => state.payloads.epc.bic = el.value);
  bind('val-epc-amount', el => state.payloads.epc.amount = el.value);
  bind('val-epc-ref', el => state.payloads.epc.ref = el.value);
  bind('val-upi-pa', el => state.payloads.upi.pa = el.value);
  bind('val-upi-pn', el => state.payloads.upi.pn = el.value);
  bind('val-upi-am', el => state.payloads.upi.am = el.value);
  bind('val-upi-tn', el => state.payloads.upi.tn = el.value);
  bind('val-email-to', el => state.payloads.email.to = el.value);
  bind('val-email-sub', el => state.payloads.email.sub = el.value);
  bind('val-email-body', el => state.payloads.email.body = el.value);
  bind('val-sms-phone', el => state.payloads.sms.phone = el.value);
  bind('val-sms-msg', el => state.payloads.sms.msg = el.value);
  bind('val-tel-phone', el => state.payloads.tel.phone = el.value);
  bind('val-wa-phone', el => state.payloads.whatsapp.phone = el.value);
  bind('val-wa-msg', el => state.payloads.whatsapp.msg = el.value);
  bind('val-geo-lat', el => state.payloads.geo.lat = el.value);
  bind('val-geo-lng', el => state.payloads.geo.lng = el.value);
  bind('val-ev-title', el => state.payloads.vevent.title = el.value);
  bind('val-ev-loc', el => state.payloads.vevent.loc = el.value);
  bind('val-ev-start', el => state.payloads.vevent.start = el.value);
  bind('val-ev-end', el => state.payloads.vevent.end = el.value);
  bind('val-ev-desc', el => state.payloads.vevent.desc = el.value);

  // --- Wire Design Inputs ---
  document.querySelectorAll('.theme-btn').forEach(b => b.addEventListener('click', () => { Object.assign(state, cloneState(EQR.THEMES[b.dataset.theme])); syncUI(); updateAll(); pushHistory(); showToast(`Applied ${b.textContent.trim()}`); }));
  document.querySelectorAll('.mod-btn').forEach(b => b.addEventListener('click', () => { state.moduleStyle = b.dataset.val; syncUI(); updateAll(); pushHistory(); }));
  document.querySelectorAll('.eye-frame-btn').forEach(b => b.addEventListener('click', () => { state.eyeFrameStyle = b.dataset.val; syncUI(); updateAll(); pushHistory(); }));
  document.querySelectorAll('.eye-dot-btn').forEach(b => b.addEventListener('click', () => { state.eyeDotStyle = b.dataset.val; syncUI(); updateAll(); pushHistory(); }));
  document.querySelectorAll('.fg-mode-btn').forEach(b => b.addEventListener('click', () => { state.fgMode = b.dataset.fgmode; syncUI(); updateAll(); pushHistory(); }));
  document.querySelectorAll('.fg-swatch').forEach(b => b.addEventListener('click', () => { state.fgMode = 'solid'; state.fgColor = b.dataset.fgswatch; syncUI(); updateAll(); pushHistory(); }));
  document.querySelectorAll('.bg-swatch').forEach(b => b.addEventListener('click', () => { state.bgTransparent = false; state.bgColor = b.dataset.bgswatch; syncUI(); updateAll(); pushHistory(); }));

  bindColor('fgColorPicker', 'fgColorHex', v => state.fgColor = v);
  bindColor('gradColor1', 'gradColor1Hex', v => state.gradColor1 = v);
  bindColor('gradColor2', 'gradColor2Hex', v => state.gradColor2 = v);
  bindColor('gradColorMid', 'gradColorMidHex', v => state.gradColorMid = v);
  bindColor('bgColorPicker', 'bgColorHex', v => state.bgColor = v);
  bindColor('eyeOuterColor', 'eyeOuterHex', v => state.eyeOuterColor = v);
  bindColor('eyeInnerColor', 'eyeInnerHex', v => state.eyeInnerColor = v);
  bindColor('frameColor', 'frameColorHex', v => state.frameColor = v);

  bind('gradType', el => { state.gradType = el.value; syncUI(); }, 'change');
  bind('gradAngle', el => { state.gradAngle = parseInt(el.value, 10); document.getElementById('gradAngleVal').textContent = `${state.gradAngle}\u00B0`; });
  bind('gradUseMid', el => { state.gradUseMid = el.checked; syncUI(); }, 'change');
  bind('customEyeColors', el => { state.customEyeColors = el.checked; syncUI(); }, 'change');
  bind('bgTransparent', el => state.bgTransparent = el.checked, 'change');
  bind('bgImageOpacity', el => { state.bgImageOpacity = parseInt(el.value, 10); document.getElementById('bgImageOpacityVal').textContent = `${state.bgImageOpacity}%`; });

  function wireImg(inId, dzId, cb) {
    const inp = document.getElementById(inId), dz = document.getElementById(dzId);
    const load = f => {
      if (!f || !f.type.startsWith('image/')) return;
      const r = new FileReader();
      r.onload = () => { const img = new Image(); img.onload = () => cb(r.result, img); img.src = r.result; };
      r.readAsDataURL(f);
    };
    inp.addEventListener('change', e => load(e.target.files && e.target.files[0]));
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('drop-active'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('drop-active'));
    dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('drop-active'); load(e.dataTransfer.files && e.dataTransfer.files[0]); });
  }
  wireImg('bgImageInput', 'bgDropZone', (url, img) => { state.bgImageDataUrl = url; loadedBgImage = img; syncUI(); updateAll(); pushHistory(); });
  document.getElementById('btnClearBgImage').addEventListener('click', () => { state.bgImageDataUrl = null; loadedBgImage = null; document.getElementById('bgImageInput').value = ''; syncUI(); updateAll(); pushHistory(); });

  // --- Wire Logo & Frame Inputs ---
  document.querySelectorAll('.ov-mode-btn').forEach(b => b.addEventListener('click', () => { state.overlayMode = b.dataset.ovmode; if (EQR.hasActiveOverlay(state)) autoUpgradeEcc(); syncUI(); updateAll(); pushHistory(); }));
  wireImg('logoImageInput', 'logoDropZone', (url, img) => {
    state.logoDataUrl = url; state.overlayMode = 'image'; loadedLogoImage = img;
    autoUpgradeEcc();
    renderExtractedSwatches(EQR.extractBrandColors(img));
    syncUI(); updateAll(); pushHistory();
    showToast('Logo loaded & brand colors extracted');
  });
  document.getElementById('btnClearLogo').addEventListener('click', () => {
    state.logoDataUrl = null; loadedLogoImage = null; document.getElementById('logoImageInput').value = '';
    document.getElementById('extractedPaletteBox').classList.add('hidden');
    syncUI(); updateAll(); pushHistory();
  });
  document.getElementById('btnApplyExtracted').addEventListener('click', () => {
    if (!extractedPalette.length) return;
    // Sort darkest first so foreground contrast stays strong against light background
    const sorted = [...extractedPalette].sort((a, b) => EQR.relLum(a) - EQR.relLum(b));
    const c1 = sorted[0], c2 = sorted[1] || c1;
    state.fgMode = sorted.length >= 2 && EQR.contrastRatio(c2, '#ffffff').ratio >= 3.2 ? 'gradient' : 'solid';
    state.fgColor = c1; state.gradColor1 = c1; state.gradColor2 = c2; state.frameColor = c1;
    state.customEyeColors = true; state.eyeOuterColor = c1; state.eyeInnerColor = c2;
    syncUI(); updateAll(); pushHistory(); showToast('Applied extracted brand palette');
  });

  bind('iconColor', el => state.iconColor = el.value);
  bind('iconBgColor', el => state.iconBgColor = el.value);
  bind('badgeText', el => state.badgeText = el.value);
  bind('badgeTextColor', el => state.badgeTextColor = el.value);
  bind('badgeBgColor', el => state.badgeBgColor = el.value);
  bind('badgeFontSize', el => { state.badgeFontSize = parseInt(el.value, 10); document.getElementById('badgeFontSizeVal').textContent = `${state.badgeFontSize}%`; });
  bind('logoShape', el => state.logoShape = el.value, 'change');
  bind('logoSize', el => { state.logoSize = parseInt(el.value, 10); document.getElementById('logoSizeVal').textContent = `${state.logoSize}%`; });
  bind('logoPadding', el => { state.logoPadding = parseInt(el.value, 10); document.getElementById('logoPaddingVal').textContent = `${state.logoPadding}px`; });
  bind('logoBackingPlate', el => { state.logoBackingPlate = el.checked; syncUI(); }, 'change');
  bind('logoBackingColor', el => state.logoBackingColor = el.value);

  document.querySelectorAll('.frame-btn').forEach(b => b.addEventListener('click', () => {
    const next = b.dataset.val; state.frameStyle = next;
    if (!frameTextManuallyEdited) state.frameTextColor = ['border', 'card', 'brackets', 'badge'].includes(next) ? '#0b1220' : '#ffffff';
    if (next === 'bubble' && !state.frameTopText) state.frameTopText = 'SCAN ME';
    syncUI(); updateAll(); pushHistory();
  }));
  document.querySelectorAll('.cta-chip').forEach(b => b.addEventListener('click', () => {
    state.frameBottomText = b.dataset.cta;
    if (state.frameStyle === 'none') { state.frameStyle = 'banner'; state.frameTextColor = '#ffffff'; }
    syncUI(); updateAll(); pushHistory();
  }));
  bind('frameWidth', el => { state.frameWidth = parseInt(el.value, 10); document.getElementById('frameWidthVal').textContent = `${state.frameWidth}px`; });
  bind('frameTopText', el => state.frameTopText = el.value);
  bind('frameBottomText', el => state.frameBottomText = el.value);
  bind('frameFont', el => state.frameFont = el.value, 'change');
  bind('frameFontSize', el => { state.frameFontSize = parseInt(el.value, 10); document.getElementById('frameFontSizeVal').textContent = state.frameFontSize; });
  bind('frameTextColor', el => { frameTextManuallyEdited = true; state.frameTextColor = el.value; });
  bind('frameBold', el => state.frameBold = el.checked, 'change');

  // --- Wire Verify & Engineering Controls ---
  document.querySelectorAll('.ec-btn').forEach(b => b.addEventListener('click', () => { state.ecLevel = b.dataset.ec; syncUI(); updateAll(); pushHistory(); }));
  bind('quietZone', el => { state.quietZone = parseInt(el.value, 10); document.getElementById('quietZoneVal').textContent = `${state.quietZone} mod`; });
  bind('minVersion', el => state.minVersion = parseInt(el.value, 10), 'change');
  bind('printSizeMm', el => { state.printSizeMm = parseInt(el.value, 10); document.getElementById('printSizeReadout').textContent = `${state.printSizeMm} mm (${(state.printSizeMm / 25.4).toFixed(2)} in)`; });
  document.querySelectorAll('.mm-chip').forEach(b => b.addEventListener('click', () => { state.printSizeMm = parseInt(b.dataset.mm, 10); syncUI(); updateAll(); pushHistory(); }));
  bind('policyGuardrail', el => { state.policyGuardrail = el.checked; syncUI(); showToast(el.checked ? 'Print Policy Locked (ECC \u2265 Q, QZ \u2265 4)' : 'Print Policy Unlocked'); }, 'change');

  document.getElementById('btnRunStressLab').addEventListener('click', runStressLab);
  document.getElementById('headerCompliancePill').addEventListener('click', () => openPane('verify'));
  document.getElementById('dockVerifyBtn').addEventListener('click', () => openPane('verify'));
  document.getElementById('btnAutoOptimize').addEventListener('click', () => {
    state.fgMode = 'solid'; state.fgColor = '#000000'; state.bgTransparent = false; state.bgColor = '#ffffff';
    state.customEyeColors = false; state.quietZone = 4; state.ecLevel = 'H';
    if (EQR.hasActiveOverlay(state) && state.logoSize > 22) state.logoSize = 20;
    syncUI(); updateAll(); pushHistory();
    setTimeout(runStressLab, 150);
    showToast('Auto-optimized for 100% ISO scannability');
  });

  // --- Wire Export Options ---
  bind('pressColorSpace', el => state.pressColorSpace = el.value, 'change');
  bind('pngDpi', el => state.pngDpi = parseInt(el.value, 10), 'change');
  bind('pdfBleedMarks', el => state.pdfBleedMarks = el.checked, 'change');

  // --- Wire Stage Tools ---
  document.querySelectorAll('.mockup-btn').forEach(b => b.addEventListener('click', () => { currentMockup = b.dataset.mockup; syncUI(); renderMockups(); renderGuides(); renderCompareBaseline(); }));
  document.querySelectorAll('.backdrop-btn').forEach(b => b.addEventListener('click', () => {
    document.getElementById('studioStageCard').className = `rounded-2xl p-6 sm:p-8 shadow-xl border border-slate-300/60 transition-all relative flex items-center justify-center ${b.dataset.backdrop}`;
  }));
  document.getElementById('btnToggleGuides').addEventListener('click', e => { showGuides = !showGuides; e.currentTarget.dataset.active = showGuides ? 'true' : 'false'; renderGuides(); });
  document.getElementById('btnToggleCompare').addEventListener('click', e => { showCompare = !showCompare; e.currentTarget.dataset.active = showCompare ? 'true' : 'false'; renderCompareBaseline(); });
  document.getElementById('compareRange').addEventListener('input', e => {
    const pct = parseInt(e.target.value, 10);
    document.getElementById('compareOverlay').style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    document.getElementById('compareDivider').style.left = `${pct}%`;
  });
  document.getElementById('btnZoomIn').addEventListener('click', () => { zoomLevel = Math.min(2, +(zoomLevel + 0.15).toFixed(2)); document.getElementById('zoomWrap').style.transform = `scale(${zoomLevel})`; document.getElementById('zoomLabel').textContent = `${Math.round(zoomLevel * 100)}%`; });
  document.getElementById('btnZoomOut').addEventListener('click', () => { zoomLevel = Math.max(0.55, +(zoomLevel - 0.15).toFixed(2)); document.getElementById('zoomWrap').style.transform = `scale(${zoomLevel})`; document.getElementById('zoomLabel').textContent = `${Math.round(zoomLevel * 100)}%`; });

  document.getElementById('btnToggleUiTheme').addEventListener('click', () => {
    const next = document.body.dataset.uiTheme === 'dark' ? 'light' : 'dark';
    document.body.dataset.uiTheme = next;
    showToast(next === 'dark' ? 'Dark Studio Mode' : 'Light Studio Mode');
  });

  function restoreJson(j) { isRestoring = true; applyPreset(JSON.parse(j)); lastCommittedJson = j; isRestoring = false; updateUndoRedo(); }
  document.getElementById('btnUndo').addEventListener('click', () => { if (!undoStack.length) return; redoStack.push(JSON.stringify(state)); restoreJson(undoStack.pop()); });
  document.getElementById('btnRedo').addEventListener('click', () => { if (!redoStack.length) return; undoStack.push(JSON.stringify(state)); restoreJson(redoStack.pop()); });
  document.getElementById('btnResetAll').addEventListener('click', () => {
    state = cloneState(EQR.DEFAULT_STATE); frameTextManuallyEdited = false; loadedBgImage = null; loadedLogoImage = null;
    document.getElementById('autoEccNotice').classList.add('hidden');
    document.getElementById('extractedPaletteBox').classList.add('hidden');
    syncUI(); updateAll(); pushHistory(); showToast('Workspace reset');
  });

  // --- Export Actions ---
  const safeName = () => (document.getElementById('exportFilename').value || 'qrcode').trim().replace(/[^a-zA-Z0-9_-]+/g, '_') || 'qrcode';
  function dl(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a); }
  function checkPolicy() { if (state.policyGuardrail && lastDiag.score < 80) showToast('Policy warning: Readiness < 80 \u2014 check Verify'); }

  async function exportRaster(mime, ext) {
    if (!currentQR) return;
    checkPolicy();
    const res = parseInt(document.getElementById('exportRes').value, 10);
    const off = document.createElement('canvas');
    EQR.renderToCanvas(off, (mime === 'image/jpeg' && state.bgTransparent) ? { ...state, bgTransparent: false, bgColor: '#ffffff' } : state, currentQR, res, getAssets());
    const name = `${safeName()}-${res}px-${state.pngDpi}dpi.${ext}`;
    if (mime === 'image/png') {
      const blob = await new Promise(r => off.toBlob(r, 'image/png'));
      const bytes = EQR.injectPngDpi(new Uint8Array(await blob.arrayBuffer()), state.pngDpi);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
      dl(url, name); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
      dl(off.toDataURL(mime, 0.96), name);
    }
    recordSnapshot(); showToast(`Downloaded ${name}`);
  }
  function dlSvg() {
    if (!currentQR) return; checkPolicy();
    const url = URL.createObjectURL(new Blob([EQR.generateSVG(state, currentQR)], { type: 'image/svg+xml;charset=utf-8' }));
    const name = `${safeName()}.svg`; dl(url, name); setTimeout(() => URL.revokeObjectURL(url), 1000);
    recordSnapshot(); showToast(`Downloaded ${name}`);
  }
  function dlPdf() {
    if (!currentQR) return; checkPolicy();
    const url = URL.createObjectURL(EQR.generatePrintPdfBlob(state, currentQR, getAssets()));
    const name = `${safeName()}-${state.printSizeMm}mm-${state.pressColorSpace}.pdf`;
    dl(url, name); setTimeout(() => URL.revokeObjectURL(url), 1500);
    recordSnapshot(); showToast(`Downloaded ${name}`);
  }
  function dlEps() {
    if (!currentQR) return; checkPolicy();
    const url = URL.createObjectURL(EQR.generateEpsBlob(state, currentQR));
    const name = `${safeName()}-${state.pressColorSpace}.eps`;
    dl(url, name); setTimeout(() => URL.revokeObjectURL(url), 1500);
    recordSnapshot(); showToast(`Downloaded ${name}`);
  }
  function dlProof() {
    if (!currentQR) return;
    const url = URL.createObjectURL(EQR.generateProofPdfBlob(state, currentQR, currentPayloadStr, lastDiag, getAssets()));
    const name = `${safeName()}-approval-proof.pdf`;
    dl(url, name); setTimeout(() => URL.revokeObjectURL(url), 1500);
    recordSnapshot(); showToast(`Downloaded ${name}`);
  }
  async function copyPng() {
    if (!currentQR) return;
    const off = document.createElement('canvas'); EQR.renderToCanvas(off, state, currentQR, 1024, getAssets());
    try { const blob = await new Promise(r => off.toBlob(r, 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); showToast('PNG copied to clipboard'); } catch { showToast('Clipboard unavailable'); }
  }

  document.getElementById('btnDlPng').addEventListener('click', () => exportRaster('image/png', 'png'));
  document.getElementById('btnDlJpeg').addEventListener('click', () => exportRaster('image/jpeg', 'jpg'));
  document.getElementById('btnDlWebp').addEventListener('click', () => exportRaster('image/webp', 'webp'));
  document.getElementById('btnDlSvg').addEventListener('click', dlSvg);
  document.getElementById('btnDlPdf').addEventListener('click', dlPdf);
  document.getElementById('btnDlEps').addEventListener('click', dlEps);
  document.getElementById('btnDlProofPdf').addEventListener('click', dlProof);
  document.getElementById('btnCopyImg').addEventListener('click', copyPng);
  document.getElementById('btnCopySvg').addEventListener('click', async () => { try { await navigator.clipboard.writeText(EQR.generateSVG(state, currentQR)); showToast('SVG markup copied'); } catch {} });

  document.getElementById('btnQuickPng').addEventListener('click', () => exportRaster('image/png', 'png'));
  document.getElementById('btnQuickSvg').addEventListener('click', dlSvg);
  document.getElementById('btnQuickPdf').addEventListener('click', dlPdf);
  document.getElementById('btnQuickEps').addEventListener('click', dlEps);
  document.getElementById('btnQuickCopy').addEventListener('click', copyPng);

  document.getElementById('btnCopyReact').addEventListener('click', async () => {
    const svg = EQR.generateSVG(state, currentQR).replace(/class=/g, 'className=');
    try { await navigator.clipboard.writeText(`export function BrandQRCode() {\n  return (\n    <div className="inline-block">${svg}</div>\n  );\n}\n`); showToast('Copied React TSX component'); } catch {}
  });
  document.getElementById('btnCopyHtmlImg').addEventListener('click', async () => {
    const off = document.createElement('canvas'); EQR.renderToCanvas(off, state, currentQR, 512, getAssets());
    try { await navigator.clipboard.writeText(`<img src="${off.toDataURL('image/png')}" alt="QR Code" width="256" height="256" />`); showToast('Copied HTML <img> Base64'); } catch {}
  });
  document.getElementById('btnCopyCssBg').addEventListener('click', async () => {
    const b64 = btoa(unescape(encodeURIComponent(EQR.generateSVG(state, currentQR))));
    try { await navigator.clipboard.writeText(`background-image: url("data:image/svg+xml;base64,${b64}");\nbackground-size: contain;\nbackground-repeat: no-repeat;`); showToast('Copied CSS background-image'); } catch {}
  });

  function printItems(items, cols, cap, crop) {
    const sheet = document.getElementById('printSheet');
    sheet.innerHTML = ''; sheet.className = `hidden sheet-${cols}`;
    items.forEach(it => {
      const d = document.createElement('div'); d.className = crop ? 'print-cell with-crop' : 'print-cell';
      const im = document.createElement('img'); im.src = it.dataUrl; d.appendChild(im);
      if (cap && it.caption) { const c = document.createElement('div'); c.className = 'print-cell-caption'; c.textContent = it.caption; d.appendChild(c); }
      sheet.appendChild(d);
    });
    window.print();
  }
  document.getElementById('btnPrint').addEventListener('click', () => {
    if (!currentQR) return;
    const map = { '1x1': [1, 1], '2x2': [4, 2], '3x4': [12, 3], '4x6': [24, 4] };
    const [n, cols] = map[document.getElementById('printLayout').value] || [1, 1];
    const off = document.createElement('canvas'); EQR.renderToCanvas(off, state, currentQR, 1024, getAssets());
    const url = off.toDataURL('image/png');
    printItems(Array.from({ length: n }, () => ({ dataUrl: url, caption: currentPayloadStr })), cols, document.getElementById('printShowCaption').checked, document.getElementById('printShowCrop').checked);
  });

  // --- Library, Brand Kits & History ---
  function applyPreset(parsed) {
    const base = cloneState(EQR.DEFAULT_STATE);
    state = {
      ...base, ...parsed,
      payloads: {
        ...base.payloads, ...(parsed.payloads || {}),
        utm: { ...base.payloads.utm, ...(parsed.payloads?.utm || {}) },
        gs1: { ...base.payloads.gs1, ...(parsed.payloads?.gs1 || {}) },
        epc: { ...base.payloads.epc, ...(parsed.payloads?.epc || {}) },
        mecard: { ...base.payloads.mecard, ...(parsed.payloads?.mecard || {}) },
        upi: { ...base.payloads.upi, ...(parsed.payloads?.upi || {}) }
      }
    };
    loadedBgImage = null; loadedLogoImage = null;
    if (state.bgImageDataUrl) { const i = new Image(); i.onload = () => { loadedBgImage = i; updateAll(); }; i.src = state.bgImageDataUrl; }
    if (state.logoDataUrl) { const i = new Image(); i.onload = () => { loadedLogoImage = i; updateAll(); }; i.src = state.logoDataUrl; }
    syncUI(); updateAll();
  }
  document.querySelectorAll('.kit-btn').forEach(b => b.addEventListener('click', () => {
    Object.assign(state, cloneState(EQR.ENTERPRISE_KITS[b.dataset.kit]));
    syncUI(); updateAll(); pushHistory(); showToast(`Loaded "${b.querySelector('div').textContent}" Kit`);
  }));

  const loadTemplates = () => { try { return JSON.parse(localStorage.getItem(EQR.STORAGE_TEMPLATES_KEY) || '{}'); } catch { return {}; } };
  function renderSavedTemplatesList() {
    const wrap = document.getElementById('savedTemplatesList');
    const map = loadTemplates(), names = Object.keys(map);
    if (!names.length) { wrap.innerHTML = '<p class="text-[11px] text-muted">No saved templates yet.</p>'; return; }
    wrap.innerHTML = '';
    names.forEach(name => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-ui surface-well text-xs';
      row.innerHTML = `<span class="font-medium truncate">${escXml(name)}</span>`;
      const act = document.createElement('div'); act.className = 'flex gap-1.5 shrink-0';
      const lb = document.createElement('button'); lb.type = 'button'; lb.className = 'opt-card px-2 py-0.5 rounded text-[10px] font-semibold'; lb.textContent = 'Load';
      lb.addEventListener('click', () => { applyPreset(map[name]); pushHistory(); showToast(`Loaded ${name}`); });
      const db = document.createElement('button'); db.type = 'button'; db.className = 'text-[10px] text-red-600 px-1'; db.textContent = 'Del';
      db.addEventListener('click', () => { const m = loadTemplates(); delete m[name]; localStorage.setItem(EQR.STORAGE_TEMPLATES_KEY, JSON.stringify(m)); renderSavedTemplatesList(); });
      act.append(lb, db); row.append(act); wrap.append(row);
    });
  }
  document.getElementById('btnSaveLocal').addEventListener('click', () => {
    const inp = document.getElementById('presetNameInput');
    const name = inp.value.trim() || `Template ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    try { const m = loadTemplates(); m[name] = cloneState(state); localStorage.setItem(EQR.STORAGE_TEMPLATES_KEY, JSON.stringify(m)); inp.value = ''; renderSavedTemplatesList(); showToast(`Saved "${name}"`); } catch { showToast('Storage full'); }
  });
  document.getElementById('btnExportJson').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    dl(url, `${safeName()}-config.json`); setTimeout(() => URL.revokeObjectURL(url), 1000); showToast('Config JSON exported');
  });
  document.getElementById('inputImportJson').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { applyPreset(JSON.parse(r.result)); pushHistory(); showToast('Config imported'); } catch { showToast('Invalid JSON'); } e.target.value = ''; };
    r.readAsText(f);
  });

  function recordSnapshot() {
    if (!currentQR) return;
    try {
      const tc = document.createElement('canvas'); EQR.renderToCanvas(tc, state, currentQR, 128, getAssets());
      const light = cloneState(state);
      if ((light.logoDataUrl || '').length > 35000) light.logoDataUrl = null;
      if ((light.bgImageDataUrl || '').length > 35000) light.bgImageDataUrl = null;
      let list = JSON.parse(localStorage.getItem(EQR.STORAGE_HISTORY_KEY) || '[]');
      list.unshift({ label: String(state.projectTitle || currentPayloadStr).trim(), thumb: tc.toDataURL('image/png'), state: light });
      localStorage.setItem(EQR.STORAGE_HISTORY_KEY, JSON.stringify(list.slice(0, 6)));
      renderHistoryGrid();
    } catch {}
  }
  function renderHistoryGrid() {
    const grid = document.getElementById('recentHistoryGrid');
    let list = []; try { list = JSON.parse(localStorage.getItem(EQR.STORAGE_HISTORY_KEY) || '[]'); } catch {}
    if (!list.length) { grid.innerHTML = '<p class="col-span-3 text-[11px] text-muted">Exports will appear here for quick recall.</p>'; return; }
    grid.innerHTML = '';
    list.forEach(it => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt-card p-1.5 rounded-lg flex flex-col items-center gap-1';
      b.innerHTML = `<img src="${it.thumb}" class="w-14 h-14 object-contain bg-white rounded border border-slate-200" alt=""/><span class="text-[9.5px] font-mono-tech truncate w-full">${escXml(it.label)}</span>`;
      b.addEventListener('click', () => { applyPreset(it.state); pushHistory(); showToast('Restored snapshot'); });
      grid.appendChild(b);
    });
  }
  document.getElementById('btnClearHistory').addEventListener('click', () => { localStorage.removeItem(EQR.STORAGE_HISTORY_KEY); renderHistoryGrid(); });

  // --- Command Palette (Ctrl+K) ---
  const cmdModal = document.getElementById('cmdModal');
  const cmdInput = document.getElementById('cmdInput');
  const COMMANDS = [
    { name: '1. Content & Payload', cat: 'Flow', run: () => openPane('content') },
    { name: '2. Design & Colors', cat: 'Flow', run: () => openPane('design') },
    { name: '3. Logo & Frame', cat: 'Flow', run: () => openPane('brand') },
    { name: '4. Verify & Print Sizing (Stress Lab)', cat: 'Flow', run: () => { openPane('verify'); runStressLab(); } },
    { name: '5. Export & Pre-Press (CMYK / DPI)', cat: 'Flow', run: () => openPane('export') },
    { name: 'Open Brand Kits & Library', cat: 'Library', run: () => openPane('library') },
    { name: 'Download Vector SVG', cat: 'Export', run: dlSvg },
    { name: 'Download Print PDF (CMYK/RGB)', cat: 'Export', run: dlPdf },
    { name: 'Download Vector EPS (Illustrator)', cat: 'Export', run: dlEps },
    { name: 'Download Client Proof Sheet PDF', cat: 'Export', run: dlProof },
    { name: 'Download DPI-Tagged PNG', cat: 'Export', run: () => exportRaster('image/png', 'png') },
    { name: 'Open Batch / Serial / Mail-Merge Studio', cat: 'Batch', run: () => { batchModal.classList.remove('hidden'); updateBatchUi(); } },
    { name: 'Open Live Camera / Decode QR', cat: 'Tools', run: () => decodeModal.classList.remove('hidden') },
    { name: 'Toggle Dark / Light Studio Theme', cat: 'UI', run: () => document.getElementById('btnToggleUiTheme').click() },
    { name: 'Toggle Quiet Zone / Cutout Guides', cat: 'Stage', run: () => document.getElementById('btnToggleGuides').click() },
    { name: 'Toggle Plain vs Design Split Compare', cat: 'Stage', run: () => document.getElementById('btnToggleCompare').click() },
    { name: 'Auto-Optimize for 100% Scannability', cat: 'Fix', run: () => document.getElementById('btnAutoOptimize').click() }
  ];
  function renderCmdList(q = '') {
    const list = document.getElementById('cmdList');
    const filtered = COMMANDS.filter(c => (c.name + ' ' + c.cat).toLowerCase().includes(q.toLowerCase()));
    list.innerHTML = '';
    filtered.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'w-full px-3 py-2 rounded-lg text-left text-xs flex items-center justify-between hover:bg-blue-600 hover:text-white transition-colors';
      b.innerHTML = `<span class="font-medium">${c.name}</span><span class="font-mono-tech text-[10px] opacity-65">${c.cat}</span>`;
      b.addEventListener('click', () => { cmdModal.classList.add('hidden'); c.run(); });
      list.appendChild(b);
    });
  }
  document.getElementById('btnOpenCmd').addEventListener('click', () => { cmdModal.classList.remove('hidden'); cmdInput.value = ''; renderCmdList(); cmdInput.focus(); });
  cmdInput.addEventListener('input', () => renderCmdList(cmdInput.value));
  cmdModal.addEventListener('click', e => { if (e.target === cmdModal) cmdModal.classList.add('hidden'); });

  // --- Decode Image & Live Camera Scanner ---
  const decodeModal = document.getElementById('decodeModal');
  const camVideo = document.getElementById('cameraVideo');
  let pendingDecoded = '';
  function stopCam() {
    cancelAnimationFrame(cameraRaf);
    if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
    camVideo.classList.add('hidden');
    document.getElementById('btnStopCamera').classList.add('hidden');
    document.getElementById('btnStartCamera').classList.remove('hidden');
  }
  function showDecoded(txt) {
    pendingDecoded = txt;
    document.getElementById('decodeDetectedType').textContent = EQR.detectPayloadSchema(txt);
    document.getElementById('decodePayloadText').textContent = txt;
    document.getElementById('decodeResultBox').classList.remove('hidden');
  }
  document.getElementById('btnOpenDecode').addEventListener('click', () => decodeModal.classList.remove('hidden'));
  document.getElementById('btnCloseDecode').addEventListener('click', () => { stopCam(); decodeModal.classList.add('hidden'); });
  document.getElementById('btnStartCamera').addEventListener('click', async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { showToast('Camera unavailable'); return; }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      camVideo.srcObject = cameraStream; camVideo.classList.remove('hidden');
      document.getElementById('btnStartCamera').classList.add('hidden');
      document.getElementById('btnStopCamera').classList.remove('hidden');
      const scan = () => {
        if (!cameraStream) return;
        if (camVideo.readyState === camVideo.HAVE_ENOUGH_DATA) {
          const c = document.createElement('canvas'); c.width = camVideo.videoWidth; c.height = camVideo.videoHeight;
          c.getContext('2d').drawImage(camVideo, 0, 0);
          const res = EQR.decodeCanvasOptical(c, 640);
          if (res && res.decoded) { stopCam(); showDecoded(res.decoded); showToast('QR scanned from camera!'); return; }
        }
        cameraRaf = requestAnimationFrame(scan);
      };
      cameraRaf = requestAnimationFrame(scan);
    } catch { showToast('Camera permission denied'); }
  });
  document.getElementById('btnStopCamera').addEventListener('click', stopCam);
  document.getElementById('decodeFileInput').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = Math.min(1200, img.width); c.height = Math.round(img.height * (c.width / img.width));
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
        const res = EQR.decodeCanvasOptical(c, c.width);
        if (res && res.decoded) showDecoded(res.decoded); else showToast('No QR code detected');
      };
      img.src = r.result;
    };
    r.readAsDataURL(f);
  });
  document.getElementById('btnApplyDecoded').addEventListener('click', () => {
    if (!pendingDecoded) return;
    if (/^https?:\/\//i.test(pendingDecoded)) { state.payloadType = 'url'; state.payloads.url = pendingDecoded; }
    else { state.payloadType = 'text'; state.payloads.text = pendingDecoded; }
    stopCam(); decodeModal.classList.add('hidden'); openPane('content'); syncUI(); updateAll(); pushHistory(); showToast('Loaded decoded payload');
  });

  // --- Batch, Serial & Mail-Merge Studio ---
  function parseBatchItems() {
    const lines = document.getElementById('batchInput').value.split(/\r?\n/).filter(l => l.trim());
    const skipHdr = document.getElementById('batchHasHeader').checked;
    const items = [];
    lines.forEach((line, idx) => {
      if (skipHdr && idx === 0) return;
      const cols = EQR.parseCsvRow(line.trim());
      const defName = `qr-${String(items.length + 1).padStart(3, '0')}`;
      if (line.trim().startsWith('http://') || line.trim().startsWith('https://')) {
        items.push({ name: defName, payload: cols[0], label: cols[1] || '' });
      } else if (cols.length >= 2 && cols[0] && cols[1]) {
        items.push({ name: cols[0].replace(/[^a-zA-Z0-9_-]+/g, '_') || defName, payload: cols[1], label: cols[2] || '' });
      } else {
        items.push({ name: defName, payload: line.trim(), label: '' });
      }
    });
    return items;
  }

  function updateBatchUi() {
    const items = parseBatchItems();
    document.getElementById('batchCountBadge').textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;
    const strip = document.getElementById('batchPreviewStrip');
    const grid = document.getElementById('batchPreviewGrid');
    if (!items.length || !currentQR) { strip.classList.add('hidden'); return; }
    strip.classList.remove('hidden');
    grid.innerHTML = '';
    const off = document.createElement('canvas');
    items.slice(0, 4).forEach(it => {
      try {
        const st = it.label ? { ...state, frameStyle: state.frameStyle === 'none' ? 'banner' : state.frameStyle, frameBottomText: it.label } : state;
        const qr = EQR.computeQR(it.payload, st.ecLevel, st.minVersion);
        EQR.renderToCanvas(off, st, qr, 220, getAssets());
        const cell = document.createElement('div');
        cell.className = 'p-1.5 rounded border border-ui surface-well text-center';
        cell.innerHTML = `<img src="${off.toDataURL('image/png')}" class="w-full h-16 object-contain bg-white rounded"/><div class="text-[9px] font-mono-tech truncate mt-1">${escXml(it.name)}</div>`;
        grid.appendChild(cell);
      } catch {}
    });
  }

  const batchModal = document.getElementById('batchModal');
  const switchBatchTab = tab => {
    document.getElementById('batchTabList').classList.toggle('hidden', tab !== 'list');
    document.getElementById('batchTabSerial').classList.toggle('hidden', tab !== 'serial');
    document.getElementById('batchTabMerge').classList.toggle('hidden', tab !== 'merge');
    document.querySelectorAll('.batch-tab-btn').forEach(b => b.className = b.dataset.btab === tab ? 'batch-tab-btn pb-2 font-semibold border-b-2 border-blue-600 text-blue-600' : 'batch-tab-btn pb-2 font-medium border-b-2 border-transparent text-muted');
  };
  document.querySelectorAll('.batch-tab-btn').forEach(b => b.addEventListener('click', () => switchBatchTab(b.dataset.btab)));
  document.getElementById('btnOpenBatch').addEventListener('click', () => { batchModal.classList.remove('hidden'); updateBatchUi(); });
  document.getElementById('btnCloseBatch').addEventListener('click', () => batchModal.classList.add('hidden'));
  document.getElementById('btnCancelBatch').addEventListener('click', () => batchModal.classList.add('hidden'));
  document.getElementById('batchInput').addEventListener('input', updateBatchUi);
  document.getElementById('batchHasHeader').addEventListener('change', updateBatchUi);
  document.getElementById('batchCsvInput').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => { document.getElementById('batchInput').value = r.result; updateBatchUi(); showToast(`Imported ${f.name}`); e.target.value = ''; }; r.readAsText(f);
  });
  document.getElementById('btnPopulateSerial').addEventListener('click', () => {
    const pfx = document.getElementById('serialPrefix').value || '';
    const lfx = document.getElementById('serialLabelPrefix').value || 'TAG-';
    const start = parseInt(document.getElementById('serialStart').value, 10) || 1;
    const cnt = Math.max(1, Math.min(500, parseInt(document.getElementById('serialCount').value, 10) || 10));
    const pad = Math.max(1, Math.min(8, parseInt(document.getElementById('serialPad').value, 10) || 4));
    const rows = [];
    for (let i = 0; i < cnt; i++) { const tag = `${lfx}${String(start + i).padStart(pad, '0')}`; rows.push(`${tag},${pfx}${tag},${tag}`); }
    document.getElementById('batchInput').value = rows.join('\n');
    switchBatchTab('list'); updateBatchUi(); showToast(`Generated ${cnt} serial items`);
  });
  document.getElementById('btnApplyMerge').addEventListener('click', () => {
    const tpl = document.getElementById('mergeTemplate').value;
    const lblTpl = document.getElementById('mergeLabelTemplate').value;
    const rawLines = document.getElementById('mergeCsvData').value.split(/\r?\n/).filter(l => l.trim());
    if (rawLines.length < 2) { showToast('Add header row + at least 1 data row'); return; }
    const hdrs = EQR.parseCsvRow(rawLines[0]);
    const out = [];
    for (let i = 1; i < rawLines.length; i++) {
      const cols = EQR.parseCsvRow(rawLines[i]);
      const sub = str => str.replace(/\{\{([^}]+)\}\}/g, (_, k) => {
        const idx = hdrs.indexOf(k.trim());
        if (idx >= 0) return cols[idx] || '';
        const cNum = /^col(\d+)$/i.exec(k.trim());
        return cNum ? (cols[parseInt(cNum[1], 10) - 1] || '') : '';
      });
      out.push(`${(cols[0] || `row-${i}`).replace(/[^a-zA-Z0-9_-]+/g, '_')},"${sub(tpl).replace(/"/g, '""')}","${sub(lblTpl).replace(/"/g, '""')}"`);
    }
    document.getElementById('batchInput').value = out.join('\n');
    switchBatchTab('list'); updateBatchUi(); showToast(`Merged ${out.length} rows`);
  });

  document.getElementById('btnBatchExport').addEventListener('click', async () => {
    const items = parseBatchItems();
    if (!items.length) { showToast('No batch items to generate'); return; }
    const fmt = document.getElementById('batchFormat').value;
    const verify = document.getElementById('batchVerifyEach').checked;
    const res = parseInt(document.getElementById('exportRes').value, 10);
    const enc = new TextEncoder(), off = document.createElement('canvas');
    const pw = document.getElementById('batchProgressWrap'), pb = document.getElementById('batchProgressBar'), pp = document.getElementById('batchProgressPct'), pl = document.getElementById('batchProgressLabel');
    pw.classList.remove('hidden');

    if (fmt === 'pdf') {
      const pages = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const st = it.label ? { ...state, frameStyle: state.frameStyle === 'none' ? 'banner' : state.frameStyle, frameBottomText: it.label } : state;
        try {
          const qr = EQR.computeQR(it.payload, st.ecLevel, st.minVersion);
          EQR.renderToCanvas(off, st.bgTransparent ? { ...st, bgTransparent: false, bgColor: '#ffffff' } : st, qr, 1000, getAssets());
          const bytes = EQR.canvasToJpegBytes(off, 0.94);
          const dW = 240, dH = dW * (off.height / off.width);
          const stream = `q ${dW.toFixed(1)} 0 0 ${dH.toFixed(1)} ${((400 - dW) / 2).toFixed(1)} ${((460 - dH) / 2 + 20).toFixed(1)} cm /Im1 Do Q\nBT /F3 10 Tf 0.1 0.15 0.22 rg 1 0 0 1 32 32 Tm (${escPdf(it.name + '  |  ' + it.payload.slice(0, 48))}) Tj ET`;
          pages.push({ w: 400, h: 460, stream, img: { width: off.width, height: off.height, bytes } });
        } catch {}
        if (i % 3 === 0 || i === items.length - 1) {
          const pct = Math.round(((i + 1) / items.length) * 100);
          pb.style.width = `${pct}%`; pp.textContent = `${pct}%`; pl.textContent = `Building PDF page ${i + 1}/${items.length}`;
          await new Promise(r => setTimeout(r, 0));
        }
      }
      const url = URL.createObjectURL(EQR.buildPdfDoc(pages));
      dl(url, `qr-booklet-${pages.length}-pages.pdf`); setTimeout(() => URL.revokeObjectURL(url), 1500);
      setTimeout(() => pw.classList.add('hidden'), 900);
      showToast(`Downloaded ${pages.length}-page PDF booklet`);
      return;
    }

    const zipFiles = [], manifest = ['filename,payload,label,version,ecc,optical_status'], used = new Set();
    const q = s => `"${String(s || '').replace(/"/g, '""')}"`;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      let fn = it.name, sfx = 2; while (used.has(fn)) fn = `${it.name}_${sfx++}`; used.add(fn);
      const st = it.label ? { ...state, frameStyle: state.frameStyle === 'none' ? 'banner' : state.frameStyle, frameBottomText: it.label } : state;
      try {
        const qr = EQR.computeQR(it.payload, st.ecLevel, st.minVersion);
        let ost = 'SKIPPED';
        if (fmt === 'svg') {
          zipFiles.push({ name: `${fn}.svg`, data: enc.encode(EQR.generateSVG(st, qr)) });
          if (verify) { EQR.renderToCanvas(off, st, qr, 440, getAssets()); const d = EQR.decodeCanvasOptical(off, 440); ost = d && d.decoded === it.payload ? 'PASS' : 'REVIEW'; }
        } else {
          EQR.renderToCanvas(off, st, qr, res, getAssets());
          if (verify) { const d = EQR.decodeCanvasOptical(off, Math.min(res, 540)); ost = d && d.decoded === it.payload ? 'PASS' : 'REVIEW'; }
          const blob = await new Promise(r => off.toBlob(r, 'image/png'));
          zipFiles.push({ name: `${fn}.png`, data: EQR.injectPngDpi(new Uint8Array(await blob.arrayBuffer()), state.pngDpi) });
        }
        manifest.push(`${q(fn + '.' + fmt)},${q(it.payload)},${q(it.label)},V${qr.actualVersion},${st.ecLevel},${ost}`);
      } catch { manifest.push(`${q(fn)},${q(it.payload)},${q(it.label)},ERR,${st.ecLevel},FAILED`); }
      if (i % 3 === 0 || i === items.length - 1) {
        const pct = Math.round(((i + 1) / items.length) * 100);
        pb.style.width = `${pct}%`; pp.textContent = `${pct}%`; pl.textContent = `Generating ${i + 1}/${items.length}`;
        await new Promise(r => setTimeout(r, 0));
      }
    }
    zipFiles.push({ name: 'batch_manifest.csv', data: enc.encode(manifest.join('\n')) });
    const url = URL.createObjectURL(EQR.buildZipBlob(zipFiles));
    dl(url, `qr-batch-${items.length}.zip`); setTimeout(() => URL.revokeObjectURL(url), 1500);
    setTimeout(() => pw.classList.add('hidden'), 900);
    showToast(`ZIP ready: ${items.length} QR codes + manifest.csv`);
  });

  document.getElementById('btnBatchPrint').addEventListener('click', () => {
    const items = parseBatchItems(); if (!items.length) return;
    const off = document.createElement('canvas');
    const printable = items.map(it => {
      const st = it.label ? { ...state, frameStyle: state.frameStyle === 'none' ? 'banner' : state.frameStyle, frameBottomText: it.label } : state;
      const qr = EQR.computeQR(it.payload, st.ecLevel, st.minVersion); EQR.renderToCanvas(off, st, qr, 720, getAssets());
      return { dataUrl: off.toDataURL('image/png'), caption: `${it.name} \u2014 ${it.payload}` };
    });
    batchModal.classList.add('hidden'); printItems(printable, 3, true, true);
  });

  // --- Global Keyboard Shortcuts ---
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); cmdModal.classList.remove('hidden'); cmdInput.value = ''; renderCmdList(); cmdInput.focus(); return; }
    if (e.key === 'Escape') { cmdModal.classList.add('hidden'); batchModal.classList.add('hidden'); stopCam(); decodeModal.classList.add('hidden'); return; }
    if ((e.ctrlKey || e.metaKey) && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); document.getElementById('btnUndo').click(); }
      else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) { e.preventDefault(); document.getElementById('btnRedo').click(); }
    }
  });

  // Initialize
  openPane('content');
  syncUI();
  updateUndoRedo();
  updateAll();
})(window.EQR);
