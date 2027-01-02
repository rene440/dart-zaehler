// Auswertung gespeicherter Spiele je Spieler
import { rechne } from './spiel.js';
import { mitte } from './scheibe.js';
import { vonId } from './spiel.js';
export function auswerten(spiele, spielerId, filter = {}) {
  const S = { spiele: 0, siege: 0, pfeile: 0, punkte: 0, x01Pfeile: 0, x01Punkte: 0, erste9: [0, 0], doppel: [0, 0], n180: 0, n140: 0, n100: 0, besteAufnahme: 0, hoechstesFinish: 0, bestesLeg: null, felder: {}, ringe: { S: 0, D: 0, T: 0, SB: 0, DB: 0, M: 0 }, zahlen: {}, orte: [], jePfeil: [[0, 0], [0, 0], [0, 0]], verlauf: [], korrigiert: 0, auto: 0 };
  for (const g of spiele) {
    const i = g.cfg.spieler.findIndex(s => s.id === spielerId); if (i < 0) continue;
    if (filter.modus && g.cfg.modus !== filter.modus) continue; if (filter.ab && g.start < filter.ab) continue;
    const st = rechne(g.cfg, g.wuerfe), p = st.spieler[i]; if (!p.pfeile) continue;
    S.spiele++; if (st.sieger === i && st.spieler.length > 1) S.siege++;
    const x01 = g.cfg.modus === 'x01'; let legP = {};
    const alle = [...st.aufnahmen, ...(st.aufnahme.length ? [{ spieler: st.dran, wuerfe: st.aufnahme, punkte: st.aufnahme.reduce((t, w) => t + w.zaehlt, 0), offen: true }] : [])];
    for (const a of alle) {
      if (a.spieler !== i) continue;
      if (a.punkte === 180) S.n180++; else if (a.punkte >= 140) S.n140++; else if (a.punkte >= 100) S.n100++;
      S.besteAufnahme = Math.max(S.besteAufnahme, a.punkte);
      legP[a.leg] = (legP[a.leg] || 0) + a.wuerfe.length;
      if (x01 && a.gewonnen) { S.hoechstesFinish = Math.max(S.hoechstesFinish, a.restVorher); if (g.cfg.start === 501 && (!S.bestesLeg || legP[a.leg] < S.bestesLeg)) S.bestesLeg = legP[a.leg]; }
      a.wuerfe.forEach((w, k) => {
        S.pfeile++; S.punkte += w.feld.punkte; if (k < 3) { S.jePfeil[k][0] += w.feld.punkte; S.jePfeil[k][1]++; }
        S.felder[w.feld.id] = (S.felder[w.feld.id] || 0) + 1; S.ringe[w.feld.ring]++; if (w.feld.zahl) S.zahlen[w.feld.zahl] = (S.zahlen[w.feld.zahl] || 0) + 1;
        if (!w.ersatz && Number.isFinite(w.x) && w.genau !== false) S.orte.push([w.x, w.y]);
        if (w.auto) { S.auto++; if (w.korrigiert) S.korrigiert++; }
      });
    }
    if (x01) { S.x01Pfeile += p.pfeile; S.x01Punkte += p.punkteSumme; S.erste9[0] += p.erste9[0]; S.erste9[1] += p.erste9[1]; S.doppel[0] += p.doppelTreffer; S.doppel[1] += p.doppelVersuche; }
    S.verlauf.push({ start: g.start, schnitt: p.schnitt, modus: g.cfg.modus, sieg: st.sieger === i });
  }
  S.schnitt = S.x01Pfeile ? S.x01Punkte / S.x01Pfeile * 3 : S.pfeile ? S.punkte / S.pfeile * 3 : 0;
  S.schnitt9 = S.erste9[1] ? S.erste9[0] / S.erste9[1] * 3 : 0;
  S.verlauf.sort((a, b) => a.start - b.start); S.gruppen = gruppen(S.orte); return S;
}
/** Wurfbild um typische Ziele: mittlere Abweichung und Streuung (Ziel wird aus der Nähe geschlossen) */
export function gruppen(orte) {
  const ziele = ['T20', 'T19', 'T18', 'T17', 'DB'], g = Object.fromEntries(ziele.map(z => [z, []]));
  for (const [x, y] of orte) { let b = null, d = 48; for (const z of ziele) { const m = mitte(vonId(z)), e = Math.hypot(x - m[0], y - m[1]); if (e < d) { d = e; b = z; } } if (b) g[b].push([x, y]); }
  return ziele.map(z => { const l = g[z], n = l.length; if (n < 5) return null; const m = mitte(vonId(z)), mx = l.reduce((s, p) => s + p[0], 0) / n, my = l.reduce((s, p) => s + p[1], 0) / n, s = Math.sqrt(l.reduce((t, p) => t + (p[0]-mx)**2 + (p[1]-my)**2, 0) / n); return { ziel: z, n, dx: mx - m[0], dy: my - m[1], streuung: s, mx, my }; }).filter(Boolean).sort((a, b) => b.n - a.n);
}
/** Trefferdichte als Raster (für die Heatmap) */
export function dichte(orte, n = 90, breit = 7, halb = 190) {
  const d = new Float32Array(n * n), z = 2 * halb / n; let max = 0, r = Math.ceil(3 * breit / z);
  for (const [x, y] of orte) { const cx = (x + halb) / z, cy = (y + halb) / z; for (let j = Math.max(0, cy - r | 0); j < Math.min(n, cy + r); j++) for (let i = Math.max(0, cx - r | 0); i < Math.min(n, cx + r); i++) { const q = ((i + .5 - cx) ** 2 + (j + .5 - cy) ** 2) * z * z; d[j * n + i] += Math.exp(-q / (2 * breit * breit)); } }
  for (const v of d) max = Math.max(max, v); return { d, n, max, halb };
}
