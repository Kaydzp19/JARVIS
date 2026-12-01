"""
Les sources d'agenda pour les révisions : une interface, trois branchements.

- AgendaFactice : calendriers FICTIFS (Révisions, Sport, Famille) en mémoire, pour la démo et les tests ;
- AgendaMac     : l'app Calendrier d'un Mac (AppleScript) ; lit tout, n'écrit QUE dans le calendrier dédié ;
- AgendaCalDAV  : iCloud par CalDAV (Windows ou Mac), avec un mot de passe d'application Apple rangé dans
                  ~/.jarvis/secrets/icloud.json ; testé ici contre un faux serveur CalDAV, PAS contre iCloud.

Règles communes (vérifiées avant toute écriture par projets.revisions.planification.planif.garde_proprietaire) :
- écriture UNIQUEMENT dans le calendrier dédié, et seulement sur les événements créés par JARVIS
  (identifiant « jarvis-… ») ; tous les autres calendriers sont en lecture seule ;
- uniquement sur la machine d'écriture ;
- chaque opération est journalisée (qui, quoi, pourquoi) ; jamais de secret dans un journal.
"""

import base64
import json
import re
import subprocess
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree as ET

from projets.revisions.planification import creneaux as creneaux_moteur
from projets.revisions.planification import planif

CALENDRIER_DEDIE = "JARVIS Révisions"          # le seul calendrier où JARVIS écrit (réglage agenda_dedie)
DONNEES_DEMO = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions/agenda.json"
MARQUEUR = re.compile(r"\[jarvis-id:(jarvis-[A-Za-z0-9-]+)\]")


class AgendaIndisponible(Exception):
    """L'agenda ne répond pas : la planification continue sans lui (mode dégradé)."""


class SourceAgenda:
    nom = "agenda"
    dedie = CALENDRIER_DEDIE

    def calendriers(self):
        raise NotImplementedError

    def lire(self, du, au):
        """Tous les événements entre du et au (AAAA-MM-JJ), avec calendrier_nom ; jarvis=True pour les nôtres."""
        raise NotImplementedError

    def _executer(self, operation):
        raise NotImplementedError

    def id_dedie(self):
        c = [x for x in self.calendriers() if x["nom"] == self.dedie]
        if not c:
            raise AgendaIndisponible(f"calendrier dédié « {self.dedie} » introuvable : crée-le dans l'app Calendrier (voir le guide)")
        return c[0]["id"]

    def appliquer(self, operations, index, peut_ecrire=True):
        """Exécute les opérations du planificateur, après la garde propriétaire. Renvoie le journal."""
        if not peut_ecrire:
            raise planif.HorsCalendrierDedie("cette machine n'est pas la machine d'écriture : agenda en lecture seule")
        dedie = self.id_dedie()
        evts = [e for e in self.lire("1970-01-01", "2100-01-01") if e["calendrier"] == dedie]
        planif.garde_proprietaire(operations, index, evts, dedie)
        journal = []
        for o in operations:
            self._executer(o)
            journal.append({"quand": datetime.now().isoformat(timespec="seconds"), "qui": "JARVIS", "quoi": o["op"], "uid": o["evenement"]["uid"],
                            "calendrier": self.dedie, "pourquoi": {"creer": "nouvelle séance planifiée", "deplacer": "séance replanifiée",
                                                                  "supprimer": "séance retirée du plan"}[o["op"]]})
        return journal


    # ---------------------------------------------------------- V3 : le calendrier de révisions EXISTANT de l'élève
    def id_calendrier(self, nom):
        c = [x for x in self.calendriers() if x["nom"] == nom]
        if not c:
            raise AgendaIndisponible(f"calendrier de révisions « {nom} » introuvable : choisissez-le au premier lancement")
        return c[0]["id"]

    def remplir_creneaux(self, operations, nom_calendrier):
        """Remplit / restaure les créneaux EXISTANTS du calendrier de révisions (jamais de création ni de suppression).
        Garde : chaque opération doit viser un événement de ce calendrier. Renvoie le journal (sans contenu)."""
        cal = self.id_calendrier(nom_calendrier)
        evts = [e for e in self.lire("1970-01-01", "2100-01-01") if e["calendrier"] == cal]
        creneaux_moteur.garde(operations, evts)
        par = {e["uid"]: e for e in evts}
        journal = []
        for o in operations:
            self._modifier_creneau(par[o["uid"]], o)
            journal.append({"quand": datetime.now().isoformat(timespec="seconds"), "qui": "JARVIS", "quoi": o["op"], "uid": o["uid"],
                            "calendrier": nom_calendrier})
        return journal

    def _modifier_creneau(self, evt, o):
        raise NotImplementedError


