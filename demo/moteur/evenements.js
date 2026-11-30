// Contrat d'événements — jumeau de noyau/evenements.py (même schéma : demo/contrat/evenements.json).
// L'interface ne fait que RENDRE ces événements ; le bus les distribue aux abonnés.

const TYPES = { texte: (v) => typeof v === 'string', nombre: (v) => typeof v === 'number', booleen: (v) => typeof v === 'boolean',
  liste: Array.isArray, objet: (v) => v !== null && typeof v === 'object' && !Array.isArray(v) };
const typeOk = (v, t) => (t.endsWith('?') && v === null) || TYPES[t.replace('?', '')](v);

function* cles(v) {
  if (Array.isArray(v)) for (const x of v) yield* cles(x);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { yield k; yield* cles(x); }
}

export function valider(schema, ev) {
  if (!ev || typeof ev !== 'object' || !TYPES.objet(ev.donnees)) return ['événement : objet {type, donnees} attendu'];
  const regle = schema.types[ev.type];
  if (!regle) return [`type inconnu : '${ev.type}'`];
  const d = ev.donnees, e = [];
  for (const [c, t] of Object.entries(regle.requis)) {
    if (!(c in d)) e.push(`${ev.type}.${c} manquant`); else if (!typeOk(d[c], t)) e.push(`${ev.type}.${c} : ${t} attendu`);
  }
  for (const [c, t] of Object.entries(regle.optionnels || {})) if (c in d && !typeOk(d[c], t)) e.push(`${ev.type}.${c} : ${t} attendu`);
  for (const [c, permis] of Object.entries(regle.valeurs || {})) if (c in d && !permis.includes(d[c])) e.push(`${ev.type}.${c} : valeur hors liste`);
  const interdits = new Set([...schema.interdits, ...(regle.sans_texte ? ['texte'] : [])]);
  for (const k of cles(d)) if (interdits.has(k)) e.push(`${ev.type} : clé interdite « ${k} » (jamais le texte d'une note)`);
  return e;
}

/** Le bus : émettre (validé) et s'abonner. Un événement invalide est refusé, jamais affiché. */
export function creerBus(schema) {
  const abonnes = new Set(), historique = [];
  let seq = 0;
  return {
    emettre(type, donnees) {
      const ev = { type, seq: ++seq, t: new Date().toISOString().slice(0, 19), donnees };
      const erreurs = valider(schema, ev);
      if (erreurs.length) throw new Error('Événement refusé : ' + erreurs.join('; '));
      historique.push(ev);
      abonnes.forEach((f) => f(ev));
      return ev;
    },
    recevoir(ev) {           // mode réel : événements venus du noyau
      const erreurs = valider(schema, ev);
      if (erreurs.length) return erreurs;
      historique.push(ev); abonnes.forEach((f) => f(ev)); return [];
    },
    abonner(f) { abonnes.add(f); return () => abonnes.delete(f); },
    get historique() { return historique.slice(); },
  };
}
