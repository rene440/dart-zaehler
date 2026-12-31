// Findet neue Pfeile durch Vergleich mit dem Bild davor und Anpassen eines räumlichen Pfeilmodells.
import { zurScheibe, zumBild } from './kamera-modell.js';
import { feld, nachbar } from './scheibe.js';
import { richte } from './kalibrierung.js';

export function bereich(kal, lage) {
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for (let i=0;i<24;i++) for (const z of [0,150]) { const w=i*Math.PI/12, r=z?185:226, p=lage.P(r*Math.sin(w),r*Math.cos(w),z); x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]); }
  x0=Math.max(2,Math.floor(x0)); y0=Math.max(2,Math.floor(y0)); x1=Math.min(kal.w-3,Math.ceil(x1)); y1=Math.min(kal.h-3,Math.ceil(y1));
  return { x0, y0, w: x1-x0+1, h: y1-y0+1 };
}
/** Kleine Verschiebung von cur gegenüber ref (Pixel), robust gegen Pfeile und Hände */
export function verschiebung(ref, cur, B) {
  let sx=0, sy=0;
  for (const [st, it] of [[6,4],[2,4]]) for (let n=0;n<it;n++) {
    const W=ref.w, a=[]; const s=Math.max(4,Math.round(Math.sqrt(B.w*B.h/9000)));
    for (let y=B.y0+12;y<B.y0+B.h-12;y+=s) for (let x=B.x0+12;x<B.x0+B.w-12;x+=s) {
      const u=x+sx, v=y+sy; if (u<1||v<1||u>=W-2||v>=ref.h-2||x<st||y<st||x>=W-st||y>=ref.h-st) continue;
      const i=(y*W+x)*4, R=ref.data, g=R[i+1], gx=(R[i+1+4*st]-R[i+1-4*st])/(2*st), gy=(R[i+1+4*W*st]-R[i+1-4*W*st])/(2*st);
      const k=u|0,l=v|0,p=u-k,q=v-l,j=(l*W+k)*4,C=cur.data, c=(C[j+1]*(1-p)+C[j+5]*p)*(1-q)+(C[j+4*W+1]*(1-p)+C[j+4*W+5]*p)*q; a.push([gx,gy,c,g]);
    }
    if (a.length<50) return [0,0];
    const hv=a.filter(t=>t[3]>45&&t[2]<248).map(t=>t[2]/t[3]).sort((p,q)=>p-q), hf=hv.length>40?hv[hv.length>>1]:1; for (const t of a) t[2]=t[2]/hf-t[3]; // andere Belichtung herausrechnen
    const md=a.map(t=>t[2]).sort((p,q)=>p-q)[a.length>>1], ab=a.map(t=>Math.abs(t[2]-md)).sort((p,q)=>p-q)[a.length>>1]*3+3;
    let A=1e-6,B2=0,C2=1e-6,D=0,E=0; for (const [gx,gy,d0] of a) { const d=d0-md; if(Math.abs(d)>ab) continue; A+=gx*gx;B2+=gx*gy;C2+=gy*gy;D+=gx*d;E+=gy*d; }
    const det=A*C2-B2*B2, dx=-(C2*D-B2*E)/det, dy=-(A*E-B2*D)/det; sx+=dx; sy+=dy; if (Math.hypot(sx,sy)>25) return null; if (Math.hypot(dx,dy)<.01) break;
  }
  return [sx, sy];
}
export function versetze(b, [sx, sy]) { // Ergebnis(x) = b(x - s)
  const o=new Uint8ClampedArray(b.data.length), W=b.w, H=b.h, ix=Math.floor(-sx), iy=Math.floor(-sy), a=-sx-ix, c=-sy-iy, w0=(1-a)*(1-c),w1=a*(1-c),w2=(1-a)*c,w3=a*c, kl=(v,m)=>v<0?0:v>m?m:v;
  for (let y=0;y<H;y++) { const y0=kl(y+iy,H-1)*W,y1=kl(y+iy+1,H-1)*W; for (let x=0;x<W;x++) { const x0=kl(x+ix,W-1),x1=kl(x+ix+1,W-1),p=(y0+x0)*4,q=(y0+x1)*4,r=(y1+x0)*4,s=(y1+x1)*4,i=(y*W+x)*4; for(let k=0;k<3;k++)o[i+k]=b.data[p+k]*w0+b.data[q+k]*w1+b.data[r+k]*w2+b.data[s+k]*w3+.5; o[i+3]=255; } }
  return { w:W, h:H, data:o };
}
const mitteln = (g, r) => g.map((_, i) => { let t = 0, n = 0; for (let j = Math.max(0, i - r); j <= Math.min(g.length - 1, i + r); j++) { t += g[j]; n++; } return t / n; });
/** Lichtflackern ausgleichen: cur zeilen- und spaltenweise an die Helligkeit von ref anpassen (nur Bereich B). Verändert cur. */
export function angleichen(ref, cur, B) {
  const { x0, y0, w, h } = B, W = ref.w, R = ref.data, C = cur.data, s = 8;
  for (const quer of [false, true]) {
    const n = Math.ceil((quer ? w : h) / s), m = quer ? h : w; let g = [];
    for (let a = 0; a < n; a++) { const l = []; for (let q = a & 1; q < m; q += 5) { const o = Math.min((quer ? w : h) - 1, a * s + (q * 3) % s), i = quer ? ((y0 + q) * W + x0 + o) * 4 : ((y0 + o) * W + x0 + q) * 4, r = R[i] + 2 * R[i + 1] + R[i + 2], c = C[i] + 2 * C[i + 1] + C[i + 2]; if (r > 110 && r < 980 && c < 1000) l.push(c / r); } l.sort((p, q) => p - q); g.push(l.length > 12 ? l[l.length >> 1] : NaN); }
    const alle = g.filter(v => v === v).sort((p, q) => p - q), md = alle.length ? alle[alle.length >> 1] : 1; g = mitteln(g.map(v => v === v ? Math.max(md * .8, Math.min(md * 1.25, v)) / md : 1), 2);
    if (Math.max(...g) - Math.min(...g) < .006) continue;
    const f = new Float32Array(quer ? w : h); for (let i = 0; i < f.length; i++) { const p = Math.max(0, Math.min(n - 1, (i - s / 2) / s)), k = Math.min(n - 1, p | 0), k1 = Math.min(n - 1, k + 1); f[i] = 1 / (g[k] + (g[k1] - g[k]) * (p - k)); }
    for (let y = 0; y < h; y++) { let i = ((y + y0) * W + x0) * 4; for (let x = 0; x < w; x++, i += 4) { const v = f[quer ? x : y]; C[i] = C[i] * v + .5; C[i + 1] = C[i + 1] * v + .5; C[i + 2] = C[i + 2] * v + .5; } }
  }
  return cur;
}
/** Unterschiedskarte 0..1 im Bereich B; Schatten werden abgeschwächt */
export function karte(ref, cur, B, rad = 1) {
  const {x0,y0,w,h}=B, W=ref.w, R=ref.data, C=cur.data, g=[1,1,1];
  for (let k=0;k<3;k++) { const l=[]; for (let y=0;y<h;y+=7) for (let x=0;x<w;x+=7) { const i=((y+y0)*W+x+x0)*4+k; if (R[i]>30&&R[i]<245&&C[i]<250) l.push(C[i]/R[i]); } if (l.length>50) { l.sort((a,b)=>a-b); g[k]=l[l.length>>1]; } }
  const ab=[]; for (let y=0;y<h;y+=5) for (let x=0;x<w;x+=5) { const i=((y+y0)*W+x+x0)*4+1; ab.push(Math.abs(C[i]-R[i]*g[1])); } ab.sort((a,b)=>a-b);
  const sig=Math.max(1.5,1.48*ab[ab.length>>1]), M=new Float32Array(w*h), D=new Float32Array(w*h), mn=new Float32Array(3), mx=new Float32Array(3);
  let n=0; const rx0=Math.max(0,14-x0), rx1=Math.min(w,W-14-x0), ry0=Math.max(0,14-y0), ry1=Math.min(h,ref.h-14-y0); // am Bildrand fehlen nach dem Ausgleichen Bildpunkte
  for (let y=ry0;y<ry1;y++) for (let x=rx0;x<rx1;x++) {
    const i=((y+y0)*W+x+x0)*4; let d=0, dkl=0, q0=9,q1=0;
    for (let k=0;k<3;k++) { let a=255,b=0; for (let j=-W*4*rad;j<=W*4*rad;j+=W*4) for (let e=-4*rad;e<=4*rad;e+=4) { const v=R[i+j+e+k]; if(v<a)a=v; if(v>b)b=v; }
      const c=C[i+k], u=c>b*g[k]?c-b*g[k]:c<a*g[k]?c-a*g[k]:0; d+=u*u; const q=(c+4)/(R[i+k]*g[k]+4); if(q<q0)q0=q; if(q>q1)q1=q; }
    d=Math.sqrt(d); D[y*w+x]=d; let m=(d-1.6*sig)/26; m=m<0?0:m>1?1:m;
    if (m>0 && q1<.97 && q0>.3 && (q1-q0)<.2*q1) m*=.22; // gleichmäßig dunkler = Schatten
    M[y*w+x]=m; if (m>.5) n++;
  }
  return { ...B, M, D, sig, gain:g, flaeche:n };
}
// Summe über ein Gebiet entlang der Pfeilachse; tau = Schwelle, ab der ein Pixel zum Pfeil zählt
const TAU=.33;
function bewerte(K, lage, p, dicht) {
  const [x,y,tx,ty,L,bf,lp]=p, n=Math.hypot(tx,ty,1), dx=tx/n,dy=ty/n,dz=1/n, {M,w,h,x0,y0}=K;
  const stuetz=[0,.25,.5,.75,1].map(t=>lage.P(x+dx*L*t,y+dy*L*t,dz*L*t)); let s=0, fl=0;
  for (let a=0;a<4;a++) { const A=stuetz[a],B=stuetz[a+1], ux=B[0]-A[0],uy=B[1]-A[1],ll=Math.hypot(ux,uy); if(ll<.5) continue; const st=Math.max(1,Math.ceil(ll/dicht)), nx=-uy/ll,ny=ux/ll;
    for (let i=0;i<st;i++) { const t=(i+.5)/st, l=(a+t)*L/4, pm=A[2]+(B[2]-A[2])*t, r=(l<lp?1.25:l<lp+48?3.3:l<L-38?2.5:bf*(l<L-28?.6+.4*(l-L+38)/10:1))*pm, c0=A[0]+ux*t,c1=A[1]+uy*t;
      const q=Math.max(1,Math.round(r/dicht)); const da=ll/st*(2*r)/(2*q+1); let z=0;
      for (let j=-q;j<=q;j++) { const o=j*2*r/(2*q+1), fx=c0+nx*o-x0, fy=c1+ny*o-y0, ix=fx|0, iy=fy|0; if (fx<0||fy<0||ix>=w-1||iy>=h-1) { continue; }
        const e=fx-ix,f=fy-iy,k=iy*w+ix; z+=(M[k]*(1-e)+M[k+1]*e)*(1-f)+(M[k+w]*(1-e)+M[k+w+1]*e)*f-TAU; }
      s+=z*da*(l<lp?3.5:l<lp+48?1.8:l<L-38?1.4:.6); fl+=(2*q+1)*da; } }
  return s - (tx*tx+ty*ty)*1500*K.mm2; // Pfeile stecken meist ungefähr senkrecht
}
const GRENZ=[[-235,235],[-235,235],[-.55,.55],[-.55,.55],[118,182],[3.5,21],[18,36]];
function verfeinere(K, lage, p) {
  p=[...p]; let s=bewerte(K,lage,p,1); const st=[5,5,.06,.06,8,3,4];
  for (let r=0;r<26;r++) { let besser=false;
    for (let i=0;i<7;i++) for (const v of [1,-1]) { const q=[...p]; q[i]=Math.max(GRENZ[i][0],Math.min(GRENZ[i][1],q[i]+v*st[i])); const t=bewerte(K,lage,q,1); if(t>s){s=t;p=q;besser=true;break;} }
    // gekoppelt: Spitze entlang der Achse schieben, Heck bleibt stehen
    for (const v of [1,-1]) { const q=[...p], d=v*st[0], H=[p[0]+p[2]*p[4],p[1]+p[3]*p[4]]; for (const [ex,ey] of [[1,0],[0,1]]) { const c=[...p]; c[0]+=ex*d; c[1]+=ey*d; c[2]=(H[0]-c[0])/c[4]; c[3]=(H[1]-c[1])/c[4]; if(Math.abs(c[2])>.55||Math.abs(c[3])>.55) continue; const t=bewerte(K,lage,c,1); if(t>s){s=t;p=c;besser=true;} } }
    if (!besser) { for (let i=0;i<7;i++) st[i]*=.5; if (st[0]<.08) break; } }
  return { p, s };
}
/** Suche den am besten passenden Pfeil in der Karte */
function einPfeil(K, kal, lage, ref, cur) {
  const {w,h,M,x0,y0}=K, kand=[]; const mm=lage.P(0,0,0)[2], z=Math.max(3,Math.round(5*mm));
  // Kandidaten für die Spitze: auf einem Raster überall dort, wo in der Nähe etwas neu ist
  for (let y=0;y<h;y+=z) for (let x=0;x<w;x+=z) { let m=0,mxx=0,myy=0; for (let j=y;j<Math.min(h,y+z);j++) for (let i=x;i<Math.min(w,x+z);i++) { const v=M[j*w+i]; if(v>m&&!(K.neutral&&K.neutral[j*w+i]&&v<=TAU+1e-3)){m=v;mxx=i;myy=j;} } if (m>.3) { const q=zurScheibe(kal,mxx+x0,myy+y0); if (Math.hypot(q[0],q[1])<228) kand.push(q); } }
  if (!kand.length) return null; const schritt=Math.max(1,Math.ceil(kand.length/320)), li=[];
  for (let i=0;i<kand.length;i+=schritt) { let b=null; for (const tx of [-.3,-.15,0,.15,.3]) for (const ty of [-.3,-.15,0,.15,.3]) { const p=[kand[i][0],kand[i][1],tx,ty,150,10,26], s=bewerte(K,lage,p,Math.max(3,2.6*mm)); if(!b||s>b.s) b={p,s}; } li.push(b); }
  li.sort((a,b)=>b.s-a.s); const start=[]; for (const l of li) { if (start.every(q=>Math.hypot(q.p[0]-l.p[0],q.p[1]-l.p[1])>9)) start.push(l); if (start.length>=5) break; }
  // Der Reihe nach verfeinern; ist die Nadel klar zu sehen, sind weitere Versuche unnötig
  let best=null, top=0; for (const l of start) { const f=verfeinere(K,lage,l.p); top=Math.max(top,f.s); if (f.s<.45*top) continue;
    f.sp=spitzeSuchen(K,kal,lage,f.p,ref,cur); const da=f.sp?f.sp.nadelDa:0; if (da<2.2) f.sch=f.sp?schattenSpitze(K,kal,lage,f.p,f.sp,ref,cur):null;
    f.J=f.s/start[0].s*.8+(f.sp?.5*f.sp.guete:0)+.8*Math.min(1,da/2.5)+(f.sch&&Math.abs(f.sch.t)<4?.5*Math.min(1,f.sch.staerke):0); if (!best||f.J>best.J) best=f; if (da>=2.4&&f.sp.guete>.8&&f.s>=.8*top) break; }
  return best;
}
/** Spitze entlang der gefundenen Achse genau bestimmen: letzter Punkt, bis zu dem die Linie sichtbar ist */
function spitzeSuchen(K, kal, lage, p, ref, cur) {
  const [x,y,tx,ty,L]=p, n=Math.hypot(tx,ty,1), A=lage.P(x,y,0), H=lage.P(x+tx/n*L,y+ty/n*L,L/n), ux=H[0]-A[0], uy=H[1]-A[1], ll=Math.hypot(ux,uy); if (ll<20) return null;
  const ex=ux/ll, ey=uy/ll, mm=A[2], q=ll/L, W=ref.w, R=ref.data, C=cur.data, g=K.gain, sig=K.sig; // q: Pixel je mm Pfeillänge (verkürzt)
  const t0=Math.round(-50*q), t1=Math.round(75*q), N=t1-t0+1, O=[]; for (let o=-9*mm;o<=9*mm;o+=.5) O.push(o);
  // vorzeichenbehafteter Unterschied je Bahn, danach längs geglättet
  const bahn=O.map(o=>{ const v=new Float32Array(N*3), e=new Float32Array(N), neu=new Uint8Array(N);
    for (let i=0;i<N;i++) { const u=A[0]+ex*(t0+i)-ey*o, w=A[1]+ey*(t0+i)+ex*o, X=u|0, Y=w|0; if (X<1||Y<1||X>=W-2||Y>=ref.h-2) continue; const fx=u-X, fy=w-Y, k=(Y*W+X)*4; let r=0;
      for (let c=0;c<3;c++) { const d=j=>C[j+c]-R[j+c]*g[c]; v[i*3+c]=(d(k)*(1-fx)+d(k+4)*fx)*(1-fy)+(d(k+4*W)*(1-fx)+d(k+4*W+4)*fx)*fy; r+=Math.abs(R[k+c]-R[k+4*W+4+c])+Math.abs(R[k+4+c]-R[k+4*W+c]); }
      e[i]=r/3; const a=X-K.x0, b=Y-K.y0; if (K.neutral&&a>=0&&b>=0&&a<K.w&&b<K.h) neu[i]=K.neutral[b*K.w+a]; } return { v,e,neu }; });
  const hw=Math.max(1,Math.round(1.4*q)), se=Math.round(4.2*mm/.5), nm=Math.max(1,Math.round(.5*mm/.5));
  const st=O.map((o,j)=>{ const m=new Float32Array(N); for (let i=0;i<N;i++) { let a=0,b=0,c=0,z=0,r=0; for (let k=Math.max(0,i-hw);k<=Math.min(N-1,i+hw);k++) for (let l=Math.max(0,j-nm);l<=Math.min(O.length-1,j+nm);l++) { const B=bahn[l]; a+=B.v[k*3];b+=B.v[k*3+1];c+=B.v[k*3+2];r+=B.e[k];z++; }
    const s=Math.hypot(a,b,c)/z, rs=Math.hypot(sig*2.2/Math.sqrt(2*hw+1),.10*r/z,1); m[i]=Math.max(0,Math.min(1,(s-1.8*rs)/(5*rs))); } return m; });
  // Linien dürfen leicht versetzt und gedreht sein: das Modell trifft die Mitte des Schafts nicht immer genau
  const tau=.42, sb=Math.round(8.5*mm/.5), drehpunkt=Math.min(N-1,Math.round(62*q)-t0), J=O.length-1; let best=null;
  const profil=(o0,m)=>{ const pr=new Float32Array(N), bei=new Int16Array(N); for (let i=0;i<N;i++) { const j=Math.max(0,Math.min(J,Math.round((o0+m*(i-drehpunkt)+9*mm)/.5))); bei[i]=j; const v=st[j][i];
    pr[i]=bahn[j].neu[i]&&v<tau?tau-.004:Math.max(v-.6*Math.min(st[Math.max(0,j-se)][i],st[Math.min(J,j+se)][i]), i+t0>9*q?.8*v-.6*Math.min(st[Math.max(0,j-sb)][i],st[Math.min(J,j+sb)][i]):0); } return { pr,bei }; };
  for (let m=-.09;m<=.0901;m+=.015) for (let o0=-2.5*mm;o0<=2.5*mm;o0+=.5) { const { pr,bei }=profil(o0,m); let s=-(Math.abs(m)*22+Math.abs(o0)/mm*.4);
    for (let i=N-1;i>=0;i--) { s+=pr[i]-tau; if (!best||s>best.s) best={ s,i,o:O[bei[i]],m,pr,bei }; } }
  const nq=Math.max(4,Math.round(14*q)); let sw=0; for (let i=best.i;i<Math.min(N,best.i+nq);i++) sw+=best.pr[i];
  // Breite direkt hinter dem Ende: so breit wie das Barrel? Dann ist die Nadel selbst unsichtbar.
  const br=[]; for (let i=best.i+Math.round(3*q);i<=Math.min(N-1,best.i+Math.round(11*q));i++) { let a=best.bei[i],b=a; while(a>0&&st[a-1][i]>.4)a--; while(b<O.length-1&&st[b+1][i]>.4)b++; br.push((b-a+1)*.5/mm); }
  br.sort((a,b)=>a-b); const breite=br[br.length>>1]||0;
  // Ende genau bestimmen: Wo hat das Bild wirklich die Farbe der Nadel (und nicht nur die ihres Schattens)?
  let t=t0+best.i+hw*.7, quer=best.o, nadelDa=0;
  const wert=(b,i,o,k)=>{ const u=A[0]+ex*(t0+i)-ey*o, w=A[1]+ey*(t0+i)+ex*o, X=u|0, Y=w|0, fx=u-X, fy=w-Y; if (X<1||Y<1||X>=W-2||Y>=ref.h-2) return 0; const j=(Y*W+X)*4+k; return (b.data[j]*(1-fx)+b.data[j+4]*fx)*(1-fy)+(b.data[j+4*W]*(1-fx)+b.data[j+4*W+4]*fx)*fy; };
  if (breite<=6.5) { // Nadel zu sehen: ihre Farbe holen und nur mit ihr Richtung und Ende genau bestimmen
    const L=[[],[],[]]; for (let i=best.i+Math.round(3*q);i<=Math.min(N-1,best.i+Math.round(10*q));i++) { let m=null; for (let o=O[best.bei[i]]-1.6*mm;o<=O[best.bei[i]]+1.6*mm;o+=.5) { const c=[0,1,2].map(k=>wert(cur,i,o,k)), d=Math.hypot(...c.map((v,k)=>v-wert(ref,i,o,k)*g[k])); if (!m||d>m.d) m={ d,c }; } if (m&&m.d>25) m.c.forEach((v,k)=>L[k].push(v)); }
    if (L[0].length>=4) { const nadel=L.map(l=>l.sort((x,y)=>x-y)[l.length>>1]), ip=Math.min(N-1,best.i+Math.round(12*q)), a=Math.max(0,best.i-Math.round(3*q)), op=O[best.bei[ip]], bo=Math.round(6*mm), nb=2*bo+1, f=new Float32Array((ip-a+1)*nb);
      for (let i=a;i<=ip;i++) for (let z=0;z<nb;z++) { const o=op+(z-bo)*.5; let d2=0,dd=0; for (let k=0;k<3;k++) { const rf=wert(ref,i,o,k)*g[k], n=nadel[k]-rf; d2+=n*n; dd+=(wert(cur,i,o,k)-rf)*n; } f[(i-a)*nb+z]=d2>32*32&&!bahn[best.bei[i]].neu[i]?Math.max(-.5,Math.min(.5,dd/d2-.55)):d2>12*12?Math.max(-.12,Math.min(.12,(dd/d2-.5)*.3)):-.02; }
      let fein=null; for (let m=-.2;m<=.2001;m+=.02) for (let o0=-3*mm;o0<=3*mm;o0+=.5) { let sum=-Math.abs(m-best.m)*4; for (let i=ip;i>=a;i--) { const z=Math.round((o0+m*(i-ip))/.5)+bo; if (z<2||z>nb-3) break; const r=(i-a)*nb+z; sum+=(f[r-2]+2*f[r]+f[r+2])/4; if (!fein||sum>fein.sum) fein={ sum,i,o:op+o0+m*(i-ip) }; } }
      if (fein&&fein.sum>1) { t=t0+fein.i; quer=fein.o; nadelDa=fein.sum/q; } } }
  best.o=quer; return { nadelDa, breite, q:q/mm, u:A[0]+ex*t-ey*best.o, v:A[1]+ey*t+ex*best.o, guete:sw/nq, verschoben:(t0+best.i)/q };
}
/** Der Schatten beginnt genau an der Spitze: Schnittpunkt von Schattenlinie und Pfeilachse suchen */
function schattenSpitze(K, kal, lage, p, sp, ref, cur) {
  const H=lage.P(p[0]+p[2]*p[4],p[1]+p[3]*p[4],p[4]), ll=Math.hypot(H[0]-sp.u,H[1]-sp.v), ex=(H[0]-sp.u)/ll, ey=(H[1]-sp.v)/ll, mm=lage.P(0,0,0)[2], W=ref.w, R=ref.data, C=cur.data, g=K.gain, sig=K.sig;
  const dunkel=(x,y)=>{ const [u,v]=zumBild(kal,x,y), a=Math.round(u), b=Math.round(v); if(a<1||b<1||a>=W-1||b>=ref.h-1) return 0; const k=(b*W+a)*4; let s=0,q0=9,q1=-9; for(const j of [0,4,-4,4*W,-4*W]) for(let c=0;c<3;c++) s+=R[k+j+c]*g[c]-C[k+j+c]; for(let c=0;c<3;c++){const q=(C[k+c]+8)/(R[k+c]*g[c]+8);q0=Math.min(q0,q);q1=Math.max(q1,q);} s/=15; if(q1-q0>.35||q0<.2) return 0; return Math.max(-.6,Math.min(1,s/(2.6*sig))); };
  let best=null; const werte=[];
  for (let t=-18;t<=26;t+=2) { const [x,y]=zurScheibe(kal,sp.u+ex*t*mm*.8,sp.v+ey*t*mm*.8);
    for (let w=0;w<72;w++) { const e=eval1(x,y,w*5,3); if (e) werte.push([e,t*.8,w*5]); } }
  function eval1(x,y,w,schritt) { const c=Math.cos(w*Math.PI/180), s=Math.sin(w*Math.PI/180), [u0,v0]=zumBild(kal,x,y), [u1,v1]=zumBild(kal,x+c*40,y+s*40), l=Math.hypot(u1-u0,v1-v0); if (Math.abs((u1-u0)*ey-(v1-v0)*ex)/l<.34) return 0;
    let sum=0,n=0; for (let r=7;r<=88;r+=schritt) { const X=x+c*r,Y=y+s*r; sum+=dunkel(X,Y)-.5*(dunkel(X-s*9,Y+c*9)+dunkel(X+s*9,Y-c*9))*(r<60?1:0); n++; } return sum/n; }
  werte.sort((a,b)=>b[0]-a[0]);
  for (const [,t0,w0] of werte.slice(0,3)) { let q=[t0,w0], b=-1; for (const [dt,dw] of [[1,2.5],[.5,1.2],[.25,.6]]) for (let n=0;n<4;n++) { let m=null; for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) { const t=q[0]+i*dt,w=q[1]+j*dw,[x,y]=zurScheibe(kal,sp.u+ex*t*mm,sp.v+ey*t*mm),e=eval1(x,y,w,1.5); if(e>b){b=e;m=[t,w];} } if(!m)break; q=m; }
    if (!best||b>best.b) best={b,t:q[0],w:q[1]}; }
  if (!best) return null; const [u1,v1]=[sp.u+ex*best.t*mm,sp.v+ey*best.t*mm]; return { u:u1, v:v1, t:best.t, staerke:best.b, winkel:best.w };
}
/** Wäre die Nadel zwischen gefundenem Ende und Schattenansatz überhaupt zu sehen? (dunkel auf dunkel = nein) */
function unsichtbar(K, sp, sch, p, lage, ref, cur) {
  const H=lage.P(p[0]+p[2]*p[4],p[1]+p[3]*p[4],p[4]), ll=Math.hypot(H[0]-sp.u,H[1]-sp.v), ex=(H[0]-sp.u)/ll, ey=(H[1]-sp.v)/ll, mm=lage.P(0,0,0)[2], g=K.gain;
  const farbe=(b,t,k)=>{ const x=Math.round(sp.u+ex*t), y=Math.round(sp.v+ey*t); return b.data[(Math.max(0,Math.min(ref.h-1,y))*ref.w+Math.max(0,Math.min(ref.w-1,x)))*4+k]; }, med=l=>l.sort((a,b)=>a-b)[l.length>>1];
  const nf=[0,1,2].map(k=>med([1,2,3,4,5,6,7,8].map(t=>farbe(cur,t*mm,k)))), n=Math.max(3,Math.round(-sch.t)); let z=0;
  for (let i=1;i<=n;i++) { const t=sch.t*mm*i/(n+1); if (Math.hypot(...[0,1,2].map(k=>nf[k]-farbe(ref,t,k)*g[k]))>12+5*K.sig) z++; }
  return z/n<.55;
}
/** Fläche schon steckender Pfeile: dort sagt „kein Unterschied“ nichts aus */
function neutral(K, lage, liste) {
  K.neutral=new Uint8Array(K.w*K.h);
  for (const p of liste) { const [x,y,tx,ty,L,bf]=p,n=Math.hypot(tx,ty,1); for (let i=0;i<=90;i++) { const l=L*1.03*i/90,q=lage.P(x+tx/n*l,y+ty/n*l,l/n),r=(l>L-40?Math.max(8,bf):l>24?4:1.8)*q[2];
    for (let v=Math.max(0,Math.ceil(q[1]-K.y0-r));v<Math.min(K.h,q[1]-K.y0+r);v++) for (let u=Math.max(0,Math.ceil(q[0]-K.x0-r));u<Math.min(K.w,q[0]-K.x0+r);u++) if ((u+K.x0-q[0])**2+(v+K.y0-q[1])**2<=r*r) { const k=v*K.w+u; K.neutral[k]=1; if (K.M[k]<TAU) K.M[k]=TAU; } } }
}
/** Hauptfunktion. Liefert Liste neuer Pfeile mit Position auf der Scheibe in mm */
export function findePfeile(ref, cur, kal, lage, opt={}) {
  const B=opt.B||bereich(kal,lage), K=opt.K||karte(ref,cur,B), aus=[], mm=lage.P(0,0,0)[2]; K.mm2=mm*mm;
  if (opt.bekannt?.length) neutral(K,lage,opt.bekannt);
  const alt=K.neutral; for (let n=0;n<(opt.max??2);n++) {
    const f=einPfeil(K,kal,lage,ref,cur); if (!f) break; const flaeche=f.s/(mm*mm); // in mm² gewonnene Fläche
    if (flaeche < (n?170:90)) break;
    let deck=0; if (alt) for (let i=0;i<20;i++) { const l=f.p[4]*(i+.5)/28, nn=Math.hypot(f.p[2],f.p[3],1), q=lage.P(f.p[0]+f.p[2]/nn*l,f.p[1]+f.p[3]/nn*l,l/nn), u=Math.round(q[0]-K.x0), v=Math.round(q[1]-K.y0); if (u>=0&&v>=0&&u<K.w&&v<K.h&&alt[v*K.w+u]) deck+=.05; }
    if (deck>.6&&flaeche<300&&!(f.sp&&f.sp.nadelDa>=2.4&&deck<.85)) { loesche(K,lage,f.p); continue; } // liegt auf einem schon steckenden Pfeil: der hat sich nur bewegt
    const {sp,sch}=f; let ohneNadel=false; if (sch&&sch.t<-2.5&&sp.nadelDa<3&&(sch.staerke>.78&&sch.t<-9||sch.staerke>.5&&unsichtbar(K,sp,sch,f.p,lage,ref,cur))) { // Nadel war offenbar nicht ganz sichtbar: Richtung Schattenansatz verlängern
      const f=(sch.t+1.5)/sch.t; sp.fertig=1; sp.u+=(sch.u-sp.u)*f; sp.v+=(sch.v-sp.v)*f; }
    if (sp&&!sp.fertig&&sp.breite>(opt.breite??5)&&sp.breite<11&&!(sch&&sch.staerke>.6&&Math.abs(sch.t)<5)) { // nur das Barrel gefunden: um die übliche Nadellänge verlängern
      ohneNadel=true; const H=lage.P(f.p[0]+f.p[2]*f.p[4],f.p[1]+f.p[3]*f.p[4],f.p[4]), l=Math.hypot(H[0]-sp.u,H[1]-sp.v), nl=25*sp.q*mm, passt=sch&&sch.staerke>.25&&Math.abs(-sch.t*mm-nl)<9*mm, d=passt?-sch.t*mm-1.5*mm:nl; sp.u-=(H[0]-sp.u)/l*d; sp.v-=(H[1]-sp.v)/l*d; }
    const [x0,y0]=sp?zurScheibe(kal,sp.u,sp.v):f.p, [px,py]=zumBild(kal,x0,y0), [x,y]=richte(kal,x0,y0), nb=nachbar(x,y), h=lage.P(f.p[0]+f.p[2]*f.p[4],f.p[1]+f.p[3]*f.p[4],f.p[4]);
    aus.push({ x,y,deck,px,py,heck:[h[0],h[1]],feld:feld(x,y),alternativ:nb.feld,abstand:nb.abstand,staerke:flaeche,sicher:sp?sp.guete*(ohneNadel?.5:1):0,sch,breite:sp?.breite,nadelDa:sp?.nadelDa,unsicher:sp&&sp.nadelDa>=2.4?nb.abstand<1.3||flaeche<220:nb.abstand<2.2||!sp||sp.guete*(ohneNadel?.5:1)<.6||!!(sch&&!sp.fertig&&sch.staerke>.6&&Math.abs(sch.t)>5)||flaeche<220,p:f.p });
    loesche(K,lage,f.p);
  }
  aus.karte=K; return aus;
}
function loesche(K,lage,p) { const [x,y,tx,ty,L,bf]=p,n=Math.hypot(tx,ty,1); for (let i=0;i<=80;i++) { const l=L*1.08*i/80,q=lage.P(x+tx/n*l,y+ty/n*l,l/n),r=(l>L-48?Math.max(bf,12)+6:9)*q[2]; for (let v=Math.max(0,Math.floor(q[1]-K.y0-r));v<Math.min(K.h,q[1]-K.y0+r);v++) for (let u=Math.max(0,Math.floor(q[0]-K.x0-r));u<Math.min(K.w,q[0]-K.x0+r);u++) K.M[v*K.w+u]=0; } }
