// Erzeugt künstliche Kamerabilder einer Steeldart-Scheibe mit Pfeilen (Vorführmodus und Genauigkeitstests).
import { farbklasse, R } from './scheibe.js';
import { zurScheibe, verzerre } from './kamera-modell.js';
export function zufall(seed) {
  let a = seed >>> 0;
  const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  r.zw = (l, h) => l + (h - l) * r();
  r.norm = () => Math.sqrt(-2*Math.log(1 - r())) * Math.cos(6.2831853*r());
  return r;
}
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function rausch(x, y) { const i = Math.floor(x), j = Math.floor(y), a = x-i, b = y-j; return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b; }

export function szene(seed, w = 1280, h = 720, opt = {}) {
  const z = zufall(seed), g = Math.PI/180;
  const s = { z, w, h,
    seite: (opt.seite ?? z.zw(20, 48) * (z() < .5 ? -1 : 1)) * g, hoch: (opt.hoch ?? z.zw(-15, 22)) * g, roll: (opt.roll ?? z.zw(-5, 5)) * g,
    fuellung: opt.fuellung ?? z.zw(.72, .95), f: w * z.zw(.68, .95), k: z.zw(-.04, .03), k0: 0,
    licht: [z.zw(-.6, .6), z.zw(-1, -.3), 1], schatten: z.zw(.25, .6), hell: z.zw(.65, 1.1), verlauf: [z.zw(-.25,.25), z.zw(-.25,.25)],
    warm: z.zw(-.08, .1), rauschen: z.zw(1.5, 5), unschaerfe: z.zw(.4, 1.1), wand: [z.zw(40,220), z.zw(40,220), z.zw(40,220)],
    farben: [[z.zw(18,38), z.zw(18,36), z.zw(18,36)], [z.zw(195,225), z.zw(175,205), z.zw(130,165)], [z.zw(165,205), z.zw(20,45), z.zw(25,45)], [z.zw(5,35), z.zw(95,130), z.zw(50,80)]],
  };
  // Kamera: blickt auf die Scheibenmitte
  const cs = Math.cos(s.seite), ss = Math.sin(s.seite), ch = Math.cos(s.hoch), sh = Math.sin(s.hoch);
  const blick = [-ss*ch, sh, -cs*ch]; // Weltsystem: x rechts, y unten, z aus der Scheibe heraus
  let re = [cs, 0, -ss], un = [-(blick[1]*re[2]-blick[2]*re[1]), -(blick[2]*re[0]-blick[0]*re[2]), -(blick[0]*re[1]-blick[1]*re[0])];
  if (un[1] < 0) un = un.map(v => -v);
  const cr = Math.cos(s.roll), sr = Math.sin(s.roll);
  const X = re.map((v, i) => v*cr + un[i]*sr), Y = un.map((v, i) => v*cr - re[i]*sr);
  const D = s.f * 451 / (s.fuellung * h), cx = z.zw(-.04, .04)*w, cy = z.zw(-.02, .02)*h;
  s.D = D;
  const pr = (x, y, zz) => {
    const a = X[0]*x+X[1]*y+X[2]*zz, b = Y[0]*x+Y[1]*y+Y[2]*zz, c = blick[0]*x+blick[1]*y+blick[2]*zz + D;
    return [s.f*a/c + w/2 + cx, s.f*b/c + h/2 + cy, s.f/c];
  };
  const f = s.f, ox = w/2 + cx, oy = h/2 + cy;
  s.kal = { w, h, k: s.k, H: [f*X[0]+ox*blick[0], f*X[1]+ox*blick[1], ox*D, f*Y[0]+oy*blick[0], f*Y[1]+oy*blick[1], oy*D, blick[0], blick[1], D].map(v => v/D) };
  s.P = (x, y, zz) => { const p = pr(x, y, zz), q = verzerre(s.kal, p[0], p[1]); return [q[0], q[1], p[2]]; };
  s.fleck = Array.from({ length: 6 }, () => ({ x: z.zw(0,w), y: z.zw(0,h), a: z.zw(20,120), b: z.zw(20,120), c: [z.zw(0,255), z.zw(0,255), z.zw(0,255)] }));
  s.grund = grund(s); s.pfeile = [];
  return s;
}
const DRAHT = [R.bull, R.single, R.tInnen, R.tAussen, R.dInnen, R.dAussen];
function scheibenfarbe(s, x, y, o) {
  const r = Math.hypot(x, y);
  let c = s.farben[farbklasse(x, y)], n = .86 + .28 * rausch(x*1.7+500, y*1.7+500) * (.7 + .6*rausch(x*.05+90, y*.05+90));
  if (r > R.dAussen) { const w = Math.atan2(x, -y)*180/Math.PI + 369, in18 = Math.abs(w % 18 - 9); if (r > 184 && r < 208 && in18 < 3.6 && rausch(x*.25+77, y*.25+77) > .5) { o[0]=205;o[1]=205;o[2]=205; return; } }
  let d = 1e9;
  for (const q of DRAHT) d = Math.min(d, Math.abs(r-q));
  if (r > R.single && r < R.dAussen + 3) { const w = Math.atan2(x, -y)*180/Math.PI + 369, k = w % 18, e = Math.min(k, 18-k)*Math.PI/180; d = Math.min(d, Math.abs(r*Math.sin(e))); }
  if (d < .55) { const q = 95 + 110*rausch(x*.12+33, y*.12+9); o[0]=q;o[1]=q;o[2]=q*1.02; return; }
  o[0]=c[0]*n;o[1]=c[1]*n;o[2]=c[2]*n;
}
function grund(s) {
  const { w, h } = s, a = new Float32Array(w*h*3), o = [0,0,0], pos = new Float32Array(w*h*2);
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
    const i = v*w+u; let c0=0,c1=0,c2=0;
    for (let q = 0; q < 4; q++) {
      const uu = u + (q&1 ? .25 : -.25), vv = v + (q&2 ? .25 : -.25), [x, y] = zurScheibe(s.kal, uu, vv);
      if (q === 0) { pos[i*2]=x; pos[i*2+1]=y; }
      if (x*x + y*y < R.rand*R.rand) scheibenfarbe(s, x, y, o);
      else { o[0]=s.wand[0];o[1]=s.wand[1];o[2]=s.wand[2]; for (const f of s.fleck) if (Math.abs(uu-f.x)<f.a && Math.abs(vv-f.y)<f.b) { o[0]=f.c[0];o[1]=f.c[1];o[2]=f.c[2]; } }
      c0+=o[0];c1+=o[1];c2+=o[2];
    }
    const l = s.hell * (1 + s.verlauf[0]*(u/w*2-1) + s.verlauf[1]*(v/h*2-1)) / 4;
    a[i*3]=c0*l*(1+s.warm);a[i*3+1]=c1*l;a[i*3+2]=c2*l*(1-s.warm);
  }
  s.pos = pos; return a;
}
/** Zufälliger Pfeil mit Spitze bei x,y; tx,ty = Neigung */
export function pfeilArt(z) {
  const bunt = () => [z.zw(10,255), z.zw(10,255), z.zw(10,255)], grau = z.zw(40, 190);
  return { spitze: z.zw(20,30), barrel: z.zw(42,55), schaft: z.zw(28,46), flight: z.zw(34,46), rb: z.zw(2.9,3.8), breite: z.zw(14,20), kerbe: z.zw(.2,.6),
    cs: z() < .3 ? [35,35,38] : [150,150,155], cb: [grau, grau*z.zw(.85,1), grau*z.zw(.7,1)], cf: bunt(), cw: bunt() };
}
export function pfeil(z, x, y, art) { return { x, y, tx: z.norm()*.07, ty: .07 + z.norm()*.09, roll: z.zw(0, 1.57), art }; }

