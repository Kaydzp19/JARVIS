"""Phase 2 : routes du mode RÉEL — flux d'événements, cerveau, machine, routeur."""

from interface.test_sphere_serveur import Base
from noyau import evenements, projets


class TestFlux(Base):
    def test_cerveau_puis_flux(self):
        projets.creer_projet("Atelier", racine=self.racine)
        projets.creer_note("Atelier", "Prix des tasses", "Tasse émaillée vendue 16 euros.", racine=self.racine,
                           validee=True)
        res = self.json("/api/cerveau", {"projet": "Atelier", "demande": "Quel prix pour les tasses ?"})
        self.assertIn("parole", [e["type"] for e in res["evenements"]])
        flux = self.json("/api/flux?apres=0")["evenements"]
        self.assertGreaterEqual(len(flux), len(res["evenements"]))
        for e in flux:
            self.assertEqual(evenements.valider(e), [])
        dernier = flux[-1]["seq"]
        self.assertEqual(self.json(f"/api/flux?apres={dernier}")["evenements"], [])

    def test_machine_et_routeur(self):
        m = self.json("/api/machine?mode=DEMO")
        self.assertEqual(m["gpu"]["vram_totale_go"], 12.0)
        self.assertIn(self.json("/api/machine")["source"][:6], ("standa", "psutil"))
        self.assertEqual(self.json("/api/routeur")["plafond_eur"], 10.0)

    def test_flux_protege(self):
        code, _, _ = self.appel("/api/flux", jeton="mauvais")
        self.assertEqual(code, 401)
