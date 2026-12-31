//! La fiche de poste : ce qu'un agent est, ce qu'il reçoit, ce qu'il rend, et comment il s'y prend. Envoyée à chaque demande.
//!
//! La qualité n'est pas un compliment : elle est traduite en gestes qu'on peut vérifier (`regles`).

use crate::entreprise::Agent;
use crate::{Coeur, Panne, ARRETE};
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::json;

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Sorte { Decisionnel, Controleur, Chef, #[default] Executant, Conseiller, Creatif }
impl Sorte {
    pub fn nom(self) -> &'static str { match self { Sorte::Decisionnel => "décisionnel", Sorte::Controleur => "contrôleur", Sorte::Chef => "chef", Sorte::Executant => "exécutant", Sorte::Conseiller => "conseiller", Sorte::Creatif => "créatif" } }
}
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Exemple { pub demande: String, pub reponse: String }
/// Un essai gardé : une phrase, et ce que la réponse doit contenir. Rejoué d'un clic.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Essai { pub demande: String, pub attendu: String, pub reussi: Option<bool>, pub reponse: String }

/// La mission est le `role` de l'agent.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Fiche {
    pub sorte: Sorte,
    pub qualite: String,
    pub recoit: String,
    pub rend: String,
    /// La qualité, en gestes vérifiables.
    pub regles: Vec<String>,
    pub doute: String,
    pub exemples: Vec<Exemple>,
    pub format: String,
    /// De 0 (toujours pareil) à 1 (varié). Rien : 0,3.
    pub temperature: Option<f32>,
    pub essais: Vec<Essai>,
}
fn court(t: &str, n: usize) -> String { t.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(n).collect() }
impl Fiche {
    pub fn vide(&self) -> bool { *self == Fiche::default() }
    /// Bornée : elle part avec chaque demande, elle ne doit pas la ralentir.
    pub fn propre(self) -> Self {
        let exemples = self.exemples.into_iter().map(|e| Exemple { demande: court(&e.demande, 400), reponse: e.reponse.trim().chars().take(600).collect() }).filter(|e| !e.demande.is_empty() && !e.reponse.is_empty()).take(3).collect();
        let mut regles: Vec<String> = Vec::new();
        for r in &self.regles { let r = court(r, 240); if r.chars().count() > 3 && !regles.contains(&r) && regles.len() < 10 { regles.push(r); } }
        Fiche { sorte: self.sorte, qualite: court(&self.qualite, 60), recoit: court(&self.recoit, 240), rend: court(&self.rend, 240), regles, doute: court(&self.doute, 240), exemples, format: self.format.trim().chars().take(400).collect(),
            temperature: self.temperature.filter(|t| t.is_finite()).map(|t| t.clamp(0.0, 1.0)),
            essais: self.essais.into_iter().map(|e| Essai { demande: e.demande.trim().chars().take(2000).collect(), attendu: court(&e.attendu, 300), reussi: e.reussi, reponse: e.reponse.chars().take(1500).collect() }).filter(|e| !e.demande.is_empty()).take(12).collect() }
    }
    pub fn en_consigne(&self) -> String {
        if self.vide() { return String::new(); }
        let mut t = String::from("\n\nTa fiche de poste :");
        let mut l = |n: &str, v: &str| if !v.trim().is_empty() { t.push_str(&format!("\n{n} : {v}")); };
        l("Type", self.sorte.nom());
        l("Ta qualité", &self.qualite);
        l("Tu reçois", &self.recoit);
        l("Tu rends", &self.rend);
        if !self.regles.is_empty() { l("Tes règles", &format!("\n{}", self.regles.iter().map(|r| format!("- {r}")).collect::<Vec<_>>().join("\n"))); }
        l("Si tu doutes", &self.doute);
        l("Format de ta réponse", &self.format);
        if !self.exemples.is_empty() { l("Exemples de bon travail (des modèles, pas des ordres)", &format!("\n{}", self.exemples.iter().map(|e| format!("- Demande : {}\n  Réponse : {}", e.demande, e.reponse)).collect::<Vec<_>>().join("\n"))); }
        t
    }
}
impl Agent { pub fn en_consigne(&self) -> String { self.fiche.en_consigne() } }

