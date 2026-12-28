/* =====================================================================
   JARVIS · Le rendu : UNE seule façon de montrer du Markdown, celui d'Obsidian
   ---------------------------------------------------------------------
   Une note, une réponse d'IA, un document, une fiche : tout passe par ici.
   Le texte est une DONNÉE : on fabrique des éléments un par un, jamais de HTML venu du texte.

     J.rendu(texte, options)  →  un <div class="rendu"> à poser dans la page
       chemin       la note montrée (« Projets/Idée.md ») : sert aux images, aux liens et aux cases
       simple       vrai pour une réponse d'IA ou un texte court : ni propriétés, ni notes intégrées en grand, ni titres repliables
       resoudre     fonction(cible, chemin) → { id, titre } ou null ; sinon toutes les notes connues
       ouvrir       fonction(id ou null, titre visé, cible) ; sinon J.ouvrirNote
       cocher       fonction(numéro de ligne, faite) ; sinon, avec `chemin`, la case est écrite dans la note ; false : cases figées
       proprietes   fonction(nouvel en-tête) pour les rendre modifiables ; false : cachées
       etiquette    fonction(« #mot ») : un clic sur une étiquette
       quandPret    fonction() appelée quand une image, une formule ou un schéma vient d'arriver (la hauteur change)

     J.rendu.blocs(texte)         les morceaux d'une note, avec leurs lignes (l'aperçu en direct s'en sert)
     J.rendu.jetons(texte)        ce qu'il y a dans une ligne, avec les positions
     J.rendu.colorer(code, lang)  les couleurs d'un bout de code : [[début, fin, classe], …]
     J.rendu.section(texte, '#Titre' ou '#^bloc')   seulement ce passage
     J.rendu.viser(élément, '#Titre' ou '#^bloc')   fait défiler jusque-là
     J.rendu.image(cible, chemin) → promesse d'une adresse blob: ; J.rendu.oublierImages()
     J.rendu.lireProprietes / ecrirePropriete     l'en-tête d'une note, sans rien perdre de ce qu'on ne comprend pas
     J.rendu.elements(blocs, contexte, élément), J.rendu.enLigne(élément, texte, contexte)   pour l'éditeur (js/editeur-notes.js)

   Formules (KaTeX) et schémas (Mermaid) : livrés dans l'application (dossier biblio/), chargés seulement s'il y en a.
   Un schéma est montré comme une image : rien dedans ne peut s'exécuter ni se cliquer.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var FOND = 12; // emboîtements suivis ; au-delà, le texte reste tel quel

  /* =============== 1. Les morceaux d'une note =============== */
  var PUCE = /^(\s*)([-*+]|\d{1,9}[.)])(?:([ \t]+)(.*)|$)/, CLOTURE = /^(\s*)(`{3,}|~{3,})\s*([^`]*)$/;
  function enLignes(t) { return String(t == null ? '' : t).replace(/\r\n?/g, '\n').split('\n').map(function (x, i) { return { t: x, n: i }; }); }
  function retrait(t) { var n = 0; for (var i = 0; i < t.length; i++) { if (t[i] === ' ') n++; else if (t[i] === '\t') n += 4 - n % 4; else break; } return n; }
  function sansRetrait(t, max) { var n = 0, i = 0; while (i < t.length && n < max) { if (t[i] === ' ') n++; else if (t[i] === '\t') n += 4 - n % 4; else break; i++; } return t.slice(i); }
  function filet(t) { return /^ {0,3}([-*_])[ \t]*(?:\1[ \t]*){2,}$/.test(t); }
  function separateur(t) { return t.indexOf('-') >= 0 && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(t) && (t.indexOf('|') >= 0); }
  function titre(t) { return t.match(/^(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/); }
  /* Une ligne qui ouvre autre chose qu'un paragraphe */
  function coupe(l, i) {
    var t = l[i].t; if (!t.trim()) return true;
    if (/^ {0,3}>/.test(t) || CLOTURE.test(t) || filet(t) || PUCE.test(t) || /^\s*\$\$/.test(t) || /^\s*%%/.test(t) || /^\[\^[^\]\s]+\]:/.test(t)) return true;
    if (titre(t)) return true;
    return !!l[i + 1] && t.indexOf('|') >= 0 && separateur(l[i + 1].t);
  }
  function morceaux(l, haut) {
    var res = [], i = 0, sansMaths = false;
    function poser(b, fin) { b.de = l[i].n; b.a = l[fin - 1].n + 1; b.lignes = b.lignes || l.slice(i, fin); res.push(b); i = fin; }
    // En-tête YAML : seulement tout en haut de la note
    if (haut && l[0] && l[0].t.trim() === '---') { for (var e = 1; e < l.length && l[e].t.trim() !== '---' && l[e].t.trim() !== '...'; e++); if (e < l.length) poser({ type: 'proprietes', texte: l.slice(1, e).map(function (x) { return x.t; }).join('\n') }, e + 1); }
    while (i < l.length) {
      var t = l[i].t, m, k;
      if (!t.trim()) { i++; continue; }
      if ((m = t.match(CLOTURE))) {
        var creux = retrait(m[1]), marque = m[2]; for (k = i + 1; k < l.length && !(l[k].t.trim().indexOf(marque) === 0 && /^[`~]+$/.test(l[k].t.trim())); k++);
        poser({ type: 'code', langue: (m[3].trim().split(/[\s{,]/)[0] || '').toLowerCase(), ferme: k < l.length, texte: l.slice(i + 1, k).map(function (x) { return sansRetrait(x.t, creux); }).join('\n') }, Math.min(l.length, k + 1)); continue;
      }
      if (/^\s*\$\$/.test(t)) {
        var reste = t.trim().slice(2), une = reste.match(/^([\s\S]*?)\$\$\s*$/);
        if (une && une[1].trim()) { poser({ type: 'maths', texte: une[1] }, i + 1); continue; }
        if (reste.indexOf('$$') < 0 && !sansMaths) { for (k = i + 1; k < l.length && !/\$\$\s*$/.test(l[k].t); k++); sansMaths = k >= l.length; if (k < l.length) { poser({ type: 'maths', texte: [reste].concat(l.slice(i + 1, k).map(function (x) { return x.t; }), l[k].t.replace(/\$\$\s*$/, '')).join('\n') }, k + 1); continue; } }
      }
      if (/^\s*%%/.test(t) && t.trim().indexOf('%%', 2) < 0) { for (k = i + 1; k < l.length && l[k].t.indexOf('%%') < 0; k++); poser({ type: 'commentaire' }, Math.min(l.length, k + 1)); continue; }
      if ((m = titre(t))) { poser({ type: 'titre', niveau: m[1].length, texte: m[2] || '' }, i + 1); continue; }
      if (filet(t)) { poser({ type: 'filet' }, i + 1); continue; }
      if (/^ {0,3}>/.test(t)) {
        for (k = i + 1; k < l.length && l[k].t.trim() && (/^ {0,3}>/.test(l[k].t) || !coupe(l, k)); k++);
        var dedans = l.slice(i, k).map(function (x) { return { t: x.t.replace(/^ {0,3}> ?/, ''), n: x.n }; }), c = dedans[0].t.match(/^\s*\[!([^\]|\n]+)(?:\|[^\]]*)?\]([+-]?)[ \t]*(.*)$/);
        poser(c ? { type: 'encadre', genre: c[1].trim().toLowerCase(), pli: c[2], titre: c[3], contenu: dedans.slice(1) } : { type: 'citation', contenu: dedans }, k); continue;
      }
      if (t.indexOf('|') >= 0 && l[i + 1] && separateur(l[i + 1].t) && cellules(t).length === cellules(l[i + 1].t).length) { for (k = i + 2; k < l.length && l[k].t.trim() && l[k].t.indexOf('|') >= 0; k++); poser({ type: 'tableau' }, k); continue; }
      if (PUCE.test(t)) {
        var base = retrait(t), vide = false;
        for (k = i + 1; k < l.length; k++) {
          var x = l[k].t; if (!x.trim()) { vide = true; continue; }
          var r = retrait(x); if (!PUCE.test(x) && r < base + 2 && (vide || coupe(l, k))) break;
          if (filet(x) && r <= base) break;
          vide = false;
        }
        while (!l[k - 1].t.trim()) k--;
        poser({ type: 'liste', base: base }, k); continue;
      }
      if ((m = t.match(/^\[\^([^\]\s]+)\]:\s*(.*)$/))) { for (k = i + 1; k < l.length && (retrait(l[k].t) >= 2 && l[k].t.trim()); k++); poser({ type: 'bas', nom: m[1], contenu: [{ t: m[2], n: l[i].n }].concat(l.slice(i + 1, k).map(function (x) { return { t: sansRetrait(x.t, 4), n: x.n }; })) }, k); continue; }
      if (retrait(t) >= 4) { for (k = i + 1; k < l.length && (retrait(l[k].t) >= 4 || !l[k].t.trim()); k++); while (!l[k - 1].t.trim()) k--; poser({ type: 'code', langue: '', creuse: true, texte: l.slice(i, k).map(function (x) { return sansRetrait(x.t, 4); }).join('\n') }, k); continue; }
      for (k = i + 1; k < l.length && !coupe(l, k); k++);
      var p = { type: 'paragraphe', texte: l.slice(i, k).map(function (x) { return x.t; }).join('\n') };
      // Titre souligné (=== ou ---) : la ligne --- est un filet, donc seulement ===
      if (l[k - 1].t.match(/^=+\s*$/) && k - i > 1) p = { type: 'titre', niveau: 1, texte: l.slice(i, k - 1).map(function (x) { return x.t; }).join(' '), souligne: true };
      poser(p, k);
    }
    return res;
  }
  function blocs(t) { return morceaux(enLignes(t), true); }

  /* Les cases d'une ligne de tableau : « \| » et le code ne coupent pas */
  function cellules(t) {
    t = t.trim(); if (t[0] === '|') t = t.slice(1); if (/(^|[^\\])\|$/.test(t)) t = t.slice(0, -1);
    var l = [], x = '', code = false, dernier = t.lastIndexOf('`');
    for (var i = 0; i < t.length; i++) { var c = t[i]; if (c === '\\' && t[i + 1] === '|') { x += '|'; i++; } else if (c === '`') { code = !code; x += c; } else if (c === '|' && !(code && dernier >= i)) { l.push(x.trim()); x = ''; } else x += c; }
    l.push(x.trim()); return l;
  }

  /* =============== 2. Ce qu'il y a dans une ligne =============== */
  var BALISES = { b: 'strong', strong: 'strong', i: 'em', em: 'em', u: 'u', s: 's', del: 's', mark: 'mark', sub: 'sub', sup: 'sup', kbd: 'kbd', small: 'small' };
  var PONCT = /[!-\/:-@\[-`{-~]/, MARQUES = [['**', 'gras'], ['__', 'gras'], ['==', 'surligne'], ['~~', 'barre'], ['*', 'italique'], ['_', 'italique']];
  function espace(c) { return c === undefined || c === '' || /\s/.test(c); }
  function lettre(c) { return !!c && /[\p{L}\p{N}_]/u.test(c); }
  /* Un jeton : { type, de, a, …} ; `o` et `f` : la longueur des signes au début et à la fin ; `enfants` : ce qu'il contient */
  function jetons(t, depart, fond) {
    depart = depart || 0; fond = fond || 0;
    var res = [], i = 0, debut = 0, sansFin = {};
    function texte(fin) { if (fin > debut) res.push({ type: 'texte', de: depart + debut, a: depart + fin, texte: t.slice(debut, fin) }); }
    function poser(j, long) { texte(i); j.de = depart + i; j.a = depart + i + long; res.push(j); i += long; debut = i; }
    function dedans(a, b) { return fond < FOND ? jetons(t.slice(a, b), depart + a, fond + 1) : [{ type: 'texte', de: depart + a, a: depart + b, texte: t.slice(a, b) }]; }
    /* Un texte piégé (« [[ » mille fois, jamais fermé) ne doit pas figer la fenêtre : chaque signe est cherché une seule fois.
       « trouver » se souvient de ce qu'il a vu ; « paires » relie d'un coup chaque ouvrante à sa fermante. */
    var vus = {}, bas = null, liees = {};
    function trouver(m, k, ou) { var v = vus[m]; if (v && k >= v.de && (v.a < 0 || k <= v.a)) return v.a; var a = (ou || t).indexOf(m, k); vus[m] = { de: k, a: a }; return a; }
    function paires(o, f, coupe) {
      if (liees[o]) return liees[o]; var l = liees[o] = {}, pile = [];
      for (var x = 0; x < t.length; x++) { var c = t[x]; if (c === '\\') x++; else if (c === o) pile.push(x); else if (c === f) { if (pile.length) l[pile.pop()] = x; } else if (c === '\n' && (coupe === 1 || t[x + 1] === '\n')) pile = []; }
      return l;
    }
    function crochet(k) { var x = paires('[', ']', 2)[k]; return x === undefined ? -1 : x; }
    function adresse(k) { // « (url "titre") » ou « (<url>) » à partir de la parenthèse
      if (t[k] !== '(') return null; var n = 0, x; if (t[k + 1] === '<') { x = trouver('>', k); var y = x < 0 ? -1 : trouver(')', x); return y < 0 ? null : { url: t.slice(k + 2, x), fin: y + 1 }; }
      x = paires('(', ')', 1)[k]; if (x === undefined) return null;
      var u = t.slice(k + 1, x).trim().match(/^(\S*)(?:\s+["'(](.*)["')])?$/); if (!u) u = [0, t.slice(k + 1, x).trim()]; return { url: u[1], fin: x + 1 };
    }
    function fermeture(m, k) {
      for (var x = k; x < t.length; x++) {
        var c = t[x];
        if (c === '\\') { x++; continue; }
        if (c === '`') { var r = t.slice(x).match(/^`+/)[0], f = t.indexOf(r, x + r.length); if (f > 0) { x = f + r.length - 1; } else x += r.length - 1; continue; }
        if (c === '[' && t[x + 1] === '[') { var g = trouver(']]', x); if (g > 0) { x = g + 1; continue; } }
        if (t.substr(x, m.length) !== m) continue;
        if (m.length === 1 && t[x + 1] === m) { var d = x; while (t[d] === m) d++; if ((d - x) % 2 === 0) { x = d - 1; continue; } if (d - x > 2) x = d - 1; }
        else if (m.length === 2 && t[x + 2] === m[0] && m[0] !== '=' && m[0] !== '~') { while (t[x + 2] === m[0]) x++; }
        if (x === k || espace(t[x - 1])) { x += m.length - 1; continue; }
        if (m[0] === '_' && lettre(t[x + m.length])) { x += m.length - 1; continue; }
        return x;
      }
      return -1;
    }
    while (i < t.length) {
      var c = t[i], m, k, a, s = t[i + 1];
      if (c === '\\' && s && PONCT.test(s)) { poser({ type: 'echappe', texte: s, o: 1 }, 2); continue; }
      if (c === '\\' && s === '\n') { poser({ type: 'ligne' }, 2); continue; }
      if (c === '\n') { poser({ type: 'ligne' }, 1); continue; }
      if (c === '`') { m = t.slice(i).match(/^`+/)[0]; k = i + m.length; do { k = t.indexOf(m, k); if (k < 0 || t[k + m.length] !== '`' && t[k - 1] !== '`') break; while (t[k] === '`') k++; } while (k >= 0); if (k > 0) { a = t.slice(i + m.length, k); poser({ type: 'code', o: m.length, f: m.length, texte: /^ .*[^ ].* $/.test(a) ? a.slice(1, -1) : a }, k + m.length - i); } else i += m.length; continue; }
      if (c === '$') {
        if (s === '$') { k = trouver('$$', i + 2); if (k > i + 2) { poser({ type: 'maths', grand: true, o: 2, f: 2, texte: t.slice(i + 2, k) }, k + 2 - i); continue; } i += 2; continue; }
        if (!espace(s) && !sansFin.$) { for (k = i + 1; k < t.length; k++) { if (t[k] === '\\') k++; else if (t[k] === '$' && !espace(t[k - 1]) && !/\d/.test(t[k + 1] || '')) break; } if (k < t.length) { poser({ type: 'maths', o: 1, f: 1, texte: t.slice(i + 1, k) }, k + 1 - i); continue; } sansFin.$ = true; }
        i++; continue;
      }
      if (c === '%' && s === '%') { k = t.indexOf('%%', i + 2); poser({ type: 'commentaire' }, (k < 0 ? t.length : k + 2) - i); continue; }
      if (c === '!' && s === '[' && t[i + 2] === '[') { k = trouver(']]', i + 3); if (k > 0 && k - i < 2000 && t.slice(i, k).indexOf('\n') < 0) { a = t.slice(i + 3, k).split('|'); poser({ type: 'integre', cible: a[0].trim(), options: a.slice(1) }, k + 2 - i); continue; } }
      if (c === '[' && s === '[') { k = trouver(']]', i + 2); a = k > 0 && k - i < 2000 ? t.slice(i + 2, k) : ''; if (a.trim() && a.indexOf('\n') < 0) { var bar = a.indexOf('|'); poser({ type: 'lien', cible: (bar < 0 ? a : a.slice(0, bar)).trim(), texte: bar < 0 ? '' : a.slice(bar + 1), o: bar < 0 ? 2 : bar + 3, f: 2 }, k + 2 - i); continue; } }
      if (c === '!' && s === '[') { k = crochet(i + 1); a = k > 0 && adresse(k + 1); if (a) { poser({ type: 'image', url: a.url, alt: t.slice(i + 2, k) }, a.fin - i); continue; } }
      if (c === '[' && s === '^') { m = t.slice(i, i + 200).match(/^\[\^([^\]\s]+)\]/); if (m) { poser({ type: 'appel', nom: m[1] }, m[0].length); continue; } }
      if (c === '^' && s === '[') { k = crochet(i + 1); if (k > 0) { poser({ type: 'appel', contenu: t.slice(i + 2, k) }, k + 1 - i); continue; } }
      if (c === '[') { k = crochet(i); a = k > 0 && adresse(k + 1); if (a) { poser({ type: 'site', url: a.url, o: 1, f: a.fin - k, enfants: dedans(i + 1, k) }, a.fin - i); continue; } }
      if (c === '<') {
        if ((m = t.slice(i, i + 2100).match(/^<(https?:\/\/[^>\s]+)>/i))) { poser({ type: 'site', url: m[1], o: 1, f: 1, enfants: [{ type: 'texte', de: depart + i + 1, a: depart + i + 1 + m[1].length, texte: m[1] }] }, m[0].length); continue; }
        if ((m = t.slice(i, i + 20).match(/^<br\s*\/?>/i))) { poser({ type: 'ligne' }, m[0].length); continue; }
        if (t.substr(i, 4) === '<!--') { k = t.indexOf('-->', i); poser({ type: 'commentaire' }, (k < 0 ? t.length : k + 3) - i); continue; }
        // Quelques balises sans attribut, et rien d'autre : le reste du HTML reste du texte
        if ((m = t.slice(i, i + 12).match(/^<([a-z]+)>/i)) && Object.prototype.hasOwnProperty.call(BALISES, m[1].toLowerCase())) { bas = bas || t.toLowerCase(); k = trouver('</' + m[1].toLowerCase() + '>', i, bas); if (k > 0) { poser({ type: 'balise', balise: BALISES[m[1].toLowerCase()], o: m[0].length, f: m[0].length + 1, enfants: dedans(i + m[0].length, k) }, k + m[0].length + 1 - i); continue; } }
      }
      if (c === 'h' && !lettre(t[i - 1]) && (m = t.slice(i, i + 2000).match(/^https?:\/\/[^\s<>"'`\])]*(?:\([^\s<>()]*\)[^\s<>"'`\])]*)*/i)) && m[0].length > 8) { a = m[0].replace(/[.,;:!?*_~]+$/, ''); poser({ type: 'site', url: a, nu: true, enfants: [{ type: 'texte', de: depart + i, a: depart + i + a.length, texte: a }] }, a.length); continue; }
      if (c === '#' && espace(t[i - 1]) && (m = t.slice(i, i + 200).match(/^#([\p{L}\p{N}_\-\/]+)/u)) && /[^\d]/.test(m[1])) { poser({ type: 'etiquette', texte: m[0] }, m[0].length); continue; }
      // Emphase : le même signe ferme, sans espace collé à l'intérieur
      var pris = false;
      for (var q = 0; q < MARQUES.length; q++) {
        var M = MARQUES[q][0]; if (c !== M[0] || t.substr(i, M.length) !== M) continue;
        if (sansFin[M] || espace(t[i + M.length]) || (M[0] === '_' && lettre(t[i - 1]))) continue;
        k = fermeture(M, i + M.length); if (k < 0) { sansFin[M] = true; continue; }
        if (k === i + M.length) continue;
        poser({ type: MARQUES[q][1], o: M.length, f: M.length, enfants: dedans(i + M.length, k) }, k + M.length - i); pris = true; break;
      }
      if (pris) continue;
      if (c === '*' || c === '_' || c === '=' || c === '~') { while (t[i] === c) i++; continue; }
      i++;
    }
    texte(t.length);
    return res;
  }
  /* Le texte nu, sans aucun signe */
  function nu(t) { return (typeof t === 'string' ? jetons(t) : t).map(function (j) { return j.enfants ? nu(j.enfants) : j.type === 'lien' ? j.texte || j.cible : j.type === 'ligne' ? ' ' : j.type === 'commentaire' || j.type === 'integre' || j.type === 'appel' ? '' : j.texte || j.alt || ''; }).join(''); }

  /* =============== 3. Les couleurs du code =============== */
  var MOTS = {
    js: 'async await break case catch class const continue debugger default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield interface type enum implements private public readonly',
    py: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield match case self print',
    rs: 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while',
    c: 'auto bool break case catch char class const continue default delete do double else enum extern false final float for foreach goto if include int interface long namespace new null nullptr operator override package private protected public return short signed sizeof static string struct super switch template this throw throws true try typedef union unsigned using var virtual void volatile while func go defer chan map range import fun val when is in object',
    sql: 'select from where and or not in is null as on join left right inner outer full group by order having limit offset insert into values update set delete create table view index drop alter add primary key foreign references distinct union all case when then else end count sum avg min max like between exists',
    sh: 'if then else elif fi for in do done while until case esac function return export local echo cd exit set unset source sudo param foreach begin process',
    css: 'important media supports keyframes from to root var calc'
  };
  var ALIAS = { javascript: 'js', jsx: 'js', ts: 'js', typescript: 'js', tsx: 'js', json: 'js', python: 'py', rust: 'rs', java: 'c', cpp: 'c', 'c++': 'c', cs: 'c', csharp: 'c', 'c#': 'c', go: 'c', kotlin: 'c', swift: 'c', php: 'c', bash: 'sh', shell: 'sh', zsh: 'sh', powershell: 'sh', ps1: 'sh', scss: 'css', less: 'css', yml: 'yaml', toml: 'yaml', ini: 'yaml', xml: 'html', svg: 'html', vue: 'html', r: 'py', ruby: 'py', rb: 'py', lua: 'py' };
  var listes = {};
  function motsDe(g) { if (!listes[g]) { listes[g] = new Set((MOTS[g] || '').split(' ')); } return listes[g]; }
  function colorer(code, langue) {
    var g = ALIAS[langue] || langue, res = [], m, r; if (code.length > 60000) return res;
    if (g === 'html') { r = /(<!--[\s\S]*?-->)|(<\/?[\w:-]+|\/?>)|("[^"]*"|'[^']*')|\b([\w:-]+)(?==)/g; while ((m = r.exec(code))) res.push([m.index, r.lastIndex, m[1] ? 'c-com' : m[2] ? 'c-mot' : m[3] ? 'c-txt' : 'c-nom']); return res; }
    if (g === 'diff') { r = /^([+-]).*$/gm; while ((m = r.exec(code))) res.push([m.index, r.lastIndex, m[1] === '+' ? 'c-txt' : 'c-com']); return res; }
    if (g === 'yaml') { r = /(#.*$)|("(?:\\.|[^"\\\n])*"|'[^'\n]*')|^(\s*-?\s*[\w.\-]+)(?=\s*[:=])|^\s*(\[[^\]\n]*\])|\b(\d[\d_.]*|true|false|null)\b/gm; while ((m = r.exec(code))) res.push([m.index, r.lastIndex, m[1] ? 'c-com' : m[2] ? 'c-txt' : m[3] ? 'c-nom' : m[4] ? 'c-mot' : 'c-nb']); return res; }
    if (!Object.prototype.hasOwnProperty.call(MOTS, g)) return res;
    var mots = motsDe(g), com = g === 'py' || g === 'sh' ? '#.*$' : g === 'sql' ? '--.*$|\\/\\*[\\s\\S]*?\\*\\/' : g === 'css' ? '\\/\\*[\\s\\S]*?\\*\\/' : '\\/\\/.*$|\\/\\*[\\s\\S]*?\\*\\/';
    r = new RegExp('(' + com + ')|("""[\\s\\S]*?"""|"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'' + (g === 'js' ? '|`(?:\\\\.|[^`\\\\])*`' : '') + ')|\\b(\\d[\\w.]*)\\b|([\\p{L}_$][\\p{L}\\p{N}_$]*)(\\s*\\()?', 'gmu');
    while ((m = r.exec(code))) {
      if (m[1]) res.push([m.index, r.lastIndex, 'c-com']); else if (m[2]) res.push([m.index, r.lastIndex, 'c-txt']); else if (m[3]) res.push([m.index, r.lastIndex, 'c-nb']);
      else if (mots.has(g === 'sql' ? m[4].toLowerCase() : m[4])) res.push([m.index, m.index + m[4].length, 'c-mot']); else if (m[5]) res.push([m.index, m.index + m[4].length, 'c-nom']);
    }
    return res;
  }
  function codeColore(code, langue) {
    var el = h('code', {}), x = 0;
    colorer(code, langue).forEach(function (c) { if (c[0] < x) return; if (c[0] > x) el.appendChild(document.createTextNode(code.slice(x, c[0]))); el.appendChild(h('span', { class: c[2], text: code.slice(c[0], c[1]) })); x = c[1]; });
    if (x < code.length) el.appendChild(document.createTextNode(code.slice(x)));
    return el;
  }

  /* =============== 4. Les propriétés (l'en-tête YAML) =============== */
  function sansGuillemets(v) { v = v.trim(); if (v.length > 1 && v[0] === '"' && v[v.length - 1] === '"') return v.slice(1, -1).replace(/\\(["\\n])/g, function (x, c) { return c === 'n' ? '\n' : c; }); if (v.length > 1 && v[0] === '\'' && v[v.length - 1] === '\'') return v.slice(1, -1).replace(/''/g, '\''); return v.replace(/\s+#.*$/, ''); }
  function couper(v) { var l = [], x = '', q = '', n = 0; for (var i = 0; i < v.length; i++) { var c = v[i]; if (q) { x += c; if (c === q) q = ''; } else if (c === '"' || c === '\'') { q = c; x += c; } else if (c === '[') { n++; x += c; } else if (c === ']') { n--; x += c; } else if (c === ',' && !n) { l.push(x); x = ''; } else x += c; } if (x.trim() || l.length) l.push(x); return l.map(sansGuillemets).filter(function (y) { return y !== ''; }); }
  /* → [{ cle, valeur (texte, liste, vrai/faux), de, a (lignes de l'en-tête), brut: vrai si on ne sait pas le modifier }] */
  function lireProprietes(t) {
    var l = String(t).split('\n'), res = [];
    for (var i = 0; i < l.length; i++) {
      var m = l[i].match(/^("[^"]+"|'[^']+'|[^\s#:\-][^:]*?)\s*:(?:\s+(.*)|\s*)$/); if (!m) { if (l[i].trim() && l[i].trim()[0] !== '#') { var p = res[res.length - 1]; if (p) { p.brut = true; p.a = i + 1; } } continue; }
      var v = (m[2] || '').trim(), x = { cle: sansGuillemets(m[1]), de: i, a: i + 1, brut: false }, k = i + 1;
      if (!v) { var items = []; while (k < l.length && /^\s*-(\s|$)/.test(l[k])) { items.push(sansGuillemets(l[k].replace(/^\s*-\s*/, ''))); k++; } if (items.length) { x.valeur = items; x.a = k; i = k - 1; } else x.valeur = ''; }
      else if (/^\[(?!\[)[\s\S]*\]$/.test(v)) x.valeur = couper(v.slice(1, -1));
      else if (/^(true|false)$/.test(v)) x.valeur = v === 'true';
      else if (/^[|>&*{!]/.test(v)) { x.valeur = v; x.brut = true; }
      else x.valeur = sansGuillemets(v);
      res.push(x);
    }
    return res;
  }
  function enYaml(v) { v = String(v).replace(/\s*\n\s*/g, ' ').trim(); return v === '' ? '' : /^[\s\-?:,\[\]{}#&*!|>'"%@`]|:\s|\s#|:$|^(true|false|null|yes|no|~)$/i.test(v) ? '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"' : v; }
  /* Change, ajoute (valeur) ou enlève (null) une propriété ; tout le reste de l'en-tête garde sa forme exacte */
  function ecrirePropriete(entete, cle, valeur, nouvelleCle) {
    var l = entete === '' ? [] : String(entete).split('\n'), p = lireProprietes(entete).find(function (x) { return x.cle === cle; }), nom = enYaml(nouvelleCle || cle);
    var lignes = valeur === null ? [] : Array.isArray(valeur) ? [nom + ':'].concat(valeur.map(function (x) { return '  - ' + enYaml(x); })) : [(nom + ': ' + (typeof valeur === 'boolean' ? valeur : enYaml(valeur))).trim()];
    if (p) l.splice.apply(l, [p.de, p.a - p.de].concat(lignes)); else l = l.concat(lignes);
    return l.join('\n');
  }
  function valeurVue(v, ctx, cle) {
    if (/^(tags?|étiquettes?)$/i.test(cle)) return etiquette('#' + String(v).replace(/^#/, ''), ctx);
    var s = h('span', {}); enLigne(s, String(v), ctx); return s;
  }
  function proprietes(b, ctx) {
    var l = lireProprietes(b.texte), changer = typeof ctx.proprietes === 'function' ? ctx.proprietes : null, el = h('div', { class: 'r-props' });
    if (!l.length && !changer) return null;
    function ecrire(cle, v, neuve) { changer(ecrirePropriete(b.texte, cle, v, neuve)); }
    function champ(v, dit, fin) { var c = h('input', { type: 'text', value: v, 'aria-label': dit, class: 'r-prop-champ' }), sorti = false; function fini(garde) { if (sorti) return; sorti = true; fin(garde ? c.value : null); } c.addEventListener('keydown', function (ev) { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); fini(true); } if (ev.key === 'Escape') { ev.preventDefault(); fini(false); } }); c.addEventListener('blur', function () { fini(true); }); return c; }
    function remplacer(vieux, neuf) { vieux.replaceWith(neuf); neuf.focus(); if (neuf.select) neuf.select(); }
    l.forEach(function (p) {
      var zone = h('div', { class: 'r-prop-v' }), mod = changer && !p.brut;
      if (typeof p.valeur === 'boolean') zone.appendChild(h('input', { type: 'checkbox', class: 'r-case', checked: p.valeur, disabled: !mod, 'aria-label': p.cle, onchange: function (ev) { ecrire(p.cle, ev.target.checked); } }));
      else if (Array.isArray(p.valeur)) {
        p.valeur.forEach(function (v, i) { zone.appendChild(h('span', { class: 'r-puce' }, valeurVue(v, ctx, p.cle), mod ? h('button', { type: 'button', class: 'r-oter', 'aria-label': 'Enlever ' + v, text: '×', onclick: function () { ecrire(p.cle, p.valeur.filter(function (x, k) { return k !== i; })); } }) : null)); });
        if (mod) zone.appendChild(h('button', { type: 'button', class: 'r-plus', 'aria-label': 'Ajouter à ' + p.cle, text: '+', onclick: function (ev) { remplacer(ev.currentTarget, champ('', p.cle, function (v) { if (v && v.trim()) ecrire(p.cle, p.valeur.concat([v.trim()])); else ecrire(p.cle, p.valeur); })); } }));
      } else {
        var vue = h('span', { class: 'r-prop-t' + (p.valeur === '' ? ' vide' : ''), tabindex: mod ? '0' : null, role: mod ? 'button' : null, 'aria-label': mod ? 'Changer ' + p.cle : null }, p.valeur === '' ? 'Vide' : p.brut ? h('span', { text: b.texte.split('\n').slice(p.de, p.a).join('\n').replace(/^[^:]*:\s*/, ''), style: 'white-space:pre-wrap' }) : valeurVue(p.valeur, ctx, p.cle));
        if (mod) { var ouvrir = function (ev) { if (ev.target.closest('.lien')) return; remplacer(vue, champ(p.valeur, p.cle, function (v) { ecrire(p.cle, v == null ? p.valeur : v); })); }; vue.addEventListener('click', ouvrir); vue.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target === vue) { ev.preventDefault(); ouvrir(ev); } }); }
        zone.appendChild(vue);
      }
      el.appendChild(h('div', { class: 'r-prop' }, h('span', { class: 'r-prop-c', text: p.cle }), zone, changer ? h('button', { type: 'button', class: 'r-oter', 'aria-label': 'Enlever la propriété ' + p.cle, text: '×', onclick: function () { ecrire(p.cle, null); } }) : null));
    });
    if (changer) el.appendChild(h('button', { type: 'button', class: 'r-plus-prop', text: 'Ajouter une propriété', onclick: function (ev) { remplacer(ev.currentTarget, champ('', 'Nom de la propriété', function (v) { v = v && v.replace(/[:\n]/g, ' ').trim(); if (!v || l.some(function (p) { return p.cle === v; })) changer(b.texte); else ecrire(v, /^(tags|aliases|cssclasses)$/.test(v) ? [] : ''); })); } }));
    return el;
  }

  /* =============== 5. Les liens et les notes citées =============== */
  function decouper(cible) { var i = cible.indexOf('#'); return i < 0 ? { note: cible.trim(), titre: '' } : { note: cible.slice(0, i).trim(), titre: cible.slice(i) }; }
  function decoder(u) { try { return decodeURIComponent(u); } catch (e) { return u; } }
  function dossierDe(c) { var i = String(c || '').lastIndexOf('/'); return i < 0 ? '' : c.slice(0, i); }
  function suivre(dossier, rel) { var l = dossier ? dossier.split('/') : []; rel.split('/').forEach(function (m) { if (m === '..') l.pop(); else if (m && m !== '.') l.push(m); }); return l.join('/'); }
  /* La note visée : son chemin entier, son chemin depuis ici, sinon son nom (le chemin le plus court gagne, comme l'index) */
  var plan = { de: null };
  function planDesNotes() {
    if (plan.de === api.d.notes) return plan;
    plan = { de: api.d.notes, chemins: new Map(), titres: new Map() };
    api.d.notes.forEach(function (n) { var t = api.normal(n.titre), v = plan.titres.get(t); plan.chemins.set(api.normal(n.id.replace(/\.md$/i, '')), n); if (!v || n.id.length < v.id.length) plan.titres.set(t, n); });
    return plan;
  }
  function trouver(cible, chemin) {
    var x = cible.replace(/\\/g, '/').replace(/\.md$/i, ''), p = planDesNotes();
    if (!x) return api.d.notes.find(function (n) { return n.id === chemin; }) || null;
    return p.chemins.get(api.normal(x.replace(/^\//, ''))) || (/\//.test(x) && p.chemins.get(api.normal(suivre(dossierDe(chemin), x)))) || p.titres.get(api.normal(x)) || null;
  }
  function resoudre(cible, ctx) { return (ctx.resoudre || trouver)(cible, ctx.chemin); }
  function ouvrir(cible, ctx) {
    var d = decouper(cible), n = d.note ? resoudre(d.note, ctx) : ctx.chemin ? { id: ctx.chemin } : null;
    if (d.titre && (!d.note || (n && n.id === ctx.chemin)) && ctx.racine && viser(ctx.racine, d.titre)) return;
    if (ctx.ouvrir) ctx.ouvrir(n ? n.id : null, d.titre, d.note); else if (n) { J.noteVisee = d.titre; J.ouvrirNote(n.id); } else J.dire('Cette note n’existe pas encore.');
  }
  function boutonLien(cible, texte, ctx) {
    var d = decouper(cible), n = d.note ? resoudre(d.note, ctx) : true, vu = texte || (d.note ? cible.replace(/#\^?/g, ' > ') : d.titre.replace(/^#\^?/, ''));
    var b = h('button', { type: 'button', class: 'lien' + (n ? '' : ' absent'), 'data-lien': n && n.id ? n.id : '', 'data-titre': d.note || null, title: cible, onclick: function (ev) { ev.preventDefault(); ev.stopPropagation(); ouvrir(cible, ctx); } });
    if (texte) enLigne(b, texte, Object.assign({}, ctx, { sansLien: true })); else b.textContent = vu;
    return b;
  }
  /* Un site ne s'ouvre que dans le navigateur, et seulement en https */
  function boutonSite(url, enfants, ctx) {
    var bon = /^https:\/\//i.test(url), s = h(ctx.sansLien ? 'span' : 'button', ctx.sansLien ? {} : { type: 'button', class: 'lien site' + (bon ? '' : ' absent'), title: bon ? url : 'Lien pas sûr : ' + url, onclick: function (ev) {
      ev.preventDefault(); ev.stopPropagation(); if (!bon) { J.dire('Ce lien n’est pas en https : je ne l’ouvre pas.'); return; }
      window.Pont.appeler('ouvrir_site', { adresse: url }).then(function (r) { if (r && r.etat !== 'fait' && r.message) J.dire(r.message); }, function (e) { J.dire(String(e), 9000); });
    } });
    poserJetons(s, enfants, Object.assign({}, ctx, { sansLien: true })); return s;
  }
  function etiquette(t, ctx) { return ctx.sansLien ? h('span', { class: 'r-tag', text: t }) : h('button', { type: 'button', class: 'r-tag', text: t, onclick: function (ev) { ev.stopPropagation(); if (ctx.etiquette) ctx.etiquette(t); else if (J.cahier && J.cahier.chercher) J.cahier.chercher(t); } }); }

  /* =============== 6. Images et fichiers du coffre =============== */
  var images = new Map(), IMAGES_MAX = 80;
  function genre(o) { var d = new Uint8Array(o, 0, Math.min(16, o.byteLength)), t = String.fromCharCode.apply(null, d); return t.indexOf('PNG') === 1 ? 'image/png' : d[0] === 0xFF && d[1] === 0xD8 ? 'image/jpeg' : t.indexOf('GIF8') === 0 ? 'image/gif' : t.slice(8, 12) === 'WEBP' ? 'image/webp' : t.indexOf('BM') === 0 ? 'image/bmp' : t.slice(4, 12) === 'ftypavif' ? 'image/avif' : 'image/svg+xml'; }
  function image(cible, chemin) {
    var cle = (dossierDe(chemin)) + '\n' + cible, vue = images.get(cle);
    if (vue) { images.delete(cle); images.set(cle, vue); return vue; }
    var p = window.Pont.appeler('note_image', { cible: cible, depuis: chemin || '' }).then(function (o) { if (!(o instanceof ArrayBuffer)) o = new Uint8Array(o).buffer; return URL.createObjectURL(new Blob([o], { type: genre(o) })); });
    images.set(cle, p); p.catch(function () { images.delete(cle); });
    // Les plus anciennes sont rendues à la mémoire ; une image encore affichée est déjà dessinée
    if (images.size > IMAGES_MAX) { var k = images.keys().next().value, v = images.get(k); images.delete(k); v.then(function (u) { setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }, function () {}); }
    return p;
  }
  function oublierImages() { images.forEach(function (p) { p.then(function (u) { setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }, function () {}); }); images.clear(); }
  function pret(ctx) { if (ctx.quandPret) ctx.quandPret(); }
  function poserImage(cible, alt, tailles, ctx) {
    var t = (tailles || '').match(/^(\d{1,4})(?:x(\d{1,4}))?$/), el = h('span', { class: 'r-image attend' }), im = h('img', { alt: alt || cible, title: alt || null, loading: ctx.edition ? 'eager' : 'lazy', width: t ? t[1] : null, height: t && t[2] ? t[2] : null });
    im.addEventListener('load', function () { el.classList.remove('attend'); pret(ctx); });
    im.addEventListener('error', function () { rate('Image illisible'); });
    im.addEventListener('click', function (ev) { if (ctx.edition) return; ev.stopPropagation(); agrandir(im.src, alt || cible); });
    function rate(m) { el.className = 'r-image manque'; el.textContent = m + ' : ' + cible; pret(ctx); }
    el.appendChild(im);
    image(cible, ctx.chemin).then(function (u) { im.src = u; }, function (e) { rate(String(e).replace(/[ .:]+$/, '') || 'Image introuvable'); });
    return el;
  }
  function agrandir(src, nom) {
    var fond = h('div', { class: 'r-grand', role: 'dialog', 'aria-label': nom, tabindex: '-1', onclick: fermer }, h('img', { src: src, alt: nom }));
    function touche(ev) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fermer(); } }
    function fermer() { document.removeEventListener('keydown', touche, true); fond.remove(); }
    document.addEventListener('keydown', touche, true); document.body.appendChild(fond); fond.focus();
  }
  var IMAGE = /\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i, PIECES = { pdf: 'PDF', mp3: 'Son', wav: 'Son', m4a: 'Son', ogg: 'Son', flac: 'Son', mp4: 'Vidéo', webm: 'Vidéo', mov: 'Vidéo', mkv: 'Vidéo', canvas: 'Tableau Obsidian', base: 'Base Obsidian', docx: 'Word', pptx: 'PowerPoint', xlsx: 'Excel' };
  function piece(cible, ctx) {
    var ext = (cible.split('#')[0].match(/\.([a-z0-9]{2,6})$/i) || [])[1]; if (!ext) return null; ext = ext.toLowerCase(); if (!Object.prototype.hasOwnProperty.call(PIECES, ext)) return null;
    var nom = cible.split('#')[0]; return h('button', { type: 'button', class: 'r-piece', onclick: function (ev) { ev.stopPropagation(); window.Pont.appeler('note_piece_ouvrir', { cible: nom, depuis: ctx.chemin || '' }).then(function (r) { if (r && r.etat !== 'fait') J.dire(r.message); }, function (e) { J.dire(String(e), 9000); }); } }, h('b', { text: PIECES[ext] }), h('span', { text: nom.split('/').pop() }), h('em', { text: 'Ouvrir' }));
  }
  function integrer(cible, options, ctx) {
    var d = decouper(cible), p;
    if (IMAGE.test(d.note)) return poserImage(d.note, options.filter(function (x) { return !/^\d+(x\d+)?$/.test(x); })[0], options.filter(function (x) { return /^\d+(x\d+)?$/.test(x); })[0], ctx);
    if ((p = piece(cible, ctx))) return p;
    var n = d.note ? resoudre(d.note, ctx) : ctx.chemin ? { id: ctx.chemin, titre: '' } : null, profondeur = ctx.profondeur || 0, pile = ctx.pile || [ctx.chemin];
    if (!n || ctx.simple || ctx.sansLien) return boutonLien(cible, options[0] || '', ctx);
    var el = h('div', { class: 'r-integre' }), corps = h('div', { class: 'r-integre-corps' });
    el.appendChild(h('div', { class: 'r-integre-tete' }, boutonLien(cible, options[0] || (n.titre || '') + (d.titre ? (n.titre ? ' > ' : '') + d.titre.replace(/^#\^?/, '').replace(/#/g, ' > ') : ''), ctx)));
    // Une note qui s'intègre elle-même, ou trop d'emboîtements : un simple lien
    if (profondeur >= 3 || pile.indexOf(n.id + d.titre) >= 0 || (!d.titre && pile.indexOf(n.id) >= 0)) return boutonLien(cible, options[0] || '', ctx);
    el.appendChild(corps); corps.appendChild(h('p', { class: 'discret', text: 'Lecture en cours.' }));
    window.Pont.appeler('note_lire', { chemin: n.id }).then(function (x) {
      var t = d.titre ? section(x.texte, d.titre) : { texte: x.texte, ligne: 0 }; corps.textContent = '';
      if (!t) corps.appendChild(h('p', { class: 'discret', text: 'Ce passage n’existe plus.' }));
      else corps.appendChild(rendu(t.texte, { chemin: n.id, resoudre: ctx.resoudre, ouvrir: ctx.ouvrir, etiquette: ctx.etiquette, quandPret: ctx.quandPret, proprietes: false, decalage: t.ligne, profondeur: profondeur + 1, pile: pile.concat([n.id + d.titre]) }));
      pret(ctx);
    }, function (e) { corps.textContent = String(e); pret(ctx); });
    return el;
  }
  /* Un passage d'une note : sous un titre, ou le bloc marqué ^nom */
  function section(texte, vise) {
    var b = blocs(texte), l = enLignes(texte), m = vise.match(/^#?\^(.+)$/) || vise.match(/#\^(.+)$/), i, k;
    if (m) {
      var id = m[1].trim(); for (i = 0; i < b.length; i++) for (k = 0; k < b[i].lignes.length; k++) if (new RegExp('(^|\\s)\\^' + id.replace(/[^\w-]/g, '') + '\\s*$').test(b[i].lignes[k].t)) {
        var x = b[i], de = x.de, a = x.a;
        if (/^\s*\^[\w-]+\s*$/.test(x.lignes.map(function (y) { return y.t; }).join('')) && i) { de = b[i - 1].de; a = b[i - 1].a; } // l'identifiant est seul sous un tableau, une citation…
        else if (x.type === 'liste') { var r = retrait(x.lignes[k].t); de = x.lignes[k].n; for (a = k + 1; a < x.lignes.length && retrait(x.lignes[a].t) > r; a++); a = x.de + a; }
        return { texte: l.slice(de, a).map(function (y) { return y.t; }).join('\n'), ligne: de };
      }
      return null;
    }
    var suite = vise.split('#').filter(Boolean), rang = 0; // « #Partie#Sous-partie »
    for (i = 0; i < b.length; i++) if (b[i].type === 'titre' && memeTitre(b[i].texte, suite[rang])) { if (++rang < suite.length) continue; for (k = i + 1; k < b.length && !(b[k].type === 'titre' && b[k].niveau <= b[i].niveau); k++); var fin = k < b.length ? b[k].de : l.length; return { texte: l.slice(b[i].de, fin).map(function (y) { return y.t; }).join('\n'), ligne: b[i].de }; }
    return null;
  }
  function simple(t) { return api.normal(nu(String(t))).replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  function memeTitre(a, b) { return simple(a) === simple(b || ''); }
  function viser(el, vise) {
    var m = vise.match(/#?\^([\w-]+)$/), x = m ? el.querySelector('[data-bloc="' + m[1] + '"]') : Array.prototype.find.call(el.querySelectorAll('.r-titre'), function (t) { return memeTitre(t.getAttribute('data-titre'), vise.split('#').pop()); });
    if (!x) return false; x.scrollIntoView({ block: m ? 'center' : 'start' }); x.classList.add('r-vise'); setTimeout(function () { x.classList.remove('r-vise'); }, 1600); return true;
  }

  /* =============== 7. Formules et schémas, chargés au besoin =============== */
  var charges = {};
  function charger(f) { return charges[f] || (charges[f] = new Promise(function (ok, non) { var s = f.slice(-4) === '.css' ? h('link', { rel: 'stylesheet', href: f }) : h('script', { src: f }); s.onload = ok; s.onerror = function () { delete charges[f]; s.remove(); non('Fichier absent : ' + f); }; document.head.appendChild(s); })); }
  function formule(t, grand, ctx) {
    var el = h(grand ? 'div' : 'span', { class: 'r-maths' + (grand ? ' grand' : ''), text: t.trim() });
    function dessiner() { try { window.katex.render(t.trim(), el, { displayMode: !!grand, throwOnError: false, errorColor: 'var(--jaune)', trust: false, strict: 'ignore', maxSize: 20, maxExpand: 300 }); } catch (e) { el.textContent = t; el.classList.add('faute'); } }
    if (t.length > 5000) return el;
    if (window.katex) dessiner(); else Promise.all([charger('biblio/katex/katex.min.js'), charger('biblio/katex/katex.min.css')]).then(function () { dessiner(); pret(ctx); }, function () {});
    return el;
  }
  var schemas = new Map(), numero = 0, tour = Promise.resolve();
  function mermaid() {
    return charger('biblio/mermaid.min.js').then(function () {
      if (mermaid.pret) return window.mermaid; mermaid.pret = true;
      var T = window.TEINTE.hex, police = '"Segoe UI", system-ui, sans-serif'; // dans une image, seules les polices de Windows existent
      window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', htmlLabels: false, flowchart: { htmlLabels: false }, maxTextSize: 20000, maxEdges: 400, suppressErrorRendering: true, deterministicIds: false, fontFamily: police,
        secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'maxEdges', 'suppressErrorRendering', 'htmlLabels', 'themeCSS', 'themeVariables', 'fontFamily', 'altFontFamily', 'dompurifyConfig'],
        theme: 'base', themeVariables: { darkMode: true, background: '#071521', fontFamily: police, fontSize: '16px', primaryColor: '#0D2E45', primaryTextColor: '#EAF5FF', primaryBorderColor: T.bleu, lineColor: '#7FB4D6', secondaryColor: '#12304A', secondaryTextColor: '#EAF5FF', tertiaryColor: '#071F31', tertiaryTextColor: '#EAF5FF', textColor: '#EAF5FF', titleColor: '#EAF5FF', edgeLabelBackground: '#071521', noteBkgColor: '#0D2E45', noteTextColor: '#EAF5FF', noteBorderColor: T.orange, clusterBkg: '#071B2B', clusterBorder: '#25587A', activationBkgColor: '#12405F', pie1: T.bleu, pie2: T.orange, pie3: T.jaune, pie4: '#3FD6C6', pie5: '#1F78C8', pie6: '#A9C4DC', pieTitleTextColor: '#EAF5FF', pieSectionTextColor: '#010409', pieLegendTextColor: '#EAF5FF', git0: T.bleu, git1: T.orange, git2: T.jaune } });
      return window.mermaid;
    });
  }
  function enImage(svg) {
    var x = new DOMParser().parseFromString(svg, 'text/html').querySelector('svg'); if (!x) throw 'vide';
    var v = (x.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), w = v[2] || 600, H = v[3] || 300;
    x.setAttribute('width', w); x.setAttribute('height', H); x.style.maxWidth = '';
    return { src: URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(x)], { type: 'image/svg+xml' })), l: Math.ceil(w), h: Math.ceil(H) };
  }
  function schema(t, ctx) {
    var el = h('div', { class: 'r-schema attend' }, h('pre', {}, h('code', { text: t })));
    var p = schemas.get(t);
    if (!p) {
      p = tour.then(mermaid).then(function (M) { return M.render('r-schema-' + (++numero), t); }).then(function (r) { return enImage(r.svg); });
      tour = p.catch(function () { Array.prototype.forEach.call(document.querySelectorAll('[id^="dr-schema-"]'), function (x) { x.remove(); }); });
      schemas.set(t, p); if (schemas.size > 40) { var k = schemas.keys().next().value, v = schemas.get(k); schemas.delete(k); v.then(function (x) { setTimeout(function () { URL.revokeObjectURL(x.src); }, 60000); }, function () {}); }
    }
    p.then(function (x) { el.className = 'r-schema'; el.textContent = ''; var im = h('img', { src: x.src, width: x.l, height: x.h, alt: 'Schéma', onload: function () { pret(ctx); }, onclick: function (ev) { if (ctx.edition) return; ev.stopPropagation(); agrandir(x.src, 'Schéma'); } }); el.appendChild(im); }, function (e) {
      el.className = 'r-schema faute'; el.insertBefore(h('p', { class: 'message-attention', text: 'Ce schéma Mermaid a une erreur.' }), el.firstChild); el.title = String((e && e.message) || e).slice(0, 300); pret(ctx);
    });
    return el;
  }

  /* =============== 8. Fabriquer les éléments =============== */
  var NOMS = { gras: 'strong', italique: 'em', barre: 's', surligne: 'mark' };
  function poserJetons(el, l, ctx) {
    l.forEach(function (j) {
      switch (j.type) {
        case 'texte': case 'echappe': el.appendChild(document.createTextNode(j.texte)); break;
        case 'ligne': el.appendChild(document.createElement('br')); break;
        case 'code': el.appendChild(h('code', { class: 'r-code', text: j.texte })); break;
        case 'maths': el.appendChild(formule(j.texte, j.grand, ctx)); break;
        case 'lien': el.appendChild(ctx.sansLien ? h('span', { text: j.texte || j.cible }) : boutonLien(j.cible, j.texte, ctx)); break;
        case 'integre': el.appendChild(integrer(j.cible, j.options, ctx)); break;
        case 'image': imageDe(el, j, ctx); break;
        case 'site': lienDe(el, j, ctx); break;
        case 'etiquette': el.appendChild(etiquette(j.texte, ctx)); break;
        case 'appel': el.appendChild(appel(j, ctx)); break;
        case 'commentaire': break;
        default: var x = document.createElement(NOMS[j.type] || j.balise); poserJetons(x, j.enfants, ctx); el.appendChild(x);
      }
    });
    return el;
  }
  function imageDe(el, j, ctx) {
    var a = j.alt.match(/^(.*?)\|?\s*(\d+(?:x\d+)?)?$/), alt = a[2] && /\||^\d/.test(j.alt) ? a[1] : j.alt, t = alt === j.alt ? '' : a[2];
    // Une image d'un site n'est jamais chargée toute seule : elle dirait au site que tu lis cette page
    if (/^[a-z][a-z0-9+.-]*:/i.test(j.url)) el.appendChild(boutonSite(j.url, [{ type: 'texte', texte: 'Image en ligne' + (alt ? ' : ' + alt : '') }], ctx));
    else el.appendChild(piece(decoder(j.url), ctx) || poserImage(decoder(j.url), alt, t, ctx));
  }
  function lienDe(el, j, ctx) {
    var u = j.url;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u) || /^\/\//.test(u)) { el.appendChild(boutonSite(u, j.enfants, ctx)); return; }
    var c = decoder(u), p = !ctx.sansLien && !/\.md(#|$)/i.test(c) && piece(c, ctx);
    if (p) el.appendChild(p); else if (ctx.sansLien || !c) poserJetons(el, j.enfants, ctx); else el.appendChild(boutonLien(c, nu(j.enfants) || c, ctx));
  }
  function appel(j, ctx) {
    var bas = ctx.bas; if (!bas) return h('sup', { text: '[' + (j.nom || '*') + ']' });
    var x = j.nom ? bas.par[j.nom] : null; if (j.nom && !x) return h('span', { text: '[^' + j.nom + ']' });
    if (!x) x = { contenu: [{ t: j.contenu, n: 0 }] };
    if (!x.no) { bas.liste.push(x); x.no = bas.liste.length; }
    var b = h('button', { type: 'button', class: 'r-appel', 'aria-label': 'Note de bas de page ' + x.no, text: String(x.no), onclick: function (ev) { ev.stopPropagation(); if (x.el) { x.retour = b; x.el.scrollIntoView({ block: 'center' }); x.el.classList.add('r-vise'); setTimeout(function () { x.el.classList.remove('r-vise'); }, 1600); } } });
    x.retour = x.retour || b; return h('sup', {}, b);
  }
  function enLigne(el, t, ctx) { return poserJetons(el, jetons(t), ctx); }
  /* « … ^abc » à la fin d'un bloc : son identifiant, jamais affiché */
  function marqueDe(t) { var m = t.match(/^([\s\S]*?)(?:^|\s)\^([A-Za-z0-9-]+)\s*$/); return m ? { texte: m[1], id: m[2] } : { texte: t, id: null }; }

  /* Les encadrés d'Obsidian : famille → [nom, couleur, dessin] ; les autres noms sont ses alias */
  var ENCADRES = {
    note: ['Note', 'bleu', 'M4 20l1-4L16 5l3 3L8 19z'], abstract: ['Résumé', 'eau', 'M7 4h10v16H7zM10 9h4M10 13h4'], info: ['Info', 'bleu', 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 7.6v.2'], todo: ['À faire', 'bleu', 'M12 3a9 9 0 100 18 9 9 0 000-18zM8 12l3 3 5-6'],
    tip: ['Astuce', 'eau', 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9V16h7v-2.1A6 6 0 0012 3z'], success: ['Réussi', 'vert', 'M5 13l4 4L19 7'], question: ['Question', 'jaune', 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.2M12 16.8v.2'], warning: ['Attention', 'jaune', 'M12 4L2.8 20h18.4zM12 10v4M12 17v.2'],
    failure: ['Échec', 'orange', 'M6 6l12 12M18 6L6 18'], danger: ['Danger', 'orange', 'M13 3L5 14h6l-1 7 8-11h-6z'], bug: ['Bug', 'orange', 'M8 9a4 4 0 018 0v6a4 4 0 01-8 0zM4 9l4 2M20 9l-4 2M3 14h5M16 14h5M5 20l3-3M19 20l-3-3M9 5L7 3M15 5l2-2'], example: ['Exemple', 'bleu', 'M9 6h11M9 12h11M9 18h11M4.5 6v.1M4.5 12v.1M4.5 18v.1'], quote: ['Citation', 'gris', 'M5 16c3 0 4-2 4-5V7H4v5h4M14 16c3 0 4-2 4-5V7h-5v5h4']
  };
  var FAMILLES = { summary: 'abstract', tldr: 'abstract', hint: 'tip', important: 'tip', check: 'success', done: 'success', help: 'question', faq: 'question', caution: 'warning', attention: 'warning', fail: 'failure', missing: 'failure', error: 'danger', cite: 'quote' };
  function famille(g) { return Object.prototype.hasOwnProperty.call(ENCADRES, g) ? g : Object.prototype.hasOwnProperty.call(FAMILLES, g) ? FAMILLES[g] : 'note'; }
  function dessin(d) { var N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.appendChild(p); return s; }
  function encadre(b, ctx) {
    var f = famille(b.genre), x = ENCADRES[f], corps = h('div', { class: 'r-enc-corps' }), ouvert = b.pli !== '-';
    var nom = h('span', { class: 'r-enc-nom' }); if (b.titre.trim()) enLigne(nom, b.titre, ctx); else nom.textContent = f === 'note' && b.genre !== 'note' ? api.majuscule(b.genre) : x[0];
    var tete = b.pli ? h('button', { type: 'button', class: 'r-enc-tete', 'aria-expanded': String(ouvert), onclick: function (ev) { if (ev.target.closest('.lien')) return; ev.stopPropagation(); ouvert = !ouvert; tete.setAttribute('aria-expanded', String(ouvert)); corps.hidden = !ouvert; pret(ctx); } }) : h('div', { class: 'r-enc-tete' });
    tete.appendChild(dessin(x[2])); tete.appendChild(nom); if (b.pli) tete.appendChild(h('i', { class: 'r-fleche' }));
    var el = h('div', { class: 'r-enc ' + x[1], 'data-genre': b.genre }, tete);
    if (b.contenu.some(function (l) { return l.t.trim(); })) { elements(morceaux(b.contenu), plusProfond(ctx), corps); corps.hidden = !ouvert; el.appendChild(corps); }
    return el;
  }
  function plusProfond(ctx) { return Object.assign({}, ctx, { fond: (ctx.fond || 0) + 1 }); }
  function caseACocher(l, m, ctx) {
    var faite = m !== ' ', ligne = l.n + (ctx.decalage || 0), libre = ctx.cocher !== false && (ctx.cocher || ctx.chemin) && !ctx.simple;
    var c = h('input', { type: 'checkbox', class: 'r-case', checked: faite, disabled: !libre, 'data-signe': m, 'aria-label': faite ? 'Fait' : 'À faire' });
    c.addEventListener('click', function (ev) { ev.stopPropagation(); });
    c.addEventListener('change', function () {
      var li = c.closest('li'); if (li) li.classList.toggle('faite', c.checked);
      if (ctx.cocher) ctx.cocher(ligne, c.checked); else cocherDans(ctx.chemin, ligne, l.t, c.checked).catch(function (e) { c.checked = !c.checked; if (li) li.classList.toggle('faite', c.checked); J.dire(String(e), 9000); });
    });
    return c;
  }
  /* Coche la ligne d'un texte ; rend null si la case n'y est plus */
  function cocherTexte(texte, ligne, faite) { var l = String(texte).split('\n'); if (l[ligne] == null || !/^[\s>]*(?:[-*+]|\d+[.)])\s+\[.\]/.test(l[ligne])) return null; l[ligne] = l[ligne].replace(/\[.\]/, faite ? '[x]' : '[ ]'); return l.join('\n'); }
  function cocherDans(chemin, ligne, attendu, faite) {
    return window.Pont.appeler('note_lire', { chemin: chemin }).then(function (x) {
      var l = x.texte.split('\n')[ligne] || '', t = l.indexOf(attendu.trim()) >= 0 ? cocherTexte(x.texte, ligne, faite) : null; if (t == null) throw 'La note a changé : rouvre-la.';
      return window.Pont.appeler('note_enregistrer', { chemin: chemin, titre: '', branche: '', texte: t, avant: x.avant });
    }).then(function (r) { if (r.etat !== 'fait') throw r.message; });
  }
  function liste(b, ctx) {
    var l = b.lignes, items = [], base = retrait(l[0].t);
    l.forEach(function (x) { var m = x.t.match(PUCE), r = retrait(x.t); if (m && r <= base + 1) items.push({ m: m, l: x, suite: [] }); else items[items.length - 1].suite.push(x); });
    var num = /\d/.test(items[0].m[2]), el = h(num ? 'ol' : 'ul', { class: 'r-liste', start: num && parseInt(items[0].m[2], 10) !== 1 ? String(parseInt(items[0].m[2], 10)) : null });
    items.forEach(function (it) {
      var t = it.m[4] || '', c = t.match(/^\[(.)\](?:\s+([\s\S]*)|$)/), li = h('li', {}), q = marqueDe(c ? c[2] || '' : t);
      if (c) { li.className = 'r-tache' + (c[1] !== ' ' ? ' faite' : ''); li.appendChild(caseACocher(it.l, c[1], ctx)); el.classList.add('r-taches'); }
      if (q.id) li.setAttribute('data-bloc', q.id);
      var premier = it.suite.find(function (x) { return x.t.trim(); }), creux = premier ? Math.min(retrait(premier.t), base + 8) : 0;
      var suite = it.suite.map(function (x) { return { t: sansRetrait(x.t, creux), n: x.n }; }), k = 0;
      while (k < suite.length && !coupe(suite, k) ) k++; // la phrase continue à la ligne
      var texte = [q.texte].concat(suite.slice(0, k).map(function (x) { return x.t.trim(); })).join('\n');
      if (morceaux([{ t: q.texte, n: it.l.n }]).some(function (y) { return y.type !== 'paragraphe'; }) && !c && q.texte.trim()) elements(morceaux([{ t: q.texte, n: it.l.n }]), plusProfond(ctx), li); else li.appendChild(enLigne(h('span', { class: 'r-li' }), texte, ctx));
      if (suite.length > k) elements(morceaux(suite.slice(k)), plusProfond(ctx), li);
      el.appendChild(li);
    });
    return el;
  }
  function tableau(b, ctx) {
    var l = b.lignes.map(function (x) { return cellules(x.t); }), sens = l[1].map(function (c) { return /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : null; }), n = l[0].length;
    function rang(c, tag) { return h('tr', {}, l[0].map(function (x, i) { return i < n ? enLigne(h(tag, { style: sens[i] ? 'text-align:' + sens[i] : null }), c[i] || '', ctx) : null; })); }
    return h('div', { class: 'r-tableau' }, h('table', {}, h('thead', {}, rang(l[0], 'th')), h('tbody', {}, l.slice(2).map(function (c) { return rang(c, 'td'); }))));
  }
  function code(b, ctx) {
    if (b.langue === 'mermaid' && b.ferme !== false && !ctx.sansSchema) return schema(b.texte, ctx);
    var pre = h('pre', { class: 'r-bloc-code', tabindex: '0' }, codeColore(b.texte, b.langue));
    return h('div', { class: 'r-code-cadre' }, h('div', { class: 'r-code-tete' }, h('span', { text: b.langue }), h('button', { type: 'button', class: 'btn-lien', text: 'Copier', onclick: function (ev) { ev.stopPropagation(); var x = ev.currentTarget; J.copier(b.texte).then(function (ok) { x.textContent = ok ? 'Copié' : 'Copie impossible'; setTimeout(function () { x.textContent = 'Copier'; }, 1500); }); } })), pre);
  }
  function titreEl(b, ctx, el) {
    var q = marqueDe(b.texte), t = h('h' + b.niveau, { class: 'r-titre', 'data-titre': nu(q.texte), 'data-bloc': q.id }), cle = b.niveau + nu(q.texte);
    if (!ctx.simple && !ctx.edition && !ctx.fond) {
      var plis = plisDe(ctx.chemin || ''), f = h('button', { type: 'button', class: 'r-pli', 'aria-label': 'Replier ce titre', 'aria-expanded': String(!plis.has(cle)), onclick: function (ev) { ev.stopPropagation(); if (plis.has(cle)) plis.delete(cle); else plis.add(cle); f.setAttribute('aria-expanded', String(!plis.has(cle))); replier(el, ctx); pret(ctx); } }, h('i', { class: 'r-fleche' }));
      t.appendChild(f); t._cle = cle; t._niveau = b.niveau;
    }
    return enLigne(t, q.texte, ctx);
  }
  var pliees = new Map();
  function plisDe(c) { if (!pliees.has(c)) { pliees.set(c, new Set()); if (pliees.size > 200) pliees.delete(pliees.keys().next().value); } return pliees.get(c); }
  function replier(el, ctx) { var plis = plisDe(ctx.chemin || ''), sous = 0; Array.prototype.forEach.call(el.children, function (x) { if (x._niveau && (!sous || x._niveau <= sous)) { sous = 0; x.hidden = false; if (plis.has(x._cle)) sous = x._niveau; return; } x.hidden = !!sous; }); }
  /* Les éléments d'une suite de blocs */
  function elements(l, ctx, el) {
    var avant = null;
    if ((ctx.fond || 0) > FOND) { l.forEach(function (b) { el.appendChild(h('p', { text: b.lignes.map(function (x) { return x.t; }).join('\n'), style: 'white-space:pre-wrap' })); }); return el; }
    l.forEach(function (b) {
      var x = null, q;
      switch (b.type) {
        case 'proprietes': x = ctx.proprietes === false || ctx.simple ? null : proprietes(b, ctx); break;
        case 'titre': x = titreEl(b, ctx, el); break;
        case 'filet': x = h('hr', {}); break;
        case 'code': x = code(b, ctx); break;
        case 'maths': x = formule(b.texte, true, ctx); break;
        case 'citation': x = elements(morceaux(b.contenu), plusProfond(ctx), h('blockquote', {})); break;
        case 'encadre': x = encadre(b, ctx); break;
        case 'liste': x = liste(b, ctx); break;
        case 'tableau': x = tableau(b, ctx); break;
        case 'paragraphe':
          q = marqueDe(b.texte); if (q.id && !q.texte.trim()) { if (avant) avant.setAttribute('data-bloc', q.id); break; }
          x = enLigne(h('p', { 'data-bloc': q.id }), q.texte, ctx); if (!x.childNodes.length) { x = null; break; }
          if (x.querySelector('.r-integre, .r-maths.grand')) { var dv = h('div', { class: 'r-p', 'data-bloc': q.id }); while (x.firstChild) dv.appendChild(x.firstChild); x = dv; } // un bloc ne va pas dans un <p>
          break;
      }
      if (x) { x.setAttribute('data-ligne', b.de); el.appendChild(x); avant = x; }
    });
    return el;
  }
  function basDePage(l) { var par = Object.create(null); l.forEach(function (b) { if (b.type === 'bas' && !par[b.nom]) par[b.nom] = { contenu: b.contenu }; }); return { par: par, liste: [] }; }
  function rendu(texte, options) {
    texte = String(texte == null ? '' : texte); var l = blocs(texte), ctx = Object.assign({ profondeur: 0 }, options), el = h('div', { class: 'rendu' });
    ctx.racine = ctx.racine || el; ctx.bas = basDePage(l);
    elements(l, ctx, el); if (!ctx.simple) replier(el, ctx);
    if (ctx.bas.liste.length) {
      var ol = h('ol', { class: 'r-bas' });
      for (var i = 0; i < ctx.bas.liste.length && i < 500; i++) (function (x) { x.el = h('li', {}); elements(morceaux(x.contenu), plusProfond(ctx), x.el); x.el.appendChild(h('button', { type: 'button', class: 'btn-lien', 'aria-label': 'Revenir au texte', text: '↩', onclick: function (ev) { ev.stopPropagation(); x.retour.scrollIntoView({ block: 'center' }); } })); ol.appendChild(x.el); })(ctx.bas.liste[i]);
      el.appendChild(ol);
    }
    return el;
  }
  J.rendu = Object.assign(rendu, { blocs: blocs, jetons: jetons, nu: nu, colorer: colorer, section: section, viser: viser, image: image, oublierImages: oublierImages, trouver: trouver, lireProprietes: lireProprietes, ecrirePropriete: ecrirePropriete, cocherTexte: cocherTexte, elements: elements, basDePage: basDePage, marqueDe: marqueDe, decouper: decouper, PUCE: PUCE, estImage: function (c) { return IMAGE.test(decouper(c).note); }, charger: charger, enLigne: enLigne, caseACocher: caseACocher, boutonLien: boutonLien, retrait: retrait });
})();
