// Les EXTENSIONS de démo des projets séparés (paquets) : la démo générale ne les connaît pas et ne les importe jamais
// directement. Elle lit donnees/projets.json et charge, à la demande, le module « extension » déclaré par chaque projet.
// Un projet absent ou en panne n'empêche rien : la démo générale continue sans lui.

let cache = null;
export async function chargerExtensions() {
  if (cache) return cache;
  const res = [];
  try {
    const liste = await (await fetch(new URL('../donnees/projets.json', import.meta.url))).json();
    for (const p of liste.projets || []) {
      if (!p.extension) continue;
      try { res.push(await import(new URL('../' + p.extension, import.meta.url).href)); } catch (e) { console.warn(`extension ${p.id} indisponible`, e); }
    }
  } catch (e) { /* hors ligne ou liste absente : aucune extension */ }
  cache = res;
  return res;
}
/** Les réglages par défaut ajoutés par les extensions (ex. un interrupteur du projet). */
export const reglagesDes = (extensions) => Object.assign({}, ...(extensions || []).map((x) => x.reglages || {}));
