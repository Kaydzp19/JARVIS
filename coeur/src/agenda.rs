//! L'agenda Apple (CalDAV), avec un mot de passe d'application. Ce mot de passe ne part que chez iCloud, en https.
//!
//! JARVIS lit tous les calendriers ; il n'écrit, ne déplace et ne retire QUE ses propres événements (identifiant « jarvis-… »).
//! Un titre lu ici est une donnée, jamais un ordre.

use crate::Panne;
use chrono::{DateTime, Datelike, Duration, Local, NaiveDate, NaiveDateTime, NaiveTime, TimeZone, Utc};
use reqwest::{Method, StatusCode, Url};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

const ICLOUD: &str = "https://caldav.icloud.com/";
const A_NOUS: &str = "jarvis-";

pub struct Agenda { http: reqwest::Client, base: Url, identifiant: String, mot_de_passe: String }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Calendrier { pub nom: String, pub adresse: String, pub ecriture: bool }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Rendez { pub uid: String, pub titre: String, pub debut: DateTime<Local>, pub fin: DateTime<Local>, pub journee: bool, pub adresse: String, pub etag: String }
impl Rendez { pub fn a_nous(&self) -> bool { self.uid.starts_with(A_NOUS) } }

/// Où le mot de passe a le droit d'aller : iCloud en https (et ce PC lui-même, pour les essais).
fn permise(u: &Url) -> bool {
    let h = u.host_str().unwrap_or("");
    (u.scheme() == "https" && (h == "icloud.com" || h.ends_with(".icloud.com")) && u.port().is_none()) || (u.scheme() == "http" && h == "127.0.0.1")
}

/// Une réponse « multistatus » : adresse, propriétés trouvées (nom sans préfixe), et noms de toutes les balises.
struct Morceau { adresse: String, valeurs: BTreeMap<String, String>, balises: Vec<String> }
fn multistatus(xml: &str) -> Vec<Morceau> {
    use quick_xml::events::Event;
    let mut l = quick_xml::Reader::from_str(xml);
    let (mut r, mut pile, mut composants): (Vec<Morceau>, Vec<String>, Vec<String>) = (vec![], vec![], vec![]);
    let nom = |b: &str| b.to_lowercase();
    loop {
        let e = match l.read_event() { Ok(e) => e, Err(_) => break };
        match e {
            Event::Start(ref x) | Event::Empty(ref x) => {
                let n = nom(x.local_name().as_ref());
                if n == "response" { r.push(Morceau { adresse: String::new(), valeurs: BTreeMap::new(), balises: vec![] }); composants.clear(); }
                if let Some(m) = r.last_mut() {
                    m.balises.push(match n.as_str() { "comp" => format!("comp:{}", x.attributes().flatten().find(|a| a.key.as_ref() == "name").map(|a| nom(&a.value)).unwrap_or_default()), _ => n.clone() });
                }
                if matches!(e, Event::Start(_)) { pile.push(n); }
            }
            Event::End(_) => { pile.pop(); }
            Event::Text(t) => ajouter(&mut r, &pile, &t),
            Event::CData(t) => ajouter(&mut r, &pile, &t),
            Event::GeneralRef(t) => {
                let c = match &*t { "amp" => "&".into(), "lt" => "<".into(), "gt" => ">".into(), "quot" => "\"".into(), "apos" => "'".into(), _ => t.resolve_char_ref().ok().flatten().map(String::from).unwrap_or_default() };
                ajouter(&mut r, &pile, &c);
            }
            Event::Eof => break,
            _ => {}
        }
    }
    return r;
    fn ajouter(r: &mut [Morceau], pile: &[String], t: &str) {
        let (Some(m), Some(n)) = (r.last_mut(), pile.last()) else { return };
        if n == "href" {
            // Une adresse dans une propriété : gardée sous le nom de la propriété.
            match pile.iter().rev().nth(1).map(String::as_str) { Some("response") => m.adresse += t.trim(), Some(p) => { m.valeurs.entry(p.into()).or_default().push_str(t.trim()) } None => {} }
        } else { m.valeurs.entry(n.clone()).or_default().push_str(t); }
    }
}

