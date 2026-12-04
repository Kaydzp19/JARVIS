// Assistants pas à pas (éditeurs) : une question par écran, 7 étapes au plus avec le résumé, bouton retour,
// aperçu en direct, « Aller au résumé », « Passer en mode libre » (tout sur un écran), « Essayer » avant d'enregistrer.
// Définitions : noyau/editeurs.json (données). Rien n'est enregistré avant « Enregistrer » ; Annuler / Rétablir ensuite.
import { t } from './i18n.js';
import { cfg, don, appliquer } from './etat.js';
import { D } from './noyau/donnees.js';
import { COLLECTIONS, defauts, schemaCollection, validerObjet, verifierPalette } from './noyau/schemas.js';
import { ajouter, modifier } from './noyau/operations.js';
import { copie } from './noyau/outils.js';
import { modelesFournis, rendre } from './noyau/modeles.js';
import { executer } from './noyau/traitement.js';
import { lireIcs, planifier, lundi } from './noyau/planificateur.js';
import { scenario } from './noyau/objectifs.js';
import { outilsPermis } from './noyau/garde.js';
import { champ, creer, blocErreurs, lisible, appliquerPalette } from './formulaire.js';
import { carte } from './cartes.js';
import { calculer } from './base.js';
import { icone } from './icones.js';

export const COLLECTION_DE = Object.fromEntries(Object.entries(COLLECTIONS).map(([c, s]) => [s, c]));

/** Listes de choix des champs « référence » (toujours limitées au projet : étanchéité). */
export function references(brouillon) {
  const c = cfg(), p = brouillon.projet ?? null;
  return {
    projet: c.projets.filter((x) => !x.archive).map((x) => ({ id: x.id, nom: x.nom })),
    assistant: c.assistants.filter((a) => a.projet === p).map((a) => ({ id: a.id, nom: a.nom })),
    modele_sortie: [...modelesFournis(t), ...c.modeles_sortie].filter((m) => m.projet == null || m.projet === p).map((m) => ({ id: m.id, nom: m.nom })),
    calendrier: c.calendriers.map((x) => ({ id: x.id, nom: x.nom })),
  };
}
const champsDe = (type) => (type === 'theme' ? D.schemas.reglages.apparence : schemaCollection(type));
const cleDe = (type, k) => (type === 'theme' ? `apparence.${k}` : `${type}.${k}`);

