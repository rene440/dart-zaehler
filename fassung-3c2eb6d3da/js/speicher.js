// Dauerhafte Daten auf diesem Gerät: Spieler/Einstellungen im localStorage, Spiele in IndexedDB
const lies = (k, s) => { try { return JSON.parse(localStorage.getItem('dart.' + k)) ?? s; } catch { return s; } };
const schreib = (k, v) => { try { v == null ? localStorage.removeItem('dart.' + k) : localStorage.setItem('dart.' + k, JSON.stringify(v)); } catch {} };
export const neuId = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
export const FARBEN = ['#e0b84c', '#4aa3df', '#e2725b', '#6cc08b', '#b58ae0', '#e58fb8', '#8fc7c4', '#c9c2b0'];
export const speicher = {
  get spieler() { return lies('spieler', []); }, set spieler(v) { schreib('spieler', v); },
  get entfernt() { return lies('entfernt', []); }, set entfernt(v) { schreib('entfernt', v); },
  get wahl() { return lies('wahl', []); }, set wahl(v) { schreib('wahl', v); },
  get cfg() { return lies('cfg', {}); }, set cfg(v) { schreib('cfg', v); },
  get optionen() { return { ton: true, hd: true, senden: true, raum: 'HEIM', brett: 'Scheibe 1', ...lies('optionen', {}) }; }, set optionen(v) { schreib('optionen', v); },
  get laufend() { return lies('laufend', null); }, set laufend(v) { schreib('laufend', v); },
  get geraet() { let g = lies('geraet', null); if (!g) schreib('geraet', g = neuId()); return g; },
};
let db; const auf = () => db ||= new Promise((ja, nein) => { const r = indexedDB.open('dart', 1); r.onupgradeneeded = () => r.result.createObjectStore('spiele', { keyPath: 'id' }); r.onsuccess = () => ja(r.result); r.onerror = () => nein(r.error); });
const tu = async (art, fn) => { const d = await auf(); return new Promise((ja, nein) => { const t = d.transaction('spiele', art), r = fn(t.objectStore('spiele')); t.oncomplete = () => ja(r?.result); t.onerror = () => nein(t.error); }); };
export const spiele = { alle: () => tu('readonly', s => s.getAll()), sichern: g => tu('readwrite', s => s.put(g)), loeschen: id => tu('readwrite', s => s.delete(id)) };
export async function sicherung() { return JSON.stringify({ art: 'dart-zaehler', version: 1, spieler: speicher.spieler, spiele: await spiele.alle() }); }
export async function einspielen(text) {
  const d = JSON.parse(text); if (d.art !== 'dart-zaehler' || !Array.isArray(d.spieler) || !Array.isArray(d.spiele)) throw Error('Das ist keine Dart-Zähler-Sicherung.');
  const da = new Map(speicher.spieler.map(s => [s.id, s])); for (const s of d.spieler) if (typeof s?.id === 'string' && !da.has(s.id)) da.set(s.id, { id: s.id, name: String(s.name).slice(0, 20), farbe: /^#[0-9a-f]{6}$/i.test(s.farbe) ? s.farbe : FARBEN[0] });
  speicher.spieler = [...da.values()]; let n = 0; for (const g of d.spiele) if (typeof g?.id === 'string' && g.cfg?.spieler && Array.isArray(g.wuerfe)) { await spiele.sichern(g); n++; } return n;
}
