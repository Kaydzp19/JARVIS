// Qualité automatique de la sphère : trois niveaux (élevé, moyen, léger).
// Au départ, un mini-test d'environ 60 images choisit le niveau. Ensuite un régulateur surveille le temps d'image :
// au-dessus de 20 ms pendant 2 s, il baisse d'un niveau ; sous 14 ms pendant 10 s (et 20 s après une baisse), il remonte.
// Fonction pure (aucun accès au navigateur) : testée dans Node et dans le navigateur.
export const NIVEAUX = ['leger', 'moyen', 'eleve'];
export const POINTS = { eleve: 30000, moyen: 12000, leger: 5000 };
export const PIXELS = { eleve: 2, moyen: 1.5, leger: 1 };

/** Niveau choisi par le mini-test : moyenne des temps d'image (ms). */
export function niveauDuTest(moyenneMs) {
  if (moyenneMs <= 18) return 'eleve';
  if (moyenneMs <= 28) return 'moyen';
  return 'leger';
}

/**
 * Régulateur. choix : 'auto' | 'eleve' | 'moyen' | 'leger'. image(dtMs, maintenantMs) renvoie le niveau courant.
 * Tant que le mini-test n'est pas fini (60 images), le niveau reste celui de départ.
 */
export function creerRegulateur(choix = 'auto', depart = 'moyen') {
  const R = { niveau: choix === 'auto' ? depart : choix, test: [], lentDepuis: null, rapideDepuis: null, derniereBaisse: -Infinity, changements: 0 };
  const changer = (n, t) => { if (n !== R.niveau) { R.niveau = n; R.changements++; R.lentDepuis = null; R.rapideDepuis = null; if (t !== undefined) R.derniereBaisse = t; } };
  return {
    get niveau() { return R.niveau; },
    get changements() { return R.changements; },
    get enTest() { return choix === 'auto' && R.test !== null; },
    image(dt, t) {
      if (choix !== 'auto' || !(dt > 0) || dt > 500) return R.niveau; // un onglet revenu de pause ne compte pas
      if (R.test !== null) {
        R.test.push(dt);
        if (R.test.length >= 60) {
          const tri = R.test.slice(10).sort((a, b) => a - b); // les 10 premières images (chargement) ne comptent pas
          const moyenne = tri.slice(0, Math.ceil(tri.length * 0.9)).reduce((s, x) => s + x, 0) / Math.ceil(tri.length * 0.9);
          R.test = null; changer(niveauDuTest(moyenne));
        }
        return R.niveau;
      }
      const i = NIVEAUX.indexOf(R.niveau);
      if (dt > 20) {
        R.rapideDepuis = null;
        if (R.lentDepuis === null) R.lentDepuis = t;
        else if (t - R.lentDepuis >= 2000 && i > 0) changer(NIVEAUX[i - 1], t);
      } else if (dt < 14) {
        R.lentDepuis = null;
        if (R.rapideDepuis === null) R.rapideDepuis = t;
        else if (t - R.rapideDepuis >= 10000 && t - R.derniereBaisse >= 20000 && i < NIVEAUX.length - 1) { const b = R.derniereBaisse; changer(NIVEAUX[i + 1]); R.derniereBaisse = b; }
      } else { R.lentDepuis = null; R.rapideDepuis = null; }
      return R.niveau;
    },
  };
}
