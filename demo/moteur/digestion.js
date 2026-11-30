// Digestion du contexte — jumeau de noyau/regions/digestion.py (mêmes étapes, mêmes nombres).
import * as A from './amygdale.js';
import * as L from './langage.js';
import * as N from './neocortex.js';
import { fnv1a, joursEntre, max, q, reglages, trier } from './commun.js';

const MOTS_PUB = new Set(['promo', 'promotion', 'gagnez', 'offre', 'exclusive', 'desabonner', 'newsletter', 'soldes', 'cliquez'].map(L.racineMot));
const MOTS_SENSIBLES = ['sante', 'medecin', 'maladie', 'ordonnance', 'mot de passe', 'iban', 'salaire', 'diagnostic'];
const POLITESSES = ['bonjour', 'merci', "d'accord", 'avec plaisir', 'tres bien', 'bonne idee', 'salut'];
const NOMBRE = /\d+(?:[.,]\d+)?/g;
const PONCTUATION = ',.;:!?«»()"\'';
export const BASE_ID = 100000;
const debut = (s, n) => [...s].slice(0, n).join('');
const plusRecent = (a, b) => a.date > b.date || (a.date === b.date && a.id >= b.id);

export function phrases(texte) {
  const res = []; let cour = '';
  const c = [...texte];
  c.forEach((x, i) => {
    cour += x;
    if ('.!?'.includes(x) && (i + 1 === c.length || c[i + 1] === ' ')) { if (cour.trim()) res.push(cour.trim()); cour = ''; }
  });
  if (cour.trim()) res.push(cour.trim());
  return res;
}
export const nombres = (t) => [...new Set(t.match(NOMBRE) || [])].sort();
const nettoyer = (m) => { let a = 0, b = m.length; while (a < b && PONCTUATION.includes(m[a])) a++; while (b > a && PONCTUATION.includes(m[b - 1])) b--; return m.slice(a, b); };
const majuscule = (c) => c !== c.toLowerCase() && c === c.toUpperCase();

export function entites(phrase) {
  const vus = new Set(), res = [];
  phrase.split(/\s+/).filter(Boolean).forEach((brut, k) => {
    const m = nettoyer(brut);
    if (k > 0 && m && majuscule(m[0]) && [...m].length > 1 && !vus.has(m)) { vus.add(m); res.push(m); }
  });
  for (const n of phrase.match(NOMBRE) || []) if (!vus.has(n)) { vus.add(n); res.push(n); }
  return res;
}
export function nature(phrase) {
  const n = L.normaliser(phrase);
  if (['il faut', 'a faire', 'penser a', 'pense a', "n'oublie"].some((x) => n.startsWith(x)) || n.includes(' il faut ')) return 'tache';
  if (n.includes("d'abord") && (n.includes('ensuite') || n.includes('enfin'))) return 'procedure';
  if (['on a decide', 'decision', 'finalement', 'on garde', 'choisi'].some((x) => n.includes(x))) return 'decision';
  if (['on pourrait', 'idee', 'et si '].some((x) => n.includes(x))) return 'idee';
  return 'fait';
}
export function typeMemoire(phrase, nat) {
  const n = L.normaliser(phrase);
  if (nat === 'procedure' || nat === 'tache') return 'procedurale';
  if (['hier', 'aujourd', 'ce matin', 'la semaine derniere', 'reunion', 'ce soir'].some((x) => n.includes(x))) return 'episodique';
  return 'semantique';
}
export const estSensible = (t) => { const n = L.normaliser(t); return MOTS_SENSIBLES.some((m) => n.includes(m)); };
export const texteConv = (c) => c.messages.map((m) => `${m.qui === 'kayd' ? 'Kayd' : 'IA'} : ${m.texte}`).join('\n');

