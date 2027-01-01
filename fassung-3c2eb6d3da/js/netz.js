// Verbindung zum Dart-Server im Heimnetz (oder später im Internet): gemeinsamer Schlüssel-Wert-Raum
/** false, wenn die App als reine Webseite ohne Dart-Server läuft */
export const MIT_SERVER = !document.querySelector('meta[name="dart-ohne-server"]');
/** Ohne Dart-Server: das Turnier liegt nur auf diesem Handy und übersteht Schließen und Neuladen */
const LOKAL = 'dart.turnierraum', lokalTeil = k => k === 'turnier' || /^(erg|belegt|scheibe)\//.test(k);
const lokalLies = () => { try { return JSON.parse(localStorage.getItem(LOKAL)) || {}; } catch { return {}; } };
/** Gemeinsames Turnier über mehrere Handys: Adresse der eigenen Firebase-Datenbank (siehe werkzeuge/turnierraum/Einrichten.md). Leer = aus */
const TURNIER_ZIEL = 'https://dart-turnier-d3ed7-default-rtdb.europe-west1.firebasedatabase.app';
const testZiel = ['localhost', '127.0.0.1'].includes(location.hostname) && localStorage.getItem('dart.turnierziel');
const ziel = testZiel || (/^https:\/\/[\w-]+(\.[\w-]+)?\.(firebaseio\.com|firebasedatabase\.app)$/.test(TURNIER_ZIEL) ? TURNIER_ZIEL : '');
export const teilenMoeglich = !MIT_SERVER && !!ziel;
const RAUM = 'dart.turniercode', raumLies = () => { try { return JSON.parse(localStorage.getItem(RAUM)) || {}; } catch { return {}; } };
const hin = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replaceAll('/', ':'), v === null ? null : JSON.stringify(v)]));
const wort = (x, l = 30) => typeof x === 'string' && x.length <= l && /^[\w-]+$/.test(x), zahl = x => Number.isInteger(x) && x >= 0 && x < 1e4;
const harmlos = x => x === null || ['number', 'boolean'].includes(typeof x) || x === '' || wort(x) || (typeof x === 'object' && Object.entries(x).every(([k, v]) => wort(k) && harmlos(v)));
/** Daten aus dem Raum kommen von fremden Geräten: nur annehmen, was genau wie Turnierdaten aussieht */
function gueltig(k, v) {
  if (!v || typeof v !== 'object') return false; if (k.startsWith('scheibe/')) return typeof v.name === 'string' && v.name.length <= 20;
  if (k.startsWith('belegt/')) return typeof v.brett === 'string' && v.brett.length <= 20 && wort(v.geraet); if (k.startsWith('erg/')) return wort(v.sieger) && zahl(v.legsA) && zahl(v.legsB);
  const id = x => x == null || wort(x);
  return k === 'turnier' && wort(v.id) && typeof v.name === 'string' && ['ko', 'liga'].includes(v.art) && harmlos(v.cfg) && Array.isArray(v.spieler) && v.spieler.every(s => s && wort(s.id) && typeof s.name === 'string' && s.name.length <= 20 && /^#[0-9a-f]{6}$/i.test(s.farbe))
    && Array.isArray(v.spiele) && v.spiele.length > 0 && v.spiele.every(m => m && wort(m.id) && zahl(m.runde) && id(m.a) && id(m.b) && id(m.sieger) && ['offen', 'freilos'].includes(m.status) && (m.weiter == null || (wort(m.weiter[0]) && ['a', 'b'].includes(m.weiter[1]))));
}
function her(o) { const z = {}; for (const [k0, s] of Object.entries(o || {})) { const k = k0.replaceAll(':', '/'); if (!lokalTeil(k)) continue; if (s === null) { z[k] = null; continue; } try { const v = JSON.parse(s); if (gueltig(k, v)) z[k] = v; } catch {} } return z; }
export class Netz {
  constructor(raum) { this.raum = raum; this.daten = {}; this.verbunden = false; this.hoerer = new Set(); this.warte = {}; this.aus = false; if (!MIT_SERVER) { this.daten = lokalLies(); this.verbunden = true; this.online = false; const r = raumLies(); if (ziel && r.code) { this.code = r.code; this.gast = !!r.gast; this.warte = r.warte || {}; this._raumAuf(); } } this._auf(); }
  _auf() {
    if (this.aus || !MIT_SERVER) return; const e = this.es = new EventSource(`api/raum/${this.raum}/strom`);
    e.addEventListener('alles', m => { this.daten = JSON.parse(m.data); this.verbunden = true; this._melde(null); this._leeren(); });
    e.onmessage = m => { const n = JSON.parse(m.data); for (const k in n) n[k] === null ? delete this.daten[k] : this.daten[k] = n[k]; this._melde(Object.keys(n)); };
    e.onerror = () => { const war = this.verbunden; this.verbunden = false; if (war) this._melde([]); if (e.readyState === 2) { clearTimeout(this.neu); this.neu = setTimeout(() => this._auf(), 4000); } };
  }
  _melde(k) { for (const h of this.hoerer) h(k, this.daten); }
  an(h) { this.hoerer.add(h); if (this.verbunden) h(null, this.daten); return () => this.hoerer.delete(h); }
  /** Werte setzen (null löscht). Bei Verbindungsabbruch wird später nachgesendet. */
  setze(o) { if (!MIT_SERVER) return Promise.resolve(this._lokal(o)); Object.assign(this.warte, o); return this._leeren(); }
  _lokal(o) {
    const tid = (o.turnier || this.daten.turnier)?.id, k = Object.keys(o).filter(x => lokalTeil(x) && (o[x] === null || !/^(erg|belegt)\//.test(x) || x.split('/')[1] === tid)); if (!k.length) return false;
    for (const x of k) o[x] === null ? delete this.daten[x] : this.daten[x] = o[x];
    if (this.code) { for (const x of k) this.warte[x] = o[x]; this._merke(); this._sende(); }
    const gut = this._lokalSichern(); this._melde(k); return gut;
  }
  _lokalSichern() { try { localStorage.setItem(LOKAL, JSON.stringify(this.daten)); return true; } catch { return false; } }
  // ---- Gemeinsamer Turnierraum (nur ohne Dart-Server)
  _merke() { try { this.code ? localStorage.setItem(RAUM, JSON.stringify({ code: this.code, gast: this.gast, warte: this.warte })) : localStorage.removeItem(RAUM); } catch {} }
  _url(code = this.code) { return `${ziel}/turniere/${code}.json`; }
  _patch(o, code) { return fetch(this._url(code) + '?print=silent', { method: 'PATCH', body: JSON.stringify(hin(o)) }); }
  _raumAuf() {
    clearTimeout(this.neu); this.es?.close(); if (this.aus || !this.code) return; const e = this.es = new EventSource(this._url());
    const nimm = (m, ganz) => {
      if (e !== this.es) return; let { path, data } = JSON.parse(m.data); if (path !== '/') { data = { [path.slice(1)]: data }; ganz = false; } const n = her(data), k = Object.keys(n).filter(x => !(x in this.warte));
      if (ganz) { this.daten = n; for (const x in this.warte) this.warte[x] === null ? delete this.daten[x] : this.daten[x] = this.warte[x]; } else for (const x of k) n[x] === null ? delete this.daten[x] : this.daten[x] = n[x];
      if (!this.daten.turnier) return this._raumWeg(true); this.online = true; this._lokalSichern(); this._melde(ganz ? null : k); this._sende();
    };
    e.addEventListener('put', m => nimm(m, true)); e.addEventListener('patch', m => nimm(m, false));
    e.onerror = () => { if (e !== this.es) return; const war = this.online; this.online = false; if (war) this._melde([]); if (e.readyState === 2) this.neu = setTimeout(() => this._raumAuf(), 4000); };
  }
  /** Wartende Änderungen schicken; ohne Internet bleiben sie liegen und gehen später raus */
  async _sende() {
    if (this.schickt || !this.code || !Object.keys(this.warte).length) return; this.schickt = true; clearTimeout(this.spaeter); const o = { ...this.warte }, code = this.code; let r;
    const fertig = x => { for (const k in x) if (this.warte[k] === o[k]) delete this.warte[k]; };
    try { r = await this._patch(o); } catch {}
    if (this.code !== code) { this.schickt = false; return; }
    if (r?.ok) fertig(o); else if (r && r.status >= 400 && r.status < 500 && r.status !== 429) { // abgelehnt: meist hat eine andere Scheibe das Spiel schon
      const b = Object.fromEntries(Object.entries(o).filter(([k, v]) => k.startsWith('belegt/') && v)); if (Object.keys(b).length) fertig(b); else fertig(o); this._merke(); this.schickt = false; if (Object.keys(this.warte).length) return this._sende(); return this._raumAuf(); }
    this._merke(); this.schickt = false; if (Object.keys(this.warte).length) { if (r?.ok) return this._sende(); this.spaeter = setTimeout(() => this._sende(), 5000); }
  }
  /** Paarung für diese Scheibe sichern: true = gehört uns, false = eine andere Scheibe war schneller, null = kein Internet */
  async beanspruche(k, v) { if (MIT_SERVER || !this.code) { this.setze({ [k]: v }); return true; } try { const r = await this._patch({ [k]: v }); if (!r.ok) return r.status < 500 ? false : null; this.daten[k] = v; this._lokalSichern(); return true; } catch { return null; } }
  /** Das Turnier von diesem Handy in einen neuen Raum stellen */
  async teile() { if (this.code) return true; const code = raumCode(8); try { const r = await this._patch(this.daten, code); if (!r.ok) return false; } catch { return false; } this.code = code; this.gast = false; this.warte = {}; this._merke(); this._raumAuf(); return true; }
  /** true = dabei, false = diesen Raum gibt es nicht, null = kein Internet */
  async tritBei(code) { let d; try { const r = await fetch(this._url(code)); if (!r.ok) return false; d = her(await r.json()); } catch { return null; } if (!d.turnier) return false; if (this.code) this.verlasse(); this.code = code; this.gast = true; this.warte = {}; this.daten = d; this._lokalSichern(); this._merke(); this._raumAuf(); this._melde(null); return true; }
  _raumWeg(vonAussen) { clearTimeout(this.neu); clearTimeout(this.spaeter); this.es?.close(); this.es = null; this.code = null; this.gast = false; this.online = false; this.warte = {}; this.daten = {}; this._merke(); this._lokalSichern(); this._melde(null); if (vonAussen) this.beiEnde?.(); }
  verlasse(ich) { const o = {}; for (const k in this.daten) if (ich && (k === 'scheibe/' + ich || (k.startsWith('belegt/') && this.daten[k].geraet === ich))) o[k] = null; if (Object.keys(o).length) this._patch(o).catch(() => {}); this._raumWeg(); }
  async beende() { try { const r = await fetch(this._url(), { method: 'DELETE' }); if (!r.ok) return false; } catch { return false; } this._raumWeg(); return true; }
  async _leeren() {
    if (this.sendet) return this.sendet; const o = this.warte; if (!Object.keys(o).length) return true; this.warte = {};
    this.sendet = (async () => { try { const r = await fetch(`api/raum/${this.raum}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); if (!r.ok) throw 0; return true; } catch { this.warte = { ...o, ...this.warte }; return false; } })();
    const ok = await this.sendet; this.sendet = null; if (ok && Object.keys(this.warte).length) return this._leeren(); return ok;
  }
  zu() { this.aus = true; clearTimeout(this.neu); clearTimeout(this.spaeter); this.es?.close(); this.hoerer.clear(); }
}
export const praefix = (d, p) => Object.keys(d).filter(k => k.startsWith(p)).sort().map(k => [k.slice(p.length), d[k]]);
export const raumCode = (n = 5) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
