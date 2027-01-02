import { speicher, spiele, neuId, FARBEN, sicherung, einspielen } from './speicher.js';
import { MODI, TURNIERMODI, STANDARD, rechne, vonId, zahlenVerteilen } from './spiel.js';
import { mitte, sprich, R, feld } from './scheibe.js';
import { zumBild } from './kamera-modell.js';
import { sammle, sammelnMoeglich, sammelnFragen, sammelnAn } from './sammeln.js';
import { scheibenfoto, fotoFeld } from './foto.js';
import { effekt, effektVon } from './effekt.js';
import { Kamera } from './kamera.js';
import { Netz, praefix, raumCode, MIT_SERVER, teilenMoeglich } from './netz.js';
import { qrSvg } from './qr.js';
import { h, farbe, komma, brett, tafel, wurfleiste, treffer, meldung, ansicht, heatBild, ort } from './ansicht.js';
import { auswerten } from './statistik.js';
import { neuesTurnier, spielbar } from './turnier.js';
import { turnierStand, planHtml, tabelleHtml, siegerName } from './turnier-ansicht.js';

const $ = (s, w = document) => w.querySelector(s), seite = $('#seite'), blatt = $('#blatt');
const S = { seite: 'start', spiel: null, seitLeer: 0, kamera: null, kamAn: false, demo: false, netz: null, bilder: {}, st: { spieler: null, zeit: 'alle' } };
let cfg = { ...STANDARD, ...speicher.cfg }, uhrHinweis;
function hinweis(t, ms = 2600) { const e = $('#hinweis'); e.textContent = t; e.classList.add('an'); clearTimeout(uhrHinweis); uhrHinweis = setTimeout(() => e.classList.remove('an'), ms); }
function sag(t) { if (!speicher.optionen.ton || !window.speechSynthesis) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; u.rate = 1.08; speechSynthesis.speak(u); }
const opt = o => { speicher.optionen = { ...speicher.optionen, ...o }; };
const knopf = (tat, text, kl = '', d = '') => `<button class="k ${kl}" data-tat="${tat}" ${d}>${text}</button>`;
const waehler = (feld, werte) => `<div role="group">${werte.map(([w, t]) => `<button data-tat="cfg" data-feld="${feld}" data-w="${w}" aria-pressed="${String(cfg[feld]) === String(w)}">${t}</button>`).join('')}</div>`;
const spielerChips = (tat, an) => speicher.spieler.map(s => { const i = an.indexOf(s.id); return `<button class="chip" data-tat="${tat}" data-id="${s.id}" aria-pressed="${i >= 0}" style="--f:${farbe(s.farbe)}"><i></i>${h(s.name)}${i >= 0 && an.length > 1 && tat === 'waehle' ? `<b>${i + 1}</b>` : ''}</button>`; }).join('');

// ---------- Netz
function verbinde() { S.netz?.zu(); S.netz = new Netz(speicher.optionen.raum); S.netz.beiEnde = () => hinweis('Das Turnier wurde beendet', 5000); S.netz.an(() => { onlineAbgleich(); if (['turnier', 'online'].includes(S.seite) && !blatt.open && document.activeElement?.tagName !== 'INPUT') male(); }); }
let sendeUhr; function sende(bild) {
  if (!MIT_SERVER || !S.netz || !speicher.optionen.senden) return; const g = speicher.geraet;
  if (bild !== undefined) S.netz.setze({ ['bild/' + g]: bild }); clearTimeout(sendeUhr);
  sendeUhr = setTimeout(() => { if (S.spiel) S.netz.setze({ ['brett/' + g]: { name: speicher.optionen.brett, t: Date.now(), v: blick(), spiel: S.spiel.id, nr: S.spiel.wuerfe.length, effekt: effektVon(stand()) } }); }, 60);
}
const abmelden = () => S.netz?.setze({ ['brett/' + speicher.geraet]: null, ['bild/' + speicher.geraet]: null });

// ---------- Spielablauf
const blick = () => ansicht(S.spiel.cfg, S.spiel.wuerfe, S.kamAn && S.seitLeer > 0);
const stand = () => rechne(S.spiel.cfg, S.spiel.wuerfe);
const meinZug = st => !S.spiel.besitzer || S.spiel.besitzer[st.spieler[st.dran].id] === speicher.geraet;
const regelText = m => `<ul class="regeln">${MODI[m].regeln.map(r => `<li>${r}</li>`).join('')}</ul>`;
function starte(c, mehr = {}) {
  c = zahlenVerteilen(c);
  S.spiel = { id: neuId(12), start: Date.now(), cfg: c, wuerfe: [], ...mehr }; S.seitLeer = 0; S.bilder = {}; speicher.laufend = S.spiel; sag(`${c.spieler[0].name} beginnt`); sende(null);
}
/** Hat inzwischen eine andere Scheibe diese Paarung übernommen (nach „Freigeben“)? Dann zählt deren Spiel. */
const paarungWeg = g => { const d = S.netz.daten, b = d[`belegt/${g.turnier}/${g.match}`]; return b ? b.geraet !== speicher.geraet : !g.gemeldet && !!d[`erg/${g.turnier}/${g.match}`]; };
/** Turnierergebnis eintragen oder nach „Rückgängig“ wieder herausnehmen; nie ein fremdes anfassen */
function turnierMelden(g, st) {
  if (!g.match) return; const erg = `erg/${g.turnier}/${g.match}`, belegt = `belegt/${g.turnier}/${g.match}`;
  if (st.fertig && st.sieger != null) { if (paarungWeg(g)) return hinweis('Diese Paarung wurde an einer anderen Scheibe gespielt. Dein Ergebnis zählt nicht fürs Turnier.', 6000); const [a, b] = st.spieler; g.gemeldet = true; S.netz.setze({ [erg]: { sieger: st.spieler[st.sieger].id, legsA: a.legs, legsB: b.legs }, [belegt]: null }); }
  else if (g.gemeldet) { g.gemeldet = false; S.netz.setze({ [erg]: null, [belegt]: { brett: speicher.optionen.brett, geraet: speicher.geraet, t: Date.now() } }); }
}
function geaendert(vorher) {
  const g = S.spiel, st = stand(); turnierMelden(g, st); speicher.laufend = g; const n = g.wuerfe.filter(w => !w.ende).length; if (st.fertig || g.gesichert) { g.gesichert = true; if (n) spiele.sichern(saeubern(g)).catch(() => hinweis('Spiel konnte nicht gespeichert werden')); }
  if (vorher) { sprichStand(st); effekt(st); } probeSpiel(); sende(); if (S.seite === 'spiel') male();
}
const saeubern = g => ({ id: g.id, start: g.start, ende: Date.now(), cfg: g.cfg, wuerfe: g.wuerfe.map(({ g: _, ...w }) => w) });
function sprichStand(st) {
  const m = st.meldung; if (!m) return; const n = st.spieler[m.spieler]?.name, l = st.aufnahmen.at(-1), w = l?.wuerfe.at(-1)?.feld;
  if (m.art === 'wurf') sag(sprich(m.feld)); else if (m.art === 'bust') sag('Überworfen'); else if (m.art === 'aufnahme') sag(['x01', 'punkte', 'rauswerfen', 'letzter', 'shanghai', 'halbieren', 'bob27'].includes(st.modus) ? `${w && !l.wuerfe.at(-1).ersatz ? sprich(w) + '. ' : ''}${l.punkte === 180 ? 'Einhundertachtzig!' : l.punkte + ' Punkte'}` : w ? sprich(w) : ''); else if (m.art === 'leg') sag(`Leg für ${n}`); else if (m.art === 'spiel') sag(`${st.zusatz === 'Shanghai!' ? 'Shanghai! ' : ''}${n} gewinnt das Spiel`); else if (m.art === 'vorbei') sag('Spiel vorbei'); else sag('Unentschieden');
}
function setzeWurf(i, w) { const g = S.spiel; if (g.besitzer) { w.g = speicher.geraet; S.netz.setze({ [`w/${g.id}/${String(i).padStart(4, '0')}`]: w }); } g.wuerfe[i] = w; }
function wurf(w, bild) {
  const g = S.spiel, st = stand(); if (st.fertig) return; if (!meinZug(st)) return hinweis(`${st.spieler[st.dran].name} ist dran`);
  if (S.kamAn && w.auto && S.seitLeer > 0 && !st.aufnahme.length) return hinweis('Erst die Pfeile ziehen');
  const i = g.wuerfe.length; setzeWurf(i, { t: Date.now(), ...w }); if (S.kamAn) merke('wurf'); if (S.kamAn) probe('wurf', { index: i, wurf: w }); if (S.kamAn && w.auto) S.seitLeer++; if (bild) { S.bilder[i] = bild; if (S.kamAn && w.auto) bild.foto = jetztFoto(bild.kal); const alt = Object.keys(S.bilder).filter(k => S.bilder[k].foto); for (const k of alt.slice(0, -9)) delete S.bilder[k].foto; } geaendert(true); if (bild && MIT_SERVER) sende(jpeg(bild));
}
function aufnahmeEnde(leer) { const st = stand(); if (st.fertig || !meinZug(st) || (!st.aufnahme.length && !leer)) return; setzeWurf(S.spiel.wuerfe.length, { ende: true, leer: !!leer }); geaendert(true); }
function naechsteLaeuft(g) { const d = S.netz.daten; if (!g.match || d.turnier?.id !== g.turnier || !d[`erg/${g.turnier}/${g.match}`]) return false; const z = d.turnier.spiele.find(m => m.id === g.match)?.weiter?.[0]; return !!z && !!(d[`belegt/${g.turnier}/${z}`] || d[`erg/${g.turnier}/${z}`]); }
function zurueck() { const g = S.spiel, l = g.wuerfe.at(-1); if (!l) return; if (naechsteLaeuft(g)) return hinweis('Das nächste Spiel des Siegers läuft schon', 4000); if (g.besitzer) { if (l.g !== speicher.geraet) return hinweis('Der letzte Wurf kam vom Mitspieler'); S.netz.setze({ [`w/${g.id}/${String(g.wuerfe.length - 1).padStart(4, '0')}`]: null }); } g.wuerfe.pop(); if (!l.ende && l.auto) S.seitLeer = Math.max(0, S.seitLeer - 1); if (l.ende || !l.auto) S.seitLeer = 0; geaendert(); }
async function spielEnde() { const g = S.spiel; if (g && g.wuerfe.some(w => !w.ende)) try { await spiele.sichern(saeubern(g)); } catch {} if (g?.match && !stand().fertig && !paarungWeg(g)) S.netz.setze({ [`belegt/${g.turnier}/${g.match}`]: null }); const ziel = g?.match ? 'turnier' : g?.besitzer ? 'online' : 'start'; if (g?.besitzer) S.verlassen = g.id; S.spiel = null; speicher.laufend = null; abmelden(); await S.kamera?.stopp(); S.kamAn = false; zu(ziel); }

