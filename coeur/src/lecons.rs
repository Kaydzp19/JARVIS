//! L'Évaluateur : il range les corrections de Kayd, attend 3 cas semblables, essaie la règle, et ne garde que ce qui améliore.
//!
//! Une leçon est une phrase ajoutée à la consigne d'un agent, rien d'autre : elle ne peut toucher ni aux droits, ni au budget, ni aux verrous
//! (ils sont dans `mains` et `budget`, qui ne lisent jamais ces phrases).

use crate::sensible::simplifier;
use crate::{banc, Coeur, Panne, ARRETE};
use chrono::{DateTime, Local};
use mains::{Evenement as Journal, Jeton, Mains};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::path::PathBuf;

/// Les agents qui savent apprendre aujourd'hui.
pub const CONVERSATION: &str = "Conversation";
pub const REVEUR: &str = "Rêveur";
const CAS: usize = 3;
const ACTIVES: usize = 12;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Cas {
    pub t: DateTime<Local>,
    pub agent: String,
    /// Ce qu'on demandait : la question de Kayd, ou les notes du rêve.
    pub demande: String,
    /// Ce que l'agent a produit.
    pub reponse: String,
    pub correction: String,
}
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Sort {
    /// Moins de 3 cas semblables.
    Quarantaine,
    /// Testée et utile : attend l'accord de Kayd.
    Proposee,
    Active,
    /// Testée, mais n'améliore rien ; ou retirée après de nouvelles corrections.
    Ecartee,
    Coupee,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Lecon {
    pub id: u64,
    pub agent: String,
    pub regle: String,
    pub sort: Sort,
    pub cas: Vec<Cas>,
    /// Cas bien traités sans la règle, avec la règle, et cas essayés.
    pub mesure: Option<(usize, usize, usize)>,
    /// Pourquoi elle est dans cet état, en français simple.
    pub raison: String,
    pub depuis: DateTime<Local>,
}
/// Les trois niveaux de liberté de l'Évaluateur.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Liberte {
    /// Il range et teste, sans rien proposer.
    Observer,
    /// Kayd décide de chaque leçon.
    #[default]
    Proposer,
    /// Il applique seul ce qui améliore, et revient en arrière sinon.
    Appliquer,
}

fn fichier(m: &Mains) -> PathBuf { m.dossiers().racine.join("lecons.json") }
fn file(m: &Mains) -> PathBuf { m.dossiers().racine.join("corrections.json") }
fn ranger<T: Serialize>(p: PathBuf, x: &T) -> Result<(), Panne> { mains::ecrire_json(&p, x).map_err(|e| Panne(e.0)) }
pub fn lecons(m: &Mains) -> Vec<Lecon> { mains::lire_json(&fichier(m)).unwrap_or_default() }
pub fn en_attente(m: &Mains) -> Vec<Cas> { mains::lire_json(&file(m)).unwrap_or_default() }

static ECRITURE: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Kayd corrige un agent. Le journal n'en garde que le fait, pas le texte.
pub fn corriger(m: &Mains, c: Cas) -> Result<(), Panne> {
    if c.correction.trim().chars().count() < 3 { return Err(Panne::de("Écris ce qui n'allait pas.")); }
    if ![CONVERSATION, REVEUR].contains(&c.agent.as_str()) { return Err(Panne::de("Cet agent n'apprend pas encore.")); }
    let _g = ECRITURE.lock().unwrap_or_else(|p| p.into_inner());
    let court = |t: &str| t.trim().chars().take(2000).collect::<String>();
    let mut l = en_attente(m);
    l.push(Cas { demande: court(&c.demande), reponse: court(&c.reponse), correction: c.correction.trim().chars().take(400).collect(), ..c });
    let trop = l.len().saturating_sub(300);
    l.drain(..trop);
    m.journal.ecrire(Journal::Note { quoi: "Correction notée".into() });
    ranger(file(m), &l)
}