function maleP(s, img, p) {
  const { w, h, P } = s, a = p.art, L = a.spitze+a.barrel+a.schaft+a.flight*.92, n = Math.hypot(p.tx, p.ty, 1), d = [p.tx/n, p.ty/n, 1/n];
  // --- Schatten auf der Scheibe
  const lx = -s.licht[0]/s.licht[2], ly = -s.licht[1]/s.licht[2];
  const E = [p.x + d[0]*L + lx*d[2]*L, p.y + d[1]*L + ly*d[2]*L], sx = E[0]-p.x, sy = E[1]-p.y, sl = Math.hypot(sx, sy);
  let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;
  for (const q of [[p.x,p.y],E]) for (const [i,j] of [[-30,-30],[30,-30],[30,30],[-30,30]]) { const b = P(q[0]+i,q[1]+j,0); u0=Math.min(u0,b[0]);u1=Math.max(u1,b[0]);v0=Math.min(v0,b[1]);v1=Math.max(v1,b[1]); }
  for (let v = Math.max(0,v0|0); v < Math.min(h,v1); v++) for (let u = Math.max(0,u0|0); u < Math.min(w,u1); u++) {
    const i = v*w+u, X = s.pos[i*2]-p.x, Y = s.pos[i*2+1]-p.y, t = (X*sx+Y*sy)/(sl*sl); if (t < 0 || t > 1.02 || Math.hypot(s.pos[i*2], s.pos[i*2+1]) > R.rand) continue;
    const q = Math.abs(X*sy-Y*sx)/sl, l = t*L, r = l < a.spitze ? 1.1 : l < a.spitze+a.barrel ? a.rb : l < L-a.flight ? 2.4 : a.breite*.8, weich = .8 + l*.05;
    const st = Math.max(0, Math.min(1, (r + weich/2 - q)/weich)) * s.schatten * Math.min(1, 2*r/weich);
    if (st > 0) { img[i*3]*=1-st; img[i*3+1]*=1-st; img[i*3+2]*=1-st; }
  }
  const l0 = s.hell * (1 + .1*s.verlauf[0]), wa = [1+s.warm, 1, 1-s.warm];
  const setze = (i, c, l, al) => { for (let k = 0; k < 3; k++) img[i*3+k] = img[i*3+k]*(1-al) + c[k]*l*l0*wa[k]*al; };
  // --- Flights: vier Flügel
  const e1 = [1,0,-d[0]/d[2]], m1 = Math.hypot(...e1); e1.forEach((_, i) => e1[i] /= m1);
  const e2 = [d[1]*e1[2]-d[2]*e1[1], d[2]*e1[0]-d[0]*e1[2], d[0]*e1[1]-d[1]*e1[0]], s0 = L - a.flight;
  const pkt = (l, b, c, sn) => P(p.x+d[0]*l+(e1[0]*c+e2[0]*sn)*b, p.y+d[1]*l+(e1[1]*c+e2[1]*sn)*b, d[2]*l+(e1[2]*c+e2[2]*sn)*b);
  const fl = () => { for (let k = 0; k < 4; k++) {
    const c = Math.cos(p.roll+k*Math.PI/2), sn = Math.sin(p.roll+k*Math.PI/2);
    poly([pkt(s0,1.5,c,sn), pkt(s0+a.flight*a.kerbe*.6,a.breite,c,sn), pkt(L,a.breite,c,sn), pkt(L-a.flight*.1,1.5,c,sn)], a.cf, .6+.45*Math.abs(c*.5+sn*.8));
  } };
  const poly = (q, c, l) => {
    const x0 = Math.max(0, Math.floor(Math.min(...q.map(t=>t[0])))), x1 = Math.min(w-1, Math.ceil(Math.max(...q.map(t=>t[0])))), y0 = Math.max(0, Math.floor(Math.min(...q.map(t=>t[1])))), y1 = Math.min(h-1, Math.ceil(Math.max(...q.map(t=>t[1]))));
    for (let v = y0; v <= y1; v++) for (let u = x0; u <= x1; u++) { let n = 0;
      for (let k = 0; k < 4; k++) { const uu = u+(k&1?.25:-.25), vv = v+(k&2?.25:-.25); let in_ = false;
        for (let i = 0, j = 3; i < 4; j = i++) if ((q[i][1]>vv) !== (q[j][1]>vv) && uu < (q[j][0]-q[i][0])*(vv-q[i][1])/(q[j][1]-q[i][1])+q[i][0]) in_ = !in_;
        n += in_; }
      if (n) setze(v*w+u, c, l, n/4); }
  };
  fl();
  // --- Körper als Folge kurzer Kegelstümpfe
  const N = 160, al = new Map();
  for (let j = 0; j <= N; j++) {
    const l = L*.97*j/N, A = P(p.x+d[0]*l, p.y+d[1]*l, d[2]*l), l2 = l + L/N, B = P(p.x+d[0]*l2, p.y+d[1]*l2, d[2]*l2), dx = B[0]-A[0], dy = B[1]-A[1], ll = Math.hypot(dx,dy)||1e-6;
    let r, c; if (l < a.spitze) { r = 1.15; c = a.cs; } else if (l < a.spitze+a.barrel) { const t = (l-a.spitze)/a.barrel; r = a.rb*(t<.12 ? .5+t*4 : 1); c = (l*1.1|0)%2 ? a.cb : a.cb.map(v=>v*.7); } else { r = 2.4; c = a.cw; }
    const rp = r*A[2], R2 = rp + ll + 1;
    for (let v = Math.max(0,Math.floor(A[1]-R2)); v <= Math.min(h-1,A[1]+R2); v++) for (let u = Math.max(0,Math.floor(A[0]-R2)); u <= Math.min(w-1,A[0]+R2); u++) {
      const t = ((u-A[0])*dx+(v-A[1])*dy)/(ll*ll); if (t < -.3/ll || t > 1+.3/ll) continue;
      const q = ((u-A[0])*dy-(v-A[1])*dx)/ll, de = Math.max(0, Math.min(1, rp - Math.abs(q) + .5)); if (de <= 0) continue;
      const i = v*w+u, alt = al.get(i); if (alt && alt[0] >= de) continue;
      const m = q/Math.max(rp,.5); al.set(i, [de, c, .45 + .75*Math.exp(-((m+.35)**2)*4)]);
    }
  }
  for (const [i, [de, c, l]] of al) setze(i, c, l, de);
}
/** Fertiges RGBA-Bild. opt: verschiebung [dx,dy], gain, extra (Funktion auf Farbpuffer, z. B. Hand) */
export function rendere(s, opt = {}) {
  const { w, h } = s, img = s.grund.slice(), z = s.z;
  // Pfeile von hinten nach vorn
  for (const p of s.pfeile.slice().sort((a, b) => s.P(a.x,a.y,60)[2] - s.P(b.x,b.y,60)[2])) maleP(s, img, p);
  if (opt.extra) opt.extra(img, s);
  const out = new Uint8ClampedArray(w*h*4), e = Math.exp(-1/(2*s.unschaerfe**2)), n = 1+2*e, g = opt.gain ?? 1, tmp = new Float32Array(w*h*3);
  const [vx, vy] = opt.verschiebung ?? [0,0], ix = Math.floor(vx), iy = Math.floor(vy), ax = vx-ix, ay = vy-iy;
  // Trennbarer Filter: Unschärfe, zugleich Verschiebung um Bruchteile
  const kx = [e*(1-ax), (1-ax)+e*ax, e*(1-ax)+ax, e*ax].map(t=>t/n), ky = [e*(1-ay), (1-ay)+e*ay, e*(1-ay)+ay, e*ay].map(t=>t/n);
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) for (let c = 0; c < 3; c++) { let t = 0; for (let k = 0; k < 4; k++) t += kx[k]*img[(v*w+Math.min(w-1,Math.max(0,u+k-1+ix)))*3+c]; tmp[(v*w+u)*3+c] = t; }
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) { const i = v*w+u; const gr = z.norm()*s.rauschen*.7;
    for (let c = 0; c < 3; c++) { let t = 0; for (let k = 0; k < 4; k++) t += ky[k]*tmp[(Math.min(h-1,Math.max(0,v+k-1+iy))*w+u)*3+c]; out[i*4+c] = t*g + gr + z.norm()*s.rauschen*.7; } out[i*4+3] = 255; }
  return { w, h, data: out };
}
