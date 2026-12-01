// Dépôt de documents — jumeau de projets/revisions/reviseur/depot_moteur.py (lecture, transcription, restructuration, couverture).
import * as L from '../../../moteur/langage.js';
import { fnv1a, reglages } from '../../../moteur/commun.js';

export const LEVIERS = ['lev_preparation', 'lev_contexte', 'lev_recoupement', 'lev_deux_passes', 'lev_lectures_multiples', 'lev_dictionnaire', 'lev_cloud'];
export const NOMS_LEVIERS = { lev_preparation: "préparation de l'image", lev_contexte: 'contexte de la matière', lev_recoupement: 'recoupement des sources',
  lev_deux_passes: 'deux passes', lev_lectures_multiples: 'lectures multiples', lev_dictionnaire: 'dictionnaire personnel', lev_cloud: 'modèle plus fort pour les morceaux incertains' };
export const ORDRE_TYPES = { pdf: 0, texte: 0, audio: 1, capture: 2, photo: 3 };
const HESITATIONS = new Set(['euh', 'bon', 'alors', 'ben', 'hum']);
const GAIN = { lev_preparation: 0.06, lev_contexte: 0.08, lev_recoupement: 0.12 };
const SEUIL_LECTURE = 0.6, BRUIT = 0.4, GAIN_CLOUD = 0.12;
const PONCT = ',.;:!?«»()"\'';
const ANNEE = /\b(1\d{3}|20\d{2})\b/;
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

const strip = (m, chars) => { let a = 0, b = m.length; while (a < b && chars.includes(m[a])) a++; while (b > a && chars.includes(m[b - 1])) b--; return m.slice(a, b); };
export const cle = (mot) => strip(L.normaliser(mot), PONCT);
export const pourcent = (x) => Math.floor(x * 100 + 0.5);
const bruit = (...m) => fnv1a(m.map(String).join('|')) / 4294967296;
const fixe2 = (x) => x.toFixed(2);

export function contexteLecture(doc, vocabulaire = [], autres = [], dictionnaire = null) {
  const voc = new Set(), rec = new Set();
  for (const t of vocabulaire) for (const m of t.split(/\s+/).filter(Boolean)) if (cle(m)) voc.add(cle(m));
  for (const t of autres) for (const m of t.split(/\s+/).filter(Boolean)) if (cle(m)) rec.add(cle(m));
  const dico = dictionnaire || { abreviations: {}, corrections: [] };
  const connus = new Set([...Object.keys(dico.abreviations || {}), ...(dico.corrections || []).map((c) => c.correct)]);
  return { vocabulaire: voc, recoupement: rec, dictionnaire: connus };
}

function lireMot(doc, seg, k, mot, passe, ctx, r, image) {
  const [v, l, confusions] = mot;
  let leff = l;
  if (r.lev_preparation && image) leff += GAIN.lev_preparation;
  if (r.lev_contexte && ctx.vocabulaire.has(cle(v))) leff += GAIN.lev_contexte;
  if (r.lev_recoupement && ctx.recoupement.has(cle(v))) leff += GAIN.lev_recoupement;
  if (r.lev_dictionnaire && ctx.dictionnaire.has(v)) leff = Math.max(leff, 0.9);
  if (!confusions.length || leff + (bruit(doc, seg, k, passe) - 0.5) * BRUIT >= SEUIL_LECTURE) return [v, leff];
  return [confusions[passe % confusions.length], leff];
}

export function lireSegment(doc, seg, ctx, r, sensible = false, consentement = false) {
  r = reglages(r);
  const image = doc.type === 'photo' || doc.type === 'capture';
  const passes = r.lev_lectures_multiples ? 3 : 1;
  return seg.mots.map((mot, k) => {
    const [v, l, conf] = mot;
    const lectures = []; let leff = l;
    for (let p = 0; p < passes; p++) { let lu; [lu, leff] = lireMot(doc.nom, seg.id, k, mot, p, ctx, r, image); lectures.push(lu); }
    let options = [];
    for (const x of lectures) if (!options.includes(x)) options.push(x);
    const nb = (x) => lectures.filter((y) => y === x).length;
    options = options.map((x, i) => [x, i]).sort((a, b) => (nb(b[0]) - nb(a[0])) || (a[1] - b[1])).map((x) => x[0]);
    let meilleur = options[0], confiance, incertain;
    if (passes > 1) { confiance = nb(meilleur) / passes; incertain = options.length > 1; }
    else { confiance = Math.min(0.99, leff + (bruit(doc.nom, seg.id, k, 'auto') - 0.5) * 0.3); incertain = conf.length > 0 && confiance < r.seuil_incertain; }
    const litteral = r.lev_deux_passes && conf.length && leff < 0.35 ? '[?]' : meilleur;
    if (incertain) {
      if (leff >= 0.3 && !options.includes(v)) options.push(v);
      for (const x of conf) if (!options.includes(x)) options.push(x);
      options = options.slice(0, 3);
    }
    let cloud = false;
    if (incertain && r.lev_cloud && consentement && !sensible) {
      cloud = true;
      if (l + GAIN_CLOUD + (bruit(doc.nom, seg.id, k, 'cloud') - 0.5) * 0.2 >= SEUIL_LECTURE) { meilleur = v; incertain = false; confiance = 0.9; options = [v]; }
    }
    if (!conf.length) confiance = 1.0;
    return { lu: meilleur, vrai: v, options: incertain ? options : [meilleur], confiance, incertain, litteral, cloud };
  });
}

