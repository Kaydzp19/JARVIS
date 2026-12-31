//! Les modèles de Kayd : ceux qu'il a ajoutés, et eux seuls. Rien par défaut, rien de conseillé.
//!
//! Une clé dit d'où vient un modèle : « ollama:… » et « srv:<serveur>:… » tournent sur ce PC,
//! « claude:… », « chatgpt:… », « gemini:… » et « grok:… » sont en ligne.
//! « auto » suit les règles de Kayd, seulement parmi ses modèles. Ce qui est privé reste local : ce n'est pas une règle, c'est du code.

use crate::budget::Forfait;
use crate::ollama::{self, Effort, Question, Reglage, Serveur as Acces};
use crate::sensible::{niveau, simplifier, Niveau};
use crate::{Coeur, Panne};
use chrono::{DateTime, Local};
use mains::{Jeton, Mains};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Instant;

pub const AUTO: &str = "auto";
pub const AUCUN: &str = "Aucun modèle n'est branché. Ouvre « Modèles » pour en ajouter un.";
const AUCUN_LOCAL: &str = "Ceci reste sur ton PC, et aucun modèle local n'est branché. Ouvre « Modèles » pour en ajouter un.";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Source { Ollama, Serveur, Claude, Chatgpt, Gemini, Grok }
impl Source {
    pub fn local(self) -> bool { matches!(self, Source::Ollama | Source::Serveur) }
    pub fn nom(self) -> &'static str { match self { Source::Ollama => "Ollama", Source::Serveur => "Serveur", Source::Claude => "Claude", Source::Chatgpt => "ChatGPT", Source::Gemini => "Gemini", Source::Grok => "Grok" } }
}
/// (d'où il vient, son nom chez lui). `None` : ce n'est pas une clé de modèle.
pub fn lire_cle(cle: &str) -> Option<(Source, &str)> {
    let (s, nom) = cle.split_once(':')?;
    let s = match s { "ollama" => Source::Ollama, "srv" => Source::Serveur, "claude" => Source::Claude, "chatgpt" => Source::Chatgpt, "gemini" => Source::Gemini, "grok" => Source::Grok, _ => return None };
    let bon = |n: &str| !n.is_empty() && n.chars().count() <= 200 && !n.chars().any(char::is_control) && !n.starts_with('-');
    let nom = if s == Source::Serveur { nom.split_once(':').filter(|(id, _)| !id.is_empty())?.1 } else { nom };
    if !bon(nom) || (s == Source::Claude && !["haiku", "sonnet", "opus", "fable"].contains(&nom)) { return None; }
    Some((s, nom))
}
pub fn est_local(cle: &str) -> bool { lire_cle(cle).is_some_and(|(s, _)| s.local()) }
/// Le nom que comprend `Ollama::discuter`.
fn appel(cle: &str) -> String { cle.strip_prefix("ollama:").unwrap_or(cle).into() }
/// Un modèle de vecteurs sert à chercher, pas à parler.
fn pour_chercher(nom: &str) -> bool { let n = nom.to_lowercase(); n.contains("embed") || n.contains("bge-") || n.contains("minilm") }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Essai { pub t: DateTime<Local>, pub ok: bool, pub ms: u64, pub vitesse: f64, pub message: String }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Mien { pub cle: String, pub octets: u64, pub vision: bool, pub reglages: Reglage, pub essai: Option<Essai> }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Serveur { pub id: String, pub nom: String, pub adresse: String, pub jeton: bool }
/// Qui sert à quoi. Vide : pas choisi.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Roles { pub conversation: String, pub images: String, pub recherche: String, pub nuit: String, /** Une deuxième lecture, sur le PC, avant tout envoi en ligne. */ pub relecture: String,
    /// Celui de l'Évaluateur : il juge le travail des autres. Vide : le modèle des travaux de fond.
    pub evaluateur: String,
    /// Celui de l'Entraîneur. Vide : l'Entraîneur est éteint. Jamais rempli tout seul.
    pub entraineur: String }
