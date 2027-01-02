// Web Worker: hält die Bildverarbeitung von der Bedienoberfläche fern
import { KiWaechter } from './ki-waechter.js';
import { startKi } from './ki-netz.js';
const w = new KiWaechter(); let letztes = null;
onmessage = async e => { const m = e.data; if (m.typ === 'hallo') return postMessage({ hallo: 1 }); let antwort = { typ: m.typ, id: m.id };
  try {
    if (m.typ === 'bild') { letztes = { w: m.w, h: m.h, data: new Uint8ClampedArray(m.buf) }; const t0 = performance.now(); try { antwort.ereignisse = await w.bild(letztes, m.t); } catch (f) { if (!w.ki) throw f; w.ki = null; antwort.ereignisse = []; antwort.kiFehler = String(f.stack || f); } antwort.bewegt = w.bewegt; antwort.unruhig = w.unruhig; antwort.pfeile = w.pfeile.length; antwort.phase = w.phase; antwort.eilig = !!w.ki && w.versuch > 0 && w.versuch < 3; antwort.ms = performance.now() - t0; if (w.kal) antwort.info = w.info(); }
    else if (m.typ === 'ki') { const t0 = performance.now(); w.ki = await startKi(m.teile); antwort.ms = performance.now() - t0; }
    else if (m.typ === 'suche') { antwort.info = letztes ? w.suche(letztes) : null; antwort.gefunden = !!letztes && w.gefunden; }
    else if (m.typ === 'punkte') { antwort.info = letztes ? w.vierPunkte(letztes, m.punkte) : null; antwort.grob = w.grobKal; }
    else if (m.typ === 'drehen') antwort.info = w.drehen(m.n);
    else if (m.typ === 'neustart') w.neuStart();
    else if (m.typ === 'vergiss') w.setzeKal(null);
  } catch (f) { antwort.fehler = String(f.stack || f); }
  postMessage(antwort);
};
