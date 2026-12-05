// Mode exploration (adresse #/exploration) : un clic ou un toucher sur la sphère l'agrandit sur tout l'écran.
// Le contenu glisse hors de l'écran AVANT que la sphère grandisse (jamais dessus). On peut tourner, zoomer
// (molette, pincement, + et −), cliquer un neurone (titre, projet, nombre de liens), suivre les liens de neurone en
// neurone, chercher un mot (vague orange, puis seules les notes trouvées restent allumées, par titre et texte local).
// La fiche du neurone et la liste des notes sont dans un panneau réservé, à côté (PC) ou sous la sphère (mobile).
// La liste des notes double la sphère : navigable au clavier, lisible par un lecteur d'écran.
// Sans note : « Ajoute une note pour créer le premier neurone », rien de cliquable inventé.
import { t } from './i18n.js';
import { cfg, don } from './etat.js';
import { creer } from './formulaire.js';
import { mode, modeActuel, estPC } from './plateau.js';

const $ = (id) => document.getElementById(id);

export function installerExploration() {
  const E = { active: false, choisi: null, trouves: null, mot: '' };
  const sph = () => window.__jarvis.sphere;
  const notes = () => don().notes;
  const projetDe = (n) => cfg().projets.find((p) => p.id === n.projet);
  const voisins = (id) => don().liens.filter((l) => l[0] === id || l[1] === id).map((l) => (l[0] === id ? l[1] : l[0]))
    .filter((v) => { const a = notes().find((n) => n.id === id), b = notes().find((n) => n.id === v); return a && b && a.projet === b.projet; });

  function panneau() {
    const z = $('explo-panneau'); z.replaceChildren();
    const ns = notes();
    if (!ns.length) {
      z.appendChild(creer('h2', '', t('explo.titre'))).id = 'explo-titre';
      z.appendChild(creer('p', 'vide', t('explo.vide')));
      return;
    }
    if (E.choisi) {
      const n = ns.find((x) => x.id === E.choisi);
      if (n) {
        const f = creer('div', 'fiche'); f.dataset.fiche = n.id;
        const h = creer('h2', '', n.titre); h.id = 'explo-titre'; f.appendChild(h);
        const dl = creer('dl'), v = voisins(n.id);
        dl.append(creer('dt', '', t('explo.projet')), creer('dd', '', (projetDe(n) || {}).nom || '—'),
          creer('dt', '', t('explo.liens')), creer('dd', '', String(v.length)));
        f.appendChild(dl);
        if (v.length) {
          f.appendChild(creer('h3', 'aide', t('explo.suivre')));
          const ul = creer('ul', 'liste');
          for (const id of v) { const o = ns.find((x) => x.id === id); const li = creer('li'); const b = creer('button', '', o.titre); b.type = 'button'; b.dataset.voisin = id; b.onclick = () => choisir(id); li.appendChild(b); ul.appendChild(li); }
          f.appendChild(ul);
        }
        const r = creer('div', 'rangee'); const b = creer('button', 'bouton', t('explo.liste')); b.type = 'button'; b.onclick = () => choisir(null); r.appendChild(b);
        f.appendChild(r); z.appendChild(f);
        return;
      }
      E.choisi = null;
    }
    const h = creer('h2', '', E.trouves ? t('explo.trouves', { n: E.trouves.length, mot: E.mot }) : t('explo.notes', { n: ns.length })); h.id = 'explo-titre';
    z.appendChild(h);
    const liste = E.trouves ? ns.filter((n) => E.trouves.includes(n.id)) : ns;
    if (!liste.length) z.appendChild(creer('p', 'vide', t('explo.rien_trouve')));
    const ul = creer('ul', 'liste'); ul.dataset.notes = '1';
    for (const n of liste.slice().reverse()) {
      const li = creer('li'), b = creer('button', '', n.titre); b.type = 'button'; b.dataset.note = n.id;
      b.setAttribute('aria-label', t('explo.ouvrir_note', { titre: n.titre, projet: (projetDe(n) || {}).nom || '' }));
      b.onclick = () => choisir(n.id); li.appendChild(b); ul.appendChild(li);
    }
    z.appendChild(ul);
    if (E.trouves) { const r = creer('div', 'rangee'); const b = creer('button', 'bouton', t('explo.effacer')); b.type = 'button'; b.onclick = () => chercher(''); r.appendChild(b); z.appendChild(r); }
  }
  function choisir(id) {
    E.choisi = id; sph()?.choisir(id); if (id) sph()?.viser(id);
    panneau();
    const cible = $('explo-panneau').querySelector(id ? '.fiche h2' : 'h2');
    if (cible) { cible.tabIndex = -1; cible.focus({ preventScroll: true }); }
  }
  /** Cherche dans les titres et le texte des notes, ici, dans le navigateur. */
  function chercher(mot) {
    E.mot = mot.trim(); const q = E.mot.toLowerCase();
    if (!q) { E.trouves = null; sph()?.effacerRecherche(); panneau(); return; }
    E.trouves = notes().filter((n) => (n.titre + '\n' + (n.contenu || '')).toLowerCase().includes(q)).map((n) => n.id);
    E.choisi = null; sph()?.choisir(null);
    sph()?.mettreEtat('recherche'); sph()?.chercher(E.trouves);
    setTimeout(() => { if (sph()?.etat().etat === 'recherche') sph().mettreEtat('veille'); }, 1200);
    panneau();
  }

  async function entrer() {
    if (E.active) return;
    E.active = true;
    const barre = $('explo-barre'), pan = $('explo-panneau');
    barre.classList.add('attente'); pan.classList.add('attente'); barre.hidden = false; pan.hidden = false;
    panneau();
    sph()?.mode('exploration');
    await mode('exploration');
    if (!E.active) return;
    barre.classList.remove('attente'); pan.classList.remove('attente');
    $('explo-mot').focus({ preventScroll: true });
  }
  async function sortir() {
    if (!E.active) return;
    E.active = false; E.trouves = null; E.choisi = null; E.mot = ''; $('explo-mot').value = '';
    sph()?.effacerRecherche(); sph()?.choisir(null);
    $('explo-barre').hidden = true; $('explo-panneau').hidden = true;
    await mode('accueil');
    sph()?.mode(estPC() ? 'flux' : 'fixe');
    $('plateau').focus({ preventScroll: true });
  }
  const quitter = () => { if (history.state && history.state.jarvis) history.back(); else { history.replaceState(null, '', location.pathname + location.search); dispatchEvent(new HashChangeEvent('hashchange')); } };

  $('explo-retour').onclick = quitter;
  $('explo-plus').onclick = () => sph()?.zoomer(1.25);
  $('explo-moins').onclick = () => sph()?.zoomer(0.8);
  $('explo-chercher').addEventListener('submit', (e) => { e.preventDefault(); chercher($('explo-mot').value); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && E.active) { e.preventDefault(); quitter(); } });
  // le plateau au clavier : flèches pour tourner, Entrée ou Espace pour explorer
  $('plateau').addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key];
    if (k) { e.preventDefault(); sph()?.tourner(k[0], k[1]); return; }
    if ((e.key === 'Enter' || e.key === ' ') && !E.active && modeActuel() === 'accueil') { e.preventDefault(); location.hash = '#/exploration'; }
  });

  return {
    entrer, sortir, chercher, choisir,
    active: () => E.active,
    rafraichir: () => { if (E.active) panneau(); },
    /** Un clic (sans glisser) sur la sphère : à l'accueil, on entre ; en exploration, on choisit ce qui est dessous. */
    clic(x, y) {
      if (!E.active) { if (modeActuel() === 'accueil') location.hash = '#/exploration'; return; }
      const r = sph()?.trouver(x, y);
      if (!r) return;
      if (r.type === 'neurone') choisir(r.id);
      else choisir(r.a === E.choisi ? r.b : r.a);
    },
  };
}