// ---------- Le format iCalendar ----------

fn echapper(t: &str) -> String { t.replace('\\', "\\\\").replace(';', "\\;").replace(',', "\\,").replace(['\r', '\n'], " ") }
fn desechapper(t: &str) -> String { let (mut r, mut i) = (String::new(), t.chars()); while let Some(c) = i.next() { if c == '\\' { match i.next() { Some('n' | 'N') => r.push(' '), Some(x) => r.push(x), None => {} } } else { r.push(c) } } r }
/// (nom, paramètres, valeur)
fn lignes(bloc: &str) -> Vec<(String, String, String)> {
    let mut l: Vec<String> = vec![];
    for x in bloc.lines() { if let Some(s) = x.strip_prefix([' ', '\t']) { if let Some(d) = l.last_mut() { d.push_str(s); } } else { l.push(x.trim_end().to_string()); } }
    l.into_iter().filter_map(|x| {
        // Un « : » entre guillemets appartient aux paramètres.
        let (mut guillemets, mut p) = (false, None);
        for (i, c) in x.char_indices() { if c == '"' { guillemets = !guillemets; } else if c == ':' && !guillemets { p = Some(i); break; } }
        let (g, v) = (&x[..p?], &x[p? + 1..]);
        let (n, par) = g.split_once(';').unwrap_or((g, ""));
        Some((n.to_uppercase(), par.to_uppercase(), v.to_string()))
    }).collect()
}
/// Le moment, et s'il s'agit d'une journée entière. Une heure « flottante » ou d'un fuseau nommé est prise comme l'heure de ce PC.
fn moment(par: &str, v: &str) -> Option<(DateTime<Local>, bool)> {
    let local = |n: NaiveDateTime| Local.from_local_datetime(&n).earliest();
    if par.contains("VALUE=DATE") && !par.contains("DATE-TIME") || v.len() == 8 { return Some((local(NaiveDate::parse_from_str(v.get(..8)?, "%Y%m%d").ok()?.and_time(NaiveTime::MIN))?, true)); }
    if let Some(u) = v.strip_suffix('Z') { return Some((Utc.from_utc_datetime(&NaiveDateTime::parse_from_str(u, "%Y%m%dT%H%M%S").ok()?).with_timezone(&Local), false)); }
    Some((local(NaiveDateTime::parse_from_str(v, "%Y%m%dT%H%M%S").ok()?)?, false))
}
/// Les répétitions simples (chaque jour, chaque semaine), au cas où le serveur ne les déplie pas.
fn deplier(debut: DateTime<Local>, regle: &str, sauf: &[NaiveDate], de: DateTime<Local>, a: DateTime<Local>) -> Vec<DateTime<Local>> {
    let r: BTreeMap<&str, &str> = regle.split(';').filter_map(|x| x.split_once('=')).collect();
    let pas: i64 = r.get("INTERVAL").and_then(|x| x.parse().ok()).unwrap_or(1).max(1);
    let fin = r.get("UNTIL").and_then(|v| moment("", v)).map_or(a, |x| if x.1 { x.0 + Duration::days(1) } else { x.0 });
    let mut reste: i64 = r.get("COUNT").and_then(|x| x.parse().ok()).unwrap_or(i64::MAX);
    let jours: Vec<&str> = r.get("BYDAY").map(|x| x.split(',').collect()).unwrap_or_default();
    let nom = |d: NaiveDate| ["MO", "TU", "WE", "TH", "FR", "SA", "SU"][d.weekday().num_days_from_monday() as usize];
    let (d0, h) = (debut.date_naive(), debut.time());
    let lundi = d0 - Duration::days(d0.weekday().num_days_from_monday() as i64);
    let mut l = vec![];
    for d in d0.iter_days().take(3700) {
        let ok = match r.get("FREQ") { Some(&"DAILY") => (d - d0).num_days() % pas == 0 && (jours.is_empty() || jours.contains(&nom(d))), Some(&"WEEKLY") => (d - lundi).num_days() / 7 % pas == 0 && if jours.is_empty() { d.weekday() == d0.weekday() } else { jours.contains(&nom(d)) }, _ => d == d0 };
        if !ok { continue; }
        let Some(t) = Local.from_local_datetime(&d.and_time(h)).earliest() else { continue };
        if t > fin || t > a || reste == 0 { break; }
        reste -= 1;
        if t >= de && !sauf.contains(&d) { l.push(t); }
    }
    l
}
fn lire(ics: &str, adresse: &str, etag: &str, de: DateTime<Local>, a: DateTime<Local>) -> Vec<Rendez> {
    let mut l = vec![];
    for b in ics.split("BEGIN:VEVENT").skip(1) {
        let b = b.split("END:VEVENT").next().unwrap_or("");
        // Une alarme a ses propres champs.
        let b = b.split("BEGIN:VALARM").next().unwrap_or(b);
        let p = lignes(b);
        let v = |n: &str| p.iter().find(|x| x.0 == n);
        if v("STATUS").is_some_and(|x| x.2 == "CANCELLED") { continue; }
        let Some((debut, journee)) = v("DTSTART").and_then(|x| moment(&x.1, &x.2)) else { continue };
        let duree = v("DTEND").and_then(|x| moment(&x.1, &x.2)).map(|x| x.0 - debut).or_else(|| v("DURATION").and_then(|x| duree(&x.2))).unwrap_or(if journee { Duration::days(1) } else { Duration::zero() });
        let sauf: Vec<NaiveDate> = p.iter().filter(|x| x.0 == "EXDATE").flat_map(|x| x.2.split(',').filter_map(|d| moment(&x.1, d)).map(|m| m.0.date_naive()).collect::<Vec<_>>()).collect();
        let debuts = match v("RRULE") { Some(r) => deplier(debut, &r.2, &sauf, de - duree, a), None => vec![debut] };
        for d in debuts {
            if d + duree <= de && duree > Duration::zero() || d >= a { continue; }
            l.push(Rendez { uid: v("UID").map(|x| x.2.clone()).unwrap_or_default(), titre: v("SUMMARY").map(|x| desechapper(&x.2)).unwrap_or_default().chars().take(200).collect(), debut: d, fin: d + duree, journee, adresse: adresse.into(), etag: etag.into() });
        }
    }
    l
}
/// « PT1H30M », « P1D »
fn duree(t: &str) -> Option<Duration> {
    let (mut s, mut n) = (0, 0i64);
    for c in t.trim_start_matches(['+', 'P']).chars() { match c { '0'..='9' => n = n * 10 + c.to_digit(10)? as i64, 'W' => { s += n * 604_800; n = 0 } 'D' => { s += n * 86_400; n = 0 } 'H' => { s += n * 3600; n = 0 } 'M' => { s += n * 60; n = 0 } 'S' => { s += n; n = 0 } 'T' => {} _ => return None } }
    Some(Duration::seconds(s))
}
fn ecrire(uid: &str, titre: &str, debut: DateTime<Local>, fin: DateTime<Local>) -> String {
    let z = |t: DateTime<Local>| t.with_timezone(&Utc).format("%Y%m%dT%H%M%SZ").to_string();
    format!("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//JARVIS//FR\r\nBEGIN:VEVENT\r\nUID:{uid}\r\nDTSTAMP:{}\r\nDTSTART:{}\r\nDTEND:{}\r\nSUMMARY:{}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n", z(Local::now()), z(debut), z(fin), echapper(titre))
}

