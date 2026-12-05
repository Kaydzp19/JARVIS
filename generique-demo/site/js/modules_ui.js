// Activer / désactiver un module : seule la configuration change (jamais le noyau). Les autorisations sont
// affichées en mots simples AVANT, et « Accepter et activer » vaut accord.
import { t } from './i18n.js';
import { cfg, appliquer } from './etat.js';
import { D } from './noyau/donnees.js';
import { defauts } from './noyau/schemas.js';
import { copie } from './noyau/outils.js';

export function registreActiver(mid) {
  if (!D.modules[mid].disponible_web) return [{ code: 'indisponible', chemin: mid, params: {} }];
  const n = copie(cfg());
  n.modules[mid] = { widgets_visibles: true, reglages: defauts(D.modules[mid].reglages), ...(n.modules[mid] || {}), actif: true, permissions_acceptees: true };
  return appliquer(n, { cle: 'histo.module_active', vars: { nom: t(`module.${mid}.nom`) } });
}
export function registreDesactiver(mid) {
  if (D.modules[mid].toujours_actif) return [];
  const n = copie(cfg());
  n.modules[mid].actif = false; n.modules[mid].permissions_acceptees = false;
  const ws = new Set(D.modules[mid].widgets); n.widgets = n.widgets.filter((w) => !ws.has(w.base));
  return appliquer(n, { cle: 'histo.module_desactive', vars: { nom: t(`module.${mid}.nom`) } });
}
