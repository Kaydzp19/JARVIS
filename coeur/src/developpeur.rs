//! Le Développeur : du code sur une branche à part, ou un widget, une page, une apparence, fabriqués à la demande.
//!
//! - le code : Claude Code dans une copie de travail (`mains::atelier`), sans commande ni réseau. Kayd fusionne ;
//! - un widget : une page isolée (ni réseau, ni fichiers, ni accès à JARVIS), essayée, montrée, puis gardée par Kayd ;
//! - chaque version est gardée : on revient à la dernière qui marche.

use crate::entreprise::{Tache, DEVELOPPEUR};
use crate::sensible::simplifier;
use crate::{Coeur, Panne, ARRETE};
use chrono::{DateTime, Local};
use mains::atelier::{Changements, Tests, Travail};
use mains::{Jeton, Mains};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Instant;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Genre { Widget, Apparence }

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Essai { AFaire, Bon, Rate }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Version { pub n: u32, pub t: DateTime<Local>, pub modele: String, pub demande: String, pub essai: Essai, pub erreurs: Vec<String> }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Fabrique {
    pub id: u64,
    pub nom: String,
    pub genre: Genre,
    pub versions: Vec<Version>,
    /// Celle que Kayd utilise. Vide : pas installée.
    pub active: Option<u32>,
    pub tache: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Projet { pub nom: String, pub dossier: PathBuf, pub tests: Tests }

/// Une branche écrite par le Développeur.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Branche { pub tache: u64, pub projet: String, pub travail: Travail, pub changements: Changements, pub tests: Option<(bool, String)>, pub ouverte: bool }

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Carnet { pub projets: Vec<Projet>, pub fabriques: Vec<Fabrique>, pub branches: Vec<Branche> }

static ECRITURE: Mutex<()> = Mutex::new(());
fn fichier(m: &Mains) -> PathBuf { m.dossiers().racine.join("developpeur.json") }
pub fn carnet(m: &Mains) -> Carnet { mains::lire_json(&fichier(m)).unwrap_or_default() }
fn changer<T>(m: &Mains, f: impl FnOnce(&mut Carnet) -> Result<T, Panne>) -> Result<T, Panne> {
    let _g = ECRITURE.lock().unwrap_or_else(|p| p.into_inner());
    let mut c = carnet(m);
    let r = f(&mut c)?;
    mains::ecrire_json(&fichier(m), &c).map_err(|e| Panne(e.0))?;
    Ok(r)
}

/* ---- Les projets de code ---- */
pub fn projet_ajouter(m: &Mains, dossier: &Path) -> Result<(), Panne> {
    let d = m.depot(dossier).map_err(|r| Panne(r.0))?;
    let nom = d.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    // Les tests les plus probables ; Kayd peut changer.
    let tests = if d.join("Cargo.toml").is_file() { Tests::Cargo } else if d.join("package.json").is_file() { Tests::Npm } else if ["pyproject.toml", "pytest.ini", "tests"].iter().any(|f| d.join(f).exists()) { Tests::Pytest } else { Tests::Aucun };
    changer(m, |c| { if c.projets.iter().any(|p| p.dossier == d || simplifier(&p.nom) == simplifier(&nom)) { return Err(Panne::de("Ce projet est déjà dans la liste.")); } c.projets.push(Projet { nom, dossier: d, tests }); Ok(()) })
}
pub fn projet_regler(m: &Mains, nom: &str, tests: Option<Tests>) -> Result<(), Panne> {
    changer(m, |c| { match tests { Some(t) => c.projets.iter_mut().find(|p| p.nom == nom).ok_or(Panne::de("Projet inconnu."))?.tests = t, None => c.projets.retain(|p| p.nom != nom) } Ok(()) })
}

/* ---- Ce qui est fabriqué ---- */
fn extension(g: Genre) -> &'static str { match g { Genre::Widget => "html", Genre::Apparence => "css" } }
fn ou(m: &Mains, f: &Fabrique, n: u32) -> PathBuf { m.dossiers().racine.join("fabrique").join(f.id.to_string()).join(format!("{n}.{}", extension(f.genre))) }
/// Le contenu d'une version connue. Rien d'autre du disque n'est lisible par là.
pub fn contenu(m: &Mains, id: u64, n: u32) -> Option<(Genre, String)> {
    let c = carnet(m);
    let f = c.fabriques.iter().find(|f| f.id == id)?;
    f.versions.iter().find(|v| v.n == n)?;
    std::fs::read_to_string(ou(m, f, n)).ok().map(|t| (f.genre, t))
}
/// Un widget venu d'un fichier : vérifié comme les autres, gardé sans être installé. L'interface l'essaie avant.
pub fn recevoir(m: &Mains, nom: &str, apparence: bool, code: &str) -> Result<(), Panne> {
    let genre = if apparence { Genre::Apparence } else { Genre::Widget };
    if let Some(e) = verifier(genre, code).into_iter().next() { return Err(Panne(e)); }
    changer(m, |c| {
        let id = c.fabriques.iter().map(|f| f.id).max().unwrap_or(0) + 1;
        let f = Fabrique { id, nom: nom.trim().chars().take(60).collect(), genre, versions: vec![Version { n: 1, t: Local::now(), modele: String::new(), demande: "Venu d'un fichier importé".into(), essai: Essai::AFaire, erreurs: vec![] }], active: None, tache: 0 };
        let cible = ou(m, &f, 1);
        std::fs::create_dir_all(cible.parent().unwrap_or(&cible)).and_then(|_| mains::ecrire_atomique(&cible, code.as_bytes())).map_err(|_| Panne::de("Impossible de ranger le widget."))?;
        c.fabriques.push(f);
        Ok(())
    })
}
/// Le résultat de l'essai fait par l'interface dans le bac isolé.
pub fn essaye(m: &Mains, id: u64, n: u32, erreurs: Vec<String>) -> Result<(), Panne> {
    changer(m, |c| {
        let v = c.fabriques.iter_mut().find(|f| f.id == id).and_then(|f| f.versions.iter_mut().find(|v| v.n == n)).ok_or(Panne::de("Version inconnue."))?;
        v.erreurs = erreurs.into_iter().take(8).map(|e| e.chars().take(300).collect()).collect();
        v.essai = if v.erreurs.is_empty() { Essai::Bon } else { Essai::Rate };
        Ok(())
    })
}
/// Installe une version essayée, ou retire tout.
pub fn activer(m: &Mains, id: u64, n: Option<u32>) -> Result<(), Panne> {
    changer(m, |c| {
        let genre = c.fabriques.iter().find(|f| f.id == id).ok_or(Panne::de("Introuvable."))?.genre;
        // Une seule apparence à la fois.
        if genre == Genre::Apparence && n.is_some() { for f in c.fabriques.iter_mut().filter(|f| f.genre == genre) { f.active = None; } }
        let f = c.fabriques.iter_mut().find(|f| f.id == id).ok_or(Panne::de("Introuvable."))?;
        if let Some(n) = n { if !f.versions.iter().any(|v| v.n == n && v.essai == Essai::Bon) { return Err(Panne::de("Cette version n'a pas réussi son essai : elle ne s'installe pas.")); } }
        f.active = n;
        Ok(())
    })
}

/// Refusé avant même l'essai : tout ce qui voudrait sortir du bac.
fn verifier(genre: Genre, t: &str) -> Vec<String> {
    let bas = t.to_lowercase().replace("http://www.w3.org/", "");
    let mut l = Vec::new();
    let interdits: &[&str] = match genre {
        Genre::Widget => &["http://", "https://", "<iframe", "<object", "<embed", "<link", "<base", "http-equiv", "srcdoc", "rtcpeerconnection", "@import", "import(", "<script src", "createelement('iframe", "createelement(\"iframe"],
        Genre::Apparence => &["url(", "@import", "\\", "<", "expression(", "@font-face", ".arret", "#btn-stop"],
    };
    for i in interdits { if bas.contains(i) { l.push(format!("« {i} » est interdit : rien ne vient de l'extérieur, rien ne cache STOP.")); } }
    if t.len() > 200_000 { l.push("Trop gros (200 000 caractères au plus).".into()); }
    if t.trim().len() < 20 { l.push("Presque vide.".into()); }
    l
}
/// Le code seul, si le modèle l'a entouré de texte ou de ```.
fn code(t: &str) -> String {
    match t.find("```") {
        Some(a) => { let r = &t[a + 3..]; let r = r.split_once('\n').map_or(r, |x| x.1); r.split("```").next().unwrap_or(r).trim().into() }
        None => t.trim().into(),
    }
}

const WIDGET: &str = "Tu fabriques un petit widget pour un tableau de bord sombre. Réponds seulement par du HTML : une balise <style>, le contenu, puis une balise <script>. Pas de <html> ni de <head>.
Règles strictes :
- rien ne vient de l'extérieur : aucune adresse web, aucune image distante, aucune bibliothèque. Dessine avec du SVG, du canvas ou du CSS ;
- fond transparent ; couleurs : texte #EAF5FF, gris #8FA9C2, bleu #4CC9FF, orange #FF8A3D pour ce qui est actif, jaune #FFD84A pour une alerte. Police : Rajdhani, sans-serif. Texte de 16 px au moins. Pas d'emoji ;
- il s'adapte à la largeur (de 500 à 1200 px) et anime avec requestAnimationFrame, sans alert ni prompt ;
- textes en français simple ;
- n'invente aucune donnée. S'il lui faut des chiffres du PC : « jarvis.sur(function (d) { … }) » est appelé toutes les 5 secondes avec d.processeur (en %), d.memoire (en %), d.carte (en %), d.temperature (en °C), d.taches_a_faire, d.taches_faites, d.notes ; une valeur peut être null, affiche alors un tiret. Rien d'autre n'est disponible ;
- pour la carte de l'accueil : « jarvis.carte({ valeur: '12', unite: 'min', ligne: 'une courte phrase' }) ».";
const APPARENCE: &str = "Tu changes l'apparence d'une application web sombre avec une feuille CSS ajoutée à la fin. Réponds seulement par du CSS.
Variables à changer d'abord, dans :root : --bleu (#4CC9FF), --orange (#FF8A3D), --jaune (#FFD84A), --texte (#EAF5FF), --gris (#8FA9C2), --trait, --bord-holo, --rayon (3px), --police-texte. Classes utiles : .panneau (cadres), .carte (widgets de l'accueil), .btn (boutons), .texte-aide, .liste.
Règles strictes : pas de url(), pas de @import, pas de barre oblique inverse ; texte de 16 px au moins ; rien de caché, rien de déplacé ; ne touche pas à la sphère ni au bouton d'arrêt.";
const CODE: &str = "Tu es le Développeur de l'équipe. Tu travailles dans une copie du projet, sur une branche à part. Tu peux lire, chercher, modifier et créer des fichiers dans ce dossier, rien d'autre : ni commande, ni réseau.
D'abord, lis CLAUDE.md et README s'ils existent, puis le code concerné. Fais la demande et rien de plus, dans le style du projet. Ajoute ou adapte un test quand le projet en a. N'écris jamais de secret, de mot de passe ni de donnée personnelle.
À la fin, réponds en français très simple, sans jargon, en 6 lignes au plus : ce qui change pour l'utilisateur, comment l'essayer, ce que tu n'as pas pu vérifier (tu ne peux pas lancer les tests).";

