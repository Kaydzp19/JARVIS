"""Écriture sûre dans le coffre de révisions synchronisé par iCloud (faux coffre FICTIF dans un dossier temporaire)."""

import hashlib
import json
import os
import tempfile
import unittest
import zipfile
from datetime import datetime
from pathlib import Path
from unittest import mock

from projets.revisions.reviseur import coffre_revisions as CR
from projets.revisions.seances import seance

BASE = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions/coffre.json"
VIEUX = datetime(2026, 11, 1).timestamp()


def faux_coffre(dossier):
    for f in json.loads(BASE.read_text(encoding="utf-8"))["fichiers"]:
        p = dossier / f["chemin"]
        p.parent.mkdir(parents=True, exist_ok=True)
        if f.get("marqueur_icloud"):
            (p.parent / f".{p.name}.icloud").write_bytes(b"bplist00 fictif")   # le marqueur iCloud d'un Mac
        else:
            p.write_text(f["texte"], encoding="utf-8")
            os.utime(p, (VIEUX, VIEUX))
    (dossier / ".obsidian").mkdir()
    (dossier / ".obsidian" / "app.json").write_text("{}")
    (dossier / "Mathématiques" / ".brouillon.md.jarvis-tmp").write_text("temporaire")
    (dossier / "Mathématiques" / "~$verrou.md").write_text("verrou")


def empreinte_coffre(dossier):
    h = hashlib.sha256()
    for p in sorted(dossier.rglob("*")):
        if p.is_file():
            h.update(str(p.relative_to(dossier)).encode() + p.read_bytes())
    return h.hexdigest()


class Base(unittest.TestCase):
    MACHINE = "PC-FICTIF"

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.coffre = Path(self.tmp.name) / "iCloudDrive" / "Révisions"
        self.coffre.mkdir(parents=True)
        faux_coffre(self.coffre)
        self.racine = Path(self.tmp.name) / "jarvis"
        self.t = datetime(2026, 11, 30, 18, 0)

    def tearDown(self):
        self.tmp.cleanup()

    def c(self, **r):
        r.setdefault("machine_ecriture", self.MACHINE)
        r.setdefault("autonomie", 4)          # ces tests vérifient les niveaux 1 à 4 ; le maximum a sa propre classe
        return CR.CoffreRevisions(self.coffre, self.racine, r, machine=self.MACHINE, horloge=lambda: self.t, dormir=lambda s: None)


class Lecture(Base):
    def test_marqueur_jamais_lu_comme_note_vide(self):
        f = {x["chemin"]: x for x in self.c().lister()}
        m = f["Mathématiques/Géométrie repérée.md"]
        self.assertTrue(m["marqueur_icloud"])
        self.assertNotIn("Géométrie repérée", seance.chapitres_existants(list(f.values()), "Mathématiques"))
        src, ign = seance.trouver_sources("Géométrie repérée", "Mathématiques", list(f.values()))
        self.assertEqual(src, [])
        self.assertTrue(any("marqueur iCloud" in i["raison"] for i in ign))
        self.assertTrue(any("pas sur ce PC" in a for a in self.c().alertes_premiere_connexion()))

    def test_marqueur_windows_par_attribut(self):
        cible = self.coffre / "Anglais" / "present perfect.md"
        attrs = lambda p: 0x400000 if Path(p) == cible else 0
        c = CR.CoffreRevisions(self.coffre, self.racine, {"machine_ecriture": self.MACHINE}, machine=self.MACHINE,
                               horloge=lambda: self.t, dormir=lambda s: None, attributs_fichier=attrs)
        f = {x["chemin"]: x for x in c.lister()}
        self.assertTrue(f["Anglais/present perfect.md"]["marqueur_icloud"])
        self.assertEqual(f["Anglais/present perfect.md"]["texte"], "")

    def test_conflits_comptes_jamais_touches(self):
        c = self.c()
        self.assertEqual(c.conflits(), ["Français/roman recit 2.md"])
        avant = (self.coffre / "Français/roman recit 2.md").read_bytes()
        c.ecrire_note("Français", "17 │ 11 - Le roman", "---\nx\n---\n", "test")
        self.assertEqual((self.coffre / "Français/roman recit 2.md").read_bytes(), avant)
        self.assertIn("⚠ 1 copie(s) en conflit iCloud", self.c().revue_du_matin()["alertes"])

    def test_temporaires_et_dossiers_caches_ignores(self):
        noms = {x["chemin"] for x in self.c().lister()}
        self.assertFalse(any(".obsidian" in n or "~$" in n or "jarvis-tmp" in n for n in noms))

    def test_taille_instable_attendue(self):
        p = self.coffre / "NSI" / "en cours.md"
        p.write_text("début")
        c = CR.CoffreRevisions(self.coffre, self.racine, {"machine_ecriture": self.MACHINE, "telecharger_marqueurs": False}, machine=self.MACHINE,
                               horloge=lambda: self.t, dormir=lambda s: p.write_text("début… et la suite"))
        f = {x["chemin"]: x for x in c.lister()}
        self.assertTrue(f["NSI/en cours.md"].get("instable"))

    def test_dossier_matiere_sans_doublon(self):
        c = self.c()
        self.assertEqual(c.dossier_matiere("MATHEMATIQUES")[0], "Mathématiques")
        self.assertEqual(c.dossier_matiere("HISTOIRE-GEOGRAPHIE")[0], "Histoire-Géographie")
        d, alerte = c.dossier_matiere("PHILOSOPHIE")
        self.assertIsNone(d)
        self.assertIn("⚠", alerte)
        with self.assertRaises(CR.EcritureRefusee):
            c.creer_dossier_matiere("Philosophie")
        self.assertFalse((self.coffre / "Philosophie").exists())


