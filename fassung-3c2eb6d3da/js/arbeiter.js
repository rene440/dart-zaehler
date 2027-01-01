// Startet die Bildverarbeitung im Hintergrund – auch auf Handys, die Worker-Dateien von einer Seite mit eigenem Zertifikat nicht laden.
// Reihenfolge: 1. Quelltext über die Seite holen und als ein Stück starten, 2. gewöhnlicher Worker, 3. notfalls direkt in der Seite.
async function buendel(start) {
  const teile = new Map();
  const hole = async name => {
    if (teile.has(name)) return; teile.set(name, null);
    const r = await fetch(new URL(name, import.meta.url)); if (!r.ok) throw Error(`${name}: ${r.status}`); let t = await r.text(); const namen = [], von = [];
    t = t.replace(/^import \{([^}]*)\} from '\.\/([\w-]+\.js)';/gm, (_, was, wo) => { von.push(wo); return `const {${was.replace(/\bas\b/g, ':')}} = M['${wo}'];`; }).replace(/^export (const|let|class|async function|function) ([\w$]+)/gm, (_, art, n) => { namen.push(n); return `${art} ${n}`; }).replace(/^onmessage =/m, 'ZIEL.onmessage =');
    for (const v of von) await hole(v); teile.delete(name); teile.set(name, `M['${name}'] = (() => {\n${t}\nreturn { ${namen.join(', ')} };\n})();`);
  };
  await hole(start); return `const M = {};\n${[...teile.values()].join('\n')}\n`;
}
const erzwungen = +new URLSearchParams(location.search).get('arbeiter') || 0;
export class Arbeiter {
  constructor(datei) { this.warte = []; this.art = 0; this.aus = false; this.gruende = []; this._los(datei); }
  async _los(datei) {
    let text = null; try { text = await buendel(datei); } catch (e) { this.gruende.push('Laden: ' + e.message); }
    const wege = [[1, () => text && new Worker(URL.createObjectURL(new Blob([`const ZIEL = self;\n${text}\npostMessage({ hallo: 1 });`], { type: 'text/javascript' })))], [2, () => new Worker(new URL(datei, import.meta.url), { type: 'module' })]];
    for (const [art, bau] of wege) {
      if (this.aus) return; if (erzwungen > art) continue;
      try { const w = bau(); if (!w) continue; await this._probe(w, art); if (this.aus) return w.terminate(); w.onmessage = e => { if (!e.data?.hallo) this.onmessage?.(e); }; w.onerror = e => this.onerror?.(e); this.ziel = m => w.postMessage(...m); this.ende = () => w.terminate(); return this._bereit(art); }
      catch (e) { this.gruende.push(`Weg ${art}: ${e.message || 'startet nicht'}`); }
    }
    try { if (!text) throw Error('Quelltext fehlt'); const Z = {}; new Function('ZIEL', 'postMessage', text)(Z, d => setTimeout(() => { if (!this.aus) this.onmessage?.({ data: d }); })); this.ziel = m => setTimeout(() => Z.onmessage({ data: m[0] })); this._bereit(3); }
    catch (e) { this.gruende.push('Weg 3: ' + e.message); this.onerror?.({ message: this.gruende.join('; ') }); }
  }
  _probe(w, art) { return new Promise((ja, nein) => { const u = setTimeout(() => { w.terminate(); nein(Error('keine Antwort')); }, 5000), gut = () => { clearTimeout(u); ja(); }; w.onmessage = gut; w.onerror = e => { clearTimeout(u); w.terminate(); nein(Error(e.message || 'Ladefehler')); }; if (art === 2) w.postMessage({ typ: 'hallo' }); }); }
  _bereit(art) { this.art = art; for (const m of this.warte) this.ziel(m); this.warte = []; this.onbereit?.(art, this.gruende); }
  postMessage(...m) { if (this.aus) return; this.ziel ? this.ziel(m) : this.warte.push(m); }
  terminate() { this.aus = true; this.ende?.(); }
}
