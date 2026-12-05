// La sphère : moteur visuel écrit à la main en WebGL 2 (aucune bibliothèque). Tout le mouvement est calculé par les
// shaders (aucune boucle JavaScript par point) : respiration, dérive, impulsions qui courent sur les filaments,
// apparition des neurones, vague de recherche, pulsation de réponse, anneaux d'écoute et d'alerte.
// - Structure (toujours là, jamais un faux neurone) : poussière sur une coquille, volume intérieur, cœur lumineux,
//   halo, deux anneaux fins.
// - Un NEURONE par note réelle (dans la région de son projet), un FILAMENT par lien réel (jamais entre deux projets).
// - Seuls les TITRES des notes arrivent ici ; le contenu des notes n'entre jamais dans la sphère.
// - Qualité automatique (js/qualite.js) ; pause quand l'onglet est caché ou la sphère hors écran.
import { creerRegulateur, POINTS, PIXELS } from './qualite.js';

const TAU = Math.PI * 2;
const hasard = (graine) => { let s = graine >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const hacher = (txt) => { let h = 2166136261; for (const c of String(txt)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rgb = (hex) => { const n = parseInt(String(hex || '#4cc9ff').slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const melange = (a, b, k) => a.map((x, i) => x * (1 - k) + b[i] * k);
function fibo(i, n) { const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [r * Math.cos(a), y, r * Math.sin(a)]; }

// ---------- petites matrices 4×4 (colonnes) ----------
const M = {
  perspective(fov, asp, pres, loin) { const f = 1 / Math.tan(fov / 2), nf = 1 / (pres - loin); return [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (loin + pres) * nf, -1, 0, 0, 2 * loin * pres * nf, 0]; },
  rotation(ay, ax) {
    const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
    return [cy, sx * sy, -cx * sy, 0, 0, cx, sx, 0, sy, -sx * cy, cx * cy, 0, 0, 0, 0, 1];
  },
  appliquer(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14], m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]]; },
};

// ---------- shaders ----------
const ENTETE = '#version 300 es\nprecision highp float;\n';
const V_POINTS = ENTETE + `
layout(location=0) in vec2 aCoin;
layout(location=1) in vec3 aPos;
layout(location=2) in vec4 aCoul;   // rvb + type (0 poussière, 1 neurone, 2 halo)
layout(location=3) in vec4 aDiv;    // taille px, graine, naissance, allumé
uniform mat4 uProj, uMod; uniform float uDist, uT, uEch, uDpr, uVague, uPulse, uFiltre, uRespire, uDens;
uniform vec3 uAxe, uCoulVague; uniform vec2 uPx;
out vec2 vC; out vec3 vCoul; out float vA, vFlou, vType;
void main(){
  float type = aCoul.a, g = aDiv.y;
  vec3 p = aPos;
  if (type < 0.5) p += 0.014 * vec3(sin(uT*0.31 + g*6.283), cos(uT*0.27 + g*12.57), sin(uT*0.23 + g*3.77));
  p *= uEch * (1.0 + uRespire * sin(uT*0.8 + (type < 0.5 ? length(aPos)*2.0 : 0.0)));
  vec4 w = uMod * vec4(p, 1.0);
  vec4 v = vec4(w.xyz - vec3(0.0, 0.0, uDist), 1.0);
  vec4 c = uProj * v;
  float prof = -v.z;
  float flou = type > 1.5 ? 0.0 : clamp(abs(prof - uDist) * 0.85, 0.0, 1.0);
  float age = uT - aDiv.z;
  float neur = (type > 0.5 && type < 1.5) ? 1.0 : 0.0;
  float nait = mix(1.0, smoothstep(0.0, 1.0, age), neur);
  float eclat = neur * exp(-max(age, 0.0) * 1.8) * 2.5;
  float taille = aDiv.x * uDpr * (1.0 + flou * 1.3) * nait * (1.0 + eclat * 0.5) * (1.0 + 0.3 * uPulse * (type < 1.5 ? 1.0 : 0.6));
  float d = dot(aPos, uAxe);
  float onde = uVague > -2.0 ? exp(-pow((d - uVague) * 6.0, 2.0)) : 0.0;
  vec3 col = mix(aCoul.rgb * (1.0 + eclat), uCoulVague, onde * 0.95);
  float a = (type < 0.5 ? 0.5 : (type < 1.5 ? 1.0 : 0.32)) * (1.0 - flou * 0.6) * (1.0 + 0.35 * uPulse);
  a *= mix(1.0, aDiv.w > 0.5 ? 1.6 : (type < 0.5 ? 0.22 : (type < 1.5 ? 0.18 : 0.5)), uFiltre);
  a += onde * (type < 1.5 ? 0.9 : 0.0);
  // petite sphère (bande, mobile) : points plus fins et plus discrets, sinon tout sature en blanc
  taille *= 0.55 + 0.45 * uDens; a *= 0.3 + 0.7 * uDens;
  vCoul = col; vA = a * nait; vFlou = flou; vC = aCoin; vType = type;
  c.xy += aCoin * taille / uPx * c.w;
  gl_Position = c;
}`;
const F_POINTS = ENTETE + `
in vec2 vC; in vec3 vCoul; in float vA, vFlou, vType; out vec4 o;
void main(){
  float r2 = dot(vC, vC); if (r2 > 1.0) discard;
  float k = vType > 1.5 ? 2.2 : mix(4.5, 1.8, vFlou);
  float f = (exp(-r2 * k) - exp(-k)) / (1.0 - exp(-k));
  if (vType > 0.5 && vType < 1.5) f += smoothstep(0.18, 0.0, sqrt(r2)) * 0.9; // cœur net du neurone
  o = vec4(vCoul * f * vA, 0.0);
}`;
const V_FIL = ENTETE + `
layout(location=0) in float aT;
layout(location=1) in vec3 aA;
layout(location=2) in vec3 aB;
layout(location=3) in vec4 aDiv;   // graine, allumé, naissance, -
uniform mat4 uProj, uMod; uniform float uDist, uT, uEch, uRespire;
out float vT, vG, vAllume, vNait, vProf;
void main(){
  vec3 m = mix(aA, aB, aT); float L = max(length(m), 1e-4);
  float r = mix(length(aA), length(aB), aT) + 0.22 * sin(3.14159 * aT) * distance(aA, aB) * 0.5;
  vec3 p = m / L * r * uEch * (1.0 + uRespire * sin(uT*0.8));
  vec4 w = uMod * vec4(p, 1.0);
  vec4 v = vec4(w.xyz - vec3(0.0, 0.0, uDist), 1.0);
  gl_Position = uProj * v;
  vT = aT; vG = aDiv.x; vAllume = aDiv.y; vNait = clamp((uT - aDiv.z) * 0.8, 0.0, 1.0); vProf = clamp(-v.z - uDist + 1.0, 0.0, 2.0);
}`;
const F_FIL = ENTETE + `
in float vT, vG, vAllume, vNait, vProf; uniform float uT, uFiltre, uPulse; uniform vec3 uCoul; out vec4 o;
void main(){
  if (vT > vNait) discard; // le filament pousse à sa naissance
  float imp = exp(-pow((fract(uT * 0.28 + vG) - vT) * 12.0, 2.0));
  float a = (0.28 + imp * 1.1) * (1.0 - vProf * 0.3) * (1.0 + 0.4 * uPulse);
  a *= mix(1.0, vAllume > 0.5 ? 2.2 : 0.12, uFiltre);
  o = vec4(mix(uCoul, vec3(1.0), imp * 0.6) * a, 0.0);
}`;
const V_ANNEAU = ENTETE + `
layout(location=0) in float aT;
layout(location=1) in vec4 aAn;    // rayon, inclinaison x, inclinaison z, vitesse
layout(location=2) in vec4 aCoul;  // rvb, alpha
uniform mat4 uProj, uMod; uniform float uDist, uT, uEch;
out vec4 vCoul; out float vT;
void main(){
  float ang = aT * 6.2831853 + uT * aAn.w;
  vec3 p = vec3(cos(ang), 0.0, sin(ang)) * aAn.x;
  float cx = cos(aAn.y), sx = sin(aAn.y), cz = cos(aAn.z), sz = sin(aAn.z);
  p = vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
  p = vec3(p.x * cz - p.y * sz, p.x * sz + p.y * cz, p.z);
  vec4 w = uMod * vec4(p * uEch, 1.0);
  gl_Position = uProj * vec4(w.xyz - vec3(0.0, 0.0, uDist), 1.0);
  vCoul = aCoul; vT = aT;
}`;
const F_ANNEAU = ENTETE + `
in vec4 vCoul; in float vT; out vec4 o;
void main(){ float k = 0.55 + 0.45 * sin(vT * 6.2831853 * 3.0); o = vec4(vCoul.rgb * vCoul.a * k, 0.0); }`;

/** Lance la compilation (sans l'attendre : demander le résultat tout de suite bloquerait la page). */
function programme(gl, v, f) {
  const p = gl.createProgram(), sh = [];
  for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); sh.push(s);
  }
  gl.linkProgram(p);
  return { p, sh, u: null };
}
/** Termine : vérifie la compilation et lit les emplacements des réglages du programme. */
function finirProgramme(gl, x) {
  if (!gl.getProgramParameter(x.p, gl.LINK_STATUS)) throw new Error(x.sh.map((s) => gl.getShaderInfoLog(s)).join(' ') + gl.getProgramInfoLog(x.p));
  const u = {}; const n = gl.getProgramParameter(x.p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nom = gl.getActiveUniform(x.p, i).name; u[nom] = gl.getUniformLocation(x.p, nom); }
  x.u = u;
}

