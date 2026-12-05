// Les 11 widgets de base du catalogue : titre, grand chiffre, ligne courte, page ouverte. Calculés depuis les données.
import { t, nombreFr } from './i18n.js';
import { cfg, don } from './etat.js';
import { radar as radarObjectifs } from './noyau/objectifs.js';
import { idee } from './noyau/cerveau.js';
import { valeur as valeurWidget } from './noyau/widgets.js';

export const CATALOGUE = ['systeme', 'depense', 'a_valider', 'idee', 'taches', 'journal', 'memoire', 'notes', 'nuit', 'sante', 'radar', 'reglages'];
/** Widgets de base sans source dans la version web : carte « pas encore disponible », jamais de valeur inventée. */
export const INDISPONIBLES = ['depense'];
/** Ce que le navigateur sait VRAIMENT (rien d'inventé) : langue, connexion, espace utilisé, stockage persistant. */
export async function infosNavigateur() {
  const st = navigator.storage || {};
  let utilise = null, persistant = null;
  try { if (st.estimate) utilise = (await st.estimate()).usage ?? null; } catch { utilise = null; }
  try { if (st.persisted) persistant = await st.persisted(); } catch { persistant = null; }
  return { langue: navigator.language || '', enLigne: navigator.onLine, utilise, persistant };
}
const tailleEnregistree = () => { try { return (localStorage.getItem('jarvis-generique') || '').length; } catch { return 0; } };
export function moduleDe(base) {
  for (const [mid, m] of Object.entries(window.__jarvis.modules)) if (m.widgets.includes(base)) return mid;
  return null;
}
export const moduleActif = (mid) => !!(cfg().modules[mid] || {}).actif;
const aujourdhui = () => new Date().toISOString().slice(0, 10);
export const prochaines = () => Object.values(don().plans || {}).flatMap((p) => p.seances || []).filter((s) => s.debut >= new Date().toISOString().slice(0, 16)).sort((a, b) => (a.debut < b.debut ? -1 : 1));
const toutesSeances = () => Object.values(don().plans || {}).flatMap((p) => p.seances || []).sort((a, b) => (a.debut < b.debut ? -1 : 1));

export function estVide(w, r) {
  if (w.type === 'courbe') return !r.serie.length;
  if (w.type === 'liste' || w.type === 'cocher') return !r.liste.length;
  if (w.type === 'radar') return !r.axes.length;
  return r.valeur === null || r.valeur === undefined || r.valeur === '';
}
/** {titre, valeur, ligne, page, liste?, serie?, axes?, alerte} pour un widget (de base ou sur mesure). */
export function calculer(w) {
  const d = don(), c = cfg();
  if (!w.base && w.type === 'hologramme') return { titre: w.titre, valeur: '', texte: t('holo.carte'), ligne: t('holo.ligne'), page: `holo?widget=${w.id}`, type: 'texte' };
  if (!w.base) {
    const pl = toutesSeances();
    const r = valeurWidget(w, { ...d, plan: prochaines().length ? prochaines() : pl });
    // un widget sans valeur ne montre rien d'inventé : un état vide expliqué
    if (estVide(w, r)) return { titre: w.titre, valeur: '', texte: t('widget.vide_court'), ligne: t(`widget.sans_valeur.${w.source || 'manuel'}`), page: `widget/${w.id}`, vide: true, type: 'texte' };
    let ligne = t(`choix.widget.type.${w.type}`);
    return { titre: w.titre, valeur: w.type === 'texte' ? '' : r.valeur, texte: w.type === 'texte' ? r.valeur : '', ligne,
      page: `widget/${w.id}`, serie: r.serie, liste: r.liste, axes: r.axes, alerte: r.etat === 'alerte', type: w.type };
  }
  const titre = w.titre || t(`base.${w.base}.titre`);
  const o = { titre, page: `base/${w.base}`, valeur: '', ligne: '', type: 'nombre' };
  // module coupé : la carte reste, avec son état vide expliqué et l'action qui l'active
  const mid = moduleDe(w.base);
  if (mid && !moduleActif(mid)) return { ...o, valeur: '', ligne: t('widget.module_coupe'), action: t('widget.activer'), page: `module/${mid}`, vide: true };
  switch (w.base) {
    case 'systeme': return { ...o, valeur: '', texte: new Date().toTimeString().slice(0, 5), ligne: t('base.systeme.ligne', { n: nombreFr(tailleEnregistree() / 1024, 0) }) };
    case 'depense': return { ...o, valeur: '', texte: t('indisponible.carte'), ligne: t('base.depense.court'), indisponible: true };
    case 'a_valider': return { ...o, valeur: d.a_valider.length, ligne: d.a_valider.length ? t('base.a_valider.ligne') : t('base.a_valider.rien'), vide: !d.a_valider.length };
    case 'reglages': return { ...o, page: 'reglages', valeur: '', ligne: t('base.reglages.ligne'), action: t('base.reglages.action') };
    case 'idee': {
      if (!c.modules.cerveau.reglages.idee_matin) return { ...o, valeur: '', texte: t('base.idee.coupee'), ligne: '' };
      const id = idee(d.notes, aujourdhui()), n = d.notes.find((x) => x.id === id);
      return { ...o, valeur: '', texte: n ? n.titre : t('base.idee.rien'), ligne: n ? t('base.idee.ligne') : '' };
    }
    case 'taches': {
      const p = prochaines()[0] || toutesSeances()[0];
      return p ? { ...o, valeur: '', texte: p.titre, ligne: p.debut.replace('T', ' ').slice(5) } : { ...o, ligne: t('base.taches.rien'), action: t('base.taches.action'), vide: true };
    }
    case 'journal': return { ...o, valeur: d.journal.length, ligne: d.journal[0] ? t(d.journal[0].cle, d.journal[0].vars) : t('base.journal.rien'), vide: !d.journal.length };
    case 'memoire': return d.notes.length ? { ...o, valeur: d.notes.length, ligne: t('base.memoire.ligne', { n: d.liens.length }) }
      : { ...o, valeur: 0, ligne: t('base.memoire.rien'), action: t('base.memoire.action'), vide: true, page: c.projets.length ? o.page : 'nouveau-projet' };
    case 'notes': return { ...o, valeur: '', liste: d.notes.slice(-3).reverse().map((n) => n.titre), ligne: d.notes.length ? '' : t('base.notes.rien'), type: 'liste' };
    case 'nuit': return d.nuit ? { ...o, valeur: d.nuit.relues, ligne: t('base.nuit.ligne', { n: d.nuit.liens }) } : { ...o, ligne: t('base.nuit.rien'), vide: true };
    case 'sante': {
      const ind = (c.modules.sante.reglages.indicateurs || '').split('\n').filter((x) => x.trim());
      if (!ind.length) return { ...o, ligne: t('base.sante.rien'), action: t('base.sante.action'), vide: true };
      const v = d.sante[ind[0]];
      return v == null ? { ...o, ligne: t('widget.aucune_donnee'), action: t('widget.ajouter_valeur'), vide: true }
        : { ...o, valeur: v, ligne: ind[0] };
    }
    case 'radar': {
      const axes = radarObjectifs(c.objectifs).map((a) => ({ nom: a.domaine, valeur: a.score }));
      const moy = axes.length ? Math.round(axes.reduce((s, a) => s + a.valeur, 0) / axes.length) : '—';
      if (!axes.length) return { ...o, ligne: t('base.radar.rien'), action: t('base.radar.action'), vide: true };
      return { ...o, valeur: moy, axes, type: 'radar', ligne: t('base.radar.ligne', { n: axes.length }) };
    }
    default: return o;
  }
}
