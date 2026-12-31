// Spielregeln. Der Spielstand wird immer komplett aus der Liste der Würfe berechnet –
// dadurch sind Rückgängig, nachträgliches Korrigieren und der Abgleich zwischen Geräten einfach.
import { mach, ZAHLEN } from './scheibe.js';
export const MODI = {
  x01: { name: 'X01', text: 'Von 301, 501 oder 701 auf null', regeln: ['Jeder startet mit derselben Punktzahl, meist 501. Was du triffst, wird abgezogen.', 'Wer zuerst genau auf null kommt, gewinnt das Leg. Üblich ist, dass der letzte Pfeil ein Doppel sein muss.', 'Wirfst du mehr als nötig, ist die Aufnahme überworfen: Sie zählt nicht, und du stehst wieder wie davor.'] },
  cricket: { name: 'Cricket', text: '15 bis 20 und Bull schließen', regeln: ['Es zählen nur 15 bis 20 und das Bull. Jede Zahl musst du dreimal treffen, dann ist sie für dich geschlossen. Doppel zählt zweimal, Triple dreimal.', 'Triffst du eine geschlossene Zahl weiter, bekommst du Punkte, solange ein Gegner sie noch offen hat.', 'Es gewinnt, wer alles geschlossen hat und mindestens so viele Punkte hat wie die anderen.'] },
  killer: { name: 'Killer', text: 'Triff die Doppel der anderen', min: 2, regeln: ['Jeder bekommt eine eigene Zahl und drei Leben. Die Zahlen verteilt die App.', 'Triff zuerst das Doppel deiner Zahl, dann bist du Killer.', 'Als Killer nimmst du jedem ein Leben, dessen Doppel du triffst. Triffst du dein eigenes, verlierst du selbst eins.', 'Wer zuletzt noch Leben hat, gewinnt.'] },
  shanghai: { name: 'Shanghai', text: 'Runde für Runde eine Zahl weiter', regeln: ['In Runde 1 zählt nur die 1, in Runde 2 nur die 2, und so weiter bis zur 7.', 'Doppel zählt doppelt, Triple dreifach. Andere Zahlen bringen nichts.', 'Triffst du die Zahl in einer Aufnahme einfach, doppelt und dreifach, ist das ein Shanghai, und du gewinnst sofort.', 'Sonst gewinnt, wer am Ende die meisten Punkte hat.'] },
  halbieren: { name: 'Halbieren', text: 'Triff das Ziel oder verliere die Hälfte', regeln: ['Jeder startet mit 40 Punkten. Die Ziele kommen der Reihe nach: 15, 16, Doppel, 17, 18, Triple, 19, 20, Bull.', 'Jeder Treffer aufs Ziel bringt seine Punkte dazu.', 'Trifft keiner deiner drei Pfeile das Ziel, werden deine Punkte halbiert (aufgerundet).', 'Nach neun Runden gewinnt, wer die meisten Punkte hat.'] },
  bob27: { name: 'Bob’s 27', text: 'Doppeltraining der Profis', regeln: ['Du startest mit 27 Punkten und wirfst in jeder Runde auf ein Doppel: erst Doppel 1, dann Doppel 2, bis Doppel 20 und zum Schluss das Bull.', 'Jeder Treffer bringt den Wert des Doppels dazu. Triffst du mit keinem Pfeil, wird er einmal abgezogen.', 'Fällst du auf null oder darunter, bist du raus. Gut auch allein zum Üben.'] },
  rauswerfen: { name: 'Rauswerfen', text: 'Genau auf 301, Gegner auf null', min: 2, regeln: ['Alle starten bei null und sammeln Punkte. Wer zuerst genau 301 erreicht, gewinnt.', 'Stehst du nach deiner Aufnahme auf demselben Stand wie ein Gegner, fällt der auf null zurück.', 'Kommst du über 301, zählt die ganze Aufnahme nicht.'] },
  letzter: { name: 'Letzter fliegt', text: 'Wer am wenigsten wirft, ist raus', min: 2, regeln: ['In jeder Runde wirft jeder drei Pfeile. Es zählen nur die Punkte dieser Runde.', 'Wer die wenigsten Punkte hat, scheidet aus. Bei Gleichstand auf dem letzten Platz bleiben alle drin.', 'Wer übrig bleibt, gewinnt. Mit mehreren Spielern am schönsten.'] },
  uhr: { name: 'Rund um die Uhr', text: '1 bis 20 der Reihe nach, dann Bull', regeln: ['Triff die Zahlen der Reihe nach von 1 bis 20 und zum Schluss das Bull.', 'Einfach, Doppel und Triple zählen gleich: Es geht immer eine Zahl weiter.', 'Wer zuerst das Bull trifft, gewinnt.'] },
  punkte: { name: 'Highscore', text: 'Wer sammelt die meisten Punkte?', regeln: ['Jeder wirft gleich viele Runden mit je drei Pfeilen, alle Punkte werden zusammengezählt.', 'Wer am Ende die meisten hat, gewinnt.'] },
  training: { name: 'Training', text: 'Frei werfen, alles für die Statistik', regeln: ['Wirf ohne Ziel und ohne Ende. Jeder Treffer landet in deiner Statistik.', 'So siehst du, wohin deine Pfeile meistens gehen.'] },
};
/** Modi ohne möglichen Gleichstand – nur die taugen für ein Turnier */
export const TURNIERMODI = ['x01', 'cricket', 'killer', 'rauswerfen', 'letzter', 'uhr'];
const HALB = [['15', f => f.zahl === 15], ['16', f => f.zahl === 16], ['ein Doppel', f => f.ring === 'D' || f.ring === 'DB'], ['17', f => f.zahl === 17], ['18', f => f.zahl === 18], ['ein Triple', f => f.ring === 'T'], ['19', f => f.zahl === 19], ['20', f => f.zahl === 20], ['Bull', f => f.zahl === 25]];
const RUNDENZAHL = { shanghai: 7, halbieren: 9, bob27: 21 };
/** Killer: jedem Spieler eine eigene Zufallszahl geben */
export function zahlenVerteilen(cfg, zufall = Math.random) { if (cfg.modus !== 'killer') return cfg; const z = [...ZAHLEN]; return { ...cfg, spieler: cfg.spieler.map(s => ({ ...s, zahl: z.splice(Math.floor(zufall() * z.length), 1)[0] })) }; }
export const STANDARD = { modus: 'x01', start: 501, ein: 'einfach', aus: 'doppel', legs: 1, runden: 10 };
export const CRICKET = [20, 19, 18, 17, 16, 15, 25];
const istDoppel = f => f.ring === 'D' || f.ring === 'DB';
export const vonId = id => id === 'M' ? mach('M', 0) : id === 'DB' ? mach('DB', 25) : id === 'SB' ? mach('SB', 25) : mach(id[0], +id.slice(1));

