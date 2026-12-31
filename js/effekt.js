// Kurze Animationen: Trefferfeld groß einblenden, Konfetti beim Sieg
const ruhig = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
/** Fläche einer Karte (Fernseher mit mehreren Scheiben); ohne Fläche der ganze Bildschirm */
function lege(d, art, feld) { d.className = art; d.dataset.ort = feld?.id || ''; if (feld) Object.assign(d.style, { inset: 'auto', left: feld.left + 'px', top: feld.top + 'px', width: feld.width + 'px', height: feld.height + 'px' }); }
const weg = (art, feld) => { for (const e of document.querySelectorAll('.' + art)) if (e.dataset.ort === (feld?.id || '')) e.remove(); };
function schild(text, art = '', dauer = 1100, feld) {
  weg('effekt', feld); const d = document.createElement('div'); lege(d, `effekt ${art}`, feld); d.setAttribute('aria-hidden', 'true'); const b = document.createElement('b'); b.textContent = text; b.style.animationDuration = dauer + 'ms'; if (feld) b.style.fontSize = Math.round(Math.min(feld.height * .4, feld.width * 1.7 / Math.max(3, text.length))) + 'px'; d.append(b); document.body.append(d); setTimeout(() => d.remove(), dauer);
}
export function konfetti(farben = ['#e0b84c', '#c9332b', '#128253', '#e6d5a9'], dauer = 4200, feld) {
  if (ruhig()) return; weg('konfetti', feld); const c = document.createElement('canvas'); lege(c, 'konfetti', feld); c.setAttribute('aria-hidden', 'true'); const W = c.width = Math.round(feld?.width || innerWidth), H = c.height = Math.round(feld?.height || innerHeight), g = c.getContext('2d'); document.body.append(c);
  const m = Math.max(W, H) / 900, T = Array.from({ length: 150 }, (_, i) => ({ x: i % 2 ? 0 : W, y: H * .75, vx: (i % 2 ? 1 : -1) * (150 + Math.random() * 520) * m, vy: -(480 + Math.random() * 620) * m, w: (6 + Math.random() * 7) * m, d: Math.random() * 7, dd: (Math.random() - .5) * 14, f: farben[i % farben.length] })); let alt = performance.now(); const start = alt;
  const bild = t => { const s = Math.min(.05, (t - alt) / 1000); alt = t; if (t - start > dauer || !c.isConnected) return c.remove(); g.clearRect(0, 0, W, H); g.globalAlpha = Math.min(1, (dauer - (t - start)) / 700);
    for (const p of T) { p.vy += 900 * m * s; p.vx *= 1 - .9 * s; p.x += p.vx * s; p.y += p.vy * s; if (p.vy > 260 * m) p.vy = 260 * m; p.d += p.dd * s; g.save(); g.translate(p.x, p.y); g.rotate(p.d); g.fillStyle = p.f; g.fillRect(-p.w / 2, -p.w / 4 * Math.cos(p.d), p.w, p.w / 2 * Math.abs(Math.cos(p.d)) + 1); g.restore(); } requestAnimationFrame(bild); };
  requestAnimationFrame(bild); setTimeout(() => c.remove(), dauer + 500);
}
/** Was nach dem letzten Wurf zu zeigen ist: { text, art, dauer, konfetti }. st = Spielstand direkt nach dem Wurf. Geht so auch an den Fernseher. */
export function effektVon(st) {
  const m = st.meldung; if (!m) return null; const a = st.aufnahmen.at(-1), w = m.feld || a?.wuerfe.at(-1)?.feld, name = st.spieler[m.spieler]?.name || '';
  if (m.art === 'spiel') return { text: `${name} gewinnt!`, art: 'gross', dauer: 3600, konfetti: 4200 };
  if (m.art === 'leg') return { text: `Leg für ${name}`, art: 'gross', dauer: 2200, konfetti: 2200 };
  if (m.art === 'bust') return { text: 'Überworfen', art: 'rot', dauer: 1400 };
  if (m.art === 'aufnahme' && ['x01', 'punkte'].includes(st.modus) && a.punkte >= 100) return { text: a.punkte === 180 ? '180!' : String(a.punkte), art: 'gross', dauer: 2200, konfetti: a.punkte >= 140 ? 2400 : 0 };
  return w ? { text: w.name, art: w.ring === 'M' ? 'matt' : ['T', 'D', 'DB'].includes(w.ring) ? 'stark' : '', dauer: 1100 } : null;
}
export function zeige(e, feld) { if (!e) return; schild(String(e.text), e.art, e.dauer, feld); if (e.konfetti) konfetti(undefined, e.konfetti, feld); }
export const effekt = st => zeige(effektVon(st));
