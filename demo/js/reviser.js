// Page RÉVISER : l'affichage. Tous les calculs viennent de reviser_calculs.js (vrai moteur, testé dans Node).
import * as R from './reviser_calculs.js';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const el = (tag, classe, texte) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; };
const bouton = (texte, f, classe = 'hud-bouton') => { const b = el('button', classe, texte); b.type = 'button'; b.addEventListener('click', f); return b; };
const jourTexte = (iso) => { const d = new Date(iso.slice(0, 10) + 'T12:00'); return `${JOURS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`; };
const heure = (iso) => iso.slice(11, 16).replace(':', ' h ');
let E = null, message = null;

function carte(titre, classe = '') { const c = el('section', 'hud-carte ' + classe); c.dataset.principal = ''; c.appendChild(el('h2', '', titre)); return c; }
function volet(titre, ...enfants) { const d = el('details', 'hud-volet'), corps = el('div'); d.append(el('summary', '', titre), corps); enfants.forEach((x) => corps.appendChild(x)); return d; }
function jauge(nom, v, max, couleur = '') {
  const j = el('div', 'hud-jauge ' + couleur), b = el('div', 'barre'), s = el('span');
  s.style.width = `${Math.round(100 * v / max)}%`; b.appendChild(s); j.append(el('span', '', nom), b, el('span', '', '')); return j;
}

