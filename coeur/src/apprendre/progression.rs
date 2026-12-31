//! La page « Progression » : où en est chaque agent, ce qui est prêt, et le résumé de la semaine. Tout est compté par du code.

use super::exercices::Compte;
use super::versions::{Etat, Version};
use super::{ecrire, Apprendre};
use crate::Coeur;
use chrono::{DateTime, Datelike, Local, NaiveDate, TimeDelta};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const SEMAINES: &str = "semaines.json";

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Semaine { /** Le lundi. */ pub lundi: String, pub lignes: Vec<String> }

fn lundi(j: NaiveDate) -> NaiveDate { j - TimeDelta::days(j.weekday().num_days_from_monday() as i64) }
fn dans_la_semaine(t: &str, l: NaiveDate) -> bool { DateTime::parse_from_rfc3339(t).is_ok_and(|x| lundi(x.with_timezone(&Local).date_naive()) == l) }

impl Apprendre {
    pub fn semaines(&self, espace: &str) -> Vec<Semaine> { self.lire_suivi(espace, SEMAINES) }
    /// Le résumé d'une semaine : exercices, progrès, échecs, versions adoptées ou rejetées. Vide : il ne s'est rien passé.
    fn resumer(&self, espace: &str, l: NaiveDate) -> Vec<String> {
        let s = |n: u32| if n > 1 { "s" } else { "" };
        let mut r = Vec::new();
        let suivis: super::entraineur::Suivis = self.lire_suivi(espace, "entraineur.json");
        let versions = self.versions(espace);
        let mut agents = self.agents_connus(espace);
        for v in &versions { if !agents.contains(&v.agent) { agents.push(v.agent.clone()); } }
        for a in agents {
            let mut c = Compte::default();
            for x in self.exercices(espace, &a, 20_000).iter().filter(|x| dans_la_semaine(&x.t, l)) { match x.etat.as_str() { "garde" => c.garde += 1, "doute" => c.doute += 1, _ => c.ecarte += 1 } }
            if c != Compte::default() { r.push(format!("{a} : {} exercice{} vérifié{}, {} écarté{}, {} à vérifier.", c.garde, s(c.garde), s(c.garde), c.ecarte, s(c.ecarte), c.doute)); }
            for (genre, x) in suivis.get(&a).into_iter().flatten() {
                let lots: Vec<_> = x.lots.iter().filter(|y| y.total > 0 && dans_la_semaine(&y.t, l)).collect();
                if let (Some(d), Some(f), true) = (lots.first(), lots.last(), lots.len() > 1) {
                    let p = |y: &super::entraineur::Lot| (y.bons * 100 / y.total.max(1), y.difficulte);
                    r.push(format!("{a} ({genre}) : {} % de réussite du premier coup en début de semaine, {} % à la fin (difficulté {} puis {}).", p(d).0, p(f).0, p(d).1, p(f).1));
                }
            }
            for v in versions.iter().filter(|v| v.agent == a && dans_la_semaine(&v.t, l)) { r.push(format!("{a} : version {} {}. {}", v.n, if v.etat == Etat::Rejetee { "rejetée" } else { "adoptée" }, v.raison)); }
        }
        r
    }
    /// Une fois la semaine finie, son résumé est gardé. Rend le nouveau, s'il y en a un.
    pub fn bilan_de_la_semaine(&self, espace: &str, aujourdhui: NaiveDate) -> Option<Semaine> {
        if !self.existe(espace) { return None; }
        let l = lundi(aujourdhui) - TimeDelta::days(7);
        let mut toutes = self.semaines(espace);
        let cle = l.format("%Y-%m-%d").to_string();
        if toutes.iter().any(|x| x.lundi == cle) { return None; }
        let x = Semaine { lignes: self.resumer(espace, l), lundi: cle };
        let neuve = (!x.lignes.is_empty()).then(|| x.clone());
        toutes.push(x);
        let trop = toutes.len().saturating_sub(26);
        toutes.drain(..trop);
        ecrire(&self.mains, espace, SEMAINES, &toutes).ok()?;
        neuve
    }
}

