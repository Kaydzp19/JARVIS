// Message d'une ligne en bas de l'écran, avec « Annuler » quand c'est possible.
import { t } from './i18n.js';

let minuterie = null;
export function avis(texte, annulerFn = null) {
  const a = document.getElementById('avis');
  a.replaceChildren(document.createTextNode(texte));
  if (annulerFn) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'bouton'; b.textContent = t('app.annuler');
    b.onclick = () => { annulerFn(); a.hidden = true; }; a.appendChild(b);
  }
  a.hidden = false; clearTimeout(minuterie); minuterie = setTimeout(() => { a.hidden = true; }, 6000);
}
