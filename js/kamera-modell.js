// Abbildung Scheibe <-> Bild: Homographie + eine radiale Verzeichnung; daraus auch die Raumlage der Scheibe.
export function mal(a, b) {
  const c = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c[i*3+j] = a[i*3]*b[j] + a[i*3+1]*b[3+j] + a[i*3+2]*b[6+j];
  return c;
}
export function inv3(m) {
  const [a,b,c,d,e,f,g,h,i] = m, A = e*i-f*h, B = f*g-d*i, C = d*h-e*g, D = a*A + b*B + c*C;
  return [A, c*h-b*i, b*f-c*e, B, a*i-c*g, c*d-a*f, C, b*g-a*h, a*e-b*d].map(v => v / D);
}
/** kal = {H:[9], k:Verzeichnung, w, h} */
export function zumBild(kal, x, y) {
  const H = kal.H, z = H[6]*x + H[7]*y + H[8];
  return verzerre(kal, (H[0]*x + H[1]*y + H[2]) / z, (H[3]*x + H[4]*y + H[5]) / z);
}
export function verzerre(kal, u, v) {
  const cx = kal.w/2, cy = kal.h/2, s = 4 / (kal.w*kal.w + kal.h*kal.h), dx = u-cx, dy = v-cy;
  const f = 1 + kal.k * (dx*dx + dy*dy) * s;
  return [cx + dx*f, cy + dy*f];
}
export function entzerre(kal, u, v) {
  const cx = kal.w/2, cy = kal.h/2, s = 4 / (kal.w*kal.w + kal.h*kal.h), dx = u-cx, dy = v-cy;
  let f = 1;
  for (let i = 0; i < 5; i++) f = 1 + kal.k * (dx*dx + dy*dy) / (f*f) * s;
  return [cx + dx/f, cy + dy/f];
}
export function zurScheibe(kal, u, v) {
  const G = kal.Hi || (kal.Hi = inv3(kal.H)), [a, b] = entzerre(kal, u, v), z = G[6]*a + G[7]*b + G[8];
  return [(G[0]*a + G[1]*b + G[2]) / z, (G[3]*a + G[4]*b + G[5]) / z];
}
/** Brennweite schätzen und 3x4-Projektion bilden; Z zeigt von der Scheibe zum Betrachter (mm). */
export function raumlage(kal) {
  const { H, w, h } = kal, gross = Math.max(w, h);
  const hol = f => {
    const s = i => [(H[i] - w/2*H[6+i]) / f, (H[3+i] - h/2*H[6+i]) / f, H[6+i]];
    return [s(0), s(1), s(2)];
  };
  const len = v => Math.hypot(...v), dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  let best = null;
  for (let i = 0; i <= 120; i++) {
    const f = gross * 0.45 * Math.pow(6, i/120), [a, b] = hol(f), la = len(a), lb = len(b);
    const e = (dot(a, b)/(la*lb))**2 + Math.log(la/lb)**2 + 2e-5 * (Math.log(f/(gross*0.8))/0.3)**2;
    if (!best || e < best.e) best = { e, f };
  }
  const f = best.f, [a, b, t] = hol(f), l = (len(a) + len(b)) / 2 * Math.sign(t[2]);
  const r1 = a.map(v => v/l), r2 = b.map(v => v/l), T = t.map(v => v/l);
  let n = [r1[1]*r2[2]-r1[2]*r2[1], r1[2]*r2[0]-r1[0]*r2[2], r1[0]*r2[1]-r1[1]*r2[0]];
  const ln = len(n); n = n.map(v => -v/ln); // x rechts, y unten => Kreuzprodukt zeigt in die Wand
  const P = (x, y, z) => {
    const X = r1[0]*x + r2[0]*y + n[0]*z + T[0], Y = r1[1]*x + r2[1]*y + n[1]*z + T[1], Z = r1[2]*x + r2[2]*y + n[2]*z + T[2];
    const p = verzerre(kal, f*X/Z + w/2, f*Y/Z + h/2);
    return [p[0], p[1], f/Z]; // dritter Wert: Pixel je mm
  };
  const abstand = len(T), winkel = Math.acos(Math.min(1, Math.abs(dot(n, T))/abstand)) * 180/Math.PI;
  return { P, f, abstand, winkel };
}