/// Ce que la tâche demande : l'endroit choisi sur la page, sinon les mots de l'ordre.
#[derive(Debug, PartialEq)]
enum Ouvrage { Code(String), Neuf(Genre), Suite(u64) }
fn ouvrage(t: &Tache, projets: &[Projet]) -> Result<Ouvrage, Panne> {
    if let Some(p) = t.endroit.strip_prefix("Projet : ") { return Ok(Ouvrage::Code(p.into())); }
    if let Some(n) = t.endroit.strip_prefix("Fabrique ").and_then(|n| n.parse().ok()) { return Ok(Ouvrage::Suite(n)); }
    match t.endroit.as_str() { "Widget" => return Ok(Ouvrage::Neuf(Genre::Widget)), "Apparence" => return Ok(Ouvrage::Neuf(Genre::Apparence)), _ => {} }
    let q = simplifier(&t.quoi);
    let mots: Vec<&str> = q.split(|c: char| !c.is_alphanumeric()).collect();
    let a = |l: &[&str]| l.iter().any(|m| mots.contains(m));
    if let Some(p) = projets.iter().find(|p| q.contains(&simplifier(&p.nom))) { if !a(&["widget", "apparence"]) { return Ok(Ouvrage::Code(p.nom.clone())); } }
    if a(&["apparence", "couleur", "couleurs", "theme", "police"]) { return Ok(Ouvrage::Neuf(Genre::Apparence)); }
    if a(&["widget", "page", "visuel", "hologramme", "compteur", "graphique", "horloge", "jauge", "modele"]) { return Ok(Ouvrage::Neuf(Genre::Widget)); }
    Err(Panne::de("Dis-moi où : un widget, l'apparence, ou un projet. C'est plus simple depuis la page « Développeur »."))
}
fn slug(t: &str) -> String {
    let s: Vec<String> = simplifier(t).split(|c: char| !c.is_ascii_alphanumeric()).filter(|m| m.len() > 2).take(5).map(String::from).collect();
    let s: String = s.join("-").chars().take(40).collect();
    if s.is_empty() { "travail".into() } else { s }
}
fn titre(t: &str) -> String { let l: Vec<&str> = t.split_whitespace().take(7).collect(); let mut s: String = l.join(" ").chars().take(60).collect(); if let Some(c) = s.chars().next() { s.replace_range(..c.len_utf8(), &c.to_uppercase().to_string()); } s.trim_end_matches(['.', ',', ':']).into() }

