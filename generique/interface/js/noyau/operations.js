// Jumeau JS de noyau/operations.py : opérations PURES sur la configuration (renvoient une nouvelle configuration).
import { COLLECTIONS, RATTACHEES, defauts, erreur, schemaCollection } from './schemas.js';
import { copie, sansAccents } from './outils.js';

export function slug(nom) {
  const s = sansAccents(String(nom)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/^-+|-+$/g, '');
  return s || 'element';
}
export function nouvelId(cfg, collection, nom) {
  const pris = new Set((cfg[collection] || []).map((e) => e.id));
  const base = slug(nom); let i = base, n = 2;
  while (pris.has(i)) { i = `${base}-${n}`; n++; }
  return i;
}
export function ajouter(cfg, collection, champs) {
  const c = copie(cfg);
  const el = { ...defauts(schemaCollection(COLLECTIONS[collection])), ...copie(champs) };
  el.id = nouvelId(c, collection, el.nom || el.titre || collection);
  c[collection].push(el);
  if (collection === 'projets') c.accueil.projet = true;
  if (collection === 'widgets') c.accueil.widgets = true;
  if (collection === 'services' || collection === 'calendriers') c.accueil.service = true;
  return [c, el.id];
}
export function modifier(cfg, collection, id, champs) {
  const c = copie(cfg);
  for (const el of c[collection]) if (el.id === id) Object.assign(el, copie(champs));
  return c;
}
export function retirer(cfg, collection, id) {
  const c = copie(cfg); c[collection] = c[collection].filter((e) => e.id !== id); return c;
}
export const renommerProjet = (cfg, id, nom) => modifier(cfg, 'projets', id, { nom });
export const archiverProjet = (cfg, id, archive = true) => modifier(cfg, 'projets', id, { archive });
export function supprimerProjet(cfg, id, confirmation = false) {
  if (!confirmation) return [cfg, [erreur('confirmation', `projets.${id}`)]];
  const c = copie(cfg);
  c.projets = c.projets.filter((p) => p.id !== id);
  for (const nom of RATTACHEES) c[nom] = c[nom].filter((e) => e.projet !== id);
  return [c, []];
}
export const elementsDuProjet = (cfg, id) => Object.fromEntries(RATTACHEES.map((n) => [n, cfg[n].filter((e) => e.projet === id)]));

export function ajouterWidgetBase(cfg, base, projet = null) {
  const c = copie(cfg); const id = nouvelId(c, 'widgets', base);
  c.widgets.push({ id, base, titre: '', taille: 'M', projet }); c.accueil.widgets = true;
  return [c, id];
}
export function deplacerWidget(cfg, id, sens) {
  const c = copie(cfg), ws = c.widgets;
  const i = ws.findIndex((w) => w.id === id);
  if (i < 0) return c;
  const meme = ws.map((w, k) => [w, k]).filter(([w]) => (w.projet ?? null) === (ws[i].projet ?? null)).map(([, k]) => k);
  const cible = meme.indexOf(i) + sens;
  if (cible >= 0 && cible < meme.length) { const j = meme[cible]; [ws[i], ws[j]] = [ws[j], ws[i]]; }
  return c;
}
export function placerWidget(cfg, id, index) {
  const c = copie(cfg), ws = c.widgets, w = ws.find((x) => x.id === id);
  if (!w) return c;
  const p = w.projet ?? null;
  const meme = ws.filter((x) => (x.projet ?? null) === p && x.id !== id);
  index = Math.max(0, Math.min(index, meme.length)); meme.splice(index, 0, w);
  let k = 0; c.widgets = ws.map((x) => ((x.projet ?? null) === p ? meme[k++] : x));
  return c;
}
export function dispositionParDefaut(cfg) {
  const c = copie(cfg);
  for (const w of c.widgets) { w.taille = 'M'; if (w.base) w.titre = ''; }
  return c;
}
export function sansSecrets(cfg) {
  const c = copie(cfg), sch = schemaCollection('service');
  for (const s of c.services || []) for (const [k, ch] of Object.entries(sch)) if (ch.sensible) s[k] = ch.defaut;
  return c;
}
export const exporter = (cfg) => { const c = sansSecrets(cfg); return { format: 'jarvis-generique-export', version: c.version, config: c }; };
export function importer(doc, valider) {
  if (!doc || typeof doc !== 'object' || doc.format !== 'jarvis-generique-export') return [null, [erreur('format', '')]];
  const cfg = copie(doc.config), errs = valider(cfg);
  return errs.length ? [null, errs] : [cfg, []];
}

export const EXEMPLE = 'exemple-demo';
export function chargerExemples(cfg, t) {
  if (cfg.projets.some((p) => p.id === EXEMPLE)) return copie(cfg);
  const c = copie(cfg), av = copie(c.accueil);
  c.projets.push({ ...defauts(schemaCollection('projet')), id: EXEMPLE, nom: t('exemple.projet'), icone: 'etoile', couleur: '#7de3a0', ecriture: true, exemple: true });
  c.widgets.push({ ...defauts(schemaCollection('widget')), id: EXEMPLE + '-courbe', titre: t('exemple.courbe'), type: 'courbe', source: 'manuel', valeur: '2, 4, 5, 7, 8', projet: EXEMPLE, exemple: true });
  c.widgets.push({ ...defauts(schemaCollection('widget')), id: EXEMPLE + '-liste', titre: t('exemple.liste'), type: 'cocher', source: 'manuel', valeur: t('exemple.liste_valeur'), projet: EXEMPLE, exemple: true });
  c.assistants.push({ ...defauts(schemaCollection('assistant')), id: EXEMPLE + '-assistant', nom: t('exemple.assistant'), consigne: t('exemple.consigne'), outils: ['lire_notes', 'resumer'], projet: EXEMPLE, exemple: true });
  c.accueil = av;
  return c;
}
export function retirerExemples(cfg) {
  const c = copie(cfg);
  for (const nom of Object.keys(COLLECTIONS)) c[nom] = c[nom].filter((e) => !e.exemple);
  return c;
}
export function appliquerProposition(cfg, prop) {
  let c = cfg, pid = null;
  if (prop.projet) [c, pid] = ajouter(c, 'projets', prop.projet);
  for (const nom of ['assistants', 'widgets', 'traitements', 'regles', 'objectifs']) {
    for (const el of prop[nom] || []) { const ch = { ...el }; if (pid && nom !== 'objectifs') ch.projet = pid; [c] = ajouter(c, nom, ch); }
  }
  return [c, pid];
}
