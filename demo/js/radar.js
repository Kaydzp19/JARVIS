// RADAR MAXXING (démo) : un polygone sur 4 axes, lu depuis un événement d'affichage FICTIF (donnees/radar.json).
// Aucun calcul ici : le score d'un domaine est déjà donné (chemin parcouru). Un point orange = mis à jour.
// Toucher un point ouvre la page du domaine (court, moyen, long terme).

const NS = 'http://www.w3.org/2000/svg';
const C = 180, CY = 150, R = 80;                       // étiquettes en 19 : ≥ 14 px même quand le radar est réduit
const ANGLES = [-90, 0, 90, 180];                       // haut, droite, bas, gauche
const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
const pt = (k, f) => { const a = ANGLES[k] * Math.PI / 180; return [C + Math.cos(a) * R * f, CY + Math.sin(a) * R * f]; };

/** Texte alternatif complet : « Radar : Physique 43 %, Études 67 %… ». */
export const texteRadar = (d) => 'Radar : ' + d.axes.map((a) => `${a.nom} ${a.score} %`).join(', ') + '.';

export function dessinerRadar(boite, d, { surPoint } = {}) {
  if (!boite || !d || !d.axes) return null;
  boite.textContent = '';
  const s = svg('svg', { viewBox: '0 0 360 300', role: 'img', 'aria-label': texteRadar(d) });
  [0.2, 0.6, 1].forEach((f) => s.appendChild(svg('circle', { cx: C, cy: CY, r: R * f, fill: 'none', stroke: '#16314a', 'stroke-width': 1 })));
  d.axes.slice(0, 4).forEach((_, k) => { const [x, y] = pt(k, 1); s.appendChild(svg('line', { x1: C, y1: CY, x2: x, y2: y, stroke: '#16314a', 'stroke-width': 1 })); });
  const points = d.axes.slice(0, 4).map((a, k) => pt(k, Math.max(0, Math.min(100, a.score)) / 100));
  s.appendChild(svg('polygon', { points: points.map((p) => p.join(',')).join(' '), fill: 'rgba(127,180,255,0.28)', stroke: '#7FB4FF', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
  d.axes.slice(0, 4).forEach((a, k) => {
    const [x, y] = points[k];
    const g = svg('g', { class: 'point-radar', 'data-axe': a.id, 'aria-hidden': 'true' });
    g.append(svg('circle', { cx: x, cy: y, r: 22, fill: 'transparent' }), svg('circle', { cx: x, cy: y, r: 5, fill: a.maj ? '#FF8A3D' : '#7FB4FF' }));
    if (surPoint) g.addEventListener('click', (e) => { e.stopPropagation(); surPoint(a.id); });
    s.appendChild(g);
    // étiquette : le nom (sur deux lignes s'il est long) et le score
    const [lx, ly] = pt(k, 1.12), anc = k === 1 ? 'start' : k === 3 ? 'end' : 'middle';
    const mots = a.nom.split(' '), lignes = k % 2 && mots.length > 2 ? [mots[0], mots.slice(1).join(' ')] : [a.nom];
    const y0 = k === 0 ? ly - 20 * lignes.length : k === 2 ? ly + 14 : ly - 10 * (lignes.length - 1);
    lignes.concat(`${a.score} %`).forEach((t, i) => {
      const tx = svg('text', { x: lx, y: y0 + i * 20, 'text-anchor': anc, fill: i === lignes.length ? '#F1F8FF' : '#8FA9C2', 'font-size': 19, 'font-family': 'Rajdhani, sans-serif', 'font-weight': 600 });
      tx.textContent = t; s.appendChild(tx);
    });
  });
  boite.appendChild(s);
  return s;
}
