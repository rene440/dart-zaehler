// Gemeinsame Darstellung für Handy und Fernseher
import { ZAHLEN, R, feld } from './scheibe.js';
import { rechne, MODI, CRICKET, vonId } from './spiel.js';
import { dichte } from './statistik.js';
export const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const farbe = f => /^#[0-9a-f]{6}$/i.test(f) ? f : '#e0b84c';
export const komma = (n, s = 1) => n.toFixed(s).replace('.', ',');
const z2 = n => Math.round(n * 100) / 100, pol = (r, w) => { const a = w * Math.PI / 180; return `${z2(r * Math.sin(a))} ${z2(-r * Math.cos(a))}`; };
const stueck = (ri, ra, a, b) => `M${pol(ra, a)}A${ra} ${ra} 0 0 1 ${pol(ra, b)}L${pol(ri, b)}A${ri} ${ri} 0 0 0 ${pol(ri, a)}Z`;
const GRUND = (() => { let s = '<circle r="225" fill="#100f0d"/>';
  ZAHLEN.forEach((n, i) => { const a = i * 18 - 9, b = a + 18, g = i % 2 === 0, sf = g ? '#1b1916' : '#e6d5a9', rf = g ? '#c9332b' : '#128253';
    s += `<path d="${stueck(R.single, R.tInnen, a, b)}${stueck(R.tAussen, R.dInnen, a, b)}" fill="${sf}"/><path d="${stueck(R.tInnen, R.tAussen, a, b)}${stueck(R.dInnen, R.dAussen, a, b)}" fill="${rf}"/>`; const [x, y] = pol(195, i * 18).split(' ');
    s += `<text x="${x}" y="${y}">${n}</text>`; });
  s += `<circle r="${R.single}" fill="#128253"/><circle r="${R.bull}" fill="#c9332b"/><g fill="none" stroke="#b9b3a4" stroke-width=".9">`; for (const r of [R.bull, R.single, R.tInnen, R.tAussen, R.dInnen, R.dAussen]) s += `<circle r="${r}"/>`; for (let i = 0; i < 20; i++) s += `<path d="M${pol(R.single, i * 18 - 9)}L${pol(R.dAussen, i * 18 - 9)}"/>`; return s + '</g>'; })();