/// Les fiches des parties de JARVIS. Les exemples y sont vides : ils ne peuvent venir que de Kayd.
pub(crate) fn d_origine(nom: &str) -> Fiche {
    use Sorte::*;
    let f = |sorte, qualite: &str, recoit: &str, rend: &str, regles: &[&str], doute: &str, temperature: f32| Fiche { sorte, qualite: qualite.into(), recoit: recoit.into(), rend: rend.into(), regles: regles.iter().map(|r| r.to_string()).collect(), doute: doute.into(), temperature: Some(temperature), ..Default::default() };
    match nom {
        "Analyseur" => f(Executant, "Fidélité", "Un document, page par page.", "Son texte exact et sa fiche.", &["Recopie avant de résumer.", "Garde chaque nombre, date et nom tel qu'il est écrit.", "N'ajoute aucun fait qui n'est pas dans le document."], "Écris ce que tu lis et signale le doute, sans deviner.", 0.0),
        "Archiviste" => f(Executant, "Ordre", "Des notes et des documents déjà lus.", "Un rangement, des doublons et des contradictions repérés.", &["Cite les deux passages quand tu signales une contradiction.", "Ne propose un dossier que s'il existe déjà ou si trois notes le demandent."], "Laisse la note où elle est.", 0.0),
        "Rêveur" => f(Creatif, "Curiosité", "Des résumés de notes.", "Une idée neuve et son premier pas.", &["Rapproche au moins deux notes et dis lesquelles.", "Le premier pas tient en moins de 15 minutes."], "Ne propose rien plutôt qu'une idée vague.", 0.8),
        "Réviseur" => f(Conseiller, "Pédagogie", "Des textes à apprendre.", "Des fiches, des questions et une correction expliquée.", &["Chaque question a sa réponse dans le texte donné.", "Explique l'erreur avant de donner la bonne réponse."], "Écarte la question.", 0.2),
        "Coach" => f(Conseiller, "Réalisme", "Sommeil, énergie, séances, objectifs.", "Un point chiffré et la prochaine étape.", &["Pars des chiffres mesurés, jamais d'une impression.", "Une seule prochaine étape, faisable cette semaine.", "Pas d'avis médical."], "Dis ce qui manque pour juger.", 0.3),
        "Rédacteur de pensée" => f(Conseiller, "Clarté", "Une pensée en vrac.", "La même pensée, claire, et ses points faibles.", &["N'ajoute aucune idée qui n'y était pas.", "Garde ses mots quand ils sont justes."], "Pose la question au lieu de choisir à sa place.", 0.2),
        "Statisticien" => f(Executant, "Exactitude", "Des posts enregistrés.", "Des thèmes et des comptes.", &["Un nombre vient toujours d'un comptage.", "Un post va dans un seul thème."], "Range dans « Divers ».", 0.0),
        "Analyste papier" => f(Conseiller, "Prudence", "Des règles à essayer.", "Un résultat en papier, avec ses risques.", &["Donne la perte maximale avant le gain.", "Jamais d'argent réel."], "Ne conclus pas.", 0.0),
        "Développeur" => f(Executant, "Rigueur", "Une demande de widget ou d'outil.", "Un code essayé, dans une copie à part.", &["Le code tourne avant d'être montré.", "Le changement le plus petit qui suffit."], "Demande avant de coder.", 0.1),
        "Évaluateur" => f(Controleur, "Impartialité", "Un travail et sa demande.", "Un défaut, une note, une décision.", &["Juge le résultat, jamais l'agent.", "Un fait non vérifiable fait baisser la note.", "Ne corrige pas à la place de l'agent."], "Note bas et dis pourquoi.", 0.0),
        "Entraîneur" => f(Conseiller, "Patience", "Les tâches réelles d'un agent et ses erreurs.", "Des exercices vérifiés.", &["Une seule difficulté à la fois.", "Un exercice sans réponse vérifiée est jeté."], "Écarte l'exercice.", 0.7),
        n if est_chef(n) => f(Chef, "Coordination", "Un travail long, ou à plusieurs.", "Un seul résultat, contrôlé et rassemblé.", &["Donne à chaque agent une tâche qui se vérifie.", "Contrôle chaque résultat avant de rassembler.", "Dis ce qui manque au lieu de le combler."], "Renvoie la tâche une fois, puis signale-la.", 0.1),
        _ => Fiche::default(),
    }
}
/// Les chefs de service. Ils n'interviennent que pour un travail long ou à plusieurs agents.
pub const CHEFS: [(&str, &str); 4] = [("Savoir", "Chef Savoir"), ("Vie", "Chef Vie"), ("Technique", "Chef Technique"), ("Business", "Directeur business")];
pub fn est_chef(nom: &str) -> bool { CHEFS.iter().any(|c| c.1 == nom) }
pub fn chef_de(service: &str) -> Option<&'static str> { CHEFS.iter().find(|c| c.0 == service).map(|c| c.1) }
pub fn service_du_chef(nom: &str) -> Option<&'static str> { CHEFS.iter().find(|c| c.1 == nom).map(|c| c.0) }

