// Planificateur adaptatif des révisions — jumeau de noyau/regions/planif.py (mêmes plans, mêmes opérations).
import { fnv1a, q } from './commun.js';
import { norm, rapprocherMatiere } from './seance.js';

export const PLANIF = {
  poids_proximite: 3.0, poids_coefficient: 1.0, poids_ecart: 1.5, poids_tendance: 1.0, poids_couverture: 1.0, poids_oubli: 1.5,
  lever: '07:00', lever_weekend: '09:00', coucher: '22:30', marge_sommeil: 30,
  repas: [['12:00', '13:30'], ['19:30', '20:15']], jours_off: [], pas_avant_cours: true,
  max_minutes_jour: 0, max_minutes_semaine: 60, max_minutes_weekend: 180, max_seances_jour: 3, duree_min: 15, pause: 10,
  blocs_travail: 'travail|étude|etude|devoirs|révision|revision|bloc', sommeil: [], forme: {},
  horizon_jours: 7, seuil_besoin: 0.25, seances_max_chapitre: 3,
  journee_entiere: 'souple', calendriers_exclus: [], eviter_meme_matiere: true,
  stabilite: true, derniere_ligne_droite: true, autonomie: 2,
  quota_calendrier: 20, alerte_min: 15, delai_intouchable_min: 60, echeances: false,
};
export const TYPES = {
  complete: { libelle: 'séance complète', deroule: [['quiz', 10], ['lecture', 10], ['exercices', 40]] },
  exercices: { libelle: 'exercices', deroule: [['exercices', 40]] },
  quiz: { libelle: 'quiz', deroule: [['quiz', 20]] },
  lecture: { libelle: 'lecture', deroule: [['lecture', 20]] },
  rattrapage: { libelle: 'rattrapage', deroule: [['quiz', 10], ['lecture', 10], ['exercices', 40]] },
  derniere_ligne_droite: { libelle: 'dernière ligne droite', deroule: [['quiz', 10], ['fiche', 20]] },
};
export const FACTEURS = ['proximite', 'coefficient', 'ecart', 'tendance', 'couverture', 'oubli'];
export const NIVEAUX = { 1: 'Je propose, tu valides tout', 2: "J'ajoute ; tu valides les déplacements et suppressions",
  3: "J'ajoute et je déplace ; tu valides les suppressions", 4: 'Pilote automatique (dans les quotas)' };
export const reglagesPlanif = (s) => ({ ...PLANIF, ...(s || {}) });

const fdiv = (a, b) => Math.floor(a / b);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const cmpT = (a, b) => { for (let i = 0; i < a.length; i++) { const c = cmp(a[i], b[i]); if (c) return c; } return 0; };
const trierPar = (l, cle) => [...l].sort((x, y) => cmpT(cle(x), cle(y)));
const p2 = (n) => String(n).padStart(2, '0');

export function jourNum(iso) {
  let y = +iso.slice(0, 4); const m = +iso.slice(5, 7), d = +iso.slice(8, 10);
  y -= m <= 2 ? 1 : 0;
  const era = fdiv(y >= 0 ? y : y - 399, 400), yoe = y - era * 400;
  const doy = fdiv(153 * (m + (m > 2 ? -3 : 9)) + 2, 5) + d - 1;
  const doe = yoe * 365 + fdiv(yoe, 4) - fdiv(yoe, 100) + doy;
  return era * 146097 + doe - 719468;
}
export function isoJour(n) {
  const z = n + 719468, era = fdiv(z >= 0 ? z : z - 146096, 146097), doe = z - era * 146097;
  const yoe = fdiv(doe - fdiv(doe, 1460) + fdiv(doe, 36524) - fdiv(doe, 146096), 365), y = yoe + era * 400;
  const doy = doe - (365 * yoe + fdiv(yoe, 4) - fdiv(yoe, 100)), mp = fdiv(5 * doy + 2, 153);
  const d = doy - fdiv(153 * mp + 2, 5) + 1, m = mp + (mp < 10 ? 3 : -9);
  return `${String(y + (m <= 2 ? 1 : 0)).padStart(4, '0')}-${p2(m)}-${p2(d)}`;
}
export const jourSemaine = (n) => (((n + 3) % 7) + 7) % 7;
export const mn = (h) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
export const hhmm = (m) => `${p2(fdiv(m, 60))}:${p2(m % 60)}`;
export const instant = (iso) => [jourNum(iso.slice(0, 10)), iso.length > 10 ? mn(iso.slice(11, 16)) : 0];
export const absolu = (iso) => { const [j, m] = instant(iso); return j * 1440 + m; };
const borner = (x, a = 0.0, b = 1.0) => (x < a ? a : x > b ? b : x);
export const hex8 = (t) => fnv1a(t).toString(16).padStart(8, '0');
const somme = (l) => l.reduce((a, b) => a + b, 0);

