"""
AUTO-DIAGNOSTIC de toutes les briques : une ligne par brique (ok / alerte + quoi faire).
    python jarvis.py diagnostic            (mode DEMO : sources factices)
    python jarvis.py diagnostic --reel     (sur le PC, avec les vraies sources)
Toute brique en alerte part en notification « à voir » (une fois par jour) via le notifieur.
"""

from noyau import reglages


def _essai(nom, f):
    try:
        r = f()
        return {"brique": nom, "ok": bool(r.get("ok")), "detail": r}
    except Exception as e:
        return {"brique": nom, "ok": False, "detail": {"erreur": f"{type(e).__name__}: {str(e)[:120]}"}}


def briques(reel=False, racine=None):
    from interface import voix
    from modules.bus.bus import Bus, dossier_bus
    from modules.notifications.notifieur import notifieur_par_defaut
    from modules.sante.module import source as source_sante
    from noyau import coffre_secrets
    from noyau.benchmark_modeles import modele_des_niveaux
    base = reglages.dossier_donnees() if racine is None else racine
    mode = "REEL" if reel else "DEMO"
    res = [
        _essai("secrets (gestionnaire d'identifiants)", lambda: {"ok": True, "ou": coffre_secrets.ou()}),
        _essai("IA locale (niveaux 2 à 4)", lambda: {"ok": bool(modele_des_niveaux()), "modele": modele_des_niveaux() or "banc d'essai à lancer : python jarvis.py modeles benchmark"}),
        _essai("notifications", lambda: notifieur_par_defaut(base / "notifications", mode).diagnostic()),
        _essai("santé", lambda: source_sante(mode).diagnostic()),
        _essai("voix", lambda: voix.voix_factice(lambda t: t).diagnostic()),
    ]
    if reel:
        res.append(_essai("bus iCloud (iPhone)", lambda: Bus(dossier_bus(), base / "sommeil").diagnostic()))
    return res


def afficher(liste):
    for b in liste:
        print(("✅ " if b["ok"] else "⚠ ") + b["brique"] + ("" if b["ok"] else f" — {b['detail']}"))
    return all(b["ok"] for b in liste)