export function ouvrirEditeur(corps, type, params, poserTitre, fermer) {
  const def = D.editeurs[type], champs = champsDe(type);
  const c = cfg(), collection = COLLECTION_DE[type];
  const existant = params.id && collection ? c[collection].find((e) => e.id === params.id) : null;
  let brouillon = type === 'theme' ? copie(c.reglages.apparence) : { ...defauts(champs), ...(existant ? copie(existant) : {}) };
  if (!existant && params.projet && 'projet' in champs) brouillon.projet = params.projet;
  if (!existant && type === 'calendrier' && !c.calendriers.some((x) => x.cible)) brouillon.cible = true;
  // Références obligatoires préremplies (le calendrier « cible » d'abord) : « Aller au résumé » possible tout de suite.
  if (!existant) for (const [k, d] of Object.entries(champs)) {
    if (d.type !== 'reference' || !d.requis || brouillon[k]) continue;
    const liste = references(brouillon)[d.ref] || [];
    const cible = d.ref === 'calendrier' ? c.calendriers.find((x) => x.cible) : null;
    if (liste.length) brouillon[k] = cible ? cible.id : liste[0].id;
  }
  const S = { etape: 0, libre: false, erreurs: [] };
  const nbEtapes = def.etapes.length + 1;
  poserTitre(t(`editeur.${type}.${existant || type === 'theme' ? 'modifier' : 'creer'}`));

  const erreursEtape = (liste) => {
    const out = [];
    for (const k of liste) out.push(...validerObjet({ [k]: champs[k] }, brouillon).map((e) => ({ ...e, champ: k })));
    return out;
  };
  const requisOk = () => !erreursEtape(Object.keys(champs).filter((k) => champs[k].requis)).length;

  function rendreChamp(k, conteneur) {
    const el = champ({ cle: cleDe(type, k), def: champs[k], valeur: brouillon[k], refs: references(brouillon), brouillon,
      changer: (v) => { brouillon[k] = v; if (k === 'projet' || k === 'type') dessiner(); majApercu(); majResume(); } });
    conteneur.appendChild(el); return el;
  }
  let zoneApercu = null, btResume = null;
  const majResume = () => { if (btResume) btResume.hidden = !requisOk(); };
  function majApercu() { if (zoneApercu) zoneApercu.replaceChildren(...apercu(type, brouillon)); }

  function dessiner() {
    corps.replaceChildren();
    const pas = creer('div', 'pas');
    const gauche = creer('div'), droite = creer('div');
    const elements = {};
    if (S.libre) {
      gauche.appendChild(creer('p', 'compteur-pas', t('pas.libre')));
      for (const e of def.etapes) for (const k of [...e.champs, ...(e.avance || [])]) elements[k] = rendreChamp(k, gauche);
    } else if (S.etape < def.etapes.length) {
      const e = def.etapes[S.etape];
      gauche.appendChild(creer('p', 'compteur-pas', t('pas.compteur', { n: S.etape + 1, total: nbEtapes })));
      const q = creer('h3', 'question', t(`etape.${type}.${e.id}`)); gauche.appendChild(q);
      for (const k of e.champs) elements[k] = rendreChamp(k, gauche);
      if ((e.avance || []).length) {
        const d = creer('details', 'avance'); d.appendChild(creer('summary', '', t('app.avance')));
        for (const k of e.avance) elements[k] = rendreChamp(k, d);
        gauche.appendChild(d);
      }
    } else {
      gauche.appendChild(creer('p', 'compteur-pas', t('pas.compteur', { n: nbEtapes, total: nbEtapes })));
      gauche.appendChild(creer('h3', 'question', t('pas.resume')));
      const dl = creer('dl', 'resume'); const refs = references(brouillon);
      for (const e of def.etapes) for (const k of e.champs) {
        const dd = creer('dd', '', lisible(cleDe(type, k), champs[k], brouillon[k], refs)); dd.dataset.contenu = '1';
        dl.append(creer('dt', '', t(`champ.${cleDe(type, k)}.libelle`)), dd);
      }
      gauche.appendChild(dl);
    }
    for (const err of S.erreurs) if (elements[err.champ]) elements[err.champ].montrerErreurs(S.erreurs.filter((x) => x.champ === err.champ));
    if (S.erreurs.length && !S.erreurs.some((e) => elements[e.champ])) gauche.appendChild(blocErreurs(S.erreurs, appliquerCouleur));
    const barre = creer('div', 'barre-pas');
    const bouton = (cle, f, cls = 'bouton') => { const b = creer('button', cls, t(cle)); b.type = 'button'; b.onclick = f; barre.appendChild(b); return b; };
    if (!S.libre && S.etape > 0) bouton('pas.precedent', () => { S.etape--; S.erreurs = []; dessiner(); });
    const dernier = S.libre || S.etape >= def.etapes.length;
    btResume = null;
    if (!dernier) {
      bouton('pas.suivant', () => {
        const e = def.etapes[S.etape], errs = erreursEtape([...e.champs, ...(e.avance || [])]);
        S.erreurs = errs; if (!errs.length) S.etape++; dessiner();
      }, 'bouton principal');
      btResume = bouton('pas.aller_resume', () => { S.etape = def.etapes.length; S.erreurs = []; dessiner(); }); majResume();
    } else {
      if (['assistant', 'traitement', 'modele_sortie', 'theme'].includes(type)) bouton('pas.essayer', () => essayer());
      bouton('pas.enregistrer', enregistrer, 'bouton principal');
    }
    if (!S.libre) { const l = creer('button', 'lien', t('pas.mode_libre')); l.type = 'button'; l.onclick = () => { S.libre = true; dessiner(); }; barre.appendChild(l); }
    gauche.appendChild(barre);
    droite.appendChild(creer('p', 'etiq', t('pas.apercu')));
    zoneApercu = creer('div', 'apercu'); zoneApercu.dataset.contenu = '1'; droite.appendChild(zoneApercu);
    pas.append(gauche, droite); corps.appendChild(pas); majApercu();
    const premier = gauche.querySelector('input,select,textarea'); if (premier && !S.erreurs.length) premier.focus({ preventScroll: true });
  }
  function appliquerCouleur(e) {
    const k = e.chemin.split('.').pop(); brouillon[k] = e.params.propose; S.erreurs = []; dessiner();
  }
  function essayer() {
    zoneApercu.replaceChildren(...apercu(type, brouillon, true));
    if (type === 'theme') {
      const errs = verifierPalette(brouillon);
      if (errs.length) { S.erreurs = errs; dessiner(); return; }
      appliquerPalette(brouillon);
    }
  }
  function enregistrer() {
    let nouvelle, id = params.id;
    const tous = def.etapes.flatMap((e) => [...e.champs, ...(e.avance || [])]);
    const errs = erreursEtape(tous);
    if (errs.length) { S.erreurs = errs; S.libre = true; dessiner(); return; }
    if (type === 'theme') { nouvelle = copie(cfg()); nouvelle.reglages.apparence = copie(brouillon); }
    else if (existant) nouvelle = modifier(cfg(), collection, existant.id, brouillon);
    else [nouvelle, id] = ajouter(cfg(), collection, brouillon);
    const r = appliquer(nouvelle, { cle: existant || type === 'theme' ? 'histo.modifie' : 'histo.cree', vars: { quoi: t(`editeur.${type}.nom`), nom: brouillon.nom || brouillon.titre || '' } });
    if (r.length) {
      S.erreurs = r.map((e) => ({ ...e, champ: e.chemin.split('.').pop().replace(/\[\d+\]$/, '') }));
      if (r.some((e) => e.code === 'contraste')) S.erreurs = r;
      S.libre = true; dessiner(); return;
    }
    fermer(type, id, brouillon);
  }
  dessiner();
}

