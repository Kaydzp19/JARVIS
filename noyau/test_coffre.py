"""
Tests de la marche A1 : lecteur de coffre Obsidian, surveillant, modèle de sens,
trace d'activation, écriture limitée à _jarvis/, serveur MCP.
Toujours sur une COPIE du coffre fictif (exemples/coffre_demo), dans un dossier temporaire.
"""

import hashlib
import json
import shutil
import time
from pathlib import Path

from noyau import activation, coffre, modeles_sens, projets, serveur_mcp, surveillant, synapses
from noyau import corps_calleux as cc
from noyau.base_tests import TestTemporaire

DEMO = Path(__file__).resolve().parent.parent / "exemples" / "coffre_demo"
P = "Café"


def empreintes(dossier):
    return {f.relative_to(dossier).as_posix(): hashlib.sha256(f.read_bytes()).hexdigest()
            for f in sorted(Path(dossier).rglob("*")) if f.is_file()}


class Base(TestTemporaire):

    def setUp(self):
        super().setUp()
        self.coffre = self.racine / "mon coffre"
        shutil.copytree(DEMO, self.coffre)
        self.donnees = self.racine / "donnees"
        coffre.brancher(P, self.coffre, racine=self.donnees)

    def sync(self, **k):
        return coffre.synchroniser(P, self.donnees, aujourd_hui="2027-01-04", **k)

    def notes(self):
        return {n["titre"]: n for n in projets.lister_notes(P, self.donnees)}

    def lien(self, a, b):
        n = self.notes()
        return synapses.synapse_entre(P, n[a]["id"], n[b]["id"], self.donnees)

    def ecrire(self, rel, texte):
        f = self.coffre / rel
        f.write_text(texte, encoding="utf-8")
        st = f.stat()          # change la date pour que le surveillant le voie même très vite
        import os
        os.utime(f, ns=(st.st_atime_ns, st.st_mtime_ns + 2_000_000_000))


class TestLecture(TestTemporaire):

    def test_front_matter(self):
        meta, corps = coffre.lire_front_matter("---\ntitle: \"Mon titre\"\naliases: [A, 'B c']\n"
                                               "tags:\n  - x\n  - y\nsensible: true\n---\n# Corps\n")
        self.assertEqual(meta, {"title": "Mon titre", "aliases": ["A", "B c"], "tags": ["x", "y"],
                                "sensible": True})
        self.assertEqual(corps, "# Corps")
        self.assertEqual(coffre.lire_front_matter("Pas de bloc\n---\n"), ({}, "Pas de bloc\n---\n"))

    def test_liens(self):
        self.assertEqual(coffre.cibles_des_liens(
            "[[A]] [[B|texte]] [[C#Section]] [[dossier/D]] [[E.md]] ![[image.png]] [[A]] [[F^bloc]]"),
            ["A", "B", "C", "dossier/D", "E", "image.png", "F"])

    def test_fichiers_du_coffre(self):
        c = self.racine / "c"
        for rel in ("a.md", "sous/b.md", ".obsidian/x.md", ".trash/y.md", "_jarvis/propositions/1.md",
                    "_jarvis/notes/Validée.md", "_jarvis/journal.md", "image.png"):
            (c / rel).parent.mkdir(parents=True, exist_ok=True)
            (c / rel).write_text("x", encoding="utf-8")
        self.assertEqual(coffre.fichiers_du_coffre(c), ["_jarvis/notes/Validée.md", "a.md", "sous/b.md"])


