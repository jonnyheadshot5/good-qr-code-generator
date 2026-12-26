/* Enterprise QR Studio Pro — Shared Constants, Icons, Themes & Brand Kits */
window.EQR = window.EQR || {};

(function (EQR) {
  'use strict';

  EQR.ECC_CAPACITY = { L: 7, M: 15, Q: 25, H: 30 };
  EQR.STORAGE_TEMPLATES_KEY = 'eqr_pro_templates_v1';
  EQR.STORAGE_HISTORY_KEY = 'eqr_pro_history_v1';

  // Linear workflow order (Library is accessible separately in the rail)
  EQR.FLOW_ORDER = ['content', 'design', 'brand', 'verify', 'export'];
  EQR.FLOW_LABELS = {
    content: 'Content',
    design: 'Design',
    brand: 'Logo & Frame',
    verify: 'Verify',
    export: 'Export'
  };

  EQR.VECTOR_ICONS = [
    { id: 'link', label: 'Link', paths: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'] },
    { id: 'wifi', label: 'Wi-Fi', paths: ['M5 12.55a11 11 0 0 1 14.08 0', 'M1.42 9a16 16 0 0 1 21.16 0', 'M8.53 16.11a6 6 0 0 1 6.95 0', 'M12 20h.01'] },
    { id: 'globe', label: 'Globe', paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'] },
    { id: 'mail', label: 'Mail', paths: ['M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z', 'M22 6l-10 7L2 6'] },
    { id: 'phone', label: 'Phone', paths: ['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z'] },
    { id: 'pin', label: 'Location', paths: ['M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z', 'M12 10m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0'] },
    { id: 'calendar', label: 'Event', paths: ['M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z', 'M16 2v4', 'M8 2v4', 'M3 10h18'] },
    { id: 'shield', label: 'Verified', paths: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'M9 12l2 2 4-4'] },
    { id: 'star', label: 'Star', paths: ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'] },
    { id: 'bolt', label: 'Bolt', paths: ['M13 2L3 14h9l-1 8 10-12h-9l1-8z'] },
    { id: 'cart', label: 'Store', paths: ['M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'] },
    { id: 'lock', label: 'Lock', paths: ['M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z', 'M7 11V7a5 5 0 0 1 10 0v4'] }
  ];

  EQR.THEMES = {
    classic: { fgMode: 'solid', fgColor: '#000000', bgColor: '#ffffff', bgTransparent: false, customEyeColors: false, moduleStyle: 'square', eyeFrameStyle: 'square', eyeDotStyle: 'square', gradUseMid: false },
    cobalt: { fgMode: 'gradient', gradType: 'linear', gradAngle: 135, gradColor1: '#0f172a', gradColor2: '#1d4ed8', gradUseMid: false, bgColor: '#ffffff', bgTransparent: false, customEyeColors: true, eyeOuterColor: '#0f172a', eyeInnerColor: '#1d4ed8', moduleStyle: 'rounded', eyeFrameStyle: 'rounded', eyeDotStyle: 'rounded' },
    emerald: { fgMode: 'gradient', gradType: 'linear', gradAngle: 135, gradColor1: '#064e3b', gradColor2: '#059669', gradUseMid: false, bgColor: '#ffffff', bgTransparent: false, customEyeColors: true, eyeOuterColor: '#064e3b', eyeInnerColor: '#059669', moduleStyle: 'liquid', eyeFrameStyle: 'leaf', eyeDotStyle: 'circle' },
    violet: { fgMode: 'gradient', gradType: 'linear', gradAngle: 45, gradColor1: '#312e81', gradColor2: '#7c3aed', gradUseMid: false, bgColor: '#ffffff', bgTransparent: false, customEyeColors: true, eyeOuterColor: '#312e81', eyeInnerColor: '#7c3aed', moduleStyle: 'dots', eyeFrameStyle: 'circle', eyeDotStyle: 'circle' },
    ember: { fgMode: 'gradient', gradType: 'linear', gradAngle: 135, gradColor1: '#7c2d12', gradColor2: '#ea580c', gradUseMid: false, bgColor: '#ffffff', bgTransparent: false, customEyeColors: true, eyeOuterColor: '#7c2d12', eyeInnerColor: '#c2410c', moduleStyle: 'classy', eyeFrameStyle: 'leaf', eyeDotStyle: 'diamond' },
    cyber: { fgMode: 'gradient', gradType: 'linear', gradAngle: 135, gradColor1: '#0f172a', gradColorMid: '#0369a1', gradColor2: '#0891b2', gradUseMid: true, bgColor: '#ffffff', bgTransparent: false, customEyeColors: true, eyeOuterColor: '#0f172a', eyeInnerColor: '#0284c7', moduleStyle: 'bars', eyeFrameStyle: 'ticket', eyeDotStyle: 'rounded' }
  };

  EQR.ENTERPRISE_KITS = {
    corporate: { fgMode: 'solid', fgColor: '#0b1220', bgColor: '#ffffff', bgTransparent: false, customEyeColors: true, eyeOuterColor: '#0b1220', eyeInnerColor: '#1d4ed8', moduleStyle: 'rounded', eyeFrameStyle: 'rounded', eyeDotStyle: 'rounded', overlayMode: 'none', frameStyle: 'pill', frameColor: '#1d4ed8', frameWidth: 8, frameTopText: '', frameBottomText: 'CONNECT', frameTextColor: '#ffffff', frameBold: true, ecLevel: 'H', quietZone: 4, printSizeMm: 25 },
    packaging: { fgMode: 'solid', fgColor: '#000000', bgColor: '#ffffff', bgTransparent: false, customEyeColors: false, moduleStyle: 'square', eyeFrameStyle: 'square', eyeDotStyle: 'square', overlayMode: 'none', frameStyle: 'brackets', frameColor: '#0b1220', frameWidth: 10, frameTopText: '', frameBottomText: 'SCAN FOR INFO', frameTextColor: '#0b1220', frameBold: true, ecLevel: 'Q', quietZone: 4, printSizeMm: 40 },
    wifi_tent: { fgMode: 'solid', fgColor: '#0f172a', bgColor: '#ffffff', bgTransparent: false, customEyeColors: true, eyeOuterColor: '#0f172a', eyeInnerColor: '#1d4ed8', moduleStyle: 'liquid', eyeFrameStyle: 'rounded', eyeDotStyle: 'circle', overlayMode: 'icon', iconId: 'wifi', iconColor: '#ffffff', iconBgColor: '#1d4ed8', logoShape: 'circle', logoSize: 22, logoPadding: 10, frameStyle: 'banner', frameColor: '#0f172a', frameWidth: 12, frameTopText: 'GUEST WI-FI', frameBottomText: 'SCAN TO JOIN', frameTextColor: '#ffffff', frameBold: true, ecLevel: 'H', quietZone: 4, printSizeMm: 80 },
    asset_tag: { fgMode: 'solid', fgColor: '#000000', bgColor: '#ffffff', bgTransparent: false, customEyeColors: false, moduleStyle: 'square', eyeFrameStyle: 'square', eyeDotStyle: 'square', overlayMode: 'none', frameStyle: 'asset', frameColor: '#0f172a', frameWidth: 10, frameTopText: 'PROPERTY ASSET', frameBottomText: 'TAG-1001', frameFont: "'JetBrains Mono', monospace", frameTextColor: '#ffffff', frameBold: true, ecLevel: 'Q', quietZone: 4, printSizeMm: 40 },
    restaurant: { fgMode: 'solid', fgColor: '#7c2d12', bgColor: '#fffbeb', bgTransparent: false, customEyeColors: true, eyeOuterColor: '#7c2d12', eyeInnerColor: '#c2410c', moduleStyle: 'rounded', eyeFrameStyle: 'leaf', eyeDotStyle: 'circle', overlayMode: 'none', frameStyle: 'bubble', frameColor: '#7c2d12', frameWidth: 10, frameTopText: 'VIEW MENU', frameBottomText: '', frameTextColor: '#ffffff', frameBold: true, ecLevel: 'Q', quietZone: 4, printSizeMm: 80 },
    event_pass: { fgMode: 'gradient', gradType: 'linear', gradAngle: 135, gradColor1: '#1e1b4b', gradColor2: '#4338ca', gradUseMid: false, bgColor: '#ffffff', bgTransparent: false, customEyeColors: true, eyeOuterColor: '#1e1b4b', eyeInnerColor: '#4338ca', moduleStyle: 'liquid', eyeFrameStyle: 'ticket', eyeDotStyle: 'circle', overlayMode: 'none', frameStyle: 'badge', frameColor: '#1e1b4b', frameWidth: 10, frameTopText: 'CHECK-IN PASS', frameBottomText: 'SCAN AT GATE', frameTextColor: '#1e1b4b', frameBold: true, ecLevel: 'H', quietZone: 4, printSizeMm: 40 }
  };

  EQR.DEFAULT_STATE = {
    projectTitle: 'Untitled Campaign',
    payloadType: 'url',
    payloads: {
      url: 'https://example.com',
      utm: { source: '', medium: '', campaign: '', content: '' },
      text: '',
      wifi: { ssid: '', pass: '', enc: 'WPA', hidden: false },
      vcard: { first: '', last: '', phone: '', email: '', org: '', title: '', url: '', adr: '', note: '' },
      mecard: { first: '', last: '', phone: '', email: '', org: '', url: '' },
      gs1: { domain: 'https://id.gs1.org', gtin: '09506000134352', lot: '', serial: '', exp: '' },
      epc: { name: '', iban: '', bic: '', amount: '', ref: '' },
      upi: { pa: '', pn: '', am: '', tn: '' },
      email: { to: '', sub: '', body: '' },
      sms: { phone: '', msg: '' },
      tel: { phone: '' },
      whatsapp: { phone: '', msg: '' },
      geo: { lat: '', lng: '' },
      vevent: { title: '', loc: '', start: '', end: '', desc: '' }
    },
    ecLevel: 'M',
    quietZone: 4,
    minVersion: 0,
    printSizeMm: 40,
    pressColorSpace: 'cmyk',
    pngDpi: 300,
    pdfBleedMarks: true,
    policyGuardrail: false,
    fgMode: 'solid',
    fgColor: '#000000',
    gradType: 'linear',
    gradAngle: 135,
    gradColor1: '#0f172a',
    gradColorMid: '#0284c7',
    gradColor2: '#1d4ed8',
    gradUseMid: false,
    bgColor: '#ffffff',
    bgTransparent: false,
    customEyeColors: false,
    eyeOuterColor: '#0f172a',
    eyeInnerColor: '#1d4ed8',
    bgImageDataUrl: null,
    bgImageOpacity: 25,
    moduleStyle: 'square',
    eyeFrameStyle: 'square',
    eyeDotStyle: 'square',
    overlayMode: 'none',
    iconId: 'link',
    iconColor: '#ffffff',
    iconBgColor: '#0b1220',
    logoDataUrl: null,
    badgeText: 'QR',
    badgeTextColor: '#ffffff',
    badgeBgColor: '#0b1220',
    badgeFontSize: 50,
    logoShape: 'rounded',
    logoSize: 22,
    logoPadding: 12,
    logoBackingPlate: false,
    logoBackingColor: '#ffffff',
    frameStyle: 'none',
    frameColor: '#0b1220',
    frameWidth: 12,
    frameTopText: '',
    frameBottomText: 'SCAN ME',
    frameFont: 'Inter, sans-serif',
    frameFontSize: 42,
    frameTextColor: '#ffffff',
    frameBold: true
  };
})(window.EQR);