export function moyennes(notes) {
  let s = 0.0, sc = 0.0, c = 0.0;
  for (const n of notes) { s += n.note * 20.0 / n.sur * n.coefficient; sc += n.moyenne_classe * 20.0 / n.sur * n.coefficient; c += n.coefficient; }
  return c ? [s / c, sc / c] : [null, null];
}
function joursDepuis(historique, matiere, chapitre, aujourdHui) {
  const faits = historique.filter((h) => h.matiere === matiere && norm(h.chapitre) === norm(chapitre) && h.fait);
  if (!faits.length) return null;
  const dernier = trierPar(faits, (h) => [h.date]).at(-1);
  let j = aujourdHui - jourNum(dernier.date);
  if (dernier.ressenti === 'difficile') j += 7; else if (dernier.ressenti === 'facile') j = Math.max(0, j - 3);
  return j;
}
export function candidats(pronote, dossiers, existants, historique, aujourdHui) {
  const res = [], vus = [], alertes = [];
  const vu = (d, n) => vus.some(([a, b]) => a === d && b === n);
  const cours = trierPar(pronote.contenu_cours || [], (c) => [c.date, c.titre]);
  for (const ev of trierPar(pronote.evaluations || [], (e) => [e.date, e.id])) {
    if (jourNum(ev.date) < aujourdHui) continue;
    const [dossier] = rapprocherMatiere(ev.matiere, dossiers);
    if (dossier === null) { alertes.push(`⚠ matière « ${ev.matiere} » sans dossier dans le coffre : contrôle non planifié`); continue; }
    let chapitres = [...(ev.chapitres || [])], devine = false;
    if (!chapitres.length) {
      chapitres = cours.filter((c) => c.matiere === ev.matiere).map((c) => c.titre).slice(-1); devine = true;
      if (chapitres.length) alertes.push(`⚠ contrôle de ${dossier} du ${ev.date} : chapitre non précisé, je suppose « ${chapitres[0]} »`);
    }
    for (const ch of chapitres) {
      if (vu(dossier, norm(ch))) continue;
      vus.push([dossier, norm(ch)]);
      res.push({ matiere: dossier, pronote: ev.matiere, chapitre: ch, controle: { id: ev.id, date: ev.date, type: ev.type ?? null, coefficient: ev.coefficient ?? 1 }, devine });
    }
  }
  for (const m of pronote.matieres || []) {
    const derniers = cours.filter((c) => c.matiere === m).map((c) => c.titre);
    const [dossier] = rapprocherMatiere(m, dossiers);
    if (!derniers.length || dossier === null) continue;
    const n0 = norm(derniers.at(-1));
    if (vus.some(([d, n]) => d === dossier && (n0.includes(n) || n.includes(n0)))) continue;
    vus.push([dossier, n0]);
    res.push({ matiere: dossier, pronote: m, chapitre: derniers.at(-1), controle: null, devine: false });
  }
  return [res, alertes];
}
export function besoin(c, pronote, existants, historique, aujourdHui, r) {
  const notes = trierPar((pronote.notes || []).filter((n) => n.matiere === c.pronote), (n) => [n.date]);
  const [eleve, classe] = moyennes(notes), f = {};
  let d;
  if (c.controle) { d = jourNum(c.controle.date) - aujourdHui; f.proximite = borner(1.0 - (d - 1) / 13.0); f.coefficient = borner(c.controle.coefficient / 3.0); }
  else { d = null; f.proximite = 0.0; f.coefficient = borner(1.0 / 3.0); }
  f.ecart = eleve === null ? 0.5 : borner(0.5 + (classe - eleve) / 8.0);
  if (notes.length >= 2) {
    const prec = notes.slice(0, -1).map((n) => n.note * 20.0 / n.sur), last = notes.at(-1);
    f.tendance = borner(0.5 - (last.note * 20.0 / last.sur - somme(prec) / prec.length) / 8.0);
  } else f.tendance = 0.5;
  const couvert = (existants[c.matiere] || []).some((t) => norm(t).includes(norm(c.chapitre)));
  f.couverture = couvert ? 0.3 : 1.0;
  const j = joursDepuis(historique, c.matiere, c.chapitre, aujourdHui);
  f.oubli = j === null ? 1.0 : j / (j + 7.0);
  const total = somme(FACTEURS.map((k) => r['poids_' + k]));
  const score = total ? somme(FACTEURS.map((k) => r['poids_' + k] * f[k])) / total : 0.0;
  const contributions = Object.fromEntries(FACTEURS.map((k) => [k, total ? r['poids_' + k] * f[k] / total : 0.0]));
  const phrases = {
    proximite: d !== null ? `contrôle dans ${d} jour${d && d > 1 ? 's' : ''}` : 'pas de contrôle prévu',
    coefficient: c.controle ? `coefficient ${c.controle.coefficient}` : 'coefficient habituel',
    ecart: eleve !== null && eleve < classe ? 'moyenne sous celle de la classe' : 'moyenne au niveau de la classe',
    tendance: f.tendance > 0.5 ? 'notes en baisse' : 'notes stables ou en hausse',
    couverture: !couvert ? 'pas encore de note de révision' : 'déjà une note de révision',
    oubli: j === null ? 'jamais révisé' : `révisé il y a ${j} jour${j > 1 ? 's' : ''}`,
  };
  const top = trierPar(FACTEURS, (k) => [-q(contributions[k]), FACTEURS.indexOf(k)]).slice(0, 2);
  return { score, facteurs: f, contributions, jours_controle: d, raison: top.map((k) => phrases[k]).join(' ; '), phrases };
}
export function besoins(pronote, dossiers, existants, historique, aujourdHui, r) {
  const [cands, alertes] = candidats(pronote, dossiers, existants, historique, aujourdHui);
  const res = cands.map((c) => ({ ...c, ...besoin(c, pronote, existants, historique, aujourdHui, r), id: hex8(c.matiere + '|' + norm(c.chapitre)) }));
  return [trierPar(res, (x) => [-q(x.score), x.id]), alertes];
}