/// Kayd se passe de ce travail. Un rôle vide, lui, est rempli tout seul avec ses modèles.
pub const SANS: &str = "non";
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Si { pub mots: Vec<String>, pub genre: String, pub effort: String, pub sensible: Option<bool> }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Regle { pub id: u64, pub nom: String, pub si: Si, pub alors: String, pub active: bool }

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Sorte { #[default] Contient, Exact, /** La réponse ne doit PAS contenir ces mots. */ Sans, /** Kayd juge lui-même. */ Relire }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct MaQuestion { pub id: u64, pub question: String, pub attendu: String, pub sorte: Sorte }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Rendu { pub id: u64, pub texte: String }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Resultat { pub cle: String, pub t: DateTime<Local>, pub reussies: usize, /** Celles que le code sait corriger. */ pub total: usize, pub vitesse: f64, pub premier_mot_ms: u64, pub ratees: Vec<u64>, pub reponses: Vec<Rendu> }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Examen { pub questions: Vec<MaQuestion>, pub resultats: Vec<Resultat> }

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Carte { pub miens: Vec<Mien>, pub serveurs: Vec<Serveur>, pub roles: Roles, pub regles: Vec<Regle>, pub examen: Examen }

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Ordre {
    Ajouter { cle: String },
    Retirer { cle: String, #[serde(default)] effacer: bool },
    Regler { cle: String, reglages: Reglage },
    Role { role: String, cle: String },
    Regles { regles: Vec<Regle> },
    ServeurAjouter { nom: String, adresse: String, #[serde(default)] jeton: String },
    ServeurRetirer { id: String },
    ExamenQuestions { questions: Vec<MaQuestion> },
}

pub struct Modeles { fichier: PathBuf, mains: Arc<Mains>, ollama: ollama::Ollama, carte: Mutex<Carte> }
fn net(t: &str, n: usize) -> String { t.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(n).collect::<String>().trim().into() }
fn secret(id: &str) -> String { format!("serveur-{id}") }

impl Modeles {
    pub fn ouvrir(mains: Arc<Mains>, ollama: ollama::Ollama) -> Self {
        let fichier = mains.dossiers().racine.join("modeles.json");
        let m = Modeles { carte: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier, mains, ollama };
        m.accorder(&m.carte());
        m
    }
    pub fn carte(&self) -> Carte { self.carte.lock().unwrap_or_else(|p| p.into_inner()).clone() }
    fn acces(&self, s: &Serveur) -> Acces { Acces { adresse: s.adresse.clone(), jeton: s.jeton.then(|| self.mains.secret_lire(&secret(&s.id))).flatten() } }
    /// Donne au client local les adresses et les réglages.
    fn accorder(&self, c: &Carte) {
        let serveurs = c.serveurs.iter().map(|s| (s.id.clone(), self.acces(s))).collect();
        self.ollama.accorder(serveurs, c.miens.iter().filter(|m| est_local(&m.cle)).map(|m| (appel(&m.cle), m.reglages.sain())).collect::<HashMap<_, _>>());
    }
    pub fn changer<T>(&self, f: impl FnOnce(&mut Carte) -> Result<T, Panne>) -> Result<T, Panne> {
        let mut g = self.carte.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        let r = f(&mut n)?;
        // Un rôle ou une règle ne pointe jamais vers un modèle parti.
        let la = |c: &str| n.miens.iter().any(|m| m.cle == c);
        let garder = |c: &mut String| if c != SANS && !la(c) { c.clear(); };
        let mut o = n.roles.clone();
        if o.conversation != AUTO { garder(&mut o.conversation); }
        for x in [&mut o.images, &mut o.recherche, &mut o.nuit, &mut o.relecture, &mut o.evaluateur, &mut o.entraineur] { garder(x); }
        n.regles.iter_mut().filter(|r| !g.miens.is_empty() && !n.miens.iter().any(|m| m.cle == r.alors)).for_each(|r| r.active = false);
        n.roles = o;
        if n != *g { mains::ecrire_json(&self.fichier, &n).map_err(|e| Panne(e.0))?; self.accorder(&n); *g = n; }
        Ok(r)
    }
    pub fn mien(&self, cle: &str) -> Option<Mien> { self.carte().miens.into_iter().find(|m| m.cle == cle) }

    /// Un serveur venu d'un fichier : seulement sur ce PC, et sans son jeton.
    pub fn importer_serveur(&self, s: &Serveur) -> Result<(), Panne> {
        let adresse = ollama::adresse_locale(&s.adresse)?;
        let id = net(&s.id, 20);
        if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric()) { return Err(Panne::de("Ce serveur est illisible.")); }
        self.changer(|c| {
            if c.serveurs.iter().any(|x| x.adresse == adresse) { return Ok(()); }
            if c.serveurs.len() >= 10 || c.serveurs.iter().any(|x| x.id == id) { return Err(Panne::de("Ajoute ce serveur à la main.")); }
            c.serveurs.push(Serveur { id, nom: net(&s.nom, 60), adresse, jeton: false });
            Ok(())
        })
    }
    /// Des règles et des questions venues d'un fichier : ajoutées à la suite, les règles éteintes.
    pub fn importer_regles(&self, regles: Vec<Regle>, questions: Vec<MaQuestion>) -> Result<(), Panne> {
        let c = self.carte();
        let (mut r, mut q) = (c.regles, c.examen.questions);
        for x in regles.into_iter().map(|x| Regle { id: 0, active: false, ..x }) { if !r.iter().any(|y| Regle { id: 0, active: false, ..y.clone() } == x) { r.push(x); } }
        for x in questions { if !q.iter().any(|y| y.question == x.question) { q.push(MaQuestion { id: 0, ..x }); } }
        self.regles(r)?;
        self.questions(q)
    }

    /// Ajoute un modèle déjà vérifié par `Coeur::modeles_ordre`.
    pub fn ajouter(&self, cle: &str, octets: u64, vision: bool) -> Result<(), Panne> {
        let (s, _) = lire_cle(cle).ok_or(Panne::de("Ce nom de modèle est illisible."))?;
        self.changer(|c| {
            if s == Source::Serveur && !c.serveurs.iter().any(|x| cle.starts_with(&format!("srv:{}:", x.id))) { return Err(Panne::de("Ajoute d'abord ce serveur.")); }
            if c.miens.len() >= 60 { return Err(Panne::de("60 modèles au plus : retires-en un.")); }
            match c.miens.iter_mut().find(|m| m.cle == cle) { Some(m) => (m.octets, m.vision) = (octets, vision), None => c.miens.push(Mien { cle: cle.into(), octets, vision, ..Default::default() }) }
            Ok(())
        })
    }
    fn regles(&self, l: Vec<Regle>) -> Result<(), Panne> {
        if l.len() > 40 { return Err(Panne::de("40 règles au plus.")); }
        self.changer(|c| {
            let mut n = c.regles.iter().chain(&l).map(|r| r.id).max().unwrap_or(0);
            let mut vus = Vec::new();
            c.regles = l.into_iter().map(|mut r| {
                if r.id == 0 || vus.contains(&r.id) { n += 1; r.id = n; }
                vus.push(r.id);
                r.nom = net(&r.nom, 80);
                r.si.mots = r.si.mots.iter().map(|m| net(m, 60)).filter(|m| !m.is_empty()).take(30).collect();
                if !["code", "image", "action", "courte", "longue"].contains(&r.si.genre.as_str()) { r.si.genre.clear(); }
                if !["rapide", "normal", "approfondi", "maximum"].contains(&r.si.effort.as_str()) { r.si.effort.clear(); }
                r
            }).collect();
            if c.regles.iter().any(|r| r.active && !c.miens.iter().any(|m| m.cle == r.alors)) { return Err(Panne::de("Chaque règle allumée doit finir par un de tes modèles.")); }
            Ok(())
        })
    }
    fn questions(&self, l: Vec<MaQuestion>) -> Result<(), Panne> {
        if l.len() > 60 { return Err(Panne::de("60 questions au plus.")); }
        self.changer(|c| {
            let mut n = c.examen.questions.iter().chain(&l).map(|q| q.id).max().unwrap_or(0);
            let mut q: Vec<MaQuestion> = Vec::new();
            for mut x in l {
                (x.question, x.attendu) = (x.question.trim().chars().take(2000).collect(), net(&x.attendu, 300));
                if x.question.is_empty() { continue; }
                if x.sorte != Sorte::Relire && x.attendu.is_empty() { return Err(Panne::de("Écris ce que la réponse doit contenir, ou choisis « je relis moi-même ».")); }
                if x.id == 0 || q.iter().any(|y| y.id == x.id) { n += 1; x.id = n; }
                q.push(x);
            }
            // Une question changée : les anciennes notes ne veulent plus rien dire.
            if q != c.examen.questions { c.examen.resultats.clear(); }
            c.examen.questions = q;
            Ok(())
        })
    }

    /// Le modèle local d'un travail interne : celui du rôle, sinon celui de la conversation, sinon le premier modèle local de Kayd.
    fn local_pour(&self, role: &str) -> Result<String, Panne> {
        let c = self.carte();
        [role.to_string(), c.roles.conversation.clone()].into_iter().find(|x| est_local(x))
            .or_else(|| c.miens.iter().map(|m| &m.cle).find(|x| est_local(x) && !pour_chercher(x) && **x != c.roles.recherche).cloned())
            .ok_or_else(|| Panne::de(if c.miens.is_empty() { AUCUN } else { AUCUN_LOCAL }))
    }
    /// Qui fait les travaux de fond : le choix de Kayd, sinon ce que ses modèles savent faire. Vide : aucun ne sait.
    pub fn roles_remplis(&self) -> Roles {
        let c = self.carte();
        let parle = self.local_pour("").unwrap_or_default();
        let ou = |r: &str, auto: String| if r == SANS { String::new() } else if est_local(r) { r.to_string() } else { auto };
        let voit = |x: &str| c.miens.iter().any(|m| m.cle == x && m.vision);
        let images = if voit(&parle) { parle.clone() } else { c.miens.iter().filter(|m| m.vision && est_local(&m.cle)).map(|m| m.cle.clone()).next().unwrap_or_default() };
        let recherche = c.miens.iter().map(|m| m.cle.clone()).find(|x| est_local(x) && pour_chercher(x)).unwrap_or_default();
        Roles { conversation: c.roles.conversation.clone(), images: ou(&c.roles.images, images), recherche: ou(&c.roles.recherche, recherche), nuit: ou(&c.roles.nuit, parle.clone()), relecture: ou(&c.roles.relecture, parle), evaluateur: ou(&c.roles.evaluateur, String::new()), entraineur: ou(&c.roles.entraineur, String::new()) }
    }
    /// « auto » : la première règle qui convient et qui peut servir. Rend la clé et la raison, à montrer.
    pub fn choisir(&self, d: &Situation) -> Result<(String, String), Panne> {
        let c = self.carte();
        let bon = |cle: &str| c.miens.iter().any(|m| m.cle == cle) && (est_local(cle) || !(d.sensible || d.action)) && (!d.image || c.miens.iter().any(|m| m.cle == cle && m.vision));
        let t = simplifier(d.texte);
        let n = t.chars().count();
        for r in c.regles.iter().filter(|r| r.active && bon(&r.alors)) {
            let genre = match r.si.genre.as_str() { "" => true, "code" => d.code, "image" => d.image, "action" => d.action, "courte" => n < 160, "longue" => n > 1200, _ => false };
            let mots = r.si.mots.is_empty() || r.si.mots.iter().any(|m| contient(&t, m));
            let effort = r.si.effort.is_empty() || json!(d.effort) == r.si.effort.as_str();
            if genre && mots && effort && r.si.sensible.is_none_or(|s| s == d.sensible) { return Ok((r.alors.clone(), format!("ta règle « {} »", if r.nom.is_empty() { "sans nom" } else { &r.nom }))); }
        }
        if let Ok(l) = self.local_pour("") { if bon(&l) || !d.image { return Ok((l, if d.sensible { "c'est privé : ça reste sur ton PC" } else { "aucune règle ne convient : ton modèle local" }.into())); } }
        c.miens.iter().find(|m| bon(&m.cle) && !pour_chercher(&m.cle)).map(|m| (m.cle.clone(), "aucune règle ne convient : ton premier modèle".into()))
            .ok_or_else(|| Panne::de(if c.miens.is_empty() { AUCUN } else if d.image { "Aucun de tes modèles ne lit les images." } else { AUCUN_LOCAL }))
    }
    /// Un modèle en ligne de Kayd : l'aide, quand le PC n'a pas su. Claude d'abord. `None` : il n'en a pas branché.
    pub fn aide(&self) -> Option<String> { self.de_claude().or_else(|| self.carte().miens.into_iter().map(|m| m.cle).find(|c| !est_local(c))) }
    pub fn de_claude(&self) -> Option<String> { self.carte().miens.into_iter().map(|m| m.cle).find(|c| c.starts_with("claude:")) }
}
fn contient(texte: &str, mots: &str) -> bool { let m = simplifier(mots); !m.is_empty() && texte.match_indices(&m).any(|(i, _)| !texte[..i].chars().next_back().is_some_and(char::is_alphanumeric)) }

/// Ce que les règles regardent. `sensible` vient du code, jamais d'une IA.
pub struct Situation<'a> { pub texte: &'a str, pub code: bool, pub action: bool, pub image: bool, pub effort: Effort, pub sensible: bool }

/// « tient » : le modèle, sa conversation et un peu de marge.
fn tient(octets: u64, carte_mo: Option<f64>, memoire_mo: f64) -> &'static str {
    if octets == 0 { return "inconnu"; }
    let besoin = octets as f64 / 1_048_576.0 * 1.2;
    match carte_mo { Some(c) if besoin <= c => "oui", Some(c) if besoin <= c + memoire_mo * 0.6 => "partie", Some(_) => "non", None => "inconnu" }
}

