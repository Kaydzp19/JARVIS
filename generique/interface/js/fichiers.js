// Les fichiers que la version web ne sait pas encore lire (PDF, images, sons, diaporamas, Word) : gardés TELS QUELS
// dans le navigateur (IndexedDB), jamais envoyés. La base n'est ouverte qu'au premier fichier déposé : rien n'est
// créé avant une action de la personne.
const BASE = 'jarvis-generique-fichiers', MAGASIN = 'fichiers';
let ouverte = null;

function ouvrir() {
  if (!ouverte) {
    ouverte = new Promise((ok, ko) => {
      const r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { ouverte = null; ko(r.error); };
    });
  }
  return ouverte;
}
async function requete(mode, f) {
  const db = await ouvrir();
  return new Promise((ok, ko) => {
    const tx = db.transaction(MAGASIN, mode), r = f(tx.objectStore(MAGASIN));
    tx.oncomplete = () => ok(r ? r.result : undefined);
    tx.onerror = () => ko(tx.error);
  });
}
const existe = async () => (indexedDB.databases ? (await indexedDB.databases()).some((d) => d.name === BASE) : true);

export const mettre = (id, blob) => requete('readwrite', (m) => m.put(blob, id));
export const lire = (id) => requete('readonly', (m) => m.get(id));
export const retirer = (id) => requete('readwrite', (m) => { m.delete(id); return null; });
/** Toutes les entrées {id: Blob} (pour « Exporter tout »). */
export async function tous() {
  if (!(await existe())) return {};
  const ids = await requete('readonly', (m) => m.getAllKeys());
  const out = {};
  for (const id of ids) out[id] = await lire(id);
  return out;
}
/** Efface tout (« Tout effacer ») : la base disparaît du navigateur. */
export async function toutRetirer() {
  if (ouverte) { (await ouverte).close(); ouverte = null; }
  if (!(await existe())) return;
  await new Promise((ok) => { const r = indexedDB.deleteDatabase(BASE); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
}

export const versDataUrl = (blob) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(r.error); r.readAsDataURL(blob); });
export async function depuisDataUrl(u) {
  const [tete, b64] = String(u).split(','), type = (tete.match(/^data:([^;]*)/) || [])[1] || '';
  const bin = atob(b64 || ''), octets = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) octets[i] = bin.charCodeAt(i);
  return new Blob([octets], { type });
}
