// Un champ de réglage, toujours avec : libellé simple, aide d'une phrase avec un exemple, détail sous « ⓘ »,
// bouton « Réinitialiser » (↺) et message d'erreur simple avec une solution.
import { t, existe } from './i18n.js';
import { lireCsv } from './noyau/widgets.js';
import { copie } from './noyau/outils.js';
import { contraste, texteSur } from './noyau/schemas.js';

let compteur = 0;
const creer = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
export { creer };

/** Texte simple d'une erreur {code, params} : « ce qui ne va pas » + « la solution ». */
export function texteErreur(e) {
  return { quoi: t(`erreur.${e.code}`, e.params || {}), solution: t(`solution.${e.code}`, e.params || {}) };
}
export function blocErreurs(erreurs, allerA) {
  const b = creer('div', 'message-erreur'); b.setAttribute('role', 'alert');
  const vus = new Set();
  for (const e of erreurs) {
    const { quoi, solution } = texteErreur(e), k = quoi + solution;
    if (vus.has(k)) continue; vus.add(k);
    const p = creer('p'); p.append(creer('strong', '', quoi + ' '), document.createTextNode(solution)); b.appendChild(p);
    if (e.code === 'contraste' && allerA) {
      const btn = creer('button', 'bouton', t('app.essayer_couleur')); btn.type = 'button';
      btn.onclick = () => allerA(e); b.appendChild(btn);
    }
  }
  return b;
}
/** Valeur lisible d'un champ (résumé, listes). */
export function lisible(cle, def, v, refs = {}) {
  if (v === null || v === undefined || v === '') return t('app.vide');
  if (def.type === 'choix') return t(`choix.${cle}.${v}`);
  if (def.type === 'multi') return v.length ? v.map((x) => t(`choix.${cle}.${x}`)).join(', ') : t('app.aucun');
  if (def.type === 'booleen') return t(v ? 'app.oui' : 'app.non');
  if (def.type === 'reference') { const r = (refs[def.ref] || []).find((x) => x.id === v); return r ? r.nom : t('app.vide'); }
  if (def.type === 'sections') return v.map((s) => (s.titre || t(`section.${s.type}`)) + (s.n ? ` (${s.n})` : '')).join(', ');
  if (def.type === 'etapes') return v.map((x) => t(`choix.${cle}.${x}`)).join(', ');
  if (def.type === 'correspondance') return Object.entries(v).map(([a, b]) => `${t('corresp.' + a)} = ${b}`).join(', ') || t('app.vide');
  if (def.type === 'texte_long') return v.length > 80 ? v.slice(0, 80) + '…' : v;
  return String(v);
}

/**
 * Crée un champ. o = {cle, def, valeur, changer(v), refs, brouillon}. Renvoie l'élément (avec .montrerErreurs(liste)).
 */
export function champ(o) {
  const { cle, def } = o, id = `c${++compteur}`;
  const boite = creer('div', 'champ'); boite.dataset.champ = cle;
  const ligne = creer('div', 'ligne');
  const lib = creer('label', 'lib', t(`champ.${cle}.libelle`)); lib.htmlFor = id;
  ligne.appendChild(lib);
  let detail = null;
  if (existe(`champ.${cle}.detail`)) {
    const bi = creer('button', 'lien', 'ⓘ'); bi.type = 'button'; bi.setAttribute('aria-label', t('app.plus_info'));
    bi.setAttribute('aria-expanded', 'false');
    detail = creer('p', 'detail', t(`champ.${cle}.detail`)); detail.hidden = true;
    bi.onclick = () => { detail.hidden = !detail.hidden; bi.setAttribute('aria-expanded', String(!detail.hidden)); };
    ligne.appendChild(bi);
  }
  const reset = creer('button', 'lien', '↺'); reset.type = 'button';
  reset.setAttribute('aria-label', t('app.reinitialiser_champ', { nom: t(`champ.${cle}.libelle`) })); reset.title = t('app.reinitialiser');
  reset.dataset.reinit = cle;
  ligne.appendChild(reset);
  boite.appendChild(ligne);
  const aide = creer('p', 'aide', t(`champ.${cle}.aide`)); aide.id = id + '-aide';
  boite.appendChild(aide);
  if (detail) boite.appendChild(detail);
  const zone = creer('div', 'saisie'); boite.appendChild(zone);
  const err = creer('p', 'err'); err.hidden = true; boite.appendChild(err);
  let valeur = copie(o.valeur);
  const poser = (v) => { valeur = v; o.changer(copie(v)); };
  const dessiner = () => { zone.replaceChildren(saisie(o, id, valeur, poser, dessiner)); };
  reset.onclick = () => { poser(copie(def.defaut)); dessiner(); };
  dessiner();
  boite.montrerErreurs = (liste) => {
    if (!liste.length) { err.hidden = true; err.textContent = ''; return; }
    const { quoi, solution } = texteErreur(liste[0]); err.textContent = `${quoi} ${solution}`; err.hidden = false;
  };
  return boite;
}