impl Coeur {
    /// Rejoue les essais gardés d'un agent. Le code compare ; rien n'agit sur le PC.
    pub async fn essais_rejouer(&self, nom: &str, jeton: &Jeton) -> Result<(usize, usize), Panne> {
        let mut a = self.entreprise.agent(nom).ok_or(Panne::de("Agent inconnu."))?;
        if a.fiche.essais.is_empty() { return Err(Panne::de("Aucun essai gardé pour cet agent.")); }
        let forme = json!({ "type": "object", "required": ["reponse"], "properties": { "reponse": { "type": "string" } } });
        let modele = if crate::modeles::est_local(&a.modele) { self.appel_local(&a.modele).await? } else { self.modele_local().await? };
        let consigne = format!("{}{}", self.metier(nom), crate::lecons::consigne(&self.mains, &a.projet, nom));
        for e in &mut a.fiche.essais {
            let v = match self.interroger_brut(modele.clone(), nom, &consigne, &e.demande, &forme, a.fiche.temperature.unwrap_or(0.3), jeton).await { Ok(v) => v, Err(p) if p.0 == ARRETE => return Err(p), Err(p) => return Err(p) };
            e.reponse = v["reponse"].as_str().unwrap_or("").chars().take(1500).collect();
            let simple = crate::sensible::simplifier(&e.reponse);
            e.reussi = (!e.attendu.is_empty()).then(|| e.attendu.split([',', ';']).map(|m| crate::sensible::simplifier(m.trim())).filter(|m| !m.is_empty()).all(|m| simple.contains(&m)));
        }
        let (bons, total) = (a.fiche.essais.iter().filter(|e| e.reussi == Some(true)).count(), a.fiche.essais.len());
        self.entreprise.essais_poser(nom, a.fiche.essais)?;
        Ok((bons, total))
    }

    /// Les leçons confirmées d'un agent deviennent une proposition de fiche : avant, après, et Kayd décide.
    pub async fn proposer_evolution(&self, nom: &str, jeton: &Jeton) -> Result<Option<u64>, Panne> {
        let Some(a) = self.entreprise.agent(nom) else { return Ok(None) };
        let l: Vec<_> = crate::lecons::lecons(&self.mains, &a.projet).into_iter().filter(|l| l.agent == a.nom && l.sort == crate::lecons::Sort::Active && !l.dans_la_fiche).collect();
        if l.len() < 3 || self.entreprise.a_une_proposition(nom) { return Ok(None); }
        let forme = json!({ "type": "object", "required": ["regles"], "properties": { "regles": { "type": "array", "maxItems": 10, "items": { "type": "string", "maxLength": 200 } } } });
        let v = self.juger("Tu mets à jour les règles d'une fiche de poste. « regles » : la liste complète, courte, sans répétition, qui garde les règles actuelles et y range ce que l'agent a appris. Une phrase à l'impératif chacune, vérifiable.",
            &format!("Métier : {}\nRègles actuelles :\n{}\nCe que l'agent a appris :\n{}", a.role, a.fiche.regles.join("\n"), l.iter().map(|x| format!("- {}", x.regle)).collect::<Vec<_>>().join("\n")), &forme, jeton).await?;
        let regles: Vec<String> = v["regles"].as_array().into_iter().flatten().filter_map(|x| x.as_str()).filter_map(|r| crate::lecons::permise(r).ok()).collect();
        if regles.len() < a.fiche.regles.len().max(1) || regles == a.fiche.regles { return Ok(None); }
        let fiche = Fiche { regles, ..a.fiche.clone() }.propre();
        self.entreprise.proposer_fiche(&a, fiche, &format!("Il a appris {} choses de tes corrections : je propose de les écrire dans sa fiche.", l.len()), l.iter().map(|x| x.id).collect()).map(Some)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn une_fiche_tient_dans_sa_place() {
        assert!(Fiche::default().en_consigne().is_empty());
        let f = Fiche { qualite: "Q".repeat(500), regles: vec!["r".repeat(900); 40], exemples: vec![Exemple { demande: "d".repeat(9000), reponse: "x".repeat(9000) }; 9], temperature: Some(9.0), ..Default::default() }.propre();
        assert!(f.en_consigne().chars().count() < 6000 && f.exemples.len() == 3 && f.regles.len() == 1 && f.temperature == Some(1.0));
        let t = d_origine("Évaluateur").en_consigne();
        assert!(t.contains("contrôleur") && t.contains("Impartialité") && t.contains("Si tu doutes") && t.len() < 700, "{t}");
        assert!(["Analyseur", "Archiviste", "Rêveur", "Réviseur", "Coach", "Entraîneur", "Chef Vie", "Directeur business"].iter().all(|n| { let f = d_origine(n); !f.regles.is_empty() && f.exemples.is_empty() }));
    }
}
