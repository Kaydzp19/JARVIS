// Mesures de LISIBILITÉ d'une page (utilisées par le diagnostic V3 et par les tests visuels) :
// taille du texte visible, contraste texte/fond (WCAG), zones tactiles, débordement horizontal, mots techniques visibles.
// Usage : import { mesurer } from './lisibilite.mjs' ; await mesurer(page, { jargon: [...], min: 16, minTitre: 20, fond: [r, g, b] })
// V7 : min 14 px (titres 18 px) et « fond » = le fond derrière les cartes translucides (la sphère : voir v7_playwright.mjs).

export async function mesurer(page, { jargon = [], min = 16, minTitre = 20, fond = [6, 18, 36] } = {}) {
  return page.evaluate(({ jargon, min, minTitre, fond }) => {
    const vu = (e) => {
      const s = getComputedStyle(e), r = e.getBoundingClientRect();
      return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.width > 0 && r.height > 0 && !e.closest('[hidden],[aria-hidden="true"],.expert');
    };
    const rgba = (c) => { const m = c.match(/[\d.]+/g) || [0, 0, 0, 0]; return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]]; };
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const melange = (haut, bas) => { const a = haut[3]; return [haut[0] * a + bas[0] * (1 - a), haut[1] * a + bas[1] * (1 - a), haut[2] * a + bas[2] * (1 - a), 1]; };
    // Les fonds possibles derrière un élément : couleurs empilées, et chaque couleur d'un dégradé (on garde le pire cas).
    const fonds = (e) => {
      let pile = [], degrade = null;
      for (let x = e; x; x = x.parentElement) {
        const s = getComputedStyle(x), c = rgba(s.backgroundColor);
        const stops = (s.backgroundImage || '').includes('gradient') && x !== document.body && x !== document.documentElement
          ? (s.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(rgba).filter((v) => v[3] > 0.6) : [];
        if (stops.length) { degrade = stops; break; }
        if (c[3] > 0) pile.push(c);
        if (c[3] >= 1) break;
      }
      const bases = degrade ? degrade.map((v) => [v[0], v[1], v[2], 1]) : [[fond[0], fond[1], fond[2], 1]];   // sinon : le fond de page (ou la sphère)
      return bases.map((b) => { let f = b; for (const c of pile.reverse()) f = melange(c, f); pile.reverse(); return f; });
    };
    const echelleSvg = (e) => {
      const svg = e.closest('svg'); if (!svg || !svg.viewBox || !svg.viewBox.baseVal || !svg.viewBox.baseVal.width) return 1;
      return svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
    };
    const textes = [], petits = [], contrastes = [];
    const marche = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = marche.nextNode(); n; n = marche.nextNode()) {
      const t = n.textContent.trim(); const e = n.parentElement;
      if (!t || !e || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(e.tagName) || !vu(e)) continue;
      const s = getComputedStyle(e), taille = parseFloat(s.fontSize) * (e instanceof SVGElement ? echelleSvg(e) : 1);
      const coul = rgba(s.fill && e instanceof SVGElement && s.fill !== 'none' ? s.fill : s.color);
      const ratio = Math.min(...fonds(e).map((f) => { const c = melange(coul, f), L1 = lum(c), L2 = lum(f); return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); }));
      const titre = /^H[1-6]$/.test(e.tagName);   // le texte propre du titre ; une étiquette dans un titre suit la règle des 16 px
      if (!e.closest('code, kbd')) textes.push(t);          // une commande à taper reste exacte : pas de vocabulaire dessus
      if (taille < (titre ? minTitre : min) - 0.05) petits.push(`${taille}px « ${t.slice(0, 40)} »`);
      if (ratio < 4.5) contrastes.push(`${ratio.toFixed(2)} « ${t.slice(0, 40)} »`);
    }
    const cibles = [...document.querySelectorAll('button, a[href], select, input:not([type=hidden]), [role=tab], summary')].filter(vu).filter((e) => !e.closest('p, li, td') || !e.matches('a'))
      .map((e) => (e.matches('input[type=checkbox],input[type=radio]') && e.closest('label') ? e.closest('label') : e))
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; })
      .map((e) => `${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)} « ${(e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30)} »`);
    const tout = textes.join(' \n ').toLowerCase();
    const mots = jargon.filter((m) => new RegExp(`(^|[^\\p{L}])${m.toLowerCase()}`, 'u').test(tout));
    const principaux = [...document.querySelectorAll('[data-principal]')].filter(vu).length;
    return { debordement: document.documentElement.scrollWidth > innerWidth + 1, petits, contrastes, cibles, jargon: mots,
      principaux, nbTextes: textes.length };
  }, { jargon, min, minTitre, fond });
}
