// La sphère, fixe au fond de la page. Des points (poussière) sur une sphère ; une région par projet (sa couleur) ;
// un point plus gros par note ; les liens du rêve en traits fins (jamais entre deux projets).
// Réglable dans Apparence : nombre de points, vitesse, couleur au repos, couleur en action, liens, animations.
// Rendu À LA DEMANDE : aucune image calculée quand rien ne bouge, que la page est cachée ou qu'une page est ouverte.
import * as THREE from '../vendor/three.module.js';

const TELEPHONE = typeof innerWidth === 'number' && innerWidth < 700;

function direction(i, n) {
  const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
}
function hasard(graine) {
  let s = graine >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function creerSphere(conteneur) {
  let rendu;
  try { rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return null; }
  if (!rendu.getContext()) return null;
  rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, TELEPHONE ? 1.5 : 2));
  rendu.setClearColor(0x000000, 0);
  conteneur.appendChild(rendu.domElement);
  const scene = new THREE.Scene(), groupe = new THREE.Group();
  scene.add(groupe);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0, 4.2);
  const S = { reglages: null, actif: 0, enPause: false, angle: 0, echelle: 1, dernier: 0, objets: [] };

  function taille() {
    const w = innerWidth, h = innerHeight;
    rendu.setSize(w, h, false); camera.aspect = w / h;
    camera.position.set(w < 700 ? 0 : 0.9, w < 700 ? -0.5 : 0, w < 700 ? 5.6 : 4.2);
    camera.updateProjectionMatrix(); dessiner();
  }
  function vider() {
    for (const o of S.objets) { groupe.remove(o); o.geometry.dispose(); o.material.dispose(); }
    S.objets = [];
  }
  /** Reconstruit la sphère : r = réglages d'apparence ; projets [{id, couleur}] ; notes [{id, projet}] ; liens [[a, b, poids]]. */
  function construire(r, projets, notes, liens) {
    S.reglages = r; vider();
    const n = Math.min(r.sphere_points, TELEPHONE ? 6000 : 8000), alea = hasard(7);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const d = direction(i, n).multiplyScalar(1 + (alea() - 0.5) * 0.06);
      pos.set([d.x, d.y, d.z], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const poussiere = new THREE.Points(g, new THREE.PointsMaterial({ color: r.sphere_passive, size: 0.012, transparent: true, opacity: 0.55, depthWrite: false }));
    groupe.add(poussiere); S.objets.push(poussiere); S.poussiere = poussiere;
    const centres = Object.fromEntries(projets.map((p, i) => [p.id, direction(i, Math.max(projets.length, 1))]));
    const ou = {}, cols = [], pts = [];
    notes.forEach((no, k) => {
      const c = centres[no.projet] || direction(k, notes.length + 1);
      const d = c.clone().add(new THREE.Vector3(alea() - 0.5, alea() - 0.5, alea() - 0.5).multiplyScalar(0.5)).normalize().multiplyScalar(1.01);
      ou[no.id] = d; pts.push(d.x, d.y, d.z);
      const p = projets.find((x) => x.id === no.projet);
      const col = new THREE.Color(p ? p.couleur : r.sphere_passive); cols.push(col.r, col.g, col.b);
    });
    if (pts.length) {
      const gn = new THREE.BufferGeometry();
      gn.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); gn.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const neurones = new THREE.Points(gn, new THREE.PointsMaterial({ size: 0.06, vertexColors: true, transparent: true, depthWrite: false }));
      groupe.add(neurones); S.objets.push(neurones);
    }
    if (r.sphere_synapses && liens.length) {
      const l = [];
      for (const [a, b] of liens) if (ou[a] && ou[b]) l.push(ou[a].x, ou[a].y, ou[a].z, ou[b].x, ou[b].y, ou[b].z);
      if (l.length) {
        const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.Float32BufferAttribute(l, 3));
        const traits = new THREE.LineSegments(gl, new THREE.LineBasicMaterial({ color: r.sphere_passive, transparent: true, opacity: 0.5 }));
        groupe.add(traits); S.objets.push(traits);
      }
    }
    dessiner();
  }
  function dessiner() {
    if (!S.reglages) return;
    if (S.poussiere) S.poussiere.material.color.set(S.actif > 0 ? S.reglages.sphere_active : S.reglages.sphere_passive);
    groupe.rotation.y = S.angle; groupe.scale.setScalar(S.echelle);
    rendu.render(scene, camera);
  }
  function boucle(t) {
    const dt = Math.min(0.1, (t - (S.dernier || t)) / 1000); S.dernier = t;
    const vitesse = S.reglages && S.reglages.animations ? S.reglages.sphere_vitesse * 0.02 : 0;
    const bouge = !S.enPause && !document.hidden && (vitesse > 0 || S.actif > 0);
    if (bouge) { S.angle += vitesse * dt; S.actif = Math.max(0, S.actif - dt); dessiner(); }
    requestAnimationFrame(boucle);
  }
  addEventListener('resize', taille);
  addEventListener('scroll', () => {
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    S.echelle = 1 - 0.2 * Math.min(1, scrollY / max); dessiner();
  }, { passive: true });
  taille(); requestAnimationFrame(boucle);
  return {
    construire,
    activer(duree = 1.5) { S.actif = duree; dessiner(); document.body.classList.add('actif'); setTimeout(() => document.body.classList.remove('actif'), duree * 1000); },
    pause(p) { S.enPause = p; if (!p) dessiner(); },
    etat: () => ({ points: S.poussiere ? S.poussiere.geometry.attributes.position.count : 0, objets: S.objets.length, actif: S.actif > 0 }),
  };
}
