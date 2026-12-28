//! Le module X. La fenêtre vit dans `app/` ; ici : ce qu'on lit, quand, et ce qu'on en retient.
//! Ce qui vient de la page est une donnée : tout est vérifié, raccourci, et jamais exécuté.

use chrono::{DateTime, Duration, Local, NaiveDate};
use coeur::analyse::public::{Element, Raison};
use coeur::{nuit::schema, Coeur, Panne};
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

const MANIFESTE: &str = include_str!("../manifeste.json");
pub const LECTURE: &str = include_str!("lire.js");
/// « Toutes les 15 min » : une seule page à chaque fois.
pub const MINUTES: i64 = 15;
pub const PAUSE: i64 = 24;
const GARDES: usize = 4000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Origine { Signet, Like, Moi, Interaction }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Post {
    pub id: String, pub compte: String, pub auteur: String, pub texte: String, pub t: DateTime<Local>,
    pub reponses: u64, pub partages: u64, pub likes: u64, pub vues: u64,
    pub origines: Vec<Origine>,
    #[serde(default)] pub dossier: String,
    #[serde(default)] pub theme: String,
    /// Le nom des images chez X (« AbC1.jpg ») ; y a-t-il une vidéo.
    #[serde(default)] pub images: Vec<String>, #[serde(default)] pub video: bool,
    /// Pas de cadenas sur le compte. `None` : lu avant que JARVIS regarde ça.
    #[serde(default)] pub public: Option<bool>,
    /// « » : à prendre ; « pris », « rien » (rien à prendre, ou raté), « prive ».
    #[serde(default)] pub media: String,
    #[serde(default)] pub essais: u8,
    /// Dans le dossier de JARVIS, chemins relatifs.
    #[serde(default)] pub fichiers: Vec<String>, #[serde(default)] pub duree: u64,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Dossier { pub id: String, pub nom: String }

#[derive(Debug, Clone, PartialEq)]
pub enum Page { Signets, Dossier(Dossier), Likes, Moi, Interactions }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
struct Donnees {
    actif: bool, compte: String, posts: Vec<Post>, dossiers: Vec<Dossier>, tour: usize,
    lu: Option<DateTime<Local>>, essai: Option<DateTime<Local>>, pause: Option<DateTime<Local>>, panne: String, connecte: bool,
    idees: Vec<Idee>,
    /// Prendre les images et les vidéos des posts enregistrés.
    medias: bool, media_essai: Option<DateTime<Local>>, media_panne: String,
}
impl Default for Donnees { fn default() -> Self { Donnees { actif: false, compte: String::new(), posts: vec![], dossiers: vec![], tour: 0, lu: None, essai: None, pause: None, panne: String::new(), connecte: false, idees: vec![], medias: true, media_essai: None, media_panne: String::new() } } }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Idee { pub texte: String, pub theme: String, pub jour: NaiveDate }

/// Ce que le script renvoie. Une page étrangère peut y mettre n'importe quoi.
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct Lu { pub chemin: String, pub hote: String, pub compte: String, pub posts: Vec<Brut>, pub dossiers: Vec<BrutDossier>, pub vide: bool, pub saisie: bool, pub erreur: String }
#[derive(Debug, Default, Clone, Deserialize)]
#[serde(default)]
pub struct Brut { pub lien: String, pub t: String, pub auteur: String, pub texte: String, pub reponses: u64, pub partages: u64, pub likes: u64, pub vues: u64, pub images: Vec<String>, pub video: bool, pub prive: bool }
#[derive(Debug, Default, Clone, Deserialize)]
#[serde(default)]
pub struct BrutDossier { pub lien: String, pub nom: String }

#[derive(Debug, Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Ordre { Actif { actif: bool }, Medias { actif: bool }, Reprendre, Oublier }

fn compte_valide(c: &str) -> bool { (1..=15).contains(&c.len()) && c.chars().all(|x| x.is_ascii_alphanumeric() || x == '_') }
fn numero(c: &str) -> bool { (1..=25).contains(&c.len()) && c.chars().all(|x| x.is_ascii_digit()) }
fn court(t: &str, n: usize) -> String { t.trim().chars().filter(|c| !c.is_control() || *c == '\n').take(n).collect() }

/// Les seules adresses que la fenêtre X peut ouvrir : X, et les deux pages de connexion qu'il propose.
pub fn permise(adresse: &str) -> bool {
    let Some(reste) = adresse.strip_prefix("https://") else { return false };
    let hote = reste.split(['/', '?', '#']).next().unwrap_or("");
    if hote.contains(['@', ':', '\\']) { return false; }
    ["x.com", "twitter.com"].iter().any(|h| hote == *h || hote.ends_with(&format!(".{h}"))) || ["accounts.google.com", "appleid.apple.com"].contains(&hote)
}

impl Page {
    pub fn adresse(&self, compte: &str) -> String {
        match self {
            Page::Signets => "https://x.com/i/bookmarks".into(),
            Page::Dossier(d) => format!("https://x.com/i/bookmarks/{}", d.id),
            Page::Likes => format!("https://x.com/{compte}/likes"),
            Page::Moi => format!("https://x.com/{compte}"),
            Page::Interactions => "https://x.com/notifications/mentions".into(),
        }
    }
    fn origine(&self) -> Origine { match self { Page::Signets | Page::Dossier(_) => Origine::Signet, Page::Likes => Origine::Like, Page::Moi => Origine::Moi, Page::Interactions => Origine::Interaction } }
}

pub struct X { coeur: Arc<Coeur>, fichier: PathBuf, donnees: Mutex<Donnees> }

impl X {
    pub fn ouvrir(coeur: Arc<Coeur>) -> Self {
        let fichier = coeur.mains.dossiers().racine.join("modules").join("x.json");
        X { donnees: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier, coeur }
    }
    pub fn manifeste() -> Value { serde_json::from_str(MANIFESTE).unwrap_or_default() }
    fn lire<T>(&self, f: impl FnOnce(&Donnees) -> T) -> T { f(&self.donnees.lock().unwrap_or_else(|p| p.into_inner())) }
    fn changer<T>(&self, f: impl FnOnce(&mut Donnees) -> Result<T, Panne>) -> Result<T, Panne> {
        let mut g = self.donnees.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        let r = f(&mut n)?;
        if let Some(d) = self.fichier.parent() { std::fs::create_dir_all(d).map_err(|e| Panne::de(e.to_string()))?; }
        mains::ecrire_json(&self.fichier, &n).map_err(|e| Panne(e.0))?;
        *g = n;
        Ok(r)
    }

    pub fn ordre(&self, o: Ordre) -> Result<(), Panne> {
        self.changer(|d| {
            match o {
                Ordre::Actif { actif } => d.actif = actif,
                Ordre::Medias { actif } => d.medias = actif,
                // La pause de 24 h protège le compte : seul un blocage déjà réglé par Kayd (connexion refaite) la lève.
                Ordre::Reprendre => { if !d.connecte { return Err(Panne::de("Connecte-toi d'abord dans la fenêtre X.")); } if d.pause.is_some_and(|t| t > Local::now()) { return Err(Panne::de("La pause protège ton compte. Elle se termine seule.")); } d.pause = None; d.panne.clear(); }
                Ordre::Oublier => *d = Donnees::default(),
            }
            Ok(())
        })
    }

    /// La page à lire maintenant, s'il est l'heure.
    pub fn du(&self) -> Option<(Page, String)> {
        self.lire(|d| {
            let t = Local::now();
            if !d.actif || !d.connecte || d.pause.is_some_and(|p| p > t) || d.essai.is_some_and(|e| t - e < Duration::minutes(MINUTES)) { return None; }
            Some(suivante(d))
        })
    }

    /// Kayd s'est connecté : on retient seulement le nom du compte.
    pub fn connexion(&self, l: &Lu) -> Result<bool, Panne> {
        let c = l.compte.trim_matches('/');
        if l.hote != "x.com" || l.saisie || !compte_valide(c) { return Ok(false); }
        self.changer(|d| { d.compte = c.into(); d.connecte = true; if d.pause.is_none_or(|t| t <= Local::now()) { d.panne.clear(); } Ok(true) })
    }

    /// Range les lectures d'une page (une par défilement). Renvoie le nombre de posts nouveaux.
    pub fn recevoir(&self, page: &Page, lectures: &[Lu]) -> Result<usize, Panne> {
        let r = juger(lectures);
        self.changer(|d| {
            let t = Local::now();
            d.essai = Some(t);
            d.tour = d.tour.wrapping_add(1);
            match r {
                Ok(()) => {}
                Err(Souci::Deconnecte) => { d.connecte = false; d.panne = "X demande de te reconnecter.".into(); return Ok(0); }
                Err(Souci::Bloque) => { d.pause = Some(t + Duration::hours(PAUSE)); d.panne = "X a refusé la lecture. Pause de 24 h.".into(); return Ok(0); }
            }
            d.panne.clear();
            d.lu = d.essai;
            if let Some(l) = lectures.iter().find(|l| !l.dossiers.is_empty()) {
                d.dossiers = l.dossiers.iter().filter_map(|b| { let id = b.lien.strip_prefix("/i/bookmarks/")?; numero(id).then(|| Dossier { id: id.into(), nom: court(&b.nom, 60) }) }).collect();
            }
            let compte = d.compte.clone();
            let mut n = 0;
            for p in lectures.iter().flat_map(|l| &l.posts).filter_map(|b| comprendre(b, page.origine())) {
                // Sur ma page, seuls mes posts comptent : pas ce que j'ai partagé.
                if *page == Page::Moi && !p.compte.eq_ignore_ascii_case(&compte) { continue; }
                match d.posts.iter_mut().find(|x| x.id == p.id) {
                    Some(x) => {
                        for o in p.origines { if !x.origines.contains(&o) { x.origines.push(o); } }
                        (x.reponses, x.partages, x.likes, x.vues) = (p.reponses, p.partages, p.likes, p.vues.max(x.vues));
                        // Un compte devenu privé le reste pour nous, même s'il se rouvre.
                        if x.public != Some(false) { x.public = p.public; }
                        if x.media.is_empty() { (x.images, x.video) = (p.images, p.video || x.video); }
                        if let Page::Dossier(f) = page { x.dossier = f.nom.clone(); }
                    }
                    None => { let mut p = p; if let Page::Dossier(f) = page { p.dossier = f.nom.clone(); } d.posts.push(p); n += 1; }
                }
            }
            d.posts.sort_by_key(|p| std::cmp::Reverse(p.t));
            d.posts.truncate(GARDES);
            Ok(n)
        })
    }

    /// Le prochain post ENREGISTRÉ dont il faut prendre les images ou la vidéo. Même rythme que les pages, jamais en même temps.
    /// `videos` : yt-dlp est là ; sans lui, les images seules avancent.
    pub fn media_du(&self, videos: bool) -> Option<Post> {
        self.lire(|d| {
            let t = Local::now();
            if !d.actif || !d.connecte || !d.medias || d.pause.is_some_and(|p| p > t) || d.essai.is_some_and(|e| t - e < Duration::minutes(3)) || d.media_essai.is_some_and(|e| t - e < Duration::minutes(MINUTES)) { return None; }
            d.posts.iter().find(|p| p.origines.contains(&Origine::Signet) && p.public == Some(true) && p.media.is_empty() && (p.video && videos || !p.video && !p.images.is_empty())).cloned()
        })
    }
    /// Range ce qui a été pris. X a dit non : pause de 24 h pour tout, comme pour une page.
    pub fn media_recu(&self, id: &str, r: Result<(Vec<String>, u64), Raison>) -> Result<(), Panne> {
        let e = self.changer(|d| {
            let t = Local::now();
            d.media_essai = Some(t);
            d.media_panne.clear();
            if r == Err(Raison::Bloque) { d.pause = Some(t + Duration::hours(PAUSE)); d.panne = "X a refusé une image ou une vidéo. Pause de 24 h.".into(); return Ok(None); }
            let Some(p) = d.posts.iter_mut().find(|p| p.id == id) else { return Ok(None) };
            match r {
                Ok((f, s)) => { (p.media, p.fichiers, p.duree) = ("pris".into(), f, s); }
                Err(Raison::PasPublic) => { (p.media, p.public) = ("prive".into(), Some(false)); }
                Err(Raison::Autre(x)) => {
                    // Il manque yt-dlp : ce n'est pas la faute du post.
                    if !x.contains("yt-dlp »") { p.essais += 1; if p.essais >= 2 { p.media = "rien".into(); } }
                    d.media_panne = x;
                    return Ok(None);
                }
                Err(Raison::Bloque) => {}
            }
            Ok((p.media == "pris").then(|| element(p)))
        })?;
        if let Some(e) = e { let _ = self.coeur.public_ajouter(e); }
        Ok(())
    }
    /// Les posts choisis pour « Comparer » : publics, avec une vidéo. Aucun choisi : les plus récents déjà pris.
    pub fn a_comparer(&self, ids: &[String]) -> Vec<Element> {
        self.lire(|d| d.posts.iter().filter(|p| p.origines.contains(&Origine::Signet) && p.video && p.public == Some(true) && if ids.is_empty() { p.media == "pris" } else { ids.contains(&p.id) }).take(10).map(element).collect())
    }

    /// Donne un thème, avec l'IA du PC, aux posts qui n'en ont pas (10 par appel).
    pub async fn ranger(&self, max: usize, j: &Jeton) -> Result<usize, Panne> {
        let mut n = 0;
        while n < max && j.vivant() {
            let (l, themes) = self.lire(|d| (d.posts.iter().filter(|p| p.theme.is_empty()).take(10).cloned().collect::<Vec<_>>(), compter(&d.posts).into_iter().map(|x| x.0).filter(|t| t != AUTRE).take(12).collect::<Vec<_>>()));
            if l.is_empty() { break; }
            let f = schema(&[("themes", json!({ "type": "array", "items": { "type": "string" }, "minItems": l.len(), "maxItems": l.len() }))]);
            let texte = l.iter().enumerate().map(|(i, p)| format!("{}. {}", i + 1, court(&p.texte, 300).replace('\n', " "))).collect::<Vec<_>>().join("\n");
            let v = self.coeur.interroger("Statisticien", &format!("On te donne {} messages numérotés. Donne à chacun un thème de un à trois mots, en français, dans le même ordre.\nReprends un thème de cette liste quand il convient : {}.", l.len(), if themes.is_empty() { "aucun pour l'instant".into() } else { themes.join(", ") }), &texte, &f, 0.0, j).await?;
            let r: Vec<String> = v["themes"].as_array().map(|a| a.iter().map(|t| nommer(t.as_str().unwrap_or(""))).collect()).unwrap_or_default();
            self.changer(|d| { for (i, p) in l.iter().enumerate() { if let Some(x) = d.posts.iter_mut().find(|x| x.id == p.id) { x.theme = r.get(i).filter(|t| !t.is_empty()).cloned().unwrap_or_else(|| AUTRE.into()); } } Ok(()) })?;
            n += l.len();
        }
        Ok(n)
    }

    /// 3 idées de posts, chacune née de thèmes qui montent ou de posts qui ont marché.
    pub async fn chercher_idees(&self, j: &Jeton) -> Result<usize, Panne> {
        let (themes, mieux) = self.lire(|d| (tendances(&d.posts, Local::now()), meilleurs(&d.posts, 6).into_iter().cloned().collect::<Vec<_>>()));
        if themes.is_empty() { return Err(Panne::de("Il faut d'abord des posts lus et rangés.")); }
        let noms: Vec<String> = themes.iter().take(8).map(|t| t.nom.clone()).collect();
        let f = schema(&[("idees", json!({ "type": "array", "minItems": 3, "maxItems": 3, "items": { "type": "object", "properties": { "theme": { "type": "string", "enum": noms }, "idee": { "type": "string" } }, "required": ["theme", "idee"] } }))]);
        let texte = format!("Thèmes (30 jours, contre les 30 d'avant) :\n{}\n\nMes posts qui ont le mieux marché :\n{}", themes.iter().take(8).map(|t| format!("- {} : {} contre {}", t.nom, t.n, t.avant)).collect::<Vec<_>>().join("\n"), if mieux.is_empty() { "aucun".into() } else { mieux.iter().map(|p| format!("- {} ({} vues)", court(&p.texte, 200).replace('\n', " "), p.vues)).collect::<Vec<_>>().join("\n") });
        let v = self.coeur.interroger("Statisticien", "Propose 3 idées de posts à écrire, une phrase chacune, en français. Appuie-toi seulement sur ce qu'on te donne : n'invente aucun chiffre ni aucun fait.", &texte, &f, 0.4, j).await?;
        let l: Vec<Idee> = v["idees"].as_array().into_iter().flatten().filter_map(|x| Some(Idee { texte: court(x["idee"].as_str()?, 300), theme: x["theme"].as_str()?.into(), jour: Local::now().date_naive() })).filter(|i| !i.texte.is_empty()).collect();
        let n = l.len();
        self.changer(|d| { d.idees = l; Ok(()) })?;
        Ok(n)
    }

    pub fn a_ranger(&self) -> usize { self.lire(|d| if d.actif { d.posts.iter().filter(|p| p.theme.is_empty()).count() } else { 0 }) }

    pub fn vue(&self) -> Value {
        self.lire(|d| {
            let compte = |o: Origine| d.posts.iter().filter(|p| p.origines.contains(&o)).count();
            json!({ "actif": d.actif, "connecte": d.connecte, "compte": d.compte, "lu": d.lu, "pause": d.pause.filter(|t| *t > Local::now()), "panne": d.panne, "dossiers": d.dossiers, "medias": d.medias, "media_panne": d.media_panne, "media_attente": d.posts.iter().filter(|p| p.origines.contains(&Origine::Signet) && p.public == Some(true) && p.media.is_empty() && (p.video || !p.images.is_empty())).count(),
                "posts": d.posts.iter().take(400).map(|p| { let mut v = json!(p); v["t"] = json!(p.t.timestamp_millis()); v["lien"] = json!(format!("https://x.com/{}/status/{}", p.compte, p.id)); v }).collect::<Vec<_>>(),
                "nombres": { "total": d.posts.len(), "signets": compte(Origine::Signet), "likes": compte(Origine::Like), "moi": compte(Origine::Moi), "interactions": compte(Origine::Interaction), "sans_theme": d.posts.iter().filter(|p| p.theme.is_empty()).count() },
                "tendances": tendances(&d.posts, Local::now()), "themes": themes_moi(&d.posts), "idees": d.idees })
        })
    }
    /// Le point du Statisticien, compté par du code.
    pub fn point(&self) -> String {
        self.lire(|d| {
            if !d.actif { return "X est coupé. Rien n'est lu.".into(); }
            let t = tendances(&d.posts, Local::now());
            let monte: Vec<String> = t.iter().filter(|x| x.n > x.avant).take(3).map(|x| format!("{} ({} contre {})", x.nom, x.n, x.avant)).collect();
            let m = meilleurs(&d.posts, 1);
            format!("{} posts lus.{}{}", d.posts.len(), if monte.is_empty() { String::new() } else { format!(" Ce qui monte sur 30 jours : {}.", monte.join(", ")) }, m.first().map(|p| format!(" Ton post le plus vu : {} vues, thème {}.", p.vues, if p.theme.is_empty() { AUTRE } else { &p.theme })).unwrap_or_default())
        })
    }
}

const AUTRE: &str = "Autre";
fn nommer(t: &str) -> String {
    let t: String = t.split_whitespace().take(3).collect::<Vec<_>>().join(" ").chars().filter(|c| c.is_alphanumeric() || " -'’".contains(*c)).take(40).collect();
    let mut c = t.trim().chars();
    c.next().map(|x| x.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
}

/// Ce qui peut partir à une IA en ligne : le post, jamais que Kayd l'a gardé, ni son dossier, ni son thème.
fn element(p: &Post) -> Element {
    Element { id: format!("x-{}", p.id), auteur: p.auteur.clone(), compte: p.compte.clone(), texte: p.texte.clone(), jour: Some(p.t.date_naive()), fichiers: p.fichiers.clone(), video: p.video, duree: p.duree, public: p.public == Some(true), titre: String::new() }
}
/// « https://pbs.twimg.com/media/AbC1?format=jpg&name=small » donne « AbC1.jpg ». Une autre adresse : rien.
fn image(a: &str) -> Option<String> {
    let (nom, suite) = a.strip_prefix("https://pbs.twimg.com/media/")?.split_once('?').unwrap_or((a.strip_prefix("https://pbs.twimg.com/media/")?, ""));
    let n = match suite.split('&').find_map(|x| x.strip_prefix("format=")) { Some(f) => format!("{nom}.{f}"), None => nom.split(':').next()?.to_string() };
    coeur::analyse::public::nom_image(&n).is_some().then_some(n)
}

fn suivante(d: &Donnees) -> (Page, String) {
    let mut l = vec![Page::Signets, Page::Likes, Page::Moi, Page::Interactions];
    l.extend(d.dossiers.iter().cloned().map(Page::Dossier));
    let p = l.swap_remove(d.tour % l.len());
    let a = p.adresse(&d.compte);
    (p, a)
}

enum Souci { Deconnecte, Bloque }
/// Dans le doute, c'est un blocage : on s'arrête 24 h.
fn juger(l: &[Lu]) -> Result<(), Souci> {
    let Some(f) = l.last() else { return Err(Souci::Bloque) };
    if f.hote != "x.com" || f.chemin.starts_with("/account/access") { return Err(Souci::Bloque); }
    if f.saisie || f.chemin.starts_with("/i/flow/login") || f.chemin.starts_with("/login") || f.chemin == "/" { return Err(Souci::Deconnecte); }
    if l.iter().any(|x| !x.posts.is_empty() || !x.dossiers.is_empty() || x.vide) { Ok(()) } else { Err(Souci::Bloque) }
}

fn comprendre(b: &Brut, o: Origine) -> Option<Post> {
    let mut m = b.lien.trim_start_matches('/').split('/');
    let (compte, s, id) = (m.next()?, m.next()?, m.next()?);
    if s != "status" || !compte_valide(compte) || !numero(id) { return None; }
    let t = DateTime::parse_from_rfc3339(&b.t).ok()?.with_timezone(&Local);
    Some(Post { id: id.into(), compte: compte.into(), auteur: court(&b.auteur, 60).replace('\n', " "), texte: court(&b.texte, 2000), t, reponses: b.reponses, partages: b.partages, likes: b.likes, vues: b.vues, origines: vec![o], images: b.images.iter().filter_map(|a| image(a)).take(4).collect(), video: b.video, public: Some(!b.prive), media: String::new(), essais: 0, fichiers: vec![], duree: 0, dossier: String::new(), theme: String::new() })
}

fn compter(l: &[Post]) -> Vec<(String, usize)> {
    let mut m: BTreeMap<&str, usize> = BTreeMap::new();
    for p in l.iter().filter(|p| !p.theme.is_empty()) { *m.entry(&p.theme).or_default() += 1; }
    let mut r: Vec<_> = m.into_iter().map(|(k, v)| (k.to_string(), v)).collect();
    r.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    r
}
#[derive(Debug, Serialize, PartialEq)]
pub struct Tendance { pub nom: String, pub n: usize, pub avant: usize }
/// Ce que Kayd enregistre ou aime : 30 jours contre les 30 d'avant.
pub fn tendances(l: &[Post], t: DateTime<Local>) -> Vec<Tendance> {
    let garde: Vec<Post> = l.iter().filter(|p| t - p.t < Duration::days(60) && p.theme != AUTRE).cloned().collect();
    let mut r: Vec<Tendance> = compter(&garde).into_iter().map(|(nom, _)| { let k = |r: std::ops::Range<i64>| garde.iter().filter(|p| p.theme == nom && r.contains(&(t - p.t).num_days())).count(); Tendance { n: k(i64::MIN..30), avant: k(30..60), nom } }).collect();
    r.sort_by_key(|x| std::cmp::Reverse((x.n as i64 - x.avant as i64, x.n)));
    r
}
fn meilleurs(l: &[Post], n: usize) -> Vec<&Post> { let mut r: Vec<&Post> = l.iter().filter(|p| p.origines.contains(&Origine::Moi) && p.vues > 0).collect(); r.sort_by_key(|p| std::cmp::Reverse(p.vues)); r.truncate(n); r }
/// Mes thèmes : combien de posts, combien de vues en moyenne.
fn themes_moi(l: &[Post]) -> Vec<Value> {
    let moi: Vec<Post> = l.iter().filter(|p| p.origines.contains(&Origine::Moi)).cloned().collect();
    let mut r: Vec<(String, usize, u64)> = compter(&moi).into_iter().map(|(t, n)| { let v = moi.iter().filter(|p| p.theme == t).map(|p| p.vues).sum::<u64>() / n as u64; (t, n, v) }).collect();
    r.sort_by_key(|x| std::cmp::Reverse(x.2));
    r.into_iter().map(|(nom, n, vues)| json!({ "nom": nom, "n": n, "vues": vues })).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn x() -> (tempfile::TempDir, X) {
        let d = tempfile::tempdir().unwrap();
        let x = X::ouvrir(Arc::new(Coeur::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().join("donnees") })), coeur::ollama::Ollama::a_l_adresse("http://127.0.0.1:9"))));
        (d, x)
    }
    fn brut(c: &str, id: u64, jours: i64) -> Brut { Brut { lien: format!("/{c}/status/{id}"), t: (Local::now() - Duration::days(jours)).to_rfc3339(), auteur: "Léa".into(), texte: "Bonjour".into(), likes: 2, vues: 10, ..Default::default() } }
    fn page(p: Vec<Brut>) -> Lu { Lu { hote: "x.com".into(), chemin: "/i/bookmarks".into(), compte: "/essai_1".into(), posts: p, ..Default::default() } }
    fn relie(x: &X) { assert!(x.connexion(&page(vec![])).unwrap()); x.ordre(Ordre::Actif { actif: true }).unwrap(); }

    #[test]
    fn coupe_par_defaut_et_lent() {
        let (_d, x) = x();
        assert!(x.du().is_none() && X::manifeste()["actif_par_defaut"] == false);
        x.ordre(Ordre::Actif { actif: true }).unwrap();
        assert!(x.du().is_none(), "sans connexion, rien");
        relie(&x);
        let (p, a) = x.du().unwrap();
        assert_eq!((p.clone(), a.as_str()), (Page::Signets, "https://x.com/i/bookmarks"));
        assert_eq!(x.recevoir(&p, &[page(vec![brut("lea", 1, 1)]), page(vec![brut("lea", 1, 1), brut("tom", 2, 2)])]).unwrap(), 2);
        assert!(x.du().is_none(), "une page toutes les 15 minutes");
        x.changer(|d| { d.essai = Some(Local::now() - Duration::minutes(16)); Ok(()) }).unwrap();
        assert_eq!(x.du().unwrap().1, "https://x.com/essai_1/likes", "chacune son tour");
    }
    #[test]
    fn au_moindre_blocage_pause_de_24_h() {
        for l in [vec![], vec![page(vec![])], vec![Lu { chemin: "/account/access".into(), ..page(vec![brut("a", 1, 1)]) }], vec![Lu { hote: "ailleurs.com".into(), ..page(vec![brut("a", 1, 1)]) }]] {
            let (_d, x) = x();
            relie(&x);
            assert_eq!(x.recevoir(&Page::Signets, &l).unwrap(), 0);
            x.changer(|d| { d.essai = Some(Local::now() - Duration::hours(20)); Ok(()) }).unwrap();
            assert!(x.du().is_none() && x.ordre(Ordre::Reprendre).is_err() && !x.vue()["pause"].is_null());
            x.connexion(&page(vec![])).unwrap();
            assert!(x.du().is_none(), "se reconnecter ne lève pas la pause");
            x.changer(|d| { d.pause = Some(Local::now() - Duration::minutes(1)); Ok(()) }).unwrap();
            assert!(x.du().is_some());
        }
        let (_d, x) = x();
        relie(&x);
        x.recevoir(&Page::Signets, &[Lu { saisie: true, ..page(vec![]) }]).unwrap();
        assert!(x.vue()["connecte"] == false && x.vue()["pause"].is_null(), "déconnecté n'est pas bloqué");
        assert!(x.recevoir(&Page::Signets, &[Lu { vide: true, ..page(vec![]) }]).is_ok(), "aucun signet n'est pas un blocage");
    }
    #[test]
    fn la_page_ne_peut_rien_forcer() {
        let (_d, x) = x();
        relie(&x);
        let pieges = ["/a/status/1/../../x", "https://mal.com/a/status/1", "/a b/status/1", "/a/status/1x", "javascript:alert(1)", "/a/photo/1"];
        let l: Vec<Brut> = pieges.iter().map(|p| Brut { lien: p.to_string(), ..brut("a", 1, 1) }).collect();
        x.recevoir(&Page::Signets, &[page(l)]).unwrap();
        let v = x.vue();
        assert!(v["posts"].as_array().unwrap().iter().all(|p| p["lien"] == "https://x.com/a/status/1"), "{v}");
        x.recevoir(&Page::Signets, &[Lu { dossiers: vec![BrutDossier { lien: "/i/bookmarks/12".into(), nom: "Idées".into() }, BrutDossier { lien: "/i/bookmarks/../settings".into(), nom: "x".into() }], ..page(vec![]) }]).unwrap();
        assert_eq!(x.vue()["dossiers"], json!([{ "id": "12", "nom": "Idées" }]));
        assert!(!x.connexion(&Lu { compte: "/a/b".into(), ..page(vec![]) }).unwrap() && !x.connexion(&Lu { hote: "x.com.mal.fr".into(), ..page(vec![]) }).unwrap());
    }
    #[test]
    fn adresses_permises() {
        for a in ["https://x.com/i/bookmarks", "https://twitter.com/", "https://api.x.com/a", "https://accounts.google.com/o"] { assert!(permise(a), "{a}"); }
        for a in ["http://x.com/", "https://x.com.mal.fr/", "https://malx.com/", "https://x.com@mal.fr/", "https://mal.fr/x.com", "file:///c:/a", "https://x.com:8080/", "https://mal.fr\\.x.com/"] { assert!(!permise(a), "{a}"); }
    }
    #[test]
    fn mes_posts_seulement_sur_ma_page_et_tendances() {
        let (_d, x) = x();
        relie(&x);
        assert_eq!(x.recevoir(&Page::Moi, &[page(vec![brut("Essai_1", 1, 2), brut("autre", 2, 2)])]).unwrap(), 1);
        x.recevoir(&Page::Dossier(Dossier { id: "12".into(), nom: "Idées".into() }), &[page(vec![brut("lea", 3, 5), brut("lea", 4, 40)])]).unwrap();
        x.changer(|d| { for p in &mut d.posts { p.theme = if p.id == "1" { "Cuisine".into() } else { "Sel".into() }; } Ok(()) }).unwrap();
        let v = x.vue();
        assert_eq!(v["tendances"], json!([{ "nom": "Cuisine", "n": 1, "avant": 0 }, { "nom": "Sel", "n": 1, "avant": 1 }]));
        assert_eq!(v["themes"], json!([{ "nom": "Cuisine", "n": 1, "vues": 10 }]));
        assert_eq!(v["posts"].as_array().unwrap().iter().filter(|p| p["dossier"] == "Idées").count(), 2);
        assert!(x.point().contains("3 posts lus") && x.point().contains("Cuisine"));
    }
    #[test]
    fn images_et_videos_des_posts_enregistres_seulement() {
        let (d, x) = x();
        relie(&x);
        let avec = |id: u64| Brut { images: vec!["https://pbs.twimg.com/media/AbCd1?format=jpg&name=small".into(), "https://mal.fr/media/x.jpg".into(), "https://pbs.twimg.com/profile_images/1/a.jpg".into()], video: true, ..brut("lea", id, 1) };
        x.recevoir(&Page::Likes, &[page(vec![avec(1)])]).unwrap();
        x.recevoir(&Page::Signets, &[page(vec![Brut { prive: true, ..avec(2) }, brut("lea", 3, 1)])]).unwrap();
        let plus_tard = |x: &X| x.changer(|d| { d.essai = Some(Local::now() - Duration::minutes(4)); d.media_essai = None; Ok(()) }).unwrap();
        assert!(x.media_du(true).is_none(), "une page vient d'être lue");
        plus_tard(&x);
        assert!(x.media_du(true).is_none(), "ni les likes, ni un compte protégé, ni un post sans image");
        x.recevoir(&Page::Signets, &[page(vec![avec(4), avec(5), avec(6), avec(7)])]).unwrap();
        plus_tard(&x);
        let p = x.media_du(true).unwrap();
        assert_eq!((p.images.clone(), p.video), (vec!["AbCd1.jpg".to_string()], true));
        assert!(x.media_du(false).is_none(), "sans yt-dlp, la vidéo attend");
        // Coupé, ou en route depuis moins de 15 minutes : rien.
        x.ordre(Ordre::Medias { actif: false }).unwrap(); assert!(x.media_du(true).is_none()); x.ordre(Ordre::Medias { actif: true }).unwrap();
        x.media_recu(&p.id, Ok((vec![format!("x-medias/{}/video.mp4", p.id)], 30))).unwrap();
        assert!(x.media_du(true).is_none(), "une chose toutes les 15 minutes");
        assert_eq!((x.coeur.public_vue()["attente"].as_array().unwrap().len(), x.a_comparer(&[]).len()), (1, 1));
        // Vu de l'extérieur, il n'est pas public : il ne partira jamais, même si le cadenas disparaît.
        plus_tard(&x);
        let q = x.media_du(true).unwrap();
        x.media_recu(&q.id, Err(Raison::PasPublic)).unwrap();
        x.recevoir(&Page::Signets, &[page(vec![avec(q.id.parse().unwrap())])]).unwrap();
        assert!(x.lire(|d| d.posts.iter().find(|p| p.id == q.id).unwrap().public) == Some(false) && x.a_comparer(&[q.id]).is_empty());
        // Un raté du post : deux essais. yt-dlp absent : on attend.
        plus_tard(&x);
        let r = x.media_du(true).unwrap();
        x.media_recu(&r.id, Err(Raison::Autre("Il manque « yt-dlp » : page Machine.".into()))).unwrap();
        for _ in 0..2 { plus_tard(&x); assert_eq!(x.media_du(true).unwrap().id, r.id); x.media_recu(&r.id, Err(Raison::Autre("raté".into()))).unwrap(); }
        plus_tard(&x);
        let s = x.media_du(true).unwrap();
        assert_ne!(s.id, r.id);
        // Au premier refus de X, tout s'arrête 24 h : les pages aussi.
        x.media_recu(&s.id, Err(Raison::Bloque)).unwrap();
        x.changer(|d| { (d.essai, d.media_essai) = (None, None); Ok(()) }).unwrap();
        assert!(x.media_du(true).is_none() && x.du().is_none() && !x.vue()["pause"].is_null());
        // Une base écrite avant : les posts se relisent, rien n'est pris au hasard.
        let f = d.path().join("donnees/modules/x.json");
        let mut v: Value = mains::lire_json(&f).unwrap();
        for p in v["posts"].as_array_mut().unwrap() { for k in ["images", "video", "public", "media", "essais", "fichiers", "duree"] { p.as_object_mut().unwrap().remove(k); } }
        v.as_object_mut().unwrap().remove("medias"); v["pause"] = Value::Null;
        mains::ecrire_json(&f, &v).unwrap();
        let y = X::ouvrir(x.coeur.clone());
        assert!(y.media_du(true).is_none() && y.vue()["medias"] == true && y.vue()["nombres"]["total"] == 7);
    }
    #[test]
    fn le_script_ne_fait_que_lire() {
        for m in ["click", "fetch(", "XMLHttp", "submit", "dispatchEvent", ".value", "eval", "innerHTML =", "localStorage", "cookie", "import("] { assert!(!LECTURE.contains(m), "{m}"); }
    }
}
