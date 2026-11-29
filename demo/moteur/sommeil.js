// Sommeil et bus iCloud — jumeau de noyau/regions/sommeil.py.
import { jourNum, isoJour } from './planif.js';

export const TYPES = ['coucher', 'reveil', 'sortie_sommeil'];
export const SOMMEIL = { jours_historique: 14, fin_reve_max: '05:45', marge_reveil_min: 15, reveil_pc_avant_min: 5, coucher_defaut: '23:00', reveil_defaut: '07:00' };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const R = (s) => ({ ...SOMMEIL, ...(s || {}) });
const p2 = (n) => String(n).padStart(2, '0');
const minutes = (h) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
const hhmm = (m) => { m = ((m % 1440) + 1440) % 1440; return `${p2(Math.floor(m / 60))}:${p2(m % 60)}`; };
const mediane = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const tries = (m) => m.filter(Boolean).sort((a, b) => cmp(a.quand, b.quand));

export function lireMarqueur(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d) || !TYPES.includes(d.type) || typeof d.quand !== 'string' || d.quand.length < 16) return null;
  return { type: d.type, quand: d.quand.slice(0, 16) };
}
export function enSommeil(marqueurs) { const m = tries(marqueurs); return m.length > 0 && m[m.length - 1].type === 'coucher'; }

export function habitudes(marqueurs, r) {
  r = R(r);
  const m = tries(marqueurs);
  const couchers = m.filter((x) => x.type === 'coucher').map((x) => minutes(x.quand.slice(11, 16))).slice(-r.jours_historique);
  const reveils = m.filter((x) => x.type === 'reveil' || x.type === 'sortie_sommeil').map((x) => minutes(x.quand.slice(11, 16))).slice(-r.jours_historique);
  const c = mediane(couchers.map((x) => (x >= 720 ? x : x + 1440)));
  return { coucher: c !== null ? hhmm(c) : r.coucher_defaut, reveil: reveils.length ? hhmm(mediane(reveils)) : r.reveil_defaut };
}

export function fenetreReve(marqueurs, r) {
  r = R(r);
  const h = habitudes(marqueurs, r), c = minutes(h.coucher);
  const debut = c >= 720 ? 0 : c + 30;
  const fin = Math.min(minutes(r.fin_reve_max), minutes(h.reveil) - r.marge_reveil_min);
  return { debut: hhmm(debut), fin: hhmm(Math.max(debut + 30, fin)), reveil_pc: hhmm(debut - r.reveil_pc_avant_min), coucher_habituel: h.coucher, reveil_habituel: h.reveil };
}

export function creneauxSommeil(marqueurs, jours, r) {
  const h = habitudes(marqueurs, r);
  return jours.map((j) => {
    const n = jourNum(j), c = minutes(h.coucher);
    return [`${isoJour(c >= 720 ? n : n + 1)}T${h.coucher}`, `${isoJour(n + 1)}T${h.reveil}`];
  });
}
export const notifierMaintenant = (niveau, marqueurs) => !enSommeil(marqueurs);