class TestCoffre(Base):

    def test_brancher_hors_depot_et_hors_coffre(self):
        with self.assertRaises(ValueError):
            coffre.brancher("Dépôt", DEMO, racine=self.donnees)          # jamais un coffre dans le dépôt
        conf = projets.dossier_projet(P, self.donnees) / "coffre.json"
        self.assertTrue(conf.exists())                                    # le lien vit dans ~/.jarvis
        self.assertFalse((self.coffre / "coffre.json").exists())
        self.assertFalse(any(self.coffre.rglob("*.db")))                  # aucune base dans le coffre

    def test_neurones_et_synapses_de_depart(self):
        avant = empreintes(self.coffre)
        b = self.sync()
        self.assertEqual(b["ajoutees"], 16)
        self.assertEqual(empreintes(self.coffre), avant)                  # le coffre n'est pas touché
        n = self.notes()
        self.assertEqual(n["Clients du quartier"]["chemin"], "Clients/Clients du quartier.md")
        self.assertTrue(n["Code de l'alarme"]["sensible"])                # front matter « sensible: true »
        self.assertTrue(all(x["validee"] for x in n.values()))            # notes écrites par Kayd
        s = self.lien("Café des Lilas", "Budget de départ")
        self.assertEqual((s["poids"], s["origine"]), (0.1, "lien"))       # poids de départ 0,1
        self.assertIsNotNone(self.lien("Enquête de voisinage", "Clients du quartier"))   # alias « Clientèle »
        self.assertIsNotNone(self.lien("Trésorerie", "Clients du quartier"))            # [[…#Fréquentation]]
        self.assertEqual(b["synapses_creees"], len(synapses.lister_synapses(P, self.donnees)))
        self.assertTrue(all("\\" not in x["chemin"] for x in n.values()))  # chemins portables

    def test_obsidian_prime_modification_lien_retire_suppression(self):
        self.sync()
        n = self.notes()
        manuelle = synapses.creer_synapse(P, n["Pâtisseries"]["id"], n["Recrutement"]["id"], "2027-01-04",
                                          racine=self.donnees, raison="idée gardée")
        self.ecrire("Communication.md", "# Communication\nAffiches et radio locale. Voir [[Pâtisseries]].\n")
        b = self.sync()
        self.assertEqual(b["modifiees"], 1)
        self.assertIsNone(self.lien("Communication", "Clients du quartier"))      # lien effacé : synapse retirée
        self.assertIsNotNone(self.lien("Communication", "Pâtisseries"))           # nouveau lien : synapse créée
        self.assertIn("radio", projets.lire_note(P, n["Communication"]["id"], self.donnees))
        self.assertTrue(any(r["id"] == n["Communication"]["id"]
                            for r in projets.rechercher(P, "radio", 5, self.donnees)))
        self.assertIsNotNone(synapses.synapse_entre(P, n["Pâtisseries"]["id"], n["Recrutement"]["id"],
                                                    self.donnees))                   # manuelle gardée
        self.assertIsNotNone(manuelle)
        (self.coffre / "Recrutement.md").unlink()
        b = self.sync()
        self.assertEqual(b["supprimees"], 1)
        self.assertNotIn("Recrutement", self.notes())
        self.ecrire("Note qui n'existe pas encore.md", "# Enfin écrite\n")
        self.sync()
        self.assertIsNotNone(self.lien("Idées en vrac", "Note qui n'existe pas encore"))   # lien écrit avant
        journal = [l["evenement"] for l in projets.lire_journal(P, self.donnees)]
        self.assertTrue(any("modifiée dans Obsidian : Communication" in e for e in journal))

    def test_reconstruire_depuis_le_coffre(self):
        self.sync()
        avant = {t: n["id"] for t, n in self.notes().items()}
        rid = avant["Recrutement"]
        ns = len([s for s in synapses.lister_synapses(P, self.donnees) if rid not in (s["note_source"], s["note_cible"])])
        (self.coffre / "Recrutement.md").unlink()                    # Kayd a supprimé une note
        b = coffre.reconstruire(P, self.donnees, aujourd_hui="2027-01-04")
        apres = {t: n["id"] for t, n in self.notes().items()}
        self.assertEqual(b["supprimees"], 1)
        del avant["Recrutement"]
        self.assertEqual(apres, avant)                                # mêmes identifiants : rien de perdu
        self.assertEqual(len(synapses.lister_synapses(P, self.donnees)), ns)
        self.assertTrue(all(s["poids"] == 0.1 for s in synapses.lister_synapses(P, self.donnees)))

    def test_ne_retire_jamais_une_note_dont_le_fichier_existe(self):
        self.sync()
        avant = set(self.notes())
        for _ in range(2):
            self.sync()
            coffre.reconstruire(P, self.donnees, aujourd_hui="2027-01-04")
        self.assertEqual(set(self.notes()), avant)


