// Page RÉGLAGES (V6) : sections repliées ; chaque section rend ses vues à l'ouverture. Les calculs viennent de
// journee_calculs.js (vrais moteurs, testés dans Node). Préférences : voix, vue régions, widgets de projets sur l'accueil.
import * as J from './journee_calculs.js';
import * as Z from '../moteur/sommeil.js';
import { activerHorsLigne } from './hors_ligne.js';
import { chargerExtensions } from './extensions.js';

const $ = (id) => document.getElementById(id);
const NOMS = { jambes: 'Jambes', pectoraux: 'Pectoraux', dos: 'Dos', epaules: 'Épaules', bras: 'Bras', abdos: 'Abdos' };
let D = null, demo = null, extras = null, ton = 'monsieur';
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
  return [carte('Forme du jour', el('p', '', s.forme.texte), el('p', 'meta', `score ${s.forme.score}/100 · facteur de charge ×${String(s.forme.facteur).replace('.', ',')}`), el('p', 'avis', s.avis)),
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
  const etat = el('p', '', dort ? '[[lune]] Mode Sommeil : rien n’est envoyé, tout attend le réveil.' : '[[soleil]] Éveillé : les notifications partent.');
  const liste = el('ul', 'diff');
  notif.recus.slice(-12).reverse().forEach((r) => liste.appendChild(el('li', '', `${r.quand} · ${r.canal} · [${r.niveau}] ${r.titre} — ${r.texte}`)));
  return [carte('Essayer', etat,
    bouton('info', envoyer('info', false)), bouton('à voir', envoyer('a_voir', false)), bouton('urgent', envoyer('urgent', false)), bouton('sensible (donnée privée)', envoyer('a_voir', true)),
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
function vueScenarios() {
  const s1 = J.scenarioJournee(D), s2 = J.scenarioNuit(D, demo);
  return [carte('Une journée', frise(s1.etapes)), carte('Une nuit de rêve', frise(s2.etapes)),
    ...(extras || []).map((x) => carte(x.titre, x.res ? frise(x.res.etapes) : el('p', 'meta', 'Chargement des données fictives…'))),
    large(carte('Rejouer', bouton('Rejouer les trois scénarios', () => rendre(), 'action ok'), el('p', 'meta', 'Les scénarios sont recalculés à chaque fois par les vrais moteurs, sur des données fictives.')))];
}

const VUES = { briefing: vueBriefing, sante: vueSante, sommeil: vueSommeil, notifications: vueNotifications, garde: vueGarde, assistant: vueAssistant, scenarios: vueScenarios };
const ANCRES = { briefing: 's-briefing', sante: 's-sante', sommeil: 's-reve', notifications: 's-notifications', garde: 's-expert', assistant: 's-autorisations', scenarios: 's-expert' };
function rendreSection(d) {
  const z = d.querySelector('.corps');
  [...z.children].filter((x) => !x.classList.contains('large') || !x.querySelector('a')).forEach((x) => x.remove());
  try { d.dataset.vue.split(' ').forEach((v) => VUES[v]().forEach((c) => z.appendChild(c))); } catch (e) { z.appendChild(el('p', 'message ko', 'Erreur : ' + e.message)); console.error(e); }
}
/** Rend à nouveau les sections ouvertes (après une action). */
function rendre() { document.querySelectorAll('details[data-vue][open]').forEach(rendreSection); }
function ouvrir(id) { const d = $(ANCRES[id] || id); if (d) { d.open = true; if (d.dataset.vue) rendreSection(d); d.scrollIntoView({ block: 'start' }); } }

const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } return v; };
async function preferences() {
  const voix = $('pref-voix'), regions = $('pref-regions');
  voix.checked = pref('jarvis-voix') === '1';
  voix.disabled = !(window.speechSynthesis && window.SpeechSynthesisUtterance);
  voix.addEventListener('change', () => pref('jarvis-voix', voix.checked ? '1' : '0'));
  regions.checked = pref('jarvis-vue-regions') === '1';
  regions.addEventListener('change', () => pref('jarvis-vue-regions', regions.checked ? '1' : '0'));
  const reel = pref('jarvis-mode-actuel') === 'reel';
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
  $('mode-texte').textContent = reel ? 'Réel : tes vraies données, sur ton PC.'
    : 'Démo : données fictives, calculées dans le navigateur.' + (local ? '' : ' Le mode réel tourne seulement sur ton PC.');
  $('mode-lien').href = local ? (reel ? 'index.html?demo=1' : 'index.html') : 'index.html';
  $('mode-lien').textContent = local ? (reel ? 'Passer en démo' : 'Ouvrir l’accueil (réel si le serveur tourne)') : 'Ouvrir l’accueil';
  let projets = [];
  try { projets = (await (await fetch('donnees/projets.json')).json()).projets; } catch { /* rien */ }
  let caches = []; try { caches = JSON.parse(pref('jarvis-accueil-masques') || '[]'); } catch { caches = []; }
  const z = $('accueil-projets');
  projets.forEach((p) => {
    const b = el('button', 'puce', p.nom); b.type = 'button'; b.setAttribute('aria-pressed', String(!caches.includes(p.id)));
    b.addEventListener('click', () => {
      caches = caches.includes(p.id) ? caches.filter((x) => x !== p.id) : caches.concat([p.id]);
      pref('jarvis-accueil-masques', JSON.stringify(caches)); b.setAttribute('aria-pressed', String(!caches.includes(p.id)));
    });
    z.appendChild(b);
  });
}

async function demarrer() {
  const lire = async (f) => (await fetch('donnees/' + f)).json();
  const [sante, mails, veille, autorisations] = await Promise.all(['sante.json', 'mails.json', 'veille.json', 'autorisations.json'].map(lire));
  D = { sante, mails, veille, autorisations, projets: [] };
  demo = await lire('demo.json');
  const extensions = await chargerExtensions();            // les projets séparés ajoutent leurs lignes au briefing
  for (const x of extensions) if (x.contributionJournee) D.projets.push(x.contributionJournee(x.donneesJournee ? await x.donneesJournee() : null, J.AUJOURDHUI));
  extras = extensions.filter((x) => x.scenarioJournee).map((x) => ({ titre: x.scenarioJournee.titre, calcul: x.scenarioJournee, res: null }));
  ton = memo('ton-journee') || (localStorage && (() => { try { return localStorage.getItem('jarvis-ton'); } catch { return null; } })()) || 'monsieur';
  $('ton').value = ton;
  $('ton').addEventListener('change', () => { ton = $('ton').value; memo('ton-journee', ton); try { localStorage.setItem('jarvis-ton', ton); } catch { /* rien */ } rendre(); });
  document.querySelectorAll('details[data-vue]').forEach((d) => d.addEventListener('toggle', () => { if (d.open) rendreSection(d); }));
  preferences();
  const h = (location.hash || '').slice(1);
  if (h) ouvrir(h);
  window.__REGLAGES = { pret: true, ouvrir };
  for (const x of extras) x.res = await x.calcul.calculer(demo);
  rendre();
  activerHorsLigne();
}
demarrer();
