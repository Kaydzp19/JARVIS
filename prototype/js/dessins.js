/* =====================================================================
   JARVIS · Les dessins (V5) : ce que les briques de base ne savent pas montrer
   J.dessins[nom] = fonction (largeur, hauteur, brique) → texte SVG
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, C = J.couleurs, T = J.trace, txt = T.txt, n1 = T.n1, e = api.echapper;
  J.dessins = {};
  function O() { return J.outilsSources; }
  function enMinutes(t) { return +t.slice(0, 2) * 60 + +t.slice(3); }

  /* La journée de 6 h à minuit : une ligne, un point par tâche, l'heure qu'il est */
  J.dessins['journee.ligne'] = function (w, H) {
    var l = O().duJour(api, api.auj()).filter(function (t) { return t.heure; }), m = enMinutes(O().maintenant()), g = 10, d = w - 10, y = H * 0.42, o = '';
    function X(min) { return g + Math.max(0, Math.min(1, (min - 360) / 1080)) * (d - g); }
    o += '<rect x="' + g + '" y="' + (y - 2) + '" width="' + (d - g) + '" height="4" rx="2" fill="' + C.FIN + '"/><rect x="' + g + '" y="' + (y - 2) + '" width="' + n1(X(m) - g) + '" height="4" rx="2" fill="' + C.DOUX + '"/>';
    l.forEach(function (t) { o += '<circle class="cible" data-i="' + e(t.heure + ' ' + t.titre) + '" cx="' + n1(X(enMinutes(t.heure))) + '" cy="' + n1(y) + '" r="7" fill="' + (t.faite ? C.DOUX : C.BLEU) + '" stroke="#06131E" stroke-width="2"/>'; });
    o += '<rect x="' + n1(X(m) - 1.5) + '" y="' + n1(y - 13) + '" width="3" height="26" rx="1.5" fill="' + C.TEXTE + '"/>';
    if (H > 44) [[360, '6 h', 'start'], [720, '12 h', 'middle'], [1080, '18 h', 'middle'], [1440, '24 h', 'end']].forEach(function (x) { o += txt(x[2] === 'start' ? g : x[2] === 'end' ? d : X(x[0]), y + 30, x[1], { a: x[2] }); });
    return o;
  };
  /* Radar des domaines */
  J.dessins['maxxing.radar'] = function (w, H) {
    var l = O().domaines(api), n = l.length; if (n < 3) return '';
    var noms = H >= 130, cx = w / 2, cy = H / 2, R = Math.min(noms ? w / 2 - 62 : w / 2 - 6, H / 2 - (noms ? 26 : 6)), o = '';
    function P(i, k) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k]; }
    function poly(fn) { return l.map(function (x, i) { return P(i, fn(x)).map(n1).join(','); }).join(' '); }
    [0.33, 0.66, 1].forEach(function (k) { o += '<polygon points="' + poly(function () { return k; }) + '" fill="none" stroke="' + C.FIN + '"/>'; });
    o += '<polygon points="' + poly(function (x) { return x.cible / 100; }) + '" fill="none" stroke="' + C.SECOND + '" stroke-dasharray="4 5"/><polygon points="' + poly(function (x) { return x.v / 100; }) + '" fill="' + C.BLEU + '" fill-opacity=".22" stroke="' + C.BLEU + '" stroke-width="2" stroke-linejoin="round"/>';
    l.forEach(function (x, i) { var p = P(i, x.v / 100), q = P(i, 1.14); o += '<circle class="cible" data-i="' + e(x.nom + ' : ' + x.v + ', cible ' + x.cible) + '" cx="' + n1(p[0]) + '" cy="' + n1(p[1]) + '" r="5" fill="' + C.BLEU + '"/>'; if (noms) o += txt(q[0], q[1] + 6, x.court, { a: Math.abs(q[0] - cx) < 8 ? 'middle' : q[0] > cx ? 'start' : 'end' }); });
    return o;
  };
  /* Un point par agent, rangés par service : bleu = au travail (orange : activité) */
  J.dessins['entreprise.agents'] = function (w, H) {
    var l = O().agents(), svc = [], o = ''; l.forEach(function (a) { var s = svc.find(function (x) { return x.nom === a.service; }); if (!s) svc.push(s = { nom: a.service, l: [] }); s.l.push(a); });
    function rond(a, x, y, r) { var act = a.etat === 'travail' || a.etat === 'attente'; return '<circle class="cible" data-i="' + e(a.nom + ' : ' + ({ travail: 'au travail', attente: 'attend ton accord', fini: 'a fini' }[a.etat] || 'au repos')) + '" cx="' + n1(x) + '" cy="' + n1(y) + '" r="' + n1(r) + '" fill="' + (act ? C.ORANGE : a.etat === 'fini' ? C.BLEU : C.DOUX) + '"/>'; }
    if (w > 200 && H > svc.length * 20) { // avec les noms des services
      var pas = H / svc.length, r = Math.min(7, pas * 0.3);
      svc.forEach(function (s, i) { var y = pas * (i + 0.5); o += txt(0, y + 5, s.nom); s.l.forEach(function (a, k) { o += rond(a, 116 + k * r * 3.1, y, r); }); });
      return o;
    }
    var n = l.length, col = Math.ceil(Math.sqrt(n * w / H)), lig = Math.ceil(n / col), c = Math.min(w / col, H / lig);
    l.forEach(function (a, i) { o += rond(a, (w - c * col) / 2 + c * (i % col + 0.5), (H - c * lig) / 2 + c * (Math.floor(i / col) + 0.5), c * 0.3); });
    return o;
  };
  /* Les dernières notes et leurs liens : un petit réseau (positions calculées, toujours les mêmes) */
  function reseau(centre, w, H, noms) {
    var l = api.liens(), ids = [centre], o = '', pos = {};
    api.voisins(centre).slice(0, 9).forEach(function (v) { if (ids.indexOf(v) < 0) ids.push(v); });
    ids.slice(1).forEach(function (v) { api.voisins(v).slice(0, 3).forEach(function (x) { if (ids.indexOf(x) < 0 && ids.length < (noms ? 16 : 22)) ids.push(x); }); });
    var un = ids.slice(1).filter(function (v) { return api.voisins(centre).indexOf(v) >= 0; }), deux = ids.slice(1).filter(function (v) { return un.indexOf(v) < 0; }), rx = w / 2 - 12, ry = H / 2 - 12;
    pos[centre] = [w / 2, H / 2];
    un.forEach(function (v, i) { var a = i / un.length * 6.283 + 0.5; pos[v] = [w / 2 + Math.cos(a) * rx * 0.55, H / 2 + Math.sin(a) * ry * 0.6]; });
    deux.forEach(function (v, i) { var a = i / deux.length * 6.283 + 0.2; pos[v] = [w / 2 + Math.cos(a) * rx * 0.97, H / 2 + Math.sin(a) * ry * 0.95]; });
    l.forEach(function (x) { var a = pos[x[0]], b = pos[x[1]]; if (a && b) o += '<line x1="' + n1(a[0]) + '" y1="' + n1(a[1]) + '" x2="' + n1(b[0]) + '" y2="' + n1(b[1]) + '" stroke="' + C.BLEU + '" stroke-opacity="' + (x[0] === centre || x[1] === centre ? 0.6 : 0.22) + '"/>'; });
    ids.forEach(function (v, i) { var n = api.d.notes.find(function (x) { return x.id === v; }); if (!n) return; o += '<circle class="cible" data-note="' + v + '" data-i="' + e(n.titre) + '" cx="' + n1(pos[v][0]) + '" cy="' + n1(pos[v][1]) + '" r="' + (i ? un.indexOf(v) >= 0 ? 6 : 4 : 8) + '" fill="' + (i ? un.indexOf(v) >= 0 ? C.BLEU : C.DOUX : C.TEXTE) + '"/>'; });
    return o;
  }
  J.reseauNote = reseau;
  J.dessins['memoire.reseau'] = function (w, H) {
    var l = O().entrees(api, 21), n = l.concat(api.d.notes).slice(0, 40).sort(function (a, b) { return api.voisins(b.id).length - api.voisins(a.id).length; })[0];
    return n ? reseau(n.id, w, H) : '';
  };
  /* Les sujets de la veille : un point par source (plein : nouveau) */
  J.dessins['veille.sujets'] = function (w, H) {
    var s = {}, o = ''; api.d.sources.forEach(function (x) { (s[x.sujet] = s[x.sujet] || []).push(x); });
    var noms = Object.keys(s).sort(function (a, b) { return s[b].length - s[a].length; }), place = Math.max(1, Math.min(noms.length, Math.floor(H / 27))), pas = H / place;
    noms.slice(0, place).forEach(function (k, i) { var y = pas * (i + 0.5); o += txt(0, y + 5, k, { c: C.TEXTE }); s[k].sort(function (a, b) { return a.lu - b.lu; }).slice(0, 4).forEach(function (x, j) { o += '<circle class="cible" data-i="' + e(x.titre) + '" cx="' + n1(w - 8 - j * 17) + '" cy="' + n1(y) + '" r="6" fill="' + (x.lu ? 'none' : C.BLEU) + '" stroke="' + (x.lu ? C.DOUX : C.BLEU) + '" stroke-width="2"/>'; }); });
    return o;
  };
  /* Les trois règles du trading : tenue ou non */
  J.dessins['trading.regles'] = function (w, H) {
    var o = ''; J.tradingRegles().forEach(function (r, i) { var y = H / 3 * (i + 0.5); o += '<circle cx="8" cy="' + n1(y) + '" r="6" fill="' + (r.ok ? C.BLEU : C.JAUNE) + '"/>' + txt(24, y + 5, r.texte); }); return o;
  };
})();