class TestSurveillant(Base):

    def test_reindexation_automatique(self):
        s = surveillant.Surveillant(P, self.donnees, intervalle=0.05)
        self.assertEqual(s.verifier()["ajoutees"], 16)                    # premier passage : tout
        self.assertIsNone(s.verifier())                                   # rien n'a changé
        self.ecrire("Offre/Torréfacteur.md", "# Torréfacteur\nNouveau fournisseur : grains du Pérou.\n")
        b = s.verifier()
        self.assertEqual((b["modifiees"], b["ajoutees"]), (1, 0))
        self.assertIn("Pérou", projets.lire_note(P, self.notes()["Torréfacteur"]["id"], self.donnees))

    def test_en_fil_d_execution(self):
        s = surveillant.Surveillant(P, self.donnees, intervalle=0.05)
        s.demarrer()
        try:
            fin = time.time() + 5
            while "Café des Lilas" not in self.notes() and time.time() < fin:
                time.sleep(0.05)
            self.ecrire("Nouvelle idée.md", "# Nouvelle idée\nUn brunch le dimanche. [[Pâtisseries]]\n")
            while "Nouvelle idée" not in self.notes() and time.time() < fin:
                time.sleep(0.05)
        finally:
            s.arreter()
        self.assertIn("Nouvelle idée", self.notes())


class TestModeleDeSens(TestTemporaire):

    def test_faux_modele_deterministe_et_sense(self):
        m = modeles_sens.FauxModele()
        a = m.vecteur("prix des boissons au café")
        self.assertEqual(a, modeles_sens.FauxModele().vecteur("prix des boissons au café"))
        self.assertAlmostEqual(modeles_sens.cosinus(a, a), 1.0, places=5)
        proche = modeles_sens.cosinus(a, m.vecteur("le prix d'une boisson"))
        loin = modeles_sens.cosinus(a, m.vecteur("recrutement d'un barista à mi-temps"))
        self.assertGreater(proche, loin)
        self.assertEqual(len(a), m.dimension)
        self.assertEqual(modeles_sens.choisir().nom, "faux-hachage-v1")

    def test_adaptateur_ollama_sans_reseau(self):
        class Reponse:
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def read(self): return json.dumps({"embedding": [0.1, 0.2, 0.3]}).encode()
        vus = []
        m = modeles_sens.ModeleOllama("nomic-embed-text", "http://127.0.0.1:11434",
                                      ouvrir=lambda req, timeout: vus.append(req.full_url) or Reponse())
        self.assertEqual(m.vecteur("bonjour"), [0.1, 0.2, 0.3])
        self.assertEqual(vus, ["http://127.0.0.1:11434/api/embeddings"])
        self.assertEqual(modeles_sens.choisir("ollama:nomic-embed-text").nom, "ollama:nomic-embed-text")


class TestTrace(Base):

    def test_trace_sans_contenu_et_en_trois_etapes(self):
        self.sync()
        avant = len(projets.lire_journal(P, self.donnees))
        t = activation.tracer(P, "Quels prix pour les boissons ?", 5, self.donnees)
        self.assertEqual(len(projets.lire_journal(P, self.donnees)), avant)     # n'écrit rien
        e = t["etapes"]
        self.assertEqual(len(e["notation"]), 16)
        self.assertIn("Prix des boissons", [r["titre"] for r in e["selection"]["retenues"][:2]])
        self.assertLessEqual(len(e["selection"]["retenues"]), 5)
        self.assertTrue(e["propagation"]["graines"])
        ids_synapses = {s["id"] for s in synapses.lister_synapses(P, self.donnees)}
        for s in e["propagation"]["synapses_traversees"]:
            self.assertIn(s["synapse"], ids_synapses)
        brut = json.dumps(t, ensure_ascii=False)
        for f in self.coffre.rglob("*.md"):                          # jamais une phrase d'une note
            for ligne in f.read_text(encoding="utf-8").splitlines():
                if len(ligne) > 25 and not ligne.startswith(("#", "---", "aliases", "tags")):
                    self.assertNotIn(ligne, brut)
        self.assertFalse(t["appel_ia"])