/** Scheibe als SVG. treffer: [{x,y,farbe,name,neu,alt}] */
export function brett(treffer = [], extra = '') {
  const t = treffer.filter(t => Number.isFinite(t?.x) && Number.isFinite(t?.y)).map((t, i) => `<g class="treffer${t.neu ? ' neu' : ''}${t.alt ? ' alt' : ''}" transform="translate(${z2(t.x)} ${z2(t.y)})"><circle class="hof" r="9"/><circle r="5.5" fill="${farbe(t.farbe)}"/><text y="2.7">${t.nr ?? i + 1}</text></g>`).join('');
  return `<svg class="brett" viewBox="-226 -226 452 452" role="img" aria-label="Dartscheibe mit Treffern">${GRUND}${extra}${t}</svg>`;
}
export function heatBild(orte) { // eine Farbe, hell = viele Treffer
  const D = dichte(orte), c = document.createElement('canvas'); c.width = c.height = D.n; const g = c.getContext('2d'), I = g.createImageData(D.n, D.n);
  for (let i = 0; i < D.d.length; i++) { const v = D.max ? D.d[i] / D.max : 0; I.data.set([90 + 165 * v, 190 + 60 * v, 255, 235 * Math.min(1, v * 9) * (.35 + .65 * Math.sqrt(v))], i * 4); }
  g.putImageData(I, 0, 0); return `<image href="${c.toDataURL()}" x="${-D.halb}" y="${-D.halb}" width="${2 * D.halb}" height="${2 * D.halb}"/>`;
}
/** Aus Einstellungen + Würfen alles, was angezeigt wird. halten = letzte Aufnahme noch zeigen (Pfeile stecken noch) */
export function ansicht(cfg, wuerfe, halten = false) {
  const st = rechne(cfg, wuerfe), letzte = st.aufnahmen.at(-1), zeigeAlt = letzte && !st.aufnahme.length && (halten || st.fertig), A = zeigeAlt ? letzte : { spieler: st.dran, wuerfe: st.aufnahme, punkte: st.aufnahme.reduce((t, w) => t + w.zaehlt, 0) };
  return { modus: cfg.modus, titel: cfg.modus === 'x01' ? String(cfg.start) : MODI[cfg.modus].name, legs: cfg.legs || 1, leg: st.leg, dran: zeigeAlt && !st.fertig ? letzte.spieler : st.dran, naechster: st.dran, fertig: st.fertig, sieger: st.sieger, gleichstand: !!st.gleichstand, meldung: st.meldung && { ...st.meldung, feld: undefined }, finish: st.finish || null, zielText: st.zielText || '', zusatz: st.zusatz || null, vorbei: !!st.vorbei, halten: !!zeigeAlt,
    spieler: st.spieler.map(s => ({ id: s.id, name: s.name, farbe: s.farbe, legs: s.legs, rest: s.rest, punkte: s.punkte, ziel: s.ziel, marken: s.marken, runde: s.runde, raus: s.raus, leben: s.leben, killer: s.killer, zahl: s.zahl, schnitt: s.schnitt, pfeile: s.pfeile })),
    aufnahme: { spieler: A.spieler, punkte: A.punkte, bust: !!A.bust, wuerfe: A.wuerfe.map(w => ({ f: w.f, name: w.feld.name, index: w.index, x: w.x, y: w.y, unsicher: !!w.unsicher && !w.korrigiert, alt: w.alt, ersatz: !!w.ersatz })) },
    zuletzt: st.aufnahmen.filter(a => a.spieler === (zeigeAlt ? letzte.spieler : st.dran)).slice(-4).map(a => a.punkte) };
}
const stand = (v, s) => v.modus === 'x01' ? s.rest : v.modus === 'uhr' ? (s.ziel > 21 ? '✓' : s.ziel > 20 ? 'Bull' : s.ziel) : v.modus === 'killer' ? 'D' + s.zahl : s.punkte;
export function tafel(v) {
  if (v.modus === 'cricket') { const m = n => ['', '╱', '╳', '⨂'][n] || '';
    return `<table class="cricket"><thead><tr><th></th>${v.spieler.map((s, i) => `<th class="${i === v.dran && !v.fertig ? 'dran' : ''}" style="--f:${farbe(s.farbe)}"><span>${h(s.name)}</span><b>${s.punkte}</b></th>`).join('')}</tr></thead><tbody>${CRICKET.map(k => `<tr class="${v.spieler.every(s => s.marken[k] > 2) ? 'zu' : ''}"><th>${k === 25 ? 'Bull' : k}</th>${v.spieler.map(s => `<td aria-label="${s.marken[k]} Treffer">${m(s.marken[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }
  return `<ol class="tafel n${Math.min(v.spieler.length, 9)}">${v.spieler.map((s, i) => `<li class="${i === v.dran && !v.fertig ? 'dran' : ''}${v.sieger === i ? ' sieg' : ''}${s.raus ? ' raus' : ''}" style="--f:${farbe(s.farbe)}"><span class="name">${h(s.name)}</span>${v.legs > 1 ? `<span class="legs" aria-label="Legs">${'●'.repeat(s.legs)}${'○'.repeat(Math.max(0, v.legs - s.legs))}</span>` : ''}<strong>${stand(v, s)}</strong><span class="schnitt">${s.raus ? 'raus' : v.modus === 'killer' ? `<span aria-label="${s.leben} Leben">${'♥'.repeat(s.leben)}</span>${s.killer ? ' Killer' : ''}` : v.modus === 'x01' || v.modus === 'punkte' || v.modus === 'training' ? `Ø ${komma(s.schnitt)}` : ''}</span></li>`).join('')}</ol>`;
}
export function wurfleiste(v, bedienbar) {
  const A = v.aufnahme, f = farbe(v.spieler[A.spieler]?.farbe);
  return `<div class="wuerfe" style="--f:${f}">${[0, 1, 2].map(i => { const w = A.wuerfe[i], t = bedienbar && w && w.index >= 0; return `<${t ? 'button' : 'div'} class="wurf${w ? ' da' : ''}${w?.unsicher ? ' unsicher' : ''} ${w ? 'r' + (vonId(w.f).ring) : ''}" ${t ? `data-tat="korrektur" data-i="${w.index}"` : ''}><small>${i + 1}</small><b>${w ? h(w.name) : ''}</b>${w?.unsicher ? '<em>prüfen</em>' : ''}</${t ? 'button' : 'div'}>`; }).join('')}<div class="summe"><small>${A.bust ? 'Überworfen' : 'Aufnahme'}</small><b>${A.bust ? '–' : A.punkte}</b></div></div>`;
}
export const treffer = v => v.aufnahme.wuerfe.map((w, i, a) => ({ x: w.x, y: w.y, farbe: v.spieler[v.aufnahme.spieler]?.farbe, nr: i + 1, neu: i === a.length - 1 }));
export function meldung(v) {
  const n = i => h(v.spieler[i]?.name ?? '');
  if (v.fertig && v.vorbei) return 'Punkte aufgebraucht, Spiel vorbei';
  if (v.fertig) return (v.zusatz === 'Shanghai!' ? 'Shanghai! ' : '') + (v.gleichstand ? 'Unentschieden' : `${n(v.sieger)} gewinnt`);
  if (v.halten) return v.meldung?.art === 'bust' ? 'Überworfen – Pfeile ziehen' : v.meldung?.art === 'leg' ? `Leg für ${n(v.meldung.spieler)} – Pfeile ziehen` : `${v.zusatz ? h(v.zusatz) + '. ' : ''}Pfeile ziehen – danach ${n(v.naechster ?? v.dran)}`;
  if (v.finish) return `<span class="finish">Finish: ${v.finish.map(x => `<b>${h(x)}</b>`).join(' ')}</span>`;
  return `${v.zusatz && !v.aufnahme.wuerfe.length ? h(v.zusatz) + '. ' : ''}${n(v.dran)} wirft ${h(v.zielText)}`.trim();
}
/** Punkt im SVG -> mm auf der Scheibe */
export function ort(svg, e) { const r = svg.getBoundingClientRect(), s = 452 / Math.min(r.width, r.height), x = (e.clientX - r.left - r.width / 2) * s, y = (e.clientY - r.top - r.height / 2) * s; return { x: z2(x), y: z2(y), feld: feld(x, y) }; }
