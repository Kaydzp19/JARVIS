// « Exporter tout » : la configuration ET les données saisies (notes, propositions, plannings, fichiers rangés)
// dans UN seul fichier, gardé par la personne. « Importer » accepte ce fichier ou une configuration seule.
// Rien n'est envoyé : le fichier est créé dans le navigateur et téléchargé.
import { cfg, don, donnees, journal, remplacerTout, donneesVides } from './etat.js';
import { exporter, importer } from './noyau/operations.js';
import { validerConfig } from './noyau/schemas.js';
import { tous, mettre, toutRetirer, versDataUrl, depuisDataUrl } from './fichiers.js';

export const FORMAT_TOUT = 'jarvis-generique-tout';

/** Le document complet (la date d'export est notée AVANT, pour que l'aller-retour soit identique). */
export async function exporterTout() {
  donnees((d) => { d.dernier_export = new Date().toISOString().slice(0, 16); });
  journal('journal.exporte', {});
  const blobs = await tous(), fichiers = {};
  for (const f of don().fichiers) if (blobs[f.id]) fichiers[f.id] = await versDataUrl(blobs[f.id]);
  return { format: FORMAT_TOUT, version: 1, config: exporter(cfg()).config, donnees: don(), fichiers };
}

/** Importe un fichier « tout » ou une configuration seule. Renvoie la liste des erreurs (vide = fait). */
export async function importerFichier(doc) {
  if (doc && doc.format === FORMAT_TOUT) {
    const [c, e] = importer({ format: 'jarvis-generique-export', config: doc.config }, validerConfig);
    if (e.length) return e;
    const d = doc.donnees;
    const vides = donneesVides();
    if (!d || typeof d !== 'object' || Object.keys(vides).some((k) => k in d && Array.isArray(vides[k]) !== Array.isArray(d[k]))) {
      return [{ code: 'format', chemin: 'donnees', params: {} }];
    }
    await toutRetirer();
    for (const [id, url] of Object.entries(doc.fichiers || {})) await mettre(id, await depuisDataUrl(url));
    remplacerTout(c, d);
    return [];
  }
  const [c, e] = importer(doc, validerConfig);
  if (e.length) return e;
  remplacerTout(c, null); // configuration seule : on repart de données vides
  return [];
}

/** Télécharge un objet JSON sous ce nom (dans le navigateur, sans réseau). */
export function telecharger(doc, nom) {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