function soustraire(intervalles, a, b) {
  const res = [];
  for (const [x, y] of intervalles) {
    if (b <= x || a >= y) res.push([x, y]);
    else { if (a > x) res.push([x, a]); if (b < y) res.push([b, y]); }
  }
  return res;
}
export function minutesMax(jour, r) {
  const base = r.max_minutes_jour || (jourSemaine(jour) >= 5 ? r.max_minutes_weekend : r.max_minutes_semaine);
  return Math.trunc(base * (r.forme[isoJour(jour)] ?? 1.0) + 1e-9);
}
export const estBlocTravail = (e, r) => !!r.blocs_travail && !e.jarvis && new RegExp(r.blocs_travail, 'i').test(e.titre || '');
export function blocsTravail(jour, evenements, r) {
  const res = [];
  for (const e of evenements) {
    if (r.calendriers_exclus.includes(e.calendrier_nom) || e.journee || !estBlocTravail(e, r)) continue;
    const [j0, m0] = instant(e.debut), [j1, m1] = instant(e.fin);
    if (j0 <= jour && jour <= j1) res.push([j0 === jour ? m0 : 0, j1 === jour ? m1 : 1440]);
  }
  return trierPar(res, (x) => [x[0], x[1]]);
}
export function occupations(jour, pronote, evenements, r, figees = []) {
  const blocs = [], souples = [], js = jourSemaine(jour);
  const semaine = pronote.semaine ? jourNum(pronote.semaine) : null, cours = [];
  for (const c of pronote.edt || []) {
    if (c.date) { if (jourNum(c.date) !== jour || c.statut === 'annulé') continue; } // cours daté (vrai Pronote)
    else if (c.jour !== js) continue; // semaine type (faux Pronote)
    else if (semaine !== null && semaine + c.jour === jour && c.statut === 'annulé') continue;
    cours.push(c);
    blocs.push([mn(c.debut) - r.pause, mn(c.fin) + r.pause, `cours de ${c.matiere.toLowerCase()}`]);
  }
  if (cours.length && r.pas_avant_cours) blocs.push([0, Math.min(...cours.map((c) => mn(c.debut))), 'avant les cours']);
  for (const [a, b] of r.repas) blocs.push([mn(a), mn(b), 'repas']);
  for (const e of evenements) {
    if (r.calendriers_exclus.includes(e.calendrier_nom) || e.disponibilite === 'libre' || e.jarvis || estBlocTravail(e, r)) continue;
    const [j0, m0] = instant(e.debut), [j1, m1] = instant(e.fin);
    if (e.journee) { if (j0 <= jour && jour <= j1) souples.push(`journée « ${e.calendrier_nom} »`); continue; }
    if (j1 < jour || j0 > jour) continue;
    blocs.push([(j0 === jour ? m0 : 0) - r.pause, (j1 === jour ? m1 : 1440) + r.pause, `agenda ${e.calendrier_nom}`]);
  }
  for (const [d0, d1] of r.sommeil) {
    const [j0, m0] = instant(d0), [j1, m1] = instant(d1);
    if (j0 <= jour && jour <= j1) blocs.push([j0 === jour ? m0 : 0, j1 === jour ? m1 : 1440, 'sommeil']);
  }
  for (const s of figees) {
    const [j, m] = instant(s.debut);
    if (j === jour) blocs.push([m, m + s.duree + r.pause, `séance ${s.verrou ? 'verrouillée' : 'figée'}`]);
  }
  return [blocs, souples];
}
export function fenetre(jour, r, maintenant) {
  const js = jourSemaine(jour);
  if (r.jours_off.includes(js)) return null;
  let debut = mn(js >= 5 ? r.lever_weekend : r.lever);
  const fin = mn(r.coucher) - r.marge_sommeil, [jn, mnow] = instant(maintenant);
  if (jour < jn) return null;
  if (jour === jn) debut = Math.max(debut, fdiv(mnow + r.delai_intouchable_min + 4, 5) * 5);
  return fin > debut ? [debut, fin] : null;
}
export function creneauxLibres(jour, pronote, evenements, r, maintenant, figees = []) {
  const f = fenetre(jour, r, maintenant), [blocs, souples] = occupations(jour, pronote, evenements, r, figees);
  if (f === null || (souples.length && r.journee_entiere === 'bloquant')) return [[], blocs, souples];
  let libres = [f];
  for (const [a, b] of trierPar(blocs, (x) => [x[0], x[1], x[2]])) libres = soustraire(libres, a, b);
  const up = (a) => fdiv(a + 4, 5) * 5;
  return [libres.filter(([a, b]) => b - up(a) >= r.duree_min).map(([a, b]) => [up(a), b]), blocs, souples];
}

