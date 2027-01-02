// Turnierplan: K.-o.-System oder Jeder gegen jeden. Reiner Datenaufbau, damit alle Geräte gleich rechnen.
export function neuesTurnier({ name, art, spieler, cfg, mischen = true, zufall = Math.random }) {
  const s = [...spieler]; if (mischen) for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
  const t = { name, art, spieler: s, cfg, spiele: [], erstellt: Date.now() };
  if (art === 'liga') { // Kreisverfahren
    const l = s.map(p => p.id); if (l.length % 2) l.push(null); const n = l.length;
    for (let r = 0; r < n - 1; r++) { for (let i = 0; i < n / 2; i++) { const a = l[i], b = l[n - 1 - i]; if (a && b) t.spiele.push({ id: `L${r + 1}-${i + 1}`, runde: r + 1, a: r % 2 ? b : a, b: r % 2 ? a : b, status: 'offen' }); } l.splice(1, 0, l.pop()); }
  } else {
    let g = 2; while (g < s.length) g *= 2; let setz = [0]; while (setz.length < g) { const m = setz.length * 2; setz = setz.flatMap(x => [x, m - 1 - x]); }
    const runden = Math.log2(g); for (let r = 1; r <= runden; r++) for (let i = 0; i < g / 2 ** r; i++) t.spiele.push({ id: `K${r}-${i + 1}`, runde: r, a: null, b: null, status: 'offen', weiter: r < runden ? [`K${r + 1}-${(i >> 1) + 1}`, i % 2 ? 'b' : 'a'] : null });
    for (let i = 0; i < g / 2; i++) { const m = t.spiele[i]; m.a = s[setz[2 * i]]?.id ?? null; m.b = s[setz[2 * i + 1]]?.id ?? null; if (!m.a || !m.b) { m.status = 'freilos'; m.sieger = m.a || m.b; weiter(t, m); } }
  }
  return t;
}
function weiter(t, m) { if (m.weiter) { const z = t.spiele.find(q => q.id === m.weiter[0]); z[m.weiter[1]] = m.sieger; } }
export function ergebnis(t, id, sieger, legsA, legsB) { const m = t.spiele.find(q => q.id === id); if (!m || m.status === 'fertig' || m.status === 'freilos' || (sieger !== m.a && sieger !== m.b)) return false; Object.assign(m, { status: 'fertig', sieger, legsA, legsB }); weiter(t, m); return true; }
/** Spielbar: beide Gegner stehen fest, noch nicht gespielt, keiner der beiden steht gerade am Brett */
export function spielbar(t, belegt = []) { return t.spiele.filter(m => m.status === 'offen' && m.a && m.b && !belegt.includes(m.a) && !belegt.includes(m.b)); }
export function tabelle(t) {
  const z = Object.fromEntries(t.spieler.map(s => [s.id, { ...s, spiele: 0, siege: 0, legs: 0, gegen: 0 }]));
  for (const m of t.spiele) if (m.status === 'fertig') { const a = z[m.a], b = z[m.b]; a.spiele++; b.spiele++; z[m.sieger].siege++; a.legs += m.legsA; a.gegen += m.legsB; b.legs += m.legsB; b.gegen += m.legsA; }
  return Object.values(z).sort((a, b) => b.siege - a.siege || (b.legs - b.gegen) - (a.legs - a.gegen) || b.legs - a.legs);
}
export function gewinner(t) { if (t.art === 'liga') return t.spiele.every(m => m.status === 'fertig') ? tabelle(t)[0].id : null; return t.spiele.at(-1).sieger || null; }
export const rundenName = (t, r) => { if (t.art === 'liga') return `Runde ${r}`; const max = t.spiele.at(-1).runde; return ['Finale', 'Halbfinale', 'Viertelfinale', 'Achtelfinale'][max - r] || `Runde ${r}`; };
