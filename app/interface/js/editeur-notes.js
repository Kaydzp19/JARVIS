/* =====================================================================
   JARVIS · L'aperçu en direct : on écrit une note et elle se montre en même temps, comme dans Obsidian
   ---------------------------------------------------------------------
   Le texte affiché EST le fichier : les signes Markdown sont seulement cachés, sauf là où est le curseur.
   Un tableau, un encadré, une formule, un schéma, une image se montrent finis (js/rendu.js) ; y entrer rend leur texte.
   L'éditeur est CodeMirror 6 (licence MIT, biblio/codemirror.js), chargé à la première note ouverte.

     J.editeur.charger()        → promesse, une fois
     J.editeur.creer(options)   → { dom, texte(), poser(texte venu d'ailleurs), mode('direct' | 'source'), inserer(texte), focus(), ici(), detruire() }
       texte, chemin, mode, id, dit (son nom pour un lecteur d'écran)
       change       fonction() : Kayd a écrit ; texte() donne le tout
       ouvrir       fonction(id ou null, titre visé, cible)
       citer        fonction(début) → [{ texte, detail, mettre }] pour « [[ »
       coller       fonction(fichier image) → promesse du lien à écrire
       sortir       fonction() : Échap
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, R = J.rendu, C = null;
  var hauteurs = new Map(), lus = new Map(), couleurs = new Map(); // ce qui ne change pas d'une frappe à l'autre
  function garder(m, k, faire, max) { var v = m.get(k); if (v === undefined) { v = faire(); m.set(k, v); if (m.size > max) m.delete(m.keys().next().value); } return v; }
  function jetons(t) { return garder(lus, t, function () { return R.jetons(t); }, 1500); }
  function colorer(t, l) { return garder(couleurs, l + '\n' + t, function () { return R.colorer(t, l); }, 60); }

  function preparer() {
    if (C) return; C = window.CodeMirror6;
    J.editeur._ = outils();
  }
  function outils() {
    var foyer = C.StateEffect.define(), gel = C.StateEffect.define(), mode = C.StateEffect.define(), refaire = C.StateEffect.define(), dehors = C.Annotation.define(), D = C.Decoration;

    var NOTES = C.Facet.define({ combine: function (l) { return l[0]; } });
    function reglages(vue) { return vue.state.facet(NOTES); }

    /* ---------- Un morceau montré fini ---------- */
    class Morceau extends C.WidgetType {
      constructor(texte, b, tour, enLigne) { super(); this.t = texte; this.b = b; this.tour = tour; this.enLigne = !!enLigne; }
      eq(x) { return x.t === this.t && x.tour === this.tour && x.enLigne === this.enLigne; }
      get estimatedHeight() { return this.enLigne ? -1 : hauteurs.get(this.t) || Math.max(40, this.t.split('\n').length * 32); }
      ignoreEvent() { return true; }
      toDOM(vue) {
        var moi = this, el = h(this.enLigne ? 'span' : 'div', { class: 'rendu cm-morceau' + (this.enLigne ? ' enligne' : '') }), o = reglages(vue);
        function debut() { return vue.state.doc.lineAt(vue.posAtDOM(el)); }
        var ctx = { chemin: o.chemin, edition: true, profondeur: 0, ouvrir: o.ouvrir, racine: el, quandPret: function () { vue.requestMeasure(); mesurer(); },
          cocher: function (n, faite) { cocher(vue, debut().number + n - moi.b.de, faite); },
          proprietes: function (entete) {
            var l = debut(), fin = vue.state.doc.line(Math.min(vue.state.doc.lines, l.number + moi.b.a - moi.b.de - 1)), t = entete === '' ? '' : '---\n' + entete + '\n---';
            if (t === moi.t) { vue.dispatch({ effects: refaire.of(1) }); return; }
            vue.dispatch({ changes: { from: l.from, to: t ? fin.to : Math.min(vue.state.doc.length, fin.to + 1), insert: t }, userEvent: 'input' });
          } };
        function mesurer() { if (!moi.enLigne && el.offsetHeight) { hauteurs.set(moi.t, el.offsetHeight); if (hauteurs.size > 3000) hauteurs.delete(hauteurs.keys().next().value); } }
        if (this.enLigne) R.enLigne(el, this.t, ctx); else R.elements([this.b], ctx, el);
        el.addEventListener('mousedown', function (ev) {
          if (ev.button || ev.target.closest('button, input, select, textarea, [role=button]')) return;
          ev.preventDefault(); if (moi.b && moi.b.type === 'proprietes') return;
          var pos = vue.posAtDOM(el); if (!moi.enLigne) { var l = debut().number + rang(ev.target), d = vue.state.doc; pos = d.line(Math.min(d.lines, l)).to; }
          vue.focus(); vue.dispatch({ selection: { anchor: pos }, userEvent: 'select' });
        });
        // La ligne du texte sous la souris
        function rang(x) {
          var tr = x.closest('tr'); if (tr && moi.b.type === 'tableau') return tr.closest('thead') ? 0 : tr.rowIndex + 1;
          var y = x.closest('[data-ligne]'), n = y && el.contains(y) ? Number(y.getAttribute('data-ligne')) - moi.b.de : 0;
          return n || (/^(maths|code)$/.test(moi.b.type) && moi.b.a - moi.b.de > 2 ? 1 : 0);
        }
        requestAnimationFrame(mesurer); return el;
      }
    }
    class Signe extends C.WidgetType {
      constructor(genre, x) { super(); this.g = genre; this.x = x; }
      eq(y) { return y.g === this.g && y.x === this.x; }
      ignoreEvent() { return this.g === 'case'; }
      toDOM(vue) {
        if (this.g === 'puce') return h('span', { class: 'cm-puce', text: this.x });
        if (this.g === 'filet') return h('span', { class: 'cm-filet' });
        var c = h('input', { type: 'checkbox', class: 'r-case', checked: this.x !== ' ', 'data-signe': this.x, 'aria-label': this.x !== ' ' ? 'Fait' : 'À faire' });
        c.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
        c.addEventListener('click', function (ev) { ev.preventDefault(); cocher(vue, vue.state.doc.lineAt(vue.posAtDOM(c)).number); });
        return h('span', { class: 'cm-puce tache' }, c);
      }
    }
    function cocher(vue, n, faite) {
      if (n > vue.state.doc.lines) return; var l = vue.state.doc.line(n), m = l.text.match(/^([\s>]*(?:[-*+]|\d+[.)])\s+\[)(.)\]/); if (!m) return;
      vue.dispatch({ changes: { from: l.from + m[1].length, to: l.from + m[1].length + 1, insert: (faite == null ? m[2] === ' ' : faite) ? 'x' : ' ' }, userEvent: 'input' });
    }

    /* ---------- Les blocs montrés finis ---------- */
    var depart = C.Facet.define({ combine: function (l) { return l[0] || 'direct'; } });
    function touche(s, f, a, b) { return f && s.selection.ranges.some(function (r) { return r.from <= b && r.to >= a; }); }
    function seule(b) { return b.type === 'paragraphe' && /^\s*!\[/.test(b.texte) && jetons(b.texte).every(function (j) { return j.type === 'integre' || j.type === 'image' || j.type === 'ligne' || (j.type === 'texte' && !j.texte.trim()); }); }
    function fini(b) { return /^(tableau|encadre|maths|proprietes)$/.test(b.type) || (b.type === 'code' && b.langue === 'mermaid' && b.ferme !== false) || seule(b); }
    function bornes(doc, b) { return [doc.line(b.de + 1).from, doc.line(Math.min(doc.lines, b.a)).to]; }
    function poser(s, v) {
      var l = [], caches = new Set(), cle = '';
      if (v.mode === 'direct') v.blocs.forEach(function (b) {
        if (!fini(b)) return;
        var x = bornes(s.doc, b), t = s.doc.sliceString(x[0], x[1]);
        if (b.type !== 'proprietes' && touche(s, v.foyer, x[0], x[1])) { cle += b.de + ','; if (seule(b)) l.push(D.widget({ widget: new Morceau(t, b, v.tour), block: true, side: 1 }).range(x[1])); return; }
        caches.add(b); l.push(D.replace({ widget: new Morceau(t, b, v.tour), block: true }).range(x[0], x[1]));
      });
      v.caches = caches; v.cle = cle; v.deco = D.set(l, true); return v;
    }
    function touches(s, v) { var c = ''; if (v.mode === 'direct') v.blocs.forEach(function (b) { if (b.type !== 'proprietes' && fini(b)) { var x = bornes(s.doc, b); if (touche(s, v.foyer, x[0], x[1])) c += b.de + ','; } }); return c; }
    var etat = C.StateField.define({
      create: function (s) { return poser(s, { mode: s.facet(depart), foyer: false, gel: false, tour: 0, blocs: R.blocs(s.doc.toString()) }); },
      update: function (v, tr) {
        var n = null; function neuf() { return n || (n = Object.assign({}, v)); }
        tr.effects.forEach(function (e) { if (e.is(foyer) && e.value !== v.foyer) neuf().foyer = e.value; if (e.is(gel) && e.value !== v.gel) neuf().gel = e.value; if (e.is(mode)) neuf().mode = e.value; if (e.is(refaire)) neuf().tour = v.tour + 1; });
        if (tr.docChanged) neuf().blocs = R.blocs(tr.newDoc.toString());
        var x = n || v; if (x.gel && !tr.docChanged) return x; // souris enfoncée : rien ne bouge sous le doigt
        if (tr.docChanged || (n && (n.mode !== v.mode || n.tour !== v.tour)) || ((tr.selection || n) && touches(tr.state, x) !== x.cle)) return poser(tr.state, neuf());
        return x;
      },
      provide: function (f) { return C.EditorView.decorations.from(f, function (v) { return v.deco; }); }
    });

    /* ---------- Dans les lignes à l'écran ---------- */
    function habiller(vue) {
      var s = vue.state, v = s.field(etat), doc = s.doc, l = [], direct = v.mode === 'direct', RIEN = D.replace({});
      function cache(a, b) { if (direct && b > a) l.push(RIEN.range(a, b)); }
      function marque(c, a, b, at) { if (b > a) l.push(D.mark({ class: c, attributes: at }).range(a, b)); }
      function ligne(c, n, style) { l.push(D.line({ class: c, attributes: style ? { style: style } : null }).range(doc.line(n).from)); }
      function dedans(js, d) {
        js.forEach(function (j) {
          var a = d + j.de, b = d + j.a, vu = !direct || touche(s, v.foyer, a, b), t;
          function signes(classe, at) { var x = a + (j.o || 0), y = b - (j.f || 0); if (vu) { marque('cm-signe', a, x); marque('cm-signe', y, b); } else { cache(a, x); cache(y, b); } marque(classe, x, y, at); }
          function fait() { t = doc.sliceString(a, b); if (vu || t.indexOf('\n') >= 0) { marque('cm-signe', a, b); return; } l.push(D.replace({ widget: new Morceau(t, null, v.tour, true) }).range(a, b)); }
          switch (j.type) {
            case 'gras': case 'italique': case 'barre': case 'surligne': signes('cm-' + j.type); dedans(j.enfants, d); break;
            case 'balise': signes('cm-b-' + j.balise); dedans(j.enfants, d); break;
            case 'code': signes('cm-code'); break;
            case 'lien': signes('cm-lien' + (existe(vue, j.cible) ? '' : ' absent'), vu ? null : { 'data-cible': j.cible, title: j.cible }); break;
            case 'site': signes('cm-lien site', vu ? null : { 'data-site': j.url, title: j.url }); dedans(j.enfants, d); break;
            case 'echappe': if (!vu) cache(a, a + 1); else marque('cm-signe', a, a + 1); break;
            case 'etiquette': marque('cm-tag', a, b, { 'data-tag': j.texte }); break;
            case 'commentaire': marque('cm-signe', a, b); break;
            case 'appel': marque('cm-appel', a, b); break;
            case 'maths': case 'integre': case 'image': fait(); break;
          }
        });
      }
      function texte(a, b) { if (b > a) dedans(jetons(doc.sliceString(a, b)), a); }
      function bloc(b, haut, bas) {
        var x = bornes(doc, b), n, L, m, t;
        function lignes(f) { for (var k = Math.max(b.de + 1, haut); k <= Math.min(b.a, bas); k++) f(doc.line(k), k); }
        switch (b.type) {
          case 'titre':
            lignes(function (y, k) { ligne('cm-titre cm-h' + b.niveau, k); }); L = doc.line(b.de + 1); m = L.text.match(/^#{1,6}[ \t]*/); n = m ? m[0].length : 0;
            if (!direct || touche(s, v.foyer, L.from, L.to)) marque('cm-signe', L.from, L.from + n); else cache(L.from, L.from + n); texte(L.from + n, L.to); break;
          case 'filet': if (direct && !touche(s, v.foyer, x[0], x[1])) l.push(D.replace({ widget: new Signe('filet') }).range(x[0], x[1])); break;
          case 'code':
            lignes(function (y, k) { var bord = !b.creuse && (k === b.de + 1 || (b.ferme && k === b.a)); ligne('cm-lcode' + (k === b.de + 1 ? ' haut' : '') + (k === b.a ? ' bas' : ''), k); if (bord) { if (direct && !touche(s, v.foyer, x[0], x[1])) cache(y.from, y.to); else marque('cm-signe', y.from, y.to); } });
            if (!b.creuse && b.langue && b.a - b.de > 1) { var d = doc.line(b.de + 2).from; t = doc.sliceString(d, b.ferme ? doc.line(b.a).from : x[1]); colorer(t, b.langue).forEach(function (c) { if (d + c[1] >= doc.line(haut).from && d + c[0] <= doc.line(bas).to) marque(c[2], d + c[0], d + c[1]); }); }
            break;
          case 'citation': case 'encadre':
            lignes(function (y, k) { ligne('cm-citation', k); var q = y.text.match(/^ {0,3}(?:> ?)*/)[0].length; if (b.type === 'encadre' || !direct || touche(s, v.foyer, y.from, y.to)) marque('cm-signe', y.from, y.from + q); else cache(y.from, y.from + q); texte(y.from + q, y.to); }); break;
          case 'liste':
            var piles = [];
            for (var k = b.de + 1; k <= b.a && k <= bas; k++) {
              L = doc.line(k); m = L.text.match(R.PUCE); var r = R.retrait(L.text); if (!L.text.trim()) continue;
              if (m) { while (piles.length && piles[piles.length - 1] >= r) piles.pop(); piles.push(r); } if (k < haut) continue;
              var creux = L.text.length - L.text.trimStart().length, style = 'padding-left:' + piles.length * 1.6 + 'em' + (m ? ';text-indent:-1.6em' : ''), p = L.from + creux; ligne('cm-liste', k, style);
              if (creux) { if (direct && !(v.foyer && s.selection.main.empty && s.selection.main.head >= L.from && s.selection.main.head < p)) cache(L.from, p); }
              if (!m) { texte(p, L.to); continue; }
              var c = (m[4] || '').match(/^\[(.)\](?=\s|$)/), fin = p + m[2].length + (m[3] || '').length, sur = v.foyer && s.selection.main.head >= p && s.selection.main.head < fin + (c ? 3 : 0);
              if (c && direct && !sur) { l.push(D.replace({ widget: new Signe('case', c[1]) }).range(p, Math.min(L.to, fin + 3 + (L.text[fin - L.from + 3] ? 1 : 0)))); if (c[1] !== ' ') marque('cm-faite', Math.min(L.to, fin + 4), L.to); }
              else if (direct && !sur && m[3]) l.push(D.replace({ widget: new Signe('puce', /\d/.test(m[2]) ? m[2] : '•') }).range(p, fin)); else marque('cm-signe', p, fin + (c ? 3 : 0));
              texte(fin + (c ? 3 : 0), L.to);
            }
            break;
          case 'paragraphe': texte(x[0], x[1]); break;
          case 'bas': lignes(function (y, k) { ligne('cm-bas', k); var q = (y.text.match(/^\[\^[^\]\s]+\]:\s*/) || [''])[0].length; marque('cm-appel', y.from, y.from + q); texte(y.from + q, y.to); }); break;
          case 'commentaire': lignes(function (y) { marque('cm-signe', y.from, y.to); }); break;
          default: lignes(function (y, k) { ligne(b.type === 'proprietes' ? 'cm-gris' : 'cm-lcode seul', k); });
        }
      }
      vue.visibleRanges.forEach(function (z) {
        var haut = doc.lineAt(z.from).number, bas = doc.lineAt(z.to).number, g = 0, d = v.blocs.length;
        while (g < d) { var i = (g + d) >> 1; if (v.blocs[i].a < haut) g = i + 1; else d = i; }
        for (; g < v.blocs.length && v.blocs[g].de < bas; g++) if (!v.caches.has(v.blocs[g])) bloc(v.blocs[g], haut, bas);
      });
      return D.set(l, true);
    }
    function existe(vue, cible) { var i = cible.indexOf('#'), n = (i < 0 ? cible : cible.slice(0, i)).trim(); return !n || !!R.trouver(n, reglages(vue).chemin); }
    var lignes = C.ViewPlugin.fromClass(class {
      constructor(vue) { this.decorations = habiller(vue); }
      update(u) { var v = u.state.field(etat), avant = u.startState.field(etat); if (u.docChanged || ((u.viewportChanged || u.selectionSet || v !== avant) && !v.gel)) this.decorations = habiller(u.view); }
    }, { decorations: function (x) { return x.decorations; } });

    /* ---------- Le clavier ---------- */
    function suiteDeListe(vue) {
      var s = vue.state, r = s.selection.main; if (!r.empty) return false;
      var l = s.doc.lineAt(r.head), m = l.text.match(/^(\s*(?:> ?)*\s*)([-*+]|\d{1,9}[.)])([ \t]+)(\[.\][ \t]+)?/) || l.text.match(/^( {0,3}(?:> ?)+)()()()/); if (!m || r.head < l.from + m[0].length) return false;
      if (dansDuCode(s, r.head)) return false;
      if (l.text.length === m[0].length) { vue.dispatch({ changes: { from: l.from, to: l.to }, userEvent: 'delete' }); return true; } // une puce vide : la liste est finie
      var num = m[2] && parseInt(m[2], 10), suite = '\n' + m[1] + (num >= 0 && /\d/.test(m[2]) ? num + 1 + m[2].slice(-1) : m[2] || '') + (m[3] || '') + (m[4] ? '[ ] ' : '');
      vue.dispatch({ changes: { from: r.head, insert: suite }, selection: { anchor: r.head + suite.length }, scrollIntoView: true, userEvent: 'input' }); return true;
    }
    function dansDuCode(s, p) { var n = s.doc.lineAt(p).number - 1; return s.field(etat).blocs.some(function (b) { return b.type === 'code' && b.de <= n && n < b.a; }); }
    function entourer(m) {
      return function (vue) {
        var s = vue.state; vue.dispatch(s.changeByRange(function (r) {
          var k = m.length, a = s.sliceDoc(r.from - k, r.from) === m && s.sliceDoc(r.to, r.to + k) === m;
          return a ? { changes: [{ from: r.from - k, to: r.from }, { from: r.to, to: r.to + k }], range: C.EditorSelection.range(r.from - k, r.to - k) } : { changes: [{ from: r.from, insert: m }, { from: r.to, insert: m }], range: C.EditorSelection.range(r.from + k, r.to + k) };
        }), { userEvent: 'input' }); return true;
      };
    }
    function retrait(sens) { return function (vue) { var l = vue.state.doc.lineAt(vue.state.selection.main.head); if (R.PUCE.test(l.text) || !vue.state.selection.main.empty) return (sens > 0 ? C.indentMore : C.indentLess)(vue); if (sens > 0) { vue.dispatch(vue.state.replaceSelection('\t'), { userEvent: 'input' }); return true; } return C.indentLess(vue); }; }
    /* Les flèches entrent dans un tableau ou un encadré au lieu de sauter par-dessus */
    function fleche(sens) {
      return function (vue) {
        var s = vue.state, r = s.selection.main, v = s.field(etat); if (!r.empty || v.mode !== 'direct') return false;
        var l = s.doc.lineAt(r.head), n = l.number + sens; if (n < 1 || n > s.doc.lines) return false;
        var b = v.blocs.find(function (x) { return v.caches.has(x) && x.de < n && n <= x.a; }); if (!b || b.type === 'proprietes') return false;
        var ou = vue.moveVertically(r, sens > 0).head; if (ou >= l.from && ou <= l.to && ou !== r.head) return false; // encore des lignes à l'écran dans ce paragraphe
        vue.dispatch({ selection: { anchor: sens > 0 ? s.doc.line(b.de + 1).from : s.doc.line(b.a).from }, scrollIntoView: true, userEvent: 'select' }); return true;
      };
    }

    /* ---------- « [[ » propose les notes ---------- */
    function citer(c) {
      var m = c.matchBefore(/\[\[[^\[\]|\n]*/); if (!m) return null; var vue = c.view; if (!vue || !reglages(vue).citer) return null;
      return Promise.resolve(reglages(vue).citer(m.text.slice(2))).then(function (l) {
        return { from: m.from + 2, filter: false, options: l.map(function (x) { return { label: x.texte, detail: x.detail, apply: function (v, o, a, b) { var t = x.mettre + (v.state.sliceDoc(b, b + 2) === ']]' ? '' : ']]'); v.dispatch({ changes: { from: a, to: b, insert: t }, selection: { anchor: a + x.mettre.length + 2 }, userEvent: 'input.complete' }); } }; }) };
      });
    }

    var phrases = { /* langue:non */'Find'/* langue:oui */: 'Chercher', /* langue:non */'Replace'/* langue:oui */: 'Remplacer', /* langue:non */'next'/* langue:oui */: 'suivant', /* langue:non */'previous'/* langue:oui */: 'précédent', /* langue:non */'all'/* langue:oui */: 'tous', /* langue:non */'match case'/* langue:oui */: 'majuscules', /* langue:non */'by word'/* langue:oui */: 'mot entier', /* langue:non */'regexp'/* langue:oui */: 'motif', /* langue:non */'replace'/* langue:oui */: 'remplacer', /* langue:non */'replace all'/* langue:oui */: 'tout remplacer', /* langue:non */'close'/* langue:oui */: 'Fermer' };
    function ouvrirLien(vue, x) {
      var o = reglages(vue), ctx = { chemin: o.chemin, ouvrir: o.ouvrir }, s = x.getAttribute('data-site'), t = x.getAttribute('data-tag');
      if (t) { if (J.cahier && J.cahier.chercher) J.cahier.chercher(t); return true; }
      if (s) { var z = R.enLigne(h('span', {}), '[x](<' + s + '>)', ctx).querySelector('button'); if (z) z.click(); return true; }
      R.boutonLien(x.getAttribute('data-cible'), '', ctx).click(); return true;
    }
    /* On n'écrit jamais collé au bas de la page */
    var DEGAGE = { read: function (v) { var c = v.coordsAtPos(v.state.selection.main.head), p = v.dom.parentElement; while (p && !/auto|scroll/.test(getComputedStyle(p).overflowY)) p = p.parentElement; return c && p ? [p, c.bottom + 90 - p.getBoundingClientRect().bottom] : null; }, write: function (x) { if (x && x[1] > 0) x[0].scrollTop += x[1]; } };
    function creer(o) {
      var vue, sep = /\r\n/.test(o.texte || '') ? '\r\n' : '\n';
      var ext = [NOTES.of(o), depart.of(o.mode || 'direct'), etat, lignes, C.history(), C.EditorView.lineWrapping, C.EditorState.allowMultipleSelections.of(false), C.closeBrackets(), C.EditorState.languageData.of(function () { return [{ closeBrackets: { brackets: ['(', '[', '{'] } }]; }), C.EditorState.tabSize.of(4),
        C.autocompletion({ override: [citer], icons: false, maxRenderedOptions: 8 }), C.search({ top: true }), C.tooltips({ parent: document.body }), C.EditorState.phrases.of(phrases), C.placeholder('Écris ici. [[ pour citer une note.'),
        C.EditorView.contentAttributes.of({ id: o.id || null, 'aria-label': o.dit || 'Texte de la note', spellcheck: 'false' }),
        C.EditorView.focusChangeEffect.of(function (s, oui) { return foyer.of(oui); }),
        C.keymap.of([{ key: 'Enter', run: suiteDeListe }, { key: 'ArrowDown', run: fleche(1) }, { key: 'ArrowUp', run: fleche(-1) }, { key: 'Mod-b', run: entourer('**') }, { key: 'Mod-i', run: entourer('*'), preventDefault: true }, { key: 'Mod-Enter', run: function (v) { cocher(v, v.state.doc.lineAt(v.state.selection.main.head).number); return true; } }, { key: 'Tab', run: retrait(1), shift: retrait(-1) }]
          .concat(C.closeBracketsKeymap, C.searchKeymap.filter(function (k) { return /^(Mod-f|F3|Mod-g|Escape)$/.test(k.key); }), C.historyKeymap, C.defaultKeymap.filter(function (k) { return k.key !== 'Escape' && k.key !== 'Mod-Enter' && k.key !== 'Mod-i'; }), [{ key: 'Escape', run: function () { if (o.sortir) o.sortir(); return true; }, stopPropagation: true }])),
        C.EditorView.updateListener.of(function (u) { if (u.docChanged && u.view.hasFocus) u.view.requestMeasure(DEGAGE); if (u.docChanged && !u.transactions.some(function (t) { return t.annotation(dehors); }) && o.change) o.change(); }),
        C.EditorView.domEventHandlers({
          mousedown: function (ev, v) {
            var x = !ev.button && ev.target.closest && ev.target.closest('[data-cible], [data-site], [data-tag]'); if (x && v.state.field(etat).mode === 'direct') { ev.preventDefault(); return ouvrirLien(v, x); }
            if (ev.button) return false; v.dispatch({ effects: gel.of(true) });
            window.addEventListener('mouseup', function () { setTimeout(function () { if (vue.dom) vue.dispatch({ effects: gel.of(false) }); }, 0); }, { once: true }); return false;
          },
          paste: function (ev) { return images(ev.clipboardData, ev); },
          drop: function (ev) { return images(ev.dataTransfer, ev); }
        })];
      /* Une capture collée : le moteur l'écrit au bon endroit, puis son lien arrive ici */
      function images(d, ev) {
        var l = Array.prototype.filter.call((d && d.files) || [], function (f) { return /^image\/(png|jpeg|gif|webp)$/.test(f.type); }); if (!l.length || !o.coller) return false;
        ev.preventDefault(); l.reduce(function (p, f) { return p.then(function () { return o.coller(f); }).then(function (t) { if (t) inserer(t); }, function (e) { J.dire(String(e), 9000); }); }, Promise.resolve()); return true;
      }
      /* Une image seule en bout de ligne : le curseur passe dessous, et elle se montre tout de suite */
      function inserer(t) { var c = vue.state.selection.main.to; if (/^!\[\[/.test(t) && !vue.state.sliceDoc(c, vue.state.doc.lineAt(c).to).trim()) t += '\n'; vue.dispatch(vue.state.replaceSelection(t), { userEvent: 'input.paste', scrollIntoView: true }); }
      vue = new C.EditorView({ state: C.EditorState.create({ doc: o.texte || '', extensions: ext }) }); 
      return {
        dom: vue.dom, vue: vue, chemin: function (c) { if (c) o.chemin = c; return o.chemin; },
        texte: function () { return vue.state.sliceDoc().replace(/\n/g, sep); },
        /* Le fichier a changé ailleurs : seul ce qui diffère est remplacé, le curseur reste où il est */
        poser: function (t) {
          sep = /\r\n/.test(t) ? '\r\n' : '\n'; t = t.replace(/\r\n?/g, '\n'); var a = vue.state.sliceDoc(), i = 0, x = a.length, y = t.length; if (a === t) return;
          while (i < x && i < y && a[i] === t[i]) i++; while (x > i && y > i && a[x - 1] === t[y - 1]) { x--; y--; }
          vue.dispatch({ changes: { from: i, to: x, insert: t.slice(i, y) }, annotations: [dehors.of(true), C.Transaction.addToHistory.of(false)] });
        },
        mode: function (m) { vue.dispatch({ effects: mode.of(m) }); }, inserer: inserer, refaire: function () { vue.dispatch({ effects: refaire.of(1) }); },
        focus: function (fin) { vue.focus(); if (fin) vue.dispatch({ selection: { anchor: vue.state.doc.length }, scrollIntoView: true }); },
        ici: function () { return vue.hasFocus; }, viser: function (t) { return viser(vue, t); }, mesurer: function () { vue.requestMeasure(); }, detruire: function () { vue.destroy(); }
      };
    }
    function viser(vue, t) {
      var x = R.section(vue.state.sliceDoc(), t); if (!x) return false; var p = vue.state.doc.line(Math.min(vue.state.doc.lines, x.ligne + 1)).from;
      vue.dispatch({ selection: { anchor: p }, effects: C.EditorView.scrollIntoView(p, { y: 'start', yMargin: 20 }) }); return true;
    }
    return { creer: creer };
  }
  J.editeur = { charger: function () { return R.charger('biblio/codemirror.js').then(preparer); }, pret: function () { return !!C; }, creer: function (o) { return J.editeur._.creer(o); } };
})();