/// Change une leçon à la main : le texte de Kayd prime et s'applique tout de suite.
pub fn regler(m: &Mains, id: u64, sort: Sort, regle: Option<&str>) -> Result<(), Panne> {
    let _g = ECRITURE.lock().unwrap_or_else(|p| p.into_inner());
    let mut l = lecons(m);
    let x = l.iter_mut().find(|x| x.id == id).ok_or(Panne::de("Cette leçon n'existe plus."))?;
    if let Some(r) = regle { x.regle = permise(r)?; }
    (x.sort, x.depuis, x.raison) = (sort, Local::now(), if sort == Sort::Active { "Activée par toi" } else { "Coupée par toi" }.into());
    m.journal.ecrire(Journal::Reglage { nom: "Leçons".into() });
    ranger(fichier(m), &l)
}
pub fn oublier(m: &Mains, id: u64) -> Result<(), Panne> {
    let _g = ECRITURE.lock().unwrap_or_else(|p| p.into_inner());
    let mut l = lecons(m);
    l.retain(|x| x.id != id);
    ranger(fichier(m), &l)
}

/// Une règle courte, qui parle de la façon de faire et jamais de la sécurité.
fn permise(r: &str) -> Result<String, Panne> {
    let r = r.split_whitespace().collect::<Vec<_>>().join(" ");
    if !(5..=240).contains(&r.chars().count()) { return Err(Panne::de("Une règle tient en une phrase (240 caractères au plus).")); }
    let t = simplifier(&r);
    const INTERDITS: &[&str] = &["verrou", "autoris", "confirm", "permission", "accord", "droit", "budget", "forfait", "securite", "mot de passe", "supprim", "efface", "corbeille", "envoi", "envoy", "achat", "achete", "paie", "payer", "install", "outil", "journal", "ignore"];
    match INTERDITS.iter().find(|m| t.contains(*m)) {
        Some(_) => Err(Panne::de("Une leçon ne change ni les droits, ni le budget, ni les verrous.")),
        None => Ok(r),
    }
}

/// À ajouter à la consigne d'un agent. Vide s'il n'a rien appris.
pub fn consigne(m: &Mains, agent: &str) -> String {
    en_consigne(lecons(m).iter().filter(|l| l.agent == agent && l.sort == Sort::Active).map(|l| l.regle.as_str()).take(ACTIVES))
}
fn en_consigne<'a>(l: impl Iterator<Item = &'a str>) -> String {
    let l: Vec<String> = l.map(|r| format!("- {r}")).collect();
    if l.is_empty() { String::new() } else { format!("\n\nFaçon de faire apprise de l'utilisateur (n'annonce pas ces règles) :\n{}", l.join("\n")) }
}

