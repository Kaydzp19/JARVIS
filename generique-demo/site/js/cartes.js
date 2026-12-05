// Une carte de widget = un bouton entier (souris, toucher, clavier) : un titre, un grand chiffre lumineux (animé quand
// il change), une ligne courte et, si la carte est vide, l'action qui la remplit (« Activer → », « Ajouter une valeur → »).
// En mode édition : taille S / M / L, monter, descendre, renommer, retirer (et glisser sur ordinateur).
import { t, nombreFr } from './i18n.js';
import { creer } from './formulaire.js';
import { courbe, jauge, radar } from './dessins.js';

const derniers = new Map(); // dernière valeur affichée par widget (pour animer le changement)
const reduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('sans-animation');

/** Fait défiler le grand chiffre de l'ancienne valeur à la nouvelle (400 ms), puis un bref éclat. */
function animerValeur(el, avant, apres, decimales) {
  if (reduit() || typeof avant !== 'number' || avant === apres) return;
  const t0 = performance.now(), D = 420;
  const pas = (now) => {
    const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
    el.textContent = nombreFr(avant + (apres - avant) * e, k < 1 ? 0 : decimales);
    if (k < 1) requestAnimationFrame(pas); else { el.classList.remove('eclat'); void el.offsetWidth; el.classList.add('eclat'); }
  };
  requestAnimationFrame(pas);
}

export function carte(w, info, opts = {}) {
  const zone = creer('div', `carte-zone ${w.taille || 'M'}`); zone.dataset.widget = w.id; if (w.base) zone.dataset.base = w.base;
  const b = creer('button', 'carte' + (info.alerte ? ' alerte' : '') + (info.vide ? ' vide' : '') + (info.indisponible ? ' indisponible' : ''));
  b.type = 'button';
  b.setAttribute('aria-label', t('carte.ouvrir', { titre: info.titre || t('app.vide') }));
  b.appendChild(creer('span', 't', info.titre || t('app.vide')));
  const v = info.valeur;
  if (info.texte) b.appendChild(creer('span', 'v texte', '')).textContent = info.texte;
  else if (v !== '' && v !== undefined && v !== null && !(info.type === 'liste' || info.type === 'cocher')) {
    const s = creer('span', 'v', typeof v === 'number' ? nombreFr(v, 2) : String(v));
    if (typeof v === 'number') { animerValeur(s, derniers.get(w.id), v, 2); derniers.set(w.id, v); }
    b.appendChild(s);
  }
  if (info.type === 'courbe' && (info.serie || []).length > 1) b.appendChild(courbe(info.serie));
  if (info.type === 'jauge' && typeof v === 'number') b.appendChild(jauge(v));
  if (info.type === 'radar' && (info.axes || []).length > 2) b.appendChild(radar(info.axes));
  if ((info.type === 'liste' || info.type === 'cocher') && (info.liste || []).length) {
    const ul = creer('ul'); info.liste.slice(0, 3).forEach((x) => ul.appendChild(creer('li', '', x))); b.appendChild(ul);
  }
  if (info.ligne) b.appendChild(creer('span', 'l', info.ligne));
  if (info.action) { const a = creer('span', 'act', info.action); a.appendChild(creer('span', 'fl', ' →')).setAttribute('aria-hidden', 'true'); b.appendChild(a); }
  if (opts.ouvrir) b.onclick = () => opts.ouvrir(b);
  if (opts.apercu) b.tabIndex = -1;
  zone.appendChild(b);
  if (opts.edition) {
    const o = creer('div', 'outils-carte');
    const bt = (txt, aria, f, presse) => {
      const x = creer('button', 'bouton', txt); x.type = 'button'; x.setAttribute('aria-label', aria); x.onclick = f;
      if (presse !== undefined) x.setAttribute('aria-pressed', String(presse)); o.appendChild(x); return x;
    };
    for (const tl of ['S', 'M', 'L']) bt(tl, t('edition.taille', { taille: t(`choix.widget.taille.${tl}`), titre: info.titre }), () => opts.edition.taille(tl), (w.taille || 'M') === tl);
    bt('↑', t('edition.monter', { titre: info.titre }), opts.edition.monter);
    bt('↓', t('edition.descendre', { titre: info.titre }), opts.edition.descendre);
    bt('✎', t('edition.renommer', { titre: info.titre }), opts.edition.renommer);
    bt('✕', t('edition.retirer', { titre: info.titre }), opts.edition.retirer);
    zone.appendChild(o);
    zone.draggable = true;
    zone.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', w.id); zone.classList.add('glisse'); });
    zone.addEventListener('dragend', () => zone.classList.remove('glisse'));
  }
  return zone;
}
