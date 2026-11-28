// Banc d'essai — jumeau de noyau/banc.py : joue demo/banc/scenarios.json sur le moteur JS.
import * as CV from './cervelet.js';
import * as L from './langage.js';
import * as N from './neocortex.js';
import * as O from './orchestrateur.js';
import * as P from './prefrontal.js';
import * as T from './thalamus.js';

export function lire(chemin, objet) {
  let x = objet;
  for (const m of chemin.split('.')) {
    if (Array.isArray(x)) {
      if (/^-?\d+$/.test(m)) { const i = Number(m); x = i < 0 ? x[x.length + i] : x[i]; if (x === undefined) return null; }
      else { if (x.some((e) => !e || typeof e !== 'object' || !(m in e))) return null; x = x.map((e) => e[m]); }
    } else if (x && typeof x === 'object') x = x[m] ?? null;
    else return null;
  }
  return x ?? null;
}

const egalProfond = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const contient = (v, x) => (typeof v === 'string' ? v.includes(x) : v.some((e) => egalProfond(e, x)));

export function verifier(a, res) {
  const v = lire(a.chemin, res);
  if ('egal' in a) return [egalProfond(v, a.egal), v];
  if ('dans' in a) return [a.dans.some((x) => egalProfond(x, v)), v];
  if ('min' in a) return [v !== null && v >= a.min, v];
  if ('max' in a) return [v !== null && v <= a.max, v];
  if ('contient' in a) return [v !== null && contient(v, a.contient), v];
  if ('pas_contient' in a) return [v !== null && !contient(v, a.pas_contient), v];
  if ('longueur' in a) return [v !== null && v.length === a.longueur, v];
  throw new Error('Attente inconnue');
}

function vue(evs, bilan, etat, resultat = null) {
  return { evenements: evs, bilan, etat, resultat, parole: evs.filter((e) => e.type === 'parole').map((e) => e.donnees.texte).join(' '),
    types: evs.map((e) => e.type), trace: evs.find((e) => e.type === 'trace')?.donnees ?? null,
    propositions: evs.filter((e) => e.type === 'proposition').map((e) => e.donnees) };
}

export function jouer(scenario, notes, aujourdHui) {
  const m = new L.FauxModele();
  const r = { ...(scenario.reglages || {}) };
  let etat = O.etatInitial(notes, undefined, r);
  const echecs = [];
  scenario.etapes.forEach((pas, k) => {
    let evs = [], bilan = null, res = null;
    switch (pas.faire) {
      case 'reglages': Object.assign(r, pas.valeurs); break;
      case 'budget': etat = { ...etat, budget: { api_eur: pas.api_eur ?? 0.0, abonnement: pas.abonnement ?? 0.0 } }; break;
      case 'demander': [etat, evs, bilan] = O.traiter(etat, pas.demande, pas.projet, m, aujourdHui, r, pas.options); break;
      case 'dormir': [etat, evs, bilan] = O.dormir(etat, m, pas.date ?? aujourdHui, r); break;
      case 'decider': {
        const props = etat.propositions.filter((p) => p.statut === 'en attente');
        [etat, evs] = O.decider(etat, props[props.length - 1].id, pas.garder, pas.raison ?? ''); break;
      }
      case 'thalamus': res = T.verdict(pas.element, notes.filter((n) => n.projet === pas.element.projet), m, r); break;
      case 'garde': res = P.garde(pas.action, r, pas.quota_restant ?? null); break;
      case 'nuits': {
        const syn = etat.synapses.map((s) => ({ ...s, epinglee: (pas.epingler || []).includes(s.id) }));
        const servies = Object.fromEntries(Object.entries(pas.servies || {}).map(([a, b]) => [Number(a), b]));
        const [s2, hist] = N.simulerNuits(syn, pas.nombre, servies, {}, r);
        res = { synapses: s2, historique: hist, dernier: hist[hist.length - 1] }; break;
      }
      case 'cervelet': res = CV.routines(pas.historique, [], r); break;
      case 'etancheite': {
        const proj = new Map(notes.map((n) => [n.id, n.projet]));
        res = { entre_projets: N.synapsesEntreProjets(notes, etat.synapses),
          projets_retenus: [...new Set((etat._derniere_trace?.retenues || []).map((x) => proj.get(x.id)))].sort() }; break;
      }
      default: throw new Error(`Étape inconnue : ${pas.faire}`);
    }
    const trace = evs.find((e) => e.type === 'trace');
    if (trace) etat = { ...etat, _derniere_trace: trace.donnees };
    const v = vue(evs, bilan, etat, res);
    for (const a of pas.attendre || []) {
      const [ok, valeur] = verifier(a, v);
      if (!ok) echecs.push({ etape: k + 1, attente: a, obtenu: valeur });
    }
  });
  return echecs;
}

export const jouerTout = (banc) => Object.fromEntries(banc.scenarios.map((s) => [s.id, jouer(s, banc.notes, banc.aujourd_hui)]));
