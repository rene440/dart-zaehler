// Verbindung zum Dart-Server im Heimnetz (oder später im Internet): gemeinsamer Schlüssel-Wert-Raum
/** false, wenn die App als reine Webseite ohne Dart-Server läuft */
export const MIT_SERVER = !document.querySelector('meta[name="dart-ohne-server"]');
/** Ohne Dart-Server: das Turnier liegt nur auf diesem Handy und übersteht Schließen und Neuladen */
const LOKAL = 'dart.turnierraum', lokalTeil = k => k === 'turnier' || k.startsWith('erg/') || k.startsWith('belegt/');
const lokalLies = () => { try { return JSON.parse(localStorage.getItem(LOKAL)) || {}; } catch { return {}; } };
export class Netz {
  constructor(raum) { this.raum = raum; this.daten = {}; this.verbunden = false; this.hoerer = new Set(); this.warte = {}; this.aus = false; if (!MIT_SERVER) { this.daten = lokalLies(); this.verbunden = true; } this._auf(); }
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
    const k = Object.keys(o).filter(lokalTeil); if (!k.length) return false;
    for (const x of k) o[x] === null ? delete this.daten[x] : this.daten[x] = o[x];
    let gut = true; try { localStorage.setItem(LOKAL, JSON.stringify(this.daten)); } catch { gut = false; } this._melde(k); return gut;
  }
  async _leeren() {
    if (this.sendet) return this.sendet; const o = this.warte; if (!Object.keys(o).length) return true; this.warte = {};
    this.sendet = (async () => { try { const r = await fetch(`api/raum/${this.raum}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); if (!r.ok) throw 0; return true; } catch { this.warte = { ...o, ...this.warte }; return false; } })();
    const ok = await this.sendet; this.sendet = null; if (ok && Object.keys(this.warte).length) return this._leeren(); return ok;
  }
  zu() { this.aus = true; clearTimeout(this.neu); this.es?.close(); this.hoerer.clear(); }
}
export const praefix = (d, p) => Object.keys(d).filter(k => k.startsWith(p)).sort().map(k => [k.slice(p.length), d[k]]);
export const raumCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
