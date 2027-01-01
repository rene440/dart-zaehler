// Beobachtet den Bildstrom: wartet auf Ruhe, meldet neue Pfeile, Abräumen und Kamerabewegung.
import { findeScheibe, vermesse, nachjustieren, ausVierPunkten, drehe, guete } from './kalibrierung.js';
import { mal, raumlage, zumBild, zurScheibe } from './kamera-modell.js';
import { bereich, verschiebung, ausrichtung, bewege, versetze, angleichen, lichtausgleich, karte, findePfeile } from './pfeilsuche.js';

export class Waechter {
  constructor() { this.kal = null; this.zurueck(); }
  zurueck() { this.pfeile = []; this.phase = 'bereit'; this.ref = this.leer = null; this.puffer = []; this.vor = null; this.vorBild = null; this.ruhe = 0; this.zuletzt = null; this.verlauf = []; }
  setzeKal(kal) { this.kal = kal; this.grobKal = false; this.lage = kal && raumlage(kal); this.B = kal && bereich(kal, this.lage); this.mm = kal && this.lage.P(0,0,0)[2]; this.zurueck(); }
  /** Scheibe automatisch suchen */
  suche(bild) { const k = findeScheibe(bild); this.gefunden = !!k; if (k) this.setzeKal({ ...k, fein:vermesse(bild,k) }); return this.info(); }
  vierPunkte(bild, pkt) { const r = ausVierPunkten(pkt, bild.w, bild.h); if (!r) return null; const f = nachjustieren(bild, r, true); this.setzeKal(f ? { ...f, fein:vermesse(bild,f) } : { ...r, ...guete2(bild, r) }); this.grobKal = !f; return this.info(); }
  drehen(n) { if (this.kal) { const { guete: g, kanten, rms } = this.kal; this.setzeKal({ ...drehe(this.kal, n * Math.PI / 10), guete: g, kanten, rms }); } return this.info(); }
  /** Jetziges Bild als leere Scheibe übernehmen */
  neuStart() { this.zurueck(); }
  info() {
    if (!this.kal) return null; const { H, k, w, h, guete, kanten, rms, fein } = this.kal;
    return { kal: { H: [...H], k, w, h, fein }, guete, kanten, rms, winkel: this.lage.winkel, abstand: this.lage.abstand, pxJeMm: this.mm };
  }
  _klein(b, v) {
    const vx=v?Math.round(v[0]):0, vy=v?Math.round(v[1]):0, B=this.B, w=B.w, h=B.h, x0=Math.max(0,Math.min(b.w-w,B.x0+vx)), y0=Math.max(0,Math.min(b.h-h,B.y0+vy)), s = 8, nx = this.nx = Math.floor(w/s), ny = Math.floor(h/s), o = new Float32Array(nx*ny);
    for (let y=0;y<ny;y++) for (let x=0;x<nx;x++) { let t=0; for (let j=1;j<s;j+=2) for (let i=1;i<s;i+=2) { const k=((y0+y*s+j)*b.w+x0+x*s+i)*4; t+=b.data[k]+2*b.data[k+1]+b.data[k+2]; } o[y*nx+x]=t/64; }
    return o;
  }
  /** Anteil geänderter Zellen. Flackerndes Licht (zeilen-/spaltenweise) und Zittern an Kanten zählen nicht als Änderung. */
  _anteil(a, b, schw) {
    const nx=this.nx, ny=a.length/nx, md=l=>{ l.sort((x,y)=>x-y); return l[l.length>>1]; }, gl=g=>g.map((v,i)=>(g[Math.max(0,i-1)]+v+g[Math.min(g.length-1,i+1)])/3);
    let gz=[], gs=[]; for (let y=0;y<ny;y++) { const l=[]; for (let x=0;x<nx;x+=2) { const i=y*nx+x; if (a[i]>100&&b[i]<1000) l.push(b[i]/a[i]); } gz.push(l.length>6?md(l):NaN); }
    const ok=gz.filter(v=>v===v), ganz=ok.length?md([...ok]):1; gz=gl(gz.map(v=>v===v?v:ganz));
    for (let x=0;x<nx;x++) { const l=[]; for (let y=0;y<ny;y+=2) { const i=y*nx+x; if (a[i]>100&&b[i]<1000) l.push(b[i]/(a[i]*gz[y])); } gs.push(l.length>6?md(l):1); } gs=gl(gs);
    let n=0; for (let y=1;y<ny-1;y++) for (let x=1;x<nx-1;x++) { const i=y*nx+x, e=a[i]*gz[y]*gs[x], d=Math.abs(b[i]-e); if (d<=schw) continue;
      let lo=a[i], hi=a[i]; for (const j of [i-1,i+1,i-nx,i+nx,i-nx-1,i-nx+1,i+nx-1,i+nx+1]) { if (a[j]<lo) lo=a[j]; if (a[j]>hi) hi=a[j]; } if (d>schw+.012*e+.11*(hi-lo)) n++; }
    return n/a.length;
  }
  /** Mittel der letzten ruhigen Bilder, vorher auf gleiche Lage und Helligkeit gebracht */
  _mittel() {
    const erst=this.puffer[0], P=this.puffer.map((p,k)=>{ if (!k) return p; const v=verschiebung(erst,p,this.B); let q=v&&Math.hypot(...v)>.1&&Math.hypot(...v)<14?versetze(p,[-v[0],-v[1]]):{ ...p, data:new Uint8ClampedArray(p.data) }; return angleichen(erst,q,this.B); }), n=P.length, o=new Uint8ClampedArray(erst.data.length);
    for (let i=0;i<o.length;i++) { let t=0; for (let k=0;k<n;k++) t+=P[k].data[i]; o[i]=t/n+.5; } return { w:erst.w, h:erst.h, data:o };
  }
  /** Bewegung gegenüber dem letzten Bild messen (setzt this.unruhig), gibt das verkleinerte Bild zurück */
  _regung(b) {
    let kl=this._klein(b), bewegt=this.vor?this._anteil(this.vor,kl,7):1;
    if (this.vor&&this.vorBild&&bewegt>.003) { const v=verschiebung(this.vorBild,b,this.B); if (v&&Math.hypot(...v)>.4&&Math.hypot(...v)<14) bewegt=Math.min(bewegt,this._anteil(this.vor,this._klein(b,v),7)); } // wackelndes Stativ ist keine Bewegung an der Scheibe
    this.vor=kl; this.vorBild=b; this.bewegt=bewegt;
    this.verlauf.push(bewegt); if (this.verlauf.length>25) this.verlauf.shift(); const grenze=this.verlauf.length<6?.004:Math.max(.004,Math.min(.012,[...this.verlauf].sort((x,y)=>x-y)[Math.floor(this.verlauf.length*.35)]*1.5+.002)); // Grundunruhe der Kamera berücksichtigen
    this.unruhig=bewegt>grenze; return kl;
  }
  /** Ein Kamerabild verarbeiten. t = Zeit in ms. Liefert Liste von Ereignissen. */
  bild(b, t) {
    if (!this.kal) return []; if (b.w!==this.kal.w||b.h!==this.kal.h) { this.kal=null; return [{ typ:'verloren' }]; }
    const kl=this._regung(b); if (this.unruhig) { this.puffer=[]; this.ruheSeit=t;
      if (this.pfeile.length&&this.leer&&t-(this.nachgesehen||0)>240) { this.nachgesehen=t; const v=verschiebung(this.ref,b,this.B), la=v&&Math.hypot(...v)>.5&&Math.hypot(...v)<14?{ P:(x,y,z)=>{ const p=this.lage.P(x,y,z); return [p[0]+v[0],p[1]+v[1],p[2]]; } }:this.lage;
        this.wegZahl=this._gezogen(b,la)===1?(this.wegZahl||0)+1:0; if (this.wegZahl>=2) return this._schonLeer(this._leerPassend()); }
      return []; }
    this.puffer.push(b); if (this.puffer.length>3) this.puffer.shift();
    if (this.puffer.length<3||t-this.ruheSeit<220) return [];
    const lage=this._lagePruefen(b,t); if (lage) return lage;
    if (!this.ref) { this.ref=this._mittel(); this._merkeLeer(this.ref); this.refKl=kl; return [{ typ:'bereit' }]; }
    let anders=this._anteil(this.refKl,kl,6); if (anders>=.0012) { const v=verschiebung(this.ref,b,this.B); if (v&&Math.hypot(...v)>.4&&Math.hypot(...v)<14) anders=Math.min(anders,this._anteil(this.refKl,this._klein(b,v),6)); }
    if (anders<.0012) { this.fremd=0; // nichts Neues; falls das Ziehen vorhin nicht sicher zu sehen war, gelegentlich nachsehen
      if (this.pfeile.length&&t-(this.nachgesehen||0)>1500) { this.nachgesehen=t; const m=this._mittel(); if (this._gezogen(m,this.lage)===1) return this._leergeraeumt(m); } return []; }
    if (this.abgelehnt&&this._anteil(this.abgelehnt,kl,5)<.002&&t-this.abgelehntZeit<((this.fremd||0)<4?450:2500)) return [];
    const aus=this._pruefe(this._mittel(), kl, t); return aus;
  }
  /** Bild b auf die Lage von cur bringen (verschieben, leicht drehen/skalieren). { bild, M, weit } oder null, wenn es zu weit weg ist */
  _bringe(b, cur) {
    const v=verschiebung(b,cur,this.B); if (!v||Math.hypot(...v)>=14) return null; const M=ausrichtung(b,cur,this.B,v)||[1,0,v[0],0,1,v[1],0,0,1], B=this.B;
    const weit=Math.max(...[[0,0],[1,0],[0,1],[1,1]].map(([i,j])=>{ const x=B.x0+i*B.w, y=B.y0+j*B.h; return Math.hypot(M[0]*x+M[1]*y+M[2]-x,M[3]*x+M[4]*y+M[5]-y); })); return { bild:weit>.12?bewege(b,M):b, M, weit };
  }
  /** Außerhalb der Scheibe ist der Vergleich nicht verlässlich: dort weder für noch gegen einen Pfeil werten */
  _nurScheibe(K) { const {x0,y0,w,h,M}=K; let n=0; for (let y=0;y<h;y+=4) for (let x=0;x<w;x+=4) { const [a,b]=zurScheibe(this.kal,x+x0+2,y+y0+2), aus=a*a+b*b>222*222; for (let j=y;j<Math.min(h,y+4);j++) for (let i=x;i<Math.min(w,x+4);i++) { if (aus) M[j*w+i]=.33; else if (M[j*w+i]>.5) n++; } } K.flaeche=n; K.knapp=true; } // knapp: Flights fehlen, Pfeile haben weniger Fläche
  /** cur an ref angleichen und vergleichen; bei großflächigem Unterschied zusätzlich anderes Licht herausrechnen */
  _vergleiche(ref, cur, rad = 1, umgezogen = false) {
    let c=angleichen(ref,{ ...cur, data:new Uint8ClampedArray(cur.data) },this.B), K=karte(ref,c,this.B,rad), licht=false; const mm2=this.mm*this.mm;
    if (umgezogen||K.flaeche/mm2>9000) { const d=lichtausgleich(ref,cur,this.B,this.kal), L=karte(ref,d,this.B,rad); this._nurScheibe(K); this._nurScheibe(L); if (L.flaeche<K.flaeche) { c=d; K=L; } licht=true; }
    return { c, K, licht };
  }
  /** Leere Scheibe auf das jetzige Licht umrechnen; neben der Scheibe gilt das jetzige Bild */
  _neuesLicht(leer, cur) { const o=lichtausgleich(cur,leer,this.B,this.kal), {x0,y0,w,h}=this.B, W=cur.w; const d=new Uint8ClampedArray(cur.data); for (let y=y0;y<y0+h;y+=4) for (let x=x0;x<x0+w;x+=4) { const [a,b]=zurScheibe(this.kal,x+2,y+2); if (a*a+b*b>222*222) continue; for (let j=y;j<Math.min(y0+h,y+4);j++) d.set(o.data.subarray((j*W+x)*4,(j*W+Math.min(x+4,x0+w))*4),(j*W+x)*4); } return { w:W, h:cur.h, data:d }; }
  /** Plausible Pfeile: stecken wirklich dort, Spitze auf der Scheibe; nach Lichtwechsel strenger */
  _echt(P, c, licht) { return P.filter(p=>this._steht(p,c,licht)&&Math.hypot(p.x,p.y)<222&&p.staerke>=(licht?170:230)&&(!licht||p.steht>.65&&p.staerke>130&&p.nadelDa>=1.5&&(Math.hypot(p.x,p.y)<170||p.nadelDa>=2.4&&p.steht>.8))); }
  /** Liegen die Linien noch auf der Scheibe? Sonst neu ausrichten, bevor irgendetwas gezählt wird. null = alles in Ordnung */
  _lagePruefen(b, t) {
    const g=guete(b,this.kal).wert; if (this.gut===undefined||g>this.gut) this.gut=g; if (g>=Math.max(.6,this.gut*.86)) { this.blind=0; return null; }
    const v=this.ref&&verschiebung(this.ref,b,this.B), l=v&&Math.hypot(...v); if (l>.5&&l<14&&guete(b,{ ...this.kal, H:schiebe(this.kal.H,v), Hi:undefined }).wert>=Math.max(.6,this.gut*.86)) { this.blind=0; return null; }
    if (this.blind&&t-this.blindZeit<700) return []; this.blindZeit=t; this.blind=(this.blind||0)+1;
    const cur=this._mittel(), neu=nachjustieren(cur,this.kal,true)||findeScheibe(cur)||this._tasten(cur); if (!neu) return this.blind===4?[{ typ:'verdeckt' }]:[];
    return this._umgezogen(neu,cur);
  }
  /** Scheibe in der Umgebung der letzten Lage suchen (gleiche Größe und Neigung) */
  _tasten(cur) {
    let best=[0]; for (const [s,n] of [[16,16],[5,3]]) { const [,x0=0,y0=0]=best; for (let j=-n;j<=n;j++) for (let i=-n;i<=n;i++) { const v=[x0+i*s,y0+j*s], w=guete(cur,{ ...this.kal, H:schiebe(this.kal.H,v), Hi:undefined }).wert; if (w>best[0]) best=[w,...v]; } }
    return best[0]>.4?nachjustieren(cur,{ ...this.kal, H:schiebe(this.kal.H,[best[1],best[2]]), Hi:undefined },true):null;
  }
  /** Kamera steht jetzt anders: alles auf die neue Lage umrechnen. Pfeile, die seither dazukamen, werden gemeldet. */
  _umgezogen(neu, cur) {
    const alt=this.kal, a=zumBild(alt,0,0), n=zumBild(neu,0,0), pfeile=this.pfeile, phase=this.phase, leer=this.leer&&this._umrechnen(this.leer,{ ...alt, ...(this.leerKal||{}) },neu,cur), aus=[{ typ:Math.hypot(a[0]-n[0],a[1]-n[1])>4?'kamera-bewegt':'licht-geaendert' }], ruheSeit=this.ruheSeit;
    neu.fein=vermesse(cur,neu)||alt.fein; this.setzeKal(neu); this.blind=0; this.gut=undefined; this.ruheSeit=ruheSeit; if (!leer) { return aus; }
    this.pfeile=pfeile; this.phase=phase; this._merkeLeer(leer); if (pfeile.length&&this._gezogen(cur,this.lage)===1) return [...aus,...this._leergeraeumt(cur)];
    let P=[]; { const { c,K }=this._vergleiche(leer,cur,2,true); P=this._echt(findePfeile(leer,c,this.kal,this.lage,{ B:this.B, K, max:3 }),c,true).filter(p=>p.steht>.7); if (!P.length&&pfeile.length) return [...aus,...this._leergeraeumt(cur,true)]; P=P.filter(p=>!pfeile.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<9)).slice(0,3-pfeile.length); this._merkeLeer(this._neuesLicht(leer,cur)); this.diag=`${(K.flaeche/this.mm/this.mm).toFixed(0)}u`; for (const p of P) if (p.nadelDa<2.4) p.unsicher=true; }
    if (!P.length&&!pfeile.length) this._merkeLeer(cur); this._uebernehmen(cur,this._klein(cur)); return [...aus,...this._melde(P,cur)];
  }
  /** Bild der Scheibenebene aus der alten in die neue Kameralage umrechnen; außerhalb der Scheibe gilt das neue Bild */
  _umrechnen(b, alt, neu, cur) {
    const B=bereich(neu,raumlage(neu)), o=new Uint8ClampedArray(cur.data), W=b.w;
    for (let v=B.y0;v<B.y0+B.h;v++) for (let u=B.x0;u<B.x0+B.w;u++) { const [x,y]=zurScheibe(neu,u,v); if (x*x+y*y>222*222) continue; const [p,q]=zumBild(alt,x,y); if (p<0||q<0||p>=W-1||q>=b.h-1) continue; const i=p|0, j=q|0, c=p-i, d=q-j, k=(j*W+i)*4, z=(v*W+u)*4; for (let e=0;e<3;e++) o[z+e]=(b.data[k+e]*(1-c)+b.data[k+4+e]*c)*(1-d)+(b.data[k+4*W+e]*(1-c)+b.data[k+4*W+4+e]*c)*d+.5; }
    return { w:b.w, h:b.h, data:o };
  }
  /** Leere Scheibe merken, samt der Raumlage, zu der sie gehört */
  _merkeLeer(b) { this.leer=b; this.leerLage=this.lage; this.leerKal={ H:[...this.kal.H], k:this.kal.k, Hi:undefined }; }
  /** Ist der Pfeil weg? Vergleicht die Punkte entlang des Pfeils mit dem Bild mit Pfeil und mit der leeren Scheibe. */
  _weg(p, cur, lage) {
    const [x,y,tx,ty,L]=p.p, n=Math.hypot(tx,ty,1), farbe=(b,q)=>{ const u=Math.round(q[0]), v=Math.round(q[1]); if (u<2||v<2||u>=b.w-2||v>=b.h-2) return null; const o=[0,0,0]; for (let j=-1;j<=1;j++) for (let i=-1;i<=1;i++) { const k=((v+j)*b.w+u+i)*4; o[0]+=b.data[k]; o[1]+=b.data[k+1]; o[2]+=b.data[k+2]; } return o.map(t=>t/9); };
    const hell=(b,la)=>{ const l=[]; for (let r=30;r<165;r+=15) for (let w=0;w<20;w++) { const a=w*Math.PI/10, f=farbe(b,la.P(r*Math.sin(a),-r*Math.cos(a),0)); if (f) l.push(f[0]+2*f[1]+f[2]); } l.sort((q,r)=>q-r); return l.slice(l.length*.6|0).reduce((q,r)=>q+r,0)/(l.length-(l.length*.6|0)); };
    const hL=hell(this.leer,this.leerLage), fC=hL/hell(cur,lage), fM=hL/hell(p.bild,p.lage), ab=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]); let weg=0, da=0;
    for (let i=2;i<=30;i++) { const l=L*i/30, P=la=>la.P(x+tx/n*l,y+ty/n*l,l/n), a=farbe(this.leer,P(this.leerLage)), m=farbe(p.bild,P(p.lage)), c=farbe(cur,P(lage)); if (!a||!m||!c) continue;
      const M=m.map(t=>t*fM), C=c.map(t=>t*fC); if (ab(a,M)<38) continue; const dl=ab(C,a), dm=ab(C,M); if (dl<dm*.8&&dl<75) weg++; else da++; }
    return weg+da>=5 ? weg/(weg+da)>.62 : null;
  }
  /** Gegenprobe: Unterscheidet sich das Bild entlang des gemeldeten Pfeils von der leeren Scheibe? Sonst steckt dort keiner. */
  _steht(p, cur, nurScheibe = false) { const [x,y,tx,ty,L]=p.p, n=Math.hypot(tx,ty,1); let ja=0, z=0; const f=(b,q)=>{ const u=Math.round(q[0]), v=Math.round(q[1]); if (u<1||v<1||u>=b.w-1||v>=b.h-1) return null; const k=(v*b.w+u)*4; return [b.data[k],b.data[k+1],b.data[k+2]]; };
    for (let i=3;i<=30;i++) { const l=L*i/30, P=la=>la.P(x+tx/n*l,y+ty/n*l,l/n), a=f(this.leer,P(this.leerLage)), c=f(cur,P(this.lage)); if (!a||!c) continue; if (nurScheibe) { const s=zurScheibe(this.kal,...P(this.lage)); if (Math.hypot(s[0],s[1])>220) continue; } z++; let m=999; const q=P(this.leerLage); for (const u of [-2,0,2]) for (const v of [-2,0,2]) { const e=f(this.leer,[q[0]+u,q[1]+v]); if (e) m=Math.min(m,Math.hypot(e[0]-c[0],e[1]-c[1],e[2]-c[2])); } if (m>22) ja++; } p.steht=z?ja/z:1; return z<8||ja/z>.5; }
  /** Steckte der „neue“ Pfeil in Wahrheit schon im alten Bild und ist jetzt weg? Dann hebt er sich dort ab, hier aber nicht. */
  _geist(p, alt, cur) {
    const [x,y,tx,ty,L]=p.p, n=Math.hypot(tx,ty,1), P=l=>this.lage.P(x+tx/n*l,y+ty/n*l,l/n), A=P(L*.15), E=P(L*.7), ll=Math.hypot(E[0]-A[0],E[1]-A[1])||1, nx=-(E[1]-A[1])/ll*7*this.mm, ny=(E[0]-A[0])/ll*7*this.mm;
    const hebt=b=>{ const f=(u,v)=>{ const k=(Math.max(0,Math.min(b.h-1,Math.round(v)))*b.w+Math.max(0,Math.min(b.w-1,Math.round(u))))*4; return [b.data[k],b.data[k+1],b.data[k+2]]; }; let s=0; for (let i=0;i<=24;i++) { const u=A[0]+(E[0]-A[0])*i/24, v=A[1]+(E[1]-A[1])*i/24, m=f(u,v), l=f(u+nx,v+ny), q=f(u-nx,v-ny); s+=Math.min(Math.hypot(m[0]-l[0],m[1]-l[1],m[2]-l[2]),Math.hypot(m[0]-q[0],m[1]-q[1],m[2]-q[2])); } return s/25; };
    return hebt(cur)<hebt(alt)*.8;
  }
  /** Alle Pfeile gezogen. Was jetzt gegenüber der alten leeren Scheibe neu ist, sind schon Pfeile der nächsten Aufnahme oder eine Person davor. */
  _leergeraeumt(cur, sicher = false) {
    const lv=!sicher&&this._bringe(this.leer,cur);
    if (lv) {
      const lb=lv.bild, { c,K:L,licht }=this._vergleiche(lb,cur), mm2=this.mm*this.mm, fl=L.flaeche/mm2;
      if (fl>this.B.w*this.B.h/mm2*.12) return this._schonLeer(lb); // da steht noch jemand
      if (fl>220) { this._merkeLeer(lb); this.pfeile=[]; this.phase='bereit'; let P=this._echt(findePfeile(lb,c,this.kal,this.lage,{ B:this.B, K:L, max:3 }),c,licht), wacklig=licht||sicher; if (!P.length&&!licht&&fl>1200) { const V=this._vergleiche(lb,cur,1,true); P=this._echt(findePfeile(lb,V.c,this.kal,this.lage,{ B:this.B, K:V.K, max:3 }),V.c,true); wacklig=true; } P=P.filter(p=>!this._geist(p,lb,cur)); if (wacklig) for (const p of P) p.unsicher=true; if (P.length) { if (licht) this._merkeLeer(this._neuesLicht(lb,cur)); this._uebernehmen(cur,this._klein(cur)); return [{ typ:'leer' }, ...this._melde(P,c)]; } }
    }
    const n=nachjustieren(cur,this.kal); this.setzeKal(n?{ ...n, Hi:undefined, fein:vermesse(cur,n)||this.kal.fein }:this.kal); this.ref=cur; this._merkeLeer(cur); this.refKl=this._klein(cur); this.vor=null; return [{ typ:'leer' }];
  }
  /** Nach dem Ziehen bleibt etwas anders als vorher (Rest eines Irrtums, anderes Licht): nicht hängen bleiben, sondern neu beurteilen. null = von den alten Pfeilen steckt noch einer */
  _neueRunde(lb, cur) {
    const { c,K }=this._vergleiche(lb,cur,1,true), alt=this.pfeile, P=this._echt(findePfeile(lb,c,this.kal,this.lage,{ B:this.B, K, max:3 }),c,true).filter(p=>!this._geist(p,lb,cur)); if (P.some(p=>alt.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<9))) return null;
    this.pfeile=[]; this.phase='bereit'; this._merkeLeer(P.length?this._neuesLicht(lb,cur):cur); this._uebernehmen(cur,this._klein(cur)); return [{ typ:'leer' }, ...this._melde(P,cur)];
  }
  /** Leere Scheibe in der Lage des Bezugsbildes */
  _leerPassend() { return this._bringe(this.leer,this.ref)?.bild||this.leer; }
  /** Pfeile sind weg, aber das Bild ist noch nicht frei: mit der bekannten leeren Scheibe weitermachen */
  _schonLeer(lb) { this.pfeile=[]; this.phase='bereit'; this._merkeLeer(lb); this.ref=lb; this.refKl=this._klein(lb); this.abgelehnt=null; this.fremd=0; this.wegZahl=0; return [{ typ:'leer' }]; }
  _melde(P, cur) { return P.map(p=>{ p.bild=cur; p.lage=this.lage; this.pfeile.push(p); const { x,y,px,py,heck,feld,alternativ,abstand,unsicher,sicher }=p; return { typ:'pfeil', steht:p.steht, deck:p.deck, staerke:p.staerke, nadelDa:p.nadelDa, erklaert:this.erklaert, x,y,px,py,heck,feld,alternativ,abstand,unsicher,sicher,ausschnitt:{ ...this._ausschnitt(cur,px,py), kal:{ H:[...this.kal.H], k:this.kal.k, w:this.kal.w, h:this.kal.h, fein:this.kal.fein } } }; }); }
  /** null = nichts zu sagen, sonst Anteil der gezogenen Pfeile */
  _gezogen(cur, lage) { const w=this.pfeile.map(p=>this._weg(p,cur,lage)), k=w.filter(v=>v!==null); this.spurWeg=w; return k.length ? k.filter(Boolean).length/k.length : null; }
  _uebernehmen(cur, kl) { this.ref=cur; this.refKl=kl; this.abgelehnt=null; this.fremd=0; }
  _pruefe(cur, kl, t) {
    const v=this._bringe(this.ref,cur), weit=v?v.weit:99;
    if (v&&weit>.12) { // Kamera hat sich minimal bewegt: Bezugsbilder und Abbildung mitführen
      this.ref=v.bild; this.kal={ ...this.kal, H:mal(v.M,this.kal.H), Hi:undefined }; if (weit>1.5) { const n=nachjustieren(cur,this.kal); if (n) this.kal={ ...this.kal, ...n, Hi:undefined }; } this.lage=raumlage(this.kal);
    }
    const { c,K,licht }=this._vergleiche(this.ref,cur,weit>1.5?2:1), gezogen=this.pfeile.length?this._gezogen(c,this.lage):null; if (gezogen===1) return this._leergeraeumt(cur);
    const mm2=this.mm*this.mm, fl=K.flaeche/mm2, gesamt=this.B.w*this.B.h/mm2; this.diag=`${fl.toFixed(0)}${licht?'L':''}/${weit.toFixed(1)}`;
    if (!v||fl>gesamt*.22) { // Person im Bild, Lichtwechsel oder Kamera verrückt
      this.abgelehnt=kl; this.abgelehntZeit=t; this.fremd=(this.fremd||0)+1; if (this.fremd<3) return [];
      const neu=findeScheibe(cur); if (!neu) return this.fremd===3?[{ typ:'verdeckt' }]:[];
      const alt=zumBild(this.kal,0,0), jetzt=zumBild(neu,0,0), d=Math.hypot(alt[0]-jetzt[0],alt[1]-jetzt[1]), alte=this.pfeile, meldung={ typ: d>4 ? 'kamera-bewegt' : 'licht-geaendert' }, leer=this.leer, leerLage=this.leerLage, leerKal=this.leerKal; neu.fein=vermesse(cur,neu)||this.kal.fein; this.setzeKal(neu); this.pfeile=alte; this.leer=leer; this.leerLage=leerLage; this.leerKal=leerKal;
      if (alte.length&&this._gezogen(cur,this.lage)===1) return [meldung, ...this._leergeraeumt(cur)];
      this.ref=cur; if (!alte.length) this._merkeLeer(cur); this.refKl=this._klein(cur); this.vor=null; return [meldung];
    }
    if (fl<45) { this._uebernehmen(cur,kl); if (!this.pfeile.length&&this.phase==='bereit') this._merkeLeer(cur); return []; }
    // Sieht die geänderte Stelle jetzt wieder so aus wie die leere Scheibe? -> Pfeil gezogen
    if (this.pfeile.length||this.phase==='abraeumen') {
      const lv=this._bringe(this.leer,cur), lb=lv?.bild||this.leer, { K:L }=this._vergleiche(lb,cur); this.spur=[lv?.weit,L.flaeche/mm2]; let n=0,z=0; for (let i=0;i<K.M.length;i++) if (K.M[i]>.5) { n++; if (L.M[i]<.3) z++; }
      if (L.flaeche/mm2<340) return this._leergeraeumt(cur);
      if (z/n>.6||gezogen>0||this.phase==='abraeumen') { const erst=this.phase!=='abraeumen'; this.phase='abraeumen'; if (erst) this.abraeumSeit=t; else if (t-this.abraeumSeit>5000&&gezogen!==0) { const f=this._neueRunde(lb,cur); if (f) return f; this.abraeumSeit=t; } this._uebernehmen(cur,kl); return erst?[{ typ:'abraeumen' }]:[]; }
    }
    if (this.pfeile.length>=3) { this._uebernehmen(cur,kl); return []; }
    const P=this._echt(findePfeile(this.ref,c,this.kal,this.lage,{ B:this.B, K, max:3-this.pfeile.length, bekannt:this.pfeile.map(p=>p.p) }),c,licht).filter(p=>!licht||p.staerke>=.06*fl), aus=[]; if (licht) for (const p of P) p.unsicher=true;
    this.erklaert=[Math.round(fl),+(P.reduce((s,p)=>s+p.staerke,0)/fl).toFixed(2)]; aus.push(...this._melde(P,cur));
    if (!P.length&&!(this.abgelehnt&&this._anteil(this.abgelehnt,kl,5)<.002)) { this.abgelehnt=kl; this.abgelehntZeit=t; return []; } // einmal nachsehen, dann hinnehmen
    this._uebernehmen(cur,kl); return P.length?aus:[{ typ:'unklar', flaeche:Math.round(fl) }];
  }
  _ausschnitt(b, px, py) { const g=Math.max(120,Math.round(90*this.mm)), x0=Math.max(0,Math.min(b.w-g,Math.round(px-g/2))), y0=Math.max(0,Math.min(b.h-g,Math.round(py-g/2))), d=new Uint8ClampedArray(g*g*4); for (let y=0;y<g;y++) d.set(b.data.subarray(((y+y0)*b.w+x0)*4,((y+y0)*b.w+x0+g)*4),y*g*4); return { g, d, x:px-x0, y:py-y0, x0, y0 }; }
}
const schiebe = (H, v) => [H[0]+v[0]*H[6],H[1]+v[0]*H[7],H[2]+v[0]*H[8],H[3]+v[1]*H[6],H[4]+v[1]*H[7],H[5]+v[1]*H[8],H[6],H[7],H[8]];
const guete2 = (b, k) => ({ guete: guete(b, k).wert, kanten: 0, rms: 0 });
