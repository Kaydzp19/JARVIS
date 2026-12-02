// Page RÉVISIONS : l'affichage. Tous les calculs viennent de revisions_calculs.js (vrais moteurs, testés dans Node).
import * as RC from './revisions_calculs.js';
import * as PL from '../moteur/planif.js';
import * as SE from '../moteur/seance.js';
import * as PN from '../moteur/pronote.js';
import * as AT from '../moteur/atelier.js';
import { activerHorsLigne } from '../../../js/hors_ligne.js';
import { chargerFixtures, pageTraitement } from './traitement.js';
import { chargerEleve, creerPlanning, pagesPlanning } from './planning.js';
import { jouerScenariosV5 } from './scenarios_v5.js';

const $ = (id) => document.getElementById(id);
const AV = '#8FA9C2', AP = '#FF8A3D';
const JOURS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const TYPES = { complete: 'séance complète (10 + 10 + 40 min)', exercices: 'exercices', quiz: 'quiz', lecture: 'lecture', rattrapage: 'rattrapage', derniere_ligne_droite: 'dernière ligne droite' };
const H0 = 8 * 60, H1 = 22 * 60, PX = 1.4;            // 1,4 px par minute : chaque bloc garde son texte entier (V6)
let FIX = null, PLAN = null, rubrique = 'aujourdhui';
let D = null, m = null, page = 'aujourdhui', jourChoisi = null, choisie = null, dernierMessage = null, scenarios = null, reel = null;

