// Page MA JOURNÉE : l'affichage. Tous les calculs viennent de journee_calculs.js (vrais moteurs, testés dans Node).
import * as J from './journee_calculs.js';
import * as Z from '../moteur/sommeil.js';
import { activerHorsLigne } from './hors_ligne.js';

const $ = (id) => document.getElementById(id);
const NOMS = { jambes: 'Jambes', pectoraux: 'Pectoraux', dos: 'Dos', epaules: 'Épaules', bras: 'Bras', abdos: 'Abdos' };
let D = null, demo = null, depot = null, page = 'briefing', ton = 'monsieur';
const memo = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('jarvis-' + k) || 'null'); localStorage.setItem('jarvis-' + k, JSON.stringify(v)); } catch { return null; } return v; };
let coches = memo('assistant-coches') || {}, essais = {};
const notif = J.notifieur();
let marqueursDemo = [{ type: 'sortie_sommeil', quand: '2026-11-29T07:05' }], horlogeDemo = 10;
let garde = J.journalGarde(), niveauGarde = 5;

function el(tag, classe, texte) { const e = document.createElement(tag); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; }
function bouton(texte, f, classe = 'action') { const b = el('button', classe, texte); b.type = 'button'; b.addEventListener('click', f); return b; }
function carte(titre, ...enfants) { const c = el('section', 'carte'); c.appendChild(el('h2', '', titre)); enfants.flat().forEach((x) => x && c.appendChild(x)); return c; }
const large = (c) => { c.classList.add('large'); return c; };
function jauge(nom, v, etiquette = `${v} %`, max = 100) {
  const j = el('div', 'jauge'), b = el('div', 'barre'), pc = Math.max(0, Math.min(100, Math.round(100 * v / max)));
  b.style.background = `linear-gradient(90deg, ${pc < 60 && max === 100 ? '#FF8A3D' : '#5CC8FF'} ${pc}%, rgba(143,169,194,.15) ${pc}%)`;
  b.setAttribute('role', 'meter'); b.setAttribute('aria-valuenow', String(v)); b.setAttribute('aria-label', nom);
  j.append(el('span', '', nom), b, el('span', '', etiquette)); return j;
}
function frise(etapes) {
  const o = el('ol', 'frise');
  etapes.forEach((e) => { const li = el('li', e.ok ? '' : 'ko'); li.append(el('span', 'h', e.heure), el('b', '', e.titre), el('span', 'det', e.detail)); o.appendChild(li); });
  return o;
}

