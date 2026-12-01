// L'agent RÉVISEUR, partie pure — jumeau de projets/revisions/reviseur/reviseur.py (B1 à B6, mêmes résultats).
// B1 file de dépôt (3 voies, empreinte) · B2 la nuit, un à la fois · B3 transcription fidèle, langue d'origine ·
// B4 classement, « À classer » sans bloquer · B5 une note par chapitre, tout cité · B6 validation « moyen ».
import * as DM from './depot.js';
import { isoJour, jourNum } from '../../../moteur/dates.js';

export const REGLAGES_REVISEUR = {
  reviseur_validation: 'moyen', reviseur_seuil_moyenne: 0.80, reviseur_seuil_minimum: 0.60, reviseur_seuil_classement: 0.5,
  reviseur_fenetre: ['00:00', '05:45'], reviseur_par_tour: 1, reviseur_fiche_lignes: 15,
};
export const SEUILS_VALIDATION = { moyen: [0.80, 0.60], strict: [0.90, 0.75] };
export const VOIES = ['matiere', 'general', 'page'];
export const A_CLASSER = 'À classer';
const PARENTHESES = /[()[\]]/g;
export const TYPES = { pdf: 'pdf', m4a: 'audio', mp3: 'audio', wav: 'audio', ogg: 'audio', png: 'capture', jpg: 'photo', jpeg: 'photo',
  heic: 'photo', pptx: 'diaporama', ppt: 'diaporama', key: 'diaporama', docx: 'word', doc: 'word', txt: 'texte', md: 'texte' };
export const COULEURS = { plan: 'gris', definitions: 'bleu', formules: 'violet', exemples: 'vert', dates: 'orange', points: 'gris' };
export const NOMS_SECTIONS = { plan: 'Plan', definitions: 'Définitions', formules: 'Formules', exemples: 'Exemples', dates: 'Dates', points: 'Points importants' };
const ens = (s) => new Set(s.split(' '));
export const MOTS_LANGUES = {
  fr: ens('le la les des est et une dans du qui que pour sur en au'),
  en: ens('the is and of to in a that it for are with this was have'),
  es: ens('el los las es y una que por con para del se como son'),
  de: ens('der die das und ist nicht ein eine mit zu von den auf sind'),
  it: ens('il lo gli di che è e un una per con sono non della'),
};

