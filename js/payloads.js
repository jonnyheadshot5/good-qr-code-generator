/* Enterprise QR Studio Pro — 14 Standardized Payload Encoders */
window.EQR = window.EQR || {};

(function (EQR) {
  'use strict';

  const escWifi = s => String(s || '').replace(/([\\;,:"])/g, '\\$1');
  const escVCard = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const formatICalDate = dt => dt ? dt.replace(/[-:]/g, '') + '00' : '';

  EQR.detectPayloadSchema = function (text) {
    if (/^https?:\/\//i.test(text)) return 'URL';
    if (/^WIFI:/i.test(text)) return 'Wi-Fi';
    if (/^BEGIN:VCARD/i.test(text)) return 'vCard';
    if (/^MECARD:/i.test(text)) return 'MeCard';
    if (/^mailto:/i.test(text)) return 'Email';
    if (/^SMSTO:/i.test(text)) return 'SMS';
    if (/^tel:/i.test(text)) return 'Phone';
    if (/^geo:/i.test(text)) return 'Location';
    if (/^BEGIN:VEVENT/i.test(text)) return 'Calendar';
    if (/^upi:\/\//i.test(text)) return 'UPI Pay';
    return 'Plain Text';
  };

  EQR.buildPayload = function (s) {
    const p = s.payloads;
    switch (s.payloadType) {
      case 'url': {
        const raw = (p.url || '').trim();
        if (!raw) return ' ';
        const u = p.utm || {};
        const params = [];
        if ((u.source || '').trim()) params.push(`utm_source=${encodeURIComponent(u.source.trim())}`);
        if ((u.medium || '').trim()) params.push(`utm_medium=${encodeURIComponent(u.medium.trim())}`);
        if ((u.campaign || '').trim()) params.push(`utm_campaign=${encodeURIComponent(u.campaign.trim())}`);
        if ((u.content || '').trim()) params.push(`utm_content=${encodeURIComponent(u.content.trim())}`);
        return params.length ? `${raw}${raw.includes('?') ? '&' : '?'}${params.join('&')}` : raw;
      }
      case 'text':
        return p.text || ' ';
      case 'wifi':
        return `WIFI:T:${p.wifi.enc};S:${escWifi(p.wifi.ssid)};P:${escWifi(p.wifi.pass)};H:${p.wifi.hidden ? 'true' : 'false'};;`;
      case 'vcard': {
        const v = p.vcard;
        const lines = [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `N:${escVCard(v.last)};${escVCard(v.first)};;;`,
          `FN:${escVCard([v.first, v.last].filter(Boolean).join(' '))}`
        ];
        if (v.org) lines.push(`ORG:${escVCard(v.org)}`);
        if (v.title) lines.push(`TITLE:${escVCard(v.title)}`);
        if (v.phone) lines.push(`TEL;TYPE=CELL:${v.phone}`);
        if (v.email) lines.push(`EMAIL:${v.email}`);
        if (v.url) lines.push(`URL:${v.url}`);
        if (v.adr) lines.push(`ADR:;;${escVCard(v.adr)};;;;`);
        if (v.note) lines.push(`NOTE:${escVCard(v.note)}`);
        lines.push('END:VCARD');
        return lines.join('\n');
      }
      case 'mecard': {
        const m = p.mecard || {};
        const parts = [`N:${[m.last, m.first].filter(Boolean).join(',')}`];
        if (m.phone) parts.push(`TEL:${m.phone}`);
        if (m.email) parts.push(`EMAIL:${m.email}`);
        if (m.org) parts.push(`ORG:${m.org}`);
        if (m.url) parts.push(`URL:${m.url}`);
        return `MECARD:${parts.join(';')};;`;
      }
      case 'gs1': {
        const g = p.gs1 || {};
        const base = (g.domain || 'https://id.gs1.org').trim().replace(/\/+$/, '');
        const gtin = (g.gtin || '').replace(/\D/g, '').padStart(14, '0');
        let uri = `${base}/01/${gtin}`;
        if ((g.lot || '').trim()) uri += `/10/${encodeURIComponent(g.lot.trim())}`;
        if ((g.serial || '').trim()) uri += `/21/${encodeURIComponent(g.serial.trim())}`;
        if ((g.exp || '').trim()) uri += `?17=${encodeURIComponent(g.exp.trim())}`;
        return uri;
      }
      case 'epc': {
        const e = p.epc || {};
        const amt = parseFloat(String(e.amount || '').replace(/[^\d.]/g, ''));
        return [
          'BCD', '002', '1', 'SCT',
          (e.bic || '').trim().toUpperCase(),
          (e.name || '').trim().slice(0, 70),
          (e.iban || '').replace(/\s+/g, '').toUpperCase(),
          !isNaN(amt) && amt > 0 ? `EUR${amt.toFixed(2)}` : '',
          '', '',
          (e.ref || '').trim().slice(0, 140)
        ].join('\n');
      }
      case 'upi': {
        const u = p.upi || {};
        const params = [];
        if (u.pa) params.push(`pa=${encodeURIComponent(u.pa.trim())}`);
        if (u.pn) params.push(`pn=${encodeURIComponent(u.pn.trim())}`);
        if (u.am) params.push(`am=${encodeURIComponent(u.am.trim())}`);
        if (u.tn) params.push(`tn=${encodeURIComponent(u.tn.trim())}`);
        params.push('cu=INR');
        return `upi://pay?${params.join('&')}`;
      }
      case 'email': {
        const e = p.email;
        const ps = [];
        if (e.sub) ps.push(`subject=${encodeURIComponent(e.sub)}`);
        if (e.body) ps.push(`body=${encodeURIComponent(e.body)}`);
        return `mailto:${e.to}${ps.length ? '?' + ps.join('&') : ''}`;
      }
      case 'sms':
        return `SMSTO:${p.sms.phone}:${p.sms.msg}`;
      case 'tel':
        return `tel:${p.tel.phone}`;
      case 'whatsapp': {
        const num = String(p.whatsapp.phone || '').replace(/[^\d]/g, '');
        const msg = (p.whatsapp.msg || '').trim();
        return `https://wa.me/${num}${msg ? '?text=' + encodeURIComponent(msg) : ''}`;
      }
      case 'geo':
        return `geo:${p.geo.lat || '0'},${p.geo.lng || '0'}`;
      case 'vevent': {
        const ev = p.vevent;
        const lines = ['BEGIN:VEVENT'];
        if (ev.title) lines.push(`SUMMARY:${escVCard(ev.title)}`);
        if (ev.loc) lines.push(`LOCATION:${escVCard(ev.loc)}`);
        if (ev.start) lines.push(`DTSTART:${formatICalDate(ev.start)}`);
        if (ev.end) lines.push(`DTEND:${formatICalDate(ev.end)}`);
        if (ev.desc) lines.push(`DESCRIPTION:${escVCard(ev.desc)}`);
        lines.push('END:VEVENT');
        return lines.join('\n');
      }
      default:
        return ' ';
    }
  };
})(window.EQR);
