//! Les versions entraînées : une par agent, étiquetée, adoptée seulement si l'examen est meilleur et que rien n'est perdu.
//! Les 3 dernières sont gardées ; un bouton revient à la précédente.

use super::examen::Note;
use super::{ecrire, Apprendre};
use crate::lecons::CONVERSATION;
use crate::{Coeur, Panne};
use mains::{Evenement as Journal, Jeton};
use serde::{Deserialize, Serialize};
use std::time::Instant;

pub const GARDEES: usize = 3;
/// Au-delà, la version ne sert qu'en tâche de fond : la réponse passe d'abord.
pub const TROP_LONG_MS: u64 = 10_000;
const FICHIER: &str = "versions.json";

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Etat { /** Celle qui sert. */ Active, /** Une ancienne, encore là. */ Gardee, #[default] Rejetee, /** Effacée : seul son résultat reste. */ Partie }

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Version {
    pub n: u32, pub t: String, pub agent: String,
    /// Le modèle d'origine et celui de la version, dans Ollama.
    pub origine: String, pub modele: String,
    pub exemples: u32,
    pub avant: Note, pub apres: Note,
    pub perdu: Vec<String>,
    pub images: bool, pub outils: bool,
    pub reponse_ms: u64,
    pub etat: Etat, pub raison: String,
    /// Kayd a effacé un souvenir qu'elle a appris : le prochain entraînement l'enlève.
    pub souvenir_efface: bool,
}
/// Un entraînement prêt à partir.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Plan { pub espace: String, pub agent: String, pub origine: String, pub n: u32, pub modele: String, pub exemples: u32 }

/// Le nom d'une version dans Ollama. Le nom d'origine y reste : Ollama s'en sert pour reconnaître les grands Gemma.
fn nom_de(espace: &str, agent: &str, origine: &str, n: u32) -> String {
    let net = |t: &str, k: usize| { let x: String = crate::sensible::simplifier(t).chars().map(|c| if c.is_ascii_alphanumeric() || c == '.' { c } else { '-' }).take(k).collect(); x.trim_matches('-').to_string() };
    // Le nom d'un projet ne s'écrit pas dans Ollama : seulement son empreinte.
    let e = if espace.is_empty() { String::new() } else { format!("-{}", &mains::empreinte_texte(espace)[..6]) };
    format!("jarvis-{}{e}-{}:v{n}", net(agent, 24), net(origine, 30))
}

impl Apprendre {
    pub fn versions(&self, espace: &str) -> Vec<Version> { self.lire_suivi(espace, FICHIER) }
    fn versions_changer<T>(&self, espace: &str, f: impl FnOnce(&mut Vec<Version>) -> Result<T, Panne>) -> Result<T, Panne> {
        static ECRITURE: std::sync::Mutex<()> = std::sync::Mutex::new(());
        let _g = ECRITURE.lock().unwrap_or_else(|p| p.into_inner());
        let mut l = self.versions(espace);
        let r = f(&mut l)?;
        ecrire(&self.mains, espace, FICHIER, &l)?;
        Ok(r)
    }
    pub fn version_active(&self, espace: &str, agent: &str) -> Option<Version> { self.versions(espace).into_iter().find(|v| v.agent == agent && v.etat == Etat::Active) }
    /// Un souvenir effacé : les versions qui l'ont peut-être appris le disent, et seront refaites.
    pub(crate) fn souvenir_parti(&self, espace: &str, agent: &str) { if self.versions(espace).iter().any(|v| v.agent == agent && !v.souvenir_efface && matches!(v.etat, Etat::Active | Etat::Gardee)) { let _ = self.versions_changer(espace, |l| { for v in l.iter_mut().filter(|v| v.agent == agent) { v.souvenir_efface = true; } Ok(()) }); } }
}

impl Coeur {
    /// Le modèle qui sert vraiment pour cet agent : sa version entraînée si elle vient bien de ce modèle. `presse` : Kayd attend la réponse.
    pub async fn version_pour(&self, espace: &str, agent: &str, origine: &str, presse: bool) -> Option<String> { self.version_choisie(espace, agent, origine, presse, false).await.map(|v| v.modele) }
    pub(crate) async fn version_choisie(&self, espace: &str, agent: &str, origine: &str, presse: bool, images: bool) -> Option<Version> {
        let mut v = self.version_rangee(espace, agent, origine, presse, images)?;
        // Effacée d'Ollama par ailleurs : celle d'avant, ou le modèle d'origine, plutôt qu'une panne. Ollama fermé ne prouve rien.
        if let Ok(la) = self.ollama.modeles().await {
            for _ in 0..8 {
                if la.iter().any(|m| m.nom == v.modele) { break; }
                let e = if self.apprendre.version_active(espace, &v.agent).is_some_and(|x| x.modele == v.modele) { espace } else { "" };
                self.apprendre.versions_changer(e, |l| {
                    if let Some(x) = l.iter_mut().find(|x| x.modele == v.modele && x.etat == Etat::Active) { (x.etat, x.raison) = (Etat::Partie, "Son modèle n'est plus dans Ollama.".into()); }
                    if let Some(x) = l.iter_mut().filter(|x| x.agent == v.agent && x.etat == Etat::Gardee && x.n < v.n).max_by_key(|x| x.n) { x.etat = Etat::Active; }
                    Ok(())
                }).ok()?;
                v = self.version_rangee(espace, agent, origine, presse, images)?;
            }
        }
        // Les réglages que Kayd a donnés au modèle d'origine valent pour ses versions.
        self.ollama.heriter(&v.modele, origine);
        Some(v)
    }
    fn version_rangee(&self, espace: &str, agent: &str, origine: &str, presse: bool, images: bool) -> Option<Version> {
        if !self.briques.active(crate::briques::ENTRAINEUR) { return None; }
        let bonne = |v: &Version| super::entraineur::meme_modele(&v.origine, origine) && (!presse || v.reponse_ms <= TROP_LONG_MS) && (!images || v.images);
        // Sinon celle de la conversation, si c'est le même modèle d'origine : une seule reste chargée, rien n'est rechargé.
        self.apprendre.version_active(espace, agent).filter(bonne).or_else(|| (agent != CONVERSATION || !espace.is_empty()).then(|| self.apprendre.version_active("", CONVERSATION)).flatten().filter(bonne))
    }
    /// Assez d'exemples vérifiés, un examen, et du neuf depuis la dernière fois ? Sinon, pourquoi pas.
    pub async fn pret_a_entrainer(&self, espace: &str, agent: &str, force: bool) -> Result<Plan, Panne> {
        if !self.briques.active(crate::briques::ENTRAINEUR) { return Err(Panne::de("Allume « Entraînement » dans le Catalogue.")); }
        let r = self.apprendre.reglages();
        let origine = self.eleve(agent).await?;
        let p = self.apprendre.pret(espace, agent);
        let l = self.apprendre.versions(espace);
        let dernieres: Vec<&Version> = l.iter().filter(|v| v.agent == agent).collect();
        let n = dernieres.iter().map(|v| v.n).max().unwrap_or(0) + 1;
        if p.examen < r.examen { return Err(Panne::de(format!("Examen : {} cas réservés sur {}. Ils viennent de tes corrections et de tes « Bon travail ».", p.examen, r.examen))); }
        if !force {
            if !r.actif { return Err(Panne::de("L'entraînement est coupé.")); }
            if p.exemples < r.seuil { return Err(Panne::de(format!("{} exemples vérifiés sur {}.", p.exemples, r.seuil))); }
            if let Some(v) = dernieres.iter().max_by_key(|v| v.n) {
                let neufs = p.exemples.saturating_sub(v.exemples);
                let il_faut = (v.exemples / 5).max(30);
                if !v.souvenir_efface && neufs < il_faut { return Err(Panne::de(format!("{neufs} exemples neufs depuis le dernier entraînement, sur {il_faut}."))); }
            }
        } else if p.exemples < 10 { return Err(Panne::de(format!("{} exemple{} : trop peu pour apprendre quelque chose.", p.exemples, if p.exemples > 1 { "s" } else { "" }))); }
        Ok(Plan { espace: espace.into(), agent: agent.into(), modele: nom_de(espace, agent, &origine, n), origine, n, exemples: p.exemples })
    }
    /// Le prochain entraînement à lancer tout seul : l'agent le plus faible parmi ceux qui sont prêts. `possible` : ce modèle peut-il s'entraîner ici ?
    pub async fn prochain_entrainement(&self, possible: &(dyn Fn(&str) -> bool + Send + Sync)) -> Option<Plan> {
        let mut l = Vec::new();
        for e in self.apprendre.espaces() { for a in self.apprendre.agents_connus(&e) { if let Ok(p) = self.pret_a_entrainer(&e, &a, false).await { if possible(&p.origine) { l.push((self.apprendre.version_active(&e, &a).map_or(0.0, |v| v.apres.part()), p)); } } } }
        l.into_iter().min_by(|a, b| a.0.total_cmp(&b.0)).map(|x| x.1)
    }

    /// L'examen avant / après, puis la décision : meilleure et rien de perdu, elle est adoptée ; sinon elle est jetée. Le programme décide, pas une IA.
    pub async fn version_juger(&self, plan: &Plan, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<Version, Panne> {
        // Déjà jugée, puis JARVIS s'est fermé : la comparer à elle-même la jetterait.
        if let Some(v) = self.apprendre.versions(&plan.espace).into_iter().find(|v| v.agent == plan.agent && v.modele == plan.modele) { return Ok(v); }
        self.ollama.heriter(&plan.modele, &plan.origine);
        // Le même examen avant et après, même si Kayd corrige quelque chose entre les deux.
        let cas = self.apprendre.examen_de(&plan.espace, &plan.agent);
        let avant_v = self.apprendre.version_active(&plan.espace, &plan.agent).filter(|v| super::entraineur::meme_modele(&v.origine, &plan.origine));
        let servie = avant_v.as_ref().map_or(plan.origine.as_str(), |v| v.modele.as_str());
        let avant = self.examen_sur(&cas, &plan.espace, &plan.agent, servie, jeton, continuer, suivi).await?;
        let b0 = self.bases_passer(&plan.origine, jeton, continuer, suivi).await?;
        let apres = self.examen_sur(&cas, &plan.espace, &plan.agent, &plan.modele, jeton, continuer, suivi).await?;
        let b1 = self.bases_passer(&plan.modele, jeton, continuer, suivi).await?;
        // Le temps d'une réponse quand il faut d'abord la charger.
        let mut reponse_ms = u64::MAX;
        // Deux mesures, la meilleure compte : une question de Kayd au même moment ferait passer la version pour lente.
        for _ in 0..2 {
        self.ollama.decharger().await;
        let debut = Instant::now();
        let _ = self.ollama.discuter(crate::ollama::Question { modele: &plan.modele, messages: &[serde_json::json!({ "role": "user", "content": "Dis bonjour." })], outils: &[], contexte: 4096, temperature: 0.0, format: None }, jeton, |_| {}).await?;
        reponse_ms = reponse_ms.min(debut.elapsed().as_millis() as u64);
        if reponse_ms <= TROP_LONG_MS { break; }
        }
        let mut v = Version { n: plan.n, t: chrono::Local::now().to_rfc3339(), agent: plan.agent.clone(), origine: plan.origine.clone(), modele: plan.modele.clone(), exemples: plan.exemples, avant, apres, perdu: super::examen::perdu(&b0, &b1), images: b1.images, outils: b1.outils, reponse_ms, ..Default::default() };
        // L'écriture sans les yeux ne sert à rien.
        let aveugle = b0.images && !b1.images;
        let (bonne, raison) = decider(&v, aveugle, plan.agent == "Analyseur");
        v.raison = raison;
        self.version_ranger(&plan.espace, v, bonne).await
    }
    async fn version_ranger(&self, espace: &str, v: Version, bonne: bool) -> Result<Version, Panne> {
        let v = Version { etat: if bonne { Etat::Active } else { Etat::Rejetee }, ..v };
        let partent = self.apprendre.versions_changer(espace, |l| {
            // Un « Effacer » de Kayd pendant l'examen ne se perd pas : le jeu est relu au prochain entraînement.
            if bonne { for x in l.iter_mut().filter(|x| x.agent == v.agent && x.etat == Etat::Active) { x.etat = Etat::Gardee; } }
            l.push(v.clone());
            let mut partent = if bonne { vec![] } else { vec![v.modele.clone()] };
            let mut vieilles: Vec<&mut Version> = l.iter_mut().filter(|x| x.agent == v.agent && matches!(x.etat, Etat::Active | Etat::Gardee)).collect();
            vieilles.sort_by_key(|x| std::cmp::Reverse((x.etat == Etat::Active, x.n)));
            for x in vieilles.into_iter().skip(GARDEES) { x.etat = Etat::Partie; partent.push(x.modele.clone()); }
            Ok(partent)
        })?;
        // Ces modèles ont été fabriqués ici, par JARVIS : lui seul les efface.
        for m in partent { if m.starts_with("jarvis-") { let _ = self.ollama.effacer(&m).await; } }
        let qui = if espace.is_empty() { v.agent.clone() } else { "un agent d'un projet".into() };
        self.mains.journal.ecrire(Journal::Note { quoi: format!("Entraînement de {qui} : version {} {}. {}", v.n, if bonne { "adoptée" } else { "rejetée" }, v.raison) });
        self.oublier_reponses();
        Ok(v)
    }
    /// « Revenir à la version d'avant ». Sans version plus ancienne : le modèle d'origine. Rend ce qui sert maintenant.
    pub fn version_revenir(&self, espace: &str, agent: &str) -> Result<String, Panne> {
        let r = self.apprendre.versions_changer(espace, |l| {
            let n = l.iter().find(|v| v.agent == agent && v.etat == Etat::Active).map(|v| v.n).ok_or(Panne::de("Cet agent se sert déjà du modèle d'origine."))?;
            for v in l.iter_mut().filter(|v| v.agent == agent && v.n == n) { v.etat = Etat::Gardee; v.raison = "Retirée par toi".into(); }
            Ok(match l.iter_mut().filter(|v| v.agent == agent && v.etat == Etat::Gardee && v.n < n).max_by_key(|v| v.n) { Some(v) => { v.etat = Etat::Active; v.modele.clone() } None => String::new() })
        })?;
        self.mains.journal.ecrire(Journal::Reglage { nom: "Version d'un agent".into() });
        self.oublier_reponses();
        Ok(r)
    }
    /// Elle a appris un souvenir que Kayd vient d'effacer : elle ne sert plus, ne se choisit plus, et quitte Ollama.
    pub async fn version_effacer(&self, espace: &str, agent: &str, n: u32) -> Result<(), Panne> {
        let modele = self.apprendre.versions_changer(espace, |l| {
            let v = l.iter_mut().find(|v| v.agent == agent && v.n == n).ok_or(Panne::de("Cette version n'est plus là."))?;
            let servait = v.etat == Etat::Active;
            // « souvenir_efface » : le prochain entraînement n'attend pas d'autres exemples.
            (v.etat, v.souvenir_efface, v.raison) = (Etat::Partie, true, "Jetée : tu as effacé un souvenir qu'elle apprenait.".into());
            let modele = v.modele.clone();
            if servait { if let Some(v) = l.iter_mut().filter(|v| v.agent == agent && v.etat == Etat::Gardee && v.n < n).max_by_key(|v| v.n) { v.etat = Etat::Active; } }
            Ok(modele)
        })?;
        self.oublier_reponses();
        self.ollama.effacer(&modele).await
    }
    /// L'agent est parti : ses versions rendent leur place. Ses leçons restent dans « Ce que j'ai appris ».
    pub async fn versions_rendre(&self, espace: &str, agent: &str) {
        let r = self.apprendre.versions_changer(espace, |l| Ok(l.iter_mut().filter(|v| v.agent == agent && matches!(v.etat, Etat::Active | Etat::Gardee)).map(|v| { (v.etat, v.raison) = (Etat::Partie, "L'agent a été supprimé.".into()); v.modele.clone() }).collect::<Vec<_>>()));
        for m in r.unwrap_or_default() { if m.starts_with("jarvis-") { let _ = self.ollama.effacer(&m).await; } }
    }
    /// Remettre une version gardée.
    pub fn version_choisir(&self, espace: &str, agent: &str, n: u32) -> Result<(), Panne> {
        self.apprendre.versions_changer(espace, |l| {
            if !l.iter().any(|v| v.agent == agent && v.n == n && matches!(v.etat, Etat::Gardee | Etat::Active)) { return Err(Panne::de("Cette version n'est plus là.")); }
            for v in l.iter_mut().filter(|v| v.agent == agent && matches!(v.etat, Etat::Gardee | Etat::Active)) { v.etat = if v.n == n { Etat::Active } else { Etat::Gardee }; }
            Ok(())
        })?;
        self.oublier_reponses();
        Ok(())
    }
}
/// La règle, et la phrase que Kayd lira.
fn decider(v: &Version, aveugle: bool, lit_des_images: bool) -> (bool, String) {
    let score = format!("{} sur {} avant, {} sur {} après", v.avant.bons, v.avant.total, v.apres.bons, v.apres.total);
    if v.apres.total == 0 || v.apres.total != v.avant.total { return (false, format!("Examen impossible à comparer ({score}).")); }
    if v.apres.bons <= v.avant.bons { return (false, format!("Pas meilleure : {score}.")); }
    if !v.perdu.is_empty() { return (false, format!("Meilleure ({score}), mais elle a perdu : {}.", v.perdu.join(", "))); }
    if aveugle && lit_des_images { return (false, format!("Meilleure ({score}), mais elle ne voit plus les images.")); }
    (true, format!("Meilleure : {score}.{}{}", if aveugle { " Elle ne voit plus les images : l'originale les garde." } else { "" }, if v.reponse_ms > TROP_LONG_MS { " Trop longue à charger pour une réponse immédiate : elle sert aux tâches de fond." } else { "" }))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn v(avant: u32, apres: u32) -> Version { Version { avant: Note { bons: avant, total: 30 }, apres: Note { bons: apres, total: 30 }, ..Default::default() } }
    #[test]
    fn meilleure_et_rien_de_perdu_ou_jetee() {
        assert!(decider(&v(20, 25), false, false).0 && !decider(&v(20, 20), false, false).0 && !decider(&v(20, 19), false, false).0);
        assert!(!decider(&Version { perdu: vec!["Agir".into()], ..v(20, 29) }, false, false).0);
        let (ok, dit) = decider(&v(20, 25), true, false);
        assert!(ok && dit.contains("images") && !decider(&v(20, 25), true, true).0);
        assert!(!decider(&Version::default(), false, false).0);
        assert!(decider(&Version { reponse_ms: 14_000, ..v(1, 2) }, false, false).1.contains("fond"));
    }
    #[test]
    fn le_nom_garde_l_origine_et_tait_le_projet() {
        assert_eq!(nom_de("", "Rêveur", "gemma4:12b", 3), "jarvis-reveur-gemma4-12b:v3");
        let p = nom_de("Jardin secret", "Analyseur", "qwen3-vl:8b", 1);
        assert!(p.starts_with("jarvis-analyseur-") && !p.contains("jardin") && p.ends_with("qwen3-vl-8b:v1"), "{p}");
    }
}
