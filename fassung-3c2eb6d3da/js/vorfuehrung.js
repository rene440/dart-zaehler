// Worker für den Vorführmodus: künstliche Scheibe, auf die per Knopfdruck geworfen wird
import { szene, rendere, pfeil, pfeilArt, zufall } from './simulator.js';
import { mitte } from './scheibe.js';
import { vonId } from './spiel.js';
let S, art; const z = zufall(Date.now() & 0xffffffff);
const zeig = opt => { const b = rendere(S, opt); postMessage({ w: b.w, h: b.h, data: b.data }, [b.data.buffer]); };
onmessage = e => { const m = e.data; if (m.typ === 'hallo') return postMessage({ hallo: 1 });
  if (m.typ === 'start') { S = szene(21, 960, 540, { seite: 36, hoch: 4, roll: 1, fuellung: .93 }); S.fleck = []; S.wand = [96, 92, 86]; S.rauschen = 2; S.verlauf = [.1, -.1]; S.hell = 1; S = Object.assign(szene2(S), {}); art = { ...pfeilArt(z), cs: [165, 165, 170], cb: [150, 150, 155], cf: [214, 60, 50], cw: [30, 60, 160] }; zeig(); }
  if (m.typ === 'wurf') { const p = m.ziel ? mitte(vonId(m.ziel)) : [0, -103], s = m.streuung ?? 18; if (S.pfeile.length < 3) S.pfeile.push(pfeil(z, p[0] + z.norm() * s, p[1] + z.norm() * s, art)); zeig(); }
  if (m.typ === 'leer') { S.pfeile = []; zeig(); }
};
// Hintergrund mit den ruhigeren Werten neu berechnen
function szene2(s) { const w = s.w, h = s.h; for (let i = 0; i < w * h; i++) { const x = s.pos[i * 2], y = s.pos[i * 2 + 1]; if (x * x + y * y > 225.5 * 225.5) { s.grund[i * 3] = 88; s.grund[i * 3 + 1] = 84; s.grund[i * 3 + 2] = 78; } } return s; }
