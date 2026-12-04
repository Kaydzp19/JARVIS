// Actions sur les DONNÉES : dépôt de fichiers et « Traiter maintenant », À valider, planning, rêve, services importés.
import { t } from './i18n.js';
import { cfg, don, donnees, journal, appliquer } from './etat.js';
import { executer, lisible, typeDe } from './noyau/traitement.js';
import { mettre, retirer as retirerBlob } from './fichiers.js';
import { modelesFournis } from './noyau/modeles.js';
import { lireIcs, planifier, comparer, lundi } from './noyau/planificateur.js';
import { rever } from './noyau/cerveau.js';
import { lireCsv } from './noyau/widgets.js';
import { appliquerProposition } from './noyau/operations.js';
import { copie } from './noyau/outils.js';

let n = 0;
const nid = (p) => `${p}-${Date.now().toString(36)}-${++n}`;
const maintenant = () => new Date().toISOString().slice(0, 16);
export const sphere = { activer() {} };

export function deposer(projet, fichier) {
  donnees((d) => d.depot.push({ id: nid('f'), projet, nom: fichier.nom, contenu: fichier.contenu, dossier: fichier.dossier || '', date: maintenant() }));
  journal('journal.depose', { nom: fichier.nom });
}
/**
 * Un fichier choisi ou glissé (objet File). Lisible (.txt .md .csv .json .ics) → file de traitement ;
 * accepté mais pas encore lisible ici (PDF, image, son, diaporama, Word) → rangé tel quel dans le projet ;
 * type inconnu → « À classer ». Renvoie « file », « non_lu » ou « a_classer ».
 */
export async function deposerFichier(projet, f) {
  if (lisible(f.name)) { deposer(projet, { nom: f.name, contenu: await f.text() }); return 'file'; }
  if (typeDe(f.name)) {
    const id = nid('b'); await mettre(id, f);
    donnees((d) => d.fichiers.push({ id, projet, nom: f.name, taille: f.size, type: typeDe(f.name), mime: f.type || '', date: maintenant() }));
    journal('journal.range_non_lu', { nom: f.name });
    return 'non_lu';
  }
  donnees((d) => d.a_classer.push({ id: nid('c'), projet, nom: f.name, raison: 'type_inconnu', date: maintenant() }));
  return 'a_classer';
}
export async function retirerFichier(id) {
  await retirerBlob(id);
  donnees((d) => { d.fichiers = d.fichiers.filter((x) => x.id !== id); });
}
/** Données d'un projet supprimé : notes, propositions, file, fichiers rangés (et leur contenu dans le navigateur). */
export function oublierProjet(pid) {
  const ids = don().fichiers.filter((x) => x.projet === pid).map((x) => x.id);
  donnees((d) => { for (const k of ['notes', 'a_valider', 'a_classer', 'depot', 'fichiers']) d[k] = d[k].filter((x) => x.projet !== pid); delete d.plans[pid]; });
  ids.forEach((id) => retirerBlob(id).catch(() => {}));
}

/** Passe chaque fichier en attente du projet dans ses traitements (dépôt ou manuel). Renvoie les résultats. */
export function traiterMaintenant(projetId) {
  const c = cfg(), p = c.projets.find((x) => x.id === projetId);
  const trs = c.traitements.filter((x) => x.projet === projetId && x.declencheur !== 'nuit');
  const fichiers = don().depot.filter((f) => f.projet === projetId);
  const res = [];
  if (!trs.length || !fichiers.length) return res;
  sphere.activer(2);
  donnees((d) => {
    for (const f of fichiers) {
      for (const tr of trs) {
        const a = c.assistants.find((x) => x.id === tr.assistant) || null;
        const m = [...modelesFournis(t), ...c.modeles_sortie].find((x) => x.id === tr.modele) || null;
        const r = executer(tr, f, { date: maintenant().slice(0, 10), projet: p.nom, assistant: a, modele: m, nommage: m ? m.nommage : null }, t);
        res.push({ fichier: f.nom, traitement: tr.nom, ...r });
        if (r.statut === 'a_classer' || r.statut === 'non_lu') d.a_classer.push({ id: nid('c'), projet: projetId, nom: f.nom, raison: r.raison, date: maintenant() });
        else {
          const note = { id: nid('n'), projet: projetId, titre: r.note.titre, contenu: r.note.contenu, fichier: r.note.fichier, dossier: r.dossier, date: maintenant(), douteux: r.douteux, couverture: r.couverture };
          if (r.statut === 'valide') d.notes.push(note);
          else d.a_valider.push({ id: nid('v'), type: 'note', projet: projetId, note, date: maintenant() });
        }
        d.journal.unshift({ date: maintenant(), cle: 'journal.traite', vars: { nom: f.nom, statut: t(`statut.${r.statut}`) } });
      }
    }
    d.depot = d.depot.filter((f) => f.projet !== projetId);
  });
  return res;
}

