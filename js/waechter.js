// Beobachtet den Bildstrom: wartet auf Ruhe, meldet neue Pfeile, Abräumen und Kamerabewegung.
import { findeScheibe, nachjustieren, ausVierPunkten, drehe, guete } from './kalibrierung.js';
import { raumlage, zumBild } from './kamera-modell.js';
import { bereich, verschiebung, versetze, karte, findePfeile } from './pfeilsuche.js';

export class Waechter {
  constructor() { this.kal = null; this.zurueck(); }
  zurueck() { this.pfeile = []; this.phase = 'bereit'; this.ref = this.leer = null; this.puffer = []; this.vor = null; this.ruhe = 0; this.zuletzt = null; }
  setzeKal(kal) { this.kal = kal; this.grobKal = false; this.lage = kal && raumlage(kal); this.B = kal && bereich(kal, this.lage); this.mm = kal && this.lage.P(0,0,0)[2]; this.zurueck(); }
  /** Scheibe automatisch suchen */
  suche(bild) { const k = findeScheibe(bild); this.gefunden = !!k; if (k) this.setzeKal(k); return this.info(); }
  vierPunkte(bild, pkt) { const r = ausVierPunkten(pkt, bild.w, bild.h); if (!r) return null; const f = nachjustieren(bild, r, true); this.setzeKal(f || { ...r, ...guete2(bild, r) }); this.grobKal = !f; return this.info(); }
  drehen(n) { if (this.kal) { const { guete: g, kanten, rms } = this.kal; this.setzeKal({ ...drehe(this.kal, n * Math.PI / 10), guete: g, kanten, rms }); } return this.info(); }
  /** Jetziges Bild als leere Scheibe übernehmen */
  neuStart() { this.zurueck(); }
  info() {
    if (!this.kal) return null; const { H, k, w, h, guete, kanten, rms } = this.kal;
    return { kal: { H: [...H], k, w, h }, guete, kanten, rms, winkel: this.lage.winkel, abstand: this.lage.abstand, pxJeMm: this.mm };
  }
  _klein(b) {
    const { x0, y0, w, h } = this.B, s = 8, nx = Math.floor(w/s), ny = Math.floor(h/s), o = new Float32Array(nx*ny);
    for (let y=0;y<ny;y++) for (let x=0;x<nx;x++) { let t=0; for (let j=1;j<s;j+=2) for (let i=1;i<s;i+=2) { const k=((y0+y*s+j)*b.w+x0+x*s+i)*4; t+=b.data[k]+2*b.data[k+1]+b.data[k+2]; } o[y*nx+x]=t/64; }
    return o;
  }
  _anteil(a, b, schw) { // Anteil geänderter Zellen, Helligkeitsschwankung herausgerechnet
    const q=[]; for (let i=0;i<a.length;i+=3) q.push(b[i]-a[i]); q.sort((x,y)=>x-y); const m=q[q.length>>1]; let n=0; for (let i=0;i<a.length;i++) if (Math.abs(b[i]-a[i]-m)>schw) n++; return n/a.length;
  }
  _mittel() {
    const P=this.puffer, n=P.length, o=new Uint8ClampedArray(P[0].data.length); for (let i=0;i<o.length;i++) { let t=0; for (let k=0;k<n;k++) t+=P[k].data[i]; o[i]=t/n+.5; } return { w:P[0].w, h:P[0].h, data:o };
  }
  /** Ein Kamerabild verarbeiten. t = Zeit in ms. Liefert Liste von Ereignissen. */
  bild(b, t) {
    if (!this.kal) return []; if (b.w!==this.kal.w||b.h!==this.kal.h) { this.kal=null; return [{ typ:'verloren' }]; }
    const kl=this._klein(b), bewegt=this.vor?this._anteil(this.vor,kl,7):1; this.vor=kl; this.bewegt=bewegt;
    if (bewegt>.004) { this.puffer=[]; this.ruheSeit=t; return []; }
    this.puffer.push(b); if (this.puffer.length>3) this.puffer.shift();
    if (this.puffer.length<3||t-this.ruheSeit<220) return [];
    if (!this.ref) { this.ref=this.leer=this._mittel(); this.refKl=kl; return [{ typ:'bereit' }]; }
    if (this._anteil(this.refKl,kl,6)<.0012) { this.fremd=0; return []; }
    if (this.abgelehnt&&this._anteil(this.abgelehnt,kl,5)<.002&&t-this.abgelehntZeit<2500) return [];
    const aus=this._pruefe(this._mittel(), kl, t); return aus;
  }
  _uebernehmen(cur, kl) { this.ref=cur; this.refKl=kl; this.abgelehnt=null; this.fremd=0; }
  _pruefe(cur, kl, t) {
    const v=verschiebung(this.ref,cur,this.B), weit=v?Math.hypot(...v):99;
    if (weit>.12&&weit<14) { // Kamera hat sich minimal bewegt: Bezugsbilder und Abbildung mitführen
      this.ref=versetze(this.ref,v); const H=this.kal.H, n=[H[0]+v[0]*H[6],H[1]+v[0]*H[7],H[2]+v[0]*H[8],H[3]+v[1]*H[6],H[4]+v[1]*H[7],H[5]+v[1]*H[8],H[6],H[7],H[8]];
      this.kal={ ...this.kal, H:n, Hi:undefined }; this.lage=raumlage(this.kal);
    }
    const K=karte(this.ref,cur,this.B), mm2=this.mm*this.mm, fl=K.flaeche/mm2, gesamt=this.B.w*this.B.h/mm2;
    if (weit>=14||fl>gesamt*.22) { // Person im Bild, Lichtwechsel oder Kamera verrückt
      this.abgelehnt=kl; this.abgelehntZeit=t; this.fremd=(this.fremd||0)+1; if (this.fremd<3) return [];
      const neu=findeScheibe(cur); if (!neu) return this.fremd===3?[{ typ:'verdeckt' }]:[];
      const alt=zumBild(this.kal,0,0), jetzt=zumBild(neu,0,0), d=Math.hypot(alt[0]-jetzt[0],alt[1]-jetzt[1]), n=this.pfeile.length; this.setzeKal(neu); this.ref=this.leer=cur; this.refKl=kl; this.vor=kl; if (n) this.phase='abraeumen';
      return [{ typ: d>4 ? 'kamera-bewegt' : 'licht-geaendert' }];
    }
    if (fl<45) { this._uebernehmen(cur,kl); if (!this.pfeile.length&&this.phase==='bereit') this.leer=cur; return []; }
    // Sieht die geänderte Stelle jetzt wieder so aus wie die leere Scheibe? -> Pfeil gezogen
    if (this.pfeile.length||this.phase==='abraeumen') {
      const lv=verschiebung(this.leer,cur,this.B), L=karte(lv&&Math.hypot(...lv)>.08?versetze(this.leer,lv):this.leer,cur,this.B); this.spur=[lv,L.flaeche/mm2]; let n=0,z=0; for (let i=0;i<K.M.length;i++) if (K.M[i]>.5) { n++; if (L.M[i]<.3) z++; }
      if (L.flaeche/mm2<110) { this.pfeile=[]; this.phase='bereit'; this.leer=cur; this._uebernehmen(cur,kl); return [{ typ:'leer' }]; }
      if (z/n>.6||this.phase==='abraeumen') { const erst=this.phase!=='abraeumen'; this.phase='abraeumen'; this._uebernehmen(cur,kl); return erst?[{ typ:'abraeumen' }]:[]; }
    }
    if (this.pfeile.length>=3) { this._uebernehmen(cur,kl); return []; }
    const P=findePfeile(this.ref,cur,this.kal,this.lage,{ B:this.B, K, max:3-this.pfeile.length, bekannt:this.pfeile.map(p=>p.p) }), aus=[];
    for (const p of P) { this.pfeile.push(p); const { x,y,px,py,heck,feld,alternativ,abstand,unsicher,sicher }=p; aus.push({ typ:'pfeil', x,y,px,py,heck,feld,alternativ,abstand,unsicher,sicher,ausschnitt:this._ausschnitt(cur,px,py) }); }
    if (!P.length&&!(this.abgelehnt&&this._anteil(this.abgelehnt,kl,5)<.002)) { this.abgelehnt=kl; this.abgelehntZeit=t; return []; } // einmal nachsehen, dann hinnehmen
    this._uebernehmen(cur,kl); return aus;
  }
  _ausschnitt(b, px, py) { const g=Math.max(120,Math.round(90*this.mm)), x0=Math.max(0,Math.min(b.w-g,Math.round(px-g/2))), y0=Math.max(0,Math.min(b.h-g,Math.round(py-g/2))), d=new Uint8ClampedArray(g*g*4); for (let y=0;y<g;y++) d.set(b.data.subarray(((y+y0)*b.w+x0)*4,((y+y0)*b.w+x0+g)*4),y*g*4); return { g, d, x:px-x0, y:py-y0 }; }
}
const guete2 = (b, k) => ({ guete: guete(b, k).wert, kanten: 0, rms: 0 });
