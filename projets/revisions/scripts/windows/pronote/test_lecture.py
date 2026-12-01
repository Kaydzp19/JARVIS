"""
Vrai test de LECTURE de Pronote (sur ton PC, dans l'environnement isolé). Rapport : ~/.jarvis/pronote/rapport-test.txt

N'affiche que des nombres. Jamais une note, une moyenne, une appréciation, un contenu de cours ni un secret.
Rien n'est écrit sur Pronote (le connecteur n'a aucune méthode d'écriture).
"""

import sys
import traceback
from datetime import date, datetime, timedelta
from pathlib import Path

RACINE = Path(__file__).resolve().parents[5]
sys.path.insert(0, str(RACINE))

from noyau import coffre_secrets, reglages  # noqa: E402

lignes = []


def dire(ok, texte, conseil=None):
    marque = {True: "✓", False: "✗", None: "⚠"}[ok]
    lignes.append(f"{marque} {texte}" + (f"\n    → {conseil}" if conseil else ""))
    print(lignes[-1])


def cause(e):
    m = coffre_secrets.nettoyer(f"{type(e).__name__} : {e}")
    t = m.lower()
    if "pas encore connecté" in t or "qr" in t:
        return m, "Fais d'abord la connexion par QR code : projets/revisions/scripts/pronote/connexion_qr.md"
    if any(x in t for x in ("connection", "timeout", "name resolution", "network", "urlopen", "injoignable")):
        return m, "Problème de réseau : vérifie Internet, puis réessaie (ou plus tard si Pronote est en maintenance)."
    if any(x in t for x in ("expired", "expir", "refus", "jeton", "token", "credentials", "login")):
        return m, "Connexion refusée ou jeton expiré : refais la connexion par QR code (le QR code expire vite)."
    if "pronotepy" in t:
        return m, "pronotepy manque : lance projets/revisions/scripts/windows/pronote/installer.ps1."
    return m, "Cause inconnue : garde ce rapport (il ne contient aucun secret) et demande de l'aide."


def main(argv):
    lignes.append(f"Test de lecture Pronote — {datetime.now().isoformat(timespec='seconds')}")
    try:
        import pronotepy
        dire(True, f"pronotepy {getattr(pronotepy, '__version__', '?')} disponible")
    except ImportError:
        dire(False, "pronotepy introuvable", "lance projets/revisions/scripts/windows/pronote/installer.ps1 puis tester.ps1 (qui utilise l'environnement isolé)")
        return fin(1)
    if not coffre_secrets.existe("pronote"):
        dire(False, "pas d'identifiants enregistrés", "fais la connexion par QR code : projets/revisions/scripts/pronote/connexion_qr.md")
        return fin(1)
    from projets.revisions.pronote.reel import PronoteReel
    src = PronoteReel()
    try:
        src.client()
        dire(True, "connexion par jeton réussie ; nouveau jeton ré-enregistré dans ~/.jarvis/secrets (jamais affiché)")
    except Exception as e:
        m, c = cause(e)
        dire(False, f"connexion impossible ({m})", c)
        return fin(1)
    jour = date.today()
    du, au = (jour - timedelta(days=70)).isoformat(), (jour + timedelta(days=21)).isoformat()
    lectures = [("devoirs", lambda: src.lire_devoirs(jour.isoformat(), au)), ("contrôles à venir", lambda: src.lire_evaluations(jour.isoformat(), au)),
                ("notes", src.lire_notes), ("cours (emploi du temps, 3 semaines)", lambda: src.lire_emploi_du_temps(jour.isoformat(), au)),
                ("contenus de cours (2 mois)", lambda: src.lire_contenu_cours(du, jour.isoformat())),
                ("pièces jointes (2 mois)", lambda: src.lire_pieces_jointes(du, jour.isoformat())), ("informations", src.lire_informations),
                ("absences", src.lire_absences)]
    tous_ok = True
    for nom, f in lectures:
        try:
            x = f()
            detail = ""
            if nom.startswith("contrôles"):
                detail = f" (dont {sum(1 for e in x if e.get('incertain'))} déduit(s) d'un devoir, ⚠ à vérifier ; type d'épreuve jamais inventé)"
            if nom.startswith("cours"):
                detail = f" (dont {sum(1 for e in x if e.get('statut') == 'annulé')} annulé(s))"
            dire(True if x else None, f"{nom} : {len(x)}{detail}", None if x else "zéro : normal s'il n'y en a pas, sinon dis-le-moi")
        except Exception as e:
            tous_ok = False
            m, c = cause(e)
            dire(False, f"{nom} : lecture impossible ({m})", c)
            lignes.append("    détail technique : " + coffre_secrets.nettoyer(traceback.format_exc().splitlines()[-1]))
    if "--enregistrer" in argv:
        from projets.revisions.pronote.source import enregistrer
        f = enregistrer(src, du, au, reglages.dossier_donnees() / "pronote" / "enregistrements")
        dire(True, f"lecture enregistrée (locale, rejouable) : {f}")
    if "--synchro" in argv:
        from projets.revisions.pronote import synchro
        r = synchro.synchroniser(src, datetime.now().strftime("%Y-%m-%dT%H:%M"), "manuel")
        dire(r["statut"] == "ok", f"première synchro : {r.get('message', r['statut'])}")
    return fin(0 if tous_ok else 1)


def fin(code):
    f = reglages.dossier_donnees() / "pronote" / "rapport-test.txt"
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text("\n".join(lignes) + "\n", encoding="utf-8")
    print(f"\nRapport : {f}")
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
