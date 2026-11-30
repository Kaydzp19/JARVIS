// Page AUJOURD'HUI (accueil V3) : 4 éléments principaux seulement — Parler à JARVIS, la séance du jour,
// le briefing (3 points, le reste dans un volet), la forme du jour. Données FICTIVES, vrais moteurs.
import * as J from './journee_calculs.js';
import * as RC from './revisions_calculs.js';

const JOUR = RC.MAINTENANT.slice(0, 10);
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const el = (tag, classe, texte) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; };
const lien = (texte, href, classe = 'hud-bouton') => { const a = el('a', classe, texte); a.href = href; return a; };
const ton = () => { try { return localStorage.getItem('jarvis-ton') || 'monsieur'; } catch { return 'monsieur'; } };

function carte(titre, classe = '') {
  const c = el('section', 'hud-carte ' + classe); c.dataset.principal = '';
  c.appendChild(el('h2', '', titre)); return c;
}
function volet(titre, ...enfants) {
  const d = el('details', 'hud-volet'), s = el('summary', '', titre), corps = el('div');
  enfants.forEach((x) => corps.appendChild(x)); d.append(s, corps); return d;
}

export function rendre(D, m) {
  const date = new Date(JOUR + 'T12:00');
  document.getElementById('salut').textContent = ton() === 'tutoiement' ? 'Bonjour.' : 'Bonjour, Monsieur.';
  document.getElementById('apercu').textContent = `${JOURS[date.getDay()]} ${date.getDate()} ${MOIS[date.getMonth()]} — votre journée en un coup d'œil : la séance de révision, le briefing et votre forme.`;
  const z = document.getElementById('cartes'); z.innerHTML = '';

  // 1. Parler à JARVIS
  const p = carte('Parler à JARVIS', 'or large');
  p.appendChild(el('p', 'sous', 'Posez une question à voix haute ou par écrit : « Qu’est-ce que je révise ce soir ? »'));
  const b = lien('🎙  Parler à JARVIS', 'cerveau.html#parler', 'hud-bouton principal grand hud-pulse'); b.id = 'parler';
  p.appendChild(b); z.appendChild(p);

  // 2. La séance du jour
  const s = carte('Séance du jour');
  const seances = m.plan.seances.filter((x) => x.debut.startsWith(JOUR) && x.statut === 'prevue').sort((a, c) => (a.debut < c.debut ? -1 : 1));
  if (seances.length) {
    const x = seances[0];
    s.appendChild(el('p', 'hud-chiffre', x.debut.slice(11, 16).replace(':', ' h ')));
    s.appendChild(el('p', '', `${x.matiere} — ${x.chapitre}`));
    s.appendChild(el('p', 'sous', `${x.duree} minutes. Pourquoi : ${x.raison}`));
    s.appendChild(lien('Commencer la séance', 'revisions.html', 'hud-bouton principal'));
  } else s.appendChild(el('p', '', 'Pas de séance aujourd’hui : repos bien mérité.'));
  z.appendChild(s);

  // 3. Le briefing
  const br = J.briefingDuJour(D, ton(), JOUR);
  const c = carte('Briefing');
  const points = [...br.points, ...(br.sante ? [br.sante.forme.texte] : [])];
  const veille = br.note.split('## Veille')[1];
  if (veille) points.push('Veille : ' + veille.split('\n').filter((l) => l.startsWith('- '))[0].slice(2));
  const liste = el('ul'); points.slice(0, 3).forEach((t) => liste.appendChild(el('li', '', t))); c.appendChild(liste);
  c.appendChild(volet('Tout le briefing', el('div', 'hud-texte-brut', br.note)));
  z.appendChild(c);

  // 4. La forme du jour
  const sa = J.santeDuJour(D.sante, JOUR);
  const f = carte('Forme du jour');
  f.appendChild(el('p', 'hud-chiffre', `${sa.forme.score} / 100`));
  f.appendChild(el('p', '', sa.forme.texte));
  f.appendChild(volet('Séance de sport proposée', el('p', '', sa.seance.texte)));
  f.appendChild(el('p', 'sous', sa.avis));
  z.appendChild(f);
}

async function demarrer() {
  const lire = async (f, json = true) => { const r = await fetch('donnees/' + f); if (!r.ok) throw new Error(f); return json ? r.json() : r.text(); };
  const [sante, mails, veille, pronote, agenda, coffre, gabarit] = await Promise.all([lire('sante.json'), lire('mails.json'), lire('veille.json'),
    lire('revisions/pronote.json'), lire('revisions/agenda.json'), lire('revisions/coffre.json'), lire('revisions/gabarit_seance.md', false)]);
  const D = { sante, mails, veille, pronote };
  const m = RC.creerMonde({ pronote, agenda, coffre, gabarit });
  rendre(D, m);
  window.__AUJ = { pret: true };
}
demarrer().catch((e) => { document.getElementById('cartes').textContent = 'Démarrage impossible : ' + e.message; });
