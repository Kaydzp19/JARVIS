# Contribuer à JARVIS

Merci ! Quelques règles, toutes vérifiées automatiquement.

## Les règles d'or

1. **Aucune donnée personnelle, aucun secret** dans le dépôt (il est public) : pas de vraie note, pas d'identifiant,
   pas de chemin personnel, pas de vraie donnée de santé. Les données de démo et de test sont **FICTIVES** et le disent
   (champ `avertissement` contenant « FICTIF »). Le scan `outils/scan_secrets.py` tourne avant chaque commit (hook)
   et à chaque push (CI).
2. **Données sensibles 100 % locales** : jamais vers une IA en ligne, un événement de calendrier, un journal.
   `noyau/test_non_fuite.py` doit rester vert.
3. **Jumeaux Python ↔ JavaScript** : une région du moteur (`noyau/regions/x.py`) a son jumeau (`demo/moteur/x.js`).
   Après un changement : `python3 -m noyau.regions.croises` puis `node --test demo/tests/croises.test.mjs`.
4. **Chaque service extérieur** a une interface, une version FACTICE (tests, démo) et une version RÉELLE.
5. **Portable Mac / Windows** : `pathlib`, rien de propre à un système en dur hors de `noyau/machine_adaptateur.py`.
6. **Le noyau ne dépend d'aucun module** ; `noyau/` n'utilise jamais `unlink`, `rmtree` ni `os.remove`
   (on archive, on ne supprime pas).
7. Démo : après un changement dans `demo/`, `python3 outils/liste_hors_ligne.py` (liste hors ligne du service worker).

## Avant d'ouvrir une demande de fusion

```bash
python3 -m unittest discover -q
node --test demo/tests/*.test.mjs
python3 outils/scan_secrets.py --tout
ruff check --select E9,F63,F7,F82 --exclude archive .
```

Tests navigateur (facultatifs, plus longs) : `JARVIS_E2E=1 python3 -m unittest interface.test_acceptation
projets.revisions.tests.test_revisions_page interface.test_journee_page`.

Messages de commit et documentation **en français simple**. Une demande de fusion vers `main` n'est fusionnée que
par le propriétaire du dépôt.