// ---------------------------------------------------------------- vues
function vueBriefing() {
  const b = J.briefingDuJour(D, ton);
  const n = el('div', 'notes-md', b.note);
  return [large(carte(`Briefing du ${J.AUJOURDHUI.slice(8, 10)}/${J.AUJOURDHUI.slice(5, 7)} (envoyé à la sortie du mode Sommeil)`, n)),
    carte('La notification (des nombres seulement)', el('p', '', b.notification.texte), el('p', 'meta', `niveau : ${b.notification.niveau}`)),
    carte('Mails (tri local, lecture seule)', el('p', '', `${b.mails.important} important(s) · ${b.mails.a_voir} à voir · ${b.mails.reste} sans intérêt`),
      el('p', 'meta', 'Le tri se fait sur le PC ; aucun mail ne part vers une IA en ligne.')),
    carte('Veille', ...J.veilleDuJour(D.veille).map((v) => { const p = el('p'); p.append(el('b', '', v.theme + ' : '), document.createTextNode(v.articles.map((a) => a.titre).join(' · '))); return p; }))];
}
function vueSante() {
  const s = J.santeDuJour(D.sante);
  return [carte('Forme du jour', el('p', '', s.forme.texte), el('p', 'meta', `score ${s.forme.score}/100 · facteur de charge des révisions ×${String(s.forme.facteur).replace('.', ',')}`), el('p', 'avis', s.avis)),
    carte('Récupération par groupe musculaire (estimation)', ...Object.entries(s.recuperation).map(([g, v]) => jauge(NOMS[g], v)),
      el('p', 'meta', "Estimation de JARVIS (volume × intensité, décroissance réglable) : ce n'est pas le pourcentage de votre appli d'entraînement."), el('p', 'avis', s.avis)),
    carte('Séance proposée', el('p', '', s.seance.texte), el('p', 'avis', s.avis)),
    carte('Progression (volume par semaine)', ...s.progression.map((p, _, l) => jauge(`sem. ${p.semaine.slice(8, 10)}/${p.semaine.slice(5, 7)}`, p.volume, `${p.volume}`, Math.max(...l.map((x) => x.volume))))),
    large(carte('Les 8 derniers jours (fictifs)', tableJours(s.jours)))];
}
function tableJours(jours) {
  const t = el('table'), h = el('tr');
  ['jour', 'sommeil', 'FC repos', 'VFC', 'pas'].forEach((x) => h.appendChild(el('th', '', x))); t.appendChild(h);
  jours.forEach((j) => { const tr = el('tr'); [j.date.slice(5), `${j.sommeil_h} h`, j.fc_repos, j.hrv, j.pas].forEach((x) => tr.appendChild(el('td', '', String(x)))); t.appendChild(tr); });
  return t;
}
function vueSommeil() {
  const m = D.sante.marqueurs.map(Z.lireMarqueur), f = Z.fenetreReve(m), h = Z.habitudes(m);
  const s = J.scenarioNuit(D, demo);
  return [carte('Fenêtre du rêve (recalculée chaque jour)', el('p', '', `Coucher habituel ${h.coucher}, réveil habituel ${h.reveil}.`),
    el('p', '', `Rêve de ${f.debut} à ${f.fin} (arrêt strict 05 h 45, jamais après le réveil probable). Le PC se réveille à ${f.reveil_pc}.`),
    el('p', 'meta', 'Source : les marqueurs déposés par l’iPhone dans le dossier iCloud « bus » (docs/IPHONE_RACCOURCIS.md).')),
  carte('Derniers marqueurs (fictifs)', ...m.slice(-6).map((x) => el('p', '', `${x.quand.replace('T', ' ')} · ${x.type}`))),
  large(carte('La nuit dernière', frise(s.etapes)))];
}
function vueNotifications() {
  const dort = Z.enSommeil(marqueursDemo), heure = () => `${String(7 + Math.floor(horlogeDemo / 60)).padStart(2, '0')}:${String(horlogeDemo % 60).padStart(2, '0')}`;
  const envoyer = (niveau, sensible) => () => { horlogeDemo += 7; J.notifier(notif, 'Essai', sensible ? 'Note de maths : 7,5/20' : `Message ${niveau}`, niveau, { sensible, marqueurs: marqueursDemo, quand: heure() }); rendre(); };
  const etat = el('p', '', dort ? '🌙 Mode Sommeil : rien n’est envoyé, tout attend le réveil.' : '☀ Éveillé : les notifications partent.');
  const liste = el('ul', 'diff');
  notif.recus.slice(-12).reverse().forEach((r) => liste.appendChild(el('li', '', `${r.quand} · ${r.canal} · [${r.niveau}] ${r.titre} — ${r.texte}`)));
  return [carte('Essayer', etat,
    bouton('info', envoyer('info', false)), bouton('à voir', envoyer('a_voir', false)), bouton('urgent', envoyer('urgent', false)), bouton('sensible (note Pronote)', envoyer('a_voir', true)),
    el('br'), bouton(dort ? 'Sortir du mode Sommeil' : 'Passer en mode Sommeil', () => {
      horlogeDemo += 1;
      marqueursDemo.push({ type: dort ? 'sortie_sommeil' : 'coucher', quand: `2026-11-29T${heure()}` });
      if (dort) J.reveil(notif, heure());
      rendre();
    }, 'action ok'),
    el('p', 'meta', `En attente : ${notif.attente.length}. Canaux : info → application (PWA) ; à voir → PWA + ntfy ; urgent → tous.`)),
  carte('Reçu sur l’iPhone (simulé)', notif.recus.length ? liste : el('p', 'meta', 'Rien pour l’instant.')),
  carte('Journal (sans contenu)', ...notif.journal.slice(-8).reverse().map((j) => el('p', 'meta', `${j.quand} · ${j.niveau} · ${j.canal || '—'} · ${j.statut}`)))];
}
function vueGarde() {
  const sel = el('select'); sel.setAttribute('aria-label', 'niveau de la garde');
  Object.entries(J.NIVEAUX_GARDE).forEach(([n, t]) => { const o = el('option', '', `${n} · ${t}`); o.value = n; if (+n === niveauGarde) o.selected = true; sel.appendChild(o); });
  sel.addEventListener('change', () => { niveauGarde = +sel.value; rendre(); });
  const dec = el('ul', 'diff');
  J.decisions(niveauGarde).forEach((d) => dec.appendChild(el('li', '', `${d.nom} → ${d.decision} — ${d.raison}`)));
  const j = el('ul', 'diff');
  [...garde.journal].reverse().forEach((x) => {
    const li = el('li', '', `n° ${x.id} · ${x.qui} · ${x.quoi} · ${x.decision}${x.annulee ? ' (annulée)' : ''} — ${x.pourquoi} `);
    if (x.annulable) li.appendChild(bouton('Annuler', () => { J.annuler(garde, x.id); rendre(); }, 'action ko'));
    j.appendChild(li);
  });
  return [carte('Niveau d’autonomie', sel, dec, el('p', 'meta', 'Toujours : sauvegarde vérifiée avant d’écrire, version précédente gardée, journal, écriture sûre (fichier temporaire puis renommage), jamais de suppression (archivage). « jarvis: ne-pas-toucher » protège une note ou un dossier.')),
    carte('Essayer', bouton('Un agent complète « Maths/Second degré.md »', () => { J.ecrire(garde, 'Maths/Second degré.md', 'complété', 'agent', 'ajoute les exercices manquants', niveauGarde); rendre(); }),
      bouton('Un agent crée « _jarvis/briefings/29-11.md »', () => { J.ecrire(garde, '_jarvis/briefings/29-11.md', 'briefing', 'agent', 'briefing du matin', niveauGarde); rendre(); }),
      bouton('Un agent touche « Perso/Journal.md » (ne-pas-toucher)', () => { J.ecrire(garde, 'Perso/Journal.md', 'x', 'agent', 'essai', niveauGarde, { nePasToucher: true }); rendre(); })),
    large(carte(`Journal des écritures · revue du matin : ${J.revueDuMatin(garde).length} à revoir`, garde.journal.length ? j : el('p', 'meta', 'Aucune écriture.')))];
}
function vueAssistant() {
  const a = J.assistant(D.autorisations.autorisations, coches, essais);
  const c = carte(`Premier lancement : ${a.faites} / ${a.total} autorisations uniques`, el('p', 'meta', 'À faire une seule fois, dans l’ordre. Ensuite, plus aucun geste répété. Dans la démo, les tests sont simulés.'));
  a.etapes.forEach((e) => {
    const d = el('div', 'etape' + (e.id === a.suivante ? ' suivante' : '')), cb = el('input');
    cb.type = 'checkbox'; cb.checked = e.coche; cb.setAttribute('aria-label', e.titre);
    cb.addEventListener('change', () => { coches[e.id] = cb.checked; memo('assistant-coches', coches); delete essais[e.id]; rendre(); });
    const corps = el('div');
    corps.append(el('b', '', `${e.ordre}. ${e.titre}`), el('small', '', `Où : ${e.ou} — ${e.comment}`));
    const code = el('code', '', e.test); corps.append(el('small', '', 'Test automatique : '), code);
    corps.appendChild(bouton('Tester', () => { essais[e.id] = J.testerFactice(e, coches[e.id]); rendre(); }));
    if (e.essai) corps.appendChild(el('small', e.essai.ok ? 'message ok' : 'message ko', e.essai.message));
    d.append(cb, corps); c.appendChild(d);
  });
  return [large(c)];
}
function lienScenario(texte, href) { const a = el('a', 'hud-bouton', '▶ ' + texte); a.href = href; return a; }
function vueScenarios() {
  const s1 = J.scenarioJournee(D), s2 = J.scenarioNuit(D, demo), s3 = depot ? J.scenarioDocument(demo, depot.docs, depot.dico) : null;
  return [carte('Une journée', frise(s1.etapes)), carte('Une nuit de rêve', frise(s2.etapes)),
    carte('Un document déposé', s3 ? frise(s3.etapes) : el('p', 'meta', 'Chargement des documents fictifs…')),
    large(carte('Rejouer', bouton('Rejouer les trois scénarios', () => rendre(), 'action ok'), el('p', 'meta', 'Les scénarios sont recalculés à chaque fois par les vrais moteurs, sur des données fictives.'),
      lienScenario('Un contrôle est avancé : le planning se réorganise tout seul', 'reviser.html?essai=controle'),
      lienScenario('Un cours déposé devient fiche, carte mentale et questions', 'cours.html?essai=depot&vue=fiche')))];
}