class Ecriture(Base):
    NOTE = "---\ndate: 30/11/2026\nmatiere: Mathématiques\ntags: [a, revision, b]\nstatut: optimisé\n---\n\n# 24 │ 11 - Second degré\n"

    def test_lecture_seule_hors_machine_d_ecriture(self):
        avant = empreinte_coffre(self.coffre)
        for c in (self.c(machine_ecriture=""), self.c(machine_ecriture="MAC-FICTIF")):
            with self.assertRaises(CR.EcritureRefusee):
                c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "test")
            self.assertFalse(c.peut_ecrire()[0])
        self.assertEqual(empreinte_coffre(self.coffre), avant)

    def test_creation_sauvegarde_verifiee_puis_proposition(self):
        c = self.c()
        r = c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "séance de mardi")
        self.assertEqual((r["statut"], r["chemin"]), ("creee", "Mathématiques/Seances/24 │ 11 - Second degré.md"))
        p = self.coffre / r["chemin"]
        self.assertEqual(p.read_text(encoding="utf-8"), self.NOTE)
        zips = list(c.sauvegardes.glob("*.zip"))
        self.assertEqual(len(zips), 1)
        with zipfile.ZipFile(zips[0]) as z:
            man = json.loads(z.read("_manifeste.json"))
            self.assertIn("Mathématiques/cours second degre.md", man["fichiers"])
            self.assertIn("Mathématiques/Géométrie repérée.md", man["non_sauvegardes_pas_sur_ce_pc"])
        r2 = c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE.replace("optimisé", "à relire"), "régénérée")
        self.assertEqual(r2["statut"], "proposee")
        self.assertEqual(r2["chemin"], "Mathématiques/Seances/24 │ 11 - Second degré · proposition 30-11.md")
        self.assertEqual(p.read_text(encoding="utf-8"), self.NOTE)                          # jamais écrasée
        fichiers = c.lister()
        self.assertIn("24 │ 11 - Second degré", seance.chapitres_existants(fichiers, "Mathématiques"))
        self.assertNotIn("24 │ 11 - Second degré · proposition 30-11", seance.chapitres_existants(fichiers, "Mathématiques"))
        self.assertFalse(list(self.coffre.rglob("*.jarvis-tmp"))[1:])                      # seul le temporaire du faux coffre
        self.assertFalse(any(x.suffix in (".db", ".json", ".zip") for x in self.coffre.rglob("*") if ".obsidian" not in str(x)))

    def test_modifiee_par_toi_jamais_reecrite(self):
        c = self.c()
        r = c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "x")
        p = self.coffre / r["chemin"]
        p.write_text(self.NOTE + "\nMa remarque.\n", encoding="utf-8")
        self.assertTrue(c.modifiee_par_toi(r["chemin"]))
        r2 = c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "régénérée")
        self.assertEqual((r2["statut"], r2["raison"]), ("proposee", "tu l'as modifiée"))
        self.assertIn("Ma remarque.", p.read_text(encoding="utf-8"))
        ch = c.changements()
        self.assertIn(r["chemin"], ch["nouveaux"])

    def test_cible_pas_encore_telechargee(self):
        r = self.c(dossier_seances="").ecrire_note("Mathématiques", "Géométrie repérée", self.NOTE, "x")
        self.assertEqual(r["statut"], "proposee")
        self.assertIn("iCloud", r["raison"])
        self.assertTrue((self.coffre / "Mathématiques/.Géométrie repérée.md.icloud").exists())

    def test_laboratoire_dans_jarvis(self):
        r = self.c(laboratoire_jarvis=True).ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "x")
        self.assertEqual(r["chemin"], "Mathématiques/_jarvis/24 │ 11 - Second degré.md")

    def test_ne_pas_toucher_dossier(self):
        (self.coffre / "Anglais" / "_dossier.md").write_text("---\njarvis: ne-pas-toucher\n---\n")
        r = self.c().ecrire_note("Anglais", "24 │ 11 - Present Perfect", self.NOTE, "x")
        self.assertEqual(r["statut"], "refusee")
        self.assertFalse((self.coffre / "Anglais" / "24 │ 11 - Present Perfect.md").exists())

    def test_sauvegarde_impossible_donc_rien(self):
        avant = empreinte_coffre(self.coffre)
        with mock.patch.object(zipfile.ZipFile, "testzip", return_value="abîmé.md"):
            with self.assertRaises(CR.SauvegardeImpossible):
                self.c().ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "x")
        self.assertEqual(empreinte_coffre(self.coffre), avant)

    def test_quota_et_lot(self):
        c = self.c(quota_jour=2)
        with c.lot():
            c.ecrire_note("Mathématiques", "24 │ 11 - A", self.NOTE, "x")
            c.ecrire_note("NSI", "24 │ 11 - B", self.NOTE, "x")
            with self.assertRaises(CR.EcritureRefusee):
                c.ecrire_note("Anglais", "24 │ 11 - C", self.NOTE, "x")
        self.assertEqual(sum(1 for e in c.journal() if e["quoi"] == "sauvegarde"), 1)      # une seule sauvegarde pour le lot

    def test_autonomie_1_tout_attend(self):
        c = self.c(autonomie=1)
        r = c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "x")
        self.assertEqual(r["statut"], "en_attente")
        self.assertFalse((self.coffre / "Mathématiques/24 │ 11 - Second degré.md").exists())
        self.assertEqual(c.valider(r["id"])["statut"], "creee")


