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