export function typeSeance(longueur, demande, jour, r) {
  if (demande.rattrapage) return longueur >= 60 ? ['rattrapage', 60] : longueur >= 30 ? ['rattrapage', 30] : null;
  const ctrl = demande.controle;
  if (r.derniere_ligne_droite && ctrl && jourNum(ctrl.date) - jour === 1) return longueur >= 30 ? ['derniere_ligne_droite', 30] : null;
  if (longueur >= 60) return ['complete', 60];
  if (longueur >= 40) return ['exercices', 40];
  if (longueur >= r.duree_min) return [demande.revise ? 'quiz' : 'lecture', Math.min(20, longueur)];
  return null;
}
export function deroule(type, duree) {
  if (type === 'rattrapage' && duree < 60) return [['quiz', 10], ['lecture', 10], ['exercices', duree - 20]];
  if (type === 'quiz' || type === 'lecture') return [[type, duree]];
  return TYPES[type].deroule.map((x) => [...x]);
}
function voisinsOk(jourSeances, debut, fin, matiere, r) {
  if (!r.eviter_meme_matiere) return true;
  const avant = jourSeances.filter((s) => s._fin <= debut), apres = jourSeances.filter((s) => s._debut >= fin);
  if (avant.length && trierPar(avant, (s) => [s._debut]).at(-1).matiere === matiere) return false;
  if (apres.length && trierPar(apres, (s) => [s._debut])[0].matiere === matiere) return false;
  return true;
}
export function chargeOk(jourSeances, duree, r, souple = false, jour = null) {
  const cap = jour !== null ? minutesMax(jour, r) : (r.max_minutes_jour || r.max_minutes_semaine);
  const maxi = souple && r.journee_entiere === 'souple' ? 1 : r.max_seances_jour;
  if (jourSeances.length >= maxi) return [false, `déjà ${jourSeances.length} séance${jourSeances.length > 1 ? 's' : ''} ce jour-là (maximum ${maxi})`];
  const total = somme(jourSeances.map((s) => s.duree)) + duree;
  if (total > cap) return [false, `${total} min de révision ce jour-là (maximum ${cap})`];
  return [true, ''];
}
const seanceDe = (d, jour, debut, type, duree, k) => ({ id: d.id, matiere: d.matiere, chapitre: d.chapitre, debut: `${isoJour(jour)}T${hhmm(debut)}`,
  fin: `${isoJour(jour)}T${hhmm(debut + duree)}`, duree, type, deroule: deroule(type, duree), score: d.score, raison: d.raison, verrou: false,
  statut: 'prevue', controle: d.controle, ordre: k, _debut: debut, _fin: debut + duree });
const dld = (d, r) => !!(r.derniere_ligne_droite && d.controle && d.n > 1 && d.k === d.n - 1);

export function demandes(listeBesoins, historique, aujourdHui, r) {
  const res = [];
  for (const b of listeBesoins) {
    if (b.score < r.seuil_besoin) continue;
    const n = Math.min(r.seances_max_chapitre, 1 + (b.score >= 0.5 ? 1 : 0) + (b.score >= 0.7 ? 1 : 0));
    for (let k = 0; k < n; k++) res.push({ id: `rev-${hex8(b.matiere + '|' + norm(b.chapitre) + '|' + k)}`, matiere: b.matiere, chapitre: b.chapitre,
      controle: b.controle, score: b.score, raison: b.raison, k, n, rattrapage: false, revise: b.facteurs.oubli < 1.0, cle: b.id });
  }
  for (const h of trierPar(historique, (h) => [h.date, h.id])) {
    if (h.fait) continue;
    if (historique.some((x) => x.fait && x.matiere === h.matiere && norm(x.chapitre) === norm(h.chapitre) && x.date > h.date)) continue;
    const b = listeBesoins.find((x) => x.matiere === h.matiere && norm(x.chapitre) === norm(h.chapitre)) ?? null;
    res.push({ id: `rev-r-${hex8(h.matiere + '|' + norm(h.chapitre) + '|' + h.date)}`, matiere: h.matiere, chapitre: h.chapitre,
      controle: b ? b.controle : null, score: b ? b.score : 0.5, raison: `rattrapage de la séance du ${h.date.slice(8, 10)}/${h.date.slice(5, 7)} (pas faite)`,
      k: 0, n: 1, rattrapage: true, revise: true, cle: b ? b.id : h.matiere });
  }
  return trierPar(res, (d) => [d.rattrapage ? 0 : 1, dld(d, r) ? 0 : 1, -q(d.score - (dld(d, r) ? 0.0 : 0.2 * d.k)), d.id]);
}

