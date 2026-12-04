// Jumeau JS de noyau/traitement.py : traitement automatique d'un fichier déposé (faux lecteurs en démo).
import { nomFichier, rendre } from './modeles.js';
import { arrondi, sansAccents } from './outils.js';

const TYPES = { txt: 'texte', md: 'texte', pdf: 'pdf', png: 'image', jpg: 'image', jpeg: 'image', mp3: 'audio', m4a: 'audio',
  wav: 'audio', pptx: 'diaporama', docx: 'word' };
const CONFIANCE = { texte: 1.0, pdf: 1.0, pdf_scanne: 0.95, image: 0.95, audio: 0.9, diaporama: 1.0, word: 1.0 };
export const SEUIL_DOUTE = 0.7;
const RE_PERDU = /^\[(illisible|inaudible)\]$/i;

export function typeDe(nom, contenu = '') {
  const ext = nom.includes('.') ? nom.split('.').pop().toLowerCase() : '';
  const t = TYPES[ext];
  if (t === 'pdf' && contenu.startsWith('%SCAN')) return 'pdf_scanne';
  return t ?? null;
}
export function extraire(nom, contenu) {
  const typ = typeDe(nom, contenu);
  if (!typ) return null;
  if (typ === 'pdf_scanne') contenu = contenu.includes('\n') ? contenu.slice(contenu.indexOf('\n') + 1) : '';
  const reco = ['pdf_scanne', 'image', 'audio'].includes(typ);
  const brut = typ === 'diaporama' ? contenu.split('\n---\n').join('\n') : contenu;
  const segs = []; let total = 0;
  for (let l of brut.split('\n')) {
    l = l.trim();
    if (!l) continue;
    total++;
    if (reco && RE_PERDU.test(l)) continue;
    let conf = CONFIANCE[typ];
    if (reco && l.includes('??')) { conf = 0.5; l = l.replace(/\s*\?\?\s*/g, ' ').trim(); }
    segs.push({ texte: l, confiance: conf });
  }
  return { type: typ, segments: segs, couverture: total ? arrondi(segs.length / total, 2) : 0.0 };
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
  let contenu;
  if (etapes.includes('restructurer') && ctx.modele && ctx.assistant) { res.etapes.push('restructurer'); contenu = rendre(ctx.modele, cr, t); }
  else contenu = `# ${sujet}\n\n${texte}\n`;
  if (etapes.includes('verifier')) {
    res.etapes.push('verifier');
    res.douteux = segs.filter((s) => s.confiance < SEUIL_DOUTE).map((s) => s.texte);
    if (res.douteux.length || res.couverture < 1) {
      contenu += `\n## ${t('rendu.a_verifier')}\n\n`;
      contenu += segs.filter((s) => s.confiance < SEUIL_DOUTE).map((s) => `- ${t('rendu.passage_douteux', { texte: s.texte, pct: arrondi(s.confiance * 100) })}\n`).join('');
      if (res.couverture < 1) contenu += `- ${t('rendu.couverture', { pct: arrondi(res.couverture * 100) })}\n`;
    }
  }
  let statut = 'valide';
  if (etapes.includes('valider')) {
    res.etapes.push('valider');
    if (res.confiance < (tr.seuil ?? 0.8) || res.couverture < 1) statut = 'a_valider';
  } else statut = 'a_valider';
  const a = ctx.assistant;
  if (a != null && a.ecriture !== 'ecrire_projet') statut = 'a_valider';
  const nom = nomFichier(ctx.nommage || tr.nommage, cr);
  if (etapes.includes('ranger')) res.etapes.push('ranger');
  Object.assign(res, { statut, dossier, note: { titre: sujet, fichier: `${dossier}/${nom}`, contenu } });
  if (etapes.includes('compresser')) { res.etapes.push('compresser'); res.compression = { apres_jours: tr.compresser_jours ?? 30, annulable: true }; }
  return res;
}