export const r4 = (x) => Math.floor(x * 10000 + 0.5) / 10000;
export const reglages = (r) => ({ ...REGLAGES_REVISEUR, ...(r || {}) });
export const mots = (texte) => (texte || '').toLowerCase().split(/[^\p{L}\p{N}_À-ÿ']+/u).filter(Boolean);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------- B1 · la file de dépôt
export function typeDe(nom) {
  const ext = nom.includes('.') ? nom.split('.').pop().toLowerCase() : '';
  const t = TYPES[ext] || 'texte';
  return t === 'photo' && nom.toLowerCase().includes('capture') ? 'capture' : t;
}
export function entree(chemin, empreinte, voie, deposeLe, taille = 0) {
  if (!VOIES.includes(voie)) throw new Error(`voie inconnue : ${voie}`);
  const parties = chemin.replace(/\\/g, '/').split('/');
  const matiere = voie === 'matiere' && parties.length > 2 && parties[1] === '00_Depot' ? parties[0] : null;
  const nom = parties[parties.length - 1];
  return { id: empreinte.slice(0, 12), empreinte, chemin, nom, type: typeDe(nom), voie, matiere, depose_le: deposeLe, taille,
    statut: 'en_attente', historique: [] };
}
export function ajouter(file, e) {
  if (file.some((x) => x.empreinte === e.empreinte)) return [file, false];
  return [file.concat([e]), true];
}
export const passer = (file, id, statut, quand, infos = {}) => file.map((x) => (x.id === id
  ? { ...x, statut, ...infos, historique: x.historique.concat([{ quand, statut }]) } : x));

// ---------------------------------------------------------------- B2 · la nuit
export function dansFenetre(heure, [debut, fin]) { return debut <= fin ? debut <= heure && heure < fin : heure >= debut || heure < fin; }
export function aTraiter(file, maintenant, r, force = false) {
  r = reglages(r);
  if (!force && !dansFenetre(maintenant.slice(11, 16), r.reviseur_fenetre)) return [];
  return file.filter((x) => x.statut === 'en_attente').sort((a, b) => cmp(a.depose_le, b.depose_le) || cmp(a.id, b.id))
    .slice(0, r.reviseur_par_tour).map((x) => x.id);
}

// ---------------------------------------------------------------- B3 · transcription fidèle
export function langue(texte) {
  const m = mots(texte), scores = {};
  for (const [l, s] of Object.entries(MOTS_LANGUES)) scores[l] = m.filter((x) => s.has(x)).length;
  let meilleure = null;
  for (const l of Object.keys(scores).sort()) if (meilleure === null || scores[l] > scores[meilleure]) meilleure = l;
  return scores[meilleure] > 0 ? meilleure : 'fr';
}
export function fidelite(segs) {
  const confs = segs.map((s) => s.confiance);
  return { segments: segs.length, a_verifier: segs.reduce((n, s) => n + s.incertitudes.length, 0),
    moyenne: confs.length ? r4(confs.reduce((a, b) => a + b, 0) / confs.length) : 1.0, minimum: confs.length ? Math.min(...confs) : 1.0,
    langue: langue(segs.map((s) => s.brut).join(' ')) };
}

// ---------------------------------------------------------------- B4 · classement
export function classer(e, texte, matieres, chapitres = {}, r) {
  r = reglages(r);
  const m = new Set(mots(texte + ' ' + e.nom.replace(/-/g, ' ').replace(/_/g, ' ')));
  let matiere, conf;
  if (e.matiere) { matiere = e.matiere; conf = 1.0; } else {
    const scores = Object.entries(matieres).map(([nom, cles]) => [cles.filter((k) => m.has(k.toLowerCase())).length / Math.max(1, cles.length), nom])
      .sort((a, b) => (b[0] - a[0]) || cmp(a[1], b[1]));
    const top = scores.length ? scores[0] : [0.0, A_CLASSER];
    const egalite = scores.length > 1 && scores[1][0] === top[0];
    [matiere, conf] = top[0] > 0 && !egalite ? [top[1], r4(top[0])] : [A_CLASSER, 0.0];
  }
  let chapitre = A_CLASSER, confCh = 0.0;
  for (const titre of (chapitres || {})[matiere] || []) {
    const t = new Set(mots(titre).filter((x) => !MOTS_LANGUES.fr.has(x)));
    const c = t.size ? [...t].filter((x) => m.has(x)).length / t.size : 0.0;
    if (c > confCh) { chapitre = titre; confCh = r4(c); }
  }
  if (confCh < r.reviseur_seuil_classement) chapitre = A_CLASSER;
  const aClasser = matiere === A_CLASSER || chapitre === A_CLASSER || (!e.matiere && conf < r.reviseur_seuil_classement);
  const dossier = matiere === A_CLASSER ? `${A_CLASSER}/` : `${matiere}/` + (chapitre === A_CLASSER ? '' : `${chapitre}/`);
  return { matiere, chapitre, confiance: conf, confiance_chapitre: confCh, a_classer: aClasser, dossier };
}

// ---------------------------------------------------------------- B5 · une note restructurée par chapitre
export function restructurerChapitre(matiere, chapitre, documents, r) {
  r = reglages(r);
  const sections = Object.fromEntries(Object.keys(NOMS_SECTIONS).map((k) => [k, []]));
  const glossaire = [], vus = new Set(), nonIntegres = [], langues = [];
  for (const d of [...documents].sort((a, b) => cmp(a.nom, b.nom))) {
    const rs = DM.restructurer({ nom: d.nom }, d.segs);
    langues.push(langue(d.segs.map((s) => s.brut).join(' ')));
    for (const k of Object.keys(sections)) for (const x of rs.sections[k]) sections[k].push({ source: `${d.nom}#${x.id}`, texte: x.texte });
    for (const g of rs.glossaire) {
      if (!vus.has(DM.cle(g.terme))) { vus.add(DM.cle(g.terme)); glossaire.push({ terme: g.terme, definition: g.definition, source: `${d.nom}#${g.id}` }); }
    }
    nonIntegres.push(...rs.non_integres.map((i) => `${d.nom}#${i}`));
  }
  let origine = 'fr';
  if (langues.length) {
    const compte = (l) => langues.filter((x) => x === l).length;
    origine = null;
    for (const l of [...new Set(langues)].sort()) if (origine === null || compte(l) > compte(origine)) origine = l;
  }
  const net = (t) => DM.nettoyerMarques(t);
  const explications = glossaire.map((g) => ({ terme: g.terme, texte: `En clair : « ${g.terme} », c'est ${net(g.definition).replace(/\.+$/, '')}.`, source: g.source }));
  const fiche = [...sections.definitions, ...sections.formules, ...sections.dates, ...sections.points].map((x) => x.texte).slice(0, r.reviseur_fiche_lignes);
  const carte = { centre: chapitre, branches: Object.entries(sections).filter(([k, v]) => v.length && k !== 'plan')
    .map(([k, v]) => ({ nom: NOMS_SECTIONS[k], couleur: COULEURS[k], feuilles: v.map((x) => net(x.texte).slice(0, 60)) })) };
  const questions = glossaire.map((g) => ({ question: `Qu'est-ce que : ${g.terme} ?`, reponse: net(g.definition), source: g.source }))
    .concat(sections.formules.map((x) => ({ question: 'Complète : ' + net(x.texte).split('=')[0].split('→')[0].trim() + ' …', reponse: net(x.texte), source: x.source })));
  const traductions = origine === 'fr' ? [] : sections.exemples.map((x) => ({ source: x.source, texte: x.texte, traduction: 'à traduire (modèle local, la nuit)' }));
  const cites = [...new Set(Object.values(sections).flatMap((v) => v.map((x) => x.source)))].sort();
  return { matiere, chapitre, langue: origine, fichiers: documents.map((d) => d.nom).sort(), sections, glossaire, explications, fiche,
    carte_mentale: carte, questions, traductions, couleurs: COULEURS, cites, non_integres: nonIntegres };
}
export function couvertureChapitre(documents, note) {
  const tous = new Set(documents.flatMap((d) => d.segs.map((s) => `${d.nom}#${s.id}`)));
  const pris = new Set([...note.cites, ...note.non_integres]);
  const repris = [...tous].filter((x) => pris.has(x)).length;
  return { segments: tous.size, repris, manquants: [...tous].filter((x) => !pris.has(x)).sort(), taux: tous.size ? r4(repris / tous.size) : 1.0 };
}
export function mdChapitre(note) {
  const callout = { bleu: 'info', violet: 'abstract', vert: 'example', orange: 'warning', gris: 'note' };
  const l = ['---', `matiere: ${note.matiere}`, `chapitre: ${note.chapitre}`, `langue: ${note.langue}`, `fichiers: [${note.fichiers.join(', ')}]`, '---', '',
    `# ${note.chapitre}`, ''];
  for (const [k, nom] of Object.entries(NOMS_SECTIONS)) {
    if (note.sections[k].length) l.push(`> [!${callout[COULEURS[k]]}] ${nom}`, ...note.sections[k].map((x) => `> - ${x.texte} (${x.source})`), '');
  }
  if (note.explications.length) l.push('## Explication simple', '', ...note.explications.map((x) => `- ${x.texte} (${x.source})`), '');
  l.push('## Fiche (une page)', '', ...note.fiche.map((x) => `- ${x}`), '');
  if (note.glossaire.length) l.push('## Glossaire', '', ...note.glossaire.map((g) => `- **${g.terme}** : ${g.definition} (${g.source})`), '');
  l.push('## Carte mentale', '', '```mermaid', 'mindmap', `  root((${note.chapitre}))`);
  for (const b of note.carte_mentale.branches) l.push(`    ${b.nom}`, ...b.feuilles.map((f) => '      ' + f.replace(PARENTHESES, ' ').trim()));
  l.push('```', '');
  if (note.questions.length) l.push('## Questions', '', ...note.questions.map((q) => `- ${q.question} (${q.source})`), '');
  if (note.traductions.length) l.push('## Exemples et traduction', '', ...note.traductions.map((t) => `- ${t.texte} → ${t.traduction} (${t.source})`), '');
  if (note.non_integres.length) l.push('## Éléments non intégrés', '', ...note.non_integres.map((x) => `- ${x}`), '');
  return l.join('\n').replace(/\s+$/, '') + '\n';
}

// ---------------------------------------------------------------- B6 · relecture et validation automatique
export function validation(segs, r) {
  r = reglages(r);
  const f = fidelite(segs), niveau = r.reviseur_validation;
  if (niveau === 'aucune') return { statut: 'à relire', raisons: ['validation automatique désactivée'], mesure: f };
  const [moy, mini] = niveau === 'moyen' ? [r.reviseur_seuil_moyenne, r.reviseur_seuil_minimum] : SEUILS_VALIDATION[niveau];
  const raisons = [];
  if (f.a_verifier) raisons.push(`${f.a_verifier} passage(s) à vérifier`);
  if (f.moyenne < moy) raisons.push(`confiance moyenne ${DM.pourcent(f.moyenne)} % < ${DM.pourcent(moy)} %`);
  if (f.minimum < mini) raisons.push(`un passage à ${DM.pourcent(f.minimum)} % < ${DM.pourcent(mini)} %`);
  return { statut: raisons.length ? 'à relire' : 'validée', raisons, mesure: f };
}
export function aRelire(documents) {
  return documents.flatMap((d) => d.segs.flatMap((s) => s.incertitudes.map((i) => ({ fichier: d.nom, segment: s.id, mot: i.mot, lu: i.lu, options: i.options, confiance: i.confiance }))))
    .sort((a, b) => (a.confiance - b.confiance) || cmp(a.fichier, b.fichier) || cmp(a.segment, b.segment) || (a.mot - b.mot));
}

// ---------------------------------------------------------------- B7 · compression des originaux (30 jours après validation)
export const COMPRESSION = { compression_delai_jours: 30, compression_pdf: false, compression_types: ['photo', 'capture', 'audio', 'diaporama'] };
export function planCompression(file, maintenant, r) {
  r = { ...COMPRESSION, ...(r || {}) };
  const res = [];
  for (const e of file) {
    if (e.compresse || e.garder) continue;
    if (e.statut !== 'traite' || e.a_verifier) continue;
    if (!r.compression_types.includes(e.type) && !(e.type === 'pdf' && r.compression_pdf)) continue;
    const h = [...e.historique].reverse().find((x) => x.statut === 'traite');
    if (!h) continue;
    const echeance = isoJour(jourNum(h.quand.slice(0, 10)) + r.compression_delai_jours);
    res.push({ id: e.id, nom: e.nom, echeance, etat: maintenant.slice(0, 10) >= echeance ? 'a_compresser' : 'annulable' });
  }
  return res;
}
export function verifierCompression(avant, apres) {
  const ok = apres.taille < avant.taille && apres.type === avant.type && JSON.stringify(apres.dimensions) === JSON.stringify(avant.dimensions)
    && apres.duree === avant.duree;
  return { ok, gain: avant.taille ? r4(1 - apres.taille / avant.taille) : 0.0 };
}

// ---------------------------------------------------------------- B8 · nommage des notes (tout est réglable)
export const PRESETS_NOMMAGE = {
  simple: { cours: '{chapitre}', transcription: 'Transcriptions/{fichier}', seance: 'Séances/{date} {chapitre}' },
  numerote: { cours: '{numero} │ {chapitre} — Cours', transcription: '{numero} │ {chapitre} — Transcription {fichier}', seance: '{numero} │ {chapitre} — Séance du {date}' },
};
const INTERDITS = /[\\:*?"<>|]/g;
export function nommer(typeNote, contexte, r = {}) {
  const choix = r.nommage_notes || 'simple';
  const modeles = { ...(PRESETS_NOMMAGE[choix] || PRESETS_NOMMAGE.simple), ...(r.nommage_modeles || {}) };
  const valeurs = { chapitre: '', fichier: '', date: '', matiere: '', numero: '00', ...Object.fromEntries(Object.entries(contexte).map(([k, v]) => [k, String(v)])) };
  if ('fichier' in contexte) valeurs.fichier = valeurs.fichier.includes('.') ? valeurs.fichier.slice(0, valeurs.fichier.lastIndexOf('.')) : valeurs.fichier;
  const nom = modeles[typeNote].replace(/\{(\w+)\}/g, (_, k) => valeurs[k]);
  return nom.split('/').map((m) => m.replace(INTERDITS, '-').trim()).join('/');
}

// ---------------------------------------------------------------- B9 · la séance regénérée depuis les sources
export function seanceDepuisSources(note, duree = 60, date = '') {
  const quiz = Math.min(duree, Math.max(5, Math.trunc(duree / 6 + 0.5)));
  const net = (t) => DM.nettoyerMarques(t);
  const questions = note.questions.slice(0, 8);
  const exercices = note.sections.formules.map((x) => ({ consigne: `Applique : ${net(x.texte)}`, source: x.source }))
    .concat(note.sections.exemples.map((x) => ({ consigne: `Refais l'exemple sans regarder : ${net(x.texte)}`, source: x.source })))
    .concat(note.glossaire.map((g) => ({ consigne: `Explique avec tes mots : ${g.terme}`, source: g.source }))).slice(0, 6);
  const l = ['---', `matiere: ${note.matiere}`, `chapitre: ${note.chapitre}`, `date: ${date}`, 'origine: regeneree depuis les sources', '---', '',
    `# Séance · ${note.chapitre}`, '', `Durée : ${duree} min = ${quiz} min de quiz + ${duree - quiz} min d'exercices.`, '',
    `## Quiz (${quiz} min, sans regarder le cours)`, ''];
  l.push(...(questions.length ? questions.map((q, i) => `${i + 1}. ${q.question} (${q.source})`) : ['- (aucune question : la note du chapitre est vide)']));
  l.push('', `## Exercices (${duree - quiz} min)`, '');
  l.push(...(exercices.length ? exercices.map((x, i) => `${i + 1}. ${x.consigne} (${x.source})`) : ['- (aucun exercice tiré des sources)']));
  l.push('', '## Réponses du quiz', '', ...questions.map((q) => `- ${q.reponse}`));
  return { quiz, exercices_min: duree - quiz, questions, exercices,
    sources: [...new Set([...questions.map((q) => q.source), ...exercices.map((x) => x.source)])].sort(), markdown: l.join('\n').replace(/\s+$/, '') + '\n' };
}