/// Corrige une réponse. `None` : à Kayd de juger.
pub fn juger(q: &MaQuestion, reponse: &str) -> Option<bool> {
    let r = simplifier(reponse);
    // « Paris | la capitale » : une seule des façons de dire suffit.
    let mut l = q.attendu.split('|').map(|x| simplifier(x.trim())).filter(|x| !x.is_empty());
    match q.sorte {
        Sorte::Relire => None,
        Sorte::Contient => Some(l.any(|m| contient(&r, &m))),
        Sorte::Exact => { let p = |t: &str| t.trim_matches(|c: char| c.is_whitespace() || ".!\"'«»*".contains(c)).to_string(); Some(l.any(|m| p(&r) == p(&m))) }
        Sorte::Sans => Some(!r.trim().is_empty() && !l.any(|m| contient(&r, &m))),
    }
}

/// Une réponse, d'où qu'elle vienne.
#[derive(Debug, Clone, Default)]
pub struct Dite { pub texte: String, pub jetons_lus: u64, pub jetons_ecrits: u64, pub vitesse: f64, pub premier_mot_ms: u64 }

impl Coeur {
    /// Le modèle de Claude choisi par Kayd ; s'il n'en a pas choisi, celui de tous les jours. Que Claude soit branché se vérifie ailleurs.
    pub(crate) fn claude_voulu(&self) -> String { self.modeles.de_claude().unwrap_or("claude:sonnet".into()) }
    /// Le modèle local de conversation, choisi par Kayd.
    pub async fn modele_local(&self) -> Result<String, Panne> { self.verifie(self.modeles.local_pour("")?).await }
    /// Celui des travaux de fond ; sinon celui de la conversation.
    pub async fn modele_nuit(&self) -> Result<String, Panne> { let c = self.modeles.carte().roles.nuit; self.verifie(self.modeles.local_pour(&c)?).await }
    /// Celui qui juge : l'Évaluateur. Sinon celui des travaux de fond.
    pub async fn modele_juge(&self) -> Result<String, Panne> { let r = self.modeles.carte().roles; self.verifie(self.modeles.local_pour(if est_local(&r.evaluateur) { &r.evaluateur } else { &r.nuit })?).await }
    /// Celui qui prépare les exercices. Aucun : l'Entraîneur est éteint.
    pub async fn modele_entraineur(&self) -> Result<String, Panne> {
        let c = self.modeles.carte();
        if !est_local(&c.roles.entraineur) || !c.miens.iter().any(|m| m.cle == c.roles.entraineur) { return Err(Panne::de("L'Entraîneur est éteint : choisis son modèle local dans « Mon équipe », sous « Les travaux de fond ».")); }
        self.verifie(c.roles.entraineur).await
    }
    /// Celui qui lit les images. Jamais en ligne.
    pub async fn modele_images(&self) -> Result<String, Panne> {
        let c = self.modeles.carte();
        let voit = |x: &str| est_local(x) && c.miens.iter().any(|m| m.cle == x && m.vision);
        let l = [c.roles.images.clone(), c.roles.conversation.clone()].into_iter().find(|x| voit(x)).or_else(|| c.miens.iter().map(|m| m.cle.clone()).find(|x| voit(x)))
            .ok_or(Panne::de("Aucun de tes modèles locaux ne lit les images. Ajoutes-en un dans « Modèles »."))?;
        self.verifie(l).await
    }
    /// Le modèle qui transforme les notes en vecteurs. `None` : la recherche se fait par les mots.
    pub async fn modele_recherche(&self) -> Option<String> {
        let c = self.modeles.roles_remplis().recherche;
        if c.is_empty() { return None; }
        self.verifie(c).await.ok()
    }
    /// Est-il encore sur ce PC ? Rend le nom à appeler.
    async fn verifie(&self, cle: String) -> Result<String, Panne> {
        if let Some(n) = cle.strip_prefix("ollama:") { if !self.ollama.modeles().await?.iter().any(|m| meme(&m.nom, n)) { return Err(Panne::de(format!("Le modèle « {n} » n'est plus sur ce PC. Ouvre « Modèles »."))); } }
        Ok(appel(&cle))
    }
    pub(crate) async fn appel_local(&self, cle: &str) -> Result<String, Panne> { if est_local(cle) && self.modeles.mien(cle).is_some() { self.verifie(cle.into()).await } else { Err(Panne::de("Ce modèle n'est pas dans tes modèles.")) } }

