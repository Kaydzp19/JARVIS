// La conversation avec JARVIS, en bulles (comme une messagerie) : messages, lignes d'outil discrètes, suggestions,
// champ « Écrire à JARVIS », micro (plus tard), envoi. Réponse courte (2 phrases) avec « Voir plus ».
// État affiché dans l'en-tête : Veille, Écoute, Analyse, Réponse.

import { $, el, mouvementReduit, sansParentheses } from './outils.js';

const LIBELLES = { VEILLE: 'Veille', ECOUTE: 'Écoute', ANALYSE: 'Analyse', REPONSE: 'Réponse' };
const lirePref = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
/** Les deux premières phrases (la réponse courte) et le reste (« Voir plus »). */
export function couper(texte, n = 2) {
  const phrases = texte.match(/[^.!?…]+(?:[.!?…]+|$)\s*/g) || [texte];
  if (phrases.length <= n) return [texte, ''];
  return [phrases.slice(0, n).join('').trim(), phrases.slice(n).join('').trim()];
}

export function creerConversation({ sphere, parole, surQuestion }) {
  const messages = $('messages'), champ = $('question'), suggestions = $('suggestions');
  const reduit = mouvementReduit();
  let occupe = false, voixActive = lirePref('jarvis-voix') === '1';
  const tts = !!(window.speechSynthesis && window.SpeechSynthesisUtterance);

  function etat(s) {
    $('etat').dataset.s = s;
    $('etat-texte').textContent = LIBELLES[s];
  }
  function ajouter(genre, qui, texte) {
    const m = el('div', 'm ' + genre);
    m.appendChild(el('div', 'qui', qui));
    const t = el('div', 'tx');
    t.textContent = sansParentheses(texte || '');
    m.appendChild(t);
    messages.appendChild(m);
    messages.scrollTop = messages.scrollHeight;
    return t;
  }
  /** Ligne d'outil : le texte brut de l'appel, puis une ou plusieurs remarques en gris. */
  function outil(appel, ...remarques) {
    const t = ajouter('t', 'Outil', appel);
    remarques.filter(Boolean).forEach((r) => {
      t.appendChild(el('br'));
      t.appendChild(el('em', r.prive ? 'verrou' : '', sansParentheses(r.texte || r)));
    });
    return { completer(texte) { t.appendChild(el('br')); t.appendChild(document.createTextNode(sansParentheses(texte))); } };
  }
  /**
   * JARVIS parle : le texte s'écrit (ou la voix le lit). Chaque mot envoie une impulsion
   * à la source unique d'intensité de parole ; « origine » = projet concerné.
   */
  function dire(texteComplet, { origine = null } = {}) {
    const [texte, suite] = couper(sansParentheses(texteComplet || ''));
    return new Promise((resolve) => {
      const t = ajouter('j', 'JARVIS', '');
      const voirPlus = () => {
        if (!suite) return;
        const b = el('button', 'lien voir-plus', 'Voir plus');
        b.type = 'button';
        b.addEventListener('click', () => { t.textContent = `${texte} ${suite}`; b.remove(); });
        t.parentElement.appendChild(b);
      };
      etat('REPONSE');
      parole.debut(origine);
      let i = 0, attendre = 1, fini = false, voix = false;
      const fin = () => {
        if (fini || --attendre > 0) return;
        fini = true;
        voirPlus();
        setTimeout(() => {
          parole.fin();
          etat(document.activeElement === champ ? 'ECOUTE' : 'VEILLE');
          resolve();
        }, 450);
      };
      if (voixActive && tts) {
        try {
          attendre = 2; voix = true;
          speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(texte);
          u.lang = 'fr-FR'; u.onend = fin; u.onerror = fin;
          // une impulsion par mot prononcé (rythme réel de la voix)
          u.onboundary = (e) => {
            if (e.name && e.name !== 'word') return;
            const mot = texte.slice(e.charIndex, e.charIndex + (e.charLength || 8)).split(/\s/)[0];
            parole.impulsion(parole.forceMot(mot) || 0.4);
          };
          speechSynthesis.speak(u);
          setTimeout(() => { attendre = 1; fin(); }, Math.max(9000, texte.length * 110));
        } catch (e) { attendre = 1; voix = false; }
      }
      const mots = texte.split(/(\s+)/);      // mots et espaces, dans l'ordre
      let m = 0;
      (function pas() {
        if (reduit) { t.textContent = texte; if (!voix) parole.impulsion(0.6); fin(); return; }
        const morceau = mots[m++] || '';
        i += morceau.length;
        t.textContent = texte.slice(0, i);
        messages.scrollTop = messages.scrollHeight;
        if (!voix && morceau.trim()) parole.impulsion(parole.forceMot(morceau));
        if (m < mots.length) setTimeout(pas, morceau.trim() ? 40 + morceau.length * 14 : 10);
        else fin();
      })();
    });
  }
  function verrouiller(on) {
    occupe = on;
    Array.from(suggestions.children).forEach((b) => { b.disabled = on; });
    champ.disabled = on;
    if (!on) champ.focus({ preventScroll: true });
  }
  function proposer(liste) {
    suggestions.textContent = '';
    liste.forEach((c) => {
      const b = el('button', '', c);
      b.type = 'button';
      b.addEventListener('click', () => !occupe && surQuestion(c));
      suggestions.appendChild(b);
    });
  }

  $('formulaire').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = champ.value.trim();
    if (!v || occupe) return;
    champ.value = '';
    surQuestion(v);
  });
  champ.addEventListener('focus', () => { sphere && sphere.ecouter(true); if (!occupe) etat('ECOUTE'); });
  champ.addEventListener('blur', () => { sphere && sphere.ecouter(false); if (!occupe) etat('VEILLE'); });
  if (!tts) voixActive = false;           // la voix se règle dans Réglages (préférence « jarvis-voix »)

  return { etat, ajouter, outil, dire, verrouiller, proposer, get occupe() { return occupe; } };
}