// ---------- Kamera
function kamera() { return S.kamera ||= Object.assign(new Kamera(ereignis), { darfSparen: () => S.seite !== 'kamera', gemaechlich: () => S.seite === 'kamera' }); }
function ereignis(e) {
  if (e.typ !== 'takt' || performance.now() - S.kamera.regung < 1000) hell(e.typ !== 'takt');
  if (e.typ === 'takt') { const p = $('#kampunkt'), t = $('#kamtext'), jetzt = Date.now(), k = S.kamera; if (!k.unruhig) S.ruhig = jetzt; const lang = jetzt - (S.ruhig ||= jetzt) > 6000; if (p) p.className = 'punkt ' + (k.info && !lang ? 'gut' : 'weg'); if (t && S.kamAn) t.textContent = !k.info ? 'Kamera' : lang ? 'Unruhig' : k.unruhig ? 'Bewegung' : k.phase === 'abraeumen' || S.seitLeer >= 3 ? 'Pfeile ziehen' : 'Bereit';
    if (lang && S.kamAn && S.seite === 'spiel' && jetzt - (S.gewarnt || 0) > 30000) { S.gewarnt = jetzt; merke('unruhig'); probe('unruhig'); hinweis('Das Bild ist unruhig. Stell das Handy fester oder mach mehr Licht.', 6000); } return; }
  if (e.typ === 'ki') { S.kiSeit = Date.now(); return kiStand(); }
  if (e.typ === 'diagnose') { const { typ, ...m } = e; return diagnose(e.was, m); }
  if (e.typ === 'verloren') diagnose('verloren', { grund: e.grund }); if (e.typ === 'fehler') diagnose('fehler', { text: e.text });
  if (e.typ === 'fehler') return hinweis(e.text, 6000);
  if (e.typ === 'kamera-aus') { S.kamAn = false; return hinweis('Die Kamera wurde beendet', 5000); }
  if (S.seite !== 'spiel' || !S.spiel || !S.kamAn) return;
  if (e.typ === 'unklar') { merke('unklar'); hinweis('Kein Pfeil erkannt. Steckt einer? Dann „Wurf eintragen“.', 5000); }
  if (['unklar', 'leer', 'kamera-bewegt', 'licht-geaendert', 'verdeckt'].includes(e.typ)) probe(e.typ);
  if (e.typ === 'pfeil') wurf({ f: e.feld.id, x: Math.round(e.x * 10) / 10, y: Math.round(e.y * 10) / 10, auto: true, ...(e.unsicher ? { unsicher: true, alt: e.alternativ.id } : {}) }, e.ausschnitt);
  else if (e.typ === 'leer') { const hatte = S.seitLeer > 0; S.seitLeer = 0; if (hatte && stand().aufnahme.length) aufnahmeEnde(); else { male(); sende(); } }
  else if (e.typ === 'kamera-bewegt') { hinweis('Handy hat sich bewegt – Scheibe neu ausgerichtet', 4000); }
  else if (e.typ === 'verdeckt') hinweis('Scheibe nicht zu sehen', 4000);
  else if (e.typ === 'verloren') { hinweis((e.grund || 'Bild gedreht') + ' – Scheibe wird neu gesucht', 4000); S.kamAn = false; autoFrisch(); zu('kamera'); }
}
// ---------- Schonen: bei Pausen Bildschirm dunkel, nach langer Pause Kamera aus
S.schon = { dunkel: 45e3, aus: 600e3 }; let schonTakt = 0, zuletztAktiv = Date.now(), weckTipp = 0;
function hell(aktiv = true) { if (aktiv) zuletztAktiv = Date.now(); document.body.classList.remove('dunkel'); }
function schonen() {
  const jetzt = Date.now(), pause = jetzt - schonTakt > 15e3; schonTakt = jetzt; if (pause && !document.hidden) return hell(); // gerade erst zurück aus Sperre oder anderer App
  const k = S.kamera; if (!k?.an || !['spiel', 'kamera'].includes(S.seite)) return; const still = Math.min(Date.now() - zuletztAktiv, S.seite === 'spiel' ? performance.now() - k.regung : Infinity);
  if (still > S.schon.aus) { hell(); k.stopp(); S.pause = S.kamAn; S.kamAn = false; autoAnhalten(); blatt.close(); male(); } else if (still > S.schon.dunkel && S.kamAn && S.seite === 'spiel' && !blatt.open && speicher.optionen.dunkel !== false) document.body.classList.add('dunkel');
}
setInterval(schonen, 5000);
document.addEventListener('pointerdown', e => { const war = document.body.classList.contains('dunkel'); hell(); if (war) { e.preventDefault(); e.stopPropagation(); weckTipp = Date.now(); } }, true);
document.addEventListener('click', e => { if (Date.now() - weckTipp < 700) { weckTipp = 0; e.preventDefault(); e.stopPropagation(); } }, true); // der Tipp zum Aufwecken drückt keinen Knopf
document.addEventListener('keydown', () => hell(), true);
function aufLeinwand(b, ohne) { const c = document.createElement('canvas'); c.width = c.height = b.g; const g = c.getContext('2d'); g.putImageData(new ImageData(b.d, b.g, b.g), 0, 0); if (ohne) return c; g.lineWidth = Math.max(1.5, b.g / 90); for (const [f, o] of [['#000', 1], ['#fff', 0]]) { g.strokeStyle = f; g.beginPath(); g.arc(b.x + o, b.y + o, b.g / 16, 0, 7); g.stroke(); } return c; }
function jpeg(b) { const q = aufLeinwand(b), c = document.createElement('canvas'); c.width = c.height = 220; c.getContext('2d').drawImage(q, 0, 0, 220, 220); return c.toDataURL('image/jpeg', .75); }
// ---------- Testaufnahme: Kamerabilder und Ergebnis zum Nachprüfen an den eigenen PC (nur wenn der Dart-Server das anbietet)
let probeMoeglich = false, probeNr = 0; if (MIT_SERVER) fetch('api/info').then(r => r.json()).then(i => { probeMoeglich = !!i.probe; if (S.seite === 'kamera') male(); }).catch(() => {});
const probeAn = () => probeMoeglich && speicher.optionen.probe !== false && S.spiel && S.kamera?.an && (!S.demo || S.probeDemo);
function probe(typ, mehr = {}, mitBild = true) {
  if (sammelnMoeglich && !S.demo && S.kamera?.an && ['start', 'wurf', 'unklar', 'leer', 'kamera-bewegt', 'licht-geaendert'].includes(typ)) sammle(typ, S.kamera, S.spiel?.id, mehr);
  if (!probeAn()) return; const k = S.kamera, daten = { typ, t: Date.now(), info: k.info, masse: k.masse, ms: k.ms, geraet: navigator.userAgent, ...mehr }; let bild = null;
  if (mitBild) { const c = document.createElement('canvas'); if (k.zeichne(c)) bild = c.toDataURL('image/jpeg', .92); c.width = 0; }
  fetch('api/probe', { method: 'POST', body: JSON.stringify({ sitzung: S.spiel.id, nr: ++probeNr, daten, bild }) }).catch(() => {});
}
/** Technische Meldungen an den eigenen Dart-Server, damit sich Fehler auf dem Handy finden lassen */
let diagnosen = 0; function diagnose(was, mehr = {}) { if (!MIT_SERVER || speicher.optionen.probe === false || ++diagnosen > 60) return; fetch('api/probe', { method: 'POST', body: JSON.stringify({ sitzung: 'geraet' + speicher.geraet, nr: Math.floor(Date.now() / 100) % 90000 + 1, daten: { typ: 'diagnose', was, t: Date.now(), geraet: navigator.userAgent, seite: S.seite, ...mehr } }) }).catch(() => {}); }
addEventListener('error', e => diagnose('fehler', { text: e.message, ort: `${e.filename}:${e.lineno}` })); addEventListener('unhandledrejection', e => diagnose('fehler', { text: String(e.reason?.stack || e.reason) }));
/** Spieler umbenennen oder aus der Auswahl nehmen; gespielte Spiele bleiben erhalten */
function spielerListe(aendern) {
  blatt.innerHTML = `<div class="kopf"><h1>Spieler</h1><button class="k leise" data-tat="blattzu">Fertig</button></div>${speicher.spieler.map(s => aendern === s.id
    ? `<form class="reihe spzeile" data-form="spname" data-id="${s.id}"><input type="text" name="name" maxlength="20" value="${h(s.name)}" aria-label="Neuer Name für ${h(s.name)}" autocomplete="off" style="flex:1;min-width:0"><button class="k">Speichern</button></form>`
    : `<div class="spzeile"><i style="background:${farbe(s.farbe)}"></i><b>${h(s.name)}</b><button class="k leise" data-tat="spname" data-id="${s.id}" aria-label="${h(s.name)} umbenennen">Umbenennen</button><button class="k leise" data-tat="spweg" data-id="${s.id}" aria-label="${h(s.name)} entfernen">Entfernen</button></div>`).join('')}`;
  blatt.querySelector('input[name=name]')?.focus();
}
/** Die letzten Bilder nur im Arbeitsspeicher des Handys halten, damit man sie auf Wunsch selbst weitergeben kann */
const proben = []; function merke(typ) { const k = S.kamera; if (!k?.an || !S.spiel) return; const c = document.createElement('canvas'); if (!k.zeichne(c)) return; const w = S.spiel.wuerfe.at(-1)?.f || ''; c.toBlob(b => { c.width = 0; if (!b) return; proben.push(new File([b], `dart-${String(++probeNr).padStart(3, '0')}-${typ}${typ === 'wurf' ? '-' + w : ''}.jpg`, { type: 'image/jpeg' })); if (proben.length > 16) proben.shift(); }, 'image/jpeg', .9); }
async function bilderTeilen() {
  merke('jetzt'); await new Promise(r => setTimeout(r, 400)); if (!proben.length) return hinweis('Noch keine Bilder da');
  if (navigator.canShare?.({ files: proben })) { try { await navigator.share({ files: [...proben], title: 'Dart-Testbilder' }); } catch (e) { if (e.name !== 'AbortError') hinweis('Teilen hat nicht geklappt'); } return; }
  for (const f of proben) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); }
}
const probeSpiel = () => probe('spielstand', { modus: S.spiel?.cfg.modus, wuerfe: S.spiel?.wuerfe }, false);
function autoFrisch() { clearInterval(startUhr); startUhr = null; S.auto = true; S.gleich = 0; S.letzteLage = null; S.fehlsuche = 0; }
async function kameraStart(demo) { hell(); S.pause = false; if (!demo && sammelnFragen()) return frageSammeln(); autoFrisch(); try { S.demo = demo; await kamera().start({ demo, hd: speicher.optionen.hd }); S.kamFehler = null; if (!demo) opt({ kamOk: true }); } catch (e) { S.kamFehler = e.message; diagnose('fehler', { text: e.message }); } if (S.seite === 'kamera') male(); }
let suchUhr, malUhr, startUhr = null;
/** Lage der Scheibe im Bild als Vergleichspunkte */
const lagePunkte = k => [[0, 0], [170, 0], [-170, 0], [0, 170], [0, -170]].flatMap(([x, y]) => zumBild(k, x, y));
function autoAnhalten(aus = true) { clearInterval(startUhr); startUhr = null; if (aus) S.auto = false; S.gleich = 0; const b = $('#kauto'); if (b) b.hidden = true; }
/** Anzeige, ob das neuronale Netz schon da ist; der automatische Start wartet darauf höchstens 45 s */
const kiLaedt = () => S.kamera?.ki === 'laedt' && Date.now() - S.kiSeit < 45000;
function kiStand() { const e = $('#kki'), s = S.kamera?.ki; if (e) e.textContent = s === 'laedt' ? 'Pfeilerkennung wird geladen (beim ersten Mal rund 27 MB) …' : s === 'an' ? 'Pfeilerkennung bereit.' : s === 'aus' ? 'Die neue Pfeilerkennung ließ sich nicht laden. Es zählt die einfache Erkennung.' : ''; }
function autoPruefen(gefunden) {
  const k = S.kamera, i = k?.info; if (kiLaedt()) { S.gleich = 0; return; } if (!S.auto || S.punkte || !gefunden || !i) { S.gleich = 0; S.letzteLage = null; if (startUhr) autoAnhalten(false); return; }
  const l = lagePunkte(i.kal), fest = S.letzteLage && Math.max(...l.map((v, j) => Math.abs(v - S.letzteLage[j]))) < i.kal.w * .004; S.letzteLage = l; S.gleich = fest && !kTipps(i).length ? S.gleich + 1 : 0;
  if (!S.gleich && startUhr) autoAnhalten(false);
  if (S.gleich >= 2 && !startUhr) { let n = 4; sag('Scheibe erkannt'); const zeig = () => { const b = $('#kauto'); if (!b) return autoAnhalten(false); b.hidden = false; $('#kzahl').textContent = n; }; zeig(); startUhr = setInterval(() => { if (--n > 0) return zeig(); autoAnhalten(false); if (S.seite === 'kamera' && S.kamera?.info) TAT.kpasst(); }, 1000); }
}
function kameraSeite() {
  const k = S.kamera, an = k?.an; clearTimeout(suchUhr); clearTimeout(malUhr);
  seite.innerHTML = `<div class="kopf"><h1>Kamera ausrichten</h1>${knopf('abbruch', 'Zurück', 'leise')}</div>
  ${an ? `<div class="bildfeld"><canvas id="kb"></canvas></div><div id="kstand" class="stand">Scheibe wird gesucht …</div><p id="kki" class="matt klein" role="status"></p>
  <div id="kauto" class="stand gut reihe" style="justify-content:space-between;margin-top:10px" hidden><span>Es geht los in <b id="kzahl" style="font-size:26px">4</b></span>${knopf('kanhalten', 'Anhalten')}</div>
  <div class="reihe" style="margin-top:12px"><button class="k haupt" data-tat="kpasst" id="kpasst" disabled>Passt, Scheibe ist leer</button>${knopf('kneu', 'Neu suchen')}${knopf('kvier', 'Von Hand')}</div>
  <div class="reihe" style="margin-top:8px"><span class="matt klein">20 nicht oben?</span>${knopf('kdreh', 'Links', 'leise', 'data-n="-2" aria-label="Zuordnung nach links drehen"')}${knopf('kdreh', 'Rechts', 'leise', 'data-n="2" aria-label="Zuordnung nach rechts drehen"')}${knopf('ohne', 'Ohne Kamera', 'leise')}</div>` :
    `<div class="stand ${S.kamFehler ? 'schlecht' : ''}">${S.kamFehler ? h(S.kamFehler) : 'Stell das Handy auf dem Stativ schräg zur Scheibe auf, nimm alle Pfeile heraus und starte die Kamera. Den Rest macht die App.'}</div><div class="reihe" style="margin-top:14px">${knopf('kstart', 'Kamera starten', 'haupt')}${knopf('ohne', 'Ohne Kamera zählen')}${knopf('kdemo', 'Vorführung ohne Scheibe', 'leise')}</div>`}
  <details ${an ? '' : 'open'}><summary>So triffst du die beste Position</summary><ul><li>Seitlich neben der Wurflinie, 30 bis 50 Grad schräg zur Scheibe, etwa auf Höhe des Bulls.</li><li>1 bis 2 Meter Abstand. Die Scheibe soll das Bild gut füllen, mit etwas Luft auf der Seite, zu der die Pfeile herausragen.</li><li>Handy quer, fest auf dem Stativ, nicht mehr berühren.</li><li>Helles, gleichmäßiges Licht. Die 20 muss oben sein.</li></ul></details>
  <label class="wahl"><span>Hohe Auflösung<br><span class="matt klein">Nur ausschalten, wenn die Erkennung am Handy zu langsam ist</span></span><input type="checkbox" data-aend="hd" ${speicher.optionen.hd ? 'checked' : ''} style="width:24px;height:24px"></label>${probeMoeglich ? `<label class="wahl"><span>Testaufnahme<br><span class="matt klein">Speichert Kamerabilder jedes Wurfs auf deinem PC, um die Erkennung zu verbessern</span></span><input type="checkbox" data-aend="probe" ${speicher.optionen.probe !== false ? 'checked' : ''} style="width:24px;height:24px"></label>` : ''}`;
  if (an) { kiStand(); malKamera(); sucheLauf(); }
}
async function sucheLauf() { if (S.seite !== 'kamera' || !S.kamera?.an) return; const hand = S.punkte || S.kamera.grob; if (!hand && (S.auto || !S.kamera.info)) { const m = await S.kamera.suche(); if (S.seite !== 'kamera' || !S.kamera?.an) return; if (!m.gefunden && ++S.fehlsuche % 6 === 5 && S.fehlsuche < 40) probe('nicht-gefunden'); autoPruefen(m.gefunden); } kStand(); suchUhr = setTimeout(sucheLauf, S.fehlsuche > 20 && !S.kamera.info ? 2000 : 700); }
function kTipps(i) { const w = Math.round(i.winkel), t = []; if (w < 22) t.push('Kamera steht zu gerade davor – stell sie weiter zur Seite, sonst verdeckt der Pfeil seine Spitze.'); if (w > 58) t.push('Kamera steht sehr schräg – etwas weiter nach vorn.'); if (i.pxJeMm < 1.1) t.push('Scheibe ist klein im Bild – näher heran.'); if (S.kamera.grob) t.push('Nur grob ausgerichtet – prüfe, ob die Linien auf den Drähten liegen.'); return t; }
function kStand() {
  const e = $('#kstand'), i = S.kamera?.info; if (!e) return; $('#kb')?.classList.toggle('tippen', !!S.punkte); $('#kpasst').disabled = !i;
  if (S.punkte) { e.className = 'stand warn'; e.textContent = 'Tippe die vier Drahtkreuze am äußeren Rand des Double-Rings an: ' + ['zwischen 20 und 1', 'zwischen 6 und 10', 'zwischen 3 und 17', 'zwischen 11 und 14'][S.punkte.length] + '.'; return; }
  if (!i) { e.className = 'stand'; e.textContent = 'Scheibe wird gesucht … Sie muss ganz im Bild sein.'; return; }
  const w = Math.round(i.winkel), tipps = kTipps(i);
  e.className = 'stand ' + (tipps.length ? 'warn' : 'gut'); e.innerHTML = `<b>Scheibe erkannt</b>, Blickwinkel ${w}°. ${tipps.length ? h(tipps.join(' ')) : 'Liegen die Linien auf den Drähten und steht „20“ richtig? Dann passt es.'}`;
}
function malKamera() {
  if (S.seite !== 'kamera') return; malUhr = setTimeout(() => requestAnimationFrame(malKamera), 80); const c = $('#kb'), k = S.kamera; if (!c || !k?.an) return; const neu = `${k.bildNr} ${k.info?.kal.H[2]} ${S.punkte?.length}`; if (c.dataset.nr === neu) return; const g = k.zeichne(c); if (!g) return; c.dataset.nr = neu; const s = c.width / 640;
  if (k.info && k.info.kal.w === c.width) { const K = k.info.kal; g.strokeStyle = '#3ff0a8'; g.lineWidth = 1.6 * s; const kr = r => { g.beginPath(); for (let i = 0; i <= 72; i++) { const a = i * Math.PI / 36; g.lineTo(...zumBild(K, r * Math.sin(a), -r * Math.cos(a))); } g.stroke(); };
    [R.dAussen, R.dInnen, R.tAussen, R.tInnen, R.single].forEach(kr); g.lineWidth = s; for (let i = 0; i < 20; i++) { const a = (i * 18 - 9) * Math.PI / 180; g.beginPath(); g.moveTo(...zumBild(K, 16 * Math.sin(a), -16 * Math.cos(a))); g.lineTo(...zumBild(K, 170 * Math.sin(a), -170 * Math.cos(a))); g.stroke(); }
    g.font = `700 ${18 * s}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [t, x, y] of [['20', 0, -195], ['6', 195, 0], ['3', 0, 195], ['11', -195, 0]]) { const p = zumBild(K, x, y); g.lineWidth = 4 * s; g.strokeStyle = '#000'; g.strokeText(t, ...p); g.fillStyle = '#3ff0a8'; g.fillText(t, ...p); } }
  for (const p of S.punkte || []) { g.fillStyle = '#ead9b0'; g.beginPath(); g.arc(p[0], p[1], 5 * s, 0, 7); g.fill(); }
}

// ---------- Seiten
const SEITEN = {
  start() {
    const an = speicher.wahl.filter(id => speicher.spieler.some(s => s.id === id)), l = speicher.laufend;
    seite.innerHTML = `<div class="kopf"><h1>Dart-Zähler</h1>${knopf('einstellungen', 'Einstellungen', 'leise')}</div>${l && !S.spiel && l.wuerfe?.length ? `<div class="stand warn reihe" style="justify-content:space-between"><span>Es läuft noch ein Spiel.</span><span class="reihe">${knopf('weiterspielen', 'Weiterspielen')}${knopf('verwerfen', 'Beenden', 'leise')}</span></div>` : ''}
    <h2>Wer spielt?</h2><div class="reihe">${spielerChips('waehle', an)}${speicher.spieler.length ? knopf('spielerverw', 'Bearbeiten', 'leise') : ''}</div><form class="reihe" data-form="spieler" style="margin-top:10px"><input type="text" name="name" maxlength="20" placeholder="Neuer Name" aria-label="Neuer Spieler" autocomplete="off" style="flex:1;max-width:260px">${'<button class="k">Hinzufügen</button>'}</form>
    <h2>Was wird gespielt?</h2>${modusWahl()}<div class="los">${knopf('los', !an.length ? 'Erst Spieler wählen' : an.length < (MODI[cfg.modus].min || 1) ? 'Dafür braucht es zwei Spieler' : 'Los geht’s', 'haupt breit', an.length >= (MODI[cfg.modus].min || 1) ? '' : 'disabled')}</div><div class="reihe fuss">${knopf('hilfe', 'So geht’s', 'leise')}${knopf('teilen', 'Link an Freunde schicken', 'leise')}</div>`;
  },
  kamera: kameraSeite,
  spiel() {
    if (!S.spiel) return zu('start'); const v = blick(), st = stand(), mein = meinZug(st), i = v.aufnahme.wuerfe.at(-1)?.index, b = S.bilder[i];
    seite.innerHTML = `<div class="spiel"><div class="spielkopf"><button class="k leise" data-tat="beenden">Beenden</button><button class="k leise" data-tat="regeln" aria-label="Regeln zu ${h(v.titel)}">${h(v.titel)}${v.legs > 1 ? `, Leg ${v.leg}` : ''} <span class="frage" aria-hidden="true">?</span></button><button class="k leise" data-tat="kamerablatt"><span id="kampunkt" class="punkt ${S.kamAn ? 'gut' : ''}"></span><span id="kamtext">${S.kamAn ? 'Kamera' : 'Ohne Kamera'}</span></button></div>
    ${tafel(v)}<div class="ansage" aria-live="polite">${S.pause && !v.fertig ? knopf('kweiter', 'Kamera war lange ungenutzt und ist aus. Wieder einschalten') : meldung(v)}</div>
    <div class="brettfeld" ${S.kamAn ? '' : 'data-eingabe'}>${brett(treffer(v))}${b ? '<button class="nah" data-tat="korrektur" data-i="' + i + '" aria-label="Kamerabild vom letzten Treffer, zum Korrigieren tippen"></button>' : ''}</div>
    ${wurfleiste(v, mein || !S.spiel.besitzer)}
    ${v.fertig ? `<div class="taten" style="grid-template-columns:1fr 1fr">${knopf('zurueck', 'Rückgängig')}${S.spiel.match ? knopf('beenden', 'Zum Turnier', 'haupt') : S.spiel.besitzer ? knopf('beenden', 'Fertig', 'haupt') : knopf('revanche', 'Revanche', 'haupt')}</div>` : `<div class="taten">${knopf('zurueck', 'Rückgängig', '', S.spiel.wuerfe.length ? '' : 'disabled')}${knopf('eintragen', 'Wurf eintragen', '', mein && !(v.halten) ? '' : 'disabled')}${knopf('weiter', 'Weiter', '', mein || v.halten ? '' : 'disabled')}</div>`}
    ${S.kamAn && S.demo ? `<div class="reihe" style="justify-content:center">${knopf('dwurf', 'Vorführung: Pfeil werfen', 'leise')}${knopf('dleer', 'Pfeile ziehen', 'leise')}</div>` : ''}</div>`;
    if (b) $('.nah').append(aufLeinwand(b));
  },
  async statistik() {
    const L = speicher.spieler; if (!L.length) { seite.innerHTML = '<h1>Statistik</h1><p class="matt" style="margin-top:14px">Sobald du ein Spiel beendet hast, siehst du hier, wo deine Pfeile landen.</p>'; return; }
    if (!L.some(s => s.id === S.st.spieler)) S.st.spieler = speicher.wahl[0] && L.some(s => s.id === speicher.wahl[0]) ? speicher.wahl[0] : L[0].id;
    let alle = []; try { alle = await spiele.alle(); } catch { hinweis('Gespeicherte Spiele sind nicht lesbar'); } if (S.seite !== 'statistik') return; const ab = { alle: 0, monat: Date.now() - 30 * 864e5, woche: Date.now() - 7 * 864e5 }[S.st.zeit], A = auswerten(alle, S.st.spieler, { ab }), s = L.find(s => s.id === S.st.spieler);
    const w = (n, v, z = '') => `<div><small>${n}</small><b>${v}</b>${z ? `<small>${z}</small>` : ''}</div>`, pz = (a, b) => b ? Math.round(a / b * 100) + ' %' : '–';
    const kopf = `<div class="kopf"><h1>Statistik</h1>${knopf('daten', 'Sichern', 'leise')}</div><div class="reihe">${spielerChips('stspieler', [S.st.spieler])}</div><div class="wahl" style="margin-bottom:14px"><span>Zeitraum</span><div>${[['woche', '7 Tage'], ['monat', '30 Tage'], ['alle', 'Alle']].map(([k, t]) => `<button data-tat="stzeit" data-w="${k}" aria-pressed="${S.st.zeit === k}">${t}</button>`).join('')}</div></div>`;
    if (!A.pfeile) { seite.innerHTML = kopf + `<p class="matt">Für ${h(s.name)} gibt es in diesem Zeitraum noch keine Würfe.</p>`; return; }
    const top = Object.entries(A.felder).sort((a, b) => b[1] - a[1]).slice(0, 10), mx = top[0][1], gr = A.gruppen, ri = (d, p, m) => Math.abs(d) < 3 ? '' : `${Math.round(Math.abs(d))} mm ${d > 0 ? p : m}`;
    const gt = gr.slice(0, 3).map(g => { const t = [ri(g.dy, 'zu tief', 'zu hoch'), ri(g.dx, 'zu weit rechts', 'zu weit links')].filter(Boolean); return `<li><span><b>${vonId(g.ziel).name}</b> <span class="matt">${g.n} Pfeile in der Nähe</span><br>${t.length ? 'Im Schnitt ' + t.join(' und ') : 'Im Schnitt genau mittig'}</span><span class="matt">Streuung ${Math.round(g.streuung)} mm</span></li>`; }).join('');
    const kr = gr.slice(0, 3).map(g => `<circle cx="${g.mx}" cy="${g.my}" r="${g.streuung}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="6 4"/>`).join('');
    seite.innerHTML = kopf + `<div class="werte">${w('Ø 3 Pfeile', komma(A.schnitt))}${w('Ø erste 9', A.schnitt9 ? komma(A.schnitt9) : '–')}${w('Doppel', pz(...A.doppel), A.doppel[1] ? `${A.doppel[0]} von ${A.doppel[1]}` : '')}${w('Triple', pz(A.ringe.T, A.pfeile))}${w('Siege', `${A.siege}/${A.spiele}`)}${w('180er', A.n180)}${w('140+', A.n140)}${w('100+', A.n100)}${w('Beste Aufnahme', A.besteAufnahme)}${w('Höchstes Finish', A.hoechstesFinish || '–')}${w('Bestes 501-Leg', A.bestesLeg ? A.bestesLeg : '–', A.bestesLeg ? 'Pfeile' : '')}${w('Pfeile', A.pfeile)}</div>
    <div class="zwei"><section><h2>Wo ${h(s.name)} trifft</h2><div class="brettfeld">${brett([], (A.orte.length ? '<rect x="-226" y="-226" width="452" height="452" fill="#14130f" opacity=".55"/>' + heatBild(A.orte) : '') + kr)}</div><p class="matt klein">Je heller, desto mehr Treffer. Gestrichelt: Streuung um das vermutete Ziel. ${A.orte.length} Würfe mit genauer Position.</p>${gt ? `<ul class="liste">${gt}</ul>` : ''}</section>
    <section><h2>Häufigste Felder</h2><div class="balken">${top.map(([f, n]) => `<span>${h(vonId(f).name)}</span><i style="width:${n / mx * 100}%" title="${h(vonId(f).name)}: ${n} von ${A.pfeile}"></i><span>${n} <span class="matt">${pz(n, A.pfeile)}</span></span>`).join('')}</div>
    <h2>Punkte je Pfeil</h2><div class="werte">${A.jePfeil.map(([p, n], i) => w(`${i + 1}. Pfeil`, n ? komma(p / n) : '–')).join('')}</div>${verlauf(A.verlauf.filter(v => v.modus === 'x01'))}
    ${A.auto ? `<p class="matt klein" style="margin-top:14px">Kamera: ${A.auto} Würfe erkannt, ${A.korrigiert} davon korrigiert (${pz(A.auto - A.korrigiert, A.auto)} auf Anhieb richtig).</p>` : ''}</section></div>
    <h2>Letzte Spiele</h2><ul class="liste">${alle.filter(g => g.cfg.spieler.some(p => p.id === s.id)).sort((a, b) => b.start - a.start).slice(0, 12).map(g => { const st = rechne(g.cfg, g.wuerfe); return `<li><span>${new Date(g.start).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })}, ${g.cfg.modus === 'x01' ? g.cfg.start : MODI[g.cfg.modus].name}<br><span class="matt klein">${st.spieler.map(p => `${h(p.name)} (Ø ${komma(p.schnitt)})`).join(', ')}${st.sieger != null ? `. Sieg: ${h(st.spieler[st.sieger].name)}` : ''}</span></span>${knopf('spielweg', 'Löschen', 'leise', `data-id="${h(g.id)}"`)}</li>`; }).join('')}</ul>`;
  },
  turnier() {
    const n = S.netz, t = n.verbunden && turnierStand(n.daten), o = speicher.optionen, mehrere = MIT_SERVER || !!n.code;
    if (!n.verbunden) { seite.innerHTML = `<h1>Turnier</h1><div class="stand warn" style="margin-top:14px">Keine Verbindung zum Dart-Server. Starte ihn am PC und öffne die App über die Adresse, die dort steht. Alle Handys müssen im selben WLAN sein.</div>`; return; }
    if (!t) { S.tw ||= [...speicher.wahl]; const an = S.tw = S.tw.filter(id => speicher.spieler.some(s => s.id === id)); cfg.tart ||= 'ko';
      seite.innerHTML = `<h1>Turnier</h1><p class="matt" style="margin-top:6px">${MIT_SERVER ? 'Lege es auf einem Handy an. Jedes weitere Handy filmt eine eigene Scheibe und sucht sich hier das nächste Spiel aus.' : 'Wähle, wer mitspielt. Die App lost aus, baut den Turnierbaum und führt dich Spiel für Spiel bis zum Sieger.'}${teilenMoeglich ? ' Danach kannst du weitere Handys mit eigenen Scheiben einladen.' : ''}</p><h2>Teilnehmer (${an.length})</h2><div class="reihe">${spielerChips('twaehle', an)}${speicher.spieler.length ? knopf('spielerverw', 'Bearbeiten', 'leise') : ''}</div><form class="reihe" data-form="spieler" style="margin-top:10px"><input type="text" name="name" maxlength="20" placeholder="Neuer Name" aria-label="Neuer Teilnehmer" autocomplete="off" style="flex:1;max-width:260px"><button class="k">Hinzufügen</button></form>
      <div class="wahl" style="margin-top:14px"><span>System</span>${waehler('tart', [['ko', 'K.-o.'], ['liga', 'Jeder gegen jeden']])}</div>${modusWahl(true)}<div class="los">${knopf('tstart', 'Auslosen und starten', 'haupt breit', an.length > 1 ? '' : 'disabled')}</div>${teilenMoeglich ? `<h2>Oder mitmachen</h2><p class="matt">Läuft das Turnier schon auf einem anderen Handy? Scanne dort den QR-Code oder gib den Code ein.</p><form class="reihe" data-form="tcode" style="margin-top:10px"><input type="text" name="code" maxlength="9" placeholder="Turniercode" aria-label="Turniercode" autocapitalize="characters" autocomplete="off" style="width:170px;text-transform:uppercase"><button class="k">Mitmachen</button></form>` : ''}`; return; }
    const scheiben = praefix(n.daten, 'scheibe/'), belegt = t.spiele.filter(m => m.status === 'offen' && t.belegt[m.id]), am = belegt.flatMap(m => [m.a, m.b]), frei = spielbar(t, am), nm = id => h(t.spieler.find(s => s.id === id)?.name), g = siegerName(t);
    seite.innerHTML = `<div class="kopf"><h1>${h(t.name)}</h1>${n.gast ? knopf('traus', 'Verlassen', 'leise') : knopf('tweg', 'Turnier beenden', 'leise')}</div>${n.code && !n.online ? '<div class="stand warn" style="margin-bottom:12px">Gerade keine Verbindung zu den anderen Scheiben. Dein Spiel läuft weiter, das Ergebnis wird nachgeschickt.</div>' : ''}${g ? `<div class="stand gut"><b>${g}</b> gewinnt das Turnier.</div>` : `${mehrere ? `<label class="wahl"><span>Diese Scheibe heißt</span><input type="text" data-aend="brett" maxlength="20" value="${h(o.brett)}" style="width:170px"></label>` : ''}${teilenMoeglich ? `<div class="reihe" style="margin-top:12px">${knopf('teinladen', n.code ? 'QR-Code zeigen' : 'Weitere Scheiben einladen')}${n.code ? `<span class="matt klein">Dabei: ${scheiben.map(([, s]) => h(s.name)).join(', ')}</span>` : ''}</div>` : ''}<h2>${mehrere ? 'Als Nächstes an dieser Scheibe' : 'Als Nächstes'}</h2>${frei.length ? `<ul class="liste">${frei.slice(0, 12).map(m => `<li><span>${nm(m.a)} gegen ${nm(m.b)}</span>${knopf('tspiel', mehrere ? 'Hier spielen' : 'Spielen', 'haupt', `data-id="${m.id}"`)}</li>`).join('')}</ul>` : '<p class="matt">Gerade ist keine Paarung frei. Sobald ein Spiel endet, geht es hier weiter.</p>'}`}
    ${belegt.length ? `<h2>Läuft gerade</h2><ul class="liste">${belegt.map(m => `<li><span>${nm(m.a)} gegen ${nm(m.b)}${mehrere ? `<br><span class="matt klein">${h(t.belegt[m.id].brett)}</span>` : ''}</span><span class="reihe">${speicher.laufend?.match === m.id && speicher.laufend.turnier === t.id ? knopf('weiterspielen', 'Weiterspielen', 'haupt') : ''}${knopf('tfrei', mehrere ? 'Freigeben' : 'Neu ansetzen', 'leise', `data-id="${m.id}"`)}</span></li>`).join('')}</ul>` : ''}${t.art === 'liga' ? `<h2>Tabelle</h2>${tabelleHtml(t)}` : ''}<h2>Spielplan</h2>${planHtml(t, mehrere)}`;
  },
  online() {
    const n = S.netz, o = speicher.optionen, drin = o.raum !== 'HEIM', d = n.daten, lobby = praefix(d, 'lobby/'), ich = speicher.geraet, dabei = lobby.some(([k]) => k === ich); S.oi ||= speicher.wahl[0] || speicher.spieler[0]?.id;
    seite.innerHTML = `<h1>Online</h1><p class="matt" style="margin-top:6px">Jeder wirft auf seine eigene Scheibe, der Stand läuft auf allen Geräten mit.</p>${n.verbunden ? '' : '<div class="stand warn" style="margin-top:14px">Keine Verbindung zum Dart-Server.</div>'}
    <h2>Du spielst als</h2><div class="reihe">${spielerChips('oich', [S.oi]) || '<span class="matt">Lege zuerst unter „Spielen“ einen Namen an.</span>'}</div>
    ${drin ? `<h2>Raum</h2><div class="reihe" style="gap:18px"><span class="code">${h(o.raum)}</span>${knopf('olink', 'Code teilen')}${knopf('oraus', 'Raum verlassen', 'leise')}</div>${dabei ? '' : `<div style="margin-top:12px">${knopf('odabei', 'Mitspielen', 'haupt', S.oi && n.verbunden ? '' : 'disabled')}</div>`}<h2>Im Raum (${lobby.length})</h2><ul class="liste">${lobby.map(([, s]) => `<li><span>${h(s.name)}</span></li>`).join('') || '<li class="matt">Noch niemand</li>'}</ul>${dabei ? `${modusWahl()}<div class="los">${knopf('ostart', 'Für alle starten', 'haupt breit', lobby.length > 1 ? '' : 'disabled')}</div>` : ''}` :
      `<h2>Raum</h2><div class="reihe">${knopf('oneu', 'Neuen Raum öffnen', 'haupt', S.oi && n.verbunden ? '' : 'disabled')}</div><form class="reihe" data-form="raum" style="margin-top:12px"><input type="text" name="code" maxlength="5" placeholder="Code" aria-label="Raumcode" autocapitalize="characters" autocomplete="off" style="width:120px;text-transform:uppercase"><button class="k" ${S.oi ? '' : 'disabled'}>Beitreten</button></form>`}`;
  },
};
function modusWahl(turnier) {
  if (!MODI[cfg.modus] || turnier && !TURNIERMODI.includes(cfg.modus)) cfg.modus = 'x01'; const m = Object.entries(MODI).filter(([k]) => !turnier || TURNIERMODI.includes(k));
  return `<div class="modi">${m.map(([k, v]) => `<button class="modus" data-tat="cfg" data-feld="modus" data-w="${k}" aria-pressed="${cfg.modus === k}"><b>${v.name}</b><span>${v.text}</span></button>${cfg.modus === k ? `<div class="erklaerung"><b>So geht’s</b>${regelText(k)}${v.min ? `<p class="matt klein">Ab ${v.min} Spielern.</p>` : ''}</div>` : ''}`).join('')}</div>${cfg.modus === 'x01' ? `<div class="wahl"><span>Punkte</span>${waehler('start', [[301, 301], [501, 501], [701, 701]])}</div><div class="wahl"><span>Ende mit</span>${waehler('aus', [['einfach', 'Egal'], ['doppel', 'Doppel'], ['master', 'Doppel/Triple']])}</div><div class="wahl"><span>Einstieg mit</span>${waehler('ein', [['einfach', 'Egal'], ['doppel', 'Doppel']])}</div>` : ''}${cfg.modus === 'punkte' ? `<div class="wahl"><span>Runden</span>${waehler('runden', [[5, 5], [10, 10], [15, 15]])}</div>` : ''}${cfg.modus !== 'training' ? `<div class="wahl"><span>Legs zum Sieg</span>${waehler('legs', [1, 2, 3, 5].map(x => [x, x]))}</div>` : ''}`;
}
function verlauf(v) { // eine Linie: Ø je Spiel
  v = v.slice(-30); if (v.length < 2) return ''; const W = 520, H = 150, mx = Math.ceil(Math.max(...v.map(p => p.schnitt)) / 20) * 20 || 20, X = i => 34 + i * (W - 60) / (v.length - 1), Y = s => 14 + (H - 40) * (1 - s / mx);
  return `<h2>Schnitt je X01-Spiel</h2><svg class="linie" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf des Schnitts, zuletzt ${komma(v.at(-1).schnitt)}">${[0, mx / 2, mx].map(t => `<path d="M34 ${Y(t)}H${W - 20}" stroke="#3b372d"/><text x="28" y="${Y(t) + 4}" text-anchor="end">${t}</text>`).join('')}<path d="M${v.map((p, i) => `${X(i)} ${Y(p.schnitt)}`).join('L')}" fill="none" stroke="#4aa3df" stroke-width="2" stroke-linejoin="round"/>${v.map((p, i) => `<g><title>${new Date(p.start).toLocaleDateString('de-DE')}: Ø ${komma(p.schnitt)}</title><circle cx="${X(i)}" cy="${Y(p.schnitt)}" r="12" fill="transparent"/><circle cx="${X(i)}" cy="${Y(p.schnitt)}" r="4" fill="#4aa3df" stroke="#14130f" stroke-width="2"/></g>`).join('')}<text x="34" y="${H - 6}">${new Date(v[0].start).toLocaleDateString('de-DE')}</text><text x="${W - 20}" y="${H - 6}" text-anchor="end">${new Date(v.at(-1).start).toLocaleDateString('de-DE')}</text></svg>`;
}
function male() { const plan = S.seite === 'turnier' && $('.plan')?.scrollLeft; document.body.classList.toggle('imspiel', ['spiel', 'kamera'].includes(S.seite)); for (const b of document.querySelectorAll('#leiste button')) b.dataset.s === S.seite ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); SEITEN[S.seite](); if (plan && $('.plan')) $('.plan').scrollLeft = plan; }
function zu(s) { S.seite = s; S.punkte = null; male(); scrollTo(0, 0); }

