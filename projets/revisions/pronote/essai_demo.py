"""Essai sur le serveur de démonstration public de Pronote (élève inventé)."""
import datetime
import tempfile

import pronotepy
from pronote import adresse_sure, lire

c = pronotepy.Client("https://demo.index-education.net/pronote/eleve.html", "demonstration", "pronotevs")
t = datetime.date.today()
with tempfile.TemporaryDirectory() as d:
    r = lire(c, t - datetime.timedelta(days=30), t + datetime.timedelta(days=14), d)
    print({k: len(v) for k, v in r.items() if isinstance(v, list)})
    assert r["cours"] and r["notes"]
    print({"annules": sum(x["annule"] for x in r["cours"]), "changes": sum(x["change"] for x in r["cours"]), "informations": r["informations"], "messages": r["messages"]})
    connues = [x["cle"] for x in r["contenus"] + r["pieces"]]
    n = lire(c, t - datetime.timedelta(days=30), t + datetime.timedelta(days=14), d, connues)
    assert not n["contenus"] and not n["pieces"], "rien n'est repris deux fois"
for u in ("http://x.fr/pronote", "https://a:b@x.fr/", "file:///c:/x"):
    try:
        adresse_sure(u)
        raise SystemExit("adresse acceptée : " + u)
    except ValueError:
        pass
print("OK")
