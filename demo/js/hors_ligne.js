// Enregistre le service worker de la démo (hors ligne). En mode RÉEL (serveur local), jamais.
export function activerHorsLigne(demo = true) {
  if (!demo || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).catch(() => { /* sans hors ligne */ });
}
