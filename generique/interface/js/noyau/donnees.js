// Données partagées du noyau (schémas, éditeurs, intentions, modules), chargées une fois :
// par fetch dans le navigateur (app.js), par lecture de fichier dans les tests Node.
export const D = { schemas: null, editeurs: null, intentions: null, modules: {} };
export function installer(d) { Object.assign(D, d); }