class TestEcriture(Base):

    def test_les_agents_n_ecrivent_que_dans_jarvis(self):
        self.sync()
        n = self.notes()
        avant = empreintes(self.coffre)
        pid = cc.proposer(P, "note", "# Carte de fidélité\nUn tampon par café. Voir [[Carte des boissons]].",
                          racine=self.donnees, acteur="agent:redacteur", raison="idée du rêve")
        self.assertTrue((self.coffre / "_jarvis" / "propositions" / f"{pid}.md").exists())
        apres = empreintes(self.coffre)
        nouveaux = set(apres) - set(avant)
        self.assertEqual(nouveaux, {f"_jarvis/propositions/{pid}.md"})
        self.assertTrue(all(apres[k] == v for k, v in avant.items()))            # tes notes : intactes
        with self.assertRaises(PermissionError):                                  # un agent ne modifie pas
            projets.modifier_note(P, n["Budget de départ"]["id"], "réécrit", racine=self.donnees,
                                  acteur="agent:redacteur")
        self.assertNotIn("réécrit", (self.coffre / "Budget de départ.md").read_text(encoding="utf-8"))
        # Kayd valide : la note va dans _jarvis/notes/, et la synchronisation ne la duplique pas.
        nid = cc.valider_proposition(P, pid, racine=self.donnees)
        self.assertTrue((self.coffre / "_jarvis" / "notes" / "Carte de fidélité.md").exists())
        self.sync()
        self.assertEqual([x["id"] for x in projets.lister_notes(P, self.donnees)
                          if x["titre"] == "Carte de fidélité"], [nid])
        # Tout est journalisé : qui, quoi, pourquoi.
        lignes = [l for l in projets.lire_journal(P, self.donnees) if f"proposition {pid}" in l["evenement"]]
        self.assertTrue(lignes)
        self.assertTrue(all(l["acteur"] and l["evenement"] for l in lignes))
        self.assertIn("idée du rêve", [l["raison"] for l in lignes])

    def test_chemin_piege_refuse(self):
        self.sync()
        with self.assertRaises(PermissionError):
            projets.verifier_ecriture(P, self.coffre / "_jarvis" / ".." / "Budget de départ.md", self.donnees)


class TestMcp(Base):

    def test_se_souvenir_avec_trace_et_index_a_jour(self):
        self.sync()
        self.ecrire("Pâtisseries.md", "# Pâtisseries\nNouveau : tarte aux myrtilles.\n")
        r = serveur_mcp.appeler_outil("se_souvenir", {"projet": P, "requete": "myrtilles", "trace": True},
                                      self.donnees)
        self.assertEqual(r["notes"][0]["titre"], "Pâtisseries")          # synchronisé avant de répondre
        self.assertEqual(r["trace"]["etapes"]["selection"]["retenues"][0]["titre"], "Pâtisseries")
        self.assertNotIn("tarte aux myrtilles", json.dumps(r["trace"], ensure_ascii=False))
        sans = serveur_mcp.appeler_outil("se_souvenir", {"projet": P, "requete": "myrtilles"}, self.donnees)
        self.assertIsInstance(sans, list)                                   # compatibilité
        journal = [l for l in projets.lire_journal(P, self.donnees) if l["evenement"] == "appel MCP : se_souvenir"]
        self.assertIn("trace :", journal[0]["raison"])


class TestDemonstration(TestTemporaire):

    def test_demo_par_le_vrai_serveur_mcp(self):
        import subprocess
        import sys
        racine_depot = Path(__file__).resolve().parent.parent
        r = subprocess.run([sys.executable, str(racine_depot / "exemples" / "demo_coffre.py")],
                           capture_output=True, text=True, timeout=120, cwd=str(self.racine))
        self.assertEqual(r.returncode, 0, r.stderr)
        for attendu in ("16 neurones", "1. NOTATION", "2. PROPAGATION", "3. SÉLECTION", "Prix des boissons"):
            self.assertIn(attendu, r.stdout)
        self.assertEqual(shutil.os.listdir(self.racine), [])        # rien laissé derrière
