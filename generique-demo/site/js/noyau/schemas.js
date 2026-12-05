// Jumeau JS de noyau/schemas.py : validation de la configuration, contraste de la palette.
// Les erreurs sont des objets {code, chemin, params} ; le texte vient des fichiers de langue.
import { D } from './donnees.js';
import { arrondi, copie } from './outils.js';

export const COLLECTIONS = { projets: 'projet', widgets: 'widget', assistants: 'assistant', modeles_sortie: 'modele_sortie',
  traitements: 'traitement', regles: 'regle', calendriers: 'calendrier', services: 'service', objectifs: 'objectif' };
export const RATTACHEES = ['widgets', 'assistants', 'modeles_sortie', 'traitements', 'regles', 'services'];
export const WIDGETS_BASE = ['systeme', 'depense', 'a_valider', 'idee', 'taches', 'journal', 'memoire', 'notes', 'nuit', 'sante', 'radar', 'reglages'];
export const MODELES_FOURNIS = ['note-structuree', 'fiche-une-page', 'compte-rendu', 'quiz'];
const ETAPES = ['extraire', 'classer', 'restructurer', 'verifier', 'valider', 'ranger', 'compresser'];
const RE_COULEUR = /^#[0-9a-fA-F]{6}$/, RE_HEURE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/, RE_ID = /^[a-z0-9][a-z0-9-]{0,47}$/;

export const erreur = (code, chemin = '', params = {}) => ({ code, chemin, params });
export const schemaCollection = (nom) => D.schemas.collections[nom];
export const defauts = (champs) => Object.fromEntries(Object.entries(champs).map(([k, c]) => [k, copie(c.defaut)]));
const estNombre = (v) => typeof v === 'number' && Number.isFinite(v);
const val = (o, k, c) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : c.defaut);

export function validerChamp(c, v, chemin) {
  const t = c.type;
  if (v === null || v === undefined) {
    if (c.requis) return [erreur('requis', chemin)];
    return (c.optionnel || t === 'reference' || c.defaut === null) ? [] : [erreur('type', chemin, { attendu: t })];
  }
  if (t === 'texte' || t === 'texte_long') {
    if (typeof v !== 'string') return [erreur('type', chemin, { attendu: t })];
    if (c.requis && !v.trim()) return [erreur('requis', chemin)];
    if (v.length > (c.max ?? 1e7)) return [erreur('trop_long', chemin, { max: c.max })];
    if (v && v.trim().length < (c.min ?? 0)) return [erreur('requis', chemin)];
    return [];
  }
  if (t === 'nombre') {
    if (!estNombre(v)) return [erreur('type', chemin, { attendu: t })];
    return (v < c.min || v > c.max) ? [erreur('hors_bornes', chemin, { min: c.min, max: c.max })] : [];
  }
  if (t === 'booleen') return typeof v === 'boolean' ? [] : [erreur('type', chemin, { attendu: t })];
  if (t === 'choix') return c.options.includes(v) ? [] : [erreur('choix', chemin, { options: c.options })];
  if (t === 'multi') {
    if (!Array.isArray(v) || v.some((x) => !c.options.includes(x)) || new Set(v).size !== v.length) return [erreur('choix', chemin, { options: c.options })];
    return [];
  }
  if (t === 'couleur') return (typeof v === 'string' && RE_COULEUR.test(v)) ? [] : [erreur('couleur', chemin)];
  if (t === 'heure') return (typeof v === 'string' && RE_HEURE.test(v)) ? [] : [erreur('heure', chemin)];
  if (t === 'reference') return (typeof v === 'string' && RE_ID.test(v)) ? [] : [erreur('type', chemin, { attendu: t })];
  if (t === 'sections') {
    if (!Array.isArray(v) || !v.length) return [erreur('sections_vides', chemin)];
    if (v.length > 12) return [erreur('trop_long', chemin, { max: 12 })];
    return v.flatMap((s, i) => validerObjet(D.schemas.collections.section, s, `${chemin}[${i}]`));
  }
  if (t === 'etapes') {
    if (!Array.isArray(v) || !v.length || v.some((x) => !ETAPES.includes(x)) || new Set(v).size !== v.length) return [erreur('etapes', chemin)];
    return ETAPES.filter((x) => v.includes(x)).join() === v.join() ? [] : [erreur('etapes_ordre', chemin)];
  }
  if (t === 'correspondance') {
    const ok = v && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([, x]) => typeof x === 'string');
    return ok ? [] : [erreur('type', chemin, { attendu: t })];
  }
  return [erreur('type', chemin, { attendu: t })];
}