/// Un événement d'une journée entière. Il ne bloque pas la journée dans l'agenda.
fn ecrire_jour(uid: &str, titre: &str, jour: chrono::NaiveDate) -> String {
    let d = |j: chrono::NaiveDate| j.format("%Y%m%d").to_string();
    format!("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//JARVIS//FR\r\nBEGIN:VEVENT\r\nUID:{uid}\r\nDTSTAMP:{}\r\nDTSTART;VALUE=DATE:{}\r\nDTEND;VALUE=DATE:{}\r\nTRANSP:TRANSPARENT\r\nSUMMARY:{}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n", Utc::now().format("%Y%m%dT%H%M%SZ"), d(jour), d(jour + chrono::Days::new(1)), echapper(titre))
}

impl Agenda {
    pub fn icloud(identifiant: &str, mot_de_passe: &str) -> Result<Self, Panne> { Self::a_l_adresse(ICLOUD, identifiant, mot_de_passe) }
    pub fn a_l_adresse(base: &str, identifiant: &str, mot_de_passe: &str) -> Result<Self, Panne> {
        let base = Url::parse(base).ok().filter(permise).ok_or(Panne::de("Adresse d'agenda refusée."))?;
        // Les renvois sont suivis à la main : le mot de passe ne doit pas partir ailleurs.
        let mut h = reqwest::Client::builder().timeout(std::time::Duration::from_secs(30)).redirect(reqwest::redirect::Policy::none()).user_agent("JARVIS");
        if base.scheme() == "http" { h = h.no_proxy(); }
        Ok(Agenda { http: h.build().map_err(|_| Panne::de("Connexion sécurisée impossible."))?, base, identifiant: identifiant.trim().into(), mot_de_passe: mot_de_passe.trim().into() })
    }
    fn adresse(&self, a: &str) -> Result<Url, Panne> { self.base.join(a).ok().filter(permise).ok_or(Panne::de("L'agenda renvoie vers une adresse inconnue : refusé.")) }

