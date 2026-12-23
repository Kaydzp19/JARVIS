//! La veille : les titres des sites que Kayd a allumés (RSS ou Atom). Un titre est une donnée, jamais un ordre.
//! JARVIS ne suit aucun lien : c'est Kayd qui ouvre.

use chrono::{DateTime, Duration, Local, NaiveDate};
use coeur::Panne;
use quick_xml::events::Event;
use reqwest::{Client, Url};
use serde::{Deserialize, Serialize};

pub const THEMES: [&str; 3] = ["Crypto et vie privée", "IA", "Entrepreneuriat"];
const MAX: usize = 8 << 20;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Flux { pub nom: String, pub theme: String, pub adresse: String, pub actif: bool, #[serde(default)] pub panne: String }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Nouvelle { pub titre: String, pub lien: String, pub source: String, pub theme: String, pub t: DateTime<Local>, pub resume: String }

/// Des sites proposés, tous éteints. Leur flux a été ouvert et lu le 23/12/2026.
pub fn proposes() -> Vec<Flux> {
    [("Journal du Coin", 0, "https://journalducoin.com/feed/"), ("Cryptoast", 0, "https://cryptoast.fr/feed/"), ("CoinDesk (anglais)", 0, "https://www.coindesk.com/arc/outboundfeeds/rss/"), ("La Quadrature du Net", 0, "https://www.laquadrature.net/feed/"),
        ("EFF (anglais)", 0, "https://www.eff.org/rss/updates.xml"), ("Tor (anglais)", 0, "https://blog.torproject.org/feed.xml"), ("ActuIA", 1, "https://www.actuia.com/feed/"), ("Hugging Face (anglais)", 1, "https://huggingface.co/blog/feed.xml"),
        ("MIT Technology Review (anglais)", 1, "https://www.technologyreview.com/topic/artificial-intelligence/feed"), ("Maddyness", 2, "https://www.maddyness.com/feed/"), ("FrenchWeb", 2, "https://www.frenchweb.fr/feed"), ("TechCrunch Startups (anglais)", 2, "https://techcrunch.com/category/startups/feed/")]
        .into_iter().map(|(n, t, a)| Flux { nom: n.into(), theme: THEMES[t].into(), adresse: a.into(), actif: false, panne: String::new() }).collect()
}

/// Une adresse publique, en https. Ni ce PC, ni le réseau de la maison.
pub fn permise(a: &str) -> Result<Url, Panne> {
    let u = Url::parse(a.trim()).map_err(|_| Panne::de("Cette adresse n'est pas lisible."))?;
    let h = u.host_str().unwrap_or("").to_lowercase();
    let nom = h.contains('.') && !h.ends_with(".local") && !h.ends_with(".lan") && !h.ends_with(".home") && !h.ends_with(".internal") && !h.starts_with('[') && h.parse::<std::net::IpAddr>().is_err();
    if u.scheme() == "https" && nom && u.username().is_empty() && u.port().is_none() { Ok(u) } else { Err(Panne::de("Il faut l'adresse https d'un site public.")) }
}

pub async fn lire(http: &Client, f: &Flux) -> Result<Vec<Nouvelle>, Panne> {
    let mut r = http.get(permise(&f.adresse)?).send().await.map_err(|_| Panne::de("Ce site ne répond pas."))?;
    if !r.status().is_success() { return Err(Panne::de(format!("Ce site refuse ({}).", r.status().as_u16()))); }
    let mut b = Vec::new();
    while let Some(m) = r.chunk().await.map_err(|_| Panne::de("Lecture coupée."))? { b.extend_from_slice(&m); if b.len() > MAX { return Err(Panne::de("Flux trop lourd.")); } }
    let l = comprendre(&String::from_utf8_lossy(&b), f);
    if l.is_empty() { Err(Panne::de("Aucune nouvelle reconnue à cette adresse.")) } else { Ok(l) }
}

fn quand(t: &str) -> Option<DateTime<Local>> {
    let t = t.trim();
    DateTime::parse_from_rfc3339(t).or_else(|_| DateTime::parse_from_rfc2822(t)).ok().map(|d| d.with_timezone(&Local))
        .or_else(|| ["%a, %d %b %Y UTC", "%a, %d %b %Y", "%Y-%m-%d"].iter().find_map(|f| NaiveDate::parse_from_str(t, f).ok())?.and_hms_opt(12, 0, 0)?.and_local_timezone(Local).earliest())
}
/// Les caractères codés qu'on voit vraiment dans les titres. Un inconnu garde son nom : rien n'est perdu.
fn entite(e: &str) -> Option<&'static str> {
    Some(match e { "amp" => "&", "lt" => "<", "gt" => ">", "quot" => "\"", "apos" => "'", "nbsp" => " ", "rsquo" => "’", "lsquo" => "‘", "ldquo" => "“", "rdquo" => "”", "laquo" => "«", "raquo" => "»", "hellip" => "…", "ndash" => "–", "mdash" => "—", "euro" => "€",
        "eacute" => "é", "egrave" => "è", "ecirc" => "ê", "agrave" => "à", "acirc" => "â", "ccedil" => "ç", "ocirc" => "ô", "ucirc" => "û", "ugrave" => "ù", "icirc" => "î", "iuml" => "ï", "Eacute" => "É", "Agrave" => "À", "oelig" => "œ", _ => return None })
}
/// Texte simple : balises retirées, caractères codés remis, espaces simples.
fn propre(t: &str, max: usize) -> String {
    let (mut r, mut dans) = (String::new(), false);
    for c in t.chars() { match c { '<' => { dans = true; r.push(' '); } '>' if dans => dans = false, c if !dans => r.push(c), _ => {} } }
    let r = quick_xml::escape::unescape_with(&r, entite).map(|x| x.into_owned()).unwrap_or(r);
    let r = r.split_whitespace().collect::<Vec<_>>().join(" ");
    if r.chars().count() <= max { r } else { let c: String = r.chars().take(max).collect(); c.rsplit_once(' ').map_or(c.clone(), |x| x.0.into()) }
}

