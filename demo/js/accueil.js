// ACCUEIL V6 (vue d'ensemble) : la sphère reste fixe au centre ; les widgets importants l'entourent ; en descendant,
// une section par projet (widgets FOURNIS par chaque projet : les projets séparés via leur extension, désactivables
// dans Réglages) et le journal récent. Écrire ou parler ouvre le chat sous la sphère (widgets effacés).
// Aussi : panneau d'un projet (la sphère reste visible), forme du jour, idée du matin, légende des couleurs.
// AUCUN contenu propre à un projet ici : le noyau ne connaît que des titres, des chiffres et des lignes.
import * as S from '../moteur/sante.js';
import { el, pluriel } from './outils.js';

const $ = (id) => document.getElementById(id);
const lire = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const vue = () => document.body.dataset.vue || 'accueil';
let projets = [];

// ---------------------------------------------------------------- chat sous la sphère
export function ouvrirChat() {
  if (document.body.classList.contains('chat-ouvert')) return;
  document.body.classList.add('chat-ouvert');
  window.scrollTo({ top: 0 });
}
export function fermerChat() {
  if (vue() === 'conversation') return;
  document.body.classList.remove('chat-ouvert');
  const q = $('question'); if (q) q.blur();
}

// ---------------------------------------------------------------- panneau d'un projet
function ouvrirProjet(p) {
  const pan = $('panneau-projet');
  if (!pan || !p) return;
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
  const t = $('forme-texte'); if (!t) return;
  try {
    const d = await (await fetch(new URL('../donnees/sante.json', import.meta.url))).json();
    const f = S.formeDuJour(d.jours);
    const [etat, detail] = f.texte.split(/\s*:\s*/);
    const charge = (f.texte.match(/Charge allégée[^.]*\./) || [''])[0];
    t.textContent = `${f.score} / 100 · ${etat.replace(/\.$/, '')}`;
    t.title = detail || '';
    $('forme-avis').textContent = [charge, 'Pas un avis médical.'].filter(Boolean).join(' ');
  } catch { t.textContent = 'Pas de données de santé.'; }
}

// ---------------------------------------------------------------- idée du matin (une phrase + sa source)
function ideeDuMatin(donnees) {
  const t = $('idee-texte'); if (!t) return;
  const props = donnees.projets.flatMap((p) => (p.propositions || []).map((x) => ({ ...x, projet: p.nom })));
  const idee = props.find((x) => /reveur|proposer/.test(x.acteur || '')) || props[0];
  if (!idee) { t.textContent = 'Pas d’idée gardée cette nuit.'; return; }
  t.textContent = idee.titre;
  $('idee-source').textContent = `Source : ${idee.projet} · ${pluriel((idee.notes || []).length, 'note')}`;
}

// ---------------------------------------------------------------- une section par projet (widgets fournis par le projet)
export const masques = () => { try { return JSON.parse(lire('jarvis-accueil-masques', '[]')); } catch { return []; } };
function rangee(titre, valeur, ligne) {
  const d = el('div', 'rangee');
  d.appendChild(el('span', '', titre));
  d.appendChild(el('span', 'valeur', String(valeur)));
  const f = document.createDocumentFragment(); f.appendChild(d);
  if (ligne) f.appendChild(el('p', 'ligne', ligne));
  return f;
}
async function sectionsProjets({ source, donnees }) {
  const g = $('projets-gauche'), dr = $('projets-droite');
  if (!g || !dr) return;
  const caches = new Set(masques());
  let taches = [];
  try { taches = await source.prochaines(40); } catch { /* rien */ }
  const extensions = source.extensions || [];
  let k = 0;
  for (const p of projets) {
    if (caches.has(p.id)) continue;
    const art = el('article', 'widget projet-widget');
    art.setAttribute('aria-label', 'Projet ' + p.nom);
    const h = el('h2', '', p.nom), a = el('a', 'lien', 'Ouvrir');
    a.href = p.href || `index.html?projet=${encodeURIComponent(p.id)}`;
    h.appendChild(a); art.appendChild(h);
    const ext = extensions.find((x) => x.projet === p.nom);
    let lignes = [];
    if (ext && ext.widgetsAccueil) {
      try { lignes = await ext.widgetsAccueil(); } catch { lignes = []; }
    } else {
      const d = donnees.projets.find((x) => x.nom === p.nom);
      const t = taches.find((x) => x.projet === p.nom);
      if (d) lignes.push({ titre: 'Notes', valeur: d.neurones.length });
      if (d) lignes.push({ titre: 'À valider', valeur: (d.propositions || []).length });
      lignes.push({ titre: 'Prochaine tâche', valeur: t ? (t.heure || t.date.slice(8, 10) + '/' + t.date.slice(5, 7)) : '—', ligne: t ? t.titre : 'Rien de prévu.' });
    }
    lignes.slice(0, 3).forEach((x) => art.appendChild(rangee(x.titre, x.valeur, x.ligne)));
    // un projet sur deux de chaque côté de la sphère ; le journal reste en bas de la colonne de droite
    if (k++ % 2) dr.insertBefore(art, dr.lastElementChild); else g.appendChild(art);
  }
}

// ---------------------------------------------------------------- les widgets importants s'effacent en défilant
function effacerEnDefilant() {
  if (vue() !== 'accueil') return;
  const widgets = [...document.querySelectorAll('.ecran1 .widget, .ecran1 .chat')];
  const haut = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--entete')) || 60;
  let prevu = false;
  const maj = () => {
    prevu = false;
    const h = haut() + 8;
    for (const w of widgets) {
      const r = w.getBoundingClientRect();
      w.style.opacity = r.top >= h ? '' : String(Math.max(0, Math.min(1, 1 - (h - r.top) / 110)));
    }
  };
  window.addEventListener('scroll', () => { if (!prevu) { prevu = true; requestAnimationFrame(maj); } }, { passive: true });
}

export async function installerAccueil({ source, donnees }) {
  ideeDuMatin(donnees);
  await sectionsProjets({ source, donnees });
  effacerEnDefilant();
  // les colonnes apparaissent une fois remplies : rien ne « saute » pendant le chargement
  const a = document.querySelector('.accueil'); if (a) a.classList.add('pret');
  window.__V6 = Object.assign(window.__V6 || {}, { accueil: true });
}

async function demarrer() {
  try { projets = (await (await fetch(new URL('../donnees/projets.json', import.meta.url))).json()).projets; } catch { projets = []; }
  if ($('panneau-projet-fermer')) $('panneau-projet-fermer').addEventListener('click', fermerProjet);
  if ($('chat-fermer')) $('chat-fermer').addEventListener('click', fermerChat);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('chat-ouvert')) fermerChat(); });
  const b = $('legende-ouvrir');
  if (b) b.addEventListener('click', () => { const l = $('legende'); l.hidden = !l.hidden; b.setAttribute('aria-expanded', String(!l.hidden)); });
  const q = new URLSearchParams(location.search).get('projet');
  const p = projets.find((x) => x.id === q);
  if (p && p.paquet) setTimeout(() => ouvrirProjet(p), 600);
  else if (p) setTimeout(() => { const sel = $('projet'); if (sel) { sel.value = p.id; sel.dispatchEvent(new Event('change')); } }, 600);
  forme();
  window.__V5 = { pret: true, ouvrirProjet: (id) => ouvrirProjet(projets.find((x) => x.id === id)), fermerProjet };
  window.__V6 = Object.assign(window.__V6 || {}, { ouvrirChat, fermerChat, ouvrirProjet: window.__V5.ouvrirProjet });
}
demarrer();
