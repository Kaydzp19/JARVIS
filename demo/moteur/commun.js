// Outils communs du moteur — jumeau de noyau/regions/commun.py (mêmes résultats, tests croisés).

export const REGLAGES = {
  poids_initial: 0.1, apprentissage: 0.10, oubli: 0.02, plafond: 1.0, seuil_archivage: 0.05,
  epinglage: true, deux_sens: true,
  nb_graines: 3, amorti: 0.8, pas: 2, seuil_propagation: 0.002, limite: 6,
  poids_sens: 0.50, poids_mots: 0.25, poids_force: 0.15, poids_importance: 0.10,
  amygdale: true, amygdale_ralentit_oubli: 0.5,
  facteur_urgence: 1.0, facteur_echeance: 1.0, facteur_enjeu: 1.0, facteur_repetition: 1.0,
  severite_thalamus: 0.5,
  memoire_capacite: 5, memoire_declin: 0.7, memoire_seuil: 0.2,
  apprentissage_routeur: true, seuil_escalade: 0.6, budget_api_eur: 10.0, part_abonnement: 0.15,
  autonomie: 1, quota_ecritures: 10,
  seuil_routine: 3,
  nb_candidates: 5, une_idee_par_projet: true, rejeu_renforce: true,
  debut_nuit: '00:00', fin_nuit: '05:45', veille: '06:00',
  propositions_visibles_au_demarrage: false,
  poids_non_valide: 0.8,
  oubli_en_courbe: false, espacement_min: 2,
  facteur_surprise: 1.0,
  dig_porte: true, dig_atomiser: true, dig_associer: true, dig_consolider: true,
  dig_abstraire: true, dig_reconsolider: true, dig_reflexion: true,
  seuil_quasi_doublon: 0.92, poids_synapse_quarantaine: 0.5, seuil_voisin: 0.2,
  seuil_contradiction: 0.5, seuil_fusion: 0.9, seuil_concept: 3, peremption_jours: 120,
  reflexion_inactivite: 10, seuil_reflexion: 0.35,
  lev_preparation: true, lev_contexte: true, lev_recoupement: true, lev_deux_passes: true,
  lev_lectures_multiples: true, lev_dictionnaire: true, lev_cloud: true,
  seuil_incertain: 0.6, validation_auto: false, seuil_validation_auto: 0.9,
  dep_restructurer: true, dep_couverture: true, dep_integrer: true,
  revisions_actives: false,
};

export const reglages = (surcharge) => ({ ...REGLAGES, ...(surcharge || {}) });

/** Quantifie un score (1e-9) : même ordre de tri qu'en Python. */
export const q = (x) => Math.floor(x * 1e9 + 0.5);

/** Tri par score décroissant puis identifiant. */
export function trier(elements, cleScore, cleId = 'id') {
  return elements.slice().sort((a, b) => (q(b[cleScore]) - q(a[cleScore])) || (a[cleId] - b[cleId]));
}

/** Générateur mulberry32 (mêmes tirages qu'en Python). */
export class Hasard {
  constructor(graine) { this.a = graine >>> 0; }
  suivant() {
    this.a = (this.a + 0x6D2B79F5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

const ENCODEUR = new TextEncoder();
/** Empreinte FNV-1a 32 bits (octets UTF-8). */
export function fnv1a(texte) {
  let h = 0x811C9DC5;
  for (const o of ENCODEUR.encode(String(texte))) { h ^= o; h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

export const graine = (...morceaux) => fnv1a(morceaux.map(String).join('|'));

const versJour = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
/** Nombre de jours de a à b (AAAA-MM-JJ). */
export const joursEntre = (a, b) => Math.round((versJour(b) - versJour(a)) / 86400000);

export const max = (liste, defaut = 0) => (liste.length ? liste.reduce((m, x) => (x > m ? x : m)) : defaut);
