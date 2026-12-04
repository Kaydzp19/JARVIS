// Dessins SVG des widgets (petit dans la carte, grand dans la page du widget). Couleur = accent, alerte en jaune.
const NS = 'http://www.w3.org/2000/svg';
function svg(l, h, cls) { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${l} ${h}`); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); return s; }
function el(nom, attrs, parent) { const e = document.createElementNS(NS, nom); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent.appendChild(e); return e; }

export function courbe(serie, grand = false) {
  const L = grand ? 600 : 200, H = grand ? 240 : 48, s = svg(L, H, grand ? 'dessin' : '');
  if (serie.length < 2) return s;
  const mn = Math.min(...serie), mx = Math.max(...serie), e = mx - mn || 1, m = grand ? 24 : 4;
  const pts = serie.map((v, i) => `${m + (i * (L - 2 * m)) / (serie.length - 1)},${H - m - ((v - mn) / e) * (H - 2 * m)}`).join(' ');
  el('polyline', { points: pts, fill: 'none', stroke: 'var(--accent)', 'stroke-width': grand ? 2 : 1.6 }, s);
  if (grand) serie.forEach((v, i) => {
    const [x, y] = pts.split(' ')[i].split(',');
    el('circle', { cx: x, cy: y, r: 4, fill: 'var(--accent)' }, s);
    const t = el('text', { x, y: y - 10, 'text-anchor': 'middle' }, s); t.textContent = String(v);
  });
  return s;
}
export function jauge(v, max = 100, grand = false) {
  const L = grand ? 600 : 200, H = grand ? 40 : 14, s = svg(L, H, grand ? 'dessin' : '');
  const p = Math.max(0, Math.min(1, (Number(v) || 0) / (max || 100)));
  el('rect', { x: 0, y: 0, width: L, height: H, rx: 6, fill: 'none', stroke: 'var(--trait)' }, s);
  el('rect', { x: 0, y: 0, width: L * p, height: H, rx: 6, fill: 'var(--accent)' }, s);
  return s;
}
export function radar(axes, grand = false) {
  const L = grand ? 420 : 120, s = svg(L, L, grand ? 'dessin' : ''), c = L / 2, R = c * (grand ? 0.62 : 0.8), n = axes.length;
  if (n < 3) return s;
  const mx = Math.max(100, ...axes.map((a) => a.valeur));
  for (const f of [0.2, 0.6, 1]) el('polygon', { points: axes.map((_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return `${c + Math.cos(a) * R * f},${c + Math.sin(a) * R * f}`; }).join(' '), fill: 'none', stroke: 'var(--trait)' }, s);
  el('polygon', { points: axes.map((x, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n, r = (R * x.valeur) / mx; return `${c + Math.cos(a) * r},${c + Math.sin(a) * r}`; }).join(' '), fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2 }, s);
  if (grand) axes.forEach((x, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n, t = el('text', { x: c + Math.cos(a) * (R + 30), y: c + Math.sin(a) * (R + 24), 'text-anchor': 'middle' }, s);
    t.textContent = `${x.nom} ${x.valeur}`;
  });
  return s;
}