export function planifier(pronote, evenements, dossiers, existants, historique, maintenant, r = null, planPrecedent = null) {
  r = reglagesPlanif(r);
  const [aujourdHui, mNow] = instant(maintenant), tNow = aujourdHui * 1440 + mNow;
  const [listeBesoins, alertes] = besoins(pronote, dossiers, existants, historique, aujourdHui, r);
  const precedentes = (planPrecedent || {}).seances || [], figees = [];
  for (const s of precedentes) {
    if (s.verrou || s.statut !== 'prevue' || absolu(s.debut) < tNow + r.delai_intouchable_min) {
      if (absolu(s.debut) >= (aujourdHui - 1) * 1440 || s.verrou) figees.push({ ...s });
    }
  }
  const figeesId = new Set(figees.map((s) => s.id));
  const aPlacer = demandes(listeBesoins, historique, aujourdHui, r).filter((d) => !figeesId.has(d.id));
  const jours = Array.from({ length: r.horizon_jours }, (_, i) => aujourdHui + i);
  const libres = {}, blocs = {}, souples = {}, places = {}, preferes = {};
  for (const j of jours) {
    [libres[j], blocs[j], souples[j]] = creneauxLibres(j, pronote, evenements, r, maintenant, figees);
    preferes[j] = blocsTravail(j, evenements, r);
    places[j] = [];
    for (const s of figees) { const [jj, m] = instant(s.debut); if (jj === j) places[j].push({ ...s, _debut: m, _fin: m + s.duree }); }
  }
  const prec = Object.fromEntries(precedentes.map((s) => [s.id, s])), refus = [], parCle = {};
  for (const s of figees) (parCle[s.matiere + '|' + norm(s.chapitre)] ??= []).push(instant(s.debut)[0]);
  const idsAPlacer = new Set(aPlacer.map((d) => d.id)), reserves = new Map();
  if (r.stabilite) for (const s of precedentes) if (s.statut === 'prevue' && idsAPlacer.has(s.id)) { const [jr, mr] = instant(s.debut); reserves.set(s.id, [jr, mr, mr + s.duree + r.pause]); }
  const essayer = (d, j, debutMin = null, eviter = false, bloc = false) => {
    const souple = souples[j].length > 0, cands = [];
    libres[j].forEach(([a, b], i) => {
      let morceaux = bloc ? preferes[j].filter(([x, y]) => Math.min(b, y) > Math.max(a, x)).map(([x, y]) => [Math.max(a, x), Math.min(b, y)]) : [[a, b]];
      if (eviter) for (const [, [jr, x, y]] of trierPar([...reserves.entries()], (kv) => [kv[1][1], kv[1][2], kv[0]])) if (jr === j) morceaux = soustraire(morceaux, x, y);
      for (const [x, y] of morceaux) if (y - x >= r.duree_min) cands.push([i, x, y]);
    });
    for (const [i, a, b] of cands) {
      const a2 = debutMin === null ? a : Math.max(a, debutMin);
      if (debutMin !== null && !(a <= debutMin && debutMin < b)) continue;
      const t = typeSeance(b - a2, d, j, r);
      if (t === null) continue;
      const [ok, pourquoi] = chargeOk(places[j], t[1], r, souple, j);
      if (!ok) return [null, pourquoi];
      if (!voisinsOk(places[j], a2, a2 + t[1], d.matiere, r)) continue;
      return [[i, a2, t], ''];
    }
    return [null, libres[j].length ? 'aucun créneau libre assez long' : 'journée sans créneau libre'];
  };
  const placer = (d) => {
    const cle = d.matiere + '|' + norm(d.chapitre), deja = parCle[cle] || [];
    const limite = d.controle ? jourNum(d.controle.date) - 1 : jours.at(-1);
    let joursOk = jours.filter((j) => j <= limite && !deja.includes(j));
    if (dld(d, r) && joursOk.includes(limite)) joursOk = [limite, ...joursOk.filter((j) => j !== limite)];
    const p = prec[d.id], ordre = [];
    if (r.stabilite && p && p.statut === 'prevue') { const [jp, mp] = instant(p.debut); if (joursOk.includes(jp)) ordre.push(['garder', jp, mp]); }
    if (dld(d, r) && joursOk.includes(limite)) ordre.push(...['bloc', 'libre', 'tout'].filter((k) => k !== 'bloc' || preferes[limite].length).map((k) => [k, limite]));
    ordre.push(...joursOk.filter((j) => preferes[j].length).map((j) => ['bloc', j]), ...joursOk.map((j) => ['libre', j]), ...joursOk.map((j) => ['tout', j]));
    const raisons = []; let choix = null;
    for (const o of ordre) {
      if (o[0] === 'garder') {
        const [res] = essayer(d, o[1], o[2]);
        if (res && res[2][1] === p.duree && res[1] === o[2]) { choix = [o[1], res]; break; }
        continue;
      }
      const [res, pourquoi] = essayer(d, o[1], null, o[0] === 'libre' || o[0] === 'bloc', o[0] === 'bloc');
      if (res) { choix = [o[1], res]; break; }
      if (pourquoi && o[0] === 'tout') raisons.push(`${isoJour(o[1]).slice(8, 10)}/${isoJour(o[1]).slice(5, 7)} : ${pourquoi}`);
    }
    if (choix === null) {
      const pourquoi = !joursOk.length ? (d.controle ? "le contrôle est demain ou aujourd'hui : plus de jour libre avant" : 'plus de jour dans la fenêtre')
        : 'garde de charge ou de sommeil : ' + (raisons.length ? raisons.slice(0, 3).join('; ') : 'aucun créneau libre assez long');
      refus.push({ id: d.id, matiere: d.matiere, chapitre: d.chapitre, raison: pourquoi });
      return;
    }
    const [j, [i, a2, [type, duree]]] = choix, s = seanceDe(d, j, a2, type, duree, d.k);
    if (d.rattrapage) s.raison = d.raison;
    places[j].push(s);
    const [a, b] = libres[j][i];
    libres[j].splice(i, 1, ...[[a, a2], [a2 + duree + r.pause, b]].filter((x) => x[1] - x[0] >= r.duree_min));
    (parCle[cle] ??= []).push(j);
  };
  for (const d of aPlacer) { reserves.delete(d.id); placer(d); }
  let seances = [];
  for (const j of jours) seances.push(...places[j]);
  for (const s of figees) if (!jours.includes(instant(s.debut)[0])) seances.push({ ...s, _debut: 0, _fin: 0 });
  seances = trierPar(seances.map((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith('_')))), (s) => [s.debut, s.id]);
  const plan = { genere_le: maintenant, seances, refus, alertes,
    besoins: listeBesoins.map((b) => Object.fromEntries(['id', 'matiere', 'chapitre', 'score', 'facteurs', 'raison', 'controle'].map((k) => [k, b[k]]))),
    souples: Object.fromEntries(jours.filter((j) => souples[j].length).map((j) => [isoJour(j), souples[j]])) };
  plan.differences = comparer(planPrecedent, plan, blocs, listeBesoins, tNow, r);
  return plan;
}