export function porte(convs, modele, r) {
  r = reglages(r);
  const gardees = [], verdicts = [], empreintes = new Map(), vecsGardes = [];
  for (const c of convs) {
    const texte = texteConv(c), sensible = estSensible(texte);
    const v = { id: c.id, projet: c.projet, provenance: `${c.source} · ${c.date}`, sensible };
    if (!r.dig_porte) { gardees.push(c); verdicts.push({ ...v, verdict: 'quarantaine', raison: 'porte désactivée : tout entre' }); continue; }
    const e = fnv1a(L.normaliser(texte));
    const pub = [...new Set(L.mots(texte))].filter((m) => MOTS_PUB.has(m)).length;
    const vec = modele.vecteur(texte);
    const proche = max(vecsGardes.filter(([p]) => p === c.projet).map(([, w]) => L.cosinus(vec, w)), 0.0);
    if (pub >= 2) verdicts.push({ ...v, verdict: 'ignorer', raison: 'publicité' });
    else if (empreintes.has(e)) verdicts.push({ ...v, verdict: 'doublon', raison: `doublon exact de ${empreintes.get(e)}` });
    else if (proche >= r.seuil_quasi_doublon) verdicts.push({ ...v, verdict: 'quasi_doublon', raison: `quasi-doublon (sens ${proche.toFixed(2)})` });
    else {
      empreintes.set(e, c.id); vecsGardes.push([c.projet, vec]); gardees.push(c);
      verdicts.push({ ...v, verdict: 'quarantaine', raison: 'import : à valider avant tout effet' });
    }
  }
  return [gardees, verdicts];
}

export function atomiser(convs, r, premierId = BASE_ID) {
  r = reglages(r);
  const notes = []; let k = premierId;
  for (const c of convs) {
    if (!r.dig_atomiser) {
      const texte = texteConv(c);
      notes.push({ id: k, projet: c.projet, titre: c.titre, texte, date: c.date, origine: 'import', importance: null,
        sensible: estSensible(texte), quarantaine: true, echeance: null, liens: [], source: c.id, nature: 'conversation',
        type_memoire: 'episodique', entites: entites(texte) });
      k++; continue;
    }
    for (const m of c.messages) for (const ph of phrases(m.texte)) {
      const n = L.normaliser(ph);
      if (POLITESSES.some((x) => n.startsWith(x)) || L.mots(ph).length < 4) continue;
      const nat = nature(ph);
      notes.push({ id: k, projet: c.projet, titre: debut(ph, 60), texte: ph, date: c.date, origine: 'agent', importance: null,
        sensible: estSensible(ph), quarantaine: true, echeance: null, liens: [], source: c.id, nature: nat,
        type_memoire: typeMemoire(ph, nat), entites: entites(ph) });
      k++;
    }
  }
  return notes;
}

export function associer(atomes, notes, synapses, modele, vecs, r) {
  r = reglages(r);
  const nouvelles = [], contradictions = [];
  let sid = max(synapses.map((s) => s.id), 0);
  if (!r.dig_associer) return [atomes, nouvelles, contradictions];
  const resultat = [], vus = [];
  for (let a of atomes) {
    const cands = notes.filter((n) => n.projet === a.projet).concat(vus.filter((x) => x.projet === a.projet));
    const ent = new Set(a.entites);
    let classes = cands.map((n) => {
      const sim = L.cosinus(vecs[a.id], vecs[n.id]);
      const commun = (n.entites || []).filter((x, i, l) => l.indexOf(x) === i && ent.has(x)).length;
      return { id: n.id, sim, rang: sim + Math.min(0.3, 0.1 * commun), note: n };
    });
    classes = trier(classes, 'rang').filter((x) => x.sim >= r.seuil_voisin).slice(0, 3);
    const surprise = 1.0 - max(classes.map((x) => x.sim), 0.0);
    a = { ...a, surprise, voisines: classes.map((x) => x.id) };
    for (const x of classes) {
      sid++;
      nouvelles.push({ id: sid, a: a.id, b: x.id, poids: r.poids_initial * r.poids_synapse_quarantaine, epinglee: false, archivee: false, projet: a.projet });
      const na = nombres(a.texte), nb = nombres(x.note.texte);
      if (x.sim >= r.seuil_contradiction && na.length && nb.length && na.join('|') !== nb.join('|')) {
        const pr = plusRecent(a, x.note);
        contradictions.push({ nouvelle: pr ? a.id : x.id, ancienne: pr ? x.id : a.id, sim: x.sim,
          raison: `chiffres différents (${na.join(', ')} / ${nb.join(', ')})` });
      }
    }
    resultat.push(a); vus.push(a);
  }
  return [resultat, nouvelles, contradictions];
}

