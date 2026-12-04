// Les 11 widgets de base du catalogue : titre, grand chiffre, ligne courte, page ouverte. Calculés depuis les données.
import { t, nombreFr } from './i18n.js';
import { cfg, don } from './etat.js';
import { radar as radarObjectifs } from './noyau/objectifs.js';
import { idee } from './noyau/cerveau.js';
import { valeur as valeurWidget } from './noyau/widgets.js';

export const CATALOGUE = ['systeme', 'depense', 'a_valider', 'idee', 'taches', 'journal', 'memoire', 'notes', 'nuit', 'sante', 'radar'];
export function moduleDe(base) {
  for (const [mid, m] of Object.entries(window.__jarvis.modules)) if (m.widgets.includes(base)) return mid;
  return null;
}
export const moduleActif = (mid) => !!(cfg().modules[mid] || {}).actif;
const aujourdhui = () => new Date().toISOString().slice(0, 10);
export const prochaines = () => Object.values(don().plans || {}).flatMap((p) => p.seances || []).filter((s) => s.debut >= new Date().toISOString().slice(0, 16)).sort((a, b) => (a.debut < b.debut ? -1 : 1));
const toutesSeances = () => Object.values(don().plans || {}).flatMap((p) => p.seances || []).sort((a, b) => (a.debut < b.debut ? -1 : 1));

/** {titre, valeur, ligne, page, liste?, serie?, axes?, alerte} pour un widget (de base ou sur mesure). */
export function calculer(w) {
  const d = don(), c = cfg();
  if (!w.base) {
    const pl = toutesSeances();
    const r = valeurWidget(w, { ...d, plan: prochaines().length ? prochaines() : pl });
    let ligne = t(`choix.widget.type.${w.type}`);
    if ((w.type === 'liste' || w.type === 'cocher') && !r.liste.length) ligne = t('app.vide');
    return { titre: w.titre, valeur: w.type === 'texte' ? '' : r.valeur, texte: w.type === 'texte' ? r.valeur : '', ligne,
      page: `widget/${w.id}`, serie: r.serie, liste: r.liste, axes: r.axes, alerte: r.etat === 'alerte', type: w.type };
  }
  const titre = w.titre || t(`base.${w.base}.titre`);
  const o = { titre, page: `base/${w.base}`, valeur: '', ligne: '', type: 'nombre' };
  switch (w.base) {
    case 'systeme': {
      const actifs = Object.values(c.modules).filter((m) => m.actif).length;
      return { ...o, valeur: actifs, ligne: t('base.systeme.ligne', { n: c.projets.filter((p) => !p.archive).length }) };
    }
    case 'depense': {
      const pl = c.modules.cerveau.reglages.depense_plafond;
      return { ...o, valeur: nombreFr(d.depense, 2) + ' €', ligne: t('base.depense.ligne', { plafond: pl }), alerte: d.depense > pl };
    }
    case 'a_valider': return { ...o, valeur: d.a_valider.length, ligne: d.a_valider.length ? t('base.a_valider.ligne') : t('base.a_valider.rien') };
    case 'idee': {
      const id = idee(d.notes, aujourdhui()), n = d.notes.find((x) => x.id === id);
      return { ...o, valeur: '', texte: n ? n.titre : t('base.idee.rien'), ligne: n ? t('base.idee.ligne') : '' };
    }
    case 'taches': {
      const p = prochaines()[0] || toutesSeances()[0];
      return { ...o, valeur: '', texte: p ? p.titre : t('base.taches.rien'), ligne: p ? p.debut.replace('T', ' ').slice(5) : '' };
    }
    case 'journal': return { ...o, valeur: d.journal.length, ligne: d.journal[0] ? t(d.journal[0].cle, d.journal[0].vars) : t('base.journal.rien') };
    case 'memoire': return { ...o, valeur: d.notes.length, ligne: t('base.memoire.ligne', { n: d.liens.length }) };
    case 'notes': return { ...o, valeur: '', liste: d.notes.slice(-3).reverse().map((n) => n.titre), ligne: d.notes.length ? '' : t('base.notes.rien'), type: 'liste' };
    case 'nuit': return { ...o, valeur: d.nuit ? d.nuit.relues : '—', ligne: d.nuit ? t('base.nuit.ligne', { n: d.nuit.liens }) : t('base.nuit.rien') };
    case 'sante': {
      const ind = (c.modules.sante.reglages.indicateurs || '').split('\n').filter((x) => x.trim());
      return { ...o, valeur: ind.length, ligne: ind[0] ? `${ind[0]} : ${nombreFr(d.sante[ind[0]] ?? null, 1)}` : t('base.sante.rien') };
    }
    case 'radar': {
      const axes = radarObjectifs(c.objectifs).map((a) => ({ nom: a.domaine, valeur: a.score }));
      const moy = axes.length ? Math.round(axes.reduce((s, a) => s + a.valeur, 0) / axes.length) : '—';
      return { ...o, valeur: moy, axes, type: 'radar', ligne: axes.length ? t('base.radar.ligne', { n: axes.length }) : t('base.radar.rien') };
    }
    default: return o;
  }
}