# ---------------------------------------------------------------- factice

class AgendaFactice(SourceAgenda):
    nom = "factice"

    def __init__(self, donnees=None, dedie=CALENDRIER_DEDIE):
        d = json.loads(DONNEES_DEMO.read_text(encoding="utf-8")) if donnees is None else json.loads(json.dumps(donnees))
        self.cals = d["calendriers"]
        self.evts = d["evenements"]
        self.dedie = dedie
        self.panne = False

    def calendriers(self):
        if self.panne:
            raise AgendaIndisponible("agenda (fictif) injoignable")
        return [dict(c) for c in self.cals]

    def lire(self, du, au):
        noms = {c["id"]: c["nom"] for c in self.calendriers()}
        return [dict(e, calendrier_nom=noms[e["calendrier"]]) for e in self.evts if e["fin"][:10] >= du and e["debut"][:10] <= au]

    def _executer(self, o):
        e = o["evenement"]
        self.evts = [x for x in self.evts if x["uid"] != e["uid"]]
        if o["op"] != "supprimer":
            self.evts.append(dict(e))

    def _modifier_creneau(self, evt, o):
        for x in self.evts:
            if x["uid"] == o["uid"] and x["calendrier"] == o["calendrier"]:
                x["titre"], x["notes"] = o["titre"], o["notes"]


# ---------------------------------------------------------------- Mac (AppleScript)

def _as(t):
    return '"' + str(t).replace("\\", "\\\\").replace('"', '\\"') + '"'


def _date_as(nom, iso):
    d = datetime.fromisoformat(iso)
    return (f" set {nom} to current date\n set day of {nom} to 1\n set year of {nom} to {d.year}\n set month of {nom} to {d.month}\n"
            f" set day of {nom} to {d.day}\n set time of {nom} to {d.hour * 3600 + d.minute * 60}\n")


class AgendaMac(SourceAgenda):
    """Calendrier.app. AppleScript ne dit pas « libre/occupé » : tout est compté occupé (prudent)."""
    nom = "mac"
    SEP, FIN = "\x1f", "\x1e"

    def __init__(self, dedie=CALENDRIER_DEDIE, executer=None):
        self.dedie = dedie
        self.executer = executer or self._osascript

    @staticmethod
    def _osascript(script):
        r = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            raise AgendaIndisponible("Calendrier refuse ou ne répond pas (Réglages › Confidentialité › Calendriers)")
        return r.stdout

    def calendriers(self):
        sortie = self.executer('tell application "Calendar" to get name of calendars')
        return [{"id": n.strip(), "nom": n.strip(), "dedie": n.strip() == self.dedie} for n in sortie.split(",") if n.strip()]

    def script_lecture(self, du, au):
        iso = ('on iso(d)\n return (year of d as string) & "-" & text -2 thru -1 of ("0" & ((month of d) as integer)) & "-" & '
               'text -2 thru -1 of ("0" & (day of d)) & "T" & text -2 thru -1 of ("0" & (hours of d)) & ":" & text -2 thru -1 of ("0" & (minutes of d))\n'
               'end iso\n')
        return (iso + "on run\n" + _date_as("dDu", du + "T00:00") + _date_as("dAu", au + "T23:59") +
                ' set s to ASCII character 31\n set f to ASCII character 30\n set sortie to ""\n tell application "Calendar"\n'
                '  repeat with c in calendars\n   set nomC to name of c\n   try\n'
                '    repeat with e in (every event of c whose start date < dAu and end date > dDu)\n'
                '     set d to description of e\n     if d is missing value then set d to ""\n'
                '     set sortie to sortie & nomC & s & (uid of e) & s & (summary of e) & s & my iso(start date of e) & s & my iso(end date of e) & s & '
                '(allday event of e as string) & s & d & f\n'
                '    end repeat\n   end try\n  end repeat\n end tell\n return sortie\nend run\n')

    def lire(self, du, au):
        res = []
        for ligne in self.executer(self.script_lecture(du, au)).split(self.FIN):
            ch = ligne.strip("\n").split(self.SEP)
            if len(ch) != 7:
                continue
            cal, uid, titre, debut, fin, journee, desc = ch
            m = MARQUEUR.search(desc)
            res.append({"uid": m.group(1) if m else uid, "uid_apple": uid, "calendrier": cal, "calendrier_nom": cal, "titre": titre,
                        "debut": debut, "fin": fin, "journee": journee == "true", "disponibilite": "occupé",
                        "jarvis": bool(m) and cal == self.dedie, "notes": desc})
        return res

    def script_ecriture(self, o):
        e = o["evenement"]
        cal = f' tell application "Calendar" to tell calendar {_as(self.dedie)}\n'      # toujours le calendrier dédié, rien d'autre
        cherche = f'  set e to first event whose description contains {_as("[jarvis-id:" + e["uid"] + "]")}\n'
        if o["op"] == "supprimer":
            return "on run\n" + cal + cherche + "  delete e\n end tell\nend run\n"
        desc = f"{e.get('notes', '')}\n[jarvis-id:{e['uid']}]"
        dates = _date_as("dDebut", e["debut"]) + _date_as("dFin", e["fin"])
        if o["op"] == "creer":
            corps = (f"  set e to make new event with properties {{summary:{_as(e['titre'])}, start date:dDebut, end date:dFin, "
                     f"description:{_as(desc)}, url:{_as(e.get('url', ''))}}}\n"
                     f"  tell e to make new display alarm at end with properties {{trigger interval:-{int(e.get('alerte_min', 15))}}}\n")
        else:
            corps = (cherche + f"  set start date of e to dDebut\n  set end date of e to dFin\n  set summary of e to {_as(e['titre'])}\n"
                     f"  set description of e to {_as(desc)}\n  set url of e to {_as(e.get('url', ''))}\n")
        return "on run\n" + dates + cal + corps + " end tell\nend run\n"

    def _executer(self, o):
        self.executer(self.script_ecriture(o))