export function consolider(atomes, notes, contradictions, vecs, r, premierId = null) {
  r = reglages(r);
  const archivees = {}, fusions = [], propositions = [], faits = [];
  if (!r.dig_consolider) return [atomes, archivees, fusions, propositions, faits];
  const humaines = new Set(notes.filter((n) => n.origine === 'humain').map((n) => n.id));
  const ordre = atomes.slice().sort((x, y) => (x.date === y.date ? y.id - x.id : (x.date < y.date ? 1 : -1)));
  ordre.forEach((a, i) => {
    if (a.id in archivees) return;
    for (const b of ordre.slice(i + 1)) {
      if (b.id in archivees || b.projet !== a.projet) continue;
      if (L.cosinus(vecs[a.id], vecs[b.id]) >= r.seuil_fusion) { archivees[b.id] = `fusionnée dans ${a.id}`; fusions.push({ garde: a.id, fusionnee: b.id }); }
    }
  });
  for (const c of contradictions) {
    if (humaines.has(c.ancienne)) propositions.push({ type: 'a_verifier', notes: [c.ancienne, c.nouvelle], raison: `note de Kayd peut-être périmée : ${c.raison}` });
    else if (!(c.ancienne in archivees) && !(c.nouvelle in archivees)) archivees[c.ancienne] = `contredite par ${c.nouvelle} (${c.raison})`;
  }
  let k = premierId ?? (max(atomes.map((a) => a.id), BASE_ID) + 1);
  const groupes = new Map();
  for (const a of atomes) {
    if (a.id in archivees || a.type_memoire !== 'episodique') continue;
    for (const e of a.entites) if (!/^\d+(?:[.,]\d+)?$/.test(e)) {
      const cle = JSON.stringify([a.projet, e]);
      if (!groupes.has(cle)) groupes.set(cle, []);
      groupes.get(cle).push(a);
    }
  }
  const cles = [...groupes.keys()].map((x) => JSON.parse(x)).sort((x, y) => (x[0] === y[0] ? (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0) : (x[0] < y[0] ? -1 : 1)));
  const deja = new Set();
  for (const [projet, e] of cles) {
    const membres = groupes.get(JSON.stringify([projet, e]));
    const cle = membres.map((m) => m.id).sort((x, y) => x - y).join(',');
    if (membres.length < 2 || deja.has(cle)) continue;
    deja.add(cle);
    const recent = membres.reduce((m, x) => (plusRecent(x, m) && !(x.date === m.date && x.id === m.id) ? x : m));
    faits.push({ id: k, projet, titre: `Fait : ${e}`, texte: `D'après ${membres.length} échanges : ${recent.texte}`, date: recent.date,
      origine: 'agent', importance: null, sensible: recent.sensible, quarantaine: true, echeance: null, liens: [], source: recent.source,
      nature: 'fait', type_memoire: 'semantique', entites: [e], membres: membres.map((m) => m.id) });
    k++;
  }
  const actifs = atomes.filter((a) => !(a.id in archivees)).concat(faits);
  return [actifs, archivees, fusions, propositions, faits];
}