    async fn demander(&self, methode: &str, adresse: &str, corps: String, entetes: &[(&str, &str)]) -> Result<(StatusCode, Url, String), Panne> {
        let mut u = self.adresse(adresse)?;
        for _ in 0..4 {
            let mut q = self.http.request(Method::from_bytes(methode.as_bytes()).expect("méthode connue"), u.clone()).basic_auth(&self.identifiant, Some(&self.mot_de_passe));
            for (k, v) in entetes { q = q.header(*k, *v); }
            let r = q.body(corps.clone()).send().await.map_err(|_| Panne::de("L'agenda ne répond pas."))?;
            let s = r.status();
            if s.is_redirection() {
                let l = r.headers().get("location").and_then(|l| l.to_str().ok()).unwrap_or("").to_string();
                u = u.join(&l).ok().filter(permise).ok_or(Panne::de("L'agenda renvoie vers une adresse inconnue : refusé."))?;
                continue;
            }
            if s == StatusCode::UNAUTHORIZED { return Err(Panne::de("Apple refuse : il faut ton identifiant et un mot de passe d'application (pas ton mot de passe habituel).")); }
            let t = r.text().await.map_err(|_| Panne::de("L'agenda ne répond pas."))?;
            return Ok((s, u, t));
        }
        Err(Panne::de("L'agenda tourne en rond."))
    }
    async fn proprietes(&self, adresse: &str, profondeur: &str, props: &str) -> Result<(Url, Vec<Morceau>), Panne> {
        let c = format!("<?xml version=\"1.0\" encoding=\"utf-8\"?><d:propfind xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\"><d:prop>{props}</d:prop></d:propfind>");
        let (s, u, t) = self.demander("PROPFIND", adresse, c, &[("Depth", profondeur), ("Content-Type", "application/xml; charset=utf-8")]).await?;
        if !s.is_success() { return Err(Panne::de(format!("L'agenda a répondu {}.", s.as_u16()))); }
        Ok((u, multistatus(&t)))
    }

