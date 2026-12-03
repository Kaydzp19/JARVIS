// Les widgets permanents de la page centrale (V7 : un grand chiffre, une ligne ; la carte ouvre sa page).
//   Système      CPU (grand chiffre), GPU ou RAM et température (ligne) ; rafraîchi toutes les 5 s
//   Dépense IA   ce mois (grand chiffre), jauge sur le plafond
//   À valider    nombre de propositions (grand chiffre), la première (ligne) ; Valider / Refuser sur sa page
//   Planification  les 3 prochaines tâches
// Les dernières valeurs sont gardées : les pages ouvertes lisent EXACTEMENT les mêmes chiffres (tableau.etat).
// Rien n'est décidé ici : les décisions passent par surDecision (seul Kayd valide).

import { $, el, euros, fr } from './outils.js';
import { compter } from './animations.js';

/** Libellé court d'une date de tâche : « aujourd’hui · 10:00 », « demain », « ven. 5 déc. ». */
export function libelleQuand(t, auj = new Date()) {
  const deux = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
  const demain = new Date(auj); demain.setDate(auj.getDate() + 1);
  const jour = t.date === iso(auj) ? 'aujourd’hui' : t.date === iso(demain) ? 'demain'
    : new Date(t.date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  return jour + (t.heure ? ' · ' + t.heure : '');
}

export function creerTableau({ source, surDecision, surPlanif, surRappel }) {
  const etat = { machine: null, depenses: null, attente: [], journal: [], taches: [], historique: [] };
  const ecouteurs = new Set();
  const prevenir = (quoi) => ecouteurs.forEach((f) => { try { f(quoi, etat); } catch (e) { console.warn(e); } });
  const ecrire = (id, v) => { const e = $(id); if (e) compter(e, v); };

  async function systeme() {
    try {
      const m = await source.systeme();
      etat.machine = m;
      etat.historique.push({ t: Date.now(), cpu: m.cpu, gpu: m.gpu ? m.gpu.charge : null });
      if (etat.historique.length > 24) etat.historique.shift();
      ecrire('sys-cpu', m.cpu == null ? '—' : fr(m.cpu, 0));
      const ligne = m.gpu ? `GPU ${fr(m.gpu.charge, 0)} %`
        : m.ram ? `RAM ${fr(m.ram.pourcent, 0)} %` + (m.batterie ? ` · batterie ${m.batterie.pourcent} %` : '') : 'mesure indisponible';
      if ($('sys-ligne')) $('sys-ligne').textContent = (m.alertes || []).length ? m.alertes[0] : ligne;
      prevenir('systeme');
    } catch (e) { /* le widget garde ses valeurs */ }
    return etat.machine;
  }

  async function depenses() {
    try {
      const d = await source.depenses();
      etat.depenses = d;
      ecrire('dep-mois', euros(d.mois));
      const part = d.plafond ? Math.min(100, 100 * d.mois / d.plafond) : 0;
      const barre = $('dep-barre');
      if (barre) {
        barre.querySelector('b').style.width = part + '%';
        barre.classList.toggle('haut', part >= 80);
        if (!barre.querySelector('i')) [50, 80].forEach((x) => { const i = el('i'); i.style.left = x + '%'; barre.appendChild(i); });
      }
      if ($('dep-ligne')) $('dep-ligne').textContent = `sur ${fr(d.plafond, 0)} €`;
      prevenir('depenses');
    } catch (e) { /* rien */ }
    return etat.depenses;
  }

  async function aValider() {
    try { etat.attente = await source.aValider(); } catch (e) { etat.attente = []; }
    ecrire('nb-a-valider', String(etat.attente.length));
    const w = $('w-valider');
    if (w) w.classList.toggle('alerte', etat.attente.length > 0);
    if ($('valider-ligne')) $('valider-ligne').textContent = etat.attente.length ? etat.attente[0].titre : 'Rien à valider';
    prevenir('attente');
    return etat.attente;
  }

  async function journal() {
    try { etat.journal = await source.journalDuJour(); } catch (e) { etat.journal = []; }
    prevenir('journal');
    return etat.journal;
  }

  async function planif() {
    let liste = [];
    try { liste = await source.prochaines(3); } catch (e) { /* rien */ }
    etat.taches = liste;
    const u = $('planif-liste');
    if (u) {
      u.textContent = '';
      if (!liste.length) u.appendChild(el('li', 'vide', 'Aucune tâche à venir.'));
      liste.forEach((t) => {
        const li = el('li');
        li.append(el('b', '', t.heure || t.date.slice(8, 10) + '/' + t.date.slice(5, 7)), el('span', '', t.titre));
        u.appendChild(li);
      });
    }
    prevenir('taches');
    return liste;
  }

  // Rappels : une seule fois par tâche et par date, quand l'heure du rappel arrive.
  const rappeles = new Set();
  async function rappels() {
    if (!surRappel) return;
    let liste = [];
    try { liste = await source.prochaines(10); } catch (e) { return; }
    const maintenant = Date.now();
    liste.forEach((t) => {
      if (t.rappel == null || !t.date || !t.heure) return;
      const debut = new Date(`${t.date}T${t.heure}:00`).getTime(), cle = `${t.projet}:${t.id}:${t.date}`;
      if (!rappeles.has(cle) && maintenant >= debut - t.rappel * 60000 && maintenant < debut) { rappeles.add(cle); surRappel(t); }
    });
  }

  function demarrer() {
    systeme(); depenses(); aValider(); journal(); planif(); rappels();
    // Rien n'est mis à jour quand l'onglet est caché. Seul Système bouge tout seul (toutes les 5 s).
    const siVisible = (f) => () => { if (!document.hidden) f(); };
    setInterval(siVisible(systeme), 5000);
    setInterval(siVisible(depenses), 30000);
    setInterval(siVisible(journal), 15000);
    setInterval(siVisible(planif), 60000);
    setInterval(rappels, 30000);
  }

  return {
    demarrer, systeme, depenses, aValider, journal, planif, etat,
    decider: (p, oui) => surDecision(p, oui), ouvrirTache: (t) => surPlanif && surPlanif(t),
    ecouter(f) { ecouteurs.add(f); return () => ecouteurs.delete(f); },
    get machine() { return etat.machine; }, get attente() { return etat.attente; },
  };
}