// ---------- Online-Abgleich
function onlineAbgleich() {
  const n = S.netz, o = n?.daten.onlinespiel; if (!o || !n.verbunden) return; const ich = speicher.geraet; if (!Object.values(o.besitzer).includes(ich) || S.verlassen === o.id) return;
  if (S.spiel?.id !== o.id) { if (S.spiel || S.seite === 'kamera' && S.spiel) return; S.spiel = { id: o.id, start: o.start, cfg: o.cfg, besitzer: o.besitzer, wuerfe: [] }; S.seitLeer = 0; S.bilder = {}; blatt.close(); zu(S.kamAn ? 'spiel' : 'kamera'); }
  const w = praefix(n.daten, `w/${o.id}/`).map(x => x[1]), alt = JSON.stringify(S.spiel.wuerfe); if (JSON.stringify(w) !== alt && w.length >= S.spiel.wuerfe.length - 1 && !Object.keys(n.warte).length) { const mehr = w.length > S.spiel.wuerfe.length; S.spiel.wuerfe = w; geaendert(mehr); }
}

// ---------- Korrektur / Eintragen
let kor;
/** Ganze Scheibe aus dem aktuellen Kamerabild */
function jetztFoto(kal) { const k = S.kamera, q = kal || k?.info?.kal; if (!k?.an || !q) return null; const c = document.createElement('canvas'); const f = k.zeichne(c) && c.width === q.w ? scheibenfoto(c, q) : null; c.width = 0; return f; }
/** Foto zum Wurf: gemerktes, sonst das jetzige, solange die Pfeile dieser Aufnahme noch stecken */
function fotoZu(i) { const b = S.bilder[i]; if (b?.foto) return b.foto; if (!S.kamAn || S.demo && !S.kamera?.simBild) return null; return i == null || S.seitLeer > 0 && blick().aufnahme.wuerfe.some(w => w.index === i) ? jetztFoto() : null; }
function korrektur(i) {
  if (naechsteLaeuft(S.spiel)) return hinweis('Das nächste Spiel des Siegers läuft schon', 4000);
  const w = i == null ? null : S.spiel.wuerfe[i]; kor = { i, ring: 'S' }; const b = S.bilder[i], f = w && vonId(w.f), foto = fotoZu(i);
  blatt.innerHTML = `<div class="kopf"><h1>${w ? 'Wurf korrigieren' : 'Wurf eintragen'}</h1><button class="k leise" data-tat="blattzu">Schließen</button></div>
  ${w ? `<div class="reihe"><p>Gezählt: <b>${h(f.name)}</b></p>${w.unsicher && !w.korrigiert ? knopf('korok', `${h(f.name)} stimmt`, 'haupt') + (w.alt ? knopf('koralt', `Es war ${h(vonId(w.alt).name)}`) : '') : ''}${knopf('korweg', 'Wurf löschen', 'leise')}</div>` : ''}
  <p id="lupe" style="margin-top:10px">${foto ? 'Tippe auf deinen Pfeil, das Bild zoomt heran' : 'Finger auf die Scheibe legen und schieben, oder unten wählen'}</p>${foto ? `<div class="korfoto"></div>${knopf('korganz', 'Ganze Scheibe zeigen', 'leise', 'hidden')}` : `<div class="brettfeld" style="max-width:min(360px,52dvh)" data-kor="brett">${brett(w ? [{ x: w.x, y: w.y, farbe: '#ead9b0', nr: '' }] : [])}</div>`}${knopf('korneu', '', 'haupt')}
  <div class="ringe" style="margin-top:12px">${[['S', 'Einfach'], ['D', 'Doppel'], ['T', 'Triple']].map(([r, t]) => `<button data-tat="korring" data-r="${r}" aria-pressed="${r === 'S'}">${t}</button>`).join('')}</div>
  <div class="ziffern">${Array.from({ length: 20 }, (_, n) => `<button data-tat="korzahl" data-n="${n + 1}">${n + 1}</button>`).join('')}<button data-tat="korzahl" data-n="25">25</button></div>${knopf('kordaneben', 'Daneben', 'breit')}`;
  const nb = blatt.querySelector('[data-tat=korneu]'); nb.id = 'korneu'; nb.hidden = true;
  if (!blatt.open) blatt.showModal(); if (!foto) return;
  const o = $('.korfoto'), l = $('#lupe'), g = $('[data-tat=korganz]'); let nah = false; o.addEventListener('zoom', e => { nah = e.detail; g.hidden = !nah; });
  kor.foto = fotoFeld(o, foto, w && b?.kal && w.auto ? zumBild(b.kal, w.x, w.y) : null, ort => { kor.ort = ort; l.innerHTML = `<b>${h(ort.feld.name)}</b>`; }, () => { korZeig(); if (nah) l.innerHTML = `<b>${h(kor.ort.feld.name)}</b> – Finger auflegen und schieben, bis die Lupe auf der Spitze steht`; });
}
function korZeig() { const k = $('#korneu'); k.textContent = `${kor.ort.feld.name} übernehmen`; k.hidden = false; k.scrollIntoView({ block: 'nearest' }); }
/** Lupe über dem Finger; nimmt Foto oder gezeichnete Scheibe */
function glas(quelle, e, x, y) {
  let g = $('#glas'); if (!g) { g = document.createElement('div'); g.id = 'glas'; const q = quelle.cloneNode(true); if (quelle.tagName === 'CANVAS') q.getContext('2d').drawImage(quelle, 0, 0); q.querySelector?.('.marke')?.remove(); g.append(q); (blatt.open ? blatt : document.body).append(g); }
  const r = quelle.getBoundingClientRect(), z = 3.2, n = g.firstChild; n.style.width = r.width * z + 'px'; n.style.height = r.height * z + 'px'; n.style.left = 81 - x * r.width * z + 'px'; n.style.top = 81 - y * r.height * z + 'px';
  const oben = e.clientY - 200; g.style.top = Math.max(4, oben) + 'px'; g.style.left = Math.max(4, Math.min(innerWidth - 172, oben < 4 ? (e.clientX > innerWidth / 2 ? e.clientX - 230 : e.clientX + 62) : e.clientX - 84)) + 'px';
}
/** Was der Wurf wirklich war, gehört zu den Testbildern dazu */
const melKor = (i, geloescht) => { if (S.kamAn && !S.demo) sammle('korrektur', S.kamera, S.spiel.id, { index: i, wurf: S.spiel.wuerfe[i], geloescht }, false); };
function korSetze(f, ort) {
  const p = ort || mitte(vonId(f)), i = kor.i; blatt.close(); if (i == null) return wurf({ f, x: p[0], y: p[1], ...(ort ? {} : { genau: false }) });
  const a = S.spiel.wuerfe[i], neu = { ...a, f, ...(ort || !a.auto || a.f !== f ? { x: p[0], y: p[1] } : {}), ...(ort ? { genau: undefined } : { genau: false }), korrigiert: a.f !== f || a.korrigiert, unsicher: undefined }; setzeWurf(i, JSON.parse(JSON.stringify(neu))); geaendert(); melKor(i); hinweis(`Geändert auf ${vonId(f).name}`);
}
let zieh; document.addEventListener('pointerdown', e => {
  const f = e.target.closest('[data-kor],[data-eingabe]'), c = e.target.closest('#kb'); if (c && S.punkte) { const r = c.getBoundingClientRect(), s = Math.min(r.width / c.width, r.height / c.height), x = (e.clientX - r.left - (r.width - c.width * s) / 2) / s, y = (e.clientY - r.top - (r.height - c.height * s) / 2) / s; S.punkte.push([x, y]); if (S.punkte.length === 4) { const p = S.punkte; S.punkte = null; S.kamera.punkte(p).then(m => { S.kamera.grob = !!m.grob; if (!m.info) hinweis('Das hat nicht geklappt, bitte noch einmal'); kStand(); }); } return kStand(); }
  if (!f || e.target.closest('.nah') || S.spiel && stand().fertig && !f.hasAttribute('data-kor')) return; zieh = f; zeigOrt(e); e.preventDefault();
}); 
function zeigOrt(e) {
  const text = o => { const l = $('#lupe') || $('.ansage'); if (l) l.textContent = o.feld.name; zieh.ort = o; };
  const svg = $('svg', zieh), o = ort(svg, e); let m = $('.marke', svg); if (!m) { m = document.createElementNS('http://www.w3.org/2000/svg', 'g'); m.setAttribute('class', 'marke'); m.innerHTML = '<path d="M-226 0H226M0-226V226" stroke="#fff" stroke-width="1"/><circle r="6" fill="none" stroke="#fff" stroke-width="2"/>'; svg.append(m); } m.setAttribute('transform', `translate(${o.x} ${o.y})`); const r = svg.getBoundingClientRect(); glas(svg, e, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); text(o);
}
const loslassen = () => { $('#glas')?.remove(); zieh = null; };
document.addEventListener('pointermove', e => { if (zieh) zeigOrt(e); }); document.addEventListener('pointercancel', loslassen); document.addEventListener('contextmenu', e => { if (e.target.closest('[data-kor],[data-eingabe]')) e.preventDefault(); });
document.addEventListener('pointerup', () => { if (!zieh) return; const f = zieh, o = f.ort; loslassen(); if (!f.hasAttribute('data-kor')) return wurf({ f: o.feld.id, x: o.x, y: o.y }); kor.ort = o; korZeig(); });

