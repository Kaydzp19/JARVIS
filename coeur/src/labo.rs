//! Le Laboratoire : chaque mécanisme de la mémoire a un interrupteur, et une mesure avec et sans.
//! La mesure : 15 questions écrites par l'IA locale à partir de 15 notes ; la bonne note est-elle retrouvée ?

use crate::memoire::{note, projets::Portee, recherche, Memoire};
use crate::{lecons, Coeur, Panne, ARRETE};
use chrono::{DateTime, Local};
use mains::{Jeton, Mains};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;

pub const SENS: &str = "sens";
pub const LIENS: &str = "liens";
pub const LECONS: &str = "lecons";
pub const MECANISMES: [&str; 3] = [SENS, LIENS, LECONS];
const QUESTIONS: usize = 15;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Mesure {
    pub sans: usize,
    pub avec: usize,
    pub total: usize,
    pub t: DateTime<Local>,
}
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Labo {
    /// Question, puis chemin de la note attendue.
    questions: Vec<(String, String)>,
    pub mesures: BTreeMap<String, Mesure>,
}
pub fn lire(m: &Mains) -> Labo {
    let mut l: Labo = mains::lire_json(&m.dossiers().racine.join("labo.json")).unwrap_or_default();
    // Les leçons ont déjà été essayées une par une, sans puis avec : on additionne.
    let e: Vec<_> = lecons::lecons(m).into_iter().filter(|x| x.sort == lecons::Sort::Active).filter_map(|x| x.mesure.map(|m| (m, x.depuis))).collect();
    if let Some(t) = e.iter().map(|x| x.1).max() {
        l.mesures.insert(LECONS.into(), Mesure { sans: e.iter().map(|x| x.0.0).sum(), avec: e.iter().map(|x| x.0.1).sum(), total: e.iter().map(|x| x.0.2).sum(), t });
    }
    l
}

impl Coeur {
    pub fn actif(&self, mecanisme: &str) -> bool { !self.reglages().coupes.iter().any(|c| c == mecanisme) }

    /// Écrit les questions qui manquent, puis cherche avec et sans chaque mécanisme.
    pub async fn mesurer(&self, jeton: &Jeton, suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<Labo, Panne> {
        let fichier = self.mains.dossiers().racine.join("labo.json");
        let mut l: Labo = mains::lire_json(&fichier).unwrap_or_default();
        let fiches = self.memoire.fiches()?;
        l.questions.retain(|q| fiches.iter().any(|f| f.chemin == q.1));
        // Un tirage stable, qui n'avantage aucune note.
        let mut restantes: Vec<_> = fiches.iter().filter(|f| !f.chemin.starts_with("JARVIS/") && !l.questions.iter().any(|q| q.1 == f.chemin)).collect();
        restantes.sort_by_key(|f| mains::empreinte_texte(&f.chemin));
        let forme = json!({ "type": "object", "required": ["question"], "properties": { "question": { "type": "string" } } });
        for f in restantes {
            if l.questions.len() >= QUESTIONS { break; }
            suivi("Écriture des questions", l.questions.len(), QUESTIONS);
            let Ok(t) = self.mains.note_lire(&f.chemin) else { continue };
            let corps: String = note::sans_entete(&t).1.chars().take(3000).collect();
            if corps.trim().chars().count() < 60 { continue; }
            match self.interroger("Laboratoire", "Écris UNE question courte à laquelle seule cette note répond, comme la poserait son auteur des mois plus tard : avec d'autres mots que ceux de la note, sans citer son titre.", &format!("Titre : {}\n\n{corps}", f.titre), &forme, 0.0, jeton).await {
                Ok(v) => { let q = v["question"].as_str().unwrap_or("").trim().to_string(); if q.chars().count() > 8 { l.questions.push((q, f.chemin.clone())); } }
                Err(p) if p.0 == ARRETE => return Err(p),
                Err(_) => {}
            }
        }
        if l.questions.len() < 5 { return Err(Panne::de("Il faut au moins 5 notes un peu remplies pour mesurer.")); }
        let installes: Vec<String> = self.ollama.modeles().await?.into_iter().map(|m| m.nom).collect();
        let modele = Memoire::modele_vecteurs(&installes);
        let (mut mots, mut seul, mut tout) = (0, 0, 0);
        for (n, (q, attendue)) in l.questions.iter().enumerate() {
            suivi("Mesure", n, l.questions.len());
            let v = match modele { Some(m) => Some((m, recherche::normaliser(self.ollama.vecteurs(m, &[recherche::preparer(m, true, "", q)], jeton).await?.remove(0)))), None => None };
            let trouve = |v, liens| self.memoire.chercher_ainsi(q, v, &Portee::Tout, &|_| true, liens).map(|s| s.iter().any(|s| s.chemin == *attendue) as usize);
            mots += trouve(None, true)?;
            seul += trouve(v.clone(), false)?;
            tout += trouve(v, true)?;
        }
        let total = l.questions.len();
        if modele.is_some() { l.mesures.insert(SENS.into(), Mesure { sans: mots, avec: tout, total, t: Local::now() }); }
        l.mesures.insert(LIENS.into(), Mesure { sans: seul, avec: tout, total, t: Local::now() });
        mains::ecrire_json(&fichier, &l).map_err(|e| Panne(e.0))?;
        Ok(lire(&self.mains))
    }
}