export function validerObjet(champs, obj, chemin = '') {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [erreur('type', chemin, { attendu: 'objet' })];
  return Object.entries(champs).flatMap(([k, c]) => validerChamp(c, val(obj, k, c), chemin ? `${chemin}.${k}` : k));
}

// ---------- contraste ----------
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export function luminance(h) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
export function contraste(a, b) {
  const la = luminance(a), lb = luminance(b);
  return arrondi((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05), 2);
}
export const texteSur = (fond) => (contraste('#f1f8ff', fond) >= contraste('#0b1220', fond) ? '#f1f8ff' : '#0b1220');
export function corriger(couleur, fond, minimum = 4.5) {
  if (contraste(couleur, fond) >= minimum) return couleur.toLowerCase();
  const vers = texteSur(fond) === '#f1f8ff' ? 255 : 0;
  const rgb = [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16));
  for (let pas = 1; pas <= 20; pas++) {
    const t = pas / 20;
    const c = '#' + rgb.map((x) => arrondi(x + (vers - x) * t).toString(16).padStart(2, '0')).join('');
    if (contraste(c, fond) >= minimum) return c;
  }
  return texteSur(fond);
}
export function verifierPalette(app) {
  const fond = app.palette_fond ?? '#05080d';
  const out = [];
  for (const k of ['palette_accent', 'palette_activite', 'palette_alerte']) {
    const c = app[k];
    if (typeof c === 'string' && RE_COULEUR.test(c) && RE_COULEUR.test(fond) && contraste(c, fond) < 4.5) {
      out.push(erreur('contraste', `reglages.apparence.${k}`, { ratio: contraste(c, fond), propose: corriger(c, fond) }));
    }
  }
  return out;
}

// ---------- configuration ----------
export function configVide() {
  const reglages = Object.fromEntries(Object.entries(D.schemas.reglages).map(([s, ch]) => [s, defauts(ch)]));
  const cfg = { format: 'jarvis-generique', version: D.schemas.version, reglages, modules: {},
    accueil: { projet: false, widgets: false, service: false } };
  for (const nom of Object.keys(COLLECTIONS)) cfg[nom] = [];
  for (const [mid, man] of Object.entries(D.modules)) {
    cfg.modules[mid] = { actif: !!man.toujours_actif, permissions_acceptees: !!man.toujours_actif, widgets_visibles: true,
      reglages: defauts(man.reglages) };
  }
  // les widgets de base de l'accueil (état vide expliqué), dans l'ordre de « accueil_defaut »
  cfg.widgets = (D.schemas.accueil_defaut || []).map((b) => ({ id: b.replace(/_/g, '-'), base: b, titre: '', taille: 'M', projet: null }));
  return cfg;
}

