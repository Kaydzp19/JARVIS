/* Contrôle d'une page à l'écran (exécuté dans le navigateur) : textes trop petits, coupés, qui débordent ou se chevauchent. */
function audit() {
  document.querySelectorAll('#appli details:not([open])').forEach(d => { if (!d.closest('.arbre-ligne')) d.open = true; }); // les parties repliées comptent aussi
  const res = [], vis = e => { const pli = e.closest('details:not([open])'); if (pli && !e.closest('summary')) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (s.visibility === 'hidden' || s.display === 'none' || !r.width || !r.height || r.bottom < 0 || r.top > innerHeight * 4) return false; for (let x = e; x; x = x.parentElement) if (x.hidden || (x.id === 'accueil' && !document.body.classList.contains('mode-accueil')) || getComputedStyle(x).opacity === '0') return false; return true; };
  const nom = e => (e.id ? '#' + e.id : e.className && e.className.baseVal === undefined ? '.' + String(e.className).split(' ')[0] : e.tagName) + ' « ' + (e.textContent || e.value || '').trim().slice(0, 40) + ' »';
  document.querySelectorAll('body *').forEach(e => {
    if (/^(SCRIPT|STYLE|CANVAS|OPTION|DEFS)$/.test(e.tagName) || !vis(e) || e.closest('.sr, .assiste, [aria-hidden="true"]')) return;
    const s = getComputedStyle(e), propre = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()), svg = e instanceof SVGElement;
    if (propre || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) {
      let px = parseFloat(s.fontSize); if (svg && e.getScreenCTM) { const m = e.getScreenCTM(); if (m) px *= Math.hypot(m.a, m.b); } if (px < 15.9) res.push('texte à ' + px.toFixed(1) + ' px : ' + nom(e));
      if (/…$/.test(e.textContent.trim()) && !/^(Je vérifie|Enregistre|Facile, dur)…/.test(e.textContent.trim())) res.push('texte tronqué : ' + nom(e));
    }
    if (!svg && !/^(TEXTAREA|SELECT|INPUT)$/.test(e.tagName)) {
      if (/(hidden|clip)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 2 && propre) res.push('coupé en largeur : ' + nom(e));
      if (/(hidden|clip)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 3 && e.clientHeight && e.id !== 'scene' && e.tagName !== 'BODY') res.push('coupé en hauteur (' + (e.scrollHeight - e.clientHeight) + ' px) : ' + nom(e));
      if (propre && !e.matches('pre') && e.scrollWidth > e.clientWidth + 2 && s.display !== 'inline') res.push('déborde : ' + nom(e));
    }
    if (e.matches('.brique, .w, .btn, .puce, .ligne, .panneau')) { const r = e.getBoundingClientRect(), p = e.parentElement.closest('.brique, .panneau, #page') ; if (p) { const q = p.getBoundingClientRect(); if (r.right > q.right + 2 || r.left < q.left - 2) res.push('sort de son cadre : ' + nom(e)); } }
    if (svg && e.tagName === 'text') { const r = e.getBoundingClientRect(), q = e.ownerSVGElement.getBoundingClientRect(); if (r.right > q.right + 3 || r.left < q.left - 3) res.push('texte hors du dessin : ' + nom(e)); }
  });
  // Deux textes l'un sur l'autre
  const t = [...document.querySelectorAll('body *')].filter(e => !/^(SCRIPT|STYLE|OPTION|TITLE)$/.test(e.tagName) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && vis(e) && !e.closest('.sr, [aria-hidden="true"], details:not([open]) > :not(summary)')).map(e => { const g = document.createRange(); g.selectNodeContents(e); const l = [...g.getClientRects()].filter(r => r.width > 1); return { e, l }; });
  let n = 0; for (let i = 0; i < t.length && n < 6; i++) for (let j = i + 1; j < t.length && n < 6; j++) { if (t[i].e.contains(t[j].e) || t[j].e.contains(t[i].e)) continue; if (document.body.classList.contains('defile') && !t[i].e.closest('#entete') !== !t[j].e.closest('#entete')) continue; /* la page glisse sous l'en-tête, qui est opaque */ if (t[i].l.some(a => t[j].l.some(b => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 7 * JARVIS.mesures().k))) { const c = z => { for (let x = z; x; x = x.parentElement) if (/(auto|scroll)/.test(getComputedStyle(x).overflowY)) return x; return null; }, ca = c(t[i].e), cb = c(t[j].e); if (ca !== cb) continue; n++; res.push('textes superposés : ' + nom(t[i].e) + ' / ' + nom(t[j].e)); } }
  return [...new Set(res)];
}
/* Toutes les pages, en quatre lots */
const PAGES = [['', '#aide', '#reglages', '#conversation', '#atelier', '#modeles', '#a-journee/jour', '#a-journee/taches', '#a-journee/minuteurs', '#a-journee/meteo', '#a-journee/carte', '#a-journee/brief', '#a-forme/jour', '#a-forme/corps', '#a-forme/progres', '#a-forme/seances'],
  ['#a-controle/avalider', '#a-controle/journal', '#a-controle/changements', '#a-mails', '#a-revisions/jour', '#a-revisions/seance', '#a-revisions/planning', '#a-nuit/matin', '#a-nuit/idees', '#a-nuit/appris', '#a-memoire/notes', '#a-memoire/documents', '#a-memoire/contexte', '#a-memoire/dossier', '#memoire', '#a-veille/sources'],
  ['#a-veille/sujets', '#a-veille/articles', '#a-veille/x', '#a-carnet/carnet', '#a-carnet/reflexion', '#a-maxxing/radar', '#a-maxxing/objectifs', '#a-trading', '#a-entreprise/direct', '#a-entreprise/equipe', '#a-entreprise/projets', '#a-entreprise/atelier', '#a-entreprise/images', '#a-entreprise/business', '#a-entreprise/budget'],
  ['#a-machine/etat', '#a-machine/systeme', '#a-machine/ecrans', '#a-machine/energie', '#a-machine/connexions', '#a-machine/voix', '#a-machine/lancement', '#a-machine/soins', '#a-machine/sauvegarde', '#a-machine/laboratoire', '#a-potager', '#a-site']];
module.exports = { audit, PAGES };