    /// Parle à un modèle en ligne : du texte aller, du texte retour, aucun outil. L'appelant a déjà vérifié que rien n'est privé.
    pub(crate) async fn en_ligne(&self, cle: &str, effort: Effort, consigne: &str, question: &str, voulu: bool, jeton: &Jeton, morceau: impl FnMut(&str) + Send) -> Result<Dite, Panne> {
        // À Gemini, seule la question part : c'est elle qui doit être publique.
        let part = if cle.starts_with("gemini:") { question.to_string() } else { format!("{consigne}\n{question}") };
        self.en_ligne_permis(cle, &part, voulu)?;
        self.relire(question, jeton).await?;
        let (source, nom) = lire_cle(cle).ok_or(Panne::de("Ce modèle est inconnu."))?;
        let dossier = self.mains.dossiers().travail();
        let _ = std::fs::create_dir_all(&dossier);
        let mut premier = 0;
        let debut = Instant::now();
        let mut morceau = morceau;
        let suivi = |t: &str| { if premier == 0 { premier = debut.elapsed().as_millis() as u64; } morceau(t) };
        let r = match source {
            Source::Claude => match crate::claude::demander(nom, consigne, question, &dossier, jeton, suivi).await {
                Ok(r) => { let _ = self.budget.compter(r.cout, r.forfait.clone()); Ok(r) }
                Err((p, f)) => { let _: &Option<Forfait> = &f; let _ = self.budget.compter(0.0, f); Err(p) }
            },
            _ => crate::en_ligne::demander(source, nom, effort, consigne, question, &dossier, &self.mains, jeton, suivi).await,
        }?;
        Ok(Dite { texte: r.texte, jetons_lus: r.jetons_lus, jetons_ecrits: r.jetons_ecrits, vitesse: 0.0, premier_mot_ms: premier })
    }
    /// Ce texte peut-il partir vers ce modèle ? Le code décide, jamais une IA.
    pub(crate) fn en_ligne_permis(&self, cle: &str, texte: &str, voulu: bool) -> Result<(), Panne> {
        if niveau(texte, &self.mots()) != Niveau::Libre { return Err(Panne::de(PRIVE)); }
        let (source, _) = lire_cle(cle).filter(|(s, _)| !s.local()).ok_or(Panne::de("Ce modèle n'est pas en ligne."))?;
        let r = self.reglages();
        if source == Source::Claude {
            if !r.claude_actif { return Err(Panne::de("Claude n'est pas branché. Ouvre « Connexions ».")); }
            if crate::claude::cle_payante() { return Err(Panne::de("Une clé Anthropic payante existe sur ce PC : retire-la d'abord.")); }
            if !crate::claude::installe() { return Err(Panne::de("Claude Code n'est pas installé.")); }
            return self.budget.autorise(&r, voulu).map_err(Panne);
        }
        if !r.nuages.contains(&source) { return Err(Panne::de("Cette IA n'est pas branchée. Ouvre « Connexions ».")); }
        if source == Source::Gemini { crate::en_ligne::public(texte).map_err(|e| Panne(format!("{RESTE}{e}")))?; }
        Ok(())
    }
    /// La deuxième lecture, si Kayd l'a demandée : un modèle du PC relit avant l'envoi. Un doute ou une panne : rien ne part.
    pub(crate) async fn relire(&self, texte: &str, jeton: &Jeton) -> Result<(), Panne> {
        let r = self.modeles.roles_remplis().relecture;
        if r.is_empty() { return Ok(()); }
        let modele = self.appel_local(&r).await.map_err(|_| Panne::de(RELECTURE))?;
        let forme = json!({ "type": "object", "required": ["prive"], "properties": { "prive": { "type": "boolean" } } });
        // Tout est relu, morceau par morceau : rien ne part sans avoir été vu.
        for morceau in texte.chars().collect::<Vec<_>>().chunks(6000) {
            let v = self.interroger_avec(modele.clone(), "Relecture", "Ce texte va partir vers une IA en ligne. Dis si c'est « prive » : santé, état mental, cours et notes d'école, mot de passe, adresse, argent, vie de quelqu'un, ou notes personnelles. Dans le doute : vrai.", &morceau.iter().collect::<String>(), &forme, 0.0, jeton).await
                .map_err(|p| if p.0 == crate::ARRETE { p } else { Panne::de(RELECTURE) })?;
            if v["prive"] != false { return Err(Panne::de(PRIVE)); }
        }
        Ok(())
    }

