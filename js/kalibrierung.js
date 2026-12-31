// Findet die Dartscheibe im Bild und bestimmt die genaue Abbildung (Homographie + Verzeichnung).
import { R, farbklasse } from './scheibe.js';
import { mal, inv3, zumBild, zurScheibe } from './kamera-modell.js';

function probe(b, u, v, o) { // bilinear
  if (u < 0 || v < 0 || u >= b.w-1 || v >= b.h-1) return false;
  const i = u|0, j = v|0, a = u-i, c = v-j, k = (j*b.w+i)*4, d = b.data, z = b.w*4;
  for (let q = 0; q < 3; q++) o[q] = (d[k+q]*(1-a)+d[k+4+q]*a)*(1-c) + (d[k+z+q]*(1-a)+d[k+z+4+q]*a)*c;
  return true;
}
/** löst A x = b (n klein), Gauß mit Pivot */
export function loese(A, b) {
  const n = b.length; A = A.map((z, i) => [...z, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i+1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
    if (Math.abs(A[p][i]) < 1e-14) return null; [A[i], A[p]] = [A[p], A[i]];
    for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i]/A[i][i]; for (let k = i; k <= n; k++) A[j][k] -= f*A[i][k]; }
  }
  return A.map((z, i) => z[n]/z[i]);
}
function ellipse(pts, runden = 150, tol = .02) { // a x²+b xy+c y²+d x+e y=1, mit Ausreißerentfernung
  const mx = pts.reduce((s,p)=>s+p[0],0)/pts.length, my = pts.reduce((s,p)=>s+p[1],0)/pts.length, sk = 1/Math.max(1, ...pts.map(p=>Math.hypot(p[0]-mx,p[1]-my)));
  let q = pts.map(p => [(p[0]-mx)*sk, (p[1]-my)*sk]), best = null;
  const fit = s => { const A = Array.from({length:5},()=>new Array(5).fill(0)), B = new Array(5).fill(0);
    for (const [x,y] of s) { const v = [x*x,x*y,y*y,x,y]; for (let i=0;i<5;i++){B[i]+=v[i];for(let j=0;j<5;j++)A[i][j]+=v[i]*v[j];} }
    const t = loese(A,B); if (!t) return null; const [a,b,c,d,e]=t; if (4*a*c-b*b<=0) return null;
    const x0=(b*e-2*c*d)/(4*a*c-b*b), y0=(b*d-2*a*e)/(4*a*c-b*b), g=1+a*x0*x0+b*x0*y0+c*y0*y0; if (g/a<=0) return null;
    return { x0,y0,a:a/g,b:b/g,c:c/g }; };
  const fehler = (E,p) => { const x=p[0]-E.x0,y=p[1]-E.y0; return Math.abs(Math.sqrt(Math.max(0,E.a*x*x+E.b*x*y+E.c*y*y))-1); };
  let sd = 7; const rnd = n => (sd = (sd*16807)%2147483647) % n;
  for (let i = 0; i < runden; i++) { const s = Array.from({length:6},()=>q[rnd(q.length)]), E = fit(s); if (!E) continue; const n = q.filter(p=>fehler(E,p)<tol).length; if (!best||n>best.n) best={E,n}; }
  if (!best) return null; let E = best.E;
  for (let i = 0; i < 4; i++) { const s = q.filter(p=>fehler(E,p)<tol); if (s.length<8) break; E = fit(s)||E; }
  // Matrix: Einheitskreis -> Ellipse (symmetrische Wurzel)
  const n = q.filter(p=>fehler(E,p)<.025).length/q.length, tr=E.a+E.c, det=E.a*E.c-E.b*E.b/4, sd2=Math.sqrt(det), t=Math.sqrt(tr+2*sd2);
  const m=[(E.a+sd2)/t,E.b/2/t,(E.c+sd2)/t], dm=m[0]*m[2]-m[1]*m[1];
  return { x: E.x0/sk+mx, y: E.y0/sk+my, M: [m[2]/dm/sk, -m[1]/dm/sk, m[0]/dm/sk], anteil: n };
}
function klein(b, ziel) {
  const f = Math.max(1, Math.floor(b.w/ziel)), w = Math.floor(b.w/f), h = Math.floor(b.h/f), d = new Float32Array(w*h*3);
  for (let v=0;v<h;v++) for (let u=0;u<w;u++) for (let y=0;y<f;y++) for (let x=0;x<f;x++) { const k=((v*f+y)*b.w+u*f+x)*4, i=(v*w+u)*3; d[i]+=b.data[k]/(f*f); d[i+1]+=b.data[k+1]/(f*f); d[i+2]+=b.data[k+2]/(f*f); }
  return { w, h, d, f };
}
function rotgruen(k, minF = 14) {
  const m = new Uint8Array(k.w*k.h);
  for (let i = 0; i < m.length; i++) { const r=k.d[i*3],g=k.d[i*3+1],b=k.d[i*3+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b); if (mx<28||mx-mn<.32*mx||mx-mn<minF) continue;
    if (r===mx && r>1.55*g && r>1.35*b) m[i]=1; else if (g===mx && g>1.25*r && b<g*.97) m[i]=2; }
  return m;
}
/** Güte 0..1: Anteil der Stichproben, deren Farbe zum erwarteten Feld passt */
const STICH = (() => { const a = []; for (const r of [166,150,125,103,70,40]) for (let i=0;i<20;i++) for (const q of r>50?[-5,0,5]:[0]) { const w=(i*18+q)*Math.PI/180, x=r*Math.sin(w), y=-r*Math.cos(w); a.push([x,y,farbklasse(x,y)]); } for (let i=0;i<16;i++) { const w=i*Math.PI/8; a.push([11*Math.sin(w),-11*Math.cos(w),3]); } return a; })();
export function guete(b, kal) {
  const o=[0,0,0], s=[[],[],[],[]], alle=[];
  for (const [x,y,k] of STICH) { const [u,v]=zumBild(kal,x,y); if (!probe(b,u,v,o)) continue; const p=[o[0],o[1],o[2],k]; s[k].push(p); alle.push(p); }
  if (alle.length < STICH.length*.8 || s.some(l=>l.length<5)) return { wert: 0 };
  const med = (l,i)=>l.map(p=>p[i]).sort((a,c)=>a-c)[l.length>>1], F = s.map(l=>[med(l,0),med(l,1),med(l,2)]);
  if (F[2][0]-F[2][1] < 15 || F[3][1]-F[3][0] < 5 || F[1][1]-F[0][1] < 25) return { wert: 0, farben: F };
  let ok = 0; for (const p of alle) { let bi=0,bd=1e9; F.forEach((f,i)=>{const d=(f[0]-p[0])**2+(f[1]-p[1])**2+(f[2]-p[2])**2; if(d<bd){bd=d;bi=i;}}); ok += bi===p[3]; }
  return { wert: ok/STICH.length, farben: F };
}
// Kantenpunkte: [x, y, nx, ny] in mm; Normale zeigt nach außen bzw. im Uhrzeigersinn
const KANTEN = (() => { const a = [];
  for (const [r, q] of [[R.dAussen,5],[R.dInnen,5],[R.tAussen,4],[R.tInnen,4],[R.single,1]]) for (let s=0;s<20;s++) for (let i=0;i<q;i++) { const w=(s*18-9+18*(i+1)/(q+1))*Math.PI/180; a.push([r*Math.sin(w),-r*Math.cos(w),Math.sin(w),-Math.cos(w)]); }
  for (let s=0;s<20;s++) for (const r of [28,40,52,64,76,88,103,115,125,135,145,155,166]) { const w=(s*18-9)*Math.PI/180; a.push([r*Math.sin(w),-r*Math.cos(w),Math.cos(w),Math.sin(w)]); }
  return a; })();
