// Une carte de widget = un bouton « Ouvrir … » : un titre, un grand chiffre, une ligne courte, une flèche.
// En mode édition : taille S / M / L, monter, descendre, renommer, retirer (et glisser sur ordinateur).
import { t, nombreFr } from './i18n.js';
import { creer } from './formulaire.js';
import { courbe, jauge, radar } from './dessins.js';

export function carte(w, info, opts = {}) {
  const zone = creer('div', `carte-zone ${w.taille || 'M'}`); zone.dataset.widget = w.id;
  const b = creer('button', 'carte' + (info.alerte ? ' alerte' : '')); b.type = 'button';
  b.setAttribute('aria-label', t('carte.ouvrir', { titre: info.titre || t('app.vide') }));
  b.appendChild(creer('span', 't', info.titre || t('app.vide')));
  const fl = creer('span', 'fl', '→'); fl.setAttribute('aria-hidden', 'true'); b.appendChild(fl);
  const v = info.valeur;
  if (info.texte) b.appendChild(creer('span', 'v', '')).textContent = info.texte;
  else if (v !== '' && v !== undefined && !(info.type === 'liste' || info.type === 'cocher')) b.appendChild(creer('span', 'v', typeof v === 'number' ? nombreFr(v, 2) : String(v ?? '—')));
  if (info.type === 'courbe' && (info.serie || []).length > 1) b.appendChild(courbe(info.serie));
  if (info.type === 'jauge' && typeof v === 'number') b.appendChild(jauge(v));
  if (info.type === 'radar' && (info.axes || []).length > 2) b.appendChild(radar(info.axes));
  if ((info.type === 'liste' || info.type === 'cocher') && (info.liste || []).length) {
    const ul = creer('ul'); info.liste.slice(0, 3).forEach((x) => ul.appendChild(creer('li', '', x))); b.appendChild(ul);
  }
  if (info.ligne) b.appendChild(creer('span', 'l', info.ligne));
  if (opts.ouvrir) b.onclick = opts.ouvrir;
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
