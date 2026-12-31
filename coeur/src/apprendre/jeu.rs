//! Le jeu d'entraînement d'un agent : ce qui a le droit d'y entrer, et rien d'autre.
//!
//! Y entrent : les réponses écrites ou validées par Kayd quand elles viennent de lui ou d'une IA du PC, et les exercices vérifiés.
//! N'y entrent jamais : une réponse de Claude, ChatGPT, Gemini ou Grok, un texte d'origine inconnue, un cas gardé pour l'examen.

use super::{cas::Cas, ecrire, lire, Apprendre};
use crate::entreprise::{Moteur, DEVELOPPEUR, ENTRAINEUR, ORCHESTRATEUR};
use crate::lecons::{CONVERSATION, EVALUATEUR};
use crate::modeles::{est_local, lire_cle, Source};
use crate::{Coeur, Panne};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// Une correction de Kayd pèse trois fois plus qu'un exercice.
const POIDS_KAYD: f32 = 3.0;
const POIDS_VALIDE: f32 = 2.0;
const FICHIER: &str = "entrainement.json";

/// Les réglages de Kayd. Rangés dans le tiroir commun : ils ne disent rien d'un projet.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Reglages {
    /// L'interrupteur général de l'entraînement des modèles.
    pub actif: bool,
    /// Exemples vérifiés avant un premier entraînement, et cas d'examen au moins.
    pub seuil: u32,
    pub examen: u32,
    /// Recherches de l'Entraîneur sur le web, par jour. Zéro : jamais.
    pub web: u32,
}
impl Default for Reglages { fn default() -> Self { Reglages { actif: true, seuil: 200, examen: 30, web: 20 } } }
impl Reglages { pub fn sain(self) -> Self { Reglages { seuil: self.seuil.clamp(20, 20_000), examen: self.examen.clamp(5, 1000), web: self.web.min(200), ..self } } }

/// Un exemple prêt pour l'atelier. Seul le dernier message est appris.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Exemple { pub messages: Vec<Value>, pub poids: f32 }

/// Où en est un agent.
#[derive(Debug, Clone, Default, Serialize, PartialEq)]
pub struct Pret { pub exemples: u32, pub de_kayd: u32, pub exercices: u32, pub examen: u32 }

impl Apprendre {
    pub fn reglages(&self) -> Reglages { mains::lire_json::<Reglages>(&super::racine(&self.mains, "").join(FICHIER)).unwrap_or_default().sain() }
    pub fn regler(&self, r: Reglages) -> Result<(), Panne> { ecrire(&self.mains, "", FICHIER, &r.sain()) }
    /// Les cas de Kayd qui ont le droit d'être appris.
    pub(crate) fn appris_de(&self, espace: &str, agent: &str) -> Vec<Cas> { self.cas_de(espace, agent, 5000).into_iter().filter(Cas::entrainable).collect() }
    /// Les cas de l'examen de cet agent. L'Entraîneur n'appelle jamais cette fonction.
    pub(crate) fn examen_de(&self, espace: &str, agent: &str) -> Vec<Cas> { self.cas_de(espace, agent, 5000).into_iter().filter(Cas::examinable).collect() }
    pub fn pret(&self, espace: &str, agent: &str) -> Pret {
        let k = self.appris_de(espace, agent).len() as u32;
        let e = self.compte_exercices(espace, agent).garde;
        Pret { exemples: k + e, de_kayd: k, exercices: e, examen: self.examen_de(espace, agent).len() as u32 }
    }
    /// Tout le jeu, toujours refait en entier : un souvenir effacé n'y est plus.
    pub fn jeu(&self, espace: &str, agent: &str, metier: &str) -> Vec<Exemple> {
        let ex = |c: &Cas, poids| {
            // Le jour où Kayd l'a demandé, pas celui de l'entraînement.
            let metier = chrono::DateTime::parse_from_rfc3339(&c.t).map_or(metier.to_string(), |t| crate::conversation::a_un_autre_moment(metier, t.into()));
            let mut q = json!({ "role": "user", "content": crate::lecons::question(c) });
            if !c.image.is_empty() { q["images"] = json!([super::racine(&self.mains, espace).join("images").join(&c.image)]); }
            Exemple { messages: vec![json!({ "role": "system", "content": metier }), q, json!({ "role": "assistant", "content": c.bonne.trim() })], poids }
        };
        let mut l: Vec<Exemple> = self.appris_de(espace, agent).iter().map(|c| ex(c, if c.correction.is_empty() { POIDS_VALIDE } else { POIDS_KAYD })).collect();
        l.extend(self.exercices_gardes(espace, agent).into_iter().map(|x| ex(&Cas { t: x.t, demande: x.demande, contexte: x.contexte, bonne: x.reponse, ..Default::default() }, 1.0)));
        l
    }
    pub(crate) fn lire_suivi<T: serde::de::DeserializeOwned + Default>(&self, espace: &str, nom: &str) -> T { lire(&self.mains, espace, nom) }
}

