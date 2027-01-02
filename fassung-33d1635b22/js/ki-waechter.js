// Ablauf mit neuronalem Netz: In jedem ruhigen Bild die Spitzen suchen und mit den schon gezählten Pfeilen abgleichen.
// Ohne geladenes Netz (this.ki) arbeitet unverändert die klassische Erkennung aus waechter.js.
import { Waechter } from './waechter.js';
import { richte, vermesse, nachjustieren, guete, loese } from './kalibrierung.js';
import { mal, raumlage, zumBild, zurScheibe } from './kamera-modell.js';
import { verschiebung, findePfeile } from './pfeilsuche.js';
import { feld, nachbar } from './scheibe.js';
const SICHER = .45, KLAR = .7, PERSON = .16, NAH = 9, weit = (a, b) => Math.hypot(a.rx - b.rx, a.ry - b.ry), mitte = l => { l.sort((a, b) => a - b); return l[l.length >> 1]; };
/** Wo die vier Ecken des Netzes auf der Normscheibe liegen */
const ECKEN = [-9, 171, 261, 81].map(w => [170 * Math.sin(w * Math.PI / 180), -170 * Math.cos(w * Math.PI / 180)]);
const farbe = (b, kal, x, y) => { const [u, v] = zumBild(kal, x, y).map(Math.round); if (!(u > 0 && v > 0 && u < b.w - 1 && v < b.h - 1)) return null; const o = [0, 0, 0]; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = ((v + j) * b.w + u + i) * 4; o[0] += b.data[k]; o[1] += b.data[k+1]; o[2] += b.data[k+2]; } return o.map(t => t / 9); };
const summe = f => f[0] + 2 * f[1] + f[2] + 4, ab = (a, b, f) => Math.hypot(a[0] - b[0] * f, a[1] - b[1] * f, a[2] - b[2] * f);

