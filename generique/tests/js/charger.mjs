// Charge les données du noyau (schémas, éditeurs, intentions, modules, langues) depuis le disque, pour les tests Node.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installer } from '../../interface/js/noyau/donnees.js';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const lire = (...p) => JSON.parse(fs.readFileSync(path.join(RACINE, ...p), 'utf8'));
export function installerNoyau() {
  const index = lire('interface', 'modules', 'index.json');
  const modules = Object.fromEntries(index.modules.map((m) => [m, lire('interface', 'modules', m, 'module.json')]));
  installer({ schemas: lire('interface', 'donnees', 'schemas.json'), editeurs: lire('interface', 'donnees', 'editeurs.json').editeurs, intentions: lire('interface', 'donnees', 'intentions.json'), modules });
  return modules;
}
/** Traducteur identique à noyau/textes.py : remplace {var}. */
export function traducteur(langue = 'fr') {
  const d = lire('interface', 'i18n', `${langue}.json`);
  return (cle, vars = {}) => String(cle in d ? d[cle] : cle).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