export function segmentsDuDoc(doc) {
  if (doc.type === 'audio') return doc.minutes.map((s, k) => ({ ...s, page: null, minute: k }));
  return doc.pages.flatMap((page, p) => page.map((s) => ({ ...s, page: p + 1 })));
}
export const lireDocument = (doc, ctx, r, sensible = false, consentement = false) =>
  segmentsDuDoc(doc).map((s) => ({ seg: s, mots: lireSegment(doc, s, ctx, reglages(r), sensible, consentement) }));
export const texteLu = (lecture) => lecture.flatMap((x) => x.mots.map((m) => m.lu)).join(' ');

export function mesureLecture(lecture) {
  const mots = lecture.flatMap((x) => x.mots), erreurs = mots.filter((m) => m.lu !== m.vrai), inc = mots.filter((m) => m.incertain).length;
  return { mots: mots.length, erreurs: erreurs.length, silencieuses: erreurs.filter((m) => !m.incertain).length, incertains: inc,
    cloud: mots.filter((m) => m.cloud).length, taux_erreur: mots.length ? erreurs.length / mots.length : 0.0, taux_incertains: mots.length ? inc / mots.length : 0.0 };
}

export const marqueur = (m) => `⚠[${m.options.join('|')} · ${pourcent(m.confiance)} %]`;

export function transcrire(doc, lecture) {
  return lecture.map(({ seg: s, mots }) => {
    let texte = mots.map((m) => (m.incertain ? marqueur(m) : m.lu)).join(' ');
    const brut = mots.map((m) => m.lu).join(' ');
    if (s.rature) texte = `~~${s.rature}~~ ` + texte;
    const confs = mots.map((m) => m.confiance);
    return { id: s.id, page: s.page ?? null, texte: texte.trim(), brut: brut.trim(), litteral: mots.map((m) => m.litteral).join(' ').trim(),
      confiance: confs.length ? Math.min(...confs) : 1.0, titre: !!s.titre, marge: !!s.marge, schema: s.schema ?? null, zone: s.zone ?? null,
      rature: s.rature ?? null, incertitudes: mots.map((m, k) => ({ mot: k, lu: m.lu, options: m.options, confiance: m.confiance, inc: m.incertain }))
        .filter((x) => x.inc).map(({ inc, ...x }) => x) };
  });
}

export const heure = (id) => id.slice(1).replace(/-/g, ':');

export function mdTranscription(doc, segs, titreRestructure, statut = 'à relire') {
  const conf = segs.length ? Math.min(...segs.map((s) => s.confiance)) : 1.0;
  const l = ['---', 'type: transcription', `source: "[[Sources/${doc.nom}]]"`, `matiere: ${doc.matiere}`, `chapitre: ${doc.chapitre}`,
    `cours: ${doc.cours ?? ''}`, `date: ${doc.date ?? ''}`, `confiance: ${fixe2(conf)}`, `statut: ${statut}`, 'modifiee_par_kayd: non',
    `restructure: "[[${titreRestructure}]]"`, '---', '', `# Transcription — ${doc.nom}`, ''];
  let page = null;
  for (const s of segs) {
    if (doc.type === 'audio') l.push(`## ${heure(s.id)}`, '');
    else if (s.page !== page) { page = s.page; l.push(`## Page ${page}`, ''); }
    if (s.schema) l.push(`*(schéma)* ${s.schema} ![[Sources/${doc.nom}]] ^${s.id}`);
    else if (s.marge) l.push(`> Marge : ${s.texte} ^${s.id}`);
    else if (s.titre) l.push(`**${s.texte}** ^${s.id}`);
    else l.push(`${s.texte} ^${s.id}`);
    l.push('');
  }
  const incs = segs.flatMap((s) => s.incertitudes.map((i) => [s.id, i]));
  l.push('## Incertitudes', '');
  if (incs.length) {
    l.push('| Repère | Lu | Options | Confiance |', '|---|---|---|---|');
    for (const [sid, i] of incs) l.push(`| ^${sid} | ${i.lu} | ${i.options.join(' / ')} | ${pourcent(i.confiance)} % |`);
  } else l.push('Aucune : tout a été lu avec assurance.');
  return l.join('\n') + '\n';
}