const VUES = { briefing: vueBriefing, sante: vueSante, sommeil: vueSommeil, notifications: vueNotifications, garde: vueGarde, assistant: vueAssistant, scenarios: vueScenarios };
function rendre() {
  const p = $('page'); p.innerHTML = '';
  try { VUES[page]().forEach((c) => p.appendChild(c)); } catch (e) { p.appendChild(el('p', 'message ko', 'Erreur : ' + e.message)); console.error(e); }
  document.querySelectorAll('#onglets button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.page === page)));
}

async function demarrer() {
  const lire = async (f) => (await fetch('donnees/' + f)).json();
  const [sante, mails, veille, pronote, autorisations] = await Promise.all(['sante.json', 'mails.json', 'veille.json', 'revisions/pronote.json', 'autorisations.json'].map(lire));
  D = { sante, mails, veille, pronote, autorisations };
  demo = await lire('demo.json');
  ton = memo('ton-journee') || (localStorage && (() => { try { return localStorage.getItem('jarvis-ton'); } catch { return null; } })()) || 'monsieur';
  $('ton').value = ton;
  $('ton').addEventListener('change', () => { ton = $('ton').value; memo('ton-journee', ton); try { localStorage.setItem('jarvis-ton', ton); } catch { /* rien */ } rendre(); });
  const h = (location.hash || '').slice(1);
  if (VUES[h]) page = h;
  document.querySelectorAll('#onglets button').forEach((b) => b.addEventListener('click', () => { page = b.dataset.page; history.replaceState(null, '', '#' + page); rendre(); }));
  rendre();
  const noms = ['cours-photosynthese.pdf', 'cours-photosynthese-enregistrement.m4a', 'capture-schema-chloroplaste.png', 'photo-cahier-p1.jpg'];
  depot = { docs: await Promise.all(noms.map((n) => lire(`depot/${n}.json`))), dico: await lire('depot/dictionnaire_exemple.json') };
  if (page === 'scenarios') rendre();
  activerHorsLigne();
}
demarrer();