function anpassen(b, kal, weiten) {
  let p = [...kal.H.slice(0,8).map((v,i)=>v/kal.H[8]), kal.k];
  const skala = [1/170,1/170,1,1/170,1/170,1,1/170/kal.w,1/170/kal.w,.01], o=[0,0,0];
  const mk = q => ({ H: [...q.slice(0,8),1], k: q[8], w: kal.w, h: kal.h }); let rms = 99, zahl = 0;
  for (const weit of weiten) {
    const K = mk(p), g = guete(b, K); if (!g.farben) return null; const res = [];
    for (const [x,y,nx,ny] of KANTEN) {
      const [u,v]=zumBild(K,x,y), [u2,v2]=zumBild(K,x+nx,y+ny); let dx=u2-u, dy=v2-v; const mm=Math.hypot(dx,dy); dx/=mm; dy/=mm;
      const fi=g.farben[farbklasse(x-nx*3,y-ny*3)], fa=g.farben[farbklasse(x+nx*3,y+ny*3)], c=[fa[0]-fi[0],fa[1]-fi[1],fa[2]-fi[2]], cl=Math.hypot(...c); if (cl<20) continue;
      const N=Math.ceil(weit+4*mm+2), prof=[]; let gut=true;
      for (let t=-N;t<=N;t++) { if(!probe(b,u+dx*t,v+dy*t,o)){gut=false;break;} prof.push(Math.max(-.3,Math.min(1.3,((o[0]-fi[0])*c[0]+(o[1]-fi[1])*c[1]+(o[2]-fi[2])*c[2])/(cl*cl)))); }
      if (!gut) continue;
      // Stufenfilter mit Lücke für den Draht
      const l0=Math.max(1,Math.round(.8*mm)), l1=Math.max(l0+1,Math.round(3.2*mm)), W=Math.floor(weit), ant=[]; let bi=0;
      for (let t=-W;t<=W;t++) { let s=0; for (let q=l0;q<=l1;q++) s+=(prof[N+t+q]??0)-(prof[N+t-q]??0); ant.push(s/(l1-l0+1)); if (ant.at(-1)>ant[bi]) bi=ant.length-1; }
      if (ant[bi]<.45||bi===0||bi===ant.length-1) continue;
      const e=ant[bi-1]-2*ant[bi]+ant[bi+1], t=bi-W+(e<0?.5*(ant[bi-1]-ant[bi+1])/e:0);
      res.push({x,y,u,v,dx,dy,t});
    }
    zahl = res.length; if (zahl < 60) return null;
    const med = res.map(r=>Math.abs(r.t)).sort((a,c)=>a-c)[zahl>>1], sig=Math.max(.35,1.5*med)*2.5;
    const A=Array.from({length:9},()=>new Array(9).fill(0)), B=new Array(9).fill(0), KK=skala.map((s,i)=>{const q=[...p];q[i]+=s*.5;return mk(q);});
    let sw=0, se=0;
    for (const r of res) { const c=r.t/sig; if(Math.abs(c)>=1) continue; const w=(1-c*c)**2; sw+=w; se+=w*r.t*r.t;
      const J=KK.map(k=>{const [u,v]=zumBild(k,r.x,r.y);return ((u-r.u)*r.dx+(v-r.v)*r.dy)/.5;});
      for(let i=0;i<9;i++){B[i]+=w*J[i]*r.t;for(let j=0;j<9;j++)A[i][j]+=w*J[i]*J[j];} }
    for (let i=0;i<9;i++) A[i][i]*=1.0001; A[8][8]+=.02; // Verzeichnung nur, wenn die Daten sie stützen
    B[8] -= .02*p[8]/skala[8];
    const d=loese(A,B); if(!d) return null; p=p.map((v,i)=>v+d[i]*skala[i]); p[8]=Math.max(-.25,Math.min(.25,p[8])); rms=Math.sqrt(se/sw);
  }
  const K = mk(p); K.rms = rms; K.kanten = zahl/KANTEN.length; K.guete = guete(b,K).wert; return K;
}
const WEITEN = [14,12,10,8,6,5,4,3,3,3];
export const gueltig = K => !!K && K.guete > .72 && K.kanten > .4 && K.rms < 2.5;
export function nachjustieren(b, kal, grob = false) { const K = anpassen(b, kal, grob ? WEITEN : [6,4,3,3]); return gueltig(K) ? K : null; }

