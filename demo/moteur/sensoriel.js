// Cortex sensoriels : format standard des entrées — jumeau de noyau/regions/sensoriel.py.
export const SOURCES = ['voix', 'agenda', 'mail', 'fichier', 'machine', 'conversation', 'veille',
  'claude', 'chatgpt', 'gemini', 'claude-code', 'mcp', 'import'];
export function element(source, titre, texte, projet = null, date = null) {
  if (!SOURCES.includes(source)) throw new Error(`Source inconnue : ${source}`);
  return { source, titre: String(titre).trim().slice(0, 120) || '(sans titre)', texte: String(texte), projet, date };
}