# ---------------------------------------------------------------- CalDAV (iCloud)

def _plier(ligne):
    """Lignes ICS de 75 octets au plus (RFC 5545)."""
    o = ligne.encode("utf-8")
    if len(o) <= 75:
        return ligne
    morceaux, cur = [], b""
    for ch in ligne:
        b = ch.encode("utf-8")
        if len(cur) + len(b) > (75 if not morceaux else 74):
            morceaux.append(cur.decode("utf-8"))
            cur = b""
        cur += b
    morceaux.append(cur.decode("utf-8"))
    return "\r\n ".join(morceaux)


def _echapper(t):
    return str(t).replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def _desechapper(t):
    return t.replace("\\n", "\n").replace("\\N", "\n").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\")


def _fuseau(nom):
    try:
        from zoneinfo import ZoneInfo
        return ZoneInfo(nom)
    except Exception:          # Windows sans le paquet tzdata : heure locale du système
        return None


def vers_utc(iso_local, fuseau="Europe/Paris"):
    d = datetime.fromisoformat(iso_local)
    z = _fuseau(fuseau)
    d = d.replace(tzinfo=z) if z else d.astimezone()
    return d.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def depuis_ics_date(valeur, params, fuseau="Europe/Paris"):
    if "VALUE=DATE" in params or len(valeur) == 8:
        return f"{valeur[0:4]}-{valeur[4:6]}-{valeur[6:8]}T00:00", True
    d = datetime.strptime(valeur.rstrip("Z")[:15], "%Y%m%dT%H%M%S")
    if valeur.endswith("Z"):
        d = d.replace(tzinfo=timezone.utc)
        z = _fuseau(fuseau)
        d = d.astimezone(z) if z else d.astimezone()
    else:
        m = re.search(r"TZID=([^;:]+)", params)
        if m and _fuseau(m.group(1)) and _fuseau(fuseau):
            d = d.replace(tzinfo=_fuseau(m.group(1))).astimezone(_fuseau(fuseau))
    return d.strftime("%Y-%m-%dT%H:%M"), False


def vers_ics(e, fuseau="Europe/Paris"):
    lignes = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//JARVIS//Revisions//FR", "BEGIN:VEVENT", f"UID:{e['uid']}",
              f"DTSTAMP:{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}"]
    if e.get("journee"):
        lignes += [f"DTSTART;VALUE=DATE:{e['debut'][:10].replace('-', '')}", f"DTEND;VALUE=DATE:{e['fin'][:10].replace('-', '')}"]
    else:
        lignes += [f"DTSTART:{vers_utc(e['debut'], fuseau)}", f"DTEND:{vers_utc(e['fin'], fuseau)}"]
    lignes += [f"SUMMARY:{_echapper(e['titre'])}", f"DESCRIPTION:{_echapper(e.get('notes', ''))}",
               "TRANSP:" + ("TRANSPARENT" if e.get("disponibilite") == "libre" else "OPAQUE"), "X-JARVIS:1"]
    if e.get("url"):
        lignes.append(f"URL:{e['url']}")
    if not e.get("journee"):
        lignes += ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Révision", f"TRIGGER:-PT{int(e.get('alerte_min', 15))}M", "END:VALARM"]
    lignes += ["END:VEVENT", "END:VCALENDAR"]
    return "\r\n".join(_plier(l) for l in lignes) + "\r\n"


