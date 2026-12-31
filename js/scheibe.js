// Geometrie einer Steeldart-Scheibe. Koordinaten in mm, Mitte = (0,0), x nach rechts, y nach unten.
export const ZAHLEN = [20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
export const R = { bull: 6.35, single: 15.9, tInnen: 99, tAussen: 107, dInnen: 162, dAussen: 170, rand: 225.5 };

/** Trefferfeld zu einer Position. ring: 'DB','SB','S','T','D','M' */
export function feld(x, y) {
  const r = Math.hypot(x, y);
  if (r <= R.bull) return mach('DB', 25);
  if (r <= R.single) return mach('SB', 25);
  if (r > R.dAussen) return mach('M', 0);
  const w = (Math.atan2(x, -y) * 180 / Math.PI + 360 + 9) % 360;
  const n = ZAHLEN[Math.floor(w / 18) % 20];
  if (r >= R.dInnen) return mach('D', n);
  if (r >= R.tInnen && r <= R.tAussen) return mach('T', n);
  return mach('S', n);
}
export function mach(ring, n) {
  const f = { DB: 2, SB: 1, S: 1, T: 3, D: 2, M: 0 }[ring];
  const zahl = ring === 'DB' || ring === 'SB' ? 25 : ring === 'M' ? 0 : n;
  const name = ring === 'DB' ? 'Bull' : ring === 'SB' ? '25' : ring === 'M' ? 'Daneben' : ring === 'S' ? String(n) : ring + n;
  return { ring, zahl, faktor: f, punkte: zahl * f, name, id: ring === 'M' ? 'M' : ring + (zahl === 25 ? '' : n) };
}
export function sprich(f) {
  return { DB: 'Bulls Eye', SB: 'Single Bull', M: 'Daneben', S: `${f.zahl}`, T: `Triple ${f.zahl}`, D: `Doppel ${f.zahl}` }[f.ring];
}
/** Mittelpunkt eines Feldes (für von Hand eingegebene Treffer) */
export function mitte(f) {
  if (f.ring === 'DB') return [0, 0];
  if (f.ring === 'SB') return [0, 11];
  if (f.ring === 'M') return [0, 190];
  const w = ZAHLEN.indexOf(f.zahl) * 18 * Math.PI / 180;
  const r = { S: 134, T: 103, D: 166 }[f.ring];
  return [r * Math.sin(w), -r * Math.cos(w)];
}
/** Abstand zum nächsten Draht und das Feld auf der anderen Seite davon */
export function nachbar(x, y) {
  const r = Math.hypot(x, y), a = Math.atan2(x, -y);
  let best = { abstand: 1e9 };
  const nimm = (d, px, py) => { if (d < best.abstand) best = { abstand: d, feld: feld(px, py) }; };
  for (const q of [R.bull, R.single, R.tInnen, R.tAussen, R.dInnen, R.dAussen]) {
    const z = r > q ? q - 0.3 : q + 0.3;
    nimm(Math.abs(r - q), z * Math.sin(a), -z * Math.cos(a));
  }
  if (r > R.single && r < R.dAussen) {
    const g = a * 180 / Math.PI + 9, k = Math.round(g / 18) * 18, diff = (g - k) * Math.PI / 180;
    const b = (k - 9) * Math.PI / 180 - Math.sign(diff || 1) * 0.3 / r;
    nimm(Math.abs(r * Math.sin(diff)), r * Math.sin(b), -r * Math.cos(b));
  }
  return best;
}
/** Farbklasse: 0 schwarz, 1 creme, 2 rot, 3 grün */
export function farbklasse(x, y) {
  const r = Math.hypot(x, y);
  if (r <= R.bull) return 2;
  if (r <= R.single) return 3;
  if (r > R.dAussen) return 0;
  const w = (Math.atan2(x, -y) * 180 / Math.PI + 369) % 360;
  const gerade = Math.floor(w / 18) % 2 === 0;
  if (r >= R.dInnen || (r >= R.tInnen && r <= R.tAussen)) return gerade ? 2 : 3;
  return gerade ? 0 : 1;
}