function saisie(o, id, v, poser, redessiner) {
  const { cle, def } = o;
  const decrit = (e) => { e.id = id; e.setAttribute('aria-describedby', id + '-aide'); return e; };
  if (def.type === 'texte' || def.type === 'heure') {
    const i = decrit(creer('input')); i.type = def.type === 'heure' ? 'time' : 'text'; i.value = v ?? '';
    if (def.max) i.maxLength = def.max;
    i.oninput = () => poser(i.value); return i;
  }
  if (def.type === 'texte_long') {
    const f = document.createDocumentFragment();
    const a = decrit(creer('textarea')); a.value = v ?? ''; a.rows = 4; a.oninput = () => poser(a.value); f.appendChild(a);
    if (['service.contenu', 'calendrier.contenu', 'widget.valeur'].includes(cle)) {
      const lab = creer('label', 'bouton'); lab.style.display = 'inline-flex'; lab.style.alignItems = 'center';
      lab.append(t('app.choisir_fichier'));
      const fi = creer('input'); fi.type = 'file'; fi.className = 'invisible'; fi.accept = '.csv,.json,.md,.txt,.ics';
      fi.onchange = async () => { if (fi.files[0]) { const txt = await fi.files[0].text(); poser(txt); redessiner(); } };
      lab.appendChild(fi); f.appendChild(lab);
    }
    return f;
  }
  if (def.type === 'nombre') {
    const i = decrit(creer('input')); i.type = 'number'; i.min = def.min; i.max = def.max; i.step = def.pas ?? 1;
    i.value = v ?? ''; i.inputMode = 'decimal';
    i.oninput = () => { const n = i.value === '' ? null : Number(i.value.replace(',', '.')); poser(Number.isNaN(n) ? i.value : n); };
    return i;
  }
  if (def.type === 'booleen') {
    const l = creer('label', 'interrupteur'); const i = decrit(creer('input')); i.type = 'checkbox'; i.checked = !!v;
    i.onchange = () => poser(i.checked); l.append(i, creer('span', '', t(v ? 'app.oui' : 'app.non')));
    i.addEventListener('change', () => { l.lastChild.textContent = t(i.checked ? 'app.oui' : 'app.non'); });
    return l;
  }
  if (def.type === 'choix' || def.type === 'multi') {
    const g = creer('div', 'choix'); g.setAttribute('role', def.type === 'choix' ? 'radiogroup' : 'group');
    g.setAttribute('aria-labelledby', id + '-aide'); g.id = id;
    for (const op of def.options) {
      const l = creer('label'); const i = creer('input');
      i.type = def.type === 'choix' ? 'radio' : 'checkbox'; i.name = id; i.value = op;
      i.checked = def.type === 'choix' ? v === op : (v || []).includes(op);
      i.onchange = () => {
        if (def.type === 'choix') poser(op);
        else poser(def.options.filter((x) => g.querySelector(`input[value="${x}"]`).checked));
      };
      l.append(i, creer('span', '', t(`choix.${cle}.${op}`)));
      if (existe(`choix.${cle}.${op}.aide`)) l.title = t(`choix.${cle}.${op}.aide`);
      g.appendChild(l);
    }
    return g;
  }
  if (def.type === 'couleur') {
    const f = creer('div', 'rangee');
    const i = decrit(creer('input')); i.type = 'color'; i.value = v || '#000000'; i.oninput = () => poser(i.value);
    const txt = creer('span', '', v); i.addEventListener('input', () => { txt.textContent = i.value; });
    f.append(i, txt); return f;
  }
  if (def.type === 'reference') {
    const s = decrit(creer('select'));
    const liste = (o.refs || {})[def.ref] || [];
    if (!def.requis || !liste.length) { const op = creer('option', '', t(def.requis ? 'app.choisir' : 'app.aucun')); op.value = ''; s.appendChild(op); }
    for (const r of liste) { const op = creer('option', '', r.nom); op.value = r.id; s.appendChild(op); }
    s.value = v ?? '';
    if (def.requis && !v && liste.length) { s.value = liste[0].id; setTimeout(() => poser(liste[0].id)); }
    s.onchange = () => poser(s.value || null); return s;
  }
  if (def.type === 'sections') return editeurSections(id, v || [], poser, redessiner);
  if (def.type === 'etapes') {
    const g = creer('div', 'choix'); g.id = id;
    const toutes = ['extraire', 'classer', 'restructurer', 'verifier', 'valider', 'ranger', 'compresser'];
    for (const op of toutes) {
      const l = creer('label'), i = creer('input'); i.type = 'checkbox'; i.value = op; i.checked = (v || []).includes(op);
      i.onchange = () => poser(toutes.filter((x) => g.querySelector(`input[value="${x}"]`).checked));
      l.append(i, creer('span', '', t(`choix.${cle}.${op}`))); g.appendChild(l);
    }
    return g;
  }
  if (def.type === 'correspondance') return editeurCorrespondance(id, v || {}, poser, o.brouillon || {});
  return creer('span', '', String(v));
}

