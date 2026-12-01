// Écran principal V5 : panneau de projet (la sphère reste visible ; sa zone s'allume) et widget général « Forme du jour ».
// Aucun contenu scolaire ici : un projet « paquet » fournit ses pages, ouvertes dans le panneau.
import * as S from '../moteur/sante.js';

const $ = (id) => document.getElementById(id);
let projets = [];

function ouvrirProjet(p) {
  const pan = $('panneau-projet');
  $('panneau-projet-titre').textContent = p.nom;
  $('panneau-projet-cadre').src = p.pages || 'about:blank';
  pan.hidden = false; document.body.classList.add('projet-ouvert');
  const sel = $('projet');
  if (sel && [...sel.options].some((o) => o.value === p.id)) { sel.value = p.id; sel.dispatchEvent(new Event('change')); }   // la zone du projet s'allume
}
function fermerProjet() {
  $('panneau-projet').hidden = true; document.body.classList.remove('projet-ouvert');
  if (location.hash === '#panneau-projet') history.replaceState(null, '', location.pathname);
}

async function forme() {
  try {
    const d = await (await fetch('donnees/sante.json')).json(), jours = d.jours;
    const f = S.formeDuJour(jours);
    $('forme-texte').textContent = `${f.score} / 100 — ${f.texte}`;
    $('forme-avis').textContent = f.avis;
  } catch { $('forme-texte').textContent = 'Pas de données de santé.'; }
}

async function demarrer() {
  try { projets = (await (await fetch('donnees/projets.json')).json()).projets; } catch { projets = []; }
  $('panneau-projet-fermer').addEventListener('click', fermerProjet);
  const q = new URLSearchParams(location.search).get('projet');
  const p = projets.find((x) => x.id === q);
  if (p && p.paquet) setTimeout(() => ouvrirProjet(p), 600);
  else if (p) setTimeout(() => { const sel = $('projet'); if (sel) { sel.value = p.id; sel.dispatchEvent(new Event('change')); } }, 600);
  forme();
  window.__V5 = { pret: true, ouvrirProjet: (id) => ouvrirProjet(projets.find((x) => x.id === id)), fermerProjet };
}
demarrer();
