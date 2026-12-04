// Jumeau JS de noyau/entretien.py : création d'un projet par entretien (une question à la fois), proposition déterministe.
import { normaliser } from './outils.js';

export const QUESTIONS = ['but', 'sources', 'widgets', 'assistants', 'rythme'];
const ICONES = [['livre', ['lire', 'lecture', 'livre', 'etud', 'apprend', 'read', 'book', 'learn', 'study']],
  ['coeur', ['sante', 'forme', 'sommeil', 'health', 'fitness', 'sleep']],
  ['graphe', ['argent', 'budget', 'depense', 'chiffre', 'money', 'finance']],
  ['maison', ['maison', 'cuisine', 'jardin', 'recette', 'home', 'garden', 'cooking']],
  ['outil', ['bricol', 'code', 'travail', 'outil', 'work', 'tool']]];
const SOURCES = ['fichier', 'pdf', 'photo', 'scan', 'audio', 'depot', 'document', 'note', 'file', 'recording', 'image'];
const WIDGETS = [['courbe', ['progres', 'courbe', 'evolution', 'progress', 'trend', 'curve']],
  ['cocher', ['a faire', 'liste', 'tache', 'todo', 'task', 'list']],
  ['compteur', ['nombre', 'combien', 'compte', 'count', 'how many']]];
const ASSISTANTS = [['resumeur', ['resum', 'synthes', 'summar'], ['lire_notes', 'resumer']],
  ['questionneur', ['quiz', 'question', 'interroge', 'test me'], ['lire_notes', 'chercher']],
  ['trieur', ['class', 'trie', 'range', 'sort', 'organi'], ['lire_notes', 'lire_depot']]];
const NON = ['non', 'aucun', 'rien', 'pas besoin', 'no', 'none', 'nothing'];
const REMPLISSAGE = ['je voudrais ', 'je veux ', "j'aimerais ", 'j aimerais ', 'un projet pour ', 'un projet de ', 'projet pour ',
  'i want to ', 'i would like to ', "i'd like to ", 'a project to ', 'a project for ', 'pour ', 'to '];
const a = (n, mots) => mots.some((m) => n.includes(m));

export function nomProjet(but) {
  let texte = but.trim().replace(/[.!?]+$/, ''), n = normaliser(texte), change = true;
  while (change) {
    change = false;
    for (const r of REMPLISSAGE) if (n.startsWith(r)) { texte = texte.slice(r.length); n = n.slice(r.length); change = true; }
  }
  const s = texte.split(/\s+/).filter(Boolean).slice(0, 4).join(' ').slice(0, 40).trim();
  return s ? s.slice(0, 1).toUpperCase() + s.slice(1) : '';
}
export function construire(reponses, t, calendrierCible = null) {
  const r = Object.fromEntries(QUESTIONS.map((k) => [k, reponses[k] || '']));
  const nb = normaliser(r.but);
  const icone = (ICONES.find(([, m]) => a(nb, m)) || ['dossier'])[0];
  const prop = { projet: { nom: nomProjet(r.but) || t('entretien.nom_defaut'), icone, couleur: '#4cc9ff', ecriture: false },
    widgets: [], assistants: [], traitements: [], regles: [] };
  const nw = normaliser(r.widgets);
  if (!a(nw, NON)) {
    for (const [typ, m] of WIDGETS) if (a(nw, m)) prop.widgets.push({ titre: t(`entretien.widget.${typ}`), type: typ, source: 'manuel' });
    if (!prop.widgets.length) prop.widgets.push({ titre: t('entretien.widget.nombre'), type: 'nombre', source: 'manuel' });
  }
  const na = normaliser(r.assistants);
  if (!a(na, NON)) {
    for (const [cle, m, outils] of ASSISTANTS) if (a(na, m)) {
      prop.assistants.push({ nom: t(`entretien.assistant.${cle}`), consigne: t(`entretien.consigne.${cle}`), outils, modele: 'local_leger', ecriture: 'proposer' });
    }
  }
  const ns = normaliser(r.sources);
  if (a(ns, SOURCES) && !a(ns, ['aucun', 'rien', 'none', 'nothing'])) {
    prop.traitements.push({ nom: t('entretien.traitement'), declencheur: 'depot', etapes: ['extraire', 'verifier', 'valider', 'ranger'] });
  }
  const nr = normaliser(r.rythme);
  const f = /(\d+)\s*(?:fois|x|times)/.exec(nr);
  if (f && calendrierCible) {
    let duree = 60;
    const m = /(\d+)\s*min/.exec(nr), h = /(\d+)\s*h/.exec(nr);
    if (m) duree = +m[1]; else if (h) duree = +h[1] * 60;
    duree = Math.max(15, Math.min(240, duree % 15 ? duree - (duree % 15) : duree));
    prop.regles.push({ nom: prop.projet.nom, calendrier: calendrierCible, duree, frequence: Math.max(1, Math.min(14, +f[1])) });
  }
  return prop;
}