impl Coeur {
    /// Fait la tâche. `essayer` montre la version au bac isolé et attend son verdict (`None` : fenêtre absente).
    pub async fn developper(&self, t: &Tache, jeton: &Jeton, essayer: &(dyn Fn(u64, u32) -> std::pin::Pin<Box<dyn std::future::Future<Output = Option<Vec<String>>> + Send>> + Send + Sync), suivi: &(dyn Fn(&str) + Send + Sync)) -> Result<String, Panne> {
        let c = carnet(&self.mains);
        match ouvrage(t, &c.projets)? {
            Ouvrage::Code(nom) => self.coder(t, c.projets.iter().find(|p| simplifier(&p.nom) == simplifier(&nom)).ok_or(Panne::de("Ce projet n'est pas dans la liste du Développeur."))?, jeton, suivi).await,
            Ouvrage::Neuf(genre) => self.fabriquer(t, genre, None, jeton, essayer, suivi).await,
            Ouvrage::Suite(id) => { let f = c.fabriques.into_iter().find(|f| f.id == id).ok_or(Panne::de("Ce widget n'existe plus."))?; self.fabriquer(t, f.genre, Some(f), jeton, essayer, suivi).await }
        }
    }

    /// Celui de la fiche du Développeur, sinon le premier modèle Claude de Kayd. Écrire dans l'atelier est réservé à Claude.
    fn modele_dev(&self) -> Option<String> { self.entreprise.agents().into_iter().find(|a| a.nom == DEVELOPPEUR).map(|a| a.modele).filter(|m| m.starts_with("claude:")).or_else(|| self.modeles.de_claude()) }
    fn payer(&self, modele: &str, r: &crate::claude::Reponse, debut: Instant) {
        let _ = self.budget.compter(r.cout, r.forfait.clone());
        let ms = debut.elapsed().as_millis() as u64;
        self.entreprise.compter(DEVELOPPEUR, ms, r.jetons_lus + r.jetons_ecrits, 100.0 * r.cout / self.reglages().semaine_estimee);
        self.noter_choix(&format!("claude {modele}"), DEVELOPPEUR, true, debut, r.jetons_lus, r.jetons_ecrits);
    }

