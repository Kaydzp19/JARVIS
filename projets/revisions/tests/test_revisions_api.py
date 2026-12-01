"""Route /api/revisions/etat (mode RÉEL de la page Révisions) : résumé en lecture seule, sans donnée sensible."""

import json
import tempfile
import unittest
from pathlib import Path

from projets.revisions.branchements import route_etat as etat_revisions


class EtatRevisions(unittest.TestCase):
    def test_sans_plan_puis_avec_plan(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(etat_revisions(d)["seances"], 0)
            (Path(d) / "revisions").mkdir()
            plan = {"seances": [{"id": "a", "debut": "2026-12-01T17:00", "fin": "2026-12-01T18:00", "matiere": "Mathématiques",
                                 "chapitre": "Second degré", "type": "complete", "statut": "prevue", "score": 0.8, "raison": "contrôle dans 3 jours"},
                                {"id": "b", "debut": "2026-11-30T17:00", "fin": "2026-11-30T18:00", "matiere": "NSI", "chapitre": "Listes",
                                 "type": "quiz", "statut": "faite"}], "propositions": [{"id": "a"}], "alertes": ["⚠ x"]}
            (Path(d) / "revisions" / "plan.json").write_text(json.dumps(plan), encoding="utf-8")
            e = etat_revisions(d)
            self.assertEqual((e["seances"], e["propositions"], e["alertes"]), (1, 1, ["⚠ x"]))
            self.assertEqual(set(e["prochaines"][0]), {"debut", "fin", "matiere", "chapitre", "type"})


if __name__ == "__main__":
    unittest.main()