export function abstraire(atomes, r, premierId = null) {
  r = reglages(r);
  if (!r.dig_abstraire) return [[], []];
  let k = premierId ?? (max(atomes.map((a) => a.id), BASE_ID) + 1);
  const concepts = [], themes = [];
  for (const projet of [...new Set(atomes.map((a) => a.projet))].sort()) {
    const du = atomes.filter((a) => a.projet === projet), compte = new Map();
    for (const a of du) for (const m of [...new Set(L.mots(a.texte))].sort()) {
      if ([...m].length >= 5 && !/^\d+$/.test(m)) { if (!compte.has(m)) compte.set(m, []); compte.get(m).push(a.id); }
    }
    const mots = [...compte.entries()].filter(([, ids]) => ids.length >= r.seuil_concept)
      .sort((x, y) => (y[1].length - x[1].length) || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).slice(0, 5);
    const noms = [];
    for (const [m, ids] of mots) {
      const titres = du.filter((x) => ids.includes(x.id)).map((x) => x.titre).slice(0, 6);
      const date = du.filter((x) => ids.includes(x.id)).map((x) => x.date).reduce((a, b) => (b > a ? b : a));
      concepts.push({ id: k, projet, titre: `Concept : ${m}`, texte: `Regroupe ${ids.length} notes : ` + titres.map((t) => `[[${t}]]`).join(', '),
        date, origine: 'agent', importance: null, sensible: false, quarantaine: true, echeance: null, liens: titres,
        nature: 'concept', type_memoire: 'semantique', entites: [], membres: ids });
      noms.push(`Concept : ${m}`); k++;
    }
    if (noms.length) {
      themes.push({ id: k, projet, titre: `Thème : ${projet}`, texte: 'Concepts du projet : ' + noms.map((t) => `[[${t}]]`).join(', '),
        date: du.map((x) => x.date).reduce((a, b) => (b > a ? b : a)), origine: 'agent', importance: null, sensible: false, quarantaine: true,
        echeance: null, liens: noms, nature: 'theme', type_memoire: 'semantique', entites: [], membres: concepts.filter((c) => c.projet === projet).map((c) => c.id) });
      k++;
    }
  }
  return [concepts, themes];
}

const MOTS_PERISSABLES = ['prix', 'version', 'taux', 'statistique', 'tarif', 'abonnes', 'date'];
export function reconsolider(note, aujourdHui, r) {
  r = reglages(r);
  if (!r.dig_reconsolider || !note.date) return null;
  const age = joursEntre(note.date, aujourdHui), n = L.normaliser(note.titre + ' ' + note.texte);
  if (age >= r.peremption_jours && (nombres(note.texte).length || MOTS_PERISSABLES.some((m) => n.includes(m)))) {
    return { note: note.id, age_jours: age, raison: `rappelée, écrite il y a ${age} jours, contient des données qui vieillissent` };
  }
  return null;
}

export function reflexionJour(notes, synapses, vecs, inactifMinutes, r) {
  r = reglages(r);
  if (!r.dig_reflexion || inactifMinutes < r.reflexion_inactivite) return null;
  const liees = new Set();
  for (const s of synapses) if (!s.archivee) { liees.add(s.a + ',' + s.b); liees.add(s.b + ',' + s.a); }
  let meilleure = null;
  for (const projet of [...new Set(notes.map((n) => n.projet))].sort()) {
    const du = notes.filter((n) => n.projet === projet && !n.quarantaine && !n.sensible).sort((x, y) => x.id - y.id);
    du.forEach((a, i) => {
      const ma = new Set(L.mots(a.titre + ' ' + a.texte));
      for (const b of du.slice(i + 1)) {
        if (liees.has(a.id + ',' + b.id)) continue;
        const sim = L.cosinus(vecs[a.id], vecs[b.id]);
        if (!(sim >= 0.25 && sim <= 0.6)) continue;
        const score = sim + 0.02 * [...new Set(L.mots(b.titre + ' ' + b.texte))].filter((m) => ma.has(m)).length;
        if (meilleure === null || q(score) > q(meilleure.score)) meilleure = { projet, a: a.id, b: b.id, score, idee: `Rapprocher « ${a.titre} » et « ${b.titre} »` };
      }
    });
  }
  if (meilleure === null || meilleure.score < r.seuil_reflexion) return null;
  return meilleure;
}