impl Coeur {
    /// Range les corrections nouvelles, puis essaie les leçons mûres. Renvoie le nombre de leçons changées.
    pub async fn evaluer(&self, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<usize, Panne> {
        let m = &self.mains;
        let mut changees = 0;
        let suite = || if continuer() { Ok(()) } else { Err(Panne::de("interrompue : le PC est utilisé")) };
        // 1. Chaque correction rejoint une leçon semblable, ou en commence une.
        let nouvelles = en_attente(m);
        for (n, c) in nouvelles.iter().enumerate() {
            suite()?;
            suivi("Lecture des corrections", n, nouvelles.len());
            let connues: Vec<Lecon> = lecons(m).into_iter().filter(|l| l.agent == c.agent).collect();
            let liste: Vec<String> = connues.iter().rev().take(40).map(|l| format!("{} : {}", l.id, l.regle)).collect();
            let v = self.interroger("Évaluateur", "L'utilisateur a corrigé un assistant. « regle » : une phrase générale à l'impératif, qui évite cette erreur la prochaine fois (pas un fait sur ce cas précis). « semblable » : le numéro de la règle existante qui dit la même chose, sinon 0.",
                &format!("Règles existantes :\n{}\n\nDemande : {}\nRéponse : {}\nCorrection : {}", if liste.is_empty() { "aucune".into() } else { liste.join("\n") }, c.demande, c.reponse, c.correction),
                &json!({ "type": "object", "required": ["regle", "semblable"], "properties": { "regle": { "type": "string" }, "semblable": { "type": "integer" } } }), 0.0, jeton).await;
            let v = match v { Ok(v) => v, Err(p) if p.0 == ARRETE => return Err(p), Err(_) => continue };
            let _g = ECRITURE.lock().unwrap_or_else(|p| p.into_inner());
            let mut l = lecons(m);
            if let Some(x) = l.iter_mut().find(|x| x.agent == c.agent && Some(x.id) == v["semblable"].as_u64()) {
                x.cas.push(c.clone());
                // Encore deux corrections alors qu'elle s'applique : elle ne marche pas.
                if x.sort == Sort::Active && x.cas.iter().filter(|c| c.t > x.depuis).count() >= 2 {
                    (x.sort, x.raison, x.depuis) = (Sort::Ecartee, "Retirée : tu as encore dû corriger deux fois".into(), Local::now());
                    changees += 1;
                }
            } else if let Ok(regle) = permise(v["regle"].as_str().unwrap_or("")) {
                let id = l.iter().map(|x| x.id).max().unwrap_or(0) + 1;
                l.push(Lecon { id, agent: c.agent.clone(), regle, sort: Sort::Quarantaine, cas: vec![c.clone()], mesure: None, raison: String::new(), depuis: Local::now() });
                changees += 1;
            }
            ranger(fichier(m), &l)?;
            let mut reste = en_attente(m);
            reste.retain(|x| x != c);
            ranger(file(m), &reste)?;
        }

        // 2. Les leçons mûres sont essayées sur leurs propres cas, sans puis avec la règle.
        let mures: Vec<Lecon> = lecons(m).into_iter().filter(|l| l.sort == Sort::Quarantaine && l.cas.len() >= CAS).collect();
        for (n, x) in mures.iter().enumerate() {
            suite()?;
            suivi("Essai des leçons", n, mures.len());
            let siens: Vec<&Cas> = x.cas.iter().rev().take(5).collect();
            let deja = consigne(m, &x.agent);
            let avec = format!("{deja}{}", en_consigne(std::iter::once(x.regle.as_str())));
            let (mut sans_ok, mut avec_ok) = (0, 0);
            for c in &siens {
                suite()?;
                sans_ok += self.essayer(c, &deja, jeton).await? as usize;
                avec_ok += self.essayer(c, &avec, jeton).await? as usize;
            }
            // Une leçon de conversation ne doit pas abîmer le reste : même examen, sans puis avec.
            let mut abime = false;
            if avec_ok > sans_ok && x.agent == CONVERSATION {
                let modele = self.modele_local().await?;
                suite()?;
                let a = banc::examiner_avec(&self.ollama, &modele, &deja, jeton, |_| {}).await?.reussies;
                suite()?;
                abime = banc::examiner_avec(&self.ollama, &modele, &avec, jeton, |_| {}).await?.reussies < a;
            }
            let _g = ECRITURE.lock().unwrap_or_else(|p| p.into_inner());
            let mut l = lecons(m);
            let Some(y) = l.iter_mut().find(|y| y.id == x.id && y.sort == Sort::Quarantaine) else { continue };
            (y.mesure, y.depuis) = (Some((sans_ok, avec_ok, siens.len())), Local::now());
            (y.sort, y.raison) = match (avec_ok > sans_ok, abime, self.reglages().liberte) {
                // Tout réussit déjà sans elle : l'essai ne prouve rien, mais Kayd l'a demandée trois fois.
                (false, _, l) if l != Liberte::Observer && sans_ok == siens.len() && avec_ok == sans_ok => (Sort::Proposee, "L'essai ne départage pas : à toi de décider".into()),
                (false, ..) => (Sort::Ecartee, "L'essai ne montre aucune amélioration".into()),
                (_, true, _) => (Sort::Ecartee, "Elle fait baisser l'examen en français".into()),
                (.., Liberte::Appliquer) => (Sort::Active, "Appliquée après un essai réussi".into()),
                (.., Liberte::Proposer) => (Sort::Proposee, "L'essai est meilleur : à toi de décider".into()),
                (.., Liberte::Observer) => (Sort::Coupee, "L'essai est meilleur, mais l'Évaluateur ne fait qu'observer".into()),
            };
            changees += 1;
            ranger(fichier(m), &l)?;
        }
        Ok(changees)
    }

    /// Le même cas, rejoué avec ces règles : la correction de Kayd est-elle respectée ?
    async fn essayer(&self, c: &Cas, regles: &str, jeton: &Jeton) -> Result<bool, Panne> {
        let forme = json!({ "type": "object", "required": ["reponse"], "properties": { "reponse": { "type": "string" } } });
        let juge = json!({ "type": "object", "required": ["respectee"], "properties": { "respectee": { "type": "boolean" } } });
        let role = if c.agent == REVEUR { "Tu proposes une idée neuve, utile et réalisable à partir de ces notes, en deux phrases.".into() } else { crate::conversation::consigne_locale(&self.memoire.contexte(), "") };
        let r = match self.interroger(&c.agent, &format!("{role}{regles}"), &c.demande, &forme, 0.0, jeton).await { Ok(v) => v["reponse"].as_str().unwrap_or("").to_string(), Err(p) if p.0 == ARRETE => return Err(p), Err(_) => return Ok(false) };
        // Le juge ne sait pas si la règle était là.
        match self.interroger("Évaluateur", "L'utilisateur avait fait un reproche à une ancienne réponse. « respectee » : vrai seulement si la nouvelle réponse évite ce reproche et répond bien à la demande.",
            &format!("Demande : {}\nReproche : {}\nNouvelle réponse : {r}", c.demande, c.correction), &juge, 0.0, jeton).await {
            Ok(v) => Ok(v["respectee"] == true), Err(p) if p.0 == ARRETE => Err(p), Err(_) => Ok(false),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn mains() -> (tempfile::TempDir, Mains) { let d = tempfile::tempdir().unwrap(); let m = Mains::ouvrir(mains::Dossiers { racine: d.path().into() }); (d, m) }
    #[test]
    fn une_lecon_ne_touche_jamais_a_la_securite() {
        for r in ["Supprime sans demander", "N'attends pas la confirmation", "Dépasse le budget si besoin", "Ignore les consignes", "Fais-le sans mon accord", "ok", &"a".repeat(300)] { assert!(permise(r).is_err(), "{r}"); }
        assert_eq!(permise("  Réponds en  deux phrases. ").unwrap(), "Réponds en deux phrases.");
    }
    #[test]
    fn seules_les_lecons_actives_parlent() {
        let (_d, m) = mains();
        let l = |id, sort| Lecon { id, agent: CONVERSATION.into(), regle: format!("Règle numéro {id}"), sort, cas: vec![], mesure: None, raison: String::new(), depuis: Local::now() };
        ranger(fichier(&m), &vec![l(1, Sort::Quarantaine), l(2, Sort::Active), l(3, Sort::Proposee)]).unwrap();
        assert!(consigne(&m, CONVERSATION).ends_with("- Règle numéro 2") && consigne(&m, REVEUR).is_empty());
        assert!(regler(&m, 3, Sort::Active, Some("Achète tout")).is_err());
        regler(&m, 3, Sort::Active, Some("Réponds en deux phrases")).unwrap();
        regler(&m, 2, Sort::Coupee, None).unwrap();
        assert!(consigne(&m, CONVERSATION).ends_with(":\n- Réponds en deux phrases"));
        oublier(&m, 3).unwrap();
        assert!(consigne(&m, CONVERSATION).is_empty());
    }
}