export function comparer(ancien, nouveau, blocs, listeBesoins, tNow, r) {
  if (!ancien) return nouveau.seances.map((s) => ({ action: 'ajout', id: s.id, matiere: s.matiere, chapitre: s.chapitre, avant: null, apres: s.debut, raison: s.raison }));
  const av = Object.fromEntries(ancien.seances.map((s) => [s.id, s])), ap = Object.fromEntries(nouveau.seances.map((s) => [s.id, s]));
  const score = Object.fromEntries(listeBesoins.map((b) => [b.matiere + '|' + norm(b.chapitre), b.score])), res = [];
  const occupe = (s) => {
    const [j, m] = instant(s.debut);
    for (const [a, b, lib] of trierPar(blocs[j] || [], (x) => [x[0], x[1], x[2]])) if (a < m + s.duree && b > m && !lib.startsWith('séance')) return lib;
    return null;
  };
  for (const sid of [...new Set([...Object.keys(av), ...Object.keys(ap)])].sort(cmp)) {
    const a = av[sid], b = ap[sid];
    if (a && b) {
      if (a.debut === b.debut && a.duree === b.duree) continue;
      const lib = occupe(a);
      const raison = b.verrou && !a.verrou ? "tu as déplacé cette séance : elle est verrouillée" : lib ? `créneau désormais occupé (${lib})` : 'réorganisation selon les nouvelles priorités';
      res.push({ action: 'deplacement', id: sid, matiere: b.matiere, chapitre: b.chapitre, avant: a.debut, apres: b.debut, raison });
    } else if (b) res.push({ action: 'ajout', id: sid, matiere: b.matiere, chapitre: b.chapitre, avant: null, apres: b.debut, raison: b.raison });
    else if (absolu(a.debut) >= tNow && a.statut === 'prevue') {
      const cle = a.matiere + '|' + norm(a.chapitre);
      let raison;
      if (a.controle && jourNum(a.controle.date) * 1440 <= tNow) raison = 'le contrôle est passé';
      else if (!(cle in score)) raison = "chapitre plus à l'ordre du jour";
      else if (score[cle] < a.score) raison = `besoin plus faible (score ${Math.floor(a.score * 100 + 0.5)} → ${Math.floor(score[cle] * 100 + 0.5)})`;
      else { const lib = occupe(a); raison = lib ? `créneau désormais occupé (${lib}) et aucun autre créneau valable` : 'plus de place dans la semaine'; }
      res.push({ action: 'suppression', id: sid, matiere: a.matiere, chapitre: a.chapitre, avant: a.debut, apres: null, raison });
    }
  }
  return res;
}
export function appliquerAutonomie(differences, niveau) {
  const auto = { 1: [], 2: ['ajout'], 3: ['ajout', 'deplacement'], 4: ['ajout', 'deplacement', 'suppression'] }[niveau];
  return [differences.filter((d) => auto.includes(d.action)), differences.filter((d) => !auto.includes(d.action))];
}
const chevauche = (a, b) => a.debut.slice(0, 10) === b.debut.slice(0, 10) && absolu(a.debut) < absolu(b.fin) && absolu(b.debut) < absolu(a.fin);
export function planApplique(ancien, nouveau, niveau, r = null) {
  if (!ancien) return niveau >= 2 ? nouveau : { ...nouveau, seances: [] };
  r = reglagesPlanif(r);
  let [auto, attente] = appliquerAutonomie(nouveau.differences, niveau);
  const garder = new Set(attente.filter((d) => d.action === 'deplacement' || d.action === 'suppression').map((d) => d.id));
  const retirer = new Set(attente.filter((d) => d.action === 'ajout').map((d) => d.id));
  const av = Object.fromEntries(ancien.seances.map((s) => [s.id, s]));
  const changes = Object.fromEntries(auto.map((d) => [d.id, d]));
  let seances;
  for (;;) {
    const gardees = [...garder].sort(cmp).filter((i) => i in av).map((i) => av[i]);
    seances = nouveau.seances.filter((s) => !garder.has(s.id) && !retirer.has(s.id)).concat(gardees);
    let conflit = null;
    for (const s of trierPar(seances, (x) => [x.debut, x.id])) {
      if (!(s.id in changes)) continue;
      const jour = seances.filter((x) => x.debut.slice(0, 10) === s.debut.slice(0, 10));
      if (gardees.some((g) => g.id !== s.id && chevauche(s, g)) || jour.length > r.max_seances_jour || jour.reduce((a, x) => a + x.duree, 0) > minutesMax(jourNum(s.debut.slice(0, 10)), r)) { conflit = s.id; break; }
    }
    if (conflit === null) break;
    const d = changes[conflit]; delete changes[conflit];
    attente = attente.concat([{ ...d, raison: d.raison + ' (attend ta validation : une séance à valider occupe encore ce créneau)' }]);
    (conflit in av ? garder : retirer).add(conflit);
  }
  return { ...nouveau, seances: trierPar(seances, (s) => [s.debut, s.id]), propositions: attente };
}
export function deplacerParToi(plan, sid, debut, r = null) {
  r = reglagesPlanif(r);
  const s = plan.seances.find((x) => x.id === sid);
  if (!s) return [null, 'séance introuvable'];
  const [j, m] = instant(debut);
  const autres = plan.seances.filter((x) => x.id !== sid && instant(x.debut)[0] === j).map((x) => ({ ...x, _debut: instant(x.debut)[1], _fin: instant(x.debut)[1] + x.duree }));
  const [ok, pourquoi] = chargeOk(autres, s.duree, r, false, j);
  if (!ok) return [null, 'refusé (garde de charge) : ' + pourquoi];
  if (m + s.duree > mn(r.coucher) - r.marge_sommeil) return [null, `refusé (garde de sommeil) : la séance finirait après ${hhmm(mn(r.coucher) - r.marge_sommeil)}`];
  const n = { ...s, debut, fin: `${debut.slice(0, 10)}T${hhmm(m + s.duree)}`, verrou: true };
  return [{ ...plan, seances: trierPar(plan.seances.filter((x) => x.id !== sid).concat([n]), (x) => [x.debut, x.id]) }, ''];
}
export function enregistrerRetour(plan, historique, sid, fait, ressenti = null) {
  const s = plan.seances.find((x) => x.id === sid);
  const seances = plan.seances.map((x) => (x.id === sid ? { ...x, statut: fait ? 'faite' : 'pas_faite', ressenti } : x));
  return [{ ...plan, seances }, [...historique, { id: sid, matiere: s.matiere, chapitre: s.chapitre, date: s.debut.slice(0, 10), fait: !!fait, ressenti: fait ? ressenti : null }]];
}

