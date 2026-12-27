/* Lu dans la fenêtre X, en LECTURE SEULE : regarde la page et la fait défiler. Aucun clic, aucune saisie, aucun appel réseau. */
(function (descendre) {
  function txt(e) { return e ? (e.innerText || '').slice(0, 2000) : ''; }
  function nombre(art, id) { var e = art.querySelector('[data-testid="' + id + '"], [data-testid="un' + id + '"]'), m = e && /\d[\d\s.,\u202f\u00a0]*/.exec(e.getAttribute('aria-label') || ''); return m ? +m[0].replace(/\D/g, '') : 0; }
  try {
    var p = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
    var posts = Array.prototype.slice.call(document.querySelectorAll('article[data-testid="tweet"]'), 0, 80).map(function (a) {
      var t = a.querySelector('time[datetime]'), l = t && t.closest('a[href*="/status/"]'), v = a.querySelector('a[href$="/analytics"]');
      var m = v && /\d[\d\s.,\u202f\u00a0]*/.exec(v.getAttribute('aria-label') || '');
      var images = Array.prototype.slice.call(a.querySelectorAll('[data-testid="tweetPhoto"] img'), 0, 8).map(function (i) { return i.getAttribute('src') || ''; });
      return { images: images, video: !!a.querySelector('[data-testid="videoPlayer"], [data-testid="videoComponent"], video'), prive: !!a.querySelector('[data-testid="icon-lock"], [data-testid="icon-lock-stroke"]'), lien: l ? l.getAttribute('href') : '', t: t ? t.getAttribute('datetime') : '', auteur: txt(a.querySelector('[data-testid="User-Name"]')).split('\n')[0], texte: txt(a.querySelector('[data-testid="tweetText"]')), pub: !t,
        reponses: nombre(a, 'reply'), partages: nombre(a, 'retweet'), likes: nombre(a, 'like'), vues: m ? +m[0].replace(/\D/g, '') : 0 };
    });
    var dossiers = Array.prototype.slice.call(document.querySelectorAll('a[href^="/i/bookmarks/"]'), 0, 40).map(function (a) { return { lien: a.getAttribute('href'), nom: txt(a).split('\n')[0] }; });
    var r = { chemin: location.pathname, hote: location.hostname, compte: p ? p.getAttribute('href') : '', posts: posts, dossiers: dossiers, vide: !!document.querySelector('[data-testid="emptyState"]'),
      saisie: !!document.querySelector('input[autocomplete="username"], input[type="password"]'), erreur: posts.length ? '' : txt(document.querySelector('[data-testid="primaryColumn"]') || document.body).slice(0, 600) };
    if (descendre) window.scrollBy(0, Math.round(window.innerHeight * 0.8));
    return r;
  } catch (e) { return { chemin: '', hote: '', compte: '', posts: [], dossiers: [], vide: false, saisie: false, erreur: 'lecture impossible' }; }
})