impl Coeur {
    /// Tout ce que montre la page, pour un seul tiroir. Un projet étanche n'est montré que chez lui.
    pub async fn progression(&self, espace: &str, possible: &(dyn Fn(&str) -> Result<(), String> + Send + Sync)) -> Value {
        let a = &self.apprendre;
        let mut noms = a.agents_connus(espace);
        for x in self.entreprise.agents().into_iter().filter(|x| x.projet == espace && x.nom != crate::entreprise::ENTRAINEUR && !crate::fiche::est_chef(&x.nom)) { if !noms.contains(&x.nom) { noms.push(x.nom); } }
        let (versions, suivis, paliers) = (a.versions(espace), self.suivis(espace), a.paliers(espace));
        let mut agents = Vec::new();
        for n in noms {
            let siennes: Vec<&Version> = versions.iter().filter(|v| v.agent == n).collect();
            let eleve = self.eleve(&n).await;
            let prochain = match &eleve { Err(p) => p.0.clone(), Ok(m) => match possible(m) { Err(t) => t, Ok(()) => match self.pret_a_entrainer(espace, &n, false).await { Ok(_) => "Prêt : dès que le PC est libre.".into(), Err(p) => p.0 } } };
            let suivi = suivis.get(&n).cloned().unwrap_or_default();
            let lots: Vec<Value> = { let mut l: Vec<_> = suivi.iter().flat_map(|(g, s)| s.lots.iter().filter(|x| x.total > 0).map(move |x| (x.t.clone(), json!({ "t": x.t, "genre": g, "part": x.bons as f32 / x.total as f32, "difficulte": x.difficulte })))).collect(); l.sort_by(|a, b| a.0.cmp(&b.0)); l.into_iter().map(|x| x.1).collect() };
            agents.push(json!({ "nom": n, "modele": eleve.ok(), "sans_exercice": self.sans_exercice(&n), "paliers": paliers.get(&n), "pret": a.pret(espace, &n), "exercices": a.compte_exercices(espace, &n), "lots": lots, "prochain": prochain,
                "examen": siennes.iter().filter(|v| v.etat != Etat::Rejetee).max_by_key(|v| v.n).map(|v| json!({ "avant": v.avant, "apres": v.apres })), "active": siennes.iter().find(|v| v.etat == Etat::Active).map(|v| v.n), "versions": siennes.iter().rev().collect::<Vec<_>>() }));
        }
        let r = a.reglages();
        json!({ "espace": espace, "allume": self.briques.active(crate::briques::ENTRAINEUR), "entraineur": self.modele_entraineur().await.map_err(|p| p.0).map_or_else(|p| json!({ "pourquoi": p }), |m| json!({ "modele": m })),
            "reglages": r, "web": { "faites": a.recherches_du_jour(), "plafond": r.web, "permis": espace.is_empty() }, "agents": agents, "doutes": a.doutes(espace), "semaines": a.semaines(espace).into_iter().rev().filter(|s| !s.lignes.is_empty()).collect::<Vec<_>>() })
    }
}

#[cfg(test)]
mod tests {
    use super::super::exercices::Exercice;
    use super::*;
    use std::sync::Arc;
    #[test]
    fn une_semaine_est_resumee_une_seule_fois() {
        let d = tempfile::tempdir().unwrap();
        let a = Apprendre::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })));
        let apres = Local::now().date_naive() + TimeDelta::days(7);
        assert!(a.bilan_de_la_semaine("", apres).is_none() && !d.path().join("apprentissage").exists());
        for i in 0..3 { a.garder_exercice("", &Exercice { agent: "Guide".into(), genre: "calculer".into(), demande: format!("Combien font {i} fois 7 ?"), reponse: "ok".into(), preuve: "code".into(), etat: if i == 2 { "ecarte" } else { "garde" }.into(), ..Default::default() }, None).unwrap(); }
        let s = a.bilan_de_la_semaine("", apres).unwrap();
        assert_eq!(s.lignes, ["Guide : 2 exercices vérifiés, 1 écarté, 0 à vérifier."]);
        assert!(a.bilan_de_la_semaine("", apres).is_none() && a.semaines("").len() == 1);
    }
}
