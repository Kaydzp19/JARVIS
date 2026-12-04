"""Lance JARVIS générique sur cet ordinateur (Mac, Windows ou Linux) : python lancer.py

Ouvre http://127.0.0.1:8770/interface/?local=1 . La configuration et les données sont enregistrées dans le dossier
de l'utilisateur (JARVIS_GENERIQUE_DONNEES, sinon ~/.jarvis-generique), jamais dans le dépôt : un fichier par projet,
une sauvegarde automatique avant chaque changement (les 20 dernières) et l'historique des 20 dernières modifications.
Écoute seulement sur cet ordinateur (127.0.0.1). Aucun réseau extérieur.
"""
import argparse
import json
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI))
from noyau.depot import Depot, _ecrire  # noqa: E402
from noyau.schemas import valider_config  # noqa: E402

TAILLE_MAX = 20 * 1024 * 1024


def fabrique(depot):
    class Gestionnaire(SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(ICI), **k)

        def log_message(self, *_):
            pass

        def _json(self, code, obj):
            corps = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(corps)))
            self.end_headers()
            self.wfile.write(corps)

        def do_GET(self):
            if self.path.split("?")[0] == "/api/etat":
                f = depot.racine / "donnees.json"
                don = json.loads(f.read_text(encoding="utf-8")) if f.is_file() else {}
                return self._json(200, {"cfg": depot.charger(), "don": don})
            if self.path in ("/", "/index.html"):
                self.send_response(302)
                self.send_header("Location", "/interface/?local=1")
                self.end_headers()
                return None
            return super().do_GET()

        def do_PUT(self):
            if self.path.split("?")[0] != "/api/etat":
                return self._json(404, {"erreur": "inconnu"})
            n = int(self.headers.get("Content-Length") or 0)
            if n > TAILLE_MAX:
                return self._json(413, {"erreur": "trop_gros"})
            try:
                doc = json.loads(self.rfile.read(n).decode("utf-8"))
            except ValueError:
                return self._json(400, {"erreur": "format"})
            cfg, don = doc.get("cfg"), doc.get("don") or {}
            if cfg is None or valider_config(cfg):
                return self._json(400, {"erreur": "configuration"})
            if cfg != depot.charger():
                depot.enregistrer(cfg, "interface")
            _ecrire(depot.racine / "donnees.json", don)
            return self._json(200, {"ok": True})

    return Gestionnaire


def main(argv=None):
    a = argparse.ArgumentParser(description="Lance JARVIS générique sur cet ordinateur.")
    a.add_argument("--port", type=int, default=8770)
    a.add_argument("--donnees", help="dossier des données (par défaut ~/.jarvis-generique)")
    a.add_argument("--sans-navigateur", action="store_true")
    o = a.parse_args(argv)
    depot = Depot(o.donnees)
    serveur = ThreadingHTTPServer(("127.0.0.1", o.port), fabrique(depot))
    adresse = f"http://127.0.0.1:{o.port}/interface/?local=1"
    print(f"JARVIS générique : {adresse}\nDonnées : {depot.racine}\nArrêter : Ctrl+C")
    if not o.sans_navigateur:
        webbrowser.open(adresse)
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
