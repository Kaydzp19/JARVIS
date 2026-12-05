// Jumeau JS de noyau/traitement.py : traitement automatique d'un fichier déposé.
// Vrais lecteurs : .txt, .md, .csv, .json, .ics. PDF, images, sons, diaporamas, Word : acceptés et rangés,
// marqués « lecture pas encore disponible ici » (aucun faux contenu).
import { nomFichier, rendre } from './modeles.js';
import { arrondi, sansAccents } from './outils.js';
import { lireIcs } from './planificateur.js';

export const LISIBLES = { txt: 'texte', md: 'texte', csv: 'tableau', json: 'donnees', ics: 'calendrier' };
export const NON_LUS = { pdf: 'pdf', png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', heic: 'image',
  mp3: 'audio', m4a: 'audio', wav: 'audio', ogg: 'audio', pptx: 'diaporama', key: 'diaporama', docx: 'word', odt: 'word', pages: 'word' };
export const SEUIL_DOUTE = 0.7;

export const extension = (nom) => (nom.includes('.') ? nom.split('.').pop().toLowerCase() : '');
export const typeDe = (nom) => LISIBLES[extension(nom)] ?? NON_LUS[extension(nom)] ?? null;
export const lisible = (nom) => extension(nom) in LISIBLES;
const scalaire = (v) => (typeof v === 'boolean' ? String(v) : v === null ? 'null' : String(v));
function feuilles(v, chemin, out) {
  if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, x] of Object.entries(v)) feuilles(x, chemin ? `${chemin}.${k}` : k, out);
  else if (Array.isArray(v)) v.forEach((x, i) => feuilles(x, chemin ? `${chemin}.${i + 1}` : String(i + 1), out));
  else out.push(chemin ? `${chemin} : ${scalaire(v)}` : scalaire(v));
}
export function lignesDe(typ, contenu) {
  if (typ === 'donnees') {
    let doc; try { doc = JSON.parse(contenu); } catch { return null; }
    const out = []; feuilles(doc, '', out); return out;
  }
  if (typ === 'calendrier') return lireIcs(contenu).map((e) => `${e.debut.replace('T', ' ')} · ${e.titre}`.replace(/[ ·]+$/, ''));
  let l = String(contenu || '').replaceAll('\r\n', '\n').split('\n').map((x) => x.trim());
  if (typ === 'tableau') {
    const n = (c) => (l[0] || '').split(c).length - 1, sep = l.length && n(';') > n(',') ? ';' : ',';
    l = l.map((x) => x.split(sep).map((c) => c.trim().replace(/^"+|"+$/g, '')).join(' · '));
  }
  return l;
}
export function extraire(nom, contenu) {
  const typ = typeDe(nom);
  if (!typ) return null;
  if (!lisible(nom)) return { type: typ, lisible: false, segments: [], couverture: 0.0 };
  const l = lignesDe(typ, contenu);
  if (l === null) return { type: typ, lisible: true, mal_forme: true, segments: [], couverture: 0.0 };
  const segs = l.filter((x) => x.trim()).map((x) => ({ texte: x, confiance: 1.0 }));
  return { type: typ, lisible: true, segments: segs, couverture: segs.length ? 1.0 : 0.0 };
}
const norm = (t) => sansAccents(t).toLowerCase();
const compter = (t, m) => (m ? t.split(m).length - 1 : 0);
export function classer(texte, tr, fichier, assistantPresent) {
  const mode = tr.classer_mode || 'mots_cles';
  if (mode === 'dossier') return fichier.dossier || null;
  const regles = [];
  for (const ligne of String(tr.classer_regles || '').split('\n')) {
    const i = ligne.indexOf(':');
    if (i < 0) continue;
    const mot = ligne.slice(0, i).trim(), d = ligne.slice(i + 1).trim();
    if (mot && d) regles.push([norm(mot), d]);
  }
  const tn = norm(texte);
  if (mode === 'assistant' && assistantPresent) {
    const m = regles.map(([mot], i) => [compter(tn, mot), i]).filter(([c]) => c).sort((a, b) => (b[0] - a[0]) || (a[1] - b[1]));
    return m.length ? regles[m[0][1]][1] : null;
  }
  for (const [mot, d] of regles) if (tn.includes(mot)) return d;
  return null;
}
export function sujetDe(nom) {
  const base = nom.includes('.') ? nom.slice(0, nom.lastIndexOf('.')) : nom;
  const s = base.replace(/[_-]+/g, ' ').trim();
  return s.slice(0, 1).toUpperCase() + s.slice(1);
}
export function executer(tr, fichier, ctx, t) {
  const etapes = tr.etapes || [];
  const res = { statut: 'a_classer', raison: '', etapes: [], couverture: 0.0, confiance: 0.0, douteux: [], dossier: null, note: null, compression: null };
  const ext = extraire(fichier.nom, fichier.contenu || '');
  res.etapes.push('extraire');
  if (!ext) { res.raison = 'type_inconnu'; return res; }
  if (!ext.lisible) { Object.assign(res, { statut: 'non_lu', raison: 'lecture_indisponible', dossier: tr.dossier || t('dossier.range') }); return res; }
  if (ext.mal_forme) { res.raison = 'mal_forme'; return res; }
  if (!ext.segments.length) { res.raison = 'vide'; return res; }
  const segs = ext.segments, texte = segs.map((s) => s.texte).join('\n');
  res.couverture = ext.couverture;
  res.confiance = arrondi(segs.reduce((a, s) => a + s.confiance, 0) / segs.length, 2);
  let dossier = tr.dossier || t('dossier.range');
  if (etapes.includes('classer')) {
    res.etapes.push('classer');
    const d = classer(texte, tr, fichier, ctx.assistant != null);
    if (d) dossier = d;
  }
  const sujet = sujetDe(fichier.nom);
  const cr = { sujet, date: ctx.date ?? '', projet: ctx.projet ?? '', sources: [texte] };
  let contenu, aCompleter = false;
  if (etapes.includes('restructurer') && ctx.modele) { res.etapes.push('restructurer'); contenu = rendre(ctx.modele, cr, t); aCompleter = true; }
  else contenu = `# ${sujet}\n\n${texte}\n`;
  if (etapes.includes('verifier')) { res.etapes.push('verifier'); res.douteux = segs.filter((x) => x.confiance < SEUIL_DOUTE).map((x) => x.texte); }
  let statut = 'valide';
  if (etapes.includes('valider')) {
    res.etapes.push('valider');
    if (res.confiance < (tr.seuil ?? 0.8) || res.couverture < 1) statut = 'a_valider';
  } else statut = 'a_valider';
  const a = ctx.assistant;
  if (a != null && a.ecriture !== 'ecrire_projet') statut = 'a_valider';
  if (aCompleter) { statut = 'a_valider'; res.raison = 'a_completer'; }
  const nom = nomFichier(ctx.nommage || tr.nommage, cr);
  if (etapes.includes('ranger')) res.etapes.push('ranger');
  Object.assign(res, { statut, dossier, note: { titre: sujet, fichier: `${dossier}/${nom}`, contenu } });
  if (etapes.includes('compresser')) { res.etapes.push('compresser'); res.compression = { apres_jours: tr.compresser_jours ?? 30, annulable: true }; }
  return res;
}