export function validerConfig(cfg) {
  const out = [];
  if (!cfg || typeof cfg !== 'object' || cfg.format !== 'jarvis-generique') return [erreur('format', '')];
  for (const [s, champs] of Object.entries(D.schemas.reglages)) {
    const r = (cfg.reglages || {})[s] || {};
    out.push(...validerObjet(champs, r, `reglages.${s}`));
    for (const k of Object.keys(r).filter((k) => !(k in champs)).sort()) out.push(erreur('inconnu', `reglages.${s}.${k}`));
  }
  out.push(...verifierPalette((cfg.reglages || {}).apparence || {}));
  for (const [mid, etat] of Object.entries(cfg.modules || {})) {
    const man = D.modules[mid];
    if (!man) continue;
    out.push(...validerObjet(man.reglages, etat.reglages || {}, `modules.${mid}.reglages`));
    if (etat.actif && !etat.permissions_acceptees) out.push(erreur('permissions_a_accepter', `modules.${mid}`));
    if (man.toujours_actif && !etat.actif) out.push(erreur('toujours_actif', `modules.${mid}`));
    if (etat.actif && !man.disponible_web) out.push(erreur('indisponible', `modules.${mid}`));
  }
  const ids = {};
  for (const [nom, sch] of Object.entries(COLLECTIONS)) {
    const liste = cfg[nom] ?? [];
    if (!Array.isArray(liste)) { out.push(erreur('type', nom, { attendu: 'liste' })); continue; }
    const vus = new Set();
    liste.forEach((el, i) => {
      const ch = `${nom}[${i}]`;
      if (!el || typeof el !== 'object' || !RE_ID.test(String(el.id ?? ''))) { out.push(erreur('id', ch)); return; }
      if (vus.has(el.id)) out.push(erreur('id_double', ch));
      vus.add(el.id);
      if (nom === 'widgets' && el.base) {
        if (!WIDGETS_BASE.includes(el.base)) out.push(erreur('choix', `${ch}.base`, { options: WIDGETS_BASE }));
        return;
      }
      out.push(...validerObjet(schemaCollection(sch), el, ch));
    });
    ids[nom] = Object.fromEntries(liste.filter((e) => e && typeof e === 'object').map((e) => [e.id, e]));
  }
  out.push(...references(cfg, ids));
  return out;
}

function references(cfg, ids) {
  const out = [], projets = ids.projets || {}, autor = (cfg.reglages || {}).autorisations || {};
  for (const nom of RATTACHEES) {
    (cfg[nom] || []).forEach((el, i) => {
      const requis = !!(schemaCollection(COLLECTIONS[nom]).projet || {}).requis;
      const p = el.projet ?? null;
      if (p === null) { if (requis) out.push(erreur('requis', `${nom}[${i}].projet`)); return; }
      if (!(p in projets)) out.push(erreur('reference', `${nom}[${i}].projet`));
    });
  }
  (cfg.assistants || []).forEach((a, i) => {
    const ch = `assistants[${i}]`, p = projets[a.projet];
    if (p && !(p.ecriture ?? false) && (a.ecriture === 'ecrire_projet' || (a.outils || []).includes('ecrire_notes'))) out.push(erreur('permission_projet', ch));
    if (String(a.modele ?? '').startsWith('cloud') && !(autor.cloud_permis ?? false)) out.push(erreur('cloud_interdit', `${ch}.modele`));
  });
  const modeles = Object.fromEntries(MODELES_FOURNIS.map((i) => [i, { projet: null }]));
  Object.assign(modeles, ids.modeles_sortie || {});
  (cfg.traitements || []).forEach((t, i) => {
    const ch = `traitements[${i}]`;
    const a = t.assistant ? (ids.assistants || {})[t.assistant] : null;
    if (t.assistant && !a) out.push(erreur('reference', `${ch}.assistant`));
    else if (a && a.projet !== t.projet) out.push(erreur('autre_projet', `${ch}.assistant`));
    const m = t.modele ? modeles[t.modele] : null;
    if (t.modele && !m) out.push(erreur('reference', `${ch}.modele`));
    else if (m && ![null, undefined, t.projet].includes(m.projet)) out.push(erreur('autre_projet', `${ch}.modele`));
    if ((t.etapes || []).includes('restructurer') && (!a || !m)) out.push(erreur('restructurer_incomplet', ch));
    if (t.cloud && !(autor.cloud_permis ?? false)) out.push(erreur('cloud_interdit', `${ch}.cloud`));
  });
  (cfg.regles || []).forEach((r, i) => { if (!(r.calendrier in (ids.calendriers || {}))) out.push(erreur('reference', `regles[${i}].calendrier`)); });
  return out;
}
