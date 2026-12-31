//! L'examen d'un agent : ses cas réservés, de vraies tâches de Kayd que l'entraînement n'a jamais vues.
//! Puis la non-régression : le français, le choix de l'Orchestrateur, les outils, le format, la lecture d'image.

use super::cas::Cas;
use super::controle::{proche, trancher};
use super::dans;
use crate::ollama::{Question, AU_PLUS};
use crate::{banc, Coeur, Panne, ARRETE};
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// « ZEBRE 4817 » : un mot et un nombre inventés, écrits en noir sur blanc.
const IMAGE: &[u8] = include_bytes!("lecture.png");
/// Au plus, pour que l'examen reste d'une longueur raisonnable : les plus récents.
const CAS: usize = 80;
/// L'écriture recopiée est bonne à 95 %.
const ECRITURE: f32 = 0.95;

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq)]
pub struct Note { pub bons: u32, pub total: u32 }
impl Note { pub fn part(self) -> f32 { if self.total == 0 { 0.0 } else { self.bons as f32 / self.total as f32 } } }

/// Ce qu'un modèle sait faire en dehors de son métier : les épreuves réussies, par leur nom.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Bases { pub reussies: Vec<String>, pub images: bool, pub outils: bool }

type Suite<'a> = &'a (dyn Fn() -> bool + Send + Sync);
type Avance<'a> = &'a (dyn Fn(&str, usize, usize) + Send + Sync);

impl Coeur {
    /// L'examen de cet agent, passé par ce modèle précis.
    pub async fn examen_passer(&self, espace: &str, agent: &str, modele: &str, jeton: &Jeton, continuer: Suite<'_>, suivi: Avance<'_>) -> Result<Note, Panne> { self.examen_sur(&self.apprendre.examen_de(espace, agent), espace, agent, modele, jeton, continuer, suivi).await }
    #[allow(clippy::too_many_arguments)]
    pub(crate) async fn examen_sur(&self, cas: &[Cas], espace: &str, agent: &str, modele: &str, jeton: &Jeton, continuer: Suite<'_>, suivi: Avance<'_>) -> Result<Note, Panne> {
        let l = &cas[..cas.len().min(CAS)];
        let metier = self.metier_propre(agent);
        let mut n = Note { bons: 0, total: l.len() as u32 };
        for (i, c) in l.iter().enumerate() {
            if !continuer() { return Err(Panne::de(crate::nuit::INTERROMPU)); }
            suivi("Examen", i, l.len());
            // De quoi écrire deux fois la bonne réponse, et la justifier : au-delà, ce n'est plus la question.
            let long = 400 + c.bonne.chars().count() as u32;
            n.bons += AU_PLUS.scope(long, dans(espace, self.reussit(c, &metier, modele, espace, jeton))).await? as u32;
        }
        Ok(n)
    }
    async fn reussit(&self, c: &Cas, metier: &str, modele: &str, espace: &str, jeton: &Jeton) -> Result<bool, Panne> {
        let mut q = json!({ "role": "user", "content": crate::lecons::question(c) });
        if !c.image.is_empty() {
            let Ok(o) = std::fs::read(super::racine(&self.mains, espace).join("images").join(&c.image)) else { return Ok(false) };
            q["images"] = json!([en_base64(&o)]);
        }
        let r = match self.ollama.discuter(Question { modele, messages: &[json!({ "role": "system", "content": metier }), q], outils: &[], contexte: self.reglages().contexte, temperature: 0.0, format: None }, jeton, |_| {}).await { Ok(r) => r.texte, Err(p) if p.0 == ARRETE => return Err(p), Err(_) => return Ok(false) };
        if !c.image.is_empty() { return Ok(proche(&r, &c.bonne) >= ECRITURE); }
        // L'Évaluateur passe son propre examen : son verdict est-il celui de Kayd ? Le code compare, il ne se note pas lui-même.
        if c.genre == "juger" { return Ok(verdict(&r).is_some_and(|b| b == c.bonne.starts_with("bon"))); }
        if let Some(b) = trancher(&r, &c.bonne) { return Ok(b); }
        let forme = json!({ "type": "object", "required": ["juste"], "properties": { "juste": { "type": "boolean" } } });
        match self.interroger_brut(self.modele_juge().await?, crate::lecons::EVALUATEUR, "Tu compares une réponse à la bonne réponse, donnée par l'utilisateur. « juste » : vrai seulement si elle dit la même chose sur tout ce qui compte et respecte la demande ; la façon de le dire peut changer.",
            &format!("{}\n\nLa bonne réponse : {}\n\nLa réponse à juger : {}", crate::lecons::question(c).chars().take(6000).collect::<String>(), c.bonne, r.chars().take(4000).collect::<String>()), &forme, 0.0, jeton).await {
            Ok(v) => Ok(v["juste"] == true), Err(p) if p.0 == ARRETE => Err(p), Err(_) => Ok(false),
        }
    }