function editeurSections(id, sections, poser, redessiner) {
  const z = creer('div'); z.id = id;
  const types = ['texte', 'quiz', 'fiche', 'explication', 'exercices', 'glossaire', 'schema'];
  sections.forEach((s, k) => {
    const b = creer('div', 'bloc'); b.dataset.section = String(k);
    const r = creer('div', 'rangee');
    const sel = creer('select'); sel.setAttribute('aria-label', t('champ.section.type.libelle'));
    for (const ty of types) { const op = creer('option', '', t(`choix.section.type.${ty}`)); op.value = ty; sel.appendChild(op); }
    sel.value = s.type;
    const n = creer('input'); n.type = 'number'; n.min = 0; n.max = 30; n.value = s.n; n.style.width = '88px';
    n.setAttribute('aria-label', t('champ.section.n.libelle'));
    const maj = (ch) => { const c = copie(sections); Object.assign(c[k], ch); poser(c); sections = c; };
    sel.onchange = () => maj({ type: sel.value }); n.oninput = () => maj({ n: Math.max(0, Math.min(30, Number(n.value) || 0)) });
    const haut = creer('button', 'bouton', '↑'), bas = creer('button', 'bouton', '↓'), x = creer('button', 'bouton', '✕');
    for (const [btn, cleA] of [[haut, 'app.monter'], [bas, 'app.descendre'], [x, 'app.retirer']]) { btn.type = 'button'; btn.setAttribute('aria-label', t(cleA)); }
    haut.onclick = () => { if (k) { const c = copie(sections); [c[k - 1], c[k]] = [c[k], c[k - 1]]; poser(c); redessiner(); } };
    bas.onclick = () => { if (k < sections.length - 1) { const c = copie(sections); [c[k + 1], c[k]] = [c[k], c[k + 1]]; poser(c); redessiner(); } };
    x.onclick = () => { const c = copie(sections); c.splice(k, 1); poser(c); redessiner(); };
    const lc = creer('label', 'lib', t('champ.section.n.libelle')); lc.style.marginLeft = '8px';
    r.append(sel, lc, n, haut, bas, x);
    const con = creer('input'); con.type = 'text'; con.value = s.consigne || ''; con.placeholder = t('champ.section.consigne.libelle');
    con.setAttribute('aria-label', t('champ.section.consigne.libelle')); con.style.marginTop = '8px'; con.style.width = '100%';
    con.oninput = () => maj({ consigne: con.value });
    b.append(r, con); z.appendChild(b);
  });
  const aj = creer('button', 'bouton', t('modele.ajouter_partie')); aj.type = 'button';
  aj.onclick = () => { poser([...sections, { type: 'texte', titre: '', consigne: '', n: 0 }]); redessiner(); };
  z.appendChild(aj);
  return z;
}

