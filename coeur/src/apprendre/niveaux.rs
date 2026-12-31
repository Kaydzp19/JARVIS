//! La confiance : par agent et par type de tâche. Essai (Kayd valide), Confirmé (tout est relu par l'Évaluateur), Autonome (contrôle par sondage).
//!
//! Elle monte après 10 réussites d'affilée, descend après une erreur. Seules les vraies tâches comptent.
//! Elle ne donne aucun droit : « Demander », « Jamais » et les 4 verrous passent toujours devant.

use super::{ecrire, lire, Apprendre, Origine};
use crate::Panne;
use mains::Evenement as Journal;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const POUR_MONTER: u32 = 10;
/// En Autonome, l'Évaluateur relit une tâche sur cinq.
const SONDAGE: i64 = 5;
pub(crate) const FICHIER: &str = "niveaux.json";

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum Confiance { #[default] Essai, Confirme, Autonome }
impl Confiance {
    pub fn nom(self) -> &'static str { match self { Confiance::Essai => "Essai", Confiance::Confirme => "Confirmé", Confiance::Autonome => "Autonome" } }
    fn plus(self) -> Self { if self == Confiance::Essai { Confiance::Confirme } else { Confiance::Autonome } }
    fn moins(self) -> Self { if self == Confiance::Autonome { Confiance::Confirme } else { Confiance::Essai } }
}
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Palier {
    pub niveau: Confiance,
    /// Réussites d'affilée depuis le dernier changement.
    pub suite: u32,
    pub reussites: u32,
    pub erreurs: u32,
    /// Chaque changement : le jour, le nouveau niveau, pourquoi.
    pub histoire: Vec<(String, Confiance, String)>,
}
pub type Paliers = BTreeMap<String, BTreeMap<String, Palier>>;

/// Un vrai travail, tel que l'agent l'a rendu.
#[derive(Debug, Clone, Default, Serialize, PartialEq)]
pub struct Travail {
    pub id: u64, pub t: String, pub agent: String, pub genre: String, pub demande: String, pub reponse: String,
    pub origine: Origine, pub sale: bool,
    /// « tache:12 », « fiche:… » : ce qui permet de retrouver ce travail quand Kayd le corrige.
    pub source: String,
    pub note: Option<u8>, pub raison: String,
    /// « attente », « reussi » ou « erreur ».
    pub sort: String,
}

/// Le niveau d'un agent pour ce type de tâche. « * » : ce que Kayd lui avait déjà permis avant la 0.4.
pub(crate) fn dans(l: &Paliers, agent: &str, genre: &str) -> Confiance { l.get(agent).and_then(|p| p.get(genre).or(p.get("*"))).map_or(Confiance::Essai, |p| p.niveau) }

static ECRITURE: std::sync::Mutex<()> = std::sync::Mutex::new(());

impl Apprendre {
    pub fn paliers(&self, espace: &str) -> Paliers { lire(&self.mains, espace, FICHIER) }
    pub fn confiance(&self, espace: &str, agent: &str, genre: &str) -> Confiance { dans(&self.paliers(espace), agent, genre) }
    /// Une vraie tâche a réussi ou raté. Rend le nouveau niveau s'il a changé.
    fn compter(&self, espace: &str, agent: &str, genre: &str, bon: bool, raison: &str) -> Result<Option<Confiance>, Panne> {
        let _g = ECRITURE.lock().unwrap_or_else(|p| p.into_inner());
        let mut l = self.paliers(espace);
        let siens = l.entry(agent.into()).or_default();
        let depart = siens.get("*").map_or(Confiance::Essai, |p| p.niveau);
        let p = siens.entry(genre.into()).or_insert(Palier { niveau: depart, ..Default::default() });
        let avant = p.niveau;
        if bon {
            p.reussites += 1;
            p.suite += 1;
            if p.suite >= POUR_MONTER && p.niveau < Confiance::Autonome { p.niveau = p.niveau.plus(); p.suite = 0; }
        } else { p.erreurs += 1; p.suite = 0; p.niveau = p.niveau.moins(); }
        let neuf = (p.niveau != avant).then_some(p.niveau);
        if let Some(n) = neuf {
            p.histoire.push((chrono::Local::now().to_rfc3339(), n, if bon { format!("{POUR_MONTER} réussites d'affilée") } else { raison.chars().take(200).collect() }));
            let trop = p.histoire.len().saturating_sub(40);
            p.histoire.drain(..trop);
        }
        ecrire(&self.mains, espace, FICHIER, &l)?;
        // Le journal est commun : le travail d'un projet n'y met pas son nom.
        if let Some(n) = neuf { self.mains.journal.ecrire(Journal::Note { quoi: if espace.is_empty() { format!("{agent} ({genre}) passe au niveau {}", n.nom()) } else { format!("un agent d'un projet passe au niveau {}", n.nom()) } }); }
        Ok(neuf)
    }

    /// Un travail vient d'être rendu. Le code décide si l'Évaluateur le relira.
    pub fn travail(&self, espace: &str, t: Travail) -> Result<u64, Panne> {
        // Un secret n'est pas gardé pour être relu.
        if super::sans_secret(&[&t.demande, &t.reponse]).is_err() || t.reponse.trim().is_empty() { return Ok(0); }
        let c = self.confiance(espace, &t.agent, &t.genre);
        self.changer(espace, |b| {
            let x = b.transaction()?;
            let court = |t: &str, n: usize| t.chars().take(n).collect::<String>();
            x.execute("DELETE FROM travaux WHERE source=?1", [&t.source])?;
            x.execute("INSERT INTO travaux(t,agent,genre,demande,reponse,origine,sale,source,a_noter) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,0)", params![chrono::Local::now().to_rfc3339(), t.agent, t.genre, court(&t.demande, 4000), court(&t.reponse, 8000), t.origine.mot(), t.sale, t.source])?;
            let id = x.last_insert_rowid();
            let relire = c != Confiance::Autonome || id % SONDAGE == 0;
            x.execute("UPDATE travaux SET a_noter=?2 WHERE id=?1", params![id, relire])?;
            x.execute("DELETE FROM travaux WHERE id <= ?1 AND sort<>'attente'", [id - 3000])?;
            x.commit()?;
            Ok(id as u64)
        })
    }
    fn travaux_ou(&self, espace: &str, ou: &str, p: impl rusqlite::Params) -> Vec<Travail> {
        self.lire_base(espace, |c| c.prepare(&format!("SELECT id,t,agent,genre,demande,reponse,origine,sale,source,note,raison,sort FROM travaux {ou}"))?.query_map(p, |r| Ok(Travail { id: r.get::<_, i64>(0)? as u64, t: r.get(1)?, agent: r.get(2)?, genre: r.get(3)?, demande: r.get(4)?, reponse: r.get(5)?, origine: Origine::lire(&r.get::<_, String>(6)?), sale: r.get(7)?, source: r.get(8)?, note: r.get(9)?, raison: r.get(10)?, sort: r.get(11)? }))?.collect())
    }
    /// Ce que l'Évaluateur doit encore relire.
    pub fn a_noter(&self, espace: &str, max: usize) -> Vec<Travail> { self.travaux_ou(espace, "WHERE a_noter=1 AND note IS NULL ORDER BY id LIMIT ?1", [max as i64]) }
    pub fn travaux(&self, espace: &str, agent: &str, max: usize) -> Vec<Travail> { self.travaux_ou(espace, "WHERE agent=?1 ORDER BY id DESC LIMIT ?2", params![agent, max as i64]) }
    pub(crate) fn travail_oublier(&self, espace: &str, source: &str) -> Result<(), Panne> { if source.is_empty() || !self.existe(espace) { return Ok(()); } self.changer(espace, |c| c.execute("DELETE FROM travaux WHERE source=?1", [source])).map(|_| ()) }
    pub fn travail_de(&self, espace: &str, source: &str) -> Option<Travail> { if source.is_empty() { return None; } self.travaux_ou(espace, "WHERE source=?1", [source]).pop() }

    /// L'Évaluateur a relu. Sa note compte seulement si Kayd n'a rien dit : en Essai, c'est Kayd qui décide.
    pub fn noter_travail(&self, espace: &str, id: u64, note: u8, bon: bool, raison: &str, kayd_valide: bool) -> Result<Option<Confiance>, Panne> {
        let t = self.changer(espace, |c| {
            c.execute("UPDATE travaux SET note=?2, raison=?3, a_noter=0 WHERE id=?1", params![id as i64, note.min(10), raison.chars().take(400).collect::<String>()])?;
            c.query_row("SELECT agent,genre,sort FROM travaux WHERE id=?1", [id as i64], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?))).optional()
        })?;
        let Some((agent, genre, sort)) = t else { return Ok(None) };
        if sort != "attente" || kayd_valide && self.confiance(espace, &agent, &genre) == Confiance::Essai { return Ok(None); }
        self.sort(espace, id, bon)?;
        self.compter(espace, &agent, &genre, bon, raison)
    }
    fn sort(&self, espace: &str, id: u64, bon: bool) -> Result<(), Panne> { self.changer(espace, |c| c.execute("UPDATE travaux SET sort=?2, a_noter=0 WHERE id=?1", params![id as i64, if bon { "reussi" } else { "erreur" }])).map(|_| ()) }
    /// Kayd a dit oui, ou non : sa parole passe devant celle de l'Évaluateur. Compté une seule fois par travail et par sens.
    pub fn verdict(&self, espace: &str, source: &str, bon: bool, raison: &str) -> Result<Option<Confiance>, Panne> {
        let Some(t) = self.travail_de(espace, source) else { return Ok(None) };
        let sort = if bon { "reussi" } else { "erreur" };
        if t.sort == sort { return Ok(None); }
        self.sort(espace, t.id, bon)?;
        // L'Évaluateur s'était trompé : la baisse qu'il avait causée est défaite.
        if bon && t.sort == "erreur" && t.note.is_some() { self.retablir(espace, &t)?; }
        self.compter(espace, &t.agent, &t.genre, bon, raison)
    }
    fn retablir(&self, espace: &str, t: &Travail) -> Result<(), Panne> {
        let _g = ECRITURE.lock().unwrap_or_else(|p| p.into_inner());
        let mut l = self.paliers(espace);
        let Some(p) = l.get_mut(&t.agent).and_then(|x| x.get_mut(&t.genre)) else { return Ok(()) };
        p.erreurs = p.erreurs.saturating_sub(1);
        let raison: String = t.raison.chars().take(200).collect();
        if p.histoire.last().is_some_and(|h| h.1 == p.niveau && !raison.is_empty() && h.2 == raison) { p.histoire.pop(); p.niveau = p.niveau.plus(); }
        ecrire(&self.mains, espace, FICHIER, &l)
    }
    /// Une tâche a échoué toute seule, par sa faute.
    pub fn rate(&self, espace: &str, agent: &str, genre: &str, raison: &str) -> Result<Option<Confiance>, Panne> { self.compter(espace, agent, genre, false, raison) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    fn neuf() -> (tempfile::TempDir, Apprendre) { let d = tempfile::tempdir().unwrap(); let m = Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })); (d, Apprendre::ouvrir(m)) }
    fn t(n: usize) -> Travail { Travail { agent: "Guide".into(), genre: "chercher".into(), demande: "Cherche".into(), reponse: "Voilà".into(), origine: Origine::Local, source: format!("tache:{n}"), ..Default::default() } }

    #[test]
    fn dix_reussites_montent_une_erreur_descend() {
        let (_d, a) = neuf();
        for i in 0..9 { a.travail("", t(i)).unwrap(); assert_eq!(a.verdict("", &format!("tache:{i}"), true, "").unwrap(), None); }
        a.travail("", t(9)).unwrap();
        // L'Évaluateur, en Essai, note mais ne décide pas ; et le même oui ne compte pas deux fois.
        let id = a.travail_de("", "tache:9").unwrap().id;
        assert_eq!(a.noter_travail("", id, 9, true, "bien", true).unwrap(), None);
        assert_eq!(a.verdict("", "tache:8", true, "").unwrap(), None);
        assert_eq!(a.verdict("", "tache:9", true, "").unwrap(), Some(Confiance::Confirme));
        assert_eq!((a.confiance("", "Guide", "chercher"), a.confiance("", "Guide", "ecrire"), a.confiance("Jardin", "Guide", "chercher")), (Confiance::Confirme, Confiance::Essai, Confiance::Essai));
        // Confirmé : tout est relu, et la note de l'Évaluateur compte.
        for i in 10..20 { let id = a.travail("", t(i)).unwrap(); assert_eq!(a.a_noter("", 9).len(), 1); a.noter_travail("", id, 8, true, "", true).unwrap(); }
        assert_eq!(a.confiance("", "Guide", "chercher"), Confiance::Autonome);
        for i in 20..40 { a.travail("", t(i)).unwrap(); }
        assert_eq!(a.a_noter("", 50).len(), 4, "un travail sur cinq");
        // Kayd corrige un travail déjà compté bon : une erreur, un cran de moins.
        assert_eq!(a.verdict("", "tache:15", false, "Faux").unwrap(), Some(Confiance::Confirme));
        assert_eq!(a.verdict("", "tache:15", false, "Faux").unwrap(), None);
        let p = &a.paliers("")["Guide"]["chercher"];
        assert_eq!((p.erreurs, p.suite, p.histoire.len()), (1, 0, 3));
    }
    #[test]
    fn kayd_defait_une_baisse_de_l_evaluateur() {
        let (_d, a) = neuf();
        for i in 0..10 { a.travail("", t(i)).unwrap(); a.verdict("", &format!("tache:{i}"), true, "").unwrap(); }
        let id = a.travail("", t(10)).unwrap();
        assert_eq!(a.noter_travail("", id, 2, false, "Trop court", true).unwrap(), Some(Confiance::Essai));
        a.verdict("", "tache:10", true, "").unwrap();
        let p = &a.paliers("")["Guide"]["chercher"];
        assert_eq!((p.niveau, p.erreurs, p.reussites), (Confiance::Confirme, 0, 11));
    }
}