/** wuerfe: [{f:'T20', x, y, ...}] oder {ende:true} (Aufnahme vorzeitig beendet) */
export function rechne(cfg, wuerfe) {
  const n = cfg.spieler.length, c = { ...STANDARD, ...cfg };
  const st = { modus: c.modus, spieler: c.spieler.map(s => ({ ...s, legs: 0, pfeile: 0, punkteSumme: 0, erste9: [0, 0], doppelVersuche: 0, doppelTreffer: 0 })), leg: 1, beginnt: 0, dran: 0, aufnahme: [], aufnahmen: [], fertig: false, sieger: null, meldung: null };
  const neuesLeg = () => { for (const s of st.spieler) Object.assign(s, { rest: c.start, drin: c.ein !== 'doppel', legPfeile: 0, marken: Object.fromEntries(CRICKET.map(k => [k, 0])), punkte: 0, ziel: 1, runde: 0, raus: false, leben: 3, killer: false, rundenPunkte: null }); if (c.modus === 'halbieren') st.spieler.forEach(s => { s.punkte = 40; }); if (c.modus === 'bob27') st.spieler.forEach(s => { s.punkte = 27; }); if (c.modus === 'killer') st.spieler.forEach((s, i) => { s.zahl ??= ZAHLEN[(i * 7) % 20]; }); st.dran = st.beginnt; };
  neuesLeg(); let vorher = null, vorherPunkte = 0;
  const legSieg = i => {
    const s = st.spieler[i]; s.legs++; st.meldung = { art: 'leg', spieler: i };
    if (s.legs >= c.legs) { st.fertig = true; st.sieger = i; st.meldung = { art: 'spiel', spieler: i }; return; }
    st.leg++; st.beginnt = (st.beginnt + 1) % n; neuesLeg();
  };
  const beenden = (bust = false, gewonnen = false) => {
    const s = st.spieler[st.dran], A = st.aufnahme;
    const p = bust ? 0 : A.reduce((t, w) => t + (w.zaehlt ?? 0), 0), runde = s.runde;
    s.punkteSumme += p; s.runde++;
    if (s.legPfeile <= 9) { s.erste9[0] += p; s.erste9[1] += A.length; }
    if (!gewonnen) { // Wertung am Ende der Aufnahme
      if (c.modus === 'halbieren' && !A.some(w => w.getroffen)) { s.punkte = Math.ceil(s.punkte / 2); st.zusatz = 'halbiert'; } else st.zusatz = null;
      if (c.modus === 'bob27') { if (!A.some(w => w.getroffen)) s.punkte -= runde >= 20 ? 50 : 2 * (runde + 1); if (s.punkte <= 0) { s.raus = true; s.punkte = 0; } }
      if (c.modus === 'rauswerfen' && !bust && s.punkte > 0) st.spieler.forEach((o, i) => { if (i !== st.dran && o.punkte === s.punkte) { o.punkte = 0; st.zusatz = `${o.name} fällt auf null`; } });
      if (c.modus === 'letzter') s.rundenPunkte = p;
    }
    st.aufnahmen.push({ spieler: st.dran, wuerfe: A, punkte: p, bust, leg: st.leg, restVorher: vorher, gewonnen, rest: s.rest });
    st.aufnahme = [];
    if (gewonnen) return legSieg(st.dran);
    st.meldung = bust ? { art: 'bust', spieler: st.dran } : { art: 'aufnahme', spieler: st.dran, punkte: p };
    if (c.modus === 'letzter' && st.spieler.every(t => t.raus || t.rundenPunkte !== null)) { // Runde komplett: Schwächster fliegt
      const da = st.spieler.filter(t => !t.raus), m = Math.min(...da.map(t => t.rundenPunkte)), l = da.filter(t => t.rundenPunkte === m);
      if (l.length === 1 && da.length > 1) { l[0].raus = true; st.zusatz = `${l[0].name} ist raus`; } else st.zusatz = 'Gleichstand, alle bleiben drin'; for (const t of da) { t.letzteRunde = t.rundenPunkte; t.rundenPunkte = null; }
    }
    if (['letzter', 'killer'].includes(c.modus)) { const da = st.spieler.map((t, i) => i).filter(i => !st.spieler[i].raus); if (da.length === 1 && n > 1) return legSieg(da[0]); }
    if (!st.spieler.every(t => t.raus)) do st.dran = (st.dran + 1) % n; while (st.spieler[st.dran].raus);
    const grenze = RUNDENZAHL[c.modus] ?? (c.modus === 'punkte' ? c.runden : 0);
    if (grenze && st.spieler.every(t => t.raus || t.runde >= grenze)) {
      if (st.spieler.every(t => t.raus) && n === 1) { st.fertig = true; st.vorbei = true; st.meldung = { art: 'vorbei' }; return; }
      const m = Math.max(...st.spieler.map(t => t.punkte)), b = st.spieler.map((t, i) => i).filter(i => st.spieler[i].punkte === m);
      if (b.length > 1) { st.fertig = true; st.gleichstand = b; st.meldung = { art: 'gleichstand' }; }
      else legSieg(b[0]);
    }
  };
  wuerfe.forEach((w, index) => {
    if (st.fertig) return;
    const s = st.spieler[st.dran];
    if (w.ende) { if (st.aufnahme.length || w.leer) { if (!st.aufnahme.length) vorher = s.rest; while (st.aufnahme.length < 3 && !w.kurz) { st.aufnahme.push({ f: 'M', index: -1, feld: vonId('M'), zaehlt: 0, ersatz: true }); s.pfeile++; s.legPfeile++; } beenden(); } return; }
    if (!st.aufnahme.length) { vorher = s.rest; vorherPunkte = s.punkte; st.zusatz = null; }
    const feld = vonId(w.f), e = { ...w, index, feld, zaehlt: 0 };
    st.aufnahme.push(e); s.pfeile++; s.legPfeile++; st.meldung = { art: 'wurf', spieler: st.dran, feld };
    let bust = false, gewonnen = false, sofort = false;
    if (c.modus === 'x01') {
      const doppelMoeglich = c.aus === 'doppel' && s.drin && (s.rest === 50 || s.rest <= 40 && s.rest % 2 === 0 && s.rest > 0);
      if (doppelMoeglich) { s.doppelVersuche++; e.aufDoppel = true; }
      if (!s.drin && istDoppel(feld)) s.drin = true;
      if (s.drin) {
        const r = s.rest - feld.punkte, gut = c.aus === 'einfach' || istDoppel(feld) || c.aus === 'master' && feld.ring === 'T';
        if (r < 0 || r === 0 && !gut || r === 1 && c.aus !== 'einfach') { bust = true; s.rest = vorher; for (const q of st.aufnahme) q.zaehlt = 0; }
        else { s.rest = r; e.zaehlt = feld.punkte; if (r === 0) { gewonnen = true; if (doppelMoeglich) s.doppelTreffer++; } }
      }
      // Einstieg erst in dieser Aufnahme und dann überworfen: Einstieg gilt wieder als offen
      if (bust && c.ein === 'doppel' && vorher === c.start) s.drin = false;
    } else if (c.modus === 'cricket') {
      if (feld.zahl in s.marken) {
        const k = feld.zahl, neu = s.marken[k] + feld.faktor, drueber = Math.max(0, neu - 3); s.marken[k] = Math.min(3, neu);
        if (drueber && st.spieler.some((o, i) => i !== st.dran && o.marken[k] < 3)) { const p = drueber * k; s.punkte += p; }
        e.marken = feld.faktor;
      }
      e.zaehlt = feld.punkte;
      if (CRICKET.every(k => s.marken[k] >= 3) && st.spieler.every(o => o.punkte <= s.punkte)) gewonnen = true;
    } else if (c.modus === 'uhr') {
      e.zaehlt = feld.punkte;
      if (feld.zahl === (s.ziel > 20 ? 25 : s.ziel)) { s.ziel++; e.getroffen = true; if (s.ziel > 21) gewonnen = true; }
    } else if (c.modus === 'killer') {
      e.zaehlt = feld.punkte; const wer = feld.ring === 'D' ? st.spieler.findIndex(o => o.zahl === feld.zahl && !o.raus) : -1;
      if (wer >= 0) { const o = st.spieler[wer]; if (!s.killer) { if (wer === st.dran) { s.killer = true; e.getroffen = true; } } else { e.getroffen = true; if (--o.leben <= 0) { o.raus = true; const da = st.spieler.map((t, i) => i).filter(i => !st.spieler[i].raus); if (da.length === 1 && n > 1) { if (da[0] === st.dran) gewonnen = true; else sofort = true; } else if (wer === st.dran) sofort = true; } } }
    } else if (c.modus === 'shanghai') {
      if (feld.zahl === s.runde + 1) { s.punkte += feld.punkte; e.zaehlt = feld.punkte; e.getroffen = true; if (new Set(st.aufnahme.filter(w => w.getroffen).map(w => w.feld.ring)).size === 3) { gewonnen = true; st.zusatz = 'Shanghai!'; } }
    } else if (c.modus === 'halbieren') {
      if (HALB[s.runde][1](feld)) { s.punkte += feld.punkte; e.zaehlt = feld.punkte; e.getroffen = true; }
    } else if (c.modus === 'bob27') {
      if (feld.id === (s.runde >= 20 ? 'DB' : 'D' + (s.runde + 1))) { s.punkte += feld.punkte; e.zaehlt = feld.punkte; e.getroffen = true; }
    } else if (c.modus === 'rauswerfen') {
      if (s.punkte + feld.punkte > 301) { bust = true; s.punkte = vorherPunkte; for (const q of st.aufnahme) q.zaehlt = 0; } else { s.punkte += feld.punkte; e.zaehlt = feld.punkte; if (s.punkte === 301) gewonnen = true; }
    } else { s.punkte += feld.punkte; e.zaehlt = feld.punkte; }
    if (gewonnen) beenden(false, true); else if (bust) beenden(true); else if (sofort || st.aufnahme.length === 3) beenden();
  });
  for (const s of st.spieler) { const offen = st.spieler[st.dran] === s ? st.aufnahme : []; const p = s.punkteSumme + offen.reduce((t, w) => t + w.zaehlt, 0); s.schnitt = s.pfeile ? p / s.pfeile * 3 : 0; s.schnitt9 = s.erste9[1] ? s.erste9[0] / s.erste9[1] * 3 : 0; }
  if (!st.fertig) { const s = st.spieler[st.dran]; st.zielText = c.modus === 'shanghai' ? `auf die ${s.runde + 1}` : c.modus === 'halbieren' ? `auf ${/^\d/.test(HALB[s.runde][0]) ? 'die ' : s.runde === 8 ? 'das ' : ''}${HALB[s.runde][0]}` : c.modus === 'bob27' ? `auf ${s.runde >= 20 ? 'das Bull' : 'Doppel ' + (s.runde + 1)}` : c.modus === 'uhr' ? `auf ${s.ziel > 20 ? 'das Bull' : 'die ' + s.ziel}` : c.modus === 'killer' ? (s.killer ? 'als Killer' : `auf Doppel ${s.zahl}`) : c.modus === 'rauswerfen' ? `(noch ${301 - s.punkte})` : ''; }
  if (!st.fertig && c.modus === 'x01') st.finish = finish(st.spieler[st.dran].rest, 3 - st.aufnahme.length, c.aus);
  return st;
}
// ---------- Finish-Vorschläge
const DOPPEL = [20, 16, 8, 4, 12, 18, 10, 14, 6, 2, 24, 17, 19, 15, 13, 11, 9, 7, 5, 3, 1].filter(n => n <= 20);
const cache = new Map();
export function finish(rest, pfeile, aus = 'doppel') {
  if (rest < (aus === 'einfach' ? 1 : 2) || rest > 180 || pfeile < 1) return null;
  const k = `${rest}/${pfeile}/${aus}`; if (cache.has(k)) return cache.get(k);
  const letzte = [...DOPPEL.map((n, i) => ['D' + n, 2 * n, i * .5]), ['DB', 50, 6]];
  if (aus !== 'doppel') for (let n = 20; n; n--) letzte.push(['T' + n, 3 * n, 9 + (20 - n) * .3]);
  if (aus === 'einfach') { for (let n = 20; n; n--) letzte.push(['S' + n, n, -3 + (20 - n) * .01]); letzte.push(['SB', 25, 1]); }
  const vor = []; for (let n = 20; n; n--) { vor.push(['T' + n, 3 * n, 2 + (20 - n) * .5]); vor.push(['S' + n, n, (20 - n) * .05]); } vor.push(['SB', 25, 2.5], ['DB', 50, 5]);
  let best = null; const nimm = (l, w) => { if (!best || w < best.w) best = { l, w }; };
  for (const [a, pa, wa] of letzte) {
    if (pa === rest) nimm([a], wa);
    if (pfeile > 1) for (const [b, pb, wb] of vor) {
      if (pb + pa === rest) nimm([b, a], 20 + wa + wb);
      if (pfeile > 2 && pb + pa < rest) for (const [c, pc, wc] of vor) if (pc >= pb && pc + pb + pa === rest) nimm([c, b, a], 45 + wa + wb + wc);
    }
  }
  const e = best && best.l.map(i => vonId(i).name); cache.set(k, e); return e;
}
/** Nächster Gegner im Uhrzeigersinn neben n – für die manuelle Eingabe */
export const nachbarn = n => { const i = ZAHLEN.indexOf(n); return [ZAHLEN[(i + 19) % 20], ZAHLEN[(i + 1) % 20]]; };
