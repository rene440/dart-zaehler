// QR-Code ohne fremde Bibliothek: Byte-Modus, Fehlerkorrektur M, Version 2 bis 6 (bis 106 Zeichen)
const V = { 2: [28, 1, 16, 18], 3: [44, 1, 26, 22], 4: [64, 2, 18, 26], 5: [86, 2, 24, 30], 6: [108, 4, 16, 34] }; // Datenbytes, Blöcke, Prüfbytes je Block, Lage des Ausrichtungsmusters
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 285; }
const mal = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
function pruef(daten, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const z = Array(g.length + 1).fill(0); g.forEach((c, j) => { z[j] ^= c; z[j + 1] ^= mal(c, EXP[i]); }); g = z; }
  const r = [...daten, ...Array(n).fill(0)]; for (let i = 0; i < daten.length; i++) { const f = r[i]; if (f) g.forEach((c, j) => { r[i + j] ^= mal(c, f); }); } return r.slice(daten.length);
}
const MASKE = [(z, s) => (z + s) % 2, z => z % 2, (z, s) => s % 3, (z, s) => (z + s) % 3, (z, s) => ((z >> 1) + Math.floor(s / 3)) % 2, (z, s) => z * s % 2 + z * s % 3, (z, s) => (z * s % 2 + z * s % 3) % 2, (z, s) => ((z + s) % 2 + z * s % 3) % 2];
function strafe(m) {
  const n = m.length; let p = 0, an = 0;
  for (const L of [m, m[0].map((_, i) => m.map(z => z[i]))]) for (const z of L) { let lauf = 1; for (let i = 1; i <= n; i++) { if (i < n && z[i] === z[i - 1]) lauf++; else { if (lauf > 4) p += lauf - 2; lauf = 1; } } const t = z.join(''); for (const w of ['10111010000', '00001011101']) for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) p += 40; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { an += m[y][x]; if (y && x && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3; }
  return p + 10 * Math.floor(Math.abs(an / n / n - .5) * 20);
}
/** Text als Feld aus Zeilen mit 0/1 (1 = schwarz) */
export function qrFeld(text) {
  const b = new TextEncoder().encode(text), v = [2, 3, 4, 5, 6].find(v => b.length + 2 <= V[v][0]); if (!v) throw Error('Text zu lang für den QR-Code');
  const [kap, bloecke, ec, aus] = V[v], n = 17 + 4 * v, bits = []; const rein = (w, l) => { for (let i = l - 1; i >= 0; i--) bits.push(w >> i & 1); };
  rein(4, 4); rein(b.length, 8); b.forEach(x => rein(x, 8)); rein(0, Math.min(4, kap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const d = []; for (let i = 0; i < bits.length; i += 8) d.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let i = 0; d.length < kap; i++) d.push(i % 2 ? 17 : 236);
  const l = kap / bloecke, D = Array.from({ length: bloecke }, (_, i) => d.slice(i * l, i * l + l)), P = D.map(x => pruef(x, ec)), folge = [];
  for (let i = 0; i < l; i++) for (const x of D) folge.push(x[i]); for (let i = 0; i < ec; i++) for (const x of P) folge.push(x[i]);
  const m = Array.from({ length: n }, () => Array(n).fill(0)), fest = m.map(z => z.map(() => false)), setz = (y, x, w) => { if (y >= 0 && x >= 0 && y < n && x < n) { m[y][x] = +w; fest[y][x] = true; } };
  for (let i = 0; i < n; i++) { setz(6, i, i % 2 === 0); setz(i, 6, i % 2 === 0); }
  for (const [y, x] of [[3, 3], [3, n - 4], [n - 4, 3]]) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const r = Math.max(Math.abs(i), Math.abs(j)); setz(y + i, x + j, r !== 2 && r !== 4); }
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) setz(aus + i, aus + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
  const format = (m, k) => { let r = k; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 1335; const f = (k << 10 | r) ^ 21522, q = i => f >> i & 1, s = (y, x, w) => { m[y][x] = w; fest[y][x] = true; }; // Stufe M = 00
    for (let i = 0; i < 6; i++) s(i, 8, q(i)); s(7, 8, q(6)); s(8, 8, q(7)); s(8, 7, q(8)); for (let i = 9; i < 15; i++) s(8, 14 - i, q(i));
    for (let i = 0; i < 8; i++) s(8, n - 1 - i, q(i)); for (let i = 8; i < 15; i++) s(n - 15 + i, 8, q(i)); s(n - 8, 8, 1); };
  format(m, 0); let k = 0;
  for (let r = n - 1; r > 0; r -= 2) { if (r === 6) r = 5; for (let i = 0; i < n; i++) for (const x of [r, r - 1]) { const y = (r + 1 & 2) ? i : n - 1 - i; if (!fest[y][x]) { m[y][x] = (folge[k >> 3] ?? 0) >> 7 - (k & 7) & 1; k++; } } }
  let best, bp = Infinity; MASKE.forEach((f, i) => { const c = m.map((z, y) => z.map((w, x) => fest[y][x] ? w : w ^ +(f(y, x) === 0))); format(c, i); const p = strafe(c); if (p < bp) { bp = p; best = c; } }); return best;
}
export function qrSvg(text) { const m = qrFeld(text), n = m.length + 8; return `<svg class="qr" viewBox="0 0 ${n} ${n}" role="img" aria-label="QR-Code zum Turnier" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path d="${m.map((z, y) => z.map((w, x) => w ? `M${x + 4} ${y + 4}h1v1h-1z` : '').join('')).join('')}"/></svg>`; }
