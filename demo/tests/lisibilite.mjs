// Mesures de LISIBILITÉ d'une page (utilisées par le diagnostic V3 et par les tests visuels) :
// taille du texte visible, contraste texte/fond (WCAG), zones tactiles, débordement horizontal, mots techniques visibles.
// Usage : import { mesurer } from './lisibilite.mjs' ; await mesurer(page, { jargon: [...] })

export async function mesurer(page, { jargon = [] } = {}) {
  return page.evaluate((jargon) => {
    const vu = (e) => {
      const s = getComputedStyle(e), r = e.getBoundingClientRect();
      return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.width > 0 && r.height > 0 && !e.closest('[hidden],[aria-hidden="true"],.expert');
    };
    const rgba = (c) => { const m = c.match(/[\d.]+/g) || [0, 0, 0, 0]; return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]]; };
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const melange = (haut, bas) => { const a = haut[3]; return [haut[0] * a + bas[0] * (1 - a), haut[1] * a + bas[1] * (1 - a), haut[2] * a + bas[2] * (1 - a), 1]; };
    const fond = (e) => {
      const pile = [];
      for (let x = e; x; x = x.parentElement) {
        const s = getComputedStyle(x), c = rgba(s.backgroundColor);
        if (c[3] > 0) pile.push(c);
        if (c[3] >= 1) break;
      }
      let f = [1, 4, 9, 1];                                     // fond de page le plus sombre possible par défaut
      for (const c of pile.reverse()) f = melange(c, f);
      return f;
    };
    const textes = [], petits = [], contrastes = [];
    const marche = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = marche.nextNode(); n; n = marche.nextNode()) {
      const t = n.textContent.trim(); const e = n.parentElement;
      if (!t || !e || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(e.tagName) || !vu(e)) continue;
      const s = getComputedStyle(e), taille = parseFloat(s.fontSize);
      const coul = rgba(s.color), f = fond(e), c = melange(coul, f);
      const L1 = lum(c), L2 = lum(f), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const titre = /^H[1-6]$/.test(e.tagName) || !!e.closest('h1,h2,h3,h4,h5,h6');
      textes.push(t);
      if (taille < (titre ? 20 : 16)) petits.push(`${taille}px « ${t.slice(0, 40)} »`);
      if (ratio < 4.5) contrastes.push(`${ratio.toFixed(2)} « ${t.slice(0, 40)} »`);
    }
    const cibles = [...document.querySelectorAll('button, a[href], select, input:not([type=hidden]), [role=tab], summary')].filter(vu)
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; })
      .map((e) => `${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)} « ${(e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30)} »`);
    const tout = textes.join(' \n ').toLowerCase();
    const mots = jargon.filter((m) => new RegExp(`(^|[^\\p{L}])${m.toLowerCase()}`, 'u').test(tout));
    const principaux = [...document.querySelectorAll('[data-principal]')].filter(vu).length;
    return { debordement: document.documentElement.scrollWidth > innerWidth + 1, petits, contrastes, cibles, jargon: mots,
      principaux, nbTextes: textes.length };
  }, jargon);
}