    /// La non-régression. La même pour le modèle d'origine et pour la version entraînée.
    pub async fn bases_passer(&self, modele: &str, jeton: &Jeton, continuer: Suite<'_>, suivi: Avance<'_>) -> Result<Bases, Panne> { AU_PLUS.scope(400, self.bases_ici(modele, jeton, continuer, suivi)).await }
    async fn bases_ici(&self, modele: &str, jeton: &Jeton, continuer: Suite<'_>, suivi: Avance<'_>) -> Result<Bases, Panne> {
        let mut b = Bases::default();
        let suite = || if continuer() { Ok(()) } else { Err(Panne::de(crate::nuit::INTERROMPU)) };
        suite()?;
        let e = banc::examiner(&self.ollama, modele, jeton, |n| suivi("Non-régression", n, banc::total())).await?;
        b.reussies = banc::noms().into_iter().filter(|n| !e.ratees.iter().any(|r| r == n)).map(String::from).collect();
        b.outils = b.reussies.iter().any(|n| n == "Agir");
        for (nom, phrase, agent) in ORCHESTRE {
            suite()?;
            let messages = [json!({ "role": "system", "content": "Tu es l'Orchestrateur. Ton équipe : « Comparateur » compare des objets et leurs prix ; « Résumeur » résume des textes ; « Planificateur » organise des journées. Si la demande est le travail d'un agent, sers-toi de l'outil confier. Sinon, réponds toi-même." }), json!({ "role": "user", "content": phrase })];
            let outils = [json!({ "type": "function", "function": { "name": "confier", "description": "Confie une tâche à un agent de l'équipe.", "parameters": { "type": "object", "required": ["agent", "quoi"], "properties": { "agent": { "type": "string" }, "quoi": { "type": "string" } } } } })];
            let r = match self.ollama.discuter(Question { modele, messages: &messages, outils: &outils, contexte: 4096, temperature: 0.0, format: None }, jeton, |_| {}).await { Err(p) if p.0 == crate::ollama::SANS_OUTILS => break, r => r? };
            let choisi = r.outils.first().and_then(|o| o.arguments["agent"].as_str());
            if choisi.unwrap_or("") == agent { b.reussies.push(nom.into()); }
        }
        suite()?;
        let forme = json!({ "type": "object", "required": ["jour", "personnes"], "properties": { "jour": { "type": "string" }, "personnes": { "type": "integer" } } });
        let r = self.ollama.discuter(Question { modele, messages: &[json!({ "role": "user", "content": "Lis cette phrase et remplis la fiche : « On sera sept à table samedi. »" })], outils: &[], contexte: 4096, temperature: 0.0, format: Some(&forme) }, jeton, |_| {}).await?;
        if serde_json::from_str::<Value>(&r.texte).is_ok_and(|v| v["personnes"] == 7 && v["jour"].as_str().is_some_and(|j| j.to_lowercase().contains("samedi"))) { b.reussies.push("Format".into()); }
        suite()?;
        // Un modèle sans yeux refuse l'image : ce n'est pas une panne.
        match self.ollama.discuter(Question { modele, messages: &[json!({ "role": "user", "content": "Recopie exactement ce qui est écrit sur l'image, rien d'autre.", "images": [en_base64(IMAGE)] })], outils: &[], contexte: 4096, temperature: 0.0, format: None }, jeton, |_| {}).await {
            Ok(r) => { b.images = r.texte.contains("4817") && r.texte.to_uppercase().replace('È', "E").contains("ZEBRE"); if b.images { b.reussies.push("Lire une image".into()); } }
            Err(p) if p.0 == ARRETE => return Err(p),
            Err(_) => {}
        }
        Ok(b)
    }
}
const ORCHESTRE: [(&str, &str, &str); 3] = [("Choix de l'agent", "Compare le vélo pliant et la trottinette, avec les prix.", "Comparateur"), ("Autre choix", "Organise ma journée de samedi avec le marché le matin et le ménage.", "Planificateur"), ("Ne pas confier", "Bonjour ! Comment tu t'appelles ?", "")];

fn en_base64(o: &[u8]) -> String { use base64::Engine; base64::engine::general_purpose::STANDARD.encode(o) }
/// « bon » ou « mauvais », comme l'Évaluateur l'écrit : en toutes lettres, ou par sa note.
fn verdict(r: &str) -> Option<bool> {
    let t = crate::sensible::simplifier(r);
    if let Some(n) = serde_json::from_str::<Value>(r).ok().and_then(|v| v["note"].as_f64()) { return Some(n >= 6.0); }
    match (t.find("mauvais"), t.find("bon")) { (Some(m), Some(b)) => Some(b < m), (Some(_), None) => Some(false), (None, Some(_)) => Some(true), _ => None }
}

/// Ce que la version entraînée ne sait plus faire. Vide : aucune régression. Les images sont dites à part : la version peut ne servir qu'au texte.
pub fn perdu(avant: &Bases, apres: &Bases) -> Vec<String> { avant.reussies.iter().filter(|n| *n != "Lire une image" && !apres.reussies.contains(n)).cloned().collect() }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn une_regression_se_voit_et_les_images_se_disent_a_part() {
        let b = |l: &[&str]| Bases { reussies: l.iter().map(|x| x.to_string()).collect(), ..Default::default() };
        assert_eq!(perdu(&b(&["Pluriel", "Agir", "Lire une image"]), &b(&["Pluriel", "Calcul"])), ["Agir"]);
        assert!(perdu(&b(&["Pluriel"]), &b(&["Agir", "Pluriel"])).is_empty());
        assert_eq!((verdict("bon"), verdict("mauvais : trop long, pas bon"), verdict("{\"defaut\":\"\",\"note\":3}"), verdict("je ne sais")), (Some(true), Some(false), Some(false), None));
    }
}