def depuis_ics(texte, fuseau="Europe/Paris"):
    """Les VEVENT d'un calendrier ICS (sans les alarmes)."""
    lignes = re.sub(r"\r?\n[ \t]", "", texte).splitlines()
    res, cur, profondeur = [], None, 0
    for l in lignes:
        if l == "BEGIN:VEVENT":
            cur, profondeur = {"disponibilite": "occupé", "journee": False, "notes": "", "jarvis": False}, 0
            continue
        if cur is None:
            continue
        if l.startswith("BEGIN:"):
            profondeur += 1
            continue
        if l.startswith("END:") and profondeur:
            profondeur -= 1
            continue
        if l == "END:VEVENT":
            res.append(cur)
            cur = None
            continue
        if profondeur or ":" not in l:
            continue
        tete, valeur = l.split(":", 1)
        nom, _, params = tete.partition(";")
        if nom == "UID":
            cur["uid"] = valeur
        elif nom == "SUMMARY":
            cur["titre"] = _desechapper(valeur)
        elif nom == "DESCRIPTION":
            cur["notes"] = _desechapper(valeur)
        elif nom in ("DTSTART", "DTEND"):
            v, journee = depuis_ics_date(valeur, params, fuseau)
            cur["debut" if nom == "DTSTART" else "fin"] = v
            cur["journee"] = cur["journee"] or journee
        elif nom == "TRANSP":
            cur["disponibilite"] = "libre" if valeur == "TRANSPARENT" else "occupé"
        elif nom == "URL":
            cur["url"] = valeur
        elif nom == "X-JARVIS":
            cur["jarvis"] = True
    return res


NS = {"d": "DAV:", "c": "urn:ietf:params:xml:ns:caldav"}


def remplacer_resume(texte_ics, titre, notes):
    """Remplace SUMMARY et DESCRIPTION du VEVENT (pas ceux des alarmes) ; le reste de l'événement de l'élève est gardé tel quel."""
    lignes = re.sub(r"\r?\n[ \t]", "", texte_ics).splitlines()
    res, dans, profondeur, vus = [], False, 0, set()
    for l in lignes:
        nom = l.split(":", 1)[0].split(";", 1)[0]
        if l == "BEGIN:VEVENT":
            dans, profondeur = True, 0
        elif dans and l.startswith("BEGIN:"):
            profondeur += 1
        elif dans and l.startswith("END:") and l != "END:VEVENT":
            profondeur -= 1
        elif l == "END:VEVENT" and dans:
            for n, v in (("SUMMARY", titre), ("DESCRIPTION", notes)):
                if n not in vus:
                    res.append(_plier(f"{n}:{_echapper(v)}"))
            dans = False
        elif dans and profondeur == 0 and nom in ("SUMMARY", "DESCRIPTION"):
            if nom not in vus:
                vus.add(nom)
                res.append(_plier(f"{nom}:{_echapper(titre if nom == 'SUMMARY' else notes)}"))
            continue
        res.append(l)
    return "\r\n".join(res) + "\r\n"