    async fn coder(&self, t: &Tache, p: &Projet, jeton: &Jeton, suivi: &(dyn Fn(&str) + Send + Sync)) -> Result<String, Panne> {
        let cle = self.modele_dev().ok_or(Panne::de("Ce travail demande Claude. Branche-le dans « Connexions », puis ajoute un modèle Claude dans « Modèles »."))?;
        self.en_ligne_permis(&cle, &t.quoi, false)?;
        let (m, d, n) = (self.mains.clone(), p.dossier.clone(), slug(&t.quoi));
        let travail = tokio::task::spawn_blocking(move || m.atelier_ouvrir(&d, &n)).await.map_err(|_| Panne::de("L'atelier ne s'est pas ouvert."))?.map_err(|r| Panne(r.0))?;
        let (modele, debut) = (cle.trim_start_matches("claude:").to_string(), Instant::now());
        suivi("Lecture du projet");
        let r = crate::claude::coder(&modele, CODE, &t.quoi, &travail.dossier, jeton, |f| suivi(&format!("Écrit {f}"))).await;
        let (m, w, message) = (self.mains.clone(), travail.clone(), format!("JARVIS : {}", titre(&t.quoi)));
        let r = match r {
            Ok(r) => { self.payer(&modele, &r, debut); r }
            Err((e, f)) => { let _ = self.budget.compter(0.0, f); let _ = tokio::task::spawn_blocking(move || m.atelier_fermer(&w)).await; return Err(e); }
        };
        let garde = tokio::task::spawn_blocking(move || { let g = m.atelier_garder(&w, &message); if g.is_err() { let _ = m.atelier_fermer(&w); } g }).await.map_err(|_| Panne::de("Git s'est interrompu."))?;
        let ch = garde.map_err(|e| Panne(format!("{} Réponse du Développeur : {}", e.0, r.texte.trim())))?;
        let ligne = format!("Branche {} · {} fichier{} · +{} −{}", travail.branche, ch.fichiers.len(), if ch.fichiers.len() > 1 { "s" } else { "" }, ch.ajouts, ch.retraits);
        changer(&self.mains, |c| { c.branches.push(Branche { tache: t.id, projet: p.nom.clone(), travail, changements: ch, tests: None, ouverte: true }); let trop = c.branches.len().saturating_sub(60); c.branches.drain(..trop); Ok(()) })?;
        Ok(format!("{ligne}\n\n{}", r.texte.trim()))
    }

