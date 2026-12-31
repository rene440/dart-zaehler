// Kurze Animationen: Trefferfeld groß einblenden, Konfetti beim Sieg
const ruhig = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
function schild(text, art = '', dauer = 1100) {
  document.querySelector('.effekt')?.remove(); const d = document.createElement('div'); d.className = `effekt ${art}`; d.setAttribute('aria-hidden', 'true'); const b = document.createElement('b'); b.textContent = text; d.append(b); document.body.append(d); setTimeout(() => d.remove(), dauer);
}
export function konfetti(farben = ['#e0b84c', '#c9332b', '#128253', '#e6d5a9'], dauer = 4200) {
  if (ruhig()) return; document.querySelector('.konfetti')?.remove(); const c = document.createElement('canvas'); c.className = 'konfetti'; c.setAttribute('aria-hidden', 'true'); const W = c.width = innerWidth, H = c.height = innerHeight, g = c.getContext('2d'); document.body.append(c);
  const m = Math.max(W, H) / 900, T = Array.from({ length: 150 }, (_, i) => ({ x: i % 2 ? 0 : W, y: H * .75, vx: (i % 2 ? 1 : -1) * (150 + Math.random() * 520) * m, vy: -(480 + Math.random() * 620) * m, w: (6 + Math.random() * 7) * m, d: Math.random() * 7, dd: (Math.random() - .5) * 14, f: farben[i % farben.length] })); let alt = performance.now(); const start = alt;
  const bild = t => { const s = Math.min(.05, (t - alt) / 1000); alt = t; if (t - start > dauer || !c.isConnected) return c.remove(); g.clearRect(0, 0, W, H); g.globalAlpha = Math.min(1, (dauer - (t - start)) / 700);
    for (const p of T) { p.vy += 900 * m * s; p.vx *= 1 - .9 * s; p.x += p.vx * s; p.y += p.vy * s; if (p.vy > 260 * m) p.vy = 260 * m; p.d += p.dd * s; g.save(); g.translate(p.x, p.y); g.rotate(p.d); g.fillStyle = p.f; g.fillRect(-p.w / 2, -p.w / 4 * Math.cos(p.d), p.w, p.w / 2 * Math.abs(Math.cos(p.d)) + 1); g.restore(); } requestAnimationFrame(bild); };
  requestAnimationFrame(bild); setTimeout(() => c.remove(), dauer + 500);
}
/** st = Spielstand direkt nach einem Wurf */
export function effekt(st) {
  const m = st.meldung; if (!m) return; const a = st.aufnahmen.at(-1), w = m.feld || a?.wuerfe.at(-1)?.feld, name = st.spieler[m.spieler]?.name || '';
  if (m.art === 'spiel') { schild(`${name} gewinnt!`, 'gross', 3600); konfetti(); }
  else if (m.art === 'leg') { schild(`Leg für ${name}`, 'gross', 2200); konfetti(undefined, 2200); }
  else if (m.art === 'bust') schild('Überworfen', 'rot', 1400);
  else if (m.art === 'aufnahme' && ['x01', 'punkte'].includes(st.modus) && a.punkte >= 100) { schild(a.punkte === 180 ? '180!' : String(a.punkte), 'gross', 2200); if (a.punkte >= 140) konfetti(undefined, 2400); }
  else if (w) schild(w.name, w.ring === 'M' ? 'matt' : ['T', 'D', 'DB'].includes(w.ring) ? 'stark' : '');
}