function rendre() {
  const z = document.getElementById('cartes'); z.innerHTML = '';
  // 1. Ce qui a changé (une ligne + Annuler)
  if (E.lignes.length || message) {
    const c = carte('Ce qui a changé', 'or large'); c.id = 'changements';
    if (message) c.appendChild(el('p', '', message));
    const u = el('ul'); E.lignes.slice(0, 4).forEach((l) => u.appendChild(el('li', '', l))); c.appendChild(u);
    if (E.lignes.length > 4) c.appendChild(volet(`Et ${E.lignes.length - 4} autre(s) changement(s)`, ...E.lignes.slice(4).map((l) => el('p', '', l))));
    if (E.lignes.length) c.appendChild(bouton('Annuler ce changement', () => { R.annulerDernier(E); message = 'C’est annulé : le planning est revenu comme avant.'; rendre(); }, 'hud-bouton or'));
    z.appendChild(c);
  }
  // 2. Prochaine séance (objectif, 3 parties, puis un geste)
  const p = R.prochaine(E), s = carte('Prochaine séance');
  if (p) {
    s.appendChild(el('p', 'hud-chiffre', heure(p.debut)));
    s.appendChild(el('p', '', `${jourTexte(p.debut)} — ${p.matiere} : ${p.chapitre} (${p.duree} min)`));
    s.appendChild(el('p', 'sous', p.seance.objectif));
    const o = el('ol'); p.seance.parties.forEach((x) => o.appendChild(el('li', '', `${x.nom} — ${x.minutes} min`))); s.appendChild(o);
    s.appendChild(el('p', 'sous', 'Pourquoi maintenant : ' + p.raison + '.'));
    const g = el('div', 'hud-onglets'); g.setAttribute('aria-label', 'Comment s’est passée la séance ?');
    for (const r of ['facile', 'correct', 'difficile']) g.appendChild(bouton(r, () => { message = `Noté : « ${r} ».`; R.retour(E, p.uid, r); rendre(); }));
    const photo = el('label', 'hud-bouton'); photo.textContent = '📷 Photo de ma copie';
    const f = el('input'); f.type = 'file'; f.accept = 'image/*'; f.setAttribute('capture', 'environment'); f.hidden = true;
    f.addEventListener('change', () => { message = 'Photo reçue : JARVIS la corrige sur votre PC (démo : rien n’est envoyé).'; rendre(); });
    photo.appendChild(f); g.appendChild(photo);
    s.appendChild(el('p', '', 'Après la séance, un seul geste :')); s.appendChild(g);
  } else s.appendChild(el('p', '', 'Aucune séance à venir.'));
  z.appendChild(s);
  // 3. Ma semaine (le calendrier « Révisions » rempli)
  const w = carte('Ma semaine'), sem = R.semaine(E);
  const liste = el('ul');
  for (const j of sem.slice(0, 7)) {
    const li = el('li'); li.appendChild(el('b', '', jourTexte(j.jour) + ' : '));
    li.appendChild(document.createTextNode(j.creneaux.map((x) => x.affectation ? `${heure(x.creneau.debut)} ${x.affectation.matiere}` : `${heure(x.creneau.debut)} libre`).join(' · ')));
    liste.appendChild(li);
  }
  w.appendChild(liste);
  w.appendChild(volet('La semaine suivante', ...sem.slice(7).map((j) => el('p', '', `${jourTexte(j.jour)} : ` + j.creneaux.map((x) => x.affectation ? `${heure(x.creneau.debut)} ${x.affectation.matiere}` : `${heure(x.creneau.debut)} libre`).join(' · ')))));
  w.appendChild(bouton('Tout annuler dans mon agenda', () => { const n = R.annulerTout(E); message = `${n} créneau(x) ont retrouvé leur titre d’origine.`; rendre(); }));
  z.appendChild(w);
  // 4. Ce qui rapporte le plus
  const b = carte('Ce qui rapporte le plus'), bs = R.besoins(E).slice(0, 5), max = Math.max(...bs.map((x) => x.score), 1e-9);
  b.appendChild(el('p', 'sous', 'Chapitres faibles × contrôle proche × matière à remonter.'));
  bs.forEach((x, i) => { b.appendChild(jauge(`${x.matiere} — ${x.chapitre}`, x.score, max, i === 0 ? 'or' : '')); b.appendChild(el('p', 'sous', x.raison)); });
  z.appendChild(b);
  // 5. Réglages et scénarios (repliés)
  const r = carte('Réglages et essais');
  const sel = el('select'); sel.setAttribute('aria-label', 'Mon calendrier de révisions');
  E.calendriers.forEach((c) => { const o = el('option', '', c.nom); o.value = c.nom; if (c.nom === E.nomCalendrier) o.selected = true; sel.appendChild(o); });
  sel.addEventListener('change', () => { R.changerCalendrier(E, sel.value); message = `Calendrier de révisions : « ${sel.value} ».`; rendre(); });
  const lab = el('label', '', 'Mon calendrier de révisions : '); lab.appendChild(sel); r.appendChild(lab);
  const coef = el('label'), cb = el('input'); cb.type = 'checkbox'; cb.checked = E.coefficients;
  cb.addEventListener('change', () => { R.basculerCoefficients(E, cb.checked); rendre(); });
  coef.append(cb, document.createTextNode(' Tenir compte des coefficients (désactivé par défaut)')); r.appendChild(coef);
  const essais = el('div', 'hud-onglets');
  essais.appendChild(bouton('Essai : le contrôle de physique est avancé', () => { message = null; R.avancerControle(E, 'PHYSIQUE-CHIMIE', '2026-12-03'); rendre(); document.getElementById('changements')?.scrollIntoView({ behavior: 'smooth' }); }));
  essais.appendChild(bouton('Essai : une mauvaise note en SVT', () => { message = null; R.mauvaiseNote(E, 'SVT', 5); rendre(); }));
  essais.appendChild(bouton('Essai : un créneau saute', () => { message = null; const p2 = R.prochaine(E); if (p2) R.creneauSaute(E, p2.uid); rendre(); }));
  r.appendChild(volet('Essayer un changement', essais));
  const profils = el('div');
  for (const [m, pr] of Object.entries(E.profils)) {
    const ligne = el('p'); ligne.appendChild(el('b', '', m + ' : '));
    const d = el('select'); d.setAttribute('aria-label', `Durée des séances de ${m}`);
    [30, 45, 60].forEach((v) => { const o = el('option', '', `${v} min`); o.value = v; if (v === pr.duree) o.selected = true; d.appendChild(o); });
    d.addEventListener('change', () => { R.changerProfil(E, m, 'duree', +d.value); rendre(); });
    const f = el('select'); f.setAttribute('aria-label', `Difficulté ressentie en ${m}`);
    ['facile', 'moyenne', 'difficile'].forEach((v) => { const o = el('option', '', v); o.value = v; if (v === pr.difficulte) o.selected = true; f.appendChild(o); });
    f.addEventListener('change', () => { R.changerProfil(E, m, 'difficulte', f.value); rendre(); });
    ligne.append(d, f); profils.appendChild(ligne);
  }
  r.appendChild(volet('Profil de chaque matière (durée, difficulté)', profils));
  const a = el('a', 'hud-bouton', 'Révisions en détail (Pronote, coffre, Atelier)'); a.href = 'revisions.html'; r.appendChild(a);
  z.appendChild(r);
}

async function demarrer() {
  const lire = async (f) => (await fetch('donnees/eleve/' + f)).json();
  const [pronote, agenda, profils, historique] = await Promise.all([lire('pronote.json'), lire('agenda.json'), lire('profils.json'), lire('historique.json')]);
  E = R.creerEtat({ pronote, agenda, profils, historique });
  if (new URLSearchParams(location.search).get('essai') === 'controle') { R.avancerControle(E, 'PHYSIQUE-CHIMIE', '2026-12-03'); }
  rendre();
  window.__REVISER = { pret: true, etat: () => E };
}
demarrer().catch((e) => { document.getElementById('cartes').textContent = 'Démarrage impossible : ' + e.message; });
