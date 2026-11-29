"""
Sources de SANTÉ (sensibles, traitées 100 % en local ; jamais vers un service cloud, un événement, un journal, le dépôt).

- SanteFactice    : demo/donnees/sante.json (FICTIF) ;
- SanteExportJSON : l'export JSON automatique de l'appli iPhone « Health Auto Export » (automatisation quotidienne),
                    déposé dans le dossier iCloud « bus/sante ». Autorisation Santé à donner UNE fois sur l'iPhone.
                    Option REST de l'appli : désactivée par défaut (réglage sante_source = rest pour l'activer).

Les séances d'entraînement de l'iPhone ne disent pas quels muscles ont travaillé : une table de correspondance
(réglage sante_correspondances, JSON {"mot du nom de la séance": {"groupe": volume}}) les traduit ; sinon « corps entier ».
"""

import json
from pathlib import Path

DEPOT = Path(__file__).resolve().parents[2]
CORPS_ENTIER = {"jambes": 3, "pectoraux": 2, "dos": 2, "epaules": 1, "bras": 1, "abdos": 1}
CORRESPONDANCES = {"jambes": {"jambes": 7, "abdos": 2}, "leg": {"jambes": 7, "abdos": 2}, "haut": {"pectoraux": 4, "dos": 4, "bras": 3, "epaules": 2},
                   "upper": {"pectoraux": 4, "dos": 4, "bras": 3, "epaules": 2}, "course": {"jambes": 4}, "running": {"jambes": 4},
                   "vélo": {"jambes": 4}, "cycling": {"jambes": 4}}


class SourceSante:
    def lire(self):
        """{"jours": [{date, sommeil_h, fc_repos, hrv, pas}], "seances": [{date, groupes, intensite}]}"""
        raise NotImplementedError

    def diagnostic(self):
        try:
            d = self.lire()
            return {"ok": bool(d["jours"]), "jours": len(d["jours"]), "dernier": d["jours"][-1]["date"] if d["jours"] else None}
        except Exception as e:
            return {"ok": False, "erreur": type(e).__name__}


class SanteFactice(SourceSante):
    def __init__(self, fichier=None):
        self.fichier = Path(fichier or DEPOT / "demo/donnees/sante.json")

    def lire(self):
        d = json.loads(self.fichier.read_text(encoding="utf-8"))
        return {"jours": d["jours"], "seances": d["seances"]}


def _num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


class SanteExportJSON(SourceSante):
    """Lit tous les fichiers *.json d'un dossier (le plus récent l'emporte pour un même jour)."""
    METRIQUES = {"sleep_analysis": "sommeil_h", "resting_heart_rate": "fc_repos", "heart_rate_variability": "hrv",
                 "heart_rate_variability_sdnn": "hrv", "step_count": "pas"}

    def __init__(self, dossier, correspondances=None):
        self.dossier = Path(dossier)
        self.corr = dict(CORRESPONDANCES, **(correspondances or {}))

    def _groupes(self, nom):
        n = (nom or "").lower()
        for mot, g in sorted(self.corr.items(), key=lambda x: -len(x[0])):
            if mot in n:
                return dict(g)
        return dict(CORPS_ENTIER)

    def lire(self):
        jours, seances = {}, []
        for f in sorted(self.dossier.glob("*.json"), key=lambda p: p.stat().st_mtime):
            try:
                d = json.loads(f.read_text(encoding="utf-8")).get("data", {})
            except (json.JSONDecodeError, AttributeError):
                continue
            for m in d.get("metrics", []):
                cle = self.METRIQUES.get(m.get("name"))
                if not cle:
                    continue
                for p in m.get("data", []):
                    date = str(p.get("date", ""))[:10]
                    if len(date) != 10:
                        continue
                    v = _num(p.get("asleep", p.get("totalSleep", p.get("qty"))))
                    if v is None:
                        continue
                    j = jours.setdefault(date, {"date": date})
                    j[cle] = round(v, 2) if cle != "pas" else int(j.get("pas", 0) + v)
            for w in d.get("workouts", []):
                debut = str(w.get("start", ""))
                duree = _num((w.get("duration") or {}).get("qty") if isinstance(w.get("duration"), dict) else w.get("duration")) or 0
                if len(debut) >= 10:
                    minutes = duree / 60 if duree > 300 else duree       # secondes ou minutes selon la version de l'export
                    seances.append({"date": debut[:10], "groupes": self._groupes(w.get("name")), "intensite": 3 if minutes >= 60 else 2})
        return {"jours": [jours[k] for k in sorted(jours)], "seances": sorted(seances, key=lambda s: s["date"])}