export function classer(s) {
  const b = s.brut, n = cle(b), mots = b.split(/\s+/).filter((m) => m && cle(m));
  if (s.schema || (s.marge && mots.length)) return 'points';
  if (!mots.length || mots.every((m) => HESITATIONS.has(cle(m))) || (L.mots(b).length < 2 && !s.titre)) return 'non_integres';
  if (s.titre) return 'plan';
  if (['exemple', 'ex ', 'par exemple'].some((x) => n.startsWith(x))) return 'exemples';
  if (/\d/.test(b) && (b.includes('=') || b.includes('→'))) return 'formules';
  const ns = n.split(/\s+/).filter(Boolean);
  if (ANNEE.test(b) || JOURS.some((j) => ns.includes(j) || ns.includes(j + ','))) return 'dates';
  if ((b.includes(' : ') && b.split(' : ')[0].split(/\s+/).filter(Boolean).length <= 3) || n.includes(' est le ') || n.includes(' est la ')) return 'definitions';
  return 'points';
}

function terme(s) {
  const b = s.brut;
  if (b.includes(' : ')) {
    const i = b.indexOf(' : '), gauche = b.slice(0, i), droite = b.slice(i + 3);
    if (cle(gauche) === 'definition' || cle(gauche) === 'def') {
      const n = droite.includes(' est ') ? droite.split(' est ')[0] : droite;
      return [strip(n, PONCT + ' '), droite];
    }
    return [strip(gauche, PONCT + ' '), droite];
  }
  const i = b.indexOf(' est ');
  return i < 0 ? [strip(b, PONCT + ' '), ''] : [strip(b.slice(0, i), PONCT + ' '), b.slice(i + 5)];
}

export function restructurer(doc, segs, proches = [], r) {
  r = reglages(r);
  const sections = { plan: [], definitions: [], formules: [], exemples: [], dates: [], points: [], non_integres: [] };
  for (const s of segs) {
    let texte = s.schema ? `(schéma) ${s.schema}` : s.texte;
    if (s.marge) texte = `(marge) ${texte}`;
    sections[classer(s)].push({ id: s.id, texte, segment: s });
  }
  const glossaire = [];
  for (const x of sections.definitions) { const [t, d] = terme(x.segment); x.terme = t; glossaire.push({ terme: t, definition: d.trim(), id: x.id }); }
  const fiche = sections.definitions.map((x) => x.texte).concat(sections.formules.map((x) => x.texte), sections.dates.map((x) => x.texte),
    sections.points.filter((x) => !x.segment.schema).map((x) => x.texte)).slice(0, 10);
  const cites = [...new Set(Object.entries(sections).filter(([k]) => k !== 'non_integres').flatMap(([, v]) => v.map((x) => x.id)))].sort();
  return { sections, glossaire, fiche, proches: [...proches], cites, non_integres: sections.non_integres.map((x) => x.id) };
}

export const titreRestructure = (doc) => `${doc.chapitre} — ${doc.nom.slice(0, doc.nom.lastIndexOf('.'))} (restructuré)`;
export const titreTranscription = (doc) => `${doc.nom.slice(0, doc.nom.lastIndexOf('.'))} (transcription)`;

