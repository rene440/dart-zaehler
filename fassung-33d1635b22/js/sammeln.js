// Testbilder an den Macher der App schicken, damit die Erkennung besser wird. Nur nach ausdrücklicher Zustimmung, nur in der Webseiten-Fassung.
import { zumBild } from './kamera-modell.js';
import { speicher } from './speicher.js';
import { MIT_SERVER } from './netz.js';

/** Adresse der Google-Web-App (endet auf /exec). Leer = Sammeln ist aus, die App fragt dann auch niemanden. */
const ZIEL = '';
const test = ['localhost', '127.0.0.1'].includes(location.hostname) && localStorage.getItem('dart.sammelziel'), ziel = test || (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(ZIEL) ? ZIEL : '');
export const sammelnMoeglich = !MIT_SERVER && !!ziel;
/** Noch nie gefragt? */
export const sammelnFragen = () => sammelnMoeglich && speicher.optionen.sammeln === undefined;
export const sammelnAn = () => sammelnMoeglich && speicher.optionen.sammeln === true;

const JE_SPIEL = 80, reihe = []; let laeuft = false, schluss = false, pannen = 0, nr = 0, spiel = null, anzahl = 0;
/** Nur die Scheibe mit etwas Rand für die Pfeile, nicht das ganze Zimmer */
function ausschnitt(c, kal) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < 24; i++) { const w = i * Math.PI / 12, [u, v] = zumBild(kal, 222 * Math.sin(w), 222 * Math.cos(w)); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  const r = .22 * Math.max(x1 - x0, y1 - y0); x0 = Math.max(0, Math.floor(x0 - r)); y0 = Math.max(0, Math.floor(y0 - r)); x1 = Math.min(c.width, Math.ceil(x1 + r)); y1 = Math.min(c.height, Math.ceil(y1 + r)); if (!(x1 - x0 > 80 && y1 - y0 > 80)) return null;
  const a = document.createElement('canvas'); a.width = x1 - x0; a.height = y1 - y0; a.getContext('2d').drawImage(c, -x0, -y0); return { a, lage: { x0, y0, w: c.width, h: c.height } };
}
const wurfDaten = w => w && { f: w.f, x: w.x, y: w.y, auto: w.auto, unsicher: w.unsicher, alt: w.alt, korrigiert: w.korrigiert };
/** Ein Bild (oder nur eine Korrektur) einreihen. Ohne bekannte Scheibenlage wird nie ein Bild geschickt. */
export function sammle(typ, kamera, sitzung, mehr = {}, mitBild = true) {
  if (!sammelnAn() || schluss || !sitzung) return; if (spiel !== sitzung) { spiel = sitzung; anzahl = 0; nr = 0; } if (++anzahl > JE_SPIEL || reihe.length >= 6) return;
  const kal = kamera?.info?.kal, daten = { typ, t: Date.now(), index: mehr.index, wurf: wurfDaten(mehr.wurf), geloescht: mehr.geloescht }, eintrag = { sitzung, geraet: speicher.geraet, nr: ++nr, daten };
  if (!mitBild) { reihe.push(eintrag); return leeren(); }
  const c = document.createElement('canvas'); if (!kal || !kamera.zeichne(c) || c.width !== kal.w) return; const s = ausschnitt(c, kal); if (!s) return;
  daten.lage = s.lage; daten.kal = { H: [...kal.H], k: kal.k, w: kal.w, h: kal.h };
  s.a.toBlob(b => { if (!b) return; const l = new FileReader(); l.onload = () => { eintrag.bild = String(l.result).split(',')[1]; reihe.push(eintrag); leeren(); }; l.readAsDataURL(b); }, 'image/jpeg', .86);
}
async function leeren() {
  if (laeuft) return; laeuft = true;
  while (reihe.length && sammelnAn() && !schluss) { const e = reihe.shift(); try { const a = await (await fetch(ziel, { method: 'POST', body: JSON.stringify(e), credentials: 'omit', referrerPolicy: 'no-referrer' })).json(); pannen = 0; if (a.grund === 'voll') schluss = true; } catch { if (++pannen >= 3) schluss = true; } }
  if (!sammelnAn()) reihe.length = 0; laeuft = false;
}