/** Crée la sphère dans `conteneur` (le plateau). Renvoie null si WebGL 2 manque (le plateau reste une lueur CSS). */
export function creerSphere(conteneur, options = {}) {
  const toile = document.createElement('canvas'); toile.className = 'toile';
  const gl = toile.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!options.capture });
  if (!gl) return null;
  // sans vrai processeur graphique (rendu logiciel) : qualité légère d'office, sans mini-test qui chargerait le processeur
  const logiciel = (() => {
    try { const e = gl.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER))); } catch { return false; }
  })();
  conteneur.appendChild(toile);
  const etiquettes = document.createElement('div'); etiquettes.className = 'etiquettes'; etiquettes.setAttribute('aria-hidden', 'true');
  conteneur.appendChild(etiquettes);
  let P, F, A;
  P = programme(gl, V_POINTS, F_POINTS); F = programme(gl, V_FIL, F_FIL); A = programme(gl, V_ANNEAU, F_ANNEAU);
  // les programmes se compilent en arrière-plan ; on attend qu'ils soient prêts avant la première image
  const parallele = gl.getExtension('KHR_parallel_shader_compile');
  let pret = false, demarre = performance.now();
  function programmesPrets() {
    if (pret) return true;
    if (parallele && performance.now() - demarre < 3000 && ![P, F, A].every((x) => gl.getProgramParameter(x.p, parallele.COMPLETION_STATUS_KHR))) return false;
    if (!parallele && performance.now() - demarre < 60) return false;
    try { [P, F, A].forEach((x) => finirProgramme(gl, x)); pret = true; } catch { toile.remove(); etiquettes.remove(); S.pause = true; S.casse = true; }
    return pret;
  }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST);

  const S = {
    reglages: null, choix: 'auto', reg: creerRegulateur('auto'), niveau: logiciel ? 'leger' : 'moyen', logiciel,
    angle: 0.6, inclinaison: 0.32, vitAngle: 0, vitIncl: 0, zoom: 1, zoomCible: 1, mode: 'accueil',
    etat: 'veille', contraction: 1, ecoute: 0, alerte: 0, pulse: 0, vague: -3, axeVague: [0.3, 0.9, 0.3], filtre: 0, filtreCible: 0,
    neurones: [], parId: {}, liens: [], naissances: {}, premier: true, allumes: new Set(), choisi: null,
    w: 1, h: 1, dpr: 1, visible: true, cache: false, pause: false, enCours: false, dernier: 0, t0: performance.now(),
    mesure: null, glisse: null, couleurs: {}, defil: 0, images: 0,
  };
  const temps = () => (performance.now() - S.t0) / 1000;

  // ---------- tampons ----------
  const coin = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, coin); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const SEG = 40;
  const tFil = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tFil); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...Array(SEG + 1).keys()].map((i) => i / SEG)), gl.STATIC_DRAW);
  const tAn = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tAn); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...Array(160).keys()].map((i) => i / 160)), gl.STATIC_DRAW);
  function vao(attribs) {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    for (const [loc, buf, taille, div, stride = 0, off = 0] of attribs) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, taille, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(loc, div);
    }
    gl.bindVertexArray(null); return v;
  }
  // instances de points : pos(3) coul(4) div(4) = 11 flottants
  function vaoPoints(donnees) {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, donnees, gl.STATIC_DRAW);
    return { b, v: vao([[0, coin, 2, 0], [1, b, 3, 1, 44, 0], [2, b, 4, 1, 44, 12], [3, b, 4, 1, 44, 28]]), n: donnees.length / 11 };
  }
  const G = { structure: null, neurones: null, fils: null, anneaux: null };
  const liberer = (x) => { if (x) { gl.deleteBuffer(x.b); gl.deleteVertexArray(x.v); } };

  function construireStructure() {
    const r = S.reglages || {}, n = Math.min(POINTS[S.niveau], Math.max(1000, r.sphere_points || POINTS.eleve));
    const alea = hasard(7), d = new Float32Array((n + 1) * 11);
    const acc = rgb(r.sphere_passive || '#4cc9ff'), blanc = [0.92, 0.97, 1];
    for (let i = 0; i < n; i++) {
      const u = alea(); let ray, taille, col;
      const [x, y, z] = fibo(i, n);
      const j = [x + (alea() - 0.5) * 0.04, y + (alea() - 0.5) * 0.04, z + (alea() - 0.5) * 0.04];
      if (u < 0.74) { ray = 1 + (alea() - 0.5) * 0.05; taille = 1.1 + alea() * 1.2; col = melange(acc, blanc, alea() * 0.55); }
      else if (u < 0.95) { ray = 0.28 + 0.66 * Math.pow(alea(), 0.6); taille = 0.9 + alea() * 0.9; col = melange(acc, blanc, 0.2).map((c) => c * 0.75); }
      else { ray = 0.22 * Math.pow(alea(), 0.5); taille = 1.2 + alea() * 1.4; col = melange(acc, blanc, 0.7); }
      const L = Math.hypot(...j) || 1;
      d.set([j[0] / L * ray, j[1] / L * ray, j[2] / L * ray, ...col, 0, taille, alea(), -100, 0], i * 11);
    }
    // halo du cœur : un seul grand point doux
    d.set([0, 0, 0, ...melange(acc, blanc, 0.35).map((c) => c * 0.55), 2, 0, 0, -100, 0], n * 11);
    liberer(G.structure); G.structure = vaoPoints(d); G.halo = n;
  }
  function construireAnneaux() {
    const acc = rgb(S.reglages?.sphere_passive || '#4cc9ff'), act = rgb(S.couleurs.activite), al = rgb(S.couleurs.alerte);
    const L = [
      [1.1, 1.25, 0.18, 0.05, ...acc, 0.22], [1.2, 1.42, -0.4, -0.035, ...acc, 0.12], // structure : deux anneaux fins
      [1.08, Math.PI / 2, 0, 0.4, ...acc, 0], // écoute
      [1.14, 1.1, 0.5, 0.6, ...al, 0], [1.24, 1.9, -0.6, -0.45, ...al, 0], // alerte
      [1.27, 1.3, 0.1, 0.2, ...act, 0], // recherche
    ];
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(L.flat()), gl.DYNAMIC_DRAW);
    liberer(G.anneaux); G.anneaux = { b, v: vao([[0, tAn, 1, 0], [1, b, 4, 1, 32, 0], [2, b, 4, 1, 32, 16]]), n: L.length, base: L };
  }
  function majAnneaux() {
    const a = G.anneaux; if (!a) return;
    const alphas = [0.22, 0.12, S.ecoute * 0.7, S.alerte * 0.75, S.alerte * 0.55, S.filtre * 0.35];
    const d = new Float32Array(a.base.flat()); alphas.forEach((x, i) => { d[i * 8 + 7] = x; });
    gl.bindBuffer(gl.ARRAY_BUFFER, a.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
  }

  /** Position d'une note : dans la région de son projet (direction fixe par projet), stable (graine = identifiant). */
  function placer(projets, notes) {
    const centres = {}; projets.forEach((p, i) => { centres[p.id] = fibo(i, Math.max(projets.length, 1)); });
    return notes.map((no, k) => {
      const al = hasard(hacher(no.id)), c = centres[no.projet] || fibo(k, notes.length + 1);
      const v = [c[0] + (al() - 0.5) * 0.7, c[1] + (al() - 0.5) * 0.7, c[2] + (al() - 0.5) * 0.7], L = Math.hypot(...v) || 1, ray = 0.9 + al() * 0.12;
      return { id: no.id, titre: no.titre, projet: no.projet, pos: v.map((x) => x / L * ray), graine: al() };
    });
  }
  function construireNeurones() {
    const r = S.reglages || {}, maintenant = temps();
    const d = new Float32Array(Math.max(1, S.neurones.length) * 11), blanc = [0.95, 0.98, 1];
    S.neurones.forEach((n, i) => {
      if (!(n.id in S.naissances)) S.naissances[n.id] = S.premier ? -100 : maintenant;
      const col = melange(blanc, rgb(S.couleurs[n.projet] || r.sphere_passive), 0.35);
      d.set([...n.pos, ...col, 1, 5.5, n.graine, S.naissances[n.id], S.allumes.has(n.id) || S.choisi === n.id ? 1 : 0], i * 11);
    });
    liberer(G.neurones); G.neurones = vaoPoints(d); G.neurones.n = S.neurones.length;
    const f = new Float32Array(Math.max(1, S.liens.length) * 10);
    S.liens.forEach((l, i) => {
      const a = S.parId[l.a], b = S.parId[l.b], k = l.a + '>' + l.b;
      if (!(k in S.naissances)) S.naissances[k] = S.premier ? -100 : maintenant + 0.6;
      const allume = (S.allumes.has(l.a) && S.allumes.has(l.b)) || (S.choisi && (l.a === S.choisi || l.b === S.choisi)) ? 1 : 0;
      f.set([...a.pos, ...b.pos, hacher(k) / 4294967296, allume, S.naissances[k], 0], i * 10);
    });
    if (G.fils) { gl.deleteBuffer(G.fils.b); gl.deleteVertexArray(G.fils.v); }
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
    G.fils = { b, v: vao([[0, tFil, 1, 0], [1, b, 3, 1, 40, 0], [2, b, 3, 1, 40, 12], [3, b, 4, 1, 40, 24]]), n: S.liens.length };
    S.premier = false;
  }

  // ---------- caméra, taille ----------
  const FOV = 0.62;
  // Pendant que le plateau change de taille (transition), la toile n'est PAS réallouée à chaque image (coûteux pour
  // le processeur graphique) : seule sa taille affichée suit, la caméra prend le rapport largeur/hauteur affiché
  // (aucune déformation). Elle n'est réallouée que si l'écart dépasse 20 % (2 ou 3 fois par transition, jamais
  // beaucoup trop grande à dessiner), puis prend sa vraie taille une fois le plateau immobile.
  let finTaille = 0;
  function taille() {
    const b = conteneur.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, PIXELS[S.niveau]);
    const w = Math.max(1, Math.round(b.width)), h = Math.max(1, Math.round(b.height));
    const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (w === S.w && h === S.h && dpr === S.dpr && toile.width === bw && toile.height === bh) return;
    S.w = w; S.h = h;
    toile.style.width = w + 'px'; toile.style.height = h + 'px';
    clearTimeout(finTaille);
    const proche = (a, b) => a / b > 0.8 && a / b < 1.2;
    if (S.dpr && dpr === S.dpr && document.documentElement.classList.contains('transition-plateau') && proche(bw, toile.width) && proche(bh, toile.height)) {
      finTaille = setTimeout(taille, 140); demander(); return;
    }
    S.dpr = dpr; toile.width = bw; toile.height = bh;
    demander();
  }
  /** Distance de la caméra pour que la sphère (rayon 1, anneaux compris) tienne dans le plateau. */
  function distance() {
    const fit = Math.min(S.w, S.h) / S.h, rayon = 1.3 / Math.max(0.2, 0.94 * fit);
    return (rayon / Math.tan(FOV / 2)) / S.zoom;
  }
  function matrices() {
    const mod = M.rotation(S.angle, S.inclinaison), dist = distance();
    return { mod, dist, proj: M.perspective(FOV, S.w / S.h, 0.05, 40) };
  }
  /** Projette un point de la sphère en pixels du plateau (même calcul que les shaders, sans la dérive). */
  function projeter(p, mt, t) {
    const e = S.contraction * (1 + respiration() * Math.sin(t * 0.8));
    const w = M.appliquer(mt.mod, [p[0] * e, p[1] * e, p[2] * e]);
    const c = M.appliquer(mt.proj, [w[0], w[1], w[2] - mt.dist]);
    return { x: (c[0] / c[3] * 0.5 + 0.5) * S.w, y: (0.5 - c[1] / c[3] * 0.5) * S.h, z: w[2], devant: w[2] > -0.15 };
  }
  const respiration = () => (S.reglages && S.reglages.animations === false ? 0 : 0.012);

  // ---------- dessin ----------
  function dessiner(t) {
    if (!programmesPrets()) { demander(); return; }
    const mt = matrices(), vg = S.vague;
    gl.viewport(0, 0, toile.width, toile.height);
    const f = rgb(S.couleurs.fond); gl.clearColor(f[0], f[1], f[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
    const communs = (pr) => {
      gl.useProgram(pr.p);
      gl.uniformMatrix4fv(pr.u.uProj, false, mt.proj); gl.uniformMatrix4fv(pr.u.uMod, false, mt.mod);
      gl.uniform1f(pr.u.uDist, mt.dist); gl.uniform1f(pr.u.uT, t); gl.uniform1f(pr.u.uEch, S.contraction);
      if (pr.u.uRespire) gl.uniform1f(pr.u.uRespire, respiration());
    };
    // anneaux
    majAnneaux(); communs(A); gl.bindVertexArray(G.anneaux.v); gl.drawArraysInstanced(gl.LINE_LOOP, 0, 160, G.anneaux.n);
    // filaments
    if (G.fils && G.fils.n && S.reglages?.sphere_synapses !== false) {
      communs(F); gl.uniform1f(F.u.uFiltre, S.filtre); gl.uniform1f(F.u.uPulse, S.pulse); gl.uniform3fv(F.u.uCoul, rgb(S.reglages?.sphere_passive));
      gl.bindVertexArray(G.fils.v); gl.drawArraysInstanced(gl.LINE_STRIP, 0, SEG + 1, G.fils.n);
    }
    // points : structure + halo, puis neurones
    communs(P);
    gl.uniform1f(P.u.uDpr, S.dpr); gl.uniform2f(P.u.uPx, toile.width / 2, toile.height / 2);
    gl.uniform1f(P.u.uDens, Math.max(0.25, Math.min(1, Math.min(S.w, S.h) / 560)));
    gl.uniform1f(P.u.uVague, vg); gl.uniform3fv(P.u.uAxe, S.axeVague); gl.uniform3fv(P.u.uCoulVague, rgb(S.couleurs.activite));
    gl.uniform1f(P.u.uPulse, S.pulse); gl.uniform1f(P.u.uFiltre, S.filtre);
    gl.bindVertexArray(G.structure.v);
    // le halo a une taille relative au plateau
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, G.structure.n - 1);
    gl.useProgram(P.p); gl.bindVertexArray(null);
    dessinerHalo(mt, t);
    if (G.neurones && G.neurones.n) { gl.useProgram(P.p); gl.bindVertexArray(G.neurones.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, G.neurones.n); }
    gl.bindVertexArray(null);
    S.images++;
  }
  // le halo : le dernier point de la structure, dessiné avec une taille liée au plateau
  const tamponHalo = gl.createBuffer();
  let vaoHalo = null;
  function dessinerHalo() {
    if (!vaoHalo) vaoHalo = vao([[0, coin, 2, 0], [1, tamponHalo, 3, 1, 44, 0], [2, tamponHalo, 4, 1, 44, 12], [3, tamponHalo, 4, 1, 44, 28]]);
    const acc = melange(rgb(S.reglages?.sphere_passive), [1, 1, 1], 0.3), k = 0.42 + 0.25 * S.pulse + 0.2 * S.ecoute;
    const taillePx = Math.min(S.w, S.h) * 0.32 * S.zoom;
    gl.bindBuffer(gl.ARRAY_BUFFER, tamponHalo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, ...acc.map((c) => c * k), 2, taillePx, 0, -100, 1]), gl.DYNAMIC_DRAW);
    gl.bindVertexArray(vaoHalo); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
  }

  // ---------- étiquettes (titres seulement) ----------
  function majEtiquettes(t) {
    const montrer = S.neurones.length && (S.filtre > 0.5 || S.choisi || (S.mode === 'exploration' && S.zoom >= 1.45));
    if (!montrer) { if (etiquettes.childElementCount) etiquettes.replaceChildren(); return; }
    const mt = matrices();
    let liste = S.neurones.map((n) => ({ n, p: projeter(n.pos, mt, t) })).filter((x) => x.p.devant && x.p.x > 0 && x.p.x < S.w && x.p.y > 0 && x.p.y < S.h);
    if (S.filtre > 0.5) liste = liste.filter((x) => S.allumes.has(x.n.id) || S.choisi === x.n.id);
    else if (S.mode !== 'exploration' || S.zoom < 1.45) liste = liste.filter((x) => S.choisi === x.n.id);
    liste.sort((a, b) => b.p.z - a.p.z); liste = liste.slice(0, 18);
    const vus = new Set();
    for (const { n, p } of liste) {
      vus.add(n.id);
      let e = etiquettes.querySelector(`[data-n="${CSS.escape(n.id)}"]`);
      if (!e) { e = document.createElement('span'); e.dataset.n = n.id; e.textContent = n.titre; etiquettes.appendChild(e); }
      e.classList.toggle('choisi', S.choisi === n.id);
      e.style.transform = `translate(${Math.round(p.x + 9)}px, ${Math.round(p.y - 9)}px)`;
    }
    for (const e of [...etiquettes.children]) if (!vus.has(e.dataset.n)) e.remove();
  }

  // ---------- boucle ----------
  // sans processeur graphique, pas d'animation continue (chaque image coûterait trop) : la sphère bouge quand on la touche
  const anime = () => !S.logiciel && !!(S.reglages && S.reglages.animations !== false) && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function image(ts) {
    S.enCours = false;
    if (!programmesPrets()) { if (!S.casse) setTimeout(demander, 16); return; }
    if (S.pause || S.cache || !S.visible) return;
    const dt = S.dernier ? Math.min(0.1, (ts - S.dernier) / 1000) : 0.016; S.dernier = ts;
    if (S.mesure) S.mesure.push(ts);
    if (anime()) {
      const ancien = S.niveau, n = S.reg.image(dt * 1000, ts);
      if (n !== ancien) { S.niveau = n; S.w = 0; taille(); construireStructure(); }
    }
    const t = temps(), v = anime() ? (S.reglages.sphere_vitesse ?? 2) * 0.045 : 0;
    // rotation : continue + défilement + glisser (inertie)
    if (!S.glisse) { S.angle += (v + S.vitAngle + S.defil) * dt; S.inclinaison += S.vitIncl * dt; S.vitAngle *= Math.pow(0.04, dt); S.vitIncl *= Math.pow(0.04, dt); }
    S.defil *= Math.pow(0.02, dt);
    S.inclinaison = Math.max(-1.2, Math.min(1.2, S.inclinaison));
    // états : on rejoint les cibles en douceur (ressort amorti)
    const vers = (x, c, k) => x + (c - x) * (1 - Math.pow(k, dt));
    S.contraction = vers(S.contraction, S.etat === 'ecoute' ? 0.95 : 1, 0.002);
    S.ecoute = vers(S.ecoute, S.etat === 'ecoute' ? 1 : 0, 0.004);
    S.alerte = vers(S.alerte, S.etat === 'alerte' ? 1 : 0, 0.01);
    S.zoom = vers(S.zoom, S.zoomCible, 0.0005);
    S.pulse = Math.max(0, S.pulse - dt * 1.6);
    if (S.vague > -2.5) { S.vague += dt * 2.6; if (S.vague > 1.6) { S.vague = -3; S.filtreCible = S.allumes.size ? 1 : 0; } }
    S.filtre = vers(S.filtre, S.filtreCible, 0.01);
    dessiner(t); majEtiquettes(t);
    const occupe = anime() || !!S.mesure || S.glisse || Math.abs(S.vitAngle) > 1e-3 || Math.abs(S.zoom - S.zoomCible) > 1e-3 || S.pulse > 0 || S.vague > -2.5;
    if (occupe || S.mesure) demander();
  }
  function demander() { if (!S.enCours && !S.pause && !S.cache && S.visible) { S.enCours = true; requestAnimationFrame(image); } }

  // ---------- pause : onglet caché, hors écran ----------
  document.addEventListener('visibilitychange', () => { S.cache = document.hidden; S.dernier = 0; demander(); });
  new IntersectionObserver((e) => { S.visible = e[e.length - 1].isIntersecting; S.dernier = 0; demander(); }).observe(toile);
  new ResizeObserver(() => { taille(); }).observe(conteneur);

  // ---------- glisser, toucher, clavier ----------
  const clic = { sur: null };
  toile.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    S.glisse = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), bouge: false, id: e.pointerId, pts: new Map([[e.pointerId, [e.clientX, e.clientY]]]) };
    S.vitAngle = 0; S.vitIncl = 0;
  });
  toile.addEventListener('pointermove', (e) => {
    const g = S.glisse; if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y, now = performance.now(), dt = Math.max(1, now - g.t) / 1000;
    if (!g.bouge && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 6) { g.bouge = true; try { toile.setPointerCapture(e.pointerId); } catch { /* */ } }
    if (!g.bouge) return;
    const k = 3.2 / Math.max(160, Math.min(S.w, S.h)) / S.zoom;
    S.angle += dx * k; S.inclinaison += dy * k;
    S.vitAngle = (dx * k) / dt * 0.6; S.vitIncl = (dy * k) / dt * 0.6;
    g.x = e.clientX; g.y = e.clientY; g.t = now; demander();
  });
  const finir = (e) => {
    const g = S.glisse; if (!g || e.pointerId !== g.id) return;
    S.glisse = null;
    if (!g.bouge && e.type === 'pointerup') {
      const b = toile.getBoundingClientRect();
      if (clic.sur) clic.sur(e.clientX - b.left, e.clientY - b.top);
    }
    demander();
  };
  toile.addEventListener('pointerup', finir); toile.addEventListener('pointercancel', finir);
  toile.addEventListener('wheel', (e) => { if (S.mode !== 'exploration') return; e.preventDefault(); zoomer(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
  // pincement (deux doigts) en exploration
  const doigts = new Map(); let ecart0 = 0, zoom0 = 1;
  toile.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) doigts.set(t.identifier, [t.clientX, t.clientY]); if (doigts.size === 2) { const [a, b] = [...doigts.values()]; ecart0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = S.zoomCible; S.glisse = null; } }, { passive: true });
  toile.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) doigts.set(t.identifier, [t.clientX, t.clientY]);
    if (doigts.size === 2 && S.mode === 'exploration' && ecart0) { const [a, b] = [...doigts.values()]; S.zoomCible = Math.max(0.8, Math.min(3, zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / ecart0)); demander(); }
  }, { passive: true });
  toile.addEventListener('touchend', (e) => { for (const t of e.changedTouches) doigts.delete(t.identifier); if (doigts.size < 2) ecart0 = 0; }, { passive: true });

  function zoomer(f) { S.zoomCible = Math.max(0.8, Math.min(3, S.zoomCible * f)); demander(); }

  /** Le neurone (ou le filament) sous un point du plateau, en pixels. */
  function trouver(x, y) {
    const mt = matrices(), t = temps();
    let mieux = null, dMin = 18;
    for (const n of S.neurones) {
      const p = projeter(n.pos, mt, t); if (!p.devant) continue;
      const d = Math.hypot(p.x - x, p.y - y); if (d < dMin) { dMin = d; mieux = { type: 'neurone', id: n.id }; }
    }
    if (mieux) return mieux;
    dMin = 8;
    for (const l of S.liens) {
      const a = S.parId[l.a].pos, b = S.parId[l.b].pos;
      for (let i = 1; i < 12; i++) {
        const k = i / 12, m = a.map((v, j) => v * (1 - k) + b[j] * k), L = Math.hypot(...m) || 1;
        const r = (Math.hypot(...a) * (1 - k) + Math.hypot(...b) * k) + 0.22 * Math.sin(Math.PI * k) * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 0.5;
        const p = projeter(m.map((v) => v / L * r), mt, t);
        if (!p.devant) continue;
        const d = Math.hypot(p.x - x, p.y - y); if (d < dMin) { dMin = d; mieux = { type: 'lien', a: l.a, b: l.b }; }
      }
    }
    return mieux;
  }

  const api = {
    /** Reconstruit : r = réglages d'apparence ; projets [{id, couleur}] ; notes [{id, projet, titre}] ; liens [[a, b]]. */
    construire(r, projets, notes, liens, couleurs = {}) {
      const ancienne = S.reglages && [S.reglages.sphere_points, S.reglages.sphere_passive, S.reglages.sphere_qualite].join();
      S.reglages = r; S.couleurs = { fond: r.palette_fond, activite: r.palette_activite, alerte: r.palette_alerte, ...couleurs };
      projets.forEach((p) => { S.couleurs[p.id] = p.couleur; });
      const choix = r.sphere_qualite || 'auto';
      if (choix !== S.choix || !G.structure) { S.choix = choix; S.reg = creerRegulateur(choix === 'auto' && S.logiciel ? 'leger' : choix, S.niveau); S.niveau = S.reg.niveau; S.w = 0; taille(); }
      if (!G.structure || ancienne !== [r.sphere_points, r.sphere_passive, r.sphere_qualite].join()) construireStructure();
      construireAnneaux();
      // seuls id, projet et titre entrent ici
      S.neurones = placer(projets, notes.map((n) => ({ id: n.id, projet: n.projet, titre: n.titre })));
      S.parId = Object.fromEntries(S.neurones.map((n) => [n.id, n]));
      S.liens = liens.map(([a, b]) => ({ a, b })).filter((l) => S.parId[l.a] && S.parId[l.b] && S.parId[l.a].projet === S.parId[l.b].projet);
      construireNeurones(); demander();
    },
    /** 'veille' | 'ecoute' | 'recherche' | 'reponse' | 'alerte' */
    mettreEtat(e) { S.etat = e; if (e === 'reponse') S.pulse = Math.max(S.pulse, 0.8); demander(); },
    pulser(k = 0.7) { S.pulse = Math.min(1.2, S.pulse + k); demander(); },
    activer(duree = 1.2) { S.pulse = Math.min(1.2, S.pulse + 0.4 * duree); demander(); },
    /** Recherche : vague orange qui traverse la sphère, puis seuls les neurones trouvés (et leurs liens) restent allumés. */
    chercher(ids) {
      S.allumes = new Set(ids); S.filtreCible = 0; S.vague = -1.6;
      const a = [Math.random() - 0.5, 1, Math.random() - 0.5], L = Math.hypot(...a); S.axeVague = a.map((x) => x / L);
      construireNeurones(); demander();
      if (!anime()) { S.vague = -3; S.filtre = S.filtreCible = ids.length ? 1 : 0; dessiner(temps()); majEtiquettes(temps()); }
    },
    effacerRecherche() { S.allumes = new Set(); S.filtreCible = 0; S.vague = -3; if (!anime()) S.filtre = 0; construireNeurones(); demander(); },
    choisir(id) { S.choisi = id || null; construireNeurones(); demander(); if (!anime()) { dessiner(temps()); majEtiquettes(temps()); } },
    /** Tourne vers une note (pour la fiche) */
    viser(id) {
      const n = S.parId[id]; if (!n) return;
      S.angle = Math.atan2(-n.pos[0], n.pos[2]); S.inclinaison = Math.atan2(n.pos[1], Math.hypot(n.pos[0], n.pos[2])); S.vitAngle = 0; demander();
    },
    tourner(dx, dy) { S.angle += dx; S.inclinaison += dy; demander(); },
    defilement(delta) { if (anime()) { S.defil = Math.max(-1.5, Math.min(1.5, S.defil + delta * 0.0025)); demander(); } },
    zoomer, trouver,
    mode(m) { S.mode = m; if (m !== 'exploration') { S.zoomCible = 1; } toile.style.touchAction = m === 'flux' ? 'pan-y' : 'none'; demander(); },
    surClic(f) { clic.sur = f; },
    pause(p) { S.pause = !!p; S.dernier = 0; demander(); },
    redimensionner() { taille(); demander(); },
    /** Images par seconde mesurées pendant ms (rotation forcée) */
    mesurer(ms = 3000) {
      return new Promise((ok) => {
        S.mesure = []; demander();
        setTimeout(() => {
          const m = S.mesure; S.mesure = null;
          const ips = m.length > 1 ? Math.round((m.length - 1) / ((m[m.length - 1] - m[0]) / 1000)) : 0;
          ok({ ips, etat: api.etat() });
        }, ms);
      });
    },
    regulateur: () => S.reg,
    /** Pour les tests : impose des temps d'image (ms) au régulateur et renvoie le niveau. */
    simuler(dtMs, n) { let t = performance.now(); for (let i = 0; i < n; i++) { t += dtMs; const av = S.niveau; S.niveau = S.reg.image(dtMs, t); if (S.niveau !== av) { S.w = 0; taille(); construireStructure(); } } demander(); return S.niveau; },
    projeterNeurone(id) { const n = S.parId[id]; if (!n) return null; return projeter(n.pos, matrices(), temps()); },
    etat: () => ({
      points: G.structure ? G.structure.n - 1 : 0, logiciel: S.logiciel, neurones: S.neurones.length, filaments: S.liens.length, niveau: S.niveau, choix: S.choix,
      angle: S.angle, inclinaison: S.inclinaison, zoom: S.zoomCible, mode: S.mode, etat: S.etat, allumes: [...S.allumes], choisi: S.choisi,
      titres: [...etiquettes.children].map((e) => e.textContent), enPause: S.pause || S.cache || !S.visible, images: S.images,
      actif: S.pulse > 0 || S.etat !== 'veille',
    }),
    toile,
  };
  taille();
  return api;
}
