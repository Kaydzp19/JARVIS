// L'état de l'application : la CONFIGURATION (donnée validée par les schémas) et les DONNÉES (notes, dépôts…).
// Enregistré dans le navigateur (localStorage ; les fichiers non lus vont dans IndexedDB, voir fichiers.js),
// ou, si lancer.py tourne en local, dans le dossier de données de l'utilisateur. Rien n'est envoyé ailleurs.
// Rien n'est écrit avant la première action de la personne.
// Première ouverture (rien d'enregistré) : des DONNÉES FICTIVES (donnees/fictif.json), signalées en haut de la page.
// « Tout effacer » repart de zéro pour de bon (une marque reste pour ne pas les recharger). « ?vide » : départ vide.
// Annuler / Rétablir pour la configuration ; historique des 20 dernières modifications avec sauvegarde.
import { configVide, validerConfig } from './noyau/schemas.js';
import { copie } from './noyau/outils.js';

const CLE = 'jarvis-generique';
const CLE_VIDE = 'jarvis-generique-vide';
const GARDER = 20;
export const donneesVides = () => ({ notes: [], a_valider: [], a_classer: [], journal: [], depot: [], plans: {}, liens: [],
  nuit: null, services: {}, coches: {}, valeurs: {}, historique: [], sante: {}, fichiers: [], dernier_export: null });
const E = { cfg: null, don: null, annuler: [], retablir: [], abonnes: [], serveur: false, memoire: null, persistance: null, demande: false };
/** true : le navigateur protège ce stockage ; false : il peut l'effacer ; null : pas encore demandé ou inconnu. */
export const persistance = () => E.persistance;
export const cfg = () => E.cfg;
export const don = () => E.don;
export const peutAnnuler = () => E.annuler.length > 0;
export const peutRetablir = () => E.retablir.length > 0;
export const abonner = (f) => E.abonnes.push(f);
const prevenir = () => E.abonnes.forEach((f) => f());

function lireLocal() {
  try { const s = localStorage.getItem(CLE); return s ? JSON.parse(s) : null; } catch { return E.memoire; }
}
function ecrire() {
  const doc = { cfg: E.cfg, don: E.don };
  if (E.serveur) {
    fetch('../api/etat', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc) }).catch(() => {});
  }
  try { localStorage.setItem(CLE, JSON.stringify(doc)); } catch { E.memoire = copie(doc); }
  // première écriture : on demande au navigateur de ne pas effacer ce stockage tout seul
  if (!E.demande) {
    E.demande = true;
    const st = navigator.storage;
    if (st && st.persist) st.persist().then((v) => { E.persistance = v; prevenir(); }).catch(() => { E.persistance = false; prevenir(); });
    else E.persistance = false;
  }
}
export async function charger() {
  let doc = null;
  // avec lancer.py (adresse « ?local=1 ») : l'état vit dans le dossier de données de l'utilisateur
  if (new URLSearchParams(location.search).has('local')) try {
    const r = await fetch('../api/etat', { cache: 'no-store' });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) { doc = await r.json(); E.serveur = true; }
  } catch { /* version web : pas de serveur */ }
  if (!doc) doc = lireLocal();
  if (!doc && !E.serveur) doc = await fictif();
  if (doc && navigator.storage && navigator.storage.persisted) {
    E.demande = true;
    try { E.persistance = await navigator.storage.persisted(); if (!E.persistance) E.demande = false; } catch { E.persistance = null; }
  }
  E.cfg = doc && doc.cfg && !validerConfig(doc.cfg).length ? doc.cfg : configVide();
  E.don = { ...donneesVides(), ...((doc && doc.don) || {}) };
}
/** Les données fictives de la première ouverture, ou null (départ vide demandé, déjà effacées, ou illisibles). */
async function fictif() {
  try {
    if (new URLSearchParams(location.search).has('vide') || localStorage.getItem(CLE_VIDE)) return null;
  } catch { return null; }
  try {
    const [F, { construireFictif }] = await Promise.all([fetch('./donnees/fictif.json').then((r) => r.json()), import('./noyau/fictif.js')]);
    const r = construireFictif(F, new Date());
    return r.erreurs.length ? null : { cfg: r.cfg, don: r.don };
  } catch { return null; }
}
export const estFictif = () => !!(E.don && E.don.fictif);
/** Applique une nouvelle configuration si elle est valide. Renvoie la liste des erreurs (vide = appliquée). */
export function appliquer(nouvelle, resume = { cle: 'histo.modif', vars: {} }) {
  const errs = validerConfig(nouvelle);
  if (errs.length) return errs;
  E.annuler.push(copie(E.cfg)); if (E.annuler.length > 50) E.annuler.shift();
  E.retablir = [];
  E.don.historique.push({ date: new Date().toISOString().slice(0, 16), resume, sauvegarde: copie(E.cfg) });
  E.don.historique = E.don.historique.slice(-GARDER);
  E.cfg = copie(nouvelle);
  ecrire(); prevenir();
  return [];
}
export function annuler() {
  if (!E.annuler.length) return false;
  E.retablir.push(copie(E.cfg)); E.cfg = E.annuler.pop(); ecrire(); prevenir(); return true;
}
export function retablir() {
  if (!E.retablir.length) return false;
  E.annuler.push(copie(E.cfg)); E.cfg = E.retablir.pop(); ecrire(); prevenir(); return true;
}
/** Modifie les données (pas la configuration) : fn reçoit une copie à modifier. */
export function donnees(fn, silencieux = false) {
  const d = copie(E.don); fn(d); E.don = d; ecrire(); if (!silencieux) prevenir();
}
export function journal(cle, vars = {}) {
  const jours = ((E.cfg.modules.cerveau || {}).reglages || {}).journal_jours || 90;
  const limite = new Date(Date.now() - jours * 864e5).toISOString().slice(0, 16);
  donnees((d) => { d.journal.unshift({ date: new Date().toISOString().slice(0, 16), cle, vars }); d.journal = d.journal.filter((j) => j.date >= limite).slice(0, 200); }, true);
}
/** Tout effacer (avec confirmation dans l'interface) : version vide, aucune trace. */
export function toutEffacer() {
  E.cfg = configVide(); E.don = donneesVides(); E.annuler = []; E.retablir = []; E.demande = false; E.persistance = null;
  if (E.serveur) ecrire();
  // rien ne reste dans le navigateur, sauf la marque « déjà effacé » (sans elle, les données fictives reviendraient)
  else { try { localStorage.removeItem(CLE); localStorage.setItem(CLE_VIDE, '1'); } catch { E.memoire = null; } }
  import('./fichiers.js').then((f) => f.toutRetirer()).catch(() => {});
  prevenir();
}
export function remplacerTout(c, d) {
  E.cfg = copie(c); E.don = { ...donneesVides(), ...(d ? copie(d) : {}) }; E.annuler = []; E.retablir = []; ecrire(); prevenir();
}
