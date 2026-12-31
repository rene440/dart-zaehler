// Web Worker: hält die Bildverarbeitung von der Bedienoberfläche fern
import { Waechter } from './waechter.js';
const w = new Waechter(); let letztes = null;
onmessage = e => { const m = e.data; if (m.typ === 'hallo') return postMessage({ hallo: 1 }); let antwort = { typ: m.typ, id: m.id };
  try {
    if (m.typ === 'bild') { letztes = { w: m.w, h: m.h, data: new Uint8ClampedArray(m.buf) }; const t0 = performance.now(); antwort.ereignisse = w.bild(letztes, m.t); antwort.bewegt = w.bewegt; antwort.unruhig = w.unruhig; antwort.pfeile = w.pfeile.length; antwort.phase = w.phase; antwort.ms = performance.now() - t0; if (antwort.ereignisse.length) antwort.info = w.info(); }
    else if (m.typ === 'suche') { antwort.info = letztes ? w.suche(letztes) : null; antwort.gefunden = !!letztes && w.gefunden; }
    else if (m.typ === 'punkte') { antwort.info = letztes ? w.vierPunkte(letztes, m.punkte) : null; antwort.grob = w.grobKal; }
    else if (m.typ === 'drehen') antwort.info = w.drehen(m.n);
    else if (m.typ === 'neustart') w.neuStart();
    else if (m.typ === 'vergiss') w.setzeKal(null);
  } catch (f) { antwort.fehler = String(f.stack || f); }
  postMessage(antwort);
};