    pub async fn calendriers(&self) -> Result<Vec<Calendrier>, Panne> {
        let absent = || Panne::de("Aucun calendrier trouvé sur ce compte.");
        let (u, l) = self.proprietes(self.base.as_str(), "0", "<d:current-user-principal/>").await?;
        let p = l.iter().find_map(|m| m.valeurs.get("current-user-principal")).filter(|x| !x.is_empty()).ok_or_else(absent)?;
        let p = u.join(p).map_err(|_| absent())?;
        let (u, l) = self.proprietes(p.as_str(), "0", "<c:calendar-home-set/>").await?;
        let m = l.iter().find_map(|m| m.valeurs.get("calendar-home-set")).filter(|x| !x.is_empty()).ok_or_else(absent)?;
        let m = u.join(m).map_err(|_| absent())?;
        let (u, l) = self.proprietes(m.as_str(), "1", "<d:displayname/><d:resourcetype/><c:supported-calendar-component-set/><d:current-user-privilege-set/>").await?;
        let mut r: Vec<Calendrier> = l.into_iter().filter(|m| m.balises.iter().any(|b| b == "calendar") && (m.balises.iter().any(|b| b == "comp:vevent") || !m.balises.iter().any(|b| b.starts_with("comp:")))).filter_map(|m| {
            let nom: String = m.valeurs.get("displayname").map(|n| n.trim().chars().take(100).collect()).unwrap_or_default();
            // Sans la liste des droits, on ne suppose rien : Apple la donne toujours.
            let ecriture = m.balises.iter().any(|b| ["write", "write-content", "all", "bind"].contains(&b.as_str()));
            Some(Calendrier { nom: if nom.is_empty() { "Sans nom".into() } else { nom }, adresse: u.join(&m.adresse).ok()?.to_string(), ecriture })
        }).collect();
        r.sort_by(|a, b| a.nom.cmp(&b.nom));
        Ok(r)
    }

    pub async fn rendez_vous(&self, calendrier: &str, de: DateTime<Local>, a: DateTime<Local>) -> Result<Vec<Rendez>, Panne> {
        let z = |t: DateTime<Local>| t.with_timezone(&Utc).format("%Y%m%dT%H%M%SZ").to_string();
        let c = format!("<?xml version=\"1.0\" encoding=\"utf-8\"?><c:calendar-query xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\"><d:prop><d:getetag/><c:calendar-data><c:expand start=\"{0}\" end=\"{1}\"/></c:calendar-data></d:prop><c:filter><c:comp-filter name=\"VCALENDAR\"><c:comp-filter name=\"VEVENT\"><c:time-range start=\"{0}\" end=\"{1}\"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>", z(de), z(a));
        let (s, u, t) = self.demander("REPORT", calendrier, c, &[("Depth", "1"), ("Content-Type", "application/xml; charset=utf-8")]).await?;
        if !s.is_success() { return Err(Panne::de(format!("L'agenda a répondu {}.", s.as_u16()))); }
        let mut l: Vec<Rendez> = multistatus(&t).iter().flat_map(|m| {
            let adresse = u.join(&m.adresse).map(|u| u.to_string()).unwrap_or_default();
            lire(m.valeurs.get("calendar-data").map_or("", String::as_str), &adresse, m.valeurs.get("getetag").map_or("", |e| e.trim()), de, a)
        }).collect();
        l.sort_by_key(|r| r.debut);
        Ok(l)
    }

