// Kamera (oder Vorführbild), Bildtakt und Verbindung zum Erkennungs-Worker
import { Arbeiter } from './arbeiter.js';
import { ladeKi } from './ki-laden.js';
export class Kamera {
  constructor(melde) {
    this.melde = melde; this.video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true }); this.video.setAttribute('playsinline', ''); this.video.setAttribute('muted', '');
    this.video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1'; document.body.append(this.video); // iPhones liefern sonst teils stehende oder schwarze Bilder
    this.leinwand = document.createElement('canvas'); this.ctx = this.leinwand.getContext('2d', { willReadFrequently: true });
    this.frei = true; this.info = null; this.an = false; this.nr = 0; this.bildNr = 0; this.offen = new Map();
    this._auge();
  }
  /** Neuronales Netz nachladen; bis es da ist (oder falls es nicht geht) zählt die klassische Erkennung */
  async _ki() {
    if (this.demo || this.ohneKi || this.ki) return; const w = this.worker; this.ki = 'laedt'; this.melde({ typ: 'ki', stand: 'laedt' });
    try { const teile = await ladeKi(); if (w !== this.worker) return; const m = await this._frage({ typ: 'ki', teile }, 60000, [teile.wasm, teile.modell]); if (w !== this.worker) return; if (m.fehler || m.zeitlimit || m.ms === undefined) throw Error(m.fehler || 'Zeitlimit'); this.ki = 'an'; this.melde({ typ: 'diagnose', was: 'ki-bereit', ms: Math.round(m.ms) }); }
    catch (e) { if (w !== this.worker) return; this.ki = 'aus'; this.melde({ typ: 'diagnose', was: 'ki-fehler', text: String(e.message || e) }); }
    this.melde({ typ: 'ki', stand: this.ki });
  }
  _auge() {
    this.worker?.terminate(); for (const ja of this.offen.values()) ja({}); this.offen.clear(); this.frei = true; this.ki = null; const w = this.worker = new Arbeiter('auge.js');
    w.onmessage = e => { if (w === this.worker) this._antwort(e.data); }; w.onerror = e => { this.melde({ typ: 'fehler', text: 'Die Bilderkennung ist abgestürzt: ' + (e.message || 'unbekannt') }); }; w.onbereit = (art, gruende) => this.melde({ typ: 'diagnose', was: 'erkennung-bereit', art, gruende });
  }
  async start({ hd = false, demo = false } = {}) {
    await this.stopp(); this.demo = demo; this.kante = hd ? 1920 : 1280;
    if (demo) { this.sim = new Arbeiter('vorfuehrung.js'); await new Promise((ja, nein) => { this.sim.onmessage = e => { this.simBild = e.data; ja(); }; this.sim.onerror = () => nein(Error('Vorführung konnte nicht starten')); this.sim.postMessage({ typ: 'start' }); }); }
    else {
      if (!navigator.mediaDevices?.getUserMedia) throw Error('Die Kamera ist nur über die https-Adresse verfügbar. Öffne die Adresse, die mit https:// beginnt.');
      const wunsch = { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 15, max: 30 } };
      try { this.strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: wunsch }); }
      catch (e) { throw Error(e.name === 'NotAllowedError' ? 'Kamera nicht erlaubt. Gib sie in den Browser-Einstellungen für diese Seite frei.' : e.name === 'NotFoundError' ? 'Keine Kamera gefunden.' : 'Kamera nicht verfügbar: ' + e.message); }
      this.video.srcObject = this.strom; await this.video.play(); this.melde({ typ: 'diagnose', was: 'kamera-an', bild: [this.video.videoWidth, this.video.videoHeight], einstellung: (({ deviceId, groupId, ...e }) => e)(this.strom.getVideoTracks()[0].getSettings?.() || {}) }); this.strom.getVideoTracks()[0].onended = () => { this.stopp(); this.melde({ typ: 'kamera-aus' }); };
    }
    this.an = true; this.frei = true; this.ruheBild = null; this.regung = performance.now(); this._takt(); this._wach(); this._ki();
  }
  async _wach() { try { const s = await navigator.wakeLock?.request('screen'); if (this.an) this.sperre = s; else await s?.release(); } catch {} }
  async stopp() { this.an = false; clearTimeout(this.uhr); this.strom?.getTracks().forEach(t => t.stop()); this.strom = null; this.video.srcObject = null; this.sim?.terminate(); this.sim = null; this.simBild = null; this.info = null; this.worker.postMessage({ typ: 'vergiss' }); try { await this.sperre?.release(); } catch {} this.sperre = null; }
  get masse() { return this.demo ? [this.simBild?.w || 960, this.simBild?.h || 540] : [this.leinwand.width, this.leinwand.height]; }
  /** Akku schonen: solange sich im winzigen Vorschaubild nichts tut, keine vollen Bilder auswerten */
  _nichtsLos() {
    const v = this.video, jetzt = performance.now(), W = v.videoWidth > v.videoHeight ? 176 : 99, H = v.videoWidth > v.videoHeight ? 99 : 176; if (v.readyState < 2) return false;
    if (!this.mini || this.mini.canvas.width !== W) { const c = document.createElement('canvas'); c.width = W; c.height = H; this.mini = c.getContext('2d', { willReadFrequently: true }); this.ruheBild = null; }
    this.mini.drawImage(v, 0, 0, W, H); const d = this.mini.getImageData(0, 0, W, H).data, n = new Uint8Array(W * H); let s = 0; for (let i = 0; i < n.length; i++) s += n[i] = (d[i * 4] + 2 * d[i * 4 + 1] + d[i * 4 + 2]) >> 2;
    const alt = this.ruheBild; if (alt) { const f = alt.s / Math.max(1, s); let z = 0; for (let i = 0; i < n.length; i++) if (Math.abs(n[i] * f - alt.n[i]) > 20) z++; if (z > 7) { this.regung = jetzt; this.ruheBild = null; } }
    if (this.unruhig || this.bewegt) this.regung = jetzt; const still = jetzt - this.regung > 2500; if (still && !this.ruheBild) this.ruheBild = { n, s };
    return still && !!this.ruheBild && jetzt - this.gesendet < 4000; // alle 4 s trotzdem ein volles Bild
  }
  _takt() {
    if (!this.an) return; this.uhr = setTimeout(() => this._takt(), this.schlaeft || this.gemaechlich?.() ? 200 : 110); this.schlaeft = false; if (document.hidden) { this.gesendet = performance.now(); return; }
    const jetzt = performance.now(); if (jetzt - this.letzterTakt > 3000) this.gesendet = jetzt; this.letzterTakt = jetzt; // war das Handy gesperrt, hängt die Erkennung nicht
    if (!this.frei) { if (this.worker.art && performance.now() - this.gesendet > (this.ki === 'laedt' ? 60000 : 12000)) { this.info = null; this._auge(); this._ki(); this.melde({ typ: 'verloren', grund: 'Die Bilderkennung hing und wurde neu gestartet' }); } return; }
    if (!this.eilig && performance.now() - this.gesendet < Math.min(700, 1.8 * (this.ms || 0))) return; let b; // langsame Handys: nach jedem Bild verschnaufen, sonst laufen sie heiß
    if (!this.demo && this.darfSparen?.() && this.info && this._nichtsLos()) { this.schlaeft = true; return; }
    if (this.demo) { if (!this.simBild) return; b = { w: this.simBild.w, h: this.simBild.h, buf: this.simBild.data.slice().buffer }; }
    else { const v = this.video; if (v.readyState < 2 || !v.videoWidth) return; const f = Math.min(1, this.kante / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * f), h = Math.round(v.videoHeight * f); if (this.leinwand.width !== w || this.leinwand.height !== h) { this.leinwand.width = w; this.leinwand.height = h; } this.ctx.drawImage(v, 0, 0, w, h); b = { w, h, buf: this.ctx.getImageData(0, 0, w, h).data.buffer }; }
    this.frei = false; this.bildNr++; this.gesendet = performance.now(); this.worker.postMessage({ typ: 'bild', t: performance.now(), ...b }, [b.buf]);
  }
  _antwort(m) {
    if (m.fehler) { console.error(m.fehler); if (m.typ === 'bild') this.frei = true; }
    if (m.kiFehler) { this.ki = 'aus'; this.melde({ typ: 'diagnose', was: 'ki-fehler', text: m.kiFehler }); this.melde({ typ: 'ki', stand: 'aus' }); }
    if (m.typ === 'bild') { this.frei = true; if (m.info !== undefined) this.info = m.info; this.phase = m.phase; this.bewegt = m.bewegt > .004; this.unruhig = !!m.unruhig; this.ms = m.ms; this.eilig = !!m.eilig; this.melde({ typ: 'takt' }); for (const e of m.ereignisse || []) { if (e.typ === 'verloren') this.info = null; this.melde(e); } return; }
    if ('info' in m) this.info = m.info; const ja = this.offen.get(m.id); this.offen.delete(m.id); ja?.(m);
  }
  _frage(o, frist = 15000, mit = []) { return new Promise(ja => { const id = ++this.nr; this.offen.set(id, ja); setTimeout(() => { if (this.offen.delete(id)) ja({ zeitlimit: true }); }, frist); this.worker.postMessage({ ...o, id }, mit); }); }
  /** Nach Bildschirmsperre oder App-Wechsel weitermachen */
  async weiter() { if (!this.an || this.demo) return true; const s = this.strom?.getVideoTracks()[0]; if (!s || s.readyState === 'ended') return false; if (this.video.paused) try { await this.video.play(); } catch { return false; } return true; }
  suche() { return this._frage({ typ: 'suche' }); }
  punkte(p) { return this._frage({ typ: 'punkte', punkte: p }); }
  drehen(n) { return this._frage({ typ: 'drehen', n }); }
  neustart() { return this._frage({ typ: 'neustart' }); }
  demoBefehl(typ, daten = {}) { if (this.sim) { this.sim.onmessage = e => { this.simBild = e.data; }; this.sim.postMessage({ typ, ...daten }); } }
  /** Aktuelles Bild auf eine Leinwand zeichnen */
  zeichne(c) {
    const [w, h] = this.masse; if (!w || !h) return null; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d');
    if (this.demo) { if (this.simBild) g.putImageData(new ImageData(this.simBild.data, w, h), 0, 0); } else g.drawImage(this.leinwand, 0, 0); return g;
  }
}