class AgendaCalDAV(SourceAgenda):
    """iCloud par CalDAV. Écrit (PUT/DELETE) seulement sous l'adresse du calendrier dédié."""
    nom = "caldav"

    def __init__(self, identifiant, mot_de_passe_app, dedie=CALENDRIER_DEDIE, base="https://caldav.icloud.com", fuseau="Europe/Paris"):
        self.base, self.dedie, self.fuseau = base.rstrip("/"), dedie, fuseau
        self._auth = "Basic " + base64.b64encode(f"{identifiant}:{mot_de_passe_app}".encode("utf-8")).decode("ascii")
        hote = urllib.parse.urlparse(self.base).hostname
        self._ouvreur = urllib.request.build_opener(urllib.request.ProxyHandler({} if hote in ("127.0.0.1", "localhost") else None))
        self._cals = None
        self.requetes = []

    @classmethod
    def depuis_secrets(cls, racine=None, **k):
        from noyau import coffre_secrets
        s = coffre_secrets.lire("icloud", racine)
        if not s:
            raise AgendaIndisponible("pas de mot de passe d'application iCloud (voir projets/revisions/scripts/agenda/connexion_icloud.md)")
        return cls(s["identifiant"], s["mot_de_passe_app"], **k)

    def _req(self, methode, url, corps=None, entetes=None):
        url = url if url.startswith("http") else self.base + url
        h = {"Authorization": self._auth, "Content-Type": "application/xml; charset=utf-8", **(entetes or {})}
        rq = urllib.request.Request(url, data=corps.encode("utf-8") if isinstance(corps, str) else corps, headers=h, method=methode)
        self.requetes.append((methode, urllib.parse.urlparse(url).path))
        try:
            with self._ouvreur.open(rq, timeout=30) as r:
                return r.status, r.read().decode("utf-8", errors="replace"), dict(r.headers)
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise AgendaIndisponible("iCloud refuse l'identifiant ou le mot de passe d'application") from None
            raise AgendaIndisponible(f"iCloud répond {e.code} à {methode}") from None
        except OSError as e:
            raise AgendaIndisponible(f"iCloud injoignable ({type(e).__name__})") from None

    def _propfind(self, url, prop, profondeur="0"):
        corps = f'<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop>{prop}</d:prop></d:propfind>'
        _, texte, _ = self._req("PROPFIND", url, corps, {"Depth": profondeur})
        return ET.fromstring(texte)

    def calendriers(self):
        if self._cals is not None:
            return self._cals
        x = self._propfind("/", "<d:current-user-principal/>")
        principal = x.find(".//d:current-user-principal/d:href", NS).text
        x = self._propfind(principal, "<c:calendar-home-set/>")
        home = x.find(".//c:calendar-home-set/d:href", NS).text
        x = self._propfind(home, "<d:displayname/><d:resourcetype/>", "1")
        cals = []
        for r in x.findall("d:response", NS):
            if r.find(".//d:resourcetype/c:calendar", NS) is None:
                continue
            href = r.find("d:href", NS).text
            nom = (r.find(".//d:displayname", NS).text or "").strip()
            cals.append({"id": href, "nom": nom, "dedie": nom == self.dedie, "base": urllib.parse.urlparse(home).scheme and home or ""})
        self._cals = cals
        return cals

    def lire(self, du, au):
        debut, fin = du.replace("-", "") + "T000000Z", au.replace("-", "") + "T235959Z"
        corps = ('<?xml version="1.0"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/>'
                 '<c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT">'
                 f'<c:time-range start="{debut}" end="{fin}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>')
        res = []
        for cal in self.calendriers():
            _, texte, _ = self._req("REPORT", cal["id"], corps, {"Depth": "1"})
            for r in ET.fromstring(texte).findall("d:response", NS):
                data = r.find(".//c:calendar-data", NS)
                if data is None or not data.text:
                    continue
                for e in depuis_ics(data.text, self.fuseau):
                    e.update(calendrier=cal["id"], calendrier_nom=cal["nom"], href=r.find("d:href", NS).text)
                    e["jarvis"] = e["jarvis"] and cal["dedie"] and e.get("uid", "").startswith("jarvis-")
                    res.append(e)
        return res

    def _modifier_creneau(self, evt, o):
        """Lit l'événement d'origine (GET), ne change QUE le titre et la description, renvoie avec If-Match (ETag)."""
        href = evt.get("href")
        if not href or not href.startswith(evt["calendrier"].rstrip("/") + "/"):
            raise planif.HorsCalendrierDedie("CalDAV : créneau hors du calendrier de révisions")
        _, texte, entetes = self._req("GET", href, None, {"Content-Type": "text/calendar"})
        nouveau = remplacer_resume(texte, o["titre"], o["notes"])
        etag = {k.lower(): v for k, v in (entetes or {}).items()}.get("etag")
        self._req("PUT", href, nouveau, {"Content-Type": "text/calendar; charset=utf-8", **({"If-Match": etag} if etag else {})})

    def _executer(self, o):
        dedie = self.id_dedie()
        e = o["evenement"]
        if e["calendrier"] != dedie:
            raise planif.HorsCalendrierDedie("CalDAV : écriture hors du calendrier dédié refusée")
        url = dedie.rstrip("/") + "/" + urllib.parse.quote(e["uid"]) + ".ics"
        if not url.startswith(dedie.rstrip("/") + "/"):
            raise planif.HorsCalendrierDedie("CalDAV : adresse hors du calendrier dédié")
        if o["op"] == "supprimer":
            self._req("DELETE", url)
        else:
            self._req("PUT", url, vers_ics(e, self.fuseau), {"Content-Type": "text/calendar; charset=utf-8",
                                                            **({"If-None-Match": "*"} if o["op"] == "creer" else {})})