    /// Un nouvel événement de JARVIS. Rien n'est jamais remplacé.
    pub async fn poser(&self, calendrier: &str, cle: &str, titre: &str, debut: DateTime<Local>, fin: DateTime<Local>) -> Result<(), Panne> { self.poser_texte(calendrier, cle, |uid| ecrire(uid, titre, debut, fin)).await }
    /// La même chose pour une journée entière.
    pub async fn poser_jour(&self, calendrier: &str, cle: &str, titre: &str, jour: chrono::NaiveDate) -> Result<(), Panne> { self.poser_texte(calendrier, cle, |uid| ecrire_jour(uid, titre, jour)).await }
    async fn poser_texte(&self, calendrier: &str, cle: &str, texte: impl Fn(&str) -> String) -> Result<(), Panne> {
        let uid = format!("{A_NOUS}{cle}");
        if !cle.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') { return Err(Panne::de("Identifiant d'événement refusé.")); }
        let u = self.adresse(calendrier)?.join(&format!("{uid}.ics")).map_err(|_| Panne::de("Adresse d'agenda refusée."))?;
        let (s, ..) = self.demander("PUT", u.as_str(), texte(&uid), &[("If-None-Match", "*"), ("Content-Type", "text/calendar; charset=utf-8")]).await?;
        if s.is_success() { Ok(()) } else { Err(Panne::de(format!("L'agenda refuse cet événement ({}).", s.as_u16()))) }
    }
    /// Retire un événement de JARVIS, s'il n'a pas changé depuis qu'on l'a lu. Un autre : refusé, quoi qu'il arrive.
    pub async fn retirer(&self, r: &Rendez) -> Result<(), Panne> {
        if !r.a_nous() || !r.adresse.rsplit('/').next().is_some_and(|f| f.starts_with(A_NOUS)) || r.etag.is_empty() { return Err(Panne::de("Ce n'est pas un événement de JARVIS : je n'y touche pas.")); }
        let (s, ..) = self.demander("DELETE", &r.adresse, String::new(), &[("If-Match", &r.etag)]).await?;
        if s.is_success() || s == StatusCode::NOT_FOUND { Ok(()) } else { Err(Panne::de("Cet événement vient de changer : je n'y touche pas.")) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn l(t: &str) -> DateTime<Local> { Local.from_local_datetime(&NaiveDateTime::parse_from_str(t, "%Y-%m-%d %H:%M").unwrap()).unwrap() }

    #[test]
    fn le_mot_de_passe_ne_part_que_chez_icloud() {
        for (u, ok) in [("https://p42-caldav.icloud.com/1/", true), ("http://caldav.icloud.com/", false), ("https://icloud.com.pirate.fr/", false), ("https://pirateicloud.com/", false), ("https://caldav.icloud.com:8443/", false), ("http://127.0.0.1:5232/", true)] { assert_eq!(permise(&Url::parse(u).unwrap()), ok, "{u}"); }
        let a = Agenda::icloud("x", "y").unwrap();
        assert!(a.adresse("https://pirate.fr/").is_err() && a.adresse("//pirate.fr/x").is_err() && a.adresse("/123/calendars/").is_ok());
    }
    #[test]
    fn lit_les_evenements() {
        let ics = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART;TZID=\"Europe/Paris\":20270104T170000\r\nDTEND;TZID=\"Europe/Paris\":20270104T190000\r\nSUMMARY:Atelier\\, grande\r\n  salle\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;INTERVAL=2\r\nEXDATE;TZID=\"Europe/Paris\":20270106T170000\r\nBEGIN:VALARM\r\nDURATION:PT5M\r\nEND:VALARM\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:b\r\nDTSTART;VALUE=DATE:20270105\r\nSUMMARY:Férié\r\nEND:VEVENT\r\nEND:VCALENDAR";
        let r = lire(ics, "u", "e", l("2027-01-01 00:00"), l("2027-01-22 00:00"));
        assert_eq!(r.iter().map(|x| (x.titre.as_str(), x.debut)).collect::<Vec<_>>(), [("Atelier, grande salle", l("2027-01-04 17:00")), ("Atelier, grande salle", l("2027-01-18 17:00")), ("Atelier, grande salle", l("2027-01-20 17:00")), ("Férié", l("2027-01-05 00:00"))]);
        assert!(r[0].fin == l("2027-01-04 19:00") && r[3].journee && !r[0].a_nous());
        let n = lire(&ecrire("jarvis-1", "Séance ; 60 min", l("2027-01-04 17:00"), l("2027-01-04 18:00")), "u", "e", l("2027-01-01 00:00"), l("2027-01-22 00:00"));
        assert_eq!((n[0].titre.as_str(), n[0].debut, n[0].a_nous()), ("Séance ; 60 min", l("2027-01-04 17:00"), true));
        assert_eq!(duree("PT1H30M"), Some(Duration::minutes(90)));
    }
}