    /// Pose une question simple à un modèle de Kayd (essai, examen). Rien n'est caché : la clé dit où ça part.
    pub async fn poser(&self, cle: &str, question: &str, jeton: &Jeton) -> Result<Dite, Panne> {
        const CONSIGNE: &str = "Réponds en français simple, en texte brut, court et factuel. Si tu ne sais pas, dis-le.";
        if !est_local(cle) { return self.en_ligne(cle, Effort::Normal, CONSIGNE, question, true, jeton, |_| {}).await; }
        let modele = self.appel_local(cle).await?;
        let m = [json!({ "role": "system", "content": CONSIGNE }), json!({ "role": "user", "content": question })];
        let r = self.ollama.discuter_avec(Question { modele: &modele, messages: &m, outils: &[], contexte: 4096, temperature: 0.3, format: None }, Some(Effort::Normal), jeton, |_| {}).await?;
        Ok(Dite { texte: r.texte, jetons_lus: r.jetons_lus, jetons_ecrits: r.jetons_ecrits, vitesse: r.vitesse, premier_mot_ms: r.premier_mot_ms })
    }
    pub async fn modele_essayer(&self, cle: &str, jeton: &Jeton) -> Result<Essai, Panne> {
        if self.modeles.mien(cle).is_none() { return Err(Panne::de("Ce modèle n'est pas dans tes modèles.")); }
        let debut = Instant::now();
        let chercheur = pour_chercher(cle) || self.modeles.carte().roles.recherche == cle;
        let r = if est_local(cle) && chercheur { match self.appel_local(cle).await { Ok(m) => self.ollama.vecteurs(&m, &["bonjour".into()], jeton).await.map(|v| Dite { texte: format!("Il transforme un texte en {} nombres.", v[0].len()), ..Default::default() }), Err(p) => Err(p) } } else { self.poser(cle, "Réponds seulement : bonjour.", jeton).await };
        let ms = debut.elapsed().as_millis() as u64;
        let e = match r {
            Ok(d) if d.texte.trim().is_empty() => Essai { t: Local::now(), ok: false, ms, vitesse: 0.0, message: "Il répond, mais sans aucun texte.".into() },
            Ok(d) => Essai { t: Local::now(), ok: true, ms, vitesse: d.vitesse, message: net(&d.texte, 160) },
            Err(p) if p.0 == crate::ARRETE => return Err(p),
            Err(p) => Essai { t: Local::now(), ok: false, ms, vitesse: 0.0, message: p.0 },
        };
        self.modeles.changer(|c| { if let Some(m) = c.miens.iter_mut().find(|m| m.cle == cle) { m.essai = Some(e.clone()); } Ok(()) })?;
        Ok(e)
    }
    /// Les questions de Kayd, posées à un de ses modèles, corrigées par du code.
    pub async fn modele_examiner(&self, cle: &str, jeton: &Jeton, suivi: impl Fn(usize, usize)) -> Result<Resultat, Panne> {
        let q = self.modeles.carte().examen.questions;
        if q.is_empty() { return Err(Panne::de("Écris d'abord au moins une question d'examen.")); }
        if self.modeles.mien(cle).is_none() { return Err(Panne::de("Ce modèle n'est pas dans tes modèles.")); }
        let mut x = Resultat { cle: cle.into(), t: Local::now(), reussies: 0, total: 0, vitesse: 0.0, premier_mot_ms: 0, ratees: vec![], reponses: vec![] };
        let (mut v, mut p, mut lus) = (0.0, 0, 0);
        for (i, une) in q.iter().enumerate() {
            suivi(i, q.len());
            let r = self.poser(cle, &une.question, jeton).await;
            if let Err(e) = &r { if e.0 == crate::ARRETE { return Err(e.clone()); } }
            // Un modèle qui n'est pas là ne passe pas l'examen : ce n'est pas une mauvaise note.
            if let (0, Err(e)) = (i, &r) { if e.0 != PRIVE { return Err(e.clone()); } }
            let texte = match &r { Ok(d) => { v += d.vitesse; p += d.premier_mot_ms; lus += 1; d.texte.clone() } Err(e) => format!("Pas de réponse : {}", e.0) };
            let bon = if r.is_ok() { juger(une, &texte) } else { Some(false) };
            if let Some(b) = bon { x.total += 1; if b { x.reussies += 1 } else { x.ratees.push(une.id) } }
            x.reponses.push(Rendu { id: une.id, texte: texte.trim().chars().take(3000).collect() });
        }
        suivi(q.len(), q.len());
        if lus > 0 { (x.vitesse, x.premier_mot_ms) = (v / lus as f64, p / lus); }
        self.modeles.changer(|c| { c.examen.resultats.retain(|r| r.cle != cle); c.examen.resultats.push(x.clone()); Ok(()) })?;
        Ok(x)
    }