class HistoriqueEtAnnulation(Base):
    def test_accepter_restaurer_annuler_octet_pour_octet(self):
        c = self.c()
        r = c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", "v1\n", "x")
        original = (self.coffre / r["chemin"]).read_bytes()
        prop = c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", "v2\n", "x")["chemin"]
        e = c.accepter_proposition(prop)
        self.assertEqual((self.coffre / r["chemin"]).read_text(), "v2\n")
        self.assertFalse((self.coffre / prop).exists())
        self.assertEqual(c.annuler(e["id"])["statut"], "annulee")
        self.assertEqual((self.coffre / r["chemin"]).read_bytes(), original)                    # restauration à l'octet près
        self.assertGreaterEqual(len(c.historique(r["chemin"])), 3)

    def test_annuler_une_creation_va_a_la_corbeille(self):
        c = self.c()
        r = c.ecrire_note("NSI", "24 │ 11 - Listes", "texte\n", "x")
        self.assertEqual(c.annuler(r["journal"])["statut"], "annulee")
        self.assertFalse((self.coffre / r["chemin"]).exists())
        self.assertTrue(any(p.read_bytes() == b"texte\n" for p in c.corbeille.rglob("*.md")))

    def test_annulation_refusee_si_tu_as_modifie(self):
        c = self.c()
        r = c.ecrire_note("NSI", "24 │ 11 - Listes", "texte\n", "x")
        (self.coffre / r["chemin"]).write_text("texte modifié par moi\n")
        self.assertEqual(c.annuler(r["journal"])["statut"], "refusee")
        self.assertTrue((self.coffre / r["chemin"]).exists())

    def test_revue_du_matin(self):
        c = self.c()
        r = c.ecrire_note("NSI", "24 │ 11 - Listes", "texte\n", "x")
        rv = c.revue_du_matin("2026-11-30T00:00:00")
        self.assertIn(r["journal"], rv["annulables"])
        self.assertEqual(rv["conflits"], ["Français/roman recit 2.md"])
        self.assertEqual(rv["marqueurs"], ["Mathématiques/Géométrie repérée.md"])