    async fn fabriquer(&self, t: &Tache, genre: Genre, avant: Option<Fabrique>, jeton: &Jeton, essayer: &(dyn Fn(u64, u32) -> std::pin::Pin<Box<dyn std::future::Future<Output = Option<Vec<String>>> + Send>> + Send + Sync), suivi: &(dyn Fn(&str) + Send + Sync)) -> Result<String, Panne> {
        let consigne = if genre == Genre::Widget { WIDGET } else { APPARENCE };
        let actuel = avant.as_ref().and_then(|f| f.active.or_else(|| f.versions.iter().rev().find(|v| v.essai == Essai::Bon).map(|v| v.n)).and_then(|n| contenu(&self.mains, f.id, n))).map(|x| x.1);
        let mut q = match &actuel { Some(a) => format!("Voici la version actuelle :\n```\n{a}\n```\n\nChange ceci, et garde le reste : {}", t.quoi), None => format!("À fabriquer : {}", t.quoi) };
        let mut id = avant.as_ref().map(|f| f.id);
        let mut erreurs = Vec::new();
        // Une deuxième chance, avec les erreurs de la première. Pas plus : c'est Kayd qui décide de la suite.
        for tour in 0..2 {
            suivi(if tour == 0 { "Fabrication" } else { "Correction" });
            let (modele, texte) = self.ecrire(consigne, &q, genre, jeton).await?;
            let texte = code(&texte);
            erreurs = verifier(genre, &texte);
            let v = |n: u32, e: &[String]| Version { n, t: Local::now(), modele: modele.clone(), demande: t.quoi.clone(), essai: if e.is_empty() { Essai::AFaire } else { Essai::Rate }, erreurs: e.to_vec() };
            let (f, n) = changer(&self.mains, |c| {
                let i = match id.and_then(|i| c.fabriques.iter().position(|f| f.id == i)) { Some(i) => i, None => { let neuf = c.fabriques.iter().map(|f| f.id).max().unwrap_or(0) + 1; c.fabriques.push(Fabrique { id: neuf, nom: titre(&t.quoi), genre, versions: vec![], active: None, tache: t.id }); c.fabriques.len() - 1 } };
                let f = &mut c.fabriques[i];
                f.tache = t.id;
                let n = f.versions.last().map_or(1, |v| v.n + 1);
                f.versions.push(v(n, &erreurs));
                let trop = f.versions.len().saturating_sub(20);
                f.versions.drain(..trop);
                let cible = ou(&self.mains, f, n);
                std::fs::create_dir_all(cible.parent().unwrap_or(&cible)).and_then(|_| mains::ecrire_atomique(&cible, texte.as_bytes())).map_err(|_| Panne::de("Impossible de ranger le widget."))?;
                Ok((f.clone(), n))
            })?;
            id = Some(f.id);
            if erreurs.is_empty() {
                suivi("Essai dans le bac isolé");
                match essayer(f.id, n).await {
                    None => return Ok(format!("{} : version {n} fabriquée par {modele}, pas encore essayée (la fenêtre était fermée). Ouvre « Développeur ».", f.nom)),
                    Some(e) => { essaye(&self.mains, f.id, n, e.clone())?; if e.is_empty() { return Ok(format!("{} : version {n} fabriquée par {modele}, essai réussi. À regarder dans « Développeur » avant de la garder.", f.nom)); } erreurs = e; }
                }
            }
            if !jeton.vivant() { return Err(Panne::de(ARRETE)); }
            q = format!("{}\n\nTa version :\n```\n{texte}\n```\nElle a raté son essai :\n- {}\nCorrige-la et rends-la en entier.", t.quoi, erreurs.join("\n- "));
        }
        Err(Panne(format!("Deux essais ratés : {}", erreurs.join(" "))))
    }