    pub async fn modeles_ordre(&self, o: Ordre) -> Result<(), Panne> {
        let m = &self.modeles;
        match o {
            Ordre::Ajouter { cle } => {
                let (s, nom) = lire_cle(&cle).ok_or(Panne::de("Ce nom de modèle est illisible."))?;
                if s != Source::Ollama { return m.ajouter(&cle, 0, false); }
                let l = self.ollama.modeles().await?;
                let x = l.iter().find(|x| meme(&x.nom, nom)).ok_or(Panne::de("Ce modèle n'est pas encore sur ton PC : télécharge-le."))?;
                m.ajouter(&format!("ollama:{}", x.nom), x.octets, x.vision)
            }
            Ordre::Retirer { cle, effacer } => {
                if effacer {
                    let n = cle.strip_prefix("ollama:").ok_or(Panne::de("Seul un modèle d'Ollama s'efface d'ici."))?.to_string();
                    let (mains, cible) = (self.mains.clone(), n.clone());
                    let oui = tokio::task::spawn_blocking(move || mains.confirmer(mains::Verrou::Suppression, "effacer un modèle du disque", cible, "il faudra le télécharger de nouveau")).await.unwrap_or(false);
                    if !oui { return Err(Panne::de("Rien n'est effacé.")); }
                    self.ollama.effacer(&n).await?;
                }
                m.changer(|c| { c.miens.retain(|x| x.cle != cle); c.examen.resultats.retain(|r| r.cle != cle); Ok(()) })
            }
            Ordre::Regler { cle, reglages } => m.changer(|c| { c.miens.iter_mut().find(|x| x.cle == cle).ok_or(Panne::de("Ce modèle n'est pas dans tes modèles."))?.reglages = reglages.sain(); Ok(()) }),
            Ordre::Role { role, cle } => m.changer(|c| {
                if !(cle.is_empty() || cle == SANS || (role == "conversation" && cle == AUTO) || c.miens.iter().any(|x| x.cle == cle)) { return Err(Panne::de("Ce modèle n'est pas dans tes modèles.")); }
                // Les images, les notes, le travail de fond et la relecture touchent à du privé : sur le PC seulement.
                let sans = cle == SANS && ["recherche", "relecture"].contains(&role.as_str());
                if role != "conversation" && !cle.is_empty() && !sans && !est_local(&cle) { return Err(Panne::de("Ce travail touche à tes affaires privées : choisis un modèle de ton PC.")); }
                *match role.as_str() { "conversation" => &mut c.roles.conversation, "images" => &mut c.roles.images, "recherche" => &mut c.roles.recherche, "nuit" => &mut c.roles.nuit, "relecture" => &mut c.roles.relecture, "evaluateur" => &mut c.roles.evaluateur, "entraineur" => &mut c.roles.entraineur, _ => return Err(Panne::de("Rôle inconnu.")) } = cle;
                Ok(())
            }),
            Ordre::Regles { regles } => m.regles(regles),
            Ordre::ExamenQuestions { questions } => m.questions(questions),
            Ordre::ServeurAjouter { nom, adresse, jeton } => {
                let (adresse, jeton) = (ollama::adresse_locale(&adresse)?, jeton.trim().to_string());
                let nom = if net(&nom, 60).is_empty() { "Mon serveur".into() } else { net(&nom, 60) };
                let c = m.carte();
                if c.serveurs.len() >= 10 { return Err(Panne::de("10 serveurs au plus.")); }
                if c.serveurs.iter().any(|s| s.adresse == adresse) { return Err(Panne::de("Ce serveur est déjà là.")); }
                self.ollama.modeles_du_serveur(&Acces { adresse: adresse.clone(), jeton: (!jeton.is_empty()).then(|| jeton.clone()) }).await?;
                // Le numéro se choisit sous le même verrou : deux ajouts en même temps n'ont jamais le même.
                m.changer(|c| {
                    let id = (1..).map(|n: u32| format!("s{n}")).find(|i| !c.serveurs.iter().any(|s| s.id == *i)).expect("un numéro libre");
                    if !jeton.is_empty() { self.mains.secret_garder(&secret(&id), &jeton).map_err(|e| Panne(e.0))?; }
                    c.serveurs.push(Serveur { id, nom, adresse, jeton: !jeton.is_empty() });
                    Ok(())
                })
            }
            Ordre::ServeurRetirer { id } => {
                self.mains.secret_oublier(&secret(&id)).map_err(|e| Panne(e.0))?;
                m.changer(|c| { let p = format!("srv:{id}:"); c.serveurs.retain(|s| s.id != id); c.miens.retain(|x| !x.cle.starts_with(&p)); c.examen.resultats.retain(|r| !r.cle.starts_with(&p)); Ok(()) })
            }
        }
    }