// ---------- Bedienung
const fragen = (text, ja, tat, d = '') => { blatt.innerHTML = `<p style="font-size:18px;margin-bottom:16px">${text}</p><div class="reihe">${knopf(tat, ja, 'haupt', d)}<button class="k" data-tat="blattzu">Abbrechen</button></div>`; if (!blatt.open) blatt.showModal(); };
const spielCfg = ids => { const { modus, start, ein, aus, legs, runden } = cfg; return { modus, start: +start, ein, aus, legs: modus === 'training' ? 1 : +legs, runden: +runden, spieler: ids.map(id => speicher.spieler.find(s => s.id === id)).filter(Boolean).map(({ id, name, farbe }) => ({ id, name, farbe })) }; };
const zumSpiel = () => { if (S.kamAn) return zu('spiel'); autoFrisch(); zu('kamera'); if (speicher.optionen.kamOk && !S.kamera?.an) kameraStart(false); };
const TAT = {
  seite: b => zu(b.dataset.s), blattzu: () => blatt.close(),
  waehle: b => { const w = speicher.wahl, i = w.indexOf(b.dataset.id); i >= 0 ? w.splice(i, 1) : w.push(b.dataset.id); speicher.wahl = w; male(); },
  cfg: b => { cfg[b.dataset.feld] = isNaN(b.dataset.w) ? b.dataset.w : +b.dataset.w; speicher.cfg = cfg; const y = scrollY; male(); scrollTo(0, y); },
  los: () => { starte(spielCfg(speicher.wahl)); zumSpiel(); },
  weiterspielen: () => { S.spiel = speicher.laufend; S.seitLeer = 0; S.bilder = {}; zumSpiel(); }, verwerfen: () => { S.spiel = speicher.laufend; spielEnde(); },
  revanche: () => { const c = structuredClone(S.spiel.cfg); c.spieler.push(c.spieler.shift()); const l = S.seitLeer; starte(c); S.seitLeer = 0; if (l) hinweis('Pfeile ziehen, dann geht es los'); zu('spiel'); },
  beenden: () => { if (!S.spiel.wuerfe.length || stand().fertig) return spielEnde(); fragen('Spiel beenden? Die Würfe bis hier bleiben in der Statistik.', 'Beenden', 'beendenja'); }, beendenja: () => { blatt.close(); spielEnde(); },
  regeln: () => { const m = S.spiel.cfg.modus; blatt.innerHTML = `<div class="kopf"><h1>${MODI[m].name}</h1><button class="k leise" data-tat="blattzu">Schließen</button></div>${regelText(m)}`; blatt.showModal(); },
  zurueck, eintragen: () => korrektur(null), korrektur: b => korrektur(+b.dataset.i),
  weiter: () => { if (S.kamAn && S.seitLeer && !stand().aufnahme.length) { S.kamera.neustart(); S.seitLeer = 0; male(); sende(); } else { S.seitLeer = 0; aufnahmeEnde(true); } },
  korring: b => { kor.ring = b.dataset.r; for (const x of blatt.querySelectorAll('.ringe button')) x.setAttribute('aria-pressed', x === b); },
  korzahl: b => { const n = +b.dataset.n; if (n === 25) { if (kor.ring === 'T') return hinweis('Triple Bull gibt es nicht'); return korSetze(kor.ring === 'D' ? 'DB' : 'SB'); } korSetze(kor.ring + n); },
  korganz: () => kor.foto?.ganz(), korneu: () => kor.ort && korSetze(kor.ort.feld.id, [kor.ort.x, kor.ort.y]), kordaneben: () => korSetze('M'), koralt: () => { const w = S.spiel.wuerfe[kor.i], i = kor.i; blatt.close(); const n = { ...w, f: w.alt, korrigiert: true }; delete n.unsicher; setzeWurf(i, n); geaendert(); melKor(i); }, korok: () => { const w = { ...S.spiel.wuerfe[kor.i] }; delete w.unsicher; setzeWurf(kor.i, w); blatt.close(); geaendert(); melKor(kor.i); },
  korweg: () => { const g = S.spiel, i = kor.i; blatt.close(); if (g.besitzer) { if (i !== g.wuerfe.length - 1) return hinweis('Online lässt sich nur der letzte Wurf löschen'); return zurueck(); } if (g.wuerfe[i].auto) S.seitLeer = Math.max(0, S.seitLeer - 1); melKor(i, true); g.wuerfe.splice(i, 1); S.bilder = {}; geaendert(); },
  abbruch: () => { if (S.spiel && !S.spiel.wuerfe.length && !S.spiel.besitzer) spielEnde(); else S.spiel ? zu('spiel') : zu('start'); },
  kweiter: () => { S.pause = false; zumSpiel(); },
  kstart: () => { sag(' '); kameraStart(false); }, kdemo: () => { sag(' '); kameraStart(true); }, ohne: async () => { S.pause = false; await S.kamera?.stopp(); S.kamAn = false; zu('spiel'); },
  kanhalten: () => autoAnhalten(), kbilder: () => bilderTeilen(),
  kneu: async () => { probe('neu-suchen'); autoAnhalten(false); S.auto = true; S.letzteLage = null; S.punkte = null; S.kamera.info = null; S.kamera.grob = false; const m = await S.kamera.suche(); if (!m.info) hinweis(m.zeitlimit ? 'Die Bilderkennung antwortet nicht' : 'Scheibe nicht gefunden'); kStand(); }, kvier: () => { autoAnhalten(); S.punkte = []; S.kamera.info = null; kStand(); }, kdreh: async b => { autoAnhalten(); await S.kamera.drehen(+b.dataset.n); kStand(); },
  kpasst: async () => { autoAnhalten(false); merke('start'); probe('start'); await S.kamera.neustart(); S.kamAn = true; S.seitLeer = 0; zu(S.spiel ? 'spiel' : 'start'); },
  kamerablatt: () => { if (!S.kamAn) return zu('kamera'); blatt.innerHTML = `<div class="kopf"><h1>Kamera</h1><button class="k leise" data-tat="blattzu">Schließen</button></div><div class="bildfeld"><canvas id="kblatt"></canvas></div><p class="matt klein">Erkennung: ${Math.round(S.kamera.ms || 0)} ms je Bild</p><div class="reihe" style="margin-top:12px">${knopf('kleer', 'Scheibe ist jetzt leer')}${knopf('kbilder', 'Testbilder teilen')}${knopf('kausrichten', 'Neu ausrichten')}${knopf('ohneblatt', 'Kamera aus', 'leise')}</div>`; blatt.showModal(); S.kamera.zeichne($('#kblatt')); },
  kleer: async () => { await S.kamera.neustart(); S.seitLeer = 0; blatt.close(); male(); hinweis('Scheibe als leer übernommen'); }, kausrichten: () => { probe('neu-ausrichten'); blatt.close(); S.kamAn = false; autoFrisch(); zu('kamera'); }, ohneblatt: async () => { blatt.close(); await S.kamera.stopp(); S.kamAn = false; male(); },
  dwurf: () => { const st = stand(), z = st.finish?.[0]; S.kamera.demoBefehl('wurf', { ziel: z ? (z === 'Bull' ? 'DB' : z === '25' ? 'SB' : /^\d/.test(z) ? 'S' + z : z) : 'T20', streuung: 17 }); }, dleer: () => S.kamera.demoBefehl('leer'),
  stspieler: b => { S.st.spieler = b.dataset.id; male(); }, stzeit: b => { S.st.zeit = b.dataset.w; male(); },
  spielweg: b => fragen('Dieses Spiel endgültig aus der Statistik löschen?', 'Löschen', 'spielwegja', `data-id="${h(b.dataset.id)}"`), spielwegja: async b => { await spiele.loeschen(b.dataset.id); blatt.close(); male(); },
  daten: () => { blatt.innerHTML = `<div class="kopf"><h1>Daten sichern</h1><button class="k leise" data-tat="blattzu">Schließen</button></div><p class="matt">Spieler und Spiele liegen nur auf diesem Gerät. Mit der Sicherung nimmst du sie auf ein anderes mit.</p><div class="reihe" style="margin-top:14px">${knopf('export', 'Sicherung speichern', 'haupt')}<label class="k">Sicherung einlesen<input type="file" accept=".json,application/json" data-aend="import" hidden></label></div>`; blatt.showModal(); },
  export: async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await sicherung()], { type: 'application/json' })); a.download = `Dart-Sicherung ${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
  einstellungen: async () => { const o = speicher.optionen; let info = {}; if (MIT_SERVER) try { info = await (await fetch('api/info')).json(); } catch {}
    blatt.innerHTML = `<div class="kopf"><h1>Einstellungen</h1><button class="k leise" data-tat="blattzu">Schließen</button></div><label class="wahl"><span>Treffer ansagen</span><input type="checkbox" data-aend="ton" ${o.ton ? 'checked' : ''} style="width:24px;height:24px"></label><label class="wahl"><span>Akku sparen<br><span class="matt klein">Dunkelt den Bildschirm ab, wenn sich 45 Sekunden nichts tut. Tippen oder ein Wurf macht ihn wieder hell.</span></span><input type="checkbox" data-aend="dunkel" ${o.dunkel !== false ? 'checked' : ''} style="width:24px;height:24px"></label>${!MIT_SERVER ? (sammelnMoeglich ? `<label class="wahl"><span>Testbilder schicken<br><span class="matt klein">Bilder der Scheibe für eine bessere Erkennung. Dein Kürzel: ${speicher.geraet}</span></span><input type="checkbox" data-aend="sammeln" ${sammelnAn() ? 'checked' : ''} style="width:24px;height:24px"></label>` : '') + `<p class="matt" style="margin:14px 0">Spieler und Spiele bleiben auf diesem Gerät${teilenMoeglich ? ', außer bei einem Turnier mit mehreren Scheiben: Dann liegen Namen und Ergebnisse bis zum Beenden im Internet' : ''}. ${sammelnMoeglich ? 'Kamerabilder werden nur verschickt, wenn „Testbilder schicken“ an ist.' : 'Kamerabilder werden nie übertragen.'}</p>` : `<label class="wahl"><span>Auf Fernseher und Tablet zeigen</span><input type="checkbox" data-aend="senden" ${o.senden ? 'checked' : ''} style="width:24px;height:24px"></label><label class="wahl"><span>Name dieser Scheibe</span><input type="text" data-aend="brett" maxlength="20" value="${h(o.brett)}" style="width:170px"></label>`}${!MIT_SERVER ? '' : info.http ? `<p style="margin:14px 0">Auf dem Fernseher oder Tablet im Browser öffnen:<br><b style="font-size:20px">${h(info.http)}/tv${o.raum !== 'HEIM' ? '?raum=' + h(o.raum) : ''}</b></p>` : '<p class="matt" style="margin:14px 0">Der Dart-Server ist nicht erreichbar, deshalb geht die Übertragung gerade nicht.</p>'}${speicher.spieler.length ? `<div style="margin-top:14px">${knopf('spielerverw', 'Spieler umbenennen oder entfernen')}</div>` : ''}`; if (!blatt.open) blatt.showModal(); },
  spielerverw: () => { spielerListe(); if (!blatt.open) blatt.showModal(); },
  spname: b => { const s = speicher.spieler.find(x => x.id === b.dataset.id); if (s) spielerListe(s.id); },
  spweg: b => { const L = speicher.spieler, s = L.find(x => x.id === b.dataset.id); if (!s) return;
    speicher.entfernt = [...speicher.entfernt.filter(x => x.id !== s.id), s]; speicher.spieler = L.filter(x => x.id !== s.id); speicher.wahl = speicher.wahl.filter(i => i !== s.id); S.tw = (S.tw || []).filter(i => i !== s.id); if (S.oi === s.id) S.oi = null; if (S.st?.spieler === s.id) S.st.spieler = null;
    male(); if (speicher.spieler.length) spielerListe(); else blatt.close(); hinweis(`${s.name} ist entfernt. Mit demselben Namen kommt auch die Statistik zurück.`, 5000); },
  twaehle: b => { const i = S.tw.indexOf(b.dataset.id); i >= 0 ? S.tw.splice(i, 1) : S.tw.push(b.dataset.id); male(); },
  tstart: () => { const c = spielCfg(S.tw), t = neuesTurnier({ name: `Turnier ${new Date().toLocaleDateString('de-DE')}`, art: cfg.tart, spieler: c.spieler, cfg: { ...c, spieler: undefined } }); t.id = neuId(6); S.netz.setze({ turnier: t }); },
  tweg: () => fragen(S.netz.code ? 'Turnier für alle Scheiben beenden? Der Spielplan wird überall gelöscht, die Statistik bleibt.' : 'Turnier beenden? Der Spielplan wird gelöscht, die Statistik bleibt.', 'Turnier beenden', 'twegja'), twegja: async () => { blatt.close(); if (S.netz.code) { if (!await S.netz.beende()) hinweis('Keine Verbindung. Zum Beenden brauchst du Internet.', 5000); return; } const id = S.netz.daten.turnier?.id, o = { turnier: null }; for (const k in S.netz.daten) if (k.startsWith(`erg/${id}/`) || k.startsWith(`belegt/${id}/`)) o[k] = null; S.netz.setze(o); },
  tspiel: async b => { const t = turnierStand(S.netz.daten), m = t.spiele.find(x => x.id === b.dataset.id); if (t.belegt[m.id]) return hinweis('Dieses Spiel läuft schon an einer anderen Scheibe'); if (S.nimmt) return; S.nimmt = b.disabled = true; const mein = await S.netz.beanspruche(`belegt/${t.id}/${m.id}`, { brett: speicher.optionen.brett, geraet: speicher.geraet, t: Date.now() }); S.nimmt = false; if (!mein) { b.disabled = false; return hinweis(mein === null ? 'Keine Verbindung. Zum Starten brauchst du kurz Internet.' : 'Eine andere Scheibe war schneller', 4000); } for (const id of [m.a, m.b]) if (!speicher.spieler.some(s => s.id === id)) { const { name, farbe: f } = t.spieler.find(s => s.id === id); speicher.spieler = [...speicher.spieler, { id, name, farbe: f }]; } starte({ ...t.cfg, spieler: [m.a, m.b].map(id => t.spieler.find(s => s.id === id)) }, { turnier: t.id, match: m.id }); zumSpiel(); },
  teinladen: async b => { if (!S.netz.code) { b.disabled = true; const gut = await S.netz.teile(); if (!gut) { b.disabled = false; return hinweis('Keine Verbindung. Zum Einladen brauchst du Internet.', 5000); } scheibeMelden(); male(); }
    const c = S.netz.code; blatt.innerHTML = `<div class="kopf"><h1>Scheibe dazuholen</h1><button class="k leise" data-tat="blattzu">Schließen</button></div><p>Mit dem anderen Handy scannen. Es ist dann mit seiner Scheibe im Turnier.</p>${qrSvg(turnierLink())}<p class="matt" style="text-align:center">Oder in der App unter „Turnier“ eingeben:<br><b class="tcode">${c.slice(0, 4)} ${c.slice(4)}</b></p>${knopf('tlink', 'Link schicken', 'breit')}<p class="matt klein" style="margin-top:10px">Namen und Ergebnisse liegen dafür im Internet (Google Firebase), bis du das Turnier beendest. Kamerabilder werden nicht übertragen.</p>`; if (!blatt.open) blatt.showModal(); },
  tlink: async () => { const url = turnierLink(); try { if (navigator.share) await navigator.share({ title: 'Dart-Turnier', text: 'Mach mit deiner Scheibe beim Turnier mit:', url }); else { await navigator.clipboard.writeText(url); hinweis('Link kopiert'); } } catch (e) { if (e.name !== 'AbortError') hinweis(url, 9000); } },
  traus: () => fragen('Turnier auf diesem Handy verlassen? Bei den anderen läuft es weiter.', 'Verlassen', 'trausja'), trausja: () => { blatt.close(); S.netz.verlasse(speicher.geraet); },
  tbeija: () => { blatt.close(); turnierBei(S.beitritt, true); },
  tfrei: b => S.netz.setze({ [`belegt/${S.netz.daten.turnier.id}/${b.dataset.id}`]: null }),
  oich: b => { S.oi = b.dataset.id; male(); }, oneu: () => raumWechsel(raumCode()), odabei: () => beitreten(), oraus: () => { S.netz.setze({ ['lobby/' + speicher.geraet]: null }).then(() => raumWechsel('HEIM')); },
  hilfe: () => zeigHilfe(), sammelja: () => { opt({ sammeln: true }); blatt.close(); kameraStart(false); }, sammelnein: () => { opt({ sammeln: false }); blatt.close(); kameraStart(false); },
  teilen: async () => { const url = MIT_SERVER ? OEFFENTLICH : location.origin + location.pathname; try { if (navigator.share) await navigator.share({ title: 'Dart-Zähler', text: 'Dart-Zähler: Handy vor die Scheibe stellen, er zählt mit. Einfach den Link öffnen:', url }); else { await navigator.clipboard.writeText(url); hinweis('Link kopiert'); } } catch (e) { if (e.name !== 'AbortError') hinweis(url, 9000); } },
  olink: async () => { const t = `Dart online: Raumcode ${speicher.optionen.raum}`; try { navigator.share ? await navigator.share({ text: t }) : (await navigator.clipboard.writeText(t), hinweis('Code kopiert')); } catch {} },
  ostart: () => { const l = praefix(S.netz.daten, 'lobby/'), c = spielCfg([]); c.spieler = l.map(([, s]) => ({ id: s.id, name: s.name, farbe: s.farbe })); const alt = S.netz.daten.onlinespiel, o = {}; if (alt) for (const k in S.netz.daten) if (k.startsWith(`w/${alt.id}/`)) o[k] = null; S.netz.setze({ ...o, onlinespiel: { id: neuId(12), start: Date.now(), cfg: zahlenVerteilen(c), besitzer: Object.fromEntries(l.map(([g, s]) => [s.id, g])) } }); },
};
/** Einmalige Frage vor dem ersten Kamerastart; ohne Antwort wird nichts verschickt */
function frageSammeln() {
  blatt.innerHTML = `<div class="kopf"><h1>Hilfst du mit?</h1></div><p>Die Erkennung wird besser, wenn sie viele Scheiben kennt. Dafür kann die App während des Spiels Bilder schicken.</p><ul class="matt" style="margin:12px 0;padding-left:20px"><li>Geschickt werden Bilder der Scheibe mit etwas Rand und dem erkannten Treffer. Personen oder ein Stück vom Zimmer können darauf zu sehen sein.</li><li>Keine Namen, kein Ton. Dein Gerät bekommt nur ein zufälliges Kürzel.</li><li>Die Bilder landen im Google Drive des Machers dieser App und dienen nur dazu, die Erkennung zu verbessern.</li><li>Du kannst es in den Einstellungen jederzeit ausschalten. Dort steht auch dein Kürzel, falls deine Bilder gelöscht werden sollen.</li></ul><div class="reihe">${knopf('sammelnein', 'Nein danke')}${knopf('sammelja', 'Ja, Bilder schicken')}</div><p class="matt klein" style="margin-top:10px">Die App funktioniert in beiden Fällen gleich.</p>`;
  if (!blatt.open) blatt.showModal();
}
const OEFFENTLICH = 'https://rene440.github.io/dart-zaehler/';
/** Kurze Einführung: kommt beim ersten Öffnen von selbst, später über „So geht’s“ */
function zeigHilfe() {
  opt({ hilfe: true });
  blatt.innerHTML = `<div class="kopf"><h1>So geht’s</h1></div><ol class="schritte"><li><b>Namen eintragen</b><span>Dann ein Spiel aussuchen und auf „Los geht’s“ tippen.</span></li><li><b>Handy hinstellen</b><span>Fest auf ein Stativ, schräg neben die Scheibe. Die ganze Scheibe muss im Bild sein, ohne Pfeile.</span></li><li><b>Kamera erlauben</b><span>Die Scheibe wird von allein gesucht.${MIT_SERVER || sammelnMoeglich ? '' : ' Das Bild bleibt auf dem Handy.'}</span></li><li><b>Werfen</b><span>Jeder Treffer erscheint von selbst. Nach dem Ziehen der Pfeile ist der Nächste dran.</span></li></ol><p class="matt klein">Stimmt ein Wurf nicht? Darauf tippen und im Foto zeigen, wo der Pfeil steckt.</p><p class="matt klein">Pfeilerkennung: Modell des <a href="https://github.com/Zaybrah/knurl" target="_blank" rel="noopener">Knurl-Projekts</a> (CC BY-SA 4.0). <a href="ki/LIZENZEN.txt" target="_blank">Alle Lizenzen</a></p>${knopf('blattzu', 'Alles klar', 'haupt breit')}`;
  if (!blatt.open) blatt.showModal();
}
const turnierLink = () => `${location.origin}${location.pathname}#t=${S.netz.code}`;
/** Name dieser Scheibe im Turnier; Standardnamen werden durchnummeriert */
function scheibeMelden() {
  const ich = speicher.geraet, da = new Set(praefix(S.netz.daten, 'scheibe/').filter(([k]) => k !== ich).map(([, s]) => s.name)); let b = speicher.optionen.brett;
  if (da.has(b)) { let i = 1; while (da.has('Scheibe ' + i)) i++; b = 'Scheibe ' + i; opt({ brett: b }); } S.netz.setze({ ['scheibe/' + ich]: { name: b } });
}
async function turnierBei(code, sicher) {
  if (S.netz.code === code) return zu('turnier'); S.beitritt = code; const t = turnierStand(S.netz.daten); if (t && !siegerName(t) && !sicher) return fragen('Auf diesem Handy läuft schon ein Turnier. Wenn du beim anderen mitmachst, ist es hier weg.', 'Trotzdem mitmachen', 'tbeija');
  const r = await S.netz.tritBei(code); if (!r) return hinweis(r === null ? 'Keine Verbindung. Versuch es gleich noch einmal.' : 'Dieses Turnier gibt es nicht oder es ist schon beendet', 6000); scheibeMelden(); zu('turnier'); hinweis(`Du bist dabei als „${speicher.optionen.brett}“`, 4000);
}
/** Link aus dem QR-Code: …#t=CODE */
function linkPruefen() { const m = location.hash.match(/^#t=([A-Z2-9]{8})$/); if (!m || !teilenMoeglich) return false; history.replaceState(null, '', location.pathname + location.search); if (S.spiel) hinweis('Beende erst das laufende Spiel und scanne dann noch einmal', 5000); else { zu('turnier'); turnierBei(m[1]); } return true; }
function raumWechsel(code) { opt({ raum: code }); verbinde(); if (code !== 'HEIM') beitreten(); male(); }
function beitreten() { const s = speicher.spieler.find(s => s.id === S.oi); if (s) S.netz.setze({ ['lobby/' + speicher.geraet]: { id: s.id, name: s.name, farbe: s.farbe } }); }
document.addEventListener('click', e => { const b = e.target.closest('[data-tat]'), a = document.activeElement; if (b && !b.disabled && a?.matches('input[type=text]')) a.blur(); if (b && !b.disabled) TAT[b.dataset.tat]?.(b); });
document.addEventListener('submit', e => { const f = e.target.dataset.form; if (!f) return; e.preventDefault(); const d = new FormData(e.target);
  if (f === 'spname') { const n = String(d.get('name')).trim(), id = e.target.dataset.id, L = speicher.spieler; if (!n) return; if (L.some(s => s.id !== id && s.name.toLowerCase() === n.toLowerCase())) return hinweis('Den Namen gibt es schon'); speicher.spieler = L.map(s => s.id === id ? { ...s, name: n } : s); male(); spielerListe(); return; }
  if (f === 'spieler') { const n = String(d.get('name')).trim(); if (!n) return; const frueher = speicher.entfernt.find(s => s.name.toLowerCase() === n.toLowerCase()); const L = speicher.spieler; if (L.some(s => s.name.toLowerCase() === n.toLowerCase())) return hinweis('Den Namen gibt es schon'); if (frueher) speicher.entfernt = speicher.entfernt.filter(x => x !== frueher && x.id !== frueher.id); const s = frueher || { id: neuId(), name: n, farbe: FARBEN.find(c => !L.some(x => x.farbe === c)) || FARBEN[L.length % FARBEN.length] }; speicher.spieler = [...L, s]; if (S.seite === 'turnier') S.tw.push(s.id); else speicher.wahl = [...speicher.wahl, s.id]; male(); $('input[name=name]')?.focus(); }
  if (f === 'tcode') { const c = String(d.get('code')).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 8) return hinweis('Der Code hat acht Zeichen'); turnierBei(c); return; }
  if (f === 'raum') { const c = String(d.get('code')).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 5) return hinweis('Der Code hat fünf Zeichen'); raumWechsel(c); } });
