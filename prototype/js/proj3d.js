/* =====================================================================
   JARVIS · Projection 3D partagée (canvas 2D, écrite à la main)
   ---------------------------------------------------------------------
   Utilisée par la sphère, la galaxie, la silhouette et les modèles de visuels.
   Principe : UNE matrice de rotation par image, puis chaque point est projeté
   avec quelques multiplications (aucune allocation dans la boucle).

     var m = Proj3D.matrice();                    // Float32Array(9), à garder
     Proj3D.rotation(m, lacet, tangage);          // une fois par image
     Proj3D.projeterTableau(m, src, n, cam, dst); // src : x,y,z ; dst : sx,sy,z,p (4 par point)

   cam = { cx, cy, E, persp } : centre écran, échelle (pixels pour 1), perspective (0,12 = douce).
   z va de -1 (au fond) à +1 (devant). p = facteur de perspective (plus grand devant).
   ===================================================================== */
(function () {
  'use strict';

  function matrice() { return new Float32Array(9); }

  /* Rotation : lacet (autour de l'axe vertical) puis tangage (autour de l'axe horizontal) */
  function rotation(m, lacet, tangage) {
    var cl = Math.cos(lacet), sl = Math.sin(lacet), ct = Math.cos(tangage), st = Math.sin(tangage);
    m[0] = cl;        m[1] = 0;   m[2] = sl;
    m[3] = st * sl;   m[4] = ct;  m[5] = -st * cl;
    m[6] = -ct * sl;  m[7] = st;  m[8] = ct * cl;
    return m;
  }

  /* Projette n points (x, y, z à la suite dans src) vers dst (sx, sy, z, p à la suite) */
  function projeterTableau(m, src, n, cam, dst, decalSrc, decalDst) {
    var a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], h = m[7], k = m[8];
    var cx = cam.cx, cy = cam.cy, E = cam.E, persp = cam.persp == null ? 0.12 : cam.persp;
    var i = decalSrc || 0, j = decalDst || 0;
    for (var q = 0; q < n; q++, i += 3, j += 4) {
      var x = src[i], y = src[i + 1], z = src[i + 2];
      var X = a * x + b * y + c * z, Y = d * x + e * y + f * z, Z = g * x + h * y + k * z;
      var p = 1 + Z * persp;
      dst[j] = cx + X * E * p; dst[j + 1] = cy - Y * E * p; dst[j + 2] = Z; dst[j + 3] = p;
    }
  }

  /* Projette un seul point ; out = Float32Array(4) ou tableau réutilisé */
  function projeter(m, x, y, z, cam, out) {
    var X = m[0] * x + m[1] * y + m[2] * z, Y = m[3] * x + m[4] * y + m[5] * z, Z = m[6] * x + m[7] * y + m[8] * z;
    var p = 1 + Z * (cam.persp == null ? 0.12 : cam.persp);
    out[0] = cam.cx + X * cam.E * p; out[1] = cam.cy - Y * cam.E * p; out[2] = Z; out[3] = p;
    return out;
  }

  /* Caméra « vraie » perspective (modèles en fil de fer, ville) : distance d, focale f.
     Renvoie false si le point est derrière la caméra. */
  function projeterPerspective(m, x, y, z, cam, out) {
    var X = m[0] * x + m[1] * y + m[2] * z, Y = m[3] * x + m[4] * y + m[5] * z, Z = m[6] * x + m[7] * y + m[8] * z;
    var prof = cam.distance - Z;
    if (prof < 0.05) return false;
    var s = cam.focale / prof;
    out[0] = cam.cx + X * s * cam.E; out[1] = cam.cy - Y * s * cam.E; out[2] = Z; out[3] = s;
    return true;
  }

  /* Tri en profondeur PAR SEAUX : range les indices 0..n-1 selon z (de l'arrière vers l'avant)
     dans ordre (Uint16Array/Uint32Array), sans trier d'objets. nbSeaux : 8 à 32. */
  function trierParSeaux(proj, n, nbSeaux, comptes, ordre) {
    var i;
    for (i = 0; i <= nbSeaux; i++) comptes[i] = 0;
    for (i = 0; i < n; i++) { var s = ((proj[i * 4 + 2] + 1) * 0.5 * nbSeaux) | 0; if (s < 0) s = 0; else if (s >= nbSeaux) s = nbSeaux - 1; comptes[s + 1]++; }
    for (i = 1; i <= nbSeaux; i++) comptes[i] += comptes[i - 1];
    for (i = 0; i < n; i++) { var t = ((proj[i * 4 + 2] + 1) * 0.5 * nbSeaux) | 0; if (t < 0) t = 0; else if (t >= nbSeaux) t = nbSeaux - 1; ordre[comptes[t]++] = i; }
  }

  window.Proj3D = { matrice: matrice, rotation: rotation, projeterTableau: projeterTableau, projeter: projeter, projeterPerspective: projeterPerspective, trierParSeaux: trierParSeaux };
})();