pub fn comprendre(xml: &str, f: &Flux) -> Vec<Nouvelle> {
    let mut l = quick_xml::Reader::from_str(xml);
    l.config_mut().check_end_names = false;
    let (mut r, mut dans, mut champ) = (Vec::new(), false, String::new());
    let mut x: std::collections::HashMap<&'static str, String> = Default::default();
    let ou = |n: &str| match n { "title" => Some("titre"), "link" => Some("lien"), "pubDate" | "published" | "updated" | "date" => Some("t"), "description" | "summary" => Some("resume"), _ => None };
    loop {
        match l.read_event() {
            Ok(Event::Start(ref b)) | Ok(Event::Empty(ref b)) => {
                let n = b.local_name().as_ref().to_string();
                if n == "item" || n == "entry" { dans = true; x.clear(); }
                // Atom : l'adresse est dans un attribut ; « alternate » est la page à lire.
                if dans && n == "link" { let a = |k: &str| b.attributes().flatten().find(|a| a.key.as_ref() == k).and_then(|a| a.normalized_value(quick_xml::XmlVersion::Explicit1_0).ok().map(|v| v.into_owned()));
                    if let Some(h) = a("href") { if a("rel").is_none_or(|r| r == "alternate") { x.insert("lien", h); } } }
                // Les champs des extensions (media:title…) n'écrasent pas les vrais.
                champ = if b.name().as_ref().contains(':') && !b.name().as_ref().starts_with("dc:") { String::new() } else { n };
            }
            Ok(Event::End(ref b)) => {
                let n = b.local_name().as_ref().to_string();
                if dans && (n == "item" || n == "entry") {
                    dans = false;
                    let titre = propre(x.get("titre").map_or("", String::as_str), 200);
                    let lien = x.get("lien").map(|l| l.trim().to_string()).unwrap_or_default();
                    if let (false, Ok(u), Some(t)) = (titre.is_empty(), permise(&lien), x.get("t").and_then(|t| quand(t))) {
                        r.push(Nouvelle { titre, lien: u.to_string(), source: f.nom.clone(), theme: f.theme.clone(), t: t.min(Local::now()), resume: propre(x.get("resume").map_or("", String::as_str), 280) });
                    }
                }
                champ.clear();
            }
            Ok(Event::Text(t)) => if let (true, Some(c)) = (dans, ou(&champ)) { x.entry(c).or_default().push_str(&t); },
            Ok(Event::CData(t)) => if let (true, Some(c)) = (dans, ou(&champ)) { x.entry(c).or_default().push_str(&t); },
            Ok(Event::GeneralRef(t)) => if let (true, Some(c)) = (dans, ou(&champ)) { let e = t.resolve_char_ref().ok().flatten().map(String::from).or_else(|| entite(&t).map(String::from)).unwrap_or_else(|| format!("&{};", &*t)); x.entry(c).or_default().push_str(&e); },
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        if r.len() >= 60 { break; }
    }
    r
}

/// Garde 14 jours, sans doublon (même lien, ou même titre).
pub fn joindre(l: &mut Vec<Nouvelle>, n: Vec<Nouvelle>) {
    for x in n {
        let c = coeur::sensible::simplifier(&x.titre);
        if !l.iter().any(|y| y.lien == x.lien || coeur::sensible::simplifier(&y.titre) == c) { l.push(x); }
    }
    let vieux = Local::now() - Duration::days(14);
    l.retain(|x| x.t > vieux);
    l.sort_by(|a, b| b.t.cmp(&a.t));
    l.truncate(400);
}

#[cfg(test)]
mod tests {
    use super::*;
    fn flux() -> Flux { proposes().remove(0) }
    #[test]
    fn rss_et_atom() {
        let t = Local::now().to_rfc2822();
        let rss = format!("<rss><channel><title>Site</title><item><title><![CDATA[Un &amp; deux]]></title><media:title>faux</media:title><link>https://exemple.fr/a?x=1&amp;y=2</link><pubDate>{t}</pubDate><description>&lt;p&gt;Le &lt;b&gt;texte&lt;/b&gt; l&amp;#8217;un&lt;/p&gt;</description></item><item><title>Piège</title><link>javascript:alert(1)</link><pubDate>{t}</pubDate></item><item><title>Maison</title><link>https://192.168.1.1/x</link><pubDate>{t}</pubDate></item></channel></rss>");
        let l = comprendre(&rss, &flux());
        assert_eq!(l.len(), 1, "{l:?}");
        assert_eq!((l[0].titre.as_str(), l[0].lien.as_str()), ("Un & deux", "https://exemple.fr/a?x=1&y=2"));
        assert!(l[0].resume.contains("Le texte l’un"), "{}", l[0].resume);
        let atom = format!("<feed><entry><title>B</title><link rel=\"self\" href=\"https://exemple.fr/non\"/><link href=\"https://exemple.fr/b\"/><updated>{}</updated></entry></feed>", Local::now().to_rfc3339());
        assert_eq!(comprendre(&atom, &flux())[0].lien, "https://exemple.fr/b");
    }
    #[test]
    fn adresses() {
        for a in ["http://exemple.fr", "https://localhost/x", "https://127.0.0.1/", "https://10.0.0.2/x", "https://box.local/x", "https://[::1]/", "file:///c:/x", "https://a:b@exemple.fr"] { assert!(permise(a).is_err(), "{a}"); }
        assert!(proposes().iter().all(|f| permise(&f.adresse).is_ok() && !f.actif));
    }
    #[test]
    fn doublons() {
        let n = |l: &str, t: &str, j: i64| Nouvelle { titre: t.into(), lien: l.into(), source: String::new(), theme: String::new(), t: Local::now() - Duration::days(j), resume: String::new() };
        let mut l = vec![n("a", "Été", 1)];
        joindre(&mut l, vec![n("b", "ÉTÉ", 0), n("a", "Autre", 0), n("c", "Vieux", 20), n("d", "Neuf", 0)]);
        assert_eq!(l.iter().map(|x| x.lien.as_str()).collect::<Vec<_>>(), ["d", "a"]);
    }
    /// De vrais sites : `cargo test -p monde vrais_sites -- --ignored --nocapture`.
    #[tokio::test]
    #[ignore]
    async fn vrais_sites() {
        let http = crate::client();
        let r = futures_util::future::join_all(proposes().into_iter().map(|f| { let http = http.clone(); async move { let r = lire(&http, &f).await; (f.nom, r) } })).await;
        for (n, r) in &r { println!("{n} : {}", match r { Ok(l) => format!("{} · {} · {}", l.len(), l[0].t.format("%d/%m"), l[0].titre), Err(p) => p.0.clone() }); }
        assert!(r.iter().all(|x| x.1.is_ok()));
    }
}