document.addEventListener('change', async e => { const a = e.target.dataset.aend; if (!a) return; if (a === 'brett') { opt({ brett: e.target.value.trim() || 'Scheibe 1' }); sende(); if (S.netz.code) scheibeMelden(); } else if (a === 'import') { try { hinweis(`${await einspielen(await e.target.files[0].text())} Spiele eingelesen`); blatt.close(); male(); } catch (f) { hinweis(f.message, 5000); } } else { opt({ [a]: e.target.checked }); if (a === 'senden' && !e.target.checked) abmelden(); if (a === 'hd' && S.kamera?.an && !S.demo) { await kameraStart(false); } } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) hell(); if (!document.hidden && S.kamera?.an) { S.kamera._wach(); S.kamera.weiter().then(gut => { if (!gut) { diagnose('kamera-neustart'); S.kamAn = false; if (S.seite === 'spiel') zu('kamera'); kameraStart(false); } }); } });
addEventListener('keydown', e => { if (S.seite === 'spiel' && !blatt.open && e.key === 'Backspace' && e.target === document.body) zurueck(); });
setInterval(() => { if (S.spiel && S.netz?.verbunden) sende(); }, 60000);
if (!MIT_SERVER) for (const b of document.querySelectorAll('#leiste [data-s=online]')) b.remove();
verbinde(); zu('start'); window.dart = S; blatt.addEventListener('close', () => { if (S.seite === 'turnier') male(); }); addEventListener('hashchange', linkPruefen); if (!linkPruefen() && !speicher.optionen.hilfe && !speicher.spieler.length) zeigHilfe();