impl Coeur {
    /// Le modèle du PC qui fait ce travail, sans version entraînée. Une erreur dit pourquoi cet agent ne s'entraîne pas.
    pub async fn eleve(&self, agent: &str) -> Result<String, Panne> {
        let m = match agent {
            CONVERSATION => self.modele_local().await?,
            EVALUATEUR => self.modele_juge().await?,
            "Analyseur" => self.modele_images().await?,
            ENTRAINEUR => return Err(Panne::de("L'Entraîneur prépare les autres : il ne s'entraîne pas lui-même.")),
            ORCHESTRATEUR => return Err(Panne::de("L'Orchestrateur se sert du modèle de la conversation.")),
            DEVELOPPEUR => return Err(Panne::de("Il travaille avec Claude : des leçons et des exemples, jamais d'entraînement.")),
            _ => match self.entreprise.agent(agent) {
                None => return Err(Panne::de("Agent inconnu.")),
                Some(a) if a.moteur == Moteur::Interne => self.modele_nuit().await?,
                Some(a) if a.modele.is_empty() => self.modele_local().await?,
                Some(a) if est_local(&a.modele) => self.appel_local(&a.modele).await?,
                Some(_) => return Err(Panne::de("Il travaille en ligne : des leçons et des exemples, jamais d'entraînement.")),
            },
        };
        if lire_cle(&m).is_some_and(|(s, _)| s == Source::Serveur) { return Err(Panne::de("Son modèle n'est pas dans Ollama : je ne peux pas l'entraîner.")); }
        Ok(m)
    }
    /// Le métier d'un agent écrit par le programme, pour l'entraînement : jamais une fiche qu'une IA en ligne a pu proposer.
    pub fn metier_propre(&self, agent: &str) -> String {
        if agent == CONVERSATION { return self.metier(CONVERSATION); }
        match self.entreprise.agent(agent).filter(|a| a.moteur == Moteur::Interne) {
            Some(a) => { let f = crate::fiche::d_origine(agent); format!("Tu es « {agent} ». Ton métier : {}{}", a.role, f.en_consigne()) }
            None => format!("Tu es « {agent} », un agent de JARVIS. Réponds en français simple, sans rien inventer."),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::{cas::Cas, Origine};
    use super::*;
    use std::sync::Arc;
    #[test]
    fn rien_d_une_ia_en_ligne_n_entre_dans_le_jeu() {
        let d = tempfile::tempdir().unwrap();
        let a = Apprendre::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })));
        let cas = |q: &str, r: &str, o, sale| Cas { agent: "Guide".into(), demande: q.into(), reponse: r.into(), origine: o, sale, ..Default::default() };
        for (i, o) in [Origine::EnLigne, Origine::Web, Origine::Inconnue].into_iter().enumerate() { a.noter_cas("", cas(&format!("Question {i} venue d'ailleurs"), "TEMOIN-EN-LIGNE", o, false)).unwrap(); }
        a.noter_cas("", cas("Question avec un résumé d'ailleurs", "TEMOIN-SALE", Origine::Local, true)).unwrap();
        // Corrigée par Kayd, mais ce qu'il y avait autour venait d'une IA en ligne : dehors aussi.
        a.noter_cas("", Cas { correction: "Trop long".into(), bonne: "TEMOIN-SALE court".into(), origine_bonne: Origine::Kayd, ..cas("Une autre question encore", "TEMOIN-EN-LIGNE", Origine::EnLigne, true) }).unwrap();
        assert_eq!((a.pret("", "Guide").exemples, a.jeu("", "Guide", "m").len()), (0, 0));
        a.noter_cas("", cas("Compare deux vélos", "Le bleu.", Origine::Local, false)).unwrap();
        a.noter_cas("", Cas { correction: "Dis le prix".into(), bonne: "Le rouge, 300 €.".into(), origine_bonne: Origine::Kayd, ..cas("Compare deux tables", "La grande.", Origine::Local, false) }).unwrap();
        let l = a.jeu("", "Guide", "Ton métier");
        assert_eq!(l.iter().map(|x| x.poids).collect::<Vec<_>>(), [3.0, 2.0]);
        let t = serde_json::to_string(&l).unwrap();
        assert!(!t.contains("TEMOIN") && t.contains("Le rouge, 300 €.") && !t.contains("La grande."), "{t}");
        assert!(a.jeu("Jardin", "Guide", "m").is_empty());
    }
    #[test]
    fn les_reglages_restent_sains() {
        let d = tempfile::tempdir().unwrap();
        let a = Apprendre::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })));
        assert_eq!(a.reglages(), Reglages::default());
        a.regler(Reglages { actif: false, seuil: 0, examen: 0, web: 9999 }).unwrap();
        assert_eq!(a.reglages(), Reglages { actif: false, seuil: 20, examen: 5, web: 200 });
    }
    #[test]
    fn chaque_exemple_garde_sa_date() {
        let d = tempfile::tempdir().unwrap();
        let a = Apprendre::ouvrir(std::sync::Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })));
        for i in 0..3 { a.noter_cas("", Cas { t: format!("2026-0{}-05T09:0{i}:00+01:00", i + 1), agent: "Guide".into(), demande: format!("Compare le modèle {i} et le modèle {}", i + 7), bonne: "Le premier.".into(), origine: Origine::Local, origine_bonne: Origine::Kayd, ..Default::default() }).unwrap(); }
        let l = a.jeu("", "Guide", &crate::conversation::consigne_locale("", ""));
        let dit: std::collections::BTreeSet<String> = l.iter().map(|x| x.messages[0]["content"].as_str().unwrap().lines().last().unwrap().to_string()).collect();
        assert_eq!((l.len(), dit.len()), (3, 3), "{dit:?}");
        assert_eq!(crate::conversation::a_un_autre_moment("Tu es là.", chrono::Local::now()), "Tu es là.");
    }
}