export function proposer(proposition, resume) {
  donnees((d) => d.a_valider.push({ id: nid('v'), type: 'configuration', proposition, resume, date: maintenant() }));
}
export function valider(id) {
  const it = don().a_valider.find((x) => x.id === id);
  if (!it) return [];
  if (it.type === 'configuration') {
    let nouvelle;
    if (it.proposition.reglages) { nouvelle = copie(cfg()); Object.assign(nouvelle.reglages.apparence, it.proposition.reglages.apparence || {}); }
    else [nouvelle] = appliquerProposition(cfg(), it.proposition);
    const errs = appliquer(nouvelle, { cle: 'histo.valide', vars: { nom: it.resume || '' } });
    if (errs.length) return errs;
  } else donnees((d) => d.notes.push(it.note), true);
  donnees((d) => { d.a_valider = d.a_valider.filter((x) => x.id !== id); });
  journal('journal.valide', { nom: it.resume || (it.note && it.note.titre) || '' });
  return [];
}
export function refuser(id) {
  donnees((d) => { d.a_valider = d.a_valider.filter((x) => x.id !== id); });
  journal('journal.refuse', {});
}

/** Planning d'un projet pour la semaine du premier bloc du calendrier. Garde les déplacements manuels. */
export function planifierProjet(projetId) {
  const c = cfg(), regles = c.regles.filter((r) => r.projet === projetId);
  if (!regles.length) return null;
  const ancien = (don().plans[projetId] || {}).seances || [];
  const manuels = ancien.filter((s) => s.manuel);
  let seances = [];
  for (const cal of new Set(regles.map((r) => r.calendrier))) {
    const calendrier = c.calendriers.find((x) => x.id === cal); if (!calendrier) continue;
    const blocs = lireIcs(calendrier.contenu);
    const autres = c.calendriers.filter((x) => x.id !== cal).flatMap((x) => lireIcs(x.contenu));
    if (!blocs.length) continue;
    const rs = regles.filter((r) => r.calendrier === cal);
    seances = seances.concat(planifier(rs, blocs, autres, lundi(blocs[0].debut.slice(0, 10)), manuels.filter((m) => rs.some((r) => r.id === m.regle))));
  }
  const diff = comparer(ancien, seances);
  donnees((d) => { d.plans[projetId] = { seances, precedent: ancien }; });
  return diff;
}
export function deplacerSeance(projetId, index, debut) {
  donnees((d) => {
    const p = d.plans[projetId]; if (!p) return;
    const s = p.seances[index], duree = (Date.parse(s.fin + 'Z') - Date.parse(s.debut + 'Z'));
    p.precedent = copie(p.seances);
    s.debut = debut; s.fin = new Date(Date.parse(debut + 'Z') + duree).toISOString().slice(0, 16); s.manuel = true;
  });
}
export function annulerPlan(projetId) {
  donnees((d) => { const p = d.plans[projetId]; if (p && p.precedent) { p.seances = p.precedent; p.precedent = null; } });
}

/** Le rêve automatique : une fois par jour, à l'ouverture de JARVIS après l'heure choisie (rien ne tourne page fermée). */
export function reverSiLHeure() {
  const r = cfg().modules.cerveau.reglages, d = don(), now = new Date();
  const heure = now.toTimeString().slice(0, 5), jour = now.toISOString().slice(0, 10);
  if (!r.reve_actif || !d.notes.length || heure < r.reve_heure || (d.nuit && d.nuit.date.slice(0, 10) >= jour)) return null;
  return reverMaintenant();
}
export function reverMaintenant() {
  const plafond = cfg().modules.cerveau.reglages.reve_plafond;
  const r = rever(don().notes, plafond);
  sphere.activer(3);
  donnees((d) => { d.liens = r.liens; d.nuit = { date: maintenant(), relues: r.relues, liens: r.liens.length }; });
  journal('journal.reve', { n: r.relues, l: r.liens.length });
  return r;
}

/** Importe des données : CSV/JSON → lignes {date, valeur} ; Markdown → notes du projet. */
export function importerService(s) {
  const map = s.correspondance || {};
  let lignes = [];
  if (s.type === 'csv') lignes = lireCsv(s.contenu);
  else if (s.type === 'json') { try { let d = JSON.parse(s.contenu); if (!Array.isArray(d)) d = Object.values(d).find(Array.isArray) || []; lignes = d; } catch { lignes = []; } }
  if (s.type === 'markdown') {
    const parts = String(s.contenu || '').split(/\n(?=# )/).filter((x) => x.trim());
    donnees((d) => { for (const p of parts) { const titre = p.split('\n')[0].replace(/^#\s*/, '').trim() || s.nom; d.notes.push({ id: nid('n'), projet: s.projet, titre, contenu: p, date: maintenant() }); } });
    journal('journal.importe', { nom: s.nom, n: parts.length });
    return parts.length;
  }
  const rows = lignes.map((l) => ({ date: String(l[map.date] ?? ''), valeur: l[map.valeur] ?? '' }));
  donnees((d) => { d.services[s.id] = rows; });
  journal('journal.importe', { nom: s.nom, n: rows.length });
  return rows.length;
}