class SurPlace(Base):
    REL = "Anglais/present perfect.md"

    def test_desactivee_par_defaut(self):
        self.assertEqual(self.c().reecrire_sur_place(self.REL, "x", "x")["statut"], "refusee")

    def test_sept_garde_fous(self):
        c = self.c(reecriture_sur_place=True)
        p = self.coffre / self.REL
        ancien = p.read_bytes()
        c.vu(self.REL)
        propre = "> [!note] Mise en forme\n" + ancien.decode()
        r = c.reecrire_sur_place(self.REL, propre, "mise en forme")
        self.assertEqual(r["statut"], "en_attente")                                     # 7 premiers jours : proposition
        self.assertEqual(p.read_bytes(), ancien)
        perdu = c.reecrire_sur_place(self.REL, "\n".join(ancien.decode().splitlines()[:-2]), "raccourcir")
        self.assertEqual(perdu["statut"], "refusee")
        self.assertIn("sens", perdu["raison"])
        res = c.valider(r["id"])
        self.assertEqual(res["statut"], "appliquee")
        self.assertEqual(p.read_bytes(), propre.encode("utf-8"))                         # à l'octet près, même sous Windows
        self.assertEqual(c.annuler(res["journal"])["statut"], "annulee")
        self.assertEqual(p.read_bytes(), ancien)                                         # restauration à l'octet près

    def test_modifiee_depuis_le_dernier_passage(self):
        c = self.c(reecriture_sur_place=True, debut="2026-10-01", autonomie=4)
        c.vu(self.REL)
        p = self.coffre / self.REL
        p.write_text(p.read_text(encoding="utf-8") + "\nAjout de Kayd.\n", encoding="utf-8")
        os.utime(p, (VIEUX, VIEUX))
        r = c.reecrire_sur_place(self.REL, p.read_text(encoding="utf-8") + "\n", "x")
        self.assertEqual(r["statut"], "refusee")
        self.assertIn("modifié", r["raison"])

    def test_ne_pas_toucher_dans_la_note(self):
        p = self.coffre / self.REL
        p.write_text("---\njarvis: ne-pas-toucher\n---\n" + p.read_text(encoding="utf-8"), encoding="utf-8")
        os.utime(p, (VIEUX, VIEUX))
        c = self.c(reecriture_sur_place=True, debut="2026-10-01", autonomie=4)
        self.assertIn("ne-pas-toucher", c.reecrire_sur_place(self.REL, p.read_text(encoding="utf-8"), "x")["raison"])

    def test_note_en_cours_d_edition(self):
        c = self.c(reecriture_sur_place=True, debut="2026-10-01", autonomie=4)
        p = self.coffre / self.REL
        c.vu(self.REL)
        t = self.t.timestamp() - 30
        os.utime(p, (t, t))
        self.assertIn("en cours d'édition", c.reecrire_sur_place(self.REL, p.read_text(encoding="utf-8"), "x")["raison"])


class Depot(Base):
    def test_pronote_vers_la_boite_de_depot(self):
        from projets.revisions.pronote import synchro
        from projets.revisions.pronote.source import FauxPronote
        c = self.c()
        r = synchro.synchroniser(FauxPronote(), "2026-11-30T07:00", "manuel", self.racine, dossiers=c.dossiers_matieres(),
                                 deposer=c.deposeur())
        self.assertTrue((self.coffre / "00_Depot/Mathématiques/Second degré/fiche second degre.md").is_file())
        self.assertTrue((self.coffre / "00_Depot/Histoire-Géographie/À trier/frise.md").is_file())
        self.assertGreaterEqual(sum(1 for e in c.journal() if e["quoi"] == "sauvegarde"), 1)
        self.assertTrue(r["deposes"])

    def test_sauvegarde_de_nuit_tournante(self):
        c = self.c()
        a = c.sauvegarder("nuit")["fichier"].name
        self.t = datetime(2026, 12, 7, 18, 0)
        self.assertEqual(c.sauvegarder("nuit")["fichier"].name, a)                       # 7 nuits plus tard : même emplacement


