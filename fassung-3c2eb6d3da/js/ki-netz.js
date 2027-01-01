// Neuronales Netz für die Pfeilspitzen (Knurl-Modell, siehe ki/LIZENZEN.txt). Läuft im Hintergrund auf dem Gerät, schickt nichts weg.
import { zumBild, zurScheibe } from './kamera-modell.js';
const N = 640, ANTEIL = .377 * N; // so groß erwartet das Netz die Scheibe: Außenkante Double-Ring vom Bildmittelpunkt
/** teile: { ort: Programmtext, wasm, modell } -> Funktion (bild, kal, ansicht) => { funde: [{ s, x, y }], ecken: [{ s, x, y } | null ×4] } in mm auf der Scheibe.
 *  ecken: Außenkante Double-Ring an den Drähten 5/20, 17/3, 8/11, 13/6 – so, wie das Netz sie im Bild sieht */
export async function startKi({ ort, wasm, modell }) {
  const adr = URL.createObjectURL(new Blob([ort], { type: 'text/javascript' })), O = await import(adr); URL.revokeObjectURL(adr);
  O.env.wasm.numThreads = 1; O.env.wasm.proxy = false; O.env.wasm.wasmBinary = wasm; O.env.logLevel = 'error';
  const netz = await O.InferenceSession.create(new Uint8Array(modell), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }), ein = new Float32Array(3 * N * N);
  const rechne = async () => { const t = new O.Tensor('float32', ein, [1, 3, N, N]), r = await netz.run({ image: t }); return [r.peaks.data, r.offsets.data]; };
  await rechne(); // einmal warmlaufen
  return async (b, kal, ansicht = 'front') => {
    let von, zu; // Netzbild -> Kamerabild, Netzbild -> Scheibe
    if (ansicht === 'front') { const s = 170 / ANTEIL; von = (p, q) => zumBild(kal, (p - N/2) * s, (q - N/2) * s); zu = (p, q) => [(p - N/2) * s, (q - N/2) * s]; }
    else { let a = 1e9, c = -1e9, d = 1e9, e = -1e9; for (let i = 0; i < 90; i++) { const w = i * Math.PI / 45, [u, v] = zumBild(kal, 170 * Math.cos(w), 170 * Math.sin(w)); a = Math.min(a, u); c = Math.max(c, u); d = Math.min(d, v); e = Math.max(e, v); }
      const cx = (a + c) / 2, cy = (d + e) / 2, sx = (c - a) / 2 / ANTEIL, sy = (e - d) / 2 / ANTEIL; von = (p, q) => [cx + (p - N/2) * sx, cy + (q - N/2) * sy]; zu = (p, q) => zurScheibe(kal, ...von(p, q)); }
    const D = b.data, W = b.w, H = b.h, F = N * N;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [u, v] = von(x + .5, y + .5), z = y * N + x; if (!(u >= 0 && v >= 0 && u < W - 1 && v < H - 1)) { ein[z] = ein[z + F] = ein[z + 2*F] = 0; continue; }
      const i = u | 0, j = v | 0, c = u - i, d = v - j, k = (j * W + i) * 4, g = (1 - c) * (1 - d) / 255, h = c * (1 - d) / 255, m = (1 - c) * d / 255, n = c * d / 255, l = k + 4 * W;
      for (let e = 0; e < 3; e++) ein[z + e * F] = D[k + e] * g + D[k + 4 + e] * h + D[l + e] * m + D[l + 4 + e] * n;
    }
    const [P, V] = await rechne(), G = 160, o = [];
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const z = j * G + i, s = P[4 * G * G + z]; if (s < .12) continue; const [x, y] = zu((i + V[z]) * 4, (j + V[G * G + z]) * 4); o.push({ s, x, y }); }
    const ecken = [0, 1, 2, 3].map(k => { let m = 0, z = 0; for (let q = 0; q < G * G; q++) if (P[k * G * G + q] > m) { m = P[k * G * G + q]; z = q; } if (m < .35) return null; const i = z % G, j = z / G | 0, [x, y] = zu((i + V[z]) * 4, (j + V[G * G + z]) * 4); return { s: m, x, y }; });
    return { funde: o.sort((a, c) => c.s - a.s), ecken };
  };
}