export class KiWaechter extends Waechter {
  zurueck() { super.zurueck(); this.falsch = []; this.offen = []; this.versuch = 0; this.warte = 0; this.fehltSeit = 0; this.refPasst = false; this.refKl = null; this.leerKl = null; this.wegZahl = 0; this.nachgesehen = 0; this.lauf = (this.lauf || 0) + 1; }
  bild(b, t) { return this.ki ? this._bildKi(b, t) : super.bild(b, t); }
  async _bildKi(b, t) {
    if (!this.kal) return []; if (b.w !== this.kal.w || b.h !== this.kal.h) { this.kal = null; return [{ typ: 'verloren' }]; }
    const kl = this._regung(b); if (this.unruhig) { this.puffer = []; this.ruheSeit = t;
      if (this.pfeile.length && this.leer && t - this.nachgesehen > 200) { this.nachgesehen = t; this.wegZahl = this._alleWeg(b) ? this.wegZahl + 1 : 0; if (this.wegZahl >= 2) return this._schonWeg(); } // schon beim Ziehen merken, dass alle Pfeile weg sind
      return []; }
    this.puffer.push(b); if (this.puffer.length > 3) this.puffer.shift(); if (this.puffer.length < 3 || t - this.ruheSeit < 220) return [];
    const g = guete(b, this.kal).wert; if (this.gut === undefined || g > this.gut) this.gut = g; const schief = g < Math.max(.6, this.gut * .86);
    if (this.refKl && !this.versuch && !(schief && t - (this.schiefZeit || -1e9) > 1500)) { let d = this._anteil(this.refKl, kl, 6); if (d >= .0012) { const v = verschiebung(this.ref, b, this.B); if (v && Math.hypot(...v) > .4 && Math.hypot(...v) < 14) d = Math.min(d, this._anteil(this.refKl, this._klein(b, v), 6)); } if (d < .0012) { if (this.pfeile.length && t - this.nachgesehen > 1500) { this.nachgesehen = t; if (this._wieLeer(b, kl)) return this._schonWeg(true); } return []; } }
    if (this.pfeile.length && !schief && this._wieLeer(b, kl)) return this._schonWeg(true);
    if (t < this.warte) return [];
    const cur = this._mittel(); if (this.ref && this.refPasst && !this.versuch) this._mitfuehren(cur);
    const lauf = this.lauf, frage = async (kal, art) => { const r = await this.ki(cur, kal, art); return lauf === this.lauf ? r : null; };
    let kal = this.kal, r = await frage(kal, this.versuch % 2 ? 'strecke' : 'front'); if (!r) return []; if (schief) this.schiefZeit = t;
    // Liegt die Ausrichtung noch richtig? Das Netz sieht vier feste Punkte der Scheibe, auch wenn Hand oder Pfeile einen Teil verdecken
    const ab4 = e => { const l = e.map((p, i) => p && Math.hypot(p.x - ECKEN[i][0], p.y - ECKEN[i][1])).filter(v => v !== null).sort((a, c) => a - c); return l.length < 3 ? null : l[l.length >> 1]; };
    let daneben = ab4(r.ecken); if (daneben === null && schief) return this._lagePruefen(b, t) || [];
    if (daneben > 3.5) {
      let neu = kal; for (let n = 0; n < 3; n++) { neu = ausEcken(neu, r.ecken); r = neu && await frage(neu, 'front'); if (!r) return []; daneben = ab4(r.ecken); if (daneben === null) return this._lagePruefen(b, t) || []; if (daneben < 1.5) break; }
      if (daneben > 4) return []; const fein = nachjustieren(cur, neu); if (fein && ECKEN.every(([x, y]) => { const p = zumBild(fein, x, y), q = zumBild(neu, x, y); return Math.hypot(p[0] - q[0], p[1] - q[1]) < 5 * this.mm; })) neu = { ...neu, ...fein };
      const puffer = this.puffer, aus = this._umgezogen({ ...neu, Hi: undefined }, cur); this.puffer = puffer; return aus;
    }
    if (schief) this.gut = g; // richtig ausgerichtet, nur verdeckt oder anderes Licht
    const D = r.funde.filter(d => Math.hypot(d.x, d.y) < 222).map(d => ({ s: d.s, rx: d.x, ry: d.y })); this.funde = D; kal = this.kal;
    if (!this.ref) { this.falsch = D; this._fertig(cur, kl); this._merkeLeer(cur); return [{ typ: 'bereit' }]; }
    return this._werte(D, cur, kl, t);
  }
  _fertig(cur, kl) { this.ref = cur; this.refKal = this.kal; this.refPasst = true; this.refKl = kl; this.versuch = 0; this.offen = []; this.warte = 0; this.gezaehlt = false; }
  _nochmal(t) { this.versuch++; this.warte = t + 120; }
  _werte(D, cur, kl, t) {
    const aus = []; D = D.filter(d => !this.falsch.some(f => weit(d, f) < 6)); for (const p of this.pfeile) if (p.rx === undefined) { p.rx = p.x; p.ry = p.y; }
    // 1) Welche gezählten Pfeile stecken noch?
    const paare = this.pfeile.flatMap(p => D.map(d => [weit(p, d), p, d])).filter(x => x[0] < NAH).sort((a, b) => a[0] - b[0]), da = new Set(), belegt = new Set(); for (const [, p, d] of paare) if (!da.has(p) && !belegt.has(d)) { da.add(p); belegt.add(d); }
    let neu = D.filter(d => !belegt.has(d)); const K = this.pfeile, lose = K.filter(p => !da.has(p)), fort = lose.map(p => this._fort(p, cur)), klar = fort.includes(true) && !fort.includes(false), person = this._person(cur, kl);
    // Was wie ein gezählter Pfeil aussieht, aber schon auf der leeren Scheibe so war, hält den Wechsel nicht auf
    if (klar && da.size && [...da].every(p => this._wieVorher(p, cur))) da.clear();
    if (K.length && !da.size) { // keiner mehr zu sehen: gezogen oder verdeckt?
      this.fehltSeit ||= t; const dauer = t - this.fehltSeit, frisch = neu.some(d => d.s >= SICHER);
      if (klar ? this.versuch >= 1 : fort.every(v => v !== false) ? dauer > 600 && this.versuch >= 2 : dauer > (frisch ? 2000 : 5000)) { aus.push(...this._geleert(D, cur)); neu = D.filter(d => d.s >= .2); }
      else { this._nochmal(t); if (this.versuch > 2) this.warte = t + 700; return aus; }
    } else { this.fehltSeit = 0; if (fort.some(v => v === true)) { if (!this.versuch) { this._nochmal(t); return aus; } if (this.phase !== 'abraeumen') { this.phase = 'abraeumen'; aus.push({ typ: 'abraeumen' }); } } else if (!lose.length) this.phase = 'bereit'; }
    // 2) Neue Pfeile: deutliche sofort, schwache erst, wenn sie im nächsten Bild wieder da sind
    const frei = () => 3 - this.pfeile.length, zahl = this.pfeile.length, geleert = aus.some(e => e.typ === 'leer'), offen = [];
    neu.sort((a, b) => b.s - a.s); neu = neu.filter((d, i) => !neu.slice(0, i).some(e => weit(d, e) < 12 && (d.s < e.s * .75 || this._aufSchaft(d, e, .9))) && !(d.s < .6 && this.pfeile.some(p => weit(p, d) < 12))); // derselbe Pfeil doppelt gesehen
    for (const d of neu) {
      if (d.s < .2 || frei() <= 0) continue; if (this.pfeile.some(p => weit(p, d) < 4)) continue;
      if (this.refPasst && !geleert && !this._neuHier(d, cur) && !(d.s >= .6 && !this.pfeile.some(p => this._aufSchaft(d, p)) && !this._wieVorher(d, cur))) continue; // neu seit dem letzten Bild, oder vorhin übersehen und auf der leeren Scheibe nicht da
      const stark = d.s >= SICHER, vorher = this.offen.find(o => weit(o, d) < 6), s = vorher ? (d.s + vorher.s) / 2 : d.s, ziehen = this.phase === 'abraeumen'; if (!stark && this.pfeile.some(p => this._aufSchaft(d, p))) continue;
      // Sofort zählt nur, was ganz eindeutig ist. Alles andere muss im nächsten Bild aus der anderen Ansicht wieder da sein.
      if ((!person || this.versuch >= 4) && (vorher ? s >= (ziehen ? .6 : .3) : d.s >= KLAR && !ziehen)) aus.push(...this._zaehle(d, cur, s)); else offen.push(d);
    }
    if (this.pfeile.length > zahl) this.gezaehlt = true;
    if (this.pfeile.length > zahl && !offen.length) { this._fertig(cur, kl); return aus; }
    if (person && this.versuch < 4) { this.offen = offen; this._nochmal(t); this.warte = t + 400; return aus; } // da steht jemand davor: abwarten
    if (this.versuch < 2 && (!geleert || offen.length)) { this.offen = offen; this._nochmal(t); return aus; }
    // 3) Es hat sich etwas geändert, aber das Netz sieht keinen neuen Pfeil: klassische Suche fragen, Ergebnis nur als „prüfen“
    if (this.refPasst && !geleert && !this.gezaehlt && frei() > 0 && this.phase !== 'abraeumen') {
      const { c, K: U, licht } = this._vergleiche(this.ref, cur), mm2 = this.mm * this.mm, fl = U.flaeche / mm2;
      if (fl > 300 && fl < this.B.w * this.B.h / mm2 * .22 && !licht) {
        const P = this._echt(findePfeile(this.ref, c, this.kal, this.lage, { B: this.B, K: U, max: 1, bekannt: this.pfeile.filter(p => p.echt).map(p => p.p) }), c, licht).filter(p => p.nadelDa >= 1.5 && p.steht > .7 && !this.pfeile.some(q => weit(q, { rx: p.x, ry: p.y }) < NAH));
        for (const p of P) { p.unsicher = true; p.echt = true; [p.rx, p.ry] = zurScheibe(this.kal, p.px, p.py); p.kal = this.kal; } aus.push(...(P.length ? this._melde(P, cur) : [{ typ: 'unklar', flaeche: Math.round(fl) }]));
      }
    }
    if (!this.pfeile.length && !D.length) this._merkeLeer(cur); this._fertig(cur, kl); return aus;
  }
  _zaehle(d, cur, s) {
    const [x, y] = richte(this.kal, d.rx, d.ry), [px, py] = zumBild(this.kal, d.rx, d.ry), nb = nachbar(x, y), h = this.lage.P(d.rx, d.ry + 10, 110);
    return this._melde([{ x, y, rx: d.rx, ry: d.ry, px, py, heck: [h[0], h[1]], feld: feld(x, y), alternativ: nb.feld, abstand: nb.abstand, sicher: s, staerke: 0, steht: 1, deck: 0, nadelDa: 0, unsicher: nb.abstand < 1.3 || s < SICHER, kal: this.kal, p: [d.rx, d.ry, 0, .12, 120] }], cur);
  }
  /** Anteil der Zellen, die sich gegenüber dem letzten fertigen Bild geändert haben: eine Person verdeckt viel mehr als drei Pfeile */
  _person(b, kl) {
    if (!this.refKl || this.refKl.length !== kl.length || this._anteil(this.refKl, kl, 12) <= PERSON) return false;
    const v = verschiebung(this.ref, b, this.B), l = v ? Math.hypot(...v) : 0; return !(l > .4 && l < 14 && this._anteil(this.refKl, this._klein(b, v), 12) <= PERSON); // nur verrutscht
  }
  /** Sieht die ganze Scheibe wieder aus wie leer? */
  _wieLeer(b, kl) {
    if (!this.leer) return false; if (this.leerB !== this.B) { this.leerB = this.B; this.leerKl = null; } this.leerKl ||= this._klein(this.leer); if (this.leerKl.length !== kl.length) return false;
    if (this._anteil(this.leerKl, kl, 8) < .0016) return true; const v = verschiebung(this.leer, b, this.B); return !!v && Math.hypot(...v) > .4 && Math.hypot(...v) < 14 && this._anteil(this.leerKl, this._klein(b, v), 8) < .0016;
  }
  /** Alle gezählten Pfeile sind im (auch bewegten) Bild nicht mehr da; verdeckte Stellen gelten nicht als weg */
  _alleWeg(b) { const kal = this.kal, v = this.ref && verschiebung(this.ref, b, this.B); if (v && Math.hypot(...v) > .4 && Math.hypot(...v) < 14) this.kal = { ...kal, H: schiebe(kal.H, v), Hi: undefined }; try { return this._sindWeg(b); } finally { this.kal = kal; } }
  /** Stativ oder Scheibe haben sich ein wenig bewegt: die Ausrichtung mitnehmen, damit Felder und Bildvergleiche weiter passen */
  _mitfuehren(cur) {
    const v = this._bringe(this.ref, cur); if (!v || v.weit < .5) return; let neu = { ...this.refKal, H: mal(v.M, this.refKal.H), Hi: undefined }; const n = v.weit > 1.5 && nachjustieren(cur, neu); if (n) neu = { ...neu, ...n, Hi: undefined };
    if (guete(cur, neu).wert < guete(cur, this.kal).wert - .03) return; this.kal = neu; this.lage = raumlage(neu);
  }
  _sindWeg(b) { for (const p of this.pfeile) if (p.rx === undefined) { p.rx = p.x; p.ry = p.y; } const f = this.pfeile.map(p => this._fort(p, b)); return f.includes(true) && this.pfeile.every((p, i) => f[i] === true || f[i] === null && this._wieVorher(p, b)); }
  _wieVorher(p, b) { if (!this.leer) return false; const { nah, f } = this._rund(p, 14, [[this.leer, this.leerKal2 || this.kal], [b, this.kal]]); return nah.length >= 10 && nah.filter(([a, c]) => ab(a, c, f[1]) > 32).length / nah.length < .06; }
  /** Pfeile sind weg, mit der bekannten leeren Scheibe weitermachen */
  _schonWeg(ruhig = false) { if (ruhig) { const cur = this._mittel(); if (this.ref && this.refPasst) this._mitfuehren(cur); this._merkeLeer(cur); } this.pfeile = []; this.phase = 'bereit'; this.fehltSeit = 0; this.wegZahl = 0; this.gezaehlt = false; this.offen = []; this.versuch = 0; this.warte = 0; this.ref = this.leer; this.refKal = this.leerKal2 || this.kal; this.refPasst = true; this.refKl = this.leerKal2 === this.kal ? this._klein(this.leer) : null; this.lauf++; return [{ typ: 'leer' }]; }
  _geleert(D, cur) {
    this.pfeile = []; this.phase = 'bereit'; this.fehltSeit = 0; this.falsch = this.falsch.filter(f => (this.funde || []).some(d => weit(d, f) < 6));
    if (!D.length) { const n = nachjustieren(cur, this.kal); if (n) { this.kal = { ...this.kal, ...n, Hi: undefined, fein: vermesse(cur, n) || this.kal.fein }; this.lage = raumlage(this.kal); } this._merkeLeer(cur); }
    return [{ typ: 'leer' }];
  }
  /** Punkte rund um eine Spitze in mehreren Bildern vergleichen, Helligkeit aus der Umgebung angeglichen */
  _rund(d, r, bilder) {
    const nah = [], fern = []; for (let y = -45; y <= 45; y += 2.5) for (let x = -45; x <= 45; x += 2.5) { const q = Math.hypot(x, y); if (q > 45 || q > r && q < 25) continue; const f = bilder.map(([b, kal]) => farbe(b, kal, d.rx + x, d.ry + y)); if (f.every(Boolean)) (q <= r ? nah : fern).push(f); }
    return { nah, f: bilder.map((_, i) => fern.length > 20 ? mitte(fern.map(q => summe(q[0]) / summe(q[i]))) : 1) };
  }
  /** Ist der Pfeil weg? true / false / null = nicht zu entscheiden */
  _fort(p, cur) {
    if (!this.leer || !p.bild || !p.kal) return null; const { nah, f } = this._rund(p, 24, [[this.leer, this.leerKal2 || this.kal], [p.bild, p.kal], [cur, this.kal]]); let sl = 0, sp = 0, n = 0;
    for (const [L, P, C] of nah) { if (ab(L, P, f[1]) < 38) continue; n++; const c = C.map(v => v * f[2]), q = P.map(v => v * f[1]); sl += Math.min(90, ab(c, L, 1)); sp += Math.min(90, ab(c, q, 1)); }
    const v = sl / (sp || 1); return n < 7 || v >= .75 && v < 1.05 ? null : v < .75;
  }
  _neuHier(d, cur) { const { nah, f } = this._rund(d, 14, [[this.ref, this.refKal], [cur, this.kal]]); return nah.length < 10 || nah.filter(([a, c]) => ab(a, c, f[1]) > 28).length / nah.length > .05; }
  /** Liegt die schwache Fundstelle nur auf dem Schaft eines anderen Pfeils? */
  _aufSchaft(d, p, kegel = .6) { const q = zurScheibe(this.kal, ...this.lage.P(p.rx, p.ry, 130)), a = q[0] - p.rx, b = q[1] - p.ry, x = d.rx - p.rx, y = d.ry - p.ry, l = Math.hypot(a, b), m = Math.hypot(x, y); return m < l && (a * x + b * y) / (l * m || 1) > Math.cos(kegel); }
  _merkeLeer(b) { super._merkeLeer(b); this.leerKal2 = this.kal; this.leerKl = null; }
  _umgezogen(neu, cur) {
    if (!this.ki) return super._umgezogen(neu, cur);
    const alt = this.kal, a = zumBild(alt, 0, 0), n = zumBild(neu, 0, 0), { pfeile, phase, leer, leerKal2, falsch, ruheSeit } = this; neu.fein = vermesse(cur, neu) || alt.fein; this.setzeKal(neu);
    Object.assign(this, { pfeile, phase, leer, leerKal2, falsch, ruheSeit, blind: 0, gut: undefined, ref: leer ? cur : null }); return [{ typ: Math.hypot(a[0] - n[0], a[1] - n[1]) > 4 ? 'kamera-bewegt' : 'licht-geaendert' }];
  }
}
const schiebe = (H, v) => [0, 1, 2].map(i => H[i] + v[0] * H[6 + i]).concat([0, 1, 2].map(i => H[3 + i] + v[1] * H[6 + i]), H.slice(6));
/** Ausrichtung so verbessern, dass die gesehenen Ecken auf ihre Sollstellen fallen (4 Punkte: Homographie, 3: affin) */
function ausEcken(kal, ecken) {
  const A = [], B = []; ecken.forEach((e, i) => { if (!e) return; const [X, Y] = ECKEN[i], { x, y } = e; A.push([X, Y, 1, 0, 0, 0, -x * X, -x * Y], [0, 0, 0, X, Y, 1, -y * X, -y * Y]); B.push(x, y); });
  const n = A.length === 8 ? 8 : 6, h = loese(A.slice(0, n).map(z => z.slice(0, n)), B.slice(0, n)); if (!h || h.some(v => !Number.isFinite(v))) return null; while (h.length < 8) h.push(0);
  return { ...kal, H: mal(kal.H, [...h, 1]), Hi: undefined };
}
