// Validation des scènes d'hologramme avec scene.schema.json (sous-ensemble de JSON Schema : type, const, enum,
// properties, required, additionalProperties: false, items, minItems, maxItems, minLength, maxLength, minimum,
// maximum, oneOf). Fonction pure : testée dans Node. Une scène est une DONNÉE : rien n'y est exécuté.
// En plus du schéma : nombres finis seulement, liens du réseau entre nœuds qui existent, identifiants uniques.

const typeDe = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const accepte = (attendu, v) => [].concat(attendu).some((a) => a === typeDe(v) || (a === 'number' && typeDe(v) === 'integer'));

/** Erreurs [{chemin, code, params}] ; vide si la valeur respecte le schéma. */
export function valider(v, s, chemin = '') {
  const e = (code, params = {}) => [{ chemin: chemin || '/', code, params }];
  if (s.oneOf) {
    // on choisit la variante par son « type » (const) : l'erreur reste lisible
    const t = v && typeof v === 'object' ? v.type : undefined;
    const variante = s.oneOf.find((x) => x.properties && x.properties.type && x.properties.type.const === t);
    if (!variante) return e('brique_inconnue', { type: String(t) });
    return valider(v, variante, chemin);
  }
  if ('const' in s && v !== s.const) return e('valeur', { attendu: String(s.const) });
  if (s.enum && !s.enum.includes(v)) return e('valeur', { attendu: s.enum.join(', ') });
  if (s.type && !accepte(s.type, v)) return e('type', { attendu: [].concat(s.type).join(' ou ') });
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return e('type', { attendu: 'number' });
    if (s.minimum !== undefined && v < s.minimum) return e('trop_petit', { min: s.minimum });
    if (s.maximum !== undefined && v > s.maximum) return e('trop_grand', { max: s.maximum });
  }
  if (typeof v === 'string') {
    if (s.minLength !== undefined && v.length < s.minLength) return e('trop_court', { min: s.minLength });
    if (s.maxLength !== undefined && v.length > s.maxLength) return e('trop_long', { max: s.maxLength });
  }
  const out = [];
  if (Array.isArray(v)) {
    if (s.minItems !== undefined && v.length < s.minItems) return e('trop_peu', { min: s.minItems });
    if (s.maxItems !== undefined && v.length > s.maxItems) return e('trop_nombreux', { max: s.maxItems });
    if (s.items) v.forEach((x, i) => out.push(...valider(x, s.items, `${chemin}/${i}`)));
  } else if (v && typeof v === 'object') {
    for (const k of s.required || []) if (!(k in v)) out.push({ chemin: `${chemin}/${k}`, code: 'manquant', params: {} });
    for (const [k, x] of Object.entries(v)) {
      const sk = (s.properties || {})[k];
      if (!sk) { if (s.additionalProperties === false) out.push({ chemin: `${chemin}/${k}`, code: 'inconnu', params: {} }); continue; }
      out.push(...valider(x, sk, `${chemin}/${k}`));
    }
  }
  return out;
}

/** Valide une scène (objet, ou texte JSON). Renvoie {scene, erreurs}. */
export function validerScene(entree, schema) {
  let scene = entree;
  if (typeof entree === 'string') {
    if (entree.length > 200000) return { scene: null, erreurs: [{ chemin: '/', code: 'trop_long', params: { max: 200000 } }] };
    try { scene = JSON.parse(entree); } catch { return { scene: null, erreurs: [{ chemin: '/', code: 'json', params: {} }] }; }
  }
  const erreurs = valider(scene, schema);
  if (!erreurs.length) {
    scene.briques.forEach((b, i) => {
      if (b.type !== 'reseau') return;
      const ids = new Set();
      b.noeuds.forEach((n, j) => { if (ids.has(n.id)) erreurs.push({ chemin: `/briques/${i}/noeuds/${j}/id`, code: 'double', params: {} }); ids.add(n.id); });
      b.liens.forEach((l, j) => { if (!ids.has(l[0]) || !ids.has(l[1])) erreurs.push({ chemin: `/briques/${i}/liens/${j}`, code: 'lien', params: {} }); });
    });
  }
  return { scene: erreurs.length ? null : scene, erreurs: erreurs.slice(0, 20) };
}