function editeurCorrespondance(id, v, poser, brouillon) {
  const z = creer('div'); z.id = id;
  let cols = [], lignes = [];
  const contenu = brouillon.contenu || '';
  if (brouillon.type === 'json') {
    try {
      let d = JSON.parse(contenu); if (d && !Array.isArray(d)) d = Object.values(d).find(Array.isArray) || [];
      lignes = (d || []).filter((x) => x && typeof x === 'object'); cols = lignes.length ? Object.keys(lignes[0]) : [];
    } catch { /* fichier illisible : message ci-dessous */ }
  } else if (brouillon.type === 'csv' || brouillon.type === 'exemple-api') {
    lignes = lireCsv(brouillon.type === 'exemple-api' ? 'date,valeur\n2026-01-05,3\n2026-01-12,5\n2026-01-19,6' : contenu);
    cols = lignes.length ? Object.keys(lignes[0]) : [];
  } else if (brouillon.type === 'markdown') {
    z.appendChild(creer('p', 'aide', t('corresp.markdown'))); return z;
  }
  if (!cols.length) { z.appendChild(creer('p', 'err', `${t('erreur.fichier_illisible')} ${t('solution.fichier_illisible')}`)); return z; }
  const choix = { ...v };
  for (const role of ['date', 'valeur']) {
    if (!choix[role]) choix[role] = role === 'date' ? cols[0] : cols[cols.length - 1];
    const r = creer('div', 'rangee'); const l = creer('label', 'lib', t('corresp.' + role)); const s = creer('select');
    s.id = `${id}-${role}`; l.htmlFor = s.id;
    for (const c of cols) { const op = creer('option', '', c); op.value = c; s.appendChild(op); }
    s.value = choix[role]; s.onchange = () => { choix[role] = s.value; poser({ ...choix }); };
    r.append(l, s); z.appendChild(r);
  }
  setTimeout(() => poser({ ...choix }));
  const tab = creer('table', 'tableau'); tab.dataset.contenu = '1';
  const tr = creer('tr'); cols.forEach((c) => tr.appendChild(creer('th', '', c))); tab.appendChild(tr);
  lignes.slice(0, 3).forEach((l) => { const r = creer('tr'); cols.forEach((c) => r.appendChild(creer('td', '', String(l[c] ?? '')))); tab.appendChild(r); });
  z.append(creer('p', 'aide', t('corresp.apercu', { n: lignes.length })), tab);
  return z;
}

/** Couleurs de la page selon la palette (le texte choisit seul la couleur lisible). */
export function appliquerPalette(app) {
  const r = document.documentElement.style;
  r.setProperty('--fond', app.palette_fond); r.setProperty('--accent', app.palette_accent);
  r.setProperty('--activite', app.palette_activite); r.setProperty('--alerte', app.palette_alerte);
  r.setProperty('--tx', texteSur(app.palette_fond));
  document.documentElement.style.fontSize = app.taille_texte + 'px';
  r.setProperty('--t-texte', app.taille_texte + 'px');
  r.setProperty('--t-etiquette', Math.max(14, app.taille_texte - 2) + 'px');
  r.setProperty('--t-carte', app.taille_texte + 2 + 'px');
  document.body.classList.toggle('sans-animation', !app.animations);
  document.body.classList.remove('densite-minimal', 'densite-normal', 'densite-detaille');
  document.body.classList.add('densite-' + app.densite);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = app.palette_fond;
  return contraste(app.palette_accent, app.palette_fond);
}
