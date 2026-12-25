"""Essais : dans un serveur d'agenda vide, un calendrier avec un bloc de 2 h chaque jour à 17 h, à partir de demain."""
import base64
import datetime
import sys
import time
import urllib.error
import urllib.request

base, ouvrir = sys.argv[1], urllib.request.build_opener(urllib.request.ProxyHandler({})).open


def demander(methode, chemin, corps=""):
    q = urllib.request.Request(base + chemin, data=corps.encode(), method=methode, headers={"Authorization": "Basic " + base64.b64encode(b"k:m").decode()})
    for _ in range(100):
        try:
            return ouvrir(q).status
        except urllib.error.HTTPError:
            raise
        except OSError:  # le serveur démarre
            time.sleep(0.1)
    raise SystemExit("serveur absent")


demander("MKCALENDAR", "k/blocs/")
t = datetime.datetime.now().replace(hour=17, minute=0, second=0) + datetime.timedelta(days=1)
z = lambda x: x.astimezone(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
demander("PUT", "k/blocs/b.ics", "\r\n".join(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:x", "BEGIN:VEVENT", "UID:b", "DTSTAMP:20260101T000000Z", "DTSTART:" + z(t), "DTEND:" + z(t + datetime.timedelta(hours=2)), "RRULE:FREQ=DAILY", "SUMMARY:Bloc", "END:VEVENT", "END:VCALENDAR", ""]))
