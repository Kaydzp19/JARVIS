// Pont de SECOURS Pronote → JARVIS, avec la bibliothèque Pawnote (https://github.com/LiterateInk/Pawnote.js).
// Appelé par projets/revisions/pronote/pawnote.py :  node projets/revisions/scripts/pronote/pont_pawnote.mjs lire_tout <du> <au>
// Les identifiants arrivent par la variable JARVIS_PRONOTE (jamais écrits ici). Sortie : JSON au format « brut » de JARVIS.
// ⚠ Non testé sans compte réel : les noms de fonctions de Pawnote changent selon les versions ; le jour 1, lancer
//    node projets/revisions/scripts/pronote/pont_pawnote.mjs version   et vérifier JOUR1_RISQUES.md. LECTURE SEULE : aucune écriture sur Pronote.
const [, , commande, du, au] = process.argv;
let pawnote;
try { pawnote = await import('pawnote'); } catch (e) { console.error('pawnote non installé : cd scripts/pronote && npm install pawnote'); process.exit(2); }
if (commande === 'version') { console.log(JSON.stringify({ pawnote: Object.keys(pawnote).slice(0, 40) })); process.exit(0); }
if (commande !== 'lire_tout') { console.error('commande inconnue'); process.exit(2); }
const creds = JSON.parse(process.env.JARVIS_PRONOTE || '{}');
const jour = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null), heure = (d) => (d ? new Date(d).toTimeString().slice(0, 5) : null);
const matiere = (x) => (x && (x.subject?.name || x.subject?.label)) || '?';
try {
  const session = pawnote.createSessionHandle();
  const ref = await pawnote.loginToken(session, { url: creds.pronote_url, kind: pawnote.AccountKind.STUDENT, username: creds.username, token: creds.password, deviceUUID: creds.uuid });
  const debut = new Date(du), fin = new Date(au);
  const edt = await pawnote.timetableFromIntervals(session, debut, fin);
  pawnote.parseTimetable?.(session, edt, { withSuperposedCanceledClasses: false, withCanceledClasses: true, withPlannedClasses: true });
  const cours = (edt.classes || []).filter((c) => c.is === 'lesson');
  const devoirs = await pawnote.assignmentsFromIntervals(session, debut, fin);
  const sortie = {
    matieres: [...new Set(cours.map(matiere))],
    edt: cours.map((c) => ({ id: String(c.id), date: jour(c.startDate), debut: heure(c.startDate), fin: heure(c.endDate), matiere: matiere(c), statut: c.canceled ? 'annulé' : null })),
    devoirs: (devoirs || []).map((h) => ({ id: String(h.id), matiere: matiere(h), pour_le: jour(h.deadline), description: (h.description || '').replace(/<[^>]+>/g, ' ').trim(), fait: !!h.done })),
    evaluations: cours.filter((c) => c.test && !c.canceled).map((c) => ({ id: `cours-${c.id}`, matiere: matiere(c), date: jour(c.startDate), coefficient: 1, libelle: 'Devoir prévu (cahier de textes)', type: null, chapitres: [], incertain: false })),
    notes: [], appreciations: {}, contenu_cours: [], pieces_jointes: [], informations: [], absences: [],
    identifiants: ref && ref.token ? { pronote_url: creds.pronote_url, username: ref.username || creds.username, password: ref.token, uuid: creds.uuid } : undefined,
  };
  console.log(JSON.stringify(sortie));
} catch (e) {
  console.error(`Pawnote : ${e && e.name ? e.name : 'erreur'}`);   // jamais le message brut (il pourrait contenir un jeton)
  process.exit(1);
}