class Maximum(Base):
    """Garde « maximum » (défaut) : remplace avec version, réécrit sur place sans attendre, garde-fous intacts."""
    NOTE = Ecriture.NOTE

    def il_y_a_une_heure(self, rel):
        """Date le fichier selon l'HORLOGE DU TEST (et non l'heure réelle de la machine) : sinon, si la machine est plus
        tard que l'horloge fictive, le fichier paraît écrit « dans le futur », donc en cours d'édition, et JARVIS propose."""
        t = self.t.timestamp() - 3600
        os.utime(self.coffre / rel, (t, t))

    def test_defaut_maximum_remplace_et_annule(self):
        c = CR.CoffreRevisions(self.coffre, self.racine, {"machine_ecriture": self.MACHINE}, machine=self.MACHINE,
                               horloge=lambda: self.t, dormir=lambda s: None)
        self.assertEqual(c.r["autonomie"], 5)
        r = c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "x")
        self.il_y_a_une_heure(r["chemin"])
        r2 = c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE + "\nv2\n", "régénérée")
        self.assertEqual((r2["statut"], r2["chemin"]), ("remplacee", r["chemin"]))
        self.assertFalse(list(self.coffre.rglob("* · proposition *")))
        self.assertEqual(c.annuler(r2["journal"])["statut"], "annulee")
        self.assertEqual((self.coffre / r["chemin"]).read_text(encoding="utf-8"), self.NOTE)        # version précédente restaurée

    def test_tes_modifications_restent_respectees(self):
        c = self.c(autonomie=5)
        r = c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "x")
        (self.coffre / r["chemin"]).write_text(self.NOTE + "Ma remarque.\n", encoding="utf-8")
        self.il_y_a_une_heure(r["chemin"])                 # modifiée par moi, mais plus en cours d'édition
        self.assertEqual(c.ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "x")["statut"], "proposee")
        self.assertEqual(self.c(autonomie=5, respecter_mes_modifs=False).ecrire_note("Mathématiques", "24 │ 11 - Second degré", self.NOTE, "x")["statut"],
                         "remplacee")

    def test_reecriture_sur_place_immediate_mais_garde_fous(self):
        c = self.c(autonomie=5)
        rel = "Anglais/present perfect.md"
        ancien = (self.coffre / rel).read_text(encoding="utf-8")
        c.vu(rel)
        self.assertEqual(c.reecrire_sur_place(rel, "> [!note] Mis en forme\n" + ancien, "forme")["statut"], "appliquee")
        self.assertEqual(c.reecrire_sur_place(rel, "presque rien", "x")["statut"], "refusee")             # rien ne se perd


class FausseMachine:
    """« Télécharge » un fichier iCloud au bout de quelques demandes (comme le vrai iCloud, avec un délai)."""

    def __init__(self, contenus, essais_avant=2):
        self.contenus, self.essais_avant, self.demandes = dict(contenus), essais_avant, []

    def declencher_telechargement(self, chemin):
        self.demandes.append(str(chemin))
        p = Path(chemin)
        if p.name.startswith(".") and p.name.endswith(".icloud") and len(self.demandes) >= self.essais_avant:
            vrai = p.parent / p.name[1:-len(".icloud")]
            if vrai.name in self.contenus:
                vrai.write_text(self.contenus[vrai.name], encoding="utf-8")
                p.unlink()
                return True
        return False


class ICloud(Base):
    def test_marqueur_telecharge_puis_lu(self):
        m = FausseMachine({"Géométrie repérée.md": "# Géométrie repérée\n\nVecteur : un déplacement.\n"})
        c = CR.CoffreRevisions(self.coffre, self.racine, {"machine_ecriture": self.MACHINE}, machine=self.MACHINE,
                               horloge=lambda: self.t, dormir=lambda s: None, systeme=m)
        f = {x["chemin"]: x for x in c.lister()}["Mathématiques/Géométrie repérée.md"]
        self.assertFalse(f["marqueur_icloud"])
        self.assertIn("Vecteur", f["texte"])
        self.assertGreaterEqual(len(m.demandes), 2)                      # on a attendu, sans lire un fichier vide

    def test_jamais_telecharge_reste_marque(self):
        m = FausseMachine({})
        c = CR.CoffreRevisions(self.coffre, self.racine, {"machine_ecriture": self.MACHINE, "attente_telechargement_s": 3}, machine=self.MACHINE,
                               horloge=lambda: self.t, dormir=lambda s: None, systeme=m)
        f = {x["chemin"]: x for x in c.lister()}["Mathématiques/Géométrie repérée.md"]
        self.assertTrue(f["marqueur_icloud"])
        self.assertEqual(f["texte"], "")

    def test_amorcer_et_ranger_les_conflits(self):
        c = self.c()
        crees = c.amorcer(["Physique"])
        self.assertIn("Physique/00_Depot", crees)
        self.assertTrue((self.coffre / "_jarvis/conflits").is_dir())
        self.assertEqual(c.amorcer(["Physique"]), [])                    # idempotent
        r = c.ranger_conflits()
        self.assertEqual(sorted(Path(x).name for x in r), ["roman recit 2.md", "roman recit.md"])
        self.assertTrue((self.coffre / "Français/roman recit 2.md").is_file())     # rien n'est déplacé ni effacé
        self.assertEqual(c.ranger_conflits(), [])


if __name__ == "__main__":
    unittest.main()