    /// Tout ce que montre la page Modèles. Un service qui ne répond pas ne retarde pas les autres.
    pub async fn modeles_vue(&self) -> Value {
        let c = self.modeles.carte();
        let tel = tokio::task::spawn_blocking(|| mains::telemetrie::Telemetrie::default().lire());
        let (version, tel) = tokio::join!(self.ollama.version(), tel);
        let presents = if version.is_some() { self.ollama.modeles().await.unwrap_or_default() } else { vec![] };
        // La taille et la vision sont celles d'aujourd'hui.
        let _ = self.modeles.changer(|c| { for m in &mut c.miens { if let Some(p) = m.cle.strip_prefix("ollama:").and_then(|n| presents.iter().find(|p| meme(&p.nom, n))) { (m.octets, m.vision) = (p.octets, p.vision); } } Ok(()) });
        // Un modèle de recherche déjà installé : il se branche tout seul, si Kayd n'a rien choisi.
        if self.modeles.carte().roles.recherche.is_empty() && !c.miens.is_empty() && !c.miens.iter().any(|m| pour_chercher(&m.cle)) {
            if let Some(p) = presents.iter().find(|p| pour_chercher(&p.nom)) { let _ = self.modeles.ajouter(&format!("ollama:{}", p.nom), p.octets, false); }
        }
        let mut c = Carte { miens: self.modeles.carte().miens, ..c };
        let ajoute = |cle: &str| c.miens.iter().any(|m| m.cle == cle);
        let serveurs = futures_util::future::join_all(c.serveurs.iter().map(|s| async move { (s, self.ollama.modeles_du_serveur(&self.modeles.acces(s)).await) })).await;
        let nuages = crate::en_ligne::vue(self, &ajoute).await;
        let vs: Vec<Value> = serveurs.iter().map(|(s, r)| json!({ "id": s.id, "nom": s.nom, "adresse": s.adresse, "repond": r.is_ok(), "pourquoi": r.as_ref().err().map(|p| &p.0),
            "modeles": r.as_ref().map(|l| l.iter().map(|n| json!({ "nom": n, "ajoute": ajoute(&format!("srv:{}:{n}", s.id)) })).collect::<Vec<_>>()).unwrap_or_default() })).collect();
        let (carte, memoire) = match &tel { Ok(t) => (t.carte.as_ref().map(|c| (c.nom.clone(), c.memoire_totale_mo.map(f64::from))), t.memoire_totale as f64 / 1_048_576.0), Err(_) => (None, 0.0) };
        let place = carte.as_ref().and_then(|c| c.1);
        let present = |m: &Mien| match lire_cle(&m.cle) {
            Some((Source::Ollama, n)) => presents.iter().any(|p| meme(&p.nom, n)),
            Some((Source::Serveur, n)) => serveurs.iter().any(|(s, r)| m.cle.starts_with(&format!("srv:{}:", s.id)) && r.as_ref().is_ok_and(|l| l.iter().any(|x| x == n))),
            Some((s, _)) => nuages.iter().any(|x| x["id"] == json!(s) && x["pret"] == true),
            None => false,
        };
        let miens: Vec<Value> = c.miens.iter().filter_map(|m| { let (s, nom) = lire_cle(&m.cle)?; Some(json!({ "cle": m.cle, "nom": nom, "source": s, "local": s.local(), "octets": m.octets, "vision": m.vision, "present": present(m),
            "tient": if s.local() { tient(m.octets, place, memoire) } else { "inconnu" }, "reglages": m.reglages.sain(), "essai": m.essai })) }).collect();
        let presents: Vec<Value> = presents.iter().map(|p| json!({ "nom": p.nom, "octets": p.octets, "vision": p.vision, "ajoute": ajoute(&format!("ollama:{}", p.nom)) })).collect();
        c.examen.resultats.sort_by(|a, b| b.reussies.cmp(&a.reussies).then(b.vitesse.total_cmp(&a.vitesse)));
        json!({
            "ollama": { "installe": version.is_some() || mains::programmes::trouver(mains::programmes::Programme::Ollama).is_some(), "repond": version.is_some(), "version": version, "presents": presents },
            "serveurs": vs, "miens": miens, "nuages": nuages, "roles": c.roles, "roles_remplis": self.modeles.roles_remplis(), "regles": c.regles, "carte": carte.map(|(nom, mo)| json!({ "nom": nom, "memoire_mo": mo })), "examen": c.examen,
        })
    }
}
/// « gemma » et « gemma:latest » : le même modèle.
fn meme(a: &str, b: &str) -> bool { let l = |n: &str| if n.rsplit('/').next().unwrap_or(n).contains(':') { n.to_string() } else { format!("{n}:latest") }; l(a) == l(b) }

