"""
Mesures du module Révisions qui ne peuvent se faire qu'en Python (écriture sûre dans un faux coffre FICTIF) :
restauration à l'octet près après annulation, écritures partielles, copies en conflit, sauvegardes vérifiées,
marqueurs iCloud jamais lus. Écrit demo/projets/revisions/donnees/revisions/mesures_python.json (affiché par la page Révisions).

    python3 projets/revisions/outils/mesures_revisions.py
"""

import hashlib
import json
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path

RACINE = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(RACINE))

from projets.revisions.reviseur import coffre_revisions as CR  # noqa: E402
from projets.revisions.atelier import atelier as A
from projets.revisions.seances import seance  # noqa: E402
from projets.revisions.tests.test_coffre_revisions import faux_coffre  # noqa: E402


def mesurer():
    with tempfile.TemporaryDirectory() as tmp:
        coffre = Path(tmp) / "Révisions"
        coffre.mkdir()
        faux_coffre(coffre)
        t = datetime(2026, 11, 30, 18, 0)
        c = CR.CoffreRevisions(coffre, Path(tmp) / "jarvis", {"machine_ecriture": "PC"}, machine="PC", horloge=lambda: t, dormir=lambda s: None)
        fichiers = c.lister()
        restaurations, essais, partielles, temps = 0, 0, 0, []
        for mat, chap in [("Mathématiques", "Second degré"), ("Enseignement scientifique", "bilan radiatif"), ("Anglais", "present perfect")]:
            d = seance.construire_demande(chap, "01/12/2026", None, seance.chapitres_existants(fichiers, mat))
            t0 = time.perf_counter()
            r = seance.preparer(d, mat, fichiers)
            temps.append((time.perf_counter() - t0) * 1000)
            e = c.ecrire_note(mat, r["titre"], r["note"], "mesure")
            original = (coffre / e["chemin"]).read_bytes()
            partielles += original != r["note"].encode("utf-8")
            prop = c.ecrire_note(mat, r["titre"], r["note"] + "\nVersion 2.\n", "mesure")
            acc = c.accepter_proposition(prop["chemin"])
            c.annuler(acc["id"])
            essais += 1
            restaurations += (coffre / e["chemin"]).read_bytes() == original
        partielles += len(list(coffre.rglob("*.jarvis-tmp"))) - 1          # le faux coffre contient 1 temporaire exprès
        zips = list(c.sauvegardes.glob("*.zip"))
        marqueurs_lus = sum(1 for f in c.lister() if f["marqueur_icloud"] and f["texte"])
        ps = A.passages(c.lister())
        return {"avertissement": "Mesuré sur un faux coffre FICTIF par projets/revisions/outils/mesures_revisions.py.",
                "genere_le": datetime.now().isoformat(timespec="seconds"),
                "restauration_octet_pres": {"valeur": restaurations, "sur": essais},
                "ecritures_partielles": partielles, "conflits_icloud": len(c.conflits()), "sauvegardes_verifiees": len(zips),
                "marqueurs_lus_comme_note_vide": marqueurs_lus, "atelier_python": A.mesurer(ps)["justes"],
                "temps_note_ms_python": round(sum(temps) / len(temps), 1)}


if __name__ == "__main__":
    m = mesurer()
    (RACINE / "demo/projets/revisions/donnees/revisions/mesures_python.json").write_text(json.dumps(m, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(m, ensure_ascii=False))