/** Diese eine Scheibe ausmessen: Wo liegen Ringe und Trenndrähte wirklich? Ergebnis in kal.fein (Abweichungen in mm vom Normmaß) */
export function vermesse(b, kal) {
  const F = guete(b, kal).farben; if (!F) return null; const o=[0,0,0];
  const kante=(x,y,nx,ny)=>{ const a=F[farbklasse(x-nx*3,y-ny*3)], c=F[farbklasse(x+nx*3,y+ny*3)], d=[c[0]-a[0],c[1]-a[1],c[2]-a[2]], l=Math.hypot(...d); if (l<40) return null;
    const P=[]; for (let t=-6;t<=6;t+=.25) { const [u,v]=zumBild(kal,x+nx*t,y+ny*t); if (!probe(b,u,v,o)) return null; P.push(Math.max(-.3,Math.min(1.3,((o[0]-a[0])*d[0]+(o[1]-a[1])*d[1]+(o[2]-a[2])*d[2])/(l*l)))); }
    let bs=-9,bt=0; for (let i=12;i<=36;i++) { let s=0; for (let q=3;q<=11;q+=2) s+=P[i+q]-P[i-q]; s=s/5-.004*Math.abs(i-24); if (s>bs) { bs=s; bt=(i-24)*.25; } } return bs>.55&&Math.abs(bt)<2.9?bt:null; };
  const ringe=[R.tInnen,R.tAussen,R.dInnen,R.dAussen].map(r=>{ const L=[]; for (let i=0;i<160;i++) { const w=(i*2.25+1.1)*Math.PI/180, x=Math.sin(w), y=-Math.cos(w), t=kante(r*x,r*y,x,y); if (t!==null) L.push([t,x,y]); }
    if (L.length<45) return [0,0,0]; let q=[0,0,0]; for (let n=0;n<8;n++) { const A=[0,0,0].map(()=>[0,0,0]), B=[0,0,0]; for (const [t,x,y] of L) { const f=[1,x,y], e=t-q[0]-q[1]*x-q[2]*y, g=1/Math.max(.3,Math.abs(e)); for (let i=0;i<3;i++) { B[i]+=g*f[i]*t; for (let j=0;j<3;j++) A[i][j]+=g*f[i]*f[j]; } } for (let i=0;i<3;i++) A[i][i]+=i?2:.5; q=loese(A,B)||q; } return q; });
  const draehte=Array.from({length:20},(_,s)=>{ const w=(s*18-9)*Math.PI/180, x=Math.sin(w), y=-Math.cos(w), L=[]; for (let r=45;r<158;r+=2.5) { if (Math.abs(r-103)<8) continue; const t=kante(r*x,r*y,-y,x); if (t!==null) L.push(t); } if (L.length<14) return 0; L.sort((a,c)=>a-c); return L[L.length>>1]; });
  // Helle Drähte lassen helle Felder breiter wirken: diesen gleichmäßigen Anteil abziehen; Unglaubwürdiges weglassen
  const da=draehte.map((v,i)=>Math.abs(v)<1.95?v*(i%2?-1:1):null).filter(v=>v), hell=da.length?da.reduce((s,v)=>s+v,0)/20:0;
  return { ringe, draehte: draehte.map((v,i)=>v&&Math.abs(v)<1.95?v-hell*(i%2?-1:1):0) };
}
/** Gemessene Stelle auf das Normmaß umrechnen, damit Felder und Anzeige zur echten Scheibe passen */
export function richte(kal, x, y) {
  const f=kal.fein; if (!f) return [x,y]; const r=Math.hypot(x,y); if (r<R.single) return [x,y]; const sx=x/r, sy=y/r;
  const ist=[R.single], soll=[R.single,R.tInnen,R.tAussen,R.dInnen,R.dAussen]; for (let i=0;i<4;i++) ist.push(soll[i+1]+f.ringe[i][0]+f.ringe[i][1]*sx+f.ringe[i][2]*sy);
  let n=r-ist[4]+soll[4]; for (let i=0;i<4;i++) if (r<ist[i+1]) { n=soll[i]+(r-ist[i])/(ist[i+1]-ist[i])*(soll[i+1]-soll[i]); break; }
  const g=Math.PI/180, w=(Math.atan2(x,-y)/g+369)%360, lage=k=>k*18+f.draehte[(k+20)%20]/r/g*Math.min(1,r/40); let k=Math.floor(w/18); if (w<lage(k)) k--; else if (w>=lage(k+1)) k++;
  const a=((k+(w-lage(k))/(lage(k+1)-lage(k)))*18-9)*g; return [n*Math.sin(a),-n*Math.cos(a)];
}
export const spur = [];
export function findeScheibe(b) {
  spur.length = 0;
  const k = klein(b, 480); let best = null;
  for (const minF of [14, 40, 70]) { best = suche(b, k, rotgruen(k, minF), best); if (best && best.v > .85) break; }
  spur.push(`best=${best&&best.v.toFixed(2)}`);
  if (!best || best.v<.4) return null;
  const K = anpassen(b, best.K, WEITEN); spur.push(K?`g=${K.guete} ka=${K.kanten} rms=${K.rms}`:'anpassen null'); return gueltig(K) ? K : null;
}
function suche(b, k, m, best) {
  const {w,h} = k;
  // Masken leicht aufblähen, damit Drähte den Ring nicht trennen
  let g = m.map(v=>v?1:0); for (let n=0;n<2;n++){ const q=g.slice(); for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x; if(!g[i]&&(g[i-1]||g[i+1]||g[i-w]||g[i+w]))q[i]=1;} g=q; }
  const lab = new Int32Array(w*h), st = new Int32Array(w*h), teile = [];
  for (let i=0;i<g.length;i++) if (g[i]&&!lab[i]) { let n=0,x0=w,x1=0,y0=h,y1=0,z=0; const id=teile.length+1; st[n++]=i; lab[i]=id;
    while(n){const j=st[--n],x=j%w,y=(j/w)|0; z++; if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y; for(const q of [x>0?j-1:-1,x<w-1?j+1:-1,j-w,j+w]) if(q>=0&&q<g.length&&g[q]&&!lab[q]){lab[q]=id;st[n++]=q;}}
    teile.push({id,z,x0,x1,y0,y1}); }
  const kand = teile.filter(t=>t.x1-t.x0>w*.1&&t.y1-t.y0>h*.15).sort((a,c)=>c.z-a.z).slice(0,4), hyp = [];
  for (const t of kand) {
    const cx=(t.x0+t.x1)/2, cy=(t.y0+t.y1)/2, far=new Map(), RI=180;
    for (let y=t.y0;y<=t.y1;y++) for (let x=t.x0;x<=t.x1;x++) { const i=y*w+x; if(lab[i]!==t.id||!m[i]) continue; const a=Math.floor((Math.atan2(y-cy,x-cx)/Math.PI+1)/2*RI)%RI, r=Math.hypot(x-cx,y-cy), q=far.get(a); if(!q||r>q[2]) far.set(a,[x,y,r]); }
    const E=far.size<RI*.5?null:ellipse([...far.values()]); spur.push(`teil ${t.x0},${t.y0}-${t.x1},${t.y1} far=${far.size} ant=${E&&E.anteil.toFixed(2)}`); if (E && E.anteil>=.45) hyp.push([E,[R.dAussen,R.tAussen]]);
  }
  // Zweiter Weg, unempfindlich gegen bunte Wände: Stellen, an denen Rot direkt an Grün grenzt
  const ueb = []; for (let y=3;y<h-3;y++) for (let x=3;x<w-3;x++) { let r=0,g2=0; for (let j=-3;j<=3;j++) for (let i=-3;i<=3;i++) { const q=m[(y+j)*w+x+i]; if(q===1) r++; else if(q===2) g2++; } if (r>5&&g2>5&&Math.min(r,g2)>.6*Math.max(r,g2)) ueb.push([x,y]); }
  if (ueb.length>=30&&ueb.length<9000) { const E=ellipse(ueb.length>700?ueb.filter((_,i)=>i%Math.ceil(ueb.length/700)===0):ueb,900,.025); spur.push(`ueb ${ueb.length} ${E&&E.anteil.toFixed(2)}`); if(E) hyp.push([E,[166,103]]); }
  for (const [E, radien] of hyp) {
    // Bull: Schwerpunkt der roten/grünen Punkte nahe der Mitte
    const [a,bb,c]=E.M, det=a*c-bb*bb; let sx=0,sy=0,n=0;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) if (m[y*w+x]) { const dx=x-E.x,dy=y-E.y,p=(c*dx-bb*dy)/det,q=(a*dy-bb*dx)/det; if(p*p+q*q<.09){sx+=p;sy+=q;n++;} }
    for (const rr of radien) for (const mitBull of n>4?[true,false]:[false]) {
      const px=mitBull?sx/n:0, py=mitBull?sy/n:0, p2=px*px+py*py, ga=1/Math.sqrt(1-p2), q=p2>1e-9?(ga-1)/p2:0;
      const boost=[1+q*px*px,q*px*py,ga*px,q*px*py,1+q*py*py,ga*py,ga*px,ga*py,ga], f=k.f, A=[a*f,bb*f,(E.x+.5)*f-.5,bb*f,c*f,(E.y+.5)*f-.5,0,0,1], H0=mal(mal(A,boost),[1/rr,0,0,0,1/rr,0,0,0,1]), K0={H:H0,k:0,w:b.w,h:b.h};
      // Drehlage aus dem Rot-Grün-Wechsel (36°-Periode)
      let co=0,si=0; const o=[0,0,0]; for(let i=0;i<720;i++){const W=i/2*Math.PI/180;for(const r of rr>110?[166,103]:[103]){const [u,v]=zumBild(K0,r*Math.sin(W),-r*Math.cos(W));if(!probe(b,u,v,o))continue;const s=(o[0]-o[1])/(o[0]+o[1]+20);co+=s*Math.cos(10*W);si+=s*Math.sin(10*W);}}
      const ph=Math.atan2(si,co)/10; let bd=9, wahl=0; const mi=zumBild(K0,0,0);
      for(let i=0;i<10;i++){const W=ph+i*Math.PI/5,[u,v]=zumBild(K0,60*Math.sin(W),-60*Math.cos(W)),ab=Math.abs(Math.atan2(u-mi[0],-(v-mi[1])));if(ab<bd){bd=ab;wahl=W;}}
      const K=drehe(K0,wahl), v=guete(b,K).wert; if(!best||v>best.v) best={v,K};
    }
  }
  return best;
}
export function drehe(kal, W) { const c=Math.cos(W), s=Math.sin(W); return { ...kal, Hi: undefined, H: mal(kal.H,[c,-s,0,s,c,0,0,0,1]) }; }
/** Aus vier Bildpunkten: äußerer Double-Draht bei 20|1, 6|10, 3|19 … (Ecken aus eckpunkte()) */
export function eckpunkte() { return [[20,1],[6,10],[3,17],[11,14]].map((_, i) => { const W=[9,99,189,279][i]*Math.PI/180; return [170*Math.sin(W),-170*Math.cos(W)]; }); }
export function ausVierPunkten(pkt, w, h) {
  const A=[],B=[]; eckpunkte().forEach(([x,y],i)=>{const [u,v]=pkt[i];A.push([x,y,1,0,0,0,-u*x,-u*y]);B.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);B.push(v);});
  const s=loese(A,B); return s && { H:[...s,1], k:0, w, h };
}