/// Tout refus d'envoyer commence ainsi : la conversation propose alors de répondre sur le PC.
pub const RESTE: &str = "Ça reste sur ton PC : ";
pub const PRIVE: &str = "Ça reste sur ton PC : il y a quelque chose de privé dedans.";
const RELECTURE: &str = "Ça reste sur ton PC : la relecture avant envoi n'a pas pu se faire. Ouvre Ollama, ou coupe cette relecture dans « Mon équipe ».";
/// Cette panne veut-elle dire « branche un modèle » ?
pub(crate) fn aucun(p: &str) -> bool { p == AUCUN || p == AUCUN_LOCAL }

#[cfg(test)]
mod tests {
    use super::*;
    fn neuf() -> (tempfile::TempDir, Modeles) { let d = tempfile::tempdir().unwrap(); let m = Arc::new(Mains::ouvrir(mains::Dossiers { racine: d.path().into() })); (d, Modeles::ouvrir(m, ollama::Ollama::a_l_adresse("http://127.0.0.1:9"))) }
    fn s(t: &str, sensible: bool) -> Situation<'_> { Situation { texte: t, code: false, action: false, image: false, effort: Effort::Normal, sensible } }

    #[test]
    fn rien_au_depart() {
        let (_d, m) = neuf();
        assert_eq!(m.carte(), Carte::default());
        assert_eq!(m.choisir(&s("salut", false)).unwrap_err().0, AUCUN);
        assert_eq!(m.local_pour("").unwrap_err().0, AUCUN);
    }
    #[test]
    fn les_cles() {
        for c in ["ollama:a", "ollama:a/b:4b", "srv:s1:mon modele", "claude:opus", "gemini:x-1", "chatgpt:defaut", "grok:defaut"] { assert!(lire_cle(c).is_some(), "{c}"); }
        for c in ["auto", "", "ollama:", "ollama:--serve", "srv:s1", "srv::x", "claude:gros", "openai:x", "gemini:a\nb"] { assert!(lire_cle(c).is_none(), "{c}"); }
        assert!(est_local("srv:s1:x") && !est_local("claude:opus") && meme("a", "a:latest") && !meme("a:1b", "a"));
    }
    #[test]
    fn le_prive_reste_local_quelle_que_soit_la_regle() {
        let (_d, m) = neuf();
        m.ajouter("claude:opus", 0, false).unwrap();
        assert!(m.choisir(&s("mon médecin", true)).is_err(), "aucun modèle local : personne");
        assert_eq!(m.choisir(&s("salut", false)).unwrap().0, "claude:opus");
        m.ajouter("ollama:a:1b", 10, false).unwrap();
        m.regles(vec![Regle { nom: "tout en ligne".into(), alors: "claude:opus".into(), active: true, si: Si { sensible: Some(true), ..Default::default() }, ..Default::default() }, Regle { nom: "poèmes".into(), alors: "claude:opus".into(), active: true, si: Si { mots: vec!["poème".into()], ..Default::default() }, ..Default::default() }]).unwrap();
        assert_eq!(m.choisir(&s("mon médecin", true)).unwrap().0, "ollama:a:1b");
        assert_eq!(m.choisir(&s("écris un POEME", false)).unwrap(), ("claude:opus".into(), "ta règle « poèmes »".into()));
        assert_eq!(m.choisir(&Situation { action: true, ..s("un poème, puis crée un dossier", false) }).unwrap().0, "ollama:a:1b", "seul le PC agit sur le PC");
        assert_eq!(m.choisir(&s("salut", false)).unwrap().0, "ollama:a:1b");
        // Le modèle part : la règle se coupe, et rien ne pointe dans le vide.
        m.changer(|c| { c.roles.conversation = "claude:opus".into(); Ok(()) }).unwrap();
        m.changer(|c| { c.miens.retain(|x| x.cle != "claude:opus"); Ok(()) }).unwrap();
        let c = m.carte();
        assert!(c.roles.conversation.is_empty() && c.regles.iter().all(|r| !r.active));
    }
    #[test]
    fn un_modele_de_recherche_ne_parle_pas() {
        let (_d, m) = neuf();
        m.ajouter("ollama:nomic-embed-text:latest", 1, false).unwrap();
        assert!(m.local_pour("").is_err());
        m.ajouter("ollama:a:1b", 1, false).unwrap();
        assert_eq!(m.local_pour("").unwrap(), "ollama:a:1b");
    }
    #[test]
    fn corriger_une_reponse() {
        let q = |sorte, a: &str| MaQuestion { id: 1, question: "?".into(), attendu: a.into(), sorte };
        assert_eq!(juger(&q(Sorte::Contient, "Canberra"), "C'est canberra."), Some(true));
        assert_eq!(juger(&q(Sorte::Contient, "12"), "Il y en a 112."), Some(false));
        assert_eq!(juger(&q(Sorte::Contient, "douze | 12"), "Douze."), Some(true));
        assert_eq!(juger(&q(Sorte::Exact, "42"), " 42. "), Some(true));
        assert_eq!(juger(&q(Sorte::Exact, "42"), "Je dirais 42"), Some(false));
        assert_eq!(juger(&q(Sorte::Sans, "désolé"), "Voici."), Some(true));
        assert_eq!(juger(&q(Sorte::Sans, "désolé"), ""), Some(false));
        assert_eq!(juger(&q(Sorte::Relire, ""), "x"), None);
    }
    #[test]
    fn tient_sur_la_carte() {
        let go = 1024 * 1024 * 1024;
        assert_eq!([tient(5 * go, Some(12288.0), 32000.0), tient(14 * go, Some(12288.0), 32000.0), tient(60 * go, Some(12288.0), 32000.0), tient(0, Some(1.0), 1.0), tient(go, None, 1.0)], ["oui", "partie", "non", "inconnu", "inconnu"]);
    }
}
