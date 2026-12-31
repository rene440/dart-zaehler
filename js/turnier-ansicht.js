import { ergebnis, rundenName, tabelle, gewinner } from './turnier.js';
import { praefix, MIT_SERVER } from './netz.js';
import { h } from './ansicht.js';
/** Plan + gemeldete Ergebnisse = aktueller Stand; jedes Gerät rechnet ihn selbst aus */
export function turnierStand(d) { if (!d.turnier) return null; const t = structuredClone(d.turnier), e = praefix(d, `erg/${t.id}/`), m = new Map(e); for (const s of [...t.spiele].sort((a, b) => a.runde - b.runde)) { const r = m.get(s.id); if (r) ergebnis(t, s.id, r.sieger, r.legsA, r.legsB); } t.belegt = Object.fromEntries(praefix(d, `belegt/${t.id}/`)); return t; }
const nm = (t, id) => h(t.spieler.find(s => s.id === id)?.name ?? '–');
export function planHtml(t, mehrere = MIT_SERVER) {
  const max = Math.max(...t.spiele.map(m => m.runde)); let s = '<div class="plan">';
  for (let r = 1; r <= max; r++) s += `<section><h3>${rundenName(t, r)}</h3><div class="paare">${t.spiele.filter(m => m.runde === r).map(m => { const b = m.status === 'offen' && t.belegt?.[m.id], z = (id, l) => `<div class="${m.sieger === id && id ? 's' : m.sieger ? 'v' : ''}"><span>${m.status === 'freilos' && !id ? 'Freilos' : nm(t, id)}</span><span>${m.status === 'fertig' ? l : ''}</span></div>`; return `<div class="paar${b ? ' live' : ''}">${z(m.a, m.legsA)}${z(m.b, m.legsB)}${b ? `<small>${mehrere ? `läuft: ${h(b.brett)}` : 'läuft gerade'}</small>` : ''}</div>`; }).join('')}</div></section>`;
  return s + '</div>';
}
export function tabelleHtml(t) { return `<table class="tabelle"><thead><tr><th>Spieler</th><th>Spiele</th><th>Siege</th><th>Legs</th></tr></thead><tbody>${tabelle(t).map(s => `<tr><td>${h(s.name)}</td><td>${s.spiele}</td><td>${s.siege}</td><td>${s.legs}:${s.gegen}</td></tr>`).join('')}</tbody></table>`; }
export const siegerName = t => { const g = gewinner(t); return g ? nm(t, g) : null; };
