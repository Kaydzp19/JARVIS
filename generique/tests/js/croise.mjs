// Exécute les cas croisés (fichier JSON en argument) avec le jumeau JS et écrit les résultats en JSON.
// Le test Python tests/test_croises.py compare avec le noyau Python.
import fs from 'node:fs';
import { installerNoyau, traducteur } from './charger.mjs';
import * as schemas from '../../interface/js/noyau/schemas.js';
import * as modeles from '../../interface/js/noyau/modeles.js';
import * as traitement from '../../interface/js/noyau/traitement.js';
import * as planificateur from '../../interface/js/noyau/planificateur.js';
import * as objectifs from '../../interface/js/noyau/objectifs.js';
import * as intentions from '../../interface/js/noyau/intentions.js';
import * as entretien from '../../interface/js/noyau/entretien.js';
import * as widgets from '../../interface/js/noyau/widgets.js';
import * as operations from '../../interface/js/noyau/operations.js';
import * as cerveau from '../../interface/js/noyau/cerveau.js';
import * as garde from '../../interface/js/noyau/garde.js';

installerNoyau();
const F = {
  valider_config: (c) => schemas.validerConfig(c),
  valider_palette: (a) => schemas.verifierPalette(a),
  contraste: (a, b) => schemas.contraste(a, b),
  corriger: (a, b) => schemas.corriger(a, b),
  rendre: (m, ctx, l) => modeles.rendre(m, ctx, traducteur(l)),
  nom_fichier: (n, ctx) => modeles.nomFichier(n, ctx),
  modeles_fournis: (l) => modeles.modelesFournis(traducteur(l)),
  executer: (tr, f, ctx, l) => traitement.executer(tr, f, ctx, traducteur(l)),
  lire_ics: (t) => planificateur.lireIcs(t),
  planifier: (r, b, o, s, m) => planificateur.planifier(r, b, o, s, m),
  comparer: (a, b) => planificateur.comparer(a, b),
  lundi: (j) => planificateur.lundi(j),
  scenario: (o, a, b, c) => objectifs.scenario(o, a, b, c),
  radar: (o) => objectifs.radar(o),
  reconnaitre: (t, l) => intentions.reconnaitre(t, l),
  construire: (r, l, c) => entretien.construire(r, traducteur(l), c),
  valeur: (w, d) => widgets.valeur(w, d),
  calculer: (e) => widgets.calculer(e),
  slug: (n) => operations.slug(n),
  ajouter: (c, col, ch) => operations.ajouter(c, col, ch),
  supprimer_projet: (c, i, conf) => operations.supprimerProjet(c, i, conf),
  exporter: (c) => operations.exporter(c),
  charger_exemples: (c, l) => operations.chargerExemples(c, traducteur(l)),
  retirer_exemples: (c) => operations.retirerExemples(c),
  appliquer_proposition: (c, p) => operations.appliquerProposition(c, p),
  deplacer_widget: (c, i, s) => operations.deplacerWidget(c, i, s),
  rever: (n, p) => cerveau.rever(n, p),
  idee: (n, j) => cerveau.idee(n, j),
  autoriser: (a, b, c) => garde.autoriser(a, b, c),
  outils_permis: (a, p) => garde.outilsPermis(a, p),
};
const cas = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = cas.map(({ f, args }) => {
  try { return { ok: F[f](...args) }; } catch (e) { return { erreur: String(e.message || e) }; }
});
process.stdout.write(JSON.stringify(out));
