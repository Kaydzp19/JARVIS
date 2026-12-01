// Pages générales sobres : Mémoire (les notes de chaque projet), Rêve (la dernière nuit), Journal (ce que JARVIS a fait).
// Données FICTIVES (demo/donnees/demo.json), vrais moteurs. Les projets « paquets » étanches (comme Révisions) n'exposent
// ici que leur nom et leurs nombres : leur contenu se consulte dans leur propre panneau.
import * as R from '../moteur/reve.js';
import * as N from '../moteur/neocortex.js';
import * as L from '../moteur/langage.js';
import { reglages } from '../moteur/commun.js';

const el = (tag, classe, texte) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; };
const carte = (titre) => { const c = el('section', 'carte'); c.dataset.principal = ''; c.appendChild(el('h2', '', titre)); return c; };
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const date = (iso) => `${+iso.slice(8, 10)} ${MOIS[+iso.slice(5, 7) - 1]}`;

function entete(z, titre, apercu) { z.append(el('h1', '', titre), el('p', 'apercu', apercu)); }

const PAGES = {
  memoire(d, paquets, z) {
    entete(z, 'Mémoire', 'Les notes de chaque projet : combien, lesquelles sont à vérifier, les plus récentes. Les projets ne se mélangent jamais.');
    const g = el('div', 'grille');
    for (const p of d.projets) {
      const c = carte(p.nom), notes = d.notes.filter((n) => n.projet === p.nom);
      c.appendChild(el('p', '', `${notes.length} notes · ${notes.filter((n) => n.quarantaine).length} à vérifier · ${d.synapses.filter((s) => s.projet === p.nom && !s.archivee).length} liens entre notes`));
      if (paquets.has(p.nom)) c.appendChild(el('p', 'meta', 'Projet séparé : son contenu s’ouvre depuis la liste « Projets ».'));
      else {
        const u = el('ul');
        [...notes].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5).forEach((n) => u.appendChild(el('li', '', `${n.titre} (${date(n.date)})`)));
        c.appendChild(u);
      }
      g.appendChild(c);
    }
    z.appendChild(g);
  },
  reve(d, paquets, z) {
    entete(z, 'Rêve', 'Chaque nuit, JARVIS trie les souvenirs, rapproche des idées à l’intérieur de chaque projet et garde les meilleures pour le matin.');
    const modele = new L.FauxModele(), vecs = N.vecteurs(d.notes, modele);
    const cr = R.nuitComplete(d.notes, d.synapses, modele, d.aujourd_hui, [], d.rejetees, reglages(), vecs).compte_rendu;
    const g = el('div', 'grille');
    const t = carte('La nuit dernière');
    t.append(el('p', '', `${cr.tri.renforcees} liens renforcés, ${cr.tri.archivees} mis de côté (rien n’est supprimé), ${cr.tri.doublons.length} doublon(s) repéré(s).`),
      el('p', '', `${cr.reve.candidates} rapprochements essayés, toujours à l’intérieur d’un même projet.`));
    g.appendChild(t);
    const i = carte('Idées gardées pour le matin'), u = el('ul');
    const idees = cr.reveil.idees.filter((x) => !paquets.has(x.projet));
    idees.forEach((x) => { const li = el('li'); li.append(el('b', 'actif', x.projet + ' : '), document.createTextNode(x.idee)); u.appendChild(li); });
    const autres = cr.reveil.idees.length - idees.length;
    i.appendChild(idees.length ? u : el('p', '', 'Aucune idée assez solide cette nuit.'));
    if (autres) i.appendChild(el('p', 'meta', `${autres} idée(s) dans un projet séparé, visible(s) dans son panneau.`));
    g.appendChild(i);
    const h = carte('Les 30 dernières nuits'), nuits = d.historique.nuits.slice(-30);
    h.appendChild(el('p', '', `${nuits.reduce((s, n) => s + n.renforcees, 0)} liens renforcés, ${nuits.reduce((s, n) => s + n.archivees, 0)} mis de côté.`));
    g.appendChild(h);
    z.appendChild(g);
  },
  journal(d, paquets, z) {
    entete(z, 'Journal', 'Ce que JARVIS a fait, jour par jour : qui, quoi, pourquoi. Le détail d’un projet séparé reste dans son panneau.');
    const lignes = [...d.historique.journal].reverse(), c = carte('Derniers événements'), u = el('ul');
    let caches = 0;
    for (const j of lignes.slice(0, 40)) {
      if (j.projet && paquets.has(j.projet)) { caches++; continue; }
      const li = el('li'); li.append(el('b', '', `${date(j.date)} · ${j.projet || 'JARVIS'} : `), document.createTextNode(`${j.evenement} — ${j.raison}`)); u.appendChild(li);
    }
    c.appendChild(u);
    if (caches) c.appendChild(el('p', 'meta', `${caches} événement(s) d’un projet séparé : voir son panneau.`));
    z.appendChild(c);
  },
};

async function demarrer() {
  const page = document.body.dataset.page, z = document.getElementById('page');
  const [d, liste] = await Promise.all([fetch('donnees/demo.json').then((r) => r.json()), fetch('donnees/projets.json').then((r) => r.json())]);
  const paquets = new Set(liste.projets.filter((p) => p.paquet).map((p) => p.id));
  z.innerHTML = '';
  PAGES[page](d, paquets, z);
  window.__PAGE = { pret: true };
}
demarrer().catch((e) => { document.getElementById('page').textContent = 'Démarrage impossible : ' + e.message; });