const SUR = new Set('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.~');
const ENC = new TextEncoder();
export const encoder = (t) => [...t].map((ch) => (SUR.has(ch) ? ch : [...ENC.encode(ch)].map((b) => '%' + b.toString(16).toUpperCase().padStart(2, '0')).join(''))).join('');
export const lienObsidian = (coffre, chemin) => `obsidian://open?vault=${encoder(coffre)}&file=${encoder(chemin)}`;
export const uidEvenement = (sid) => `jarvis-${sid}`;
export function contenuEvenement(s, calendrier, coffre, note = null, r = null) {
  r = reglagesPlanif(r);
  const libelle = TYPES[s.type].libelle, lien = lienObsidian(coffre, note || s.matiere);
  return { uid: uidEvenement(s.id), calendrier, debut: s.debut, fin: s.fin, titre: `Révision : ${s.matiere}`, disponibilite: 'occupé',
    journee: false, notes: `${libelle[0].toUpperCase() + libelle.slice(1)} (${s.duree} min)\n${lien}`, url: lien, alerte_min: r.alerte_min, jarvis: true };
}
export const CHAMPS_EVENEMENT = new Set(['uid', 'calendrier', 'debut', 'fin', 'titre', 'disponibilite', 'journee', 'notes', 'url', 'alerte_min', 'jarvis']);
export function controleSensible(evt, pronote) {
  const pb = [];
  for (const k of Object.keys(evt)) if (!CHAMPS_EVENEMENT.has(k)) pb.push(`champ inattendu : ${k}`);
  const texte = ['titre', 'notes'].map((k) => String(evt[k] ?? '')).join(' '), n = norm(texte);
  if (/\d+([.,]\d+)?\s*\/\s*20\b/.test(texte)) pb.push('une note sur 20');
  for (const mot of ['moyenne', 'appreciation', 'absence', 'bulletin', 'coefficient', 'classe']) if (new RegExp(`\\b${mot}\\b`).test(n)) pb.push(`mot sensible : ${mot}`);
  for (const a of Object.values(pronote.appreciations || {})) if (norm(a) && n.includes(norm(a))) pb.push('une appréciation');
  for (const c of (pronote.contenu_cours || []).concat(pronote.pieces_jointes || [])) if (norm(c.texte).length >= 12 && n.includes(norm(c.texte).slice(0, 40))) pb.push('du contenu de cours');
  for (const nt of pronote.notes || []) if (new RegExp(`\\b${String(nt.note).replace('.', '[.,]')}\\s*(/|sur)\\s*${nt.sur}\\b`).test(texte)) pb.push('une note');
  return [...new Set(pb)].sort(cmp);
}
export function empreinte(evenements, calendriers) {
  const lignes = evenements.filter((e) => calendriers.includes(e.calendrier))
    .map((e) => ['uid', 'calendrier', 'debut', 'fin', 'titre', 'disponibilite'].map((k) => String(e[k] ?? '')).join('|')).sort(cmp);
  return hex8(lignes.join('\n'));
}
export function changementsUtilisateur(index, evenementsDedie) {
  const parUid = Object.fromEntries(evenementsDedie.map((e) => [e.uid, e])), deplacees = [], supprimees = [], nouvelIndex = {};
  for (const sid of Object.keys(index).sort(cmp)) {
    const ent = index[sid];
    if (ent.supprime_par_toi) { nouvelIndex[sid] = ent; continue; }
    const e = parUid[ent.uid];
    if (!e) { supprimees.push(sid); nouvelIndex[sid] = { ...ent, supprime_par_toi: true, propose: false }; }
    else if (e.debut !== ent.debut || e.fin !== ent.fin) { deplacees.push({ id: sid, debut: e.debut, fin: e.fin }); nouvelIndex[sid] = { ...ent, debut: e.debut, fin: e.fin }; }
    else nouvelIndex[sid] = ent;
  }
  return { deplacees, supprimees, index: nouvelIndex };
}
export function integrerChangements(plan, changements) {
  const dep = Object.fromEntries(changements.deplacees.map((d) => [d.id, d]));
  const seances = plan.seances.map((s) => (s.id in dep ? { ...s, debut: dep[s.id].debut, fin: dep[s.id].fin, duree: absolu(dep[s.id].fin) - absolu(dep[s.id].debut), verrou: true } : s));
  return { ...plan, seances: trierPar(seances, (s) => [s.debut, s.id]) };
}
export function operationsCalendrier(plan, index, evenementsDedie, maintenant, calendrier, coffre, r = null, notes = null, pronote = null) {
  r = reglagesPlanif(r);
  const tNow = absolu(maintenant), finFenetre = (instant(maintenant)[0] + r.horizon_jours) * 1440;
  const parUid = Object.fromEntries(evenementsDedie.map((e) => [e.uid, e]));
  let ops = []; const propositions = [], ignores = [], vues = new Set();
  for (const s of plan.seances) {
    if (s.statut !== 'prevue') continue;
    const t = absolu(s.debut);
    if (t < tNow || t >= finFenetre) continue;
    vues.add(s.id);
    const ent = index[s.id], evt = contenuEvenement(s, calendrier, coffre, (notes || {})[s.id], r);
    if (ent && ent.supprime_par_toi) {
      if (ent.debut === s.debut) ignores.push({ id: s.id, raison: "tu l'as supprimée : pas recréée au même endroit" });
      else if (!ent.propose) propositions.push({ op: 'proposer', id: s.id, evenement: evt, raison: 'tu avais supprimé cette séance : je te propose une seule fois un autre créneau' });
      continue;
    }
    if (!ent || !(ent.uid in parUid)) ops.push({ op: 'creer', id: s.id, evenement: evt });
    else if (ent.debut !== s.debut || ent.fin !== s.fin) {
      if (absolu(ent.debut) < tNow + r.delai_intouchable_min || t < tNow + r.delai_intouchable_min) ignores.push({ id: s.id, raison: "commence dans moins d'1 h : je n'y touche pas" });
      else ops.push({ op: 'deplacer', id: s.id, evenement: evt });
    } else if (parUid[ent.uid].url !== evt.url) ops.push({ op: 'deplacer', id: s.id, evenement: evt });
  }
  for (const sid of Object.keys(index).sort(cmp)) {
    const ent = index[sid];
    if (vues.has(sid) || ent.supprime_par_toi || !(ent.uid in parUid)) continue;
    if (plan.seances.some((s) => s.id === sid && s.statut !== 'prevue')) continue;
    if (absolu(ent.debut) < tNow + r.delai_intouchable_min) { ignores.push({ id: sid, raison: "passée ou dans moins d'1 h : je n'y touche pas" }); continue; }
    ops.push({ op: 'supprimer', id: sid, evenement: { uid: ent.uid, calendrier } });
  }
  if (r.echeances && pronote) {
    for (const ev of pronote.evaluations || []) {
      const sid = 'ech-' + ev.id;
      if (absolu(ev.date) < tNow || absolu(ev.date) >= finFenetre || sid in index) continue;
      const mats = [...new Set(plan.seances.map((s) => s.matiere))].sort(cmp);
      const [dossier] = rapprocherMatiere(ev.matiere, mats.length ? mats : [ev.matiere]);
      ops.push({ op: 'creer', id: sid, evenement: { uid: uidEvenement(sid), calendrier, debut: ev.date + 'T00:00', fin: ev.date + 'T23:59',
        titre: `Contrôle - ${dossier || ev.matiere}`, disponibilite: 'libre', journee: true, notes: '', url: '', alerte_min: r.alerte_min, jarvis: true } });
    }
  }
  return { operations: ops.slice(0, r.quota_calendrier), reportees: ops.slice(r.quota_calendrier), propositions, ignores };
}
export class HorsCalendrierDedie extends Error {}
export function gardeProprietaire(operations, index, evenementsDedie, calendrier) {
  const parUid = Object.fromEntries(evenementsDedie.map((e) => [e.uid, e])), uids = new Set(Object.values(index).map((e) => e.uid));
  for (const o of operations) {
    const e = o.evenement;
    if (e.calendrier !== calendrier) throw new HorsCalendrierDedie(`opération hors du calendrier dédié : ${e.calendrier}`);
    if (!e.uid.startsWith('jarvis-')) throw new HorsCalendrierDedie(`identifiant qui n'est pas à JARVIS : ${e.uid}`);
    if ((o.op === 'deplacer' || o.op === 'supprimer') && (!uids.has(e.uid) || !parUid[e.uid] || !parUid[e.uid].jarvis)) throw new HorsCalendrierDedie(`événement que JARVIS n'a pas créé : ${e.uid}`);
    if (o.op === 'creer' && e.uid in parUid) throw new HorsCalendrierDedie(`doublon : ${e.uid} existe déjà`);
  }
  return true;
}
export function appliquerOperations(evenementsDedie, index, operations, journalHeure) {
  const evts = Object.fromEntries(evenementsDedie.map((e) => [e.uid, { ...e }]));
  const idx = Object.fromEntries(Object.entries(index).map(([k, v]) => [k, { ...v }])), journal = [];
  const pourquoi = { creer: 'nouvelle séance planifiée', deplacer: 'séance replanifiée', supprimer: 'séance retirée du plan' };
  for (const o of operations) {
    const e = o.evenement;
    if (o.op === 'supprimer') { delete evts[e.uid]; delete idx[o.id]; }
    else { evts[e.uid] = { ...e }; idx[o.id] = { uid: e.uid, debut: e.debut, fin: e.fin }; }
    journal.push({ quand: journalHeure, qui: 'JARVIS', quoi: o.op, uid: e.uid, pourquoi: pourquoi[o.op] });
  }
  return [trierPar(Object.values(evts), (e) => [e.debut, e.uid]), idx, journal];
}
export const marquerProposition = (index, sid) => (sid in index ? { ...index, [sid]: { ...index[sid], propose: true } } : index);
