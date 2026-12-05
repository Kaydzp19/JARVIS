// DÉMO : les DONNÉES FICTIVES de la première visite (donnees/fictif.json) : une configuration et des données complètes,
// construites avec les mêmes opérations que l'interface (donc valides), aux dates relatives à aujourd'hui.
// Les liens entre notes et la nuit viennent du vrai rêve (rever) ; le planning, du vrai planificateur.
// Fonction PURE : aucune lecture, aucune écriture ; testée dans Node (generique-demo/tests/fictif.test.mjs).
import { configVide, validerConfig } from '../noyau/schemas.js';
import { ajouter } from '../noyau/operations.js';
import { rever } from '../noyau/cerveau.js';
import { lireIcs, planifier, lundi } from '../noyau/planificateur.js';

const jourTexte = (base, j) => new Date(base.getTime() + j * 864e5).toISOString().slice(0, 10);
const date = (base, j, h = '09:00') => `${jourTexte(base, j)}T${h}`;
const ics = (lignes) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...lignes, 'END:VCALENDAR'].join('\r\n');

/**
 * F : contenu de fictif.json ; maintenant : Date. Renvoie {cfg, don, erreurs}.
 * erreurs : liste vide si la configuration est valide (sinon l'appelant garde le départ vide).
 */
export function construireFictif(F, maintenant = new Date()) {
  const base = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate()));
  let c = configVide(), id;
  const ids = {};
  for (const mid of ['objectifs', 'planificateur', 'sante']) {
    if (c.modules[mid]) Object.assign(c.modules[mid], { actif: true, permissions_acceptees: true });
  }
  if (c.modules.sante) c.modules.sante.reglages.indicateurs = F.sante.indicateurs;
  for (const p of F.projets) {
    [c, id] = ajouter(c, 'projets', { nom: p.nom, icone: p.icone, couleur: p.couleur, description: p.description });
    ids[p.cle] = id;
  }
  for (const o of F.objectifs) [c] = ajouter(c, 'objectifs', o);

  const don = { valeurs: {}, coches: {}, sante: { ...F.sante.valeurs } };
  for (const w of F.widgets) {
    const champs = { titre: w.titre, type: w.type, source: 'manuel', projet: ids[w.projet] ?? null, taille: w.taille || 'M' };
    if (w.type === 'hologramme') Object.assign(champs, { valeur: JSON.stringify(F.scene), rafraichir: 'jamais' });
    else if (w.valeurs) champs.valeur = w.type === 'courbe' ? w.valeurs.join(', ') : String(w.valeurs[w.valeurs.length - 1]);
    else champs.valeur = w.texte || '';
    [c, id] = ajouter(c, 'widgets', champs);
    // l'historique de la page du widget : une valeur tous les « pas » jours, la dernière aujourd'hui
    if (w.valeurs) don.valeurs[id] = w.valeurs.map((v, i) => ({ date: date(base, (i - w.valeurs.length + 1) * w.pas, '20:00'), v }));
    if (w.coches) don.coches[id] = [...w.coches];
  }

  // agenda : les créneaux libres de cette semaine et de la suivante, planifiés par le vrai planificateur
  const semaine = lundi(jourTexte(base, 0)), d0 = new Date(semaine + 'T00:00:00Z');
  const evs = [0, 7].flatMap((dec) => F.agenda.creneaux.map((k, i) => {
    const j = jourTexte(d0, k.jour + dec).replace(/-/g, '');
    return ['BEGIN:VEVENT', `UID:creneau-${dec}-${i}`, `DTSTART:${j}T${k.debut.replace(':', '')}00`, `DTEND:${j}T${k.fin.replace(':', '')}00`, `SUMMARY:${F.agenda.nom}`, 'END:VEVENT'];
  })).flat();
  let cal;
  [c, cal] = ajouter(c, 'calendriers', { nom: F.agenda.nom, contenu: ics(evs), cible: true });
  const blocs = lireIcs(c.calendriers.find((x) => x.id === cal).contenu), plans = {};
  for (const r of F.agenda.regles) {
    let rid;
    [c, rid] = ajouter(c, 'regles', { nom: r.nom, calendrier: cal, duree: r.duree, frequence: r.frequence, jours: r.jours, projet: ids[r.projet] });
    const regle = c.regles.find((x) => x.id === rid), pris = () => Object.values(plans).flatMap((p) => p.seances);
    const seances = [semaine, jourTexte(d0, 7)].flatMap((s) => planifier([regle], blocs, pris(), s));
    plans[ids[r.projet]] = { seances, precedent: null };
  }

  let n = 0;
  const notes = F.notes.map((x) => ({ id: `n-${String(++n).padStart(2, '0')}`, projet: ids[x.projet], titre: x.titre, contenu: x.contenu, date: date(base, x.j, '19:00') }));
  const reve = rever(notes, c.modules.cerveau.reglages.reve_plafond);
  const a_valider = F.a_valider.map((x, i) => ({ id: `v-${i + 1}`, type: 'note', projet: ids[x.projet],
    note: { id: `n-v${i + 1}`, projet: ids[x.projet], titre: x.titre, contenu: x.contenu, date: date(base, x.j, '06:30') }, date: date(base, x.j, '06:30') }));
  const journal = [
    { date: date(base, 0, '03:00'), cle: 'journal.reve', vars: { n: reve.relues, l: reve.liens.length } },
    ...F.journal.map((x) => ({ date: date(base, x.j, x.h), cle: x.cle, vars: { ...x.vars } })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));
  Object.assign(don, { fictif: true, notes, liens: reve.liens, nuit: { date: date(base, 0, '03:00'), relues: reve.relues, liens: reve.liens.length },
    a_valider, journal, plans });
  return { cfg: c, don, erreurs: validerConfig(c) };
}
