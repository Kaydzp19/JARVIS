import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerSourceMoteur, router } from '../js/source_moteur.js';
import { SCENARIOS } from '../js/scenarios.js';
import { valider } from '../js/widgets/contrat.js';

const donnees = JSON.parse(readFileSync(new URL('../donnees/demo.json', import.meta.url), 'utf8'));
const src = () => creerSourceMoteur(donnees, { heure: '09:00' });

test('routage par code', () => {
  assert.equal(router('État du GPU'), 'systeme');
  assert.equal(router('Simule une nuit'), 'nuit');
  assert.equal(router('Combien ai-je dépensé en IA ?'), 'depense');
  assert.equal(router('Montre la carte des régions'), 'regions');
  assert.equal(router('Quel prix pour une tasse ?'), 'se_souvenir');
});

test('chaque hologramme est valide et affichable', async () => {
  const s = src();
  for (const q of ['État du système', 'Dépense IA', 'Progression des projets', 'Mémoire de travail', 'Carte des régions',
    'Météo', 'Planification de la semaine', 'Résumé de la dernière nuit', 'Ouvre ma note sensible', 'Compare les fournisseurs']) {
    const r = await s.demander(q, 'Atelier');
    assert.ok(r.affichage, q);
    assert.deepEqual(valider(r.affichage), [], q);
  }
});

test('les 9 scénarios se jouent sans erreur', async () => {
  for (const sc of SCENARIOS) {
    const s = src();
    s.preparer(sc.avant);
    for (const p of sc.pas || []) { const r = await s.demander(p.texte, p.projet, { ...(p.options || {}), ...(p.note ? { note: p.note } : {}) }); assert.ok(r.reponse, sc.id); }
    for (const e of sc.recevoir || []) assert.ok((await s.recevoir(e)).verdict, sc.id);
    if (sc.nuit) assert.ok((await s.simulerNuit()).propositions.length >= 1);
  }
});

test('chiffres cohérents : la dépense de la colonne = celle de l’hologramme', async () => {
  const s = src();
  const col = await s.depenses(), holo = (await s.demander('Dépense IA', 'Atelier')).affichage.donnees;
  assert.equal(col.mois, holo.mois);
  assert.equal(col.mois, donnees.budget.api_eur);
});

test('scénarios 10 et 11 : dépôt, relecture d’un ⚠, correction de Kayd', async () => {
  global.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(u), 'utf8')) });
  const s = src();
  const res = await s.deposer();
  assert.equal(res.cree.length, 4);
  assert.deepEqual(valider(res.affichage), []);
  const rel = (await s.action(res.affichage.id, 'relecture', {})).affichage;
  assert.equal(rel.scene, 'relecture');
  const x = rel.donnees.items[0], n = rel.donnees.items.length;
  const apres = (await s.action(rel.id, 'corriger', { doc: x.doc, seg: x.seg, mot: x.mot, valeur: x.image })).affichage;
  assert.equal(apres.donnees.items.length, n - 1);
  const c = await s.modifierTranscription('photo-cahier-p1.jpg', 'p1-l3', 'dans les chloroplastes des feuilles');
  assert.deepEqual(valider(c.affichage), []);
  assert.ok((await s.aValider()).some((p) => p.titre.startsWith('Mettre à jour le Restructuré')));
});