function el(tag, classe, texte) { const e = document.createElement(tag); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; }
function bouton(texte, f, classe = 'action') { const b = el('button', classe, texte); b.type = 'button'; b.addEventListener('click', f); return b; }
const jj = (iso) => `${JOURS[PL.jourSemaine(PL.jourNum(iso.slice(0, 10)))]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const heure = (iso) => iso.slice(11, 16).replace(':', ' h ');
function table(entetes, lignes, classes = []) {
  const t = el('table'), h = el('tr'); entetes.forEach((c) => h.appendChild(el('th', '', c))); t.appendChild(h);
  lignes.forEach((l) => { const tr = el('tr'); l.forEach((c, i) => tr.appendChild(el('td', classes[i] ? classes[i](c) : '', c == null ? '—' : String(c)))); t.appendChild(tr); });
  return t;
}
function carte(titre, ...enfants) { const c = el('section', 'carte'); c.appendChild(el('h2', '', titre)); enfants.flat().forEach((x) => x && c.appendChild(x)); return c; }
function message(texte, ok = true) { dernierMessage = { texte, ok }; }
function afficherMessage(conteneur) { if (dernierMessage) conteneur.appendChild(el('p', 'message ' + (dernierMessage.ok ? 'ok' : 'ko'), dernierMessage.texte)); }
function aValider() {
  const c = carte(`À valider · autonomie ${m.rp.autonomie} : ${PL.NIVEAUX[m.rp.autonomie]}`), sel = el('select');
  sel.setAttribute('aria-label', 'autonomie');
  [1, 2, 3, 4].forEach((n) => { const o = el('option', '', `${n} · ${PL.NIVEAUX[n]}`); o.value = n; if (n === m.rp.autonomie) o.selected = true; sel.appendChild(o); });
  sel.addEventListener('change', () => { RC.changerAutonomie(m, sel.value); message(`Autonomie ${sel.value} : ${PL.NIVEAUX[sel.value]}.`); rendre(); });
  c.appendChild(sel);
  if (!m.propositions.length) { c.appendChild(el('p', 'meta', 'Rien à valider.')); return c; }
  const o = el('ul', 'diff');
  m.propositions.forEach((x) => {
    const li = el('li', '', `${{ ajout: '[[+]]', deplacement: '⇄', suppression: '−' }[x.action]} ${x.matiere} · ${x.chapitre} ${x.avant ? jj(x.avant) + ' ' + heure(x.avant) : ''}${x.avant && x.apres ? ' → ' : ''}${x.apres ? jj(x.apres) + ' ' + heure(x.apres) : ''} `);
    li.appendChild(el('span', 'raison', '— ' + x.raison + ' '));
    li.appendChild(bouton('Valider', () => { const r = RC.valider(m, x.id); message(r.message, r.ok); rendre(); }, 'action ok'));
    li.appendChild(bouton('Refuser', () => { const r = RC.refuser(m, x.id); message(r.message, false); rendre(); }, 'action ko'));
    o.appendChild(li);
  });
  c.appendChild(o);
  return c;
}
function differences() {
  if (!m.differences || !m.differences.length) return el('p', '', 'Aucun changement de planning.');
  const o = el('ul', 'diff');
  m.differences.forEach((x) => {
    const li = el('li', '', `${{ ajout: '[[+]]', deplacement: '⇄', suppression: '−' }[x.action]} ${x.matiere} · ${x.chapitre} : ${x.avant ? jj(x.avant) + ' ' + heure(x.avant) : ''}${x.avant && x.apres ? ' → ' : ''}${x.apres ? jj(x.apres) + ' ' + heure(x.apres) : ''} `);
    li.appendChild(el('span', 'raison', '— ' + x.raison)); o.appendChild(li);
  });
  return o;
}

// ---------------------------------------------------------------- note de séance (panneau)
function ouvrirNote(s, defauts = []) {
  const res = RC.preparerSeance(m, s, { defauts });
  $('panneau-titre').textContent = res.statut === 'ok' ? res.titre : 'Pas de note';
  const corps = $('panneau-corps'); corps.innerHTML = '';
  corps.appendChild(el('p', 'meta', res.demande_texte));
  if (res.statut !== 'ok') { corps.appendChild(el('p', 'message ko', res.message)); $('panneau').hidden = false; return res; }
  const e = res.ecriture;
  corps.appendChild(el('p', 'message ok', `${e.statut === 'creee' ? 'Écrite dans' : 'Proposée à côté (jamais d’écrasement) :'} ${e.chemin}`
    + ` · validée ${res.premier_coup ? 'du premier coup' : `après ${res.regenerations.length} régénération(s)`} · couverture ${Math.round(res.couverture.taux * 100)} % · ${res.duree_ms.toFixed(1)} ms`));
  if (res.regenerations.length) corps.appendChild(table(['section régénérée', 'erreur trouvée par le validateur'], res.regenerations.map((r) => [r.section, r.erreurs.join(' ; ')])));
  const inc = res.incertitudes.filter((i) => i.note);
  corps.appendChild(el('p', 'note-sensible', inc.length ? `[[!]] ${inc.length} incertitude(s), rangée(s) dans l’index (jamais dans la note) : ` + inc.map((i) => i.texte).join(' ; ') : 'Aucune incertitude : rien dans l’index.'));
  const ecrire = bouton(e.statut === 'creee' ? 'Écrire la note (coffre fictif)' : 'Écrire la proposition', () => {
    RC.ecrireNote(m, s, res); RC.replanifier(m, 'note écrite : lien de l’événement mis à jour'); message(`Note écrite : ${e.chemin}. Le lien de l’événement pointe maintenant vers elle.`); fermer(); rendre();
  });
  corps.appendChild(ecrire);
  corps.appendChild(el('pre', 'note', res.note));
  corps.appendChild(el('p', 'meta', `Cartes de révision espacée tirées du quiz : ${res.cartes.length}`));
  $('panneau').hidden = false;
  return res;
}
const fermer = () => { $('panneau').hidden = true; };

// ---------------------------------------------------------------- pages
// Les 5 rubriques du projet et leurs pages (sous-onglets).
export const RUBRIQUES = { aujourdhui: ['aujourdhui'], traitement: ['traitement', 'journal'], cours: ['coffre', 'gabarits', 'atelier'],
  planification: ['creneaux', 'predictions', 'semaine', 'pronote', 'agenda'], progression: ['progression', 'mesures', 'labo', 'scenarios'] };
const NOMS_PAGES = { aujourdhui: 'Aujourd’hui', traitement: 'Réviseur', journal: 'Journal', coffre: 'Coffre', gabarits: 'Gabarits', atelier: 'Atelier',
  creneaux: 'Mes blocs', predictions: 'Contrôles probables', semaine: 'Cette semaine', pronote: 'Pronote', agenda: 'Agenda', progression: 'Par matière', mesures: 'Mesures', labo: 'Laboratoire', scenarios: 'Scénarios' };
function planning(vue) {
  if (!PLAN) { chargerEleve().then((E) => { PLAN = creerPlanning(E); rendre(); }); return [el('p', 'chargement', 'Chargement de l’élève fictif…')]; }
  return pagesPlanning({ el, bouton, carte, table, rendre }, PLAN)[vue]();
}
const rubriqueDe = (p) => Object.keys(RUBRIQUES).find((r) => RUBRIQUES[r].includes(p));

const PAGES = {
  traitement() {
    if (!FIX) { chargerFixtures().then((f) => { FIX = f; rendre(); }); return [el('p', 'chargement', 'Chargement des documents fictifs…')]; }
    return pageTraitement({ el, bouton, carte, table, rendre }, FIX);
  },
  creneaux() { return planning('creneaux'); },
  predictions() { return planning('predictions'); },
  progression() { return planning('progression'); },
  aujourdhui() {
    const jours = [...new Set(m.plan.seances.map((s) => s.debut.slice(0, 10)))].sort();
    jourChoisi = jourChoisi && jours.includes(jourChoisi) ? jourChoisi : jours[0];
    const sel = el('select'); sel.setAttribute('aria-label', 'jour');
    jours.forEach((j) => { const o = el('option', '', jj(j)); o.value = j; if (j === jourChoisi) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', () => { jourChoisi = sel.value; rendre(); });
    const liste = el('div', 'grille');
    m.plan.seances.filter((s) => s.debut.startsWith(jourChoisi)).forEach((s) => {
      const c = el('article', 'seance ' + (s.statut || '')); c.dataset.id = s.id;
      c.appendChild(el('h3', '', `${heure(s.debut)} · ${s.matiere} : ${s.chapitre}`));
      c.appendChild(el('p', 'meta', `${TYPES[s.type]} · ${s.duree} min · ${s.deroule.map(([a, b]) => `${a} ${b} min`).join(' + ')}`));
      c.appendChild(el('p', 'meta', 'Pourquoi : ' + s.raison));
      const r = el('div', 'rangee');
      if (s.verrou) r.appendChild(el('span', 'badge verrou', 'verrouillée'));
      if (m.notes[s.id]) r.appendChild(el('span', 'badge ok', 'note prête'));
      r.appendChild(bouton(m.notes[s.id] ? 'Ouvrir la note' : 'Préparer la note', () => ouvrirNote(s)));
      if (s.statut === 'prevue') {
        r.appendChild(bouton('Fait', () => { const d = el('div', 'rangee'); d.appendChild(el('span', 'meta', 'Ressenti :'));
          ['facile', 'correct', 'difficile'].forEach((x) => d.appendChild(bouton(x, () => { RC.retour(m, s.id, true, x); message(`Bravo : séance faite (${x}).`); rendre(); })));
          c.appendChild(d); }, 'action ok'));
        r.appendChild(bouton('Pas fait', () => { RC.retour(m, s.id, false); RC.replanifier(m, 'séance pas faite');
          const prop = m.propositions.some((x) => x.id.startsWith('rev-r-'));
          message(prop ? 'Pas grave : un rattrapage t’est proposé (« À valider »).' : 'Pas grave : un rattrapage est planifié.', false); rendre(); }, 'action ko'));
      } else r.appendChild(el('span', 'badge ' + (s.statut === 'faite' ? 'ok' : 'alerte'), s.statut === 'faite' ? `faite · ${s.ressenti}` : 'pas faite'));
      c.appendChild(r); liste.appendChild(c);
    });
    const tete = el('div', 'rangee'); tete.appendChild(el('span', 'meta', 'Jour :')); tete.appendChild(sel);
    return [carte('Aujourd’hui', tete, liste), aValider(), carte('Derniers changements du planning', differences())];
  },
  semaine() {
    const debut = PL.instant(m.maintenant)[0], g = el('div', 'semaine');
    g.appendChild(el('div', 'entete', ''));
    for (let k = 0; k < 7; k++) g.appendChild(el('div', 'entete', jj(PL.isoJour(debut + k))));
    const hs = el('div', 'heures'); hs.style.minHeight = (H1 - H0) * PX + 'px';
    for (let h = 8; h <= 22; h += 2) { const sp = el('span', '', `${h} h`); sp.style.top = ((h * 60 - H0) * PX - 5) + 'px'; hs.appendChild(sp); }
    g.appendChild(hs);
    const visibles = m.evenements.filter((e) => !m.calendriersExclus.includes(e.calendrier_nom));
    for (let k = 0; k < 7; k++) {
      const jour = debut + k, iso = PL.isoJour(jour), col = el('div', 'colonne'); col.dataset.jour = iso;
      const [blocs] = PL.occupations(jour, m.pronote, visibles, m.rp);
      blocs.filter((b) => b[2] !== 'avant les cours' && b[1] > H0 && b[0] < H1).forEach(([a, b, lib]) => {
        const x = el('div', 'bloc occupe', lib); const a2 = Math.max(H0, a), b2 = Math.min(H1, b);
        x.style.top = (a2 - H0) * PX + 'px'; x.style.height = Math.max(10, (b2 - a2) * PX) + 'px'; col.appendChild(x);
      });
      m.plan.seances.filter((s) => s.debut.startsWith(iso)).forEach((s) => {
        const [, mm] = PL.instant(s.debut), x = el('button', 'bloc seance' + (s.verrou ? ' verrouillee' : '') + (choisie === s.id ? ' choisie' : ''), `${heure(s.debut)} ${s.matiere}`);
        x.type = 'button'; x.title = `${s.matiere} : ${s.chapitre} (${TYPES[s.type]})`; x.dataset.id = s.id; x.draggable = true;
        x.style.top = (mm - H0) * PX + 'px'; x.style.height = Math.max(14, s.duree * PX) + 'px';
        x.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', s.id); });
        x.addEventListener('click', (e) => { e.stopPropagation(); choisie = choisie === s.id ? null : s.id; message(choisie ? 'Séance choisie : clique où la mettre (ou glisse-la).' : 'Choix annulé.'); rendre(); });
        col.appendChild(x);
      });
      const poser = (id, y) => {
        const mn = Math.min(H1 - 15, Math.max(H0, H0 + Math.round(y / PX / 10) * 10)), cible = `${iso}T${PL.hhmm(mn)}`;
        const r = RC.glisser(m, id, cible); message(r.ok ? `${r.message} (${jj(cible)} ${heure(cible)})` : r.message, r.ok); choisie = null; rendre();
      };
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('survol'); });
      col.addEventListener('dragleave', () => col.classList.remove('survol'));
      col.addEventListener('drop', (e) => { e.preventDefault(); poser(e.dataTransfer.getData('text/plain'), e.clientY - col.getBoundingClientRect().top); });
      col.addEventListener('click', (e) => { if (choisie) poser(choisie, e.clientY - col.getBoundingClientRect().top); });
      g.appendChild(col);
    }
    const clavier = el('div', 'rangee'), sel = el('select'), quand = el('input');
    sel.setAttribute('aria-label', 'séance à déplacer'); quand.type = 'datetime-local'; quand.setAttribute('aria-label', 'nouvelle date'); quand.value = m.plan.seances[0].debut;
    m.plan.seances.forEach((s) => { const o = el('option', '', `${jj(s.debut)} ${heure(s.debut)} · ${s.matiere}`); o.value = s.id; sel.appendChild(o); });
    clavier.appendChild(el('span', 'meta', 'Au clavier :')); clavier.appendChild(sel); clavier.appendChild(quand);
    clavier.appendChild(bouton('Déplacer', () => { const r = RC.glisser(m, sel.value, quand.value.slice(0, 16)); message(r.message, r.ok); rendre(); }));
    return [carte('Cette semaine · glisse une séance : elle se verrouille et le planificateur s’adapte autour', g, clavier,
      el('p', 'meta', `Garde de charge : ${m.rp.max_seances_jour} séances et ${m.rp.max_minutes_jour} min par jour au plus ; fin au plus tard à ${PL.hhmm(PL.mn(m.rp.coucher) - m.rp.marge_sommeil)} (sommeil).`)),
    aValider(), carte('Ce qui a changé, et pourquoi', differences()), carte('Refus du planificateur', m.plan.refus.length ? table(['séance', 'raison'], m.plan.refus.map((r) => [`${r.matiere} · ${r.chapitre}`, r.raison])) : el('p', '', 'Aucun refus.'))];
  },
  pronote() {
    const p = m.pronote, etat = el('p', '', `Dernière synchro : ${jj(m.derniereSynchro)} ${heure(m.derniereSynchro)} · lecture seule · toutes les 3 h et avant chaque séance.`);
    const actions = el('div', 'rangee');
    actions.appendChild(bouton('Simuler : nouveau contrôle de NSI', () => { const r = RC.synchroniser(m, { modifier: (x) => x.evaluations.push({ id: 'ev' + (x.evaluations.length + 1), matiere: 'NUMERIQUE SC.INFORM.', date: '2026-12-05', coefficient: 2, libelle: 'Interrogation', type: null, chapitres: ['Listes et boucles'] }), maintenant: '2026-11-30T10:30' });
      message(`Pronote : ${r.differences.map((d) => d.resume).join(' ; ')} → planning adapté.`); rendre(); }));
    actions.appendChild(bouton('Simuler : cours de Maths annulé', () => { const r = RC.synchroniser(m, { modifier: (x) => { const c = x.edt.find((e) => e.matiere === 'MATHEMATIQUES' && e.jour === 1); if (c) c.statut = 'annulé'; }, maintenant: '2026-11-30T13:40' });
      message(r.differences.length ? `Pronote : ${r.differences.map((d) => d.resume).join(' ; ')}` : 'Rien de nouveau.'); rendre(); }));
    actions.appendChild(bouton('Simuler : Pronote injoignable', () => { const r = RC.synchroniser(m, { panne: true, maintenant: '2026-11-30T16:40' }); message(r.message, false); rendre(); }, 'action ko'));
    const pj = p.pieces_jointes.map((x) => { const r = PN.rattacher('pieces_jointes', x, m.dossiers, p.contenu_cours); return [x.nom, x.matiere, `${r.dossier || '?'} › ${r.certain ? r.chapitre : 'À trier'}`, r.certain ? '' : '[[!]] ' + r.raison]; });
    return [carte('Pronote (FICTIF)', etat, actions),
      carte('Contrôles', table(['date', 'matière', 'type', 'coef.', 'chapitres'], p.evaluations.map((e) => [e.date, e.matiere, e.type || '— (jamais inventé)', e.coefficient, (e.chapitres || []).join(', ') || '[[!]] non précisé']))),
      carte('Devoirs', table(['pour le', 'matière', 'description', 'fait'], p.devoirs.map((x) => [x.pour_le, x.matiere, x.description, x.fait ? 'oui' : 'non']))),
      carte('Emploi du temps (semaine type)', table(['jour', 'heure', 'matière', 'statut'], p.edt.map((c) => [JOURS[c.jour], `${c.debut}–${c.fin}`, c.matiere, c.statut || '']), [null, null, null, (v) => (v ? 'ko' : '')])),
      carte('Notes et moyennes', el('p', 'note-sensible', 'Données sensibles : elles restent sur ton PC, ne partent jamais vers un modèle cloud ni dans un événement de calendrier.'),
        table(['date', 'matière', 'note', 'classe'], p.notes.map((n) => [n.date, n.matiere, `${n.note}/${n.sur}`, n.moyenne_classe]))),
      carte('Contenu des cours et pièces jointes → boîte de dépôt', table(['cours', 'matière', 'date'], p.contenu_cours.map((c) => [c.titre, c.matiere, c.date])),
        table(['pièce jointe', 'matière', 'rangée dans 00_Depot/', '[[!]]'], pj))];
  },
  agenda() {
    const cals = el('div', 'grille');
    m.cals.forEach((c) => {
      const l = el('label', 'rangee'), i = el('input'); i.type = 'checkbox'; i.checked = !m.calendriersExclus.includes(c.nom); i.disabled = c.dedie;
      i.addEventListener('change', () => { m.calendriersExclus = i.checked ? m.calendriersExclus.filter((x) => x !== c.nom) : m.calendriersExclus.concat([c.nom]); RC.replanifier(m, 'calendrier ' + (i.checked ? 'pris en compte' : 'exclu')); message(`${c.nom} ${i.checked ? 'pris en compte' : 'exclu du planning'}.`); rendre(); });
      l.appendChild(i); l.appendChild(el('span', '', `${c.nom} · ${c.dedie ? 'dédié : JARVIS y écrit ses séances (et seulement les siennes)' : 'lecture seule (créneaux occupés)'}`)); cals.appendChild(l);
    });
    const miens = RC.dedies(m).sort((a, b) => (a.debut < b.debut ? -1 : 1));
    const fuites = miens.filter((e) => e.jarvis).flatMap((e) => PL.controleSensible(RC.brut(e), m.pronote));
    const s0 = m.plan.seances.find((s) => s.statut === 'prevue' && !s.verrou);
    const actions = el('div', 'rangee');
    actions.appendChild(bouton('Je déplace une séance (dans Apple Calendrier)', () => { const s = m.plan.seances.find((x) => x.statut === 'prevue' && !x.verrou); RC.toiDansLeCalendrier(m, { deplacer: { id: s.id, debut: '2026-12-05T10:00', fin: PL.isoJour(PL.jourNum('2026-12-05')) + 'T' + PL.hhmm(600 + s.duree) } }); message(`Tu as déplacé « ${s.matiere} » : elle est verrouillée samedi 10 h.`); rendre(); }));
    actions.appendChild(bouton('Je supprime une séance', () => { const s = m.plan.seances.find((x) => x.statut === 'prevue' && !x.verrou); RC.toiDansLeCalendrier(m, { supprimer: s.id }); message(`Tu as supprimé « ${s.matiere} » : je ne la recrée pas au même endroit${m.operations.propositions.length ? ' et je te propose un autre créneau' : ''}.`, false); rendre(); }, 'action ko'));
    return [carte('Calendriers', cals, el('p', 'meta', 'Un événement « libre » ne bloque pas ; une journée entière compte comme contrainte souple (réglable).')),
      carte('Calendrier « Révisions »', actions, el('p', fuites.length ? 'note-sensible' : 'meta', fuites.length ? '[[!]] ' + fuites.join(', ') : '[[ok]] Aucune note, moyenne, appréciation ni contenu de cours dans les événements : titre, durée, type, lien, alerte 15 min.'),
        table(['quand', 'titre', 'à qui', 'lien'], miens.map((e) => [`${jj(e.debut)} ${heure(e.debut)}–${e.fin.slice(11)}`, e.titre, e.jarvis ? 'JARVIS' : 'à toi (jamais touché)', e.url ? decodeURIComponent(e.url.split('file=')[1] || '') : '']))),
      carte('Journal du calendrier (qui, quoi, pourquoi)', table(['qui', 'quoi', 'événement', 'pourquoi'], m.journal.slice(-30).map((j) => [j.qui, j.quoi, j.uid, j.pourquoi])),
        el('p', 'meta', `Quota : ${m.rp.quota_calendrier} opérations par passage · jamais d’événement passé ni à moins d’1 h · ${m.operations.ignores.length} ignorée(s) ce passage`))];
  },
  coffre() {
    const parMat = {};
    m.fichiers.forEach((f) => { const k = f.chemin.split('/')[0]; (parMat[k] ??= []).push(f); });
    const cartes = Object.keys(parMat).sort().map((k) => carte(k, table(['fichier', 'genre'], parMat[k].map((f) => {
      const nom = f.chemin.slice(k.length + 1);
      const genre = f.marqueur_icloud ? '[[!]] pas encore téléchargé (iCloud) : jamais lu' : f.conflit ? '[[!]] copie en conflit : jamais fusionnée ni supprimée'
        : nom.includes(' · proposition ') ? 'proposition de JARVIS (à côté de l’originale)' : SE.estNoteChapitre(f.chemin) && !nom.includes('/') ? 'note de chapitre' : nom.startsWith('Sources/') ? 'source (transcription)' : 'note en vrac (cours)';
      return [nom, genre];
    }), [null, (v) => (v.startsWith('[[!]]') ? 'ko' : '')])));
    return [carte('Règles du coffre iCloud', el('p', '', 'Une seule machine écrit · sauvegarde vérifiée avant toute écriture (sinon rien) · écriture atomique · jamais d’écrasement : une note régénérée devient une proposition à côté · tes modifications gagnent toujours · « jarvis: ne-pas-toucher » respecté · base, sauvegardes, journal et secrets hors iCloud (~/.jarvis).')), ...cartes];
  },
  gabarits() {
    const sel = el('select'), choix = [['', 'aucun défaut'], ['quiz_7', 'quiz à 7 questions'], ['lien_inexistant', 'lien vers un chapitre absent'], ['callout_sans_chevron', 'callout sans « > »'],
      ['titre_deux_points', 'titre avec « : »'], ['bareme_19', 'barème à 19 points'], ['citation', 'citation [1]'], ['omission', 'un exemple oublié']];
    choix.forEach(([v, t]) => { const o = el('option', '', t); o.value = v; sel.appendChild(o); });
    const sortie = el('div');
    const tester = bouton('Préparer la note de Maths avec ce défaut', () => {
      const s = m.plan.seances.find((x) => x.matiere === 'Mathématiques'), r = RC.preparerSeance(m, s, { defauts: sel.value ? [sel.value] : [] });
      sortie.innerHTML = '';
      sortie.appendChild(el('p', 'message ' + (r.premier_coup ? 'ok' : 'ko'), r.statut !== 'ok' ? r.message : r.premier_coup ? 'Validée du premier coup.' : `Validateur : ${r.regenerations.map((x) => `${x.section} (${x.erreurs.join(' ; ')})`).join(' · ')} → seule cette section est régénérée.`));
      if (r.statut === 'ok') sortie.appendChild(el('p', 'meta', `Couverture ${Math.round(r.couverture.taux * 100)} % · statut ${r.note.match(/statut: (.+)/)[1]}`));
    });
    const regles = ['YAML (date JJ/MM/AAAA, matière = dossier, tags, statut) et titre « JJ │ MM - Nom » sans / \\ ni :', 'Quiz : exactement 8 questions (≤ 15 mots, réponses ≤ 25 mots), les 2 dernières sont des pièges',
      'Fiche : 1 à 8 définitions, 5 pièges au plus, LaTeX en maths et sciences, 1 à 15 mots de vocabulaire en langues', 'Cours : sous-titres #### et un [!abstract] par partie, [[notion]] seulement si définie',
      'Liens : 3 à 6 chapitres EXISTANTS, chacun avec une phrase de relation', 'Exercices : 4 ou 5, barème total 20 points affiché, un corrigé « Voir la solution » par exercice',
      'Jamais de [1], de balise technique, de ```` dans le fichier ; callouts toujours avec « > »', 'Corrigés de calcul vérifiés par le code ; sinon [[!]] dans l’index, jamais dans la note'];
    const liste = el('ol'); regles.forEach((t) => liste.appendChild(el('li', '', t)));
    return [carte('Gabarit « Je veux réviser » (projets/revisions/gabarits/seance_revision.md, à l’identique)', el('pre', '', m.gabarit || '(gabarit non chargé)')),
      carte('Ce que vérifie le validateur', liste, el('div', 'rangee', null), sel, tester, sortie)];
  },
  atelier() {
    const mats = el('select'), chap = el('input'), q = el('input'), sortie = el('div');
    [['', 'tout le coffre']].concat(m.dossiers.map((x) => [x, x])).forEach(([v, t]) => { const o = el('option', '', t); o.value = v; mats.appendChild(o); });
    chap.type = 'text'; chap.placeholder = 'chapitre (ex. Second degré)'; chap.value = 'Second degré'; chap.setAttribute('aria-label', 'chapitre');
    q.type = 'text'; q.placeholder = 'ta question'; q.value = 'Qu’est-ce que le discriminant ?'; q.setAttribute('aria-label', 'question');
    mats.value = 'Mathématiques'; mats.setAttribute('aria-label', 'matière');
    const ps = () => RC.atelierPassages(m, mats.value || null);
    const montrer = (titre, items) => { sortie.innerHTML = ''; sortie.appendChild(el('h3', 'meta', titre)); const o = el('ul', 'reponse');
      items.forEach(([t, c]) => { const li = el('li', '', t + ' '); if (c) li.appendChild(el('span', 'citation', `[${c}]`)); o.appendChild(li); }); sortie.appendChild(o); };
    const outils = el('div', 'rangee');
    outils.appendChild(bouton('Demander', () => { const r = AT.repondre(q.value, ps()); if (r.statut === 'reponse') montrer('Réponse (extraite de tes sources)' + (r.avertissement ? ' · [[!]] ' + r.avertissement : ''), r.reponse.map((x) => [x.texte, x.citation]));
      else montrer(r.message, r.proche ? [[`Le plus proche (pas une réponse) : « ${r.proche.texte} »`, r.proche.citation]] : []); }));
    const outil = (nom, f) => outils.appendChild(bouton(nom, () => f(ps(), chap.value, mats.value || null)));
    outil('Résumé', (p, c, mt) => montrer('Résumé', AT.resume(c, p, mt).parties.flatMap((x) => [[`— ${x.partie}`, null], ...x.phrases.map((y) => [y.texte, y.citation])])));
    outil('Plan', (p, c, mt) => montrer('Plan', AT.plan(c, p, mt).flatMap((x) => [[x.titre, x.fichier], ...x.parties.map((y) => ['   ' + y, null])])));
    outil('Frise', (p, c, mt) => montrer('Frise', AT.frise(c, p, mt).map((x) => [`${x.annee} · ${x.texte}`, x.citation])));
    outil('Glossaire', (p, c, mt) => montrer('Glossaire', AT.glossaire(c, p, mt).map((x) => [`${x.terme} : ${x.definition}`, x.citation])));
    outil('Fiche', (p, c, mt) => { const f = AT.fiche(c, p, mt); montrer('Fiche', Object.entries(f).flatMap(([k, v]) => (v.length ? [[`— ${k}`, null], ...v.map((y) => [y.texte, y.citation])] : []))); });
    outil('Quiz / cartes', (p, c, mt) => montrer('Quiz', AT.quiz(c, p, mt).map((x) => [`${x.question} → ${x.reponse}`, x.citation])));
    outil('Carte mentale', (p, c, mt) => { sortie.innerHTML = ''; sortie.appendChild(el('pre', '', AT.carteMentale(c, p, mt).mermaid)); });
    outil('Comme si j’avais 10 ans', (p, c, mt) => { const r = AT.dixAns(c, p, mt); montrer(r.avertissement, r.phrases.map((x) => [x.texte, x.citation])); });
    outil('Comparer avec…', (p, c, mt) => { const autre = (SE.chapitresExistants(m.fichiers, mt || 'Mathématiques')[0] || '').replace(/^\d{2} │ \d{2} - /, ''); const r = AT.comparer(c, autre, p, mt);
      montrer(`« ${c} » et « ${autre} »`, [[`Propres à « ${c} » : ${r.propres_a.join(', ') || '—'}`, null], [`Propres à « ${autre} » : ${r.propres_b.join(', ') || '—'}`, null], [`Mots communs : ${r.mots_communs.join(', ') || '—'}`, null]]); });
    const comp = table(['', 'NotebookLM', 'JARVIS'], (D.comparaison || []).map((x) => [x.critere, x.notebooklm, x.jarvis]));
    return [carte('Atelier · 100 % sur ton coffre : si ce n’est pas dans tes sources, je le dis', el('div', 'rangee'), mats, chap, q, outils, sortie,
      el('p', 'meta', 'Résumé audio : voix locale de l’ordinateur, désactivé par défaut. Les notes « à relire » pèsent moins et sont signalées.')), carte('NotebookLM ou JARVIS ?', comp)];
  },
  labo() {
    return [el('div', 'grille', null)].map((g) => { RC.CARTES.forEach((c) => g.appendChild(carteLabo(c))); return g; });
  },
  scenarios() {
    const zone = el('div');
    const jouer = async () => {
      if (!FIX) FIX = await chargerFixtures();
      const E = await chargerEleve();
      scenarios = RC.jouerScenarios(D).concat(jouerScenariosV5(FIX, E)); zone.innerHTML = ''; zone.appendChild(el('p', 'message ' + (scenarios.every((x) => x.ok) ? 'ok' : 'ko'), `${scenarios.filter((x) => x.ok).length} / ${scenarios.length} scénarios réussis`));
      zone.appendChild(table(['', 'scénario', 'ce qui s’est passé'], scenarios.map((x) => [x.ok ? '[[ok]]' : '[[non]]', x.titre, x.detail]), [(v) => (v === '[[ok]]' ? 'ok' : 'ko')])); };
    if (scenarios) setTimeout(jouer); return [carte('Scénarios (rejoués par le vrai moteur sur les données FICTIVES)', bouton('Tout jouer', jouer), zone)];
  },
  mesures() {
    const v = D.mesures_v5, cartes = [];
    if (v) {
      const t = v.transcription, pr = v.prediction;
      cartes.push(carte('Mesures V5 · Réviseur et prédiction (données FICTIVES)', table(['mesure', 'valeur'], [
        ['Erreurs de transcription (4 documents)', `${(t.taux_erreur * 100).toFixed(1).replace('.', ',')} %, toutes signalées « à vérifier »`],
        ['Erreurs silencieuses (les pires)', String(t.silencieuses)], ['Couverture de la note du chapitre', `${Math.round(v.couverture.chapitre * 100)} %`],
        ['Compression : jamais avec un passage à vérifier · PDF exclus', `${v.compression.jamais_avec_passage_a_verifier ? 'oui' : 'NON'} · ${v.compression.pdf_exclus_par_defaut ? 'oui' : 'NON'}`],
        ['Prédiction des contrôles : score de Brier (naïf)', `${String(pr.brier).replace('.', ',')} (${String(pr.brier_naif).replace('.', ',')})`],
        ['Contrôles prévus justes · fausses alertes · manqués', `${pr.justes} · ${pr.fausses_alertes} · ${pr.manques}`],
        ['Notes ou moyennes trouvées dans les événements et séances', v.non_fuite.marqueurs_trouves.length ? v.non_fuite.marqueurs_trouves.join(', ') : 'aucune']]),
        el('p', 'meta', v.avertissement)));
    }
    return cartes.concat(PAGES.mesuresAnciennes());
  },
  mesuresAnciennes() {
    const x = RC.mesures(D), py = D.mesures_python || {}, pc = (v) => `${Math.round(v * 100)} %`;
    const lignes = [['Notes validées du premier coup', `${x.premier_coup.valeur} / ${x.premier_coup.sur}`], ['Couverture des sources (moyenne)', pc(x.couverture.valeur)],
      ['Chapitres de chaque contrôle couverts avant sa date', `${x.controles_couverts.valeur} / ${x.controles_couverts.sur}`],
      ['Séances déplacées par un nouvel événement', `${x.deplacements_par_evenement.avec_stabilite} (stabilité) · ${x.deplacements_par_evenement.sans_stabilite} (sans)`],
      ['Atelier : 10 questions à réponse connue', `${x.atelier.apres.justes} / 10 (avant : ${x.atelier.avant.justes})`], ['Atelier : 5 questions hors cours, refus corrects', `${x.atelier.apres.refus} / 5 (avant : ${x.atelier.avant.refus})`],
      ['Notes avec [[!]] (statut « à relire »)', pc(x.taux_alerte.valeur)], ['Liens vers un chapitre absent', x.liens_absents], ['Notes tronquées', x.notes_tronquees],
      ['Marqueurs iCloud lus comme une note vide', `${x.marqueurs_lus} (démo) · ${py.marqueurs_lus_comme_note_vide ?? '?'} (Python)`],
      ['Événements modifiés hors du calendrier dédié (empreinte)', x.hors_dedie_modifies], ['Événements en double après rejeu', x.doublons], ['Données scolaires sensibles dans un événement', x.sensibles],
      ['Restauration à l’octet près après annulation (Python)', py.restauration_octet_pres ? `${py.restauration_octet_pres.valeur} / ${py.restauration_octet_pres.sur}` : '?'],
      ['Écritures partielles (Python)', py.ecritures_partielles ?? '?'], ['Copies en conflit iCloud repérées (Python)', py.conflits_icloud ?? '?'], ['Sauvegardes vérifiées (Python)', py.sauvegardes_verifiees ?? '?'],
      ['Temps de génération d’une note', `${x.temps_ms.moyen.toFixed(1)} ms ici · ${py.temps_note_ms_python ?? '?'} ms en Python`]];
    return [carte('Mesures (données FICTIVES)', table(['mesure', 'valeur'], lignes), el('p', 'meta', 'Les jeux de questions de l’Atelier ont servi à le régler : ce n’est pas une mesure indépendante.'))];
  },
  journal() {
    return [carte('Événements émis (contrat demo/contrat/evenements.json : jamais le texte d’une note)', table(['#', 'type', 'données'], m.evenementsJournal.slice(-40).reverse().map((e) => [e.seq, e.type, JSON.stringify(e.donnees)])))];
  },
};

// ---------------------------------------------------------------- Laboratoire (interrupteur + graphique avant / après)
const NSS = 'http://www.w3.org/2000/svg';
function barres(avant, apres, label) {
  const s = document.createElementNS(NSS, 'svg'); s.setAttribute('viewBox', '0 0 300 130'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', label);
  const M = Math.max(1e-9, avant, apres);
  [[avant, AV, 'avant'], [apres, AP, 'après']].forEach(([v, c, n], i) => {
    const h = 76 * v / M, x = 50 + i * 120;
    const r = document.createElementNS(NSS, 'rect'); Object.entries({ x, y: 104 - h, width: 70, height: Math.max(1, h), rx: 4, fill: c }).forEach(([k, w]) => r.setAttribute(k, w)); s.appendChild(r);
    const t = document.createElementNS(NSS, 'text'); Object.entries({ x: x + 35, y: 98 - h, 'text-anchor': 'middle', fill: '#cfe3f5', 'font-size': 16, 'font-family': 'JetBrains Mono' }).forEach(([k, w]) => t.setAttribute(k, w)); t.textContent = String(Math.round(v * 100) / 100).replace('.', ','); s.appendChild(t);
    const l = document.createElementNS(NSS, 'text'); Object.entries({ x: x + 35, y: 124, 'text-anchor': 'middle', fill: '#C4DCEE', 'font-size': 16, 'font-family': 'JetBrains Mono' }).forEach(([k, w]) => l.setAttribute(k, w)); l.textContent = n; s.appendChild(l);
  });
  return s;
}
function carteLabo(c) {
  const r = RC.defautsCarte(c), boite = el('section', 'carte'); boite.dataset.carte = c.id;
  boite.appendChild(el('h2', '', c.titre)); boite.appendChild(el('p', 'explique', c.explique));
  const ctrl = el('div', 'ctrl'), sortie = el('div');
  const calc = () => { sortie.innerHTML = ''; const x = c.calculer(D, { ...r }); sortie.appendChild(barres(x.avant, x.apres, x.mesure));
    sortie.appendChild(el('p', 'verdict', `${x.mesure} : avant ${x.avant}, après ${x.apres}`)); if (x.lignes.length) sortie.appendChild(table(x.lignes[0].map(() => ''), x.lignes.slice(0, 12))); };
  c.ctrl.forEach((k) => {
    const l = el('label'); l.appendChild(document.createTextNode(k.nom + ' '));
    let i;
    if (k.type === 'bool') { i = el('input'); i.type = 'checkbox'; i.checked = !!r[k.cle]; i.addEventListener('change', () => { r[k.cle] = i.checked; calc(); }); }
    else if (k.type === 'range') { i = el('input'); i.type = 'range'; i.min = k.min; i.max = k.max; i.step = k.pas; i.value = r[k.cle]; i.addEventListener('change', () => { r[k.cle] = Number(i.value); calc(); }); }
    else { i = el('select'); k.valeurs.forEach(([v, t]) => { const o = el('option', '', t); o.value = v; if (String(v) === String(r[k.cle])) o.selected = true; i.appendChild(o); });
      i.addEventListener('change', () => { r[k.cle] = isNaN(Number(i.value)) ? i.value : Number(i.value); calc(); }); }
    i.dataset.cle = k.cle; l.appendChild(i); ctrl.appendChild(l);
  });
  boite.appendChild(ctrl); boite.appendChild(sortie); calc();
  return boite;
}

// ---------------------------------------------------------------- démarrage
function aller(p) { if (PAGES[p]) { page = p; history.replaceState(null, '', '#' + p); rendre(); } }
function rendre() {
  const z = $('page'); z.innerHTML = '';
  rubrique = rubriqueDe(page);
  document.querySelectorAll('#rubriques button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rubrique === rubrique)));
  const o = $('onglets'); o.innerHTML = '';
  RUBRIQUES[rubrique].forEach((p) => { const b = bouton(NOMS_PAGES[p], () => aller(p), ''); b.setAttribute('role', 'tab'); b.dataset.page = p; b.setAttribute('aria-selected', String(p === page)); o.appendChild(b); });
  o.hidden = RUBRIQUES[rubrique].length < 2;
  afficherMessage(z); dernierMessage = null;
  if (reel) z.appendChild(el('p', 'message ' + (reel.ok ? 'ok' : 'ko'), reel.texte));
  PAGES[page]().forEach((x) => z.appendChild(x));
  $('horloge').textContent = `· ${jj(m.maintenant)} ${heure(m.maintenant)} (horloge de démo)`;
  $('degrade').hidden = !m.degrade; $('degrade').textContent = m.degrade || '';
}
async function charger() {
  const lire = async (n, json = true) => { const r = await fetch('donnees/revisions/' + n); if (!r.ok) throw new Error(n); return json ? r.json() : r.text(); };
  const [pronote, agenda, coffre, gabarit, comparaison, mesuresPy] = await Promise.all([lire('pronote.json'), lire('agenda.json'), lire('coffre.json'),
    lire('gabarit_seance.md', false), lire('comparaison_notebooklm.json').catch(() => []), lire('mesures_python.json').catch(() => ({}))]);
  const v5 = await lire('../mesures_v5.json').catch(() => null);
  return { pronote, agenda, coffre, gabarit, comparaison, mesures_python: mesuresPy, mesures_v5: v5 };
}
async function modeReel() {
  if (new URLSearchParams(location.search).get('reel') !== '1') return null;
  try { const r = await fetch('/api/revisions/etat', { credentials: 'same-origin' }); if (!r.ok) throw new Error(r.status); const e = await r.json();
    $('mode').textContent = 'Réel · lecture seule ici'; return { ok: true, texte: `Mode réel : ${e.seances ?? 0} séance(s) planifiée(s) sur ton PC, ${(e.alertes || []).length} alerte(s). Les actions ci-dessous restent sur les données fictives.`, etat: e };
  } catch (e) { return { ok: false, texte: 'Mode réel indisponible (lance « python jarvis.py interface » sur ton PC) : affichage de la démo FICTIVE.' }; }
}
async function demarrer() {
  activerHorsLigne?.();
  D = await charger();
  m = RC.creerMonde(D);
  reel = await modeReel();
  document.querySelectorAll('#rubriques button').forEach((b) => b.addEventListener('click', () => aller(RUBRIQUES[b.dataset.rubrique][0])));
  $('panneau-fermer').addEventListener('click', fermer);
  const h = location.hash.slice(1); if (PAGES[h]) page = h;
  rendre();
  window.__REV = { pret: true, monde: () => m, page: aller, aller, scenarios: () => RC.jouerScenarios(D), mesures: () => RC.mesures(D) };
}
demarrer().catch((e) => { $('page').textContent = 'Démarrage impossible : ' + e.message; });