export function mdRestructure(doc, rs, segs, statut = 'à relire') {
  const conf = segs.length ? Math.min(...segs.map((s) => s.confiance)) : 1.0, S = rs.sections;
  const l = ['---', 'type: restructure', `matiere: ${doc.matiere}`, `chapitre: ${doc.chapitre}`, `source: "[[Sources/${doc.nom}]]"`,
    `transcription: "[[${titreTranscription(doc)}]]"`, `page_ou_minute: ${rs.cites.join(', ')}`, `confiance: ${fixe2(conf)}`, `statut: ${statut}`,
    'modifiee_par_kayd: non', '---', '', `# ${titreRestructure(doc)}`, ''];
  const bloc = (nom, items, fmt) => { if (items.length) l.push(`## ${nom}`, '', ...items.map(fmt), ''); };
  bloc('Plan', S.plan, (x) => `- ${x.texte} (^${x.id})`);
  bloc('Définitions', S.definitions, (x) => `- **${x.terme}** : ${x.texte} (^${x.id})`);
  bloc('Formules', S.formules, (x) => `- \`${x.texte}\` (^${x.id})`);
  bloc('Exemples', S.exemples, (x) => `- ${x.texte} (^${x.id})`);
  bloc('Dates', S.dates, (x) => `- ${x.texte} (^${x.id})`);
  bloc('Points clés', S.points, (x) => `- ${x.texte} (^${x.id})`);
  l.push('## Fiche de synthèse', '', ...rs.fiche.map((t, k) => `${k + 1}. ${t}`), '');
  if (rs.glossaire.length) l.push('## Glossaire', '', ...rs.glossaire.map((g) => `- **${g.terme}** : ${g.definition}`), '');
  if (rs.proches.length) l.push('## Notes proches', '', ...rs.proches.map((t) => `- [[${t}]]`), '');
  l.push('## Éléments non intégrés', '');
  if (S.non_integres.length) l.push(...S.non_integres.map((x) => `- ^${x.id} : « ${x.texte} »`)); else l.push('- (aucun)');
  return l.join('\n') + '\n';
}

export function couverture(segs, rs) {
  const ids = segs.map((s) => s.id), vus = new Set([...rs.cites, ...rs.non_integres]);
  const orphelins = ids.filter((i) => !vus.has(i));
  return { total: ids.length, repris: ids.filter((i) => rs.cites.includes(i)).length, non_integres: rs.non_integres.length, orphelins,
    taux: ids.length ? (ids.length - orphelins.length) / ids.length : 1.0 };
}

const BLOC = /^(.*?)\s*\^([A-Za-z0-9-]+)\s*$/;
export function segmentsMd(md) {
  const res = {};
  for (const ligne of md.split('\n')) { const m = BLOC.exec(ligne); if (m) res[m[2]] = m[1].trim(); }
  return res;
}
export function differences(avant, apres) {
  const a = segmentsMd(avant), b = segmentsMd(apres);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort().filter((i) => a[i] !== b[i]).map((i) => ({ id: i, avant: a[i] ?? null, apres: b[i] ?? null }));
}
export const nettoyerMarques = (t) => t.replace(/⚠\[([^\]|·]+)[^\]]*\]/g, '$1').split('**').join('').split('> Marge : ').join('').trim();
export function correctionsApprises(diffs) {
  const res = [];
  for (const d of diffs) {
    if (!d.avant || !d.apres) continue;
    const av = nettoyerMarques(d.avant).split(/\s+/).filter(Boolean), ap = nettoyerMarques(d.apres).split(/\s+/).filter(Boolean);
    if (av.length === ap.length) av.forEach((x, i) => { if (x !== ap[i]) res.push({ segment: d.id, lu: x, correct: ap[i] }); });
    else res.push({ segment: d.id, lu: av.join(' '), correct: ap.join(' ') });
  }
  return res;
}
export function miseAJourProposee(rs, diffs, restructureModifiee) {
  const touches = new Map(diffs.map((d) => [d.id, d])), changements = [];
  for (const [nom, items] of Object.entries(rs.sections)) for (const x of items) {
    if (touches.has(x.id)) changements.push({ section: nom, id: x.id, avant: x.texte, apres: nettoyerMarques(touches.get(x.id).apres || '') });
  }
  return { mode: restructureModifiee ? 'seulement les changements' : 'mise à jour du Restructuré', changements };
}
export function validationAuto(segs, r) {
  r = reglages(r);
  if (!r.validation_auto) return false;
  return !segs.some((s) => s.incertitudes.length) && (segs.length ? Math.min(...segs.map((s) => s.confiance)) : 1) >= r.seuil_validation_auto;
}
export function cartes(doc, rs) {
  const res = rs.glossaire.map((g) => ({ id: `${doc.nom}#${g.id}`, question: `Qu'est-ce que : ${g.terme} ?`, reponse: nettoyerMarques(g.definition) }));
  for (const x of rs.sections.formules) {
    res.push({ id: `${doc.nom}#${x.id}`, question: 'Complète la formule : ' + nettoyerMarques(x.texte).split('→')[0].trim() + ' → …', reponse: nettoyerMarques(x.texte) });
  }
  return res;
}
export const prochaineRevision = (stabilite, reussi) => (reussi ? Math.floor(stabilite * 2.5 * 100 + 0.5) / 100 : 1.0);
