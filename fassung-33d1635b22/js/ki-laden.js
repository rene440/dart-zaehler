// Holt das Erkennungsmodell einmal (rund 27 MB) und behält es auf dem Gerät
const DATEIEN = { ort: 'ort.wasm.bundle.min.mjs', wasm: 'ort-wasm-simd-threaded.wasm', modell: 'knurl-darts-0.5.0.onnx' }, LAGER = 'dart-ki-0.5.0';
let laeuft = null;
async function hole(name) {
  const adr = new URL('ki/' + name, document.baseURI).href; let lager = null; try { lager = await caches.open(LAGER); const r = await lager.match(adr); if (r) return r; } catch {}
  const r = await fetch(adr); if (!r.ok) throw Error(`${name}: ${r.status}`); try { await lager?.put(adr, r.clone()); } catch {} return r;
}
export function ladeKi() {
  return laeuft ||= (async () => { try { for (const k of await caches.keys()) if (k.startsWith('dart-ki-') && k !== LAGER) await caches.delete(k); } catch {}
    const [ort, wasm, modell] = await Promise.all([hole(DATEIEN.ort).then(r => r.text()), hole(DATEIEN.wasm).then(r => r.arrayBuffer()), hole(DATEIEN.modell).then(r => r.arrayBuffer())]); return { ort, wasm, modell }; })().catch(e => { laeuft = null; throw e; }).then(d => { laeuft = null; return d; });
}