export function digerer(convs, notes, synapses, modele, r) {
  r = reglages(r);
  const [gardees, verdicts] = porte(convs, modele, r);
  let atomes = atomiser(gardees, r);
  const vecs = N.vecteurs(notes.concat(atomes), modele);
  let nouvelles, contradictions;
  [atomes, nouvelles, contradictions] = associer(atomes, notes, synapses, modele, vecs, r);
  const [actifs, archivees, fusions, propositions, faits] = consolider(atomes, notes, contradictions, vecs, r);
  const [concepts, themes] = abstraire(actifs, r, max(atomes.concat(faits).map((a) => a.id), BASE_ID) + 1);
  const actives = new Set(actifs.map((x) => x.id));
  const syn = nouvelles.filter((s) => actives.has(s.a) && (actives.has(s.b) || s.b < BASE_ID));
  const derivees = actifs.concat(concepts, themes);
  const stats = { conversations: convs.length, gardees: gardees.length,
    doublons: verdicts.filter((v) => v.verdict === 'doublon' || v.verdict === 'quasi_doublon').length,
    ignorees: verdicts.filter((v) => v.verdict === 'ignorer').length, atomes: atomes.length, contradictions: contradictions.length,
    archivees: Object.keys(archivees).length, fusions: fusions.length, faits: faits.length, concepts: concepts.length,
    themes: themes.length, notes: derivees.length, synapses: syn.length };
  return { derivees, synapses: syn, verdicts, contradictions, archivees, propositions, concepts, themes, stats };
}

export function repondre(question, notes, synapses, modele, aujourdHui, vecs, imp, r, k = 3) {
  const t = N.solliciter(notes, question.question, synapses, modele, question.projet, imp, r, vecs);
  return t.retenues.slice(0, k).map((x) => x.id);
}
export function juste(question, ids, parId) {
  for (const i of ids) {
    const t = parId.get(i).texte;
    if (t.includes(question.reponse)) return true;
    if (question.obsolete && t.includes(question.obsolete)) return false;
  }
  return false;
}
export function mesurer(questions, notes, synapses, derivees, nouvelles, modele, aujourdHui, r) {
  r = reglages(r);
  const projets = new Set(questions.map((x) => x.projet));
  const tout = notes.concat(derivees.filter((d) => projets.has(d.projet))), syn = synapses.concat(nouvelles);
  const vecs = N.vecteurs(tout, modele), imp = A.importances(tout, aujourdHui, undefined, r), parId = new Map(tout.map((n) => [n.id, n]));
  const detail = questions.map((x) => juste(x, repondre(x, tout, syn, modele, aujourdHui, vecs, imp, r), parId));
  const justes = detail.filter(Boolean).length;
  return { score: questions.length ? justes / questions.length : 0.0, justes, detail };
}

export const ETAPES = ['dig_porte', 'dig_atomiser', 'dig_associer', 'dig_consolider', 'dig_abstraire'];
export const NOMS_ETAPES = { brut: 'brut (avant)', dig_porte: "+ porte d'entrée", dig_atomiser: '+ atomisation',
  dig_associer: '+ association', dig_consolider: '+ consolidation', dig_abstraire: '+ abstraction' };
export function mesurerEtapes(convs, notes, synapses, questions, modele, aujourdHui, r) {
  r = reglages(r);
  const res = []; let avant = null;
  for (let k = 0; k <= ETAPES.length; k++) {
    const actives = ETAPES.slice(0, k);
    const rr = { ...r, ...Object.fromEntries(ETAPES.map((e) => [e, actives.includes(e) && r[e]])) };
    const d = digerer(convs, notes, synapses, modele, rr);
    const m = mesurer(questions, notes, synapses, d.derivees, d.synapses, modele, aujourdHui, rr);
    const nom = k === 0 ? 'brut' : ETAPES[k - 1];
    const gain = avant === null ? null : m.score - avant;
    res.push({ etape: nom, nom: NOMS_ETAPES[nom], active: k === 0 || r[nom], score: m.score, justes: m.justes, gain,
      inutile: gain !== null && q(gain) <= 0, stats: d.stats });
    avant = m.score;
  }
  return res;
}