/** Aperçu en direct (ou résultat de « Essayer »). Renvoie une liste d'éléments. */
export function apercu(type, b, essai = false) {
  const out = [];
  if (type === 'widget') out.push(carte({ ...b, id: 'apercu' }, calculer({ ...b, id: 'apercu' }), { apercu: true }));
  else if (type === 'projet') {
    const r = creer('div', 'rangee'); r.append(icone(b.icone, b.couleur), creer('strong', '', b.nom || t('app.vide'))); out.push(r);
  } else if (type === 'assistant') {
    const p = cfg().projets.find((x) => x.id === b.projet);
    out.push(creer('p', '', t('apercu.assistant.outils', { liste: outilsPermis(b, p).map((o) => t(`choix.assistant.outils.${o}`)).join(', ') || t('app.aucun') })));
    // « Essayer » ne renvoie JAMAIS de réponse inventée : sans modèle d'IA, il le dit.
    if (essai) { const m = creer('p', 'indisponible', t('apercu.assistant.sans_ia')); m.dataset.essai = 'sans_ia'; out.push(m); }
  } else if (type === 'modele_sortie') {
    // gabarit seul : les variables restent visibles, aucun texte d'exemple
    const p = cfg().projets.find((x) => x.id === b.projet);
    out.push(creer('pre', 'md', rendre(b, { sujet: '{sujet}', date: '{date}', projet: p ? p.nom : '{projet}', sources: [] }, t)));
  } else if (type === 'traitement') {
    const etapes = (b.etapes || []).map((e) => t(`choix.traitement.etapes.${e}`)).join(' → ');
    out.push(creer('p', '', etapes || t('app.vide')));
    if (essai) {
      // essai sur un VRAI fichier déposé dans le projet (rien n'est enregistré) ; sinon, on dit quoi faire
      const c = cfg(), f = don().depot.find((x) => x.projet === b.projet && x.contenu != null);
      if (!f) out.push(creer('p', 'vide', t('apercu.traitement.sans_fichier')));
      else {
        const a = c.assistants.find((x) => x.id === b.assistant) || null, p = c.projets.find((x) => x.id === b.projet);
        const m = [...modelesFournis(t), ...c.modeles_sortie].find((x) => x.id === b.modele) || null;
        const r = executer(b, f, { date: new Date().toISOString().slice(0, 10), projet: p ? p.nom : '', assistant: a, modele: m }, t);
        out.push(creer('p', '', t('apercu.traitement.resultat', { nom: f.nom, statut: t(`statut.${r.statut}`) })));
        if (r.note) out.push(creer('pre', 'md', r.note.contenu));
      }
    }
  } else if (type === 'regle') {
    const c = cfg(), cal = c.calendriers.find((x) => x.id === b.calendrier);
    if (cal) {
      const blocs = lireIcs(cal.contenu), autres = c.calendriers.filter((x) => x.id !== cal.id).flatMap((x) => lireIcs(x.contenu));
      if (blocs.length) {
        const plan = planifier([{ ...b, id: 'apercu', nom: b.nom || t('app.vide') }], blocs, autres, lundi(blocs[0].debut.slice(0, 10)));
        const ul = creer('ul', 'liste'); plan.forEach((s) => ul.appendChild(creer('li', '', `${s.debut.replace('T', ' ')} → ${s.fin.slice(11)}`))); out.push(ul);
      }
    }
    if (!out.length) out.push(creer('p', 'vide', t('apercu.regle.rien')));
  } else if (type === 'calendrier') {
    const ev = lireIcs(b.contenu);
    out.push(creer('p', '', t('apercu.calendrier', { n: ev.length })));
    const ul = creer('ul', 'liste'); ev.slice(0, 4).forEach((e) => ul.appendChild(creer('li', '', `${e.debut.replace('T', ' ')} · ${e.titre}`))); out.push(ul);
  } else if (type === 'objectif') {
    const s = scenario(b);
    out.push(creer('p', '', t('apercu.objectif', { score: s.score, a: s.fourchette_semaines[0], b: s.fourchette_semaines[1] })));
  } else if (type === 'service') {
    out.push(creer('p', '', t(`choix.service.type.${b.type}`)));
  } else if (type === 'theme') {
    const z = creer('div', 'bloc'); z.style.background = b.palette_fond; z.style.borderColor = b.palette_accent;
    const tt = creer('strong', '', b.nom_assistant); tt.style.color = b.palette_accent;
    const bt = creer('span', 'bouton principal', t('apercu.bouton')); bt.style.background = b.palette_accent; bt.style.color = b.palette_fond; bt.style.display = 'inline-flex'; bt.style.alignItems = 'center';
    z.append(tt, creer('p', '', t('apercu.theme')), bt); out.push(z);
    const errs = verifierPalette(b);
    if (errs.length) out.push(blocErreurs(errs));
    else out.push(creer('p', 'aide', t('apercu.contraste_ok')));
  }
  return out;
}