    /// Claude si le forfait le permet et que rien n'est privé, sinon l'IA du PC.
    async fn ecrire(&self, consigne: &str, q: &str, genre: Genre, jeton: &Jeton) -> Result<(String, String), Panne> {
        if let Some(cle) = self.modele_dev().filter(|c| self.en_ligne_permis(c, q, false).is_ok()) {
            let (modele, debut) = (cle.trim_start_matches("claude:").to_string(), Instant::now());
            match crate::claude::demander(&modele, consigne, q, &self.mains.dossiers().travail(), jeton, |_| {}).await {
                Ok(r) => { self.payer(&modele, &r, debut); return Ok((format!("claude {modele}"), r.texte)); }
                Err((p, f)) => { let _ = self.budget.compter(0.0, f); if p.0 == ARRETE { return Err(p); } }
            }
        }
        let champ = extension(genre);
        let v = self.interroger(DEVELOPPEUR, consigne, q, &json!({ "type": "object", "required": [champ], "properties": { champ: { "type": "string" } } }), 0.2, jeton).await?;
        Ok((self.modele_nuit().await?, v[champ].as_str().unwrap_or("").into()))
    }

    /// Kayd garde ou refuse le travail d'une tâche.
    pub fn developpeur_trancher(&self, tache: u64, bon: bool) -> Result<(), Panne> {
        let c = carnet(&self.mains);
        if let Some(f) = c.fabriques.iter().find(|f| f.tache == tache) { if bon { return activer(&self.mains, f.id, f.versions.last().map(|v| v.n)); } }
        if let Some(b) = c.branches.iter().rev().find(|b| b.tache == tache && b.ouverte) {
            // La copie de travail s'en va, la branche reste : rien n'est perdu.
            self.mains.atelier_fermer(&b.travail).map_err(|r| Panne(r.0))?;
            changer(&self.mains, |c| { for b in c.branches.iter_mut().filter(|b| b.tache == tache) { b.ouverte = false; } Ok(()) })?;
        }
        Ok(())
    }
    pub fn developpeur_tester(&self, tache: u64, jeton: &Jeton) -> Result<bool, Panne> {
        let c = carnet(&self.mains);
        let b = c.branches.iter().find(|b| b.tache == tache && b.ouverte).ok_or(Panne::de("Cette branche est déjà rangée."))?;
        let p = c.projets.iter().find(|p| p.nom == b.projet).ok_or(Panne::de("Ce projet n'est plus dans la liste."))?;
        let r = self.mains.atelier_tester(&b.travail, p.tests, jeton).map_err(|r| Panne(r.0))?;
        changer(&self.mains, |c| { if let Some(b) = c.branches.iter_mut().find(|b| b.tache == tache) { b.tests = Some(r.clone()); } Ok(()) })?;
        Ok(r.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rien_ne_sort_du_bac() {
        for t in ["<script src='x.js'></script> et la suite du texte", "<p>une page</p><img src=\"https://a.b/c.png\">", "<iframe src=x></iframe> et la suite", "<script>new RTCPeerConnection()</script> suite", "<p>trop"] { assert!(!verifier(Genre::Widget, t).is_empty(), "{t}"); }
        assert!(verifier(Genre::Widget, "<svg xmlns='http://www.w3.org/2000/svg'></svg><p>Bonjour</p>").is_empty());
        for t in [":root { background: url(x.png) } ", "@import 'x'; :root { --bleu: red }", ".arret { display: none; color: red }", "a { content: '\\75rl(' ; color: red }"] { assert!(!verifier(Genre::Apparence, t).is_empty(), "{t}"); }
        assert!(verifier(Genre::Apparence, ":root { --bleu: #7CFFB2; }").is_empty());
        assert_eq!(code("Voici :\n```html\n<p>a</p>\n```\nFin"), "<p>a</p>");
        assert_eq!((slug("Ajoute un bouton « Copier » à la page !"), titre("une horloge ronde.").as_str()), ("ajoute-bouton-copier-page".into(), "Une horloge ronde"));
    }
    #[test]
    fn une_version_ratee_ne_s_installe_pas() {
        let d = tempfile::tempdir().unwrap();
        let m = Mains::ouvrir(mains::Dossiers { racine: d.path().into() });
        let v = |n| Version { n, t: Local::now(), modele: "x".into(), demande: "x".into(), essai: Essai::AFaire, erreurs: vec![] };
        changer(&m, |c| { for id in [1, 2] { c.fabriques.push(Fabrique { id, nom: "x".into(), genre: Genre::Apparence, versions: vec![v(1), v(2)], active: None, tache: id }); } Ok(()) }).unwrap();
        assert!(activer(&m, 1, Some(1)).is_err());
        essaye(&m, 1, 1, vec![]).unwrap();
        essaye(&m, 1, 2, vec!["cassé".into()]).unwrap();
        essaye(&m, 2, 1, vec![]).unwrap();
        activer(&m, 1, Some(1)).unwrap();
        assert!(activer(&m, 1, Some(2)).is_err());
        activer(&m, 2, Some(1)).unwrap();
        assert_eq!(carnet(&m).fabriques.iter().map(|f| f.active).collect::<Vec<_>>(), [None, Some(1)], "une seule apparence à la fois");
        assert!(contenu(&m, 1, 9).is_none() && contenu(&m, 7, 1).is_none());
    }
}
