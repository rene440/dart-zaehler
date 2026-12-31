// Foto der ganzen Scheibe zum Korrigieren: antippen = heranzoomen, ein Finger = Stelle mit Lupe, zwei Finger = zoomen und schieben
import { zumBild, zurScheibe } from './kamera-modell.js';
import { richte } from './kalibrierung.js';
import { feld } from './scheibe.js';

/** Scheibe aus dem Kamerabild (Leinwand) herauskopieren */
export function scheibenfoto(quelle, kal) {
  let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (let i = 0; i < 36; i++) { const w = i * Math.PI / 18, [u, v] = zumBild(kal, 222 * Math.sin(w), 222 * Math.cos(w)); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); const w = Math.min(quelle.width, Math.ceil(x1)) - x0, h = Math.min(quelle.height, Math.ceil(y1)) - y0; if (!(w > 40 && h > 40)) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(quelle, x0, y0, w, h, 0, 0, w, h); return { c, x0, y0, kal: { ...kal, H: [...kal.H], Hi: undefined } };
}
/** el = leeres Element, start = [Bildpunkt x, y] der bisherigen Meldung oder null, melde({x,y,feld}) bei jeder Bewegung, fertig() beim Loslassen */
export function fotoFeld(el, foto, start, melde, fertig) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), q = foto.c, dpr = Math.min(2, window.devicePixelRatio || 1), mb = el.clientWidth || 320, mh = Math.max(240, Math.round(innerHeight * .5)), W = Math.round(mb), H = Math.round(Math.min(mh, W * q.height / q.width));
  c.width = W * dpr; c.height = H * dpr; c.style.cssText = `width:${W}px;height:${H}px`; el.append(c); const ganz = Math.min(W / q.width, H / q.height), max = Math.max(4, ganz * 8); let s = ganz, ox = 0, oy = 0, marke = start && [start[0] - foto.x0, start[1] - foto.y0], neu = false, tipp = null, glas = null, vorher = null, ort = null; const finger = new Map();
  const grenzen = () => { s = Math.max(ganz, Math.min(max, s)); const w = q.width * s, h = q.height * s; ox = w <= W ? (W - w) / 2 : Math.max(W - w, Math.min(0, ox)); oy = h <= H ? (H - h) / 2 : Math.max(H - h, Math.min(0, oy)); };
  const kreuz = (k, x, y, r) => { for (const [f, b] of [['#000', 4], ['#fff', 2]]) { k.strokeStyle = f; k.lineWidth = b; k.beginPath(); k.arc(x, y, r, 0, 7); k.moveTo(x - r - 6, y); k.lineTo(x - r, y); k.moveTo(x + r, y); k.lineTo(x + r + 6, y); k.moveTo(x, y - r - 6); k.lineTo(x, y - r); k.moveTo(x, y + r); k.lineTo(x, y + r + 6); k.stroke(); } };
  const male = () => { grenzen(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#100f0d'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(q, ox, oy, q.width * s, q.height * s); if (marke) kreuz(g, ox + marke[0] * s, oy + marke[1] * s, 9); el.dispatchEvent(new CustomEvent('zoom', { detail: s > ganz * 1.05 })); };
  const zoome = (neuS, x, y) => { const u = (x - ox) / s, v = (y - oy) / s; s = Math.max(ganz, Math.min(max, neuS)); ox = x - u * s; oy = y - v * s; };
  const lokal = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const lupe = e => { if (!glas) { glas = document.createElement('canvas'); glas.id = 'glas'; glas.width = glas.height = 168 * dpr; (el.closest('dialog') || document.body).append(glas); }
    const k = glas.getContext('2d'), z = Math.max(s * 1.8, 2.2); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.fillStyle = '#100f0d'; k.fillRect(0, 0, 168, 168); k.drawImage(q, 84 - marke[0] * z, 84 - marke[1] * z, q.width * z, q.height * z); for (const [f, b] of [['#000', 3], ['#fff', 1.2]]) { k.strokeStyle = f; k.lineWidth = b; k.beginPath(); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { k.moveTo(84 + i * 5, 84 + j * 5); k.lineTo(84 + i * 22, 84 + j * 22); } k.stroke(); }
    const oben = e.clientY - 200; glas.style.top = Math.max(4, oben) + 'px'; glas.style.left = Math.max(4, Math.min(innerWidth - 172, oben < 4 ? (e.clientX > innerWidth / 2 ? e.clientX - 230 : e.clientX + 62) : e.clientX - 84)) + 'px'; };
  const setze = p => { marke = [Math.max(0, Math.min(q.width, (p[0] - ox) / s)), Math.max(0, Math.min(q.height, (p[1] - oy) / s))]; neu = true; const [x, y] = richte(foto.kal, ...zurScheibe(foto.kal, foto.x0 + marke[0], foto.y0 + marke[1])), r = t => Math.round(t * 10) / 10; ort = { x: r(x), y: r(y), feld: feld(x, y) }; melde(ort); };
  const weg = () => { glas?.remove(); glas = null; };
  c.addEventListener('pointerdown', e => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch {} finger.set(e.pointerId, lokal(e)); if (finger.size === 1) { vorher = { marke, ort }; tipp = { p: lokal(e), t: performance.now(), ganz: s <= ganz * 1.05 }; if (!tipp.ganz) { setze(lokal(e)); male(); lupe(e); } } else { if (finger.size === 2 && vorher) { marke = vorher.marke; if (vorher.ort) melde(vorher.ort); } tipp = null; weg(); male(); } });
  c.addEventListener('pointermove', e => { if (!finger.has(e.pointerId)) return; const p = lokal(e), vor = finger.get(e.pointerId);
    if (finger.size >= 2) { const [a, b] = [...finger.values()], m0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); finger.set(e.pointerId, p); const [n, k] = [...finger.values()], m = [(n[0] + k[0]) / 2, (n[1] + k[1]) / 2], d = Math.hypot(n[0] - k[0], n[1] - k[1]); zoome(s * d / Math.max(10, d0), ...m0); ox += m[0] - m0[0]; oy += m[1] - m0[1]; return male(); }
    if (!tipp) return; finger.set(e.pointerId, p); if (tipp.ganz && Math.hypot(p[0] - tipp.p[0], p[1] - tipp.p[1]) < 8 && !glas) return; setze(p); male(); lupe(e); });
  const los = e => { if (!finger.delete(e.pointerId)) return; const war = tipp; if (finger.size) return; tipp = null; const gezogen = !!glas; weg(); if (!war || e.type === 'pointercancel') return; if (war.ganz && !gezogen) { setze(war.p); zoome(Math.max(ganz * 3.2, 1.3), ...war.p); ox += W / 2 - war.p[0]; oy += H / 2 - war.p[1]; } male(); fertig(); };
  c.addEventListener('pointerup', los); c.addEventListener('pointercancel', los); c.addEventListener('wheel', e => { e.preventDefault(); zoome(s * Math.exp(-e.deltaY / 400), ...lokal(e)); male(); }, { passive: false });
  male(); return { ganz: () => { s = ganz; male(); }, schliessen: weg };
}
