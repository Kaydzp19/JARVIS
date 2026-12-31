//! Les exercices : gardés seulement s'ils sont vérifiés, jamais deux fois le même. Le doute attend Kayd, puis s'en va.

use super::cas::{cle, flottants, octets, par_mots};
use super::{sans_secret, Apprendre, Origine};
use crate::memoire::recherche::{mots_utiles, normaliser, ressemblance};
use crate::Panne;
use rusqlite::{params, Row};
use serde::Serialize;

/// Au-dessus : la même question, dite autrement.
pub(crate) const DOUBLON: f32 = 0.93;
/// Un doute que Kayd n'a pas regardé pendant ce temps est écarté.
const JOURS_DOUTE: i64 = 7;

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
pub struct Exercice {
    pub id: u64, pub t: String, pub agent: String, pub genre: String, pub demande: String, pub contexte: String, pub reponse: String,
    /// « code », « sources », « kayd » ou « evaluateur ». Vide : pas vérifié.
    pub preuve: String,
    pub difficulte: u8,
    /// « garde », « doute » ou « ecarte ».
    pub etat: String,
    pub raison: String,
    /// Les cas de Kayd dont il s'inspire.
    #[serde(skip)]
    pub parents: Vec<u64>,
}
#[derive(Debug, Clone, Copy, Default, Serialize, PartialEq)]
pub struct Compte { pub garde: u32, pub doute: u32, pub ecarte: u32 }

const COLONNES: &str = "id,t,agent,genre,demande,contexte,reponse,preuve,difficulte,etat,raison,parents";
fn ligne(r: &Row) -> rusqlite::Result<Exercice> {
    Ok(Exercice { id: r.get::<_, i64>(0)? as u64, t: r.get(1)?, agent: r.get(2)?, genre: r.get(3)?, demande: r.get(4)?, contexte: r.get(5)?, reponse: r.get(6)?, preuve: r.get(7)?, difficulte: r.get(8)?, etat: r.get(9)?, raison: r.get(10)?,
        parents: r.get::<_, String>(11)?.split(',').filter_map(|x| x.parse().ok()).collect() })
}

impl Apprendre {
    fn exercices_ou(&self, espace: &str, ou: &str, p: impl rusqlite::Params) -> Vec<Exercice> { self.lire_base(espace, |c| c.prepare(&format!("SELECT {COLONNES} FROM exercices {ou}"))?.query_map(p, ligne)?.collect()) }
    pub fn exercices(&self, espace: &str, agent: &str, max: usize) -> Vec<Exercice> { self.exercices_ou(espace, "WHERE agent=?1 ORDER BY id DESC LIMIT ?2", params![agent, max as i64]) }
    pub(crate) fn exercices_gardes(&self, espace: &str, agent: &str) -> Vec<Exercice> { self.exercices_ou(espace, "WHERE agent=?1 AND etat='garde' ORDER BY id", [agent]) }
    /// « À vérifier » : facultatif.
    pub fn doutes(&self, espace: &str) -> Vec<Exercice> { self.exercices_ou(espace, "WHERE etat='doute' ORDER BY id DESC LIMIT 100", []) }
    pub fn compte_exercices(&self, espace: &str, agent: &str) -> Compte {
        self.lire_base(espace, |c| c.query_row("SELECT coalesce(sum(etat='garde'),0), coalesce(sum(etat='doute'),0), coalesce(sum(etat='ecarte'),0) FROM exercices WHERE agent=?1", [agent], |r| Ok(Compte { garde: r.get(0)?, doute: r.get(1)?, ecarte: r.get(2)? })))
    }
    /// Cette question existe-t-elle déjà, ou ressemble-t-elle à un cas ? Un cas d'examen compte aussi : la question est jetée sans que rien ne soit dit du cas.
    pub(crate) fn deja(&self, espace: &str, agent: &str, texte: &str, vecteur: Option<(&str, &[f32])>) -> bool {
        let k = cle(texte);
        self.lire_base(espace, |c| {
            if c.query_row("SELECT count(*) FROM exercices WHERE agent=?1 AND cle=?2", params![agent, k], |r| r.get::<_, i64>(0))? > 0 { return Ok(true); }
            for t in ["exercices", "cas"] {
                let mut s = c.prepare(&format!("SELECT demande||' '||substr(contexte,1,600), vecteur, modele_v FROM {t} WHERE agent=?1"))?;
                let mut l = s.query([agent])?;
                while let Some(r) = l.next()? {
                    let autre: String = r.get(0)?;
                    if cle(&autre) == k { return Ok(true); }
                    let sens = match (vecteur, r.get_ref(1)?.as_blob_or_null()?) { (Some((m, v)), Some(b)) if r.get_ref(2)?.as_str()? == m => Some(ressemblance(v, &flottants(b)) >= DOUBLON), _ => None };
                    // Sans vecteur : presque tous les mots en commun, dans les deux sens.
                    if sens.unwrap_or_else(|| semblables(texte, &autre)) { return Ok(true); }
                }
            }
            Ok(false)
        })
    }
    /// Range un exercice. Faux : c'était un doublon.
    pub(crate) fn garder_exercice(&self, espace: &str, x: &Exercice, vecteur: Option<(&str, &[f32])>) -> Result<bool, Panne> {
        sans_secret(&[&x.demande, &x.contexte, &x.reponse])?;
        if x.etat == "garde" && (x.preuve.is_empty() || x.reponse.trim().is_empty()) { return Err(Panne::de("Un exercice sans preuve n'est pas gardé.")); }
        let parents: String = x.parents.iter().map(|p| format!(",{p}")).collect::<String>() + ",";
        let v = vecteur.map(|(m, v)| (m.to_string(), octets(&normaliser(v.to_vec()))));
        self.changer(espace, |c| c.execute("INSERT OR IGNORE INTO exercices(t,agent,genre,demande,contexte,reponse,preuve,difficulte,etat,raison,parents,cle,vecteur,modele_v) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)",
            params![chrono::Local::now().to_rfc3339(), x.agent, x.genre, x.demande, x.contexte, x.reponse, x.preuve, x.difficulte, x.etat, x.raison.chars().take(300).collect::<String>(), parents, cle(&format!("{} {}", x.demande, x.contexte.chars().take(600).collect::<String>())), v.as_ref().map(|v| &v.1), v.as_ref().map_or("", |v| v.0.as_str())])).map(|n| n > 0)
    }
    /// Kayd tranche un doute : bon, faux, ou sa bonne réponse.
    pub fn trancher_exercice(&self, espace: &str, id: u64, bon: bool, bonne: &str) -> Result<(), Panne> {
        sans_secret(&[bonne])?;
        let n = self.changer(espace, |c| if bon || !bonne.trim().is_empty() { c.execute("UPDATE exercices SET etat='garde', preuve='kayd', raison='', reponse=CASE WHEN ?2='' THEN reponse ELSE ?2 END WHERE id=?1", params![id as i64, bonne.trim()]) } else { c.execute("UPDATE exercices SET etat='ecarte', raison='Écarté par toi' WHERE id=?1", [id as i64]) })?;
        if n == 0 { Err(Panne::de("Cet exercice n'existe plus.")) } else { Ok(()) }
    }
    pub fn oublier_exercice(&self, espace: &str, id: u64) -> Result<(), Panne> { self.changer(espace, |c| c.execute("DELETE FROM exercices WHERE id=?1", [id as i64])).map(|_| ()) }
    /// Sans Kayd, un doute finit écarté.
    pub(crate) fn ecarter_les_vieux_doutes(&self, espace: &str) -> usize {
        if !self.existe(espace) { return 0; }
        let limite = (chrono::Local::now() - chrono::TimeDelta::days(JOURS_DOUTE)).to_rfc3339();
        self.changer(espace, |c| c.execute("UPDATE exercices SET etat='ecarte', raison='Resté dans le doute' WHERE etat='doute' AND t<?1", [limite])).unwrap_or(0)
    }
    /// Ce que l'Entraîneur a le droit de voir : les demandes et les corrections de Kayd, jamais un cas d'examen, jamais une réponse venue d'ailleurs.
    pub(crate) fn graines(&self, espace: &str, agent: &str, genre: &str) -> Vec<Graine> {
        self.cas_de(espace, agent, 400).into_iter().filter(|c| !c.reserve && c.image.is_empty() && !c.demande.trim().is_empty() && (genre.is_empty() || c.genre == genre))
            .map(|c| Graine { id: c.id, demande: c.demande, contexte: if c.sale { String::new() } else { c.contexte }, correction: c.correction, bonne: if !c.sale && c.origine_bonne.entrainable() && c.origine_bonne != Origine::Inconnue { c.bonne } else { String::new() } }).collect()
    }
}
/// Presque tous les mots en commun, dans les deux sens, et les mêmes nombres.
pub(crate) fn semblables(a: &str, b: &str) -> bool {
    let (x, y) = (mots_utiles(a), mots_utiles(b));
    let n = |t: &str| { let mut l: Vec<i64> = super::controle::nombres(t).iter().map(|n| (n * 100.0) as i64).collect(); l.sort_unstable(); l };
    x.len() > 1 && y.len() > 1 && n(a) == n(b) && par_mots(&x, b) >= 0.9 && par_mots(&y, a) >= 0.9 && x.len().abs_diff(y.len()) * 5 <= x.len().max(y.len())
}
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Graine { pub id: u64, pub demande: String, pub contexte: String, pub correction: String, pub bonne: String }

#[cfg(test)]
mod tests {
    use super::super::cas::Cas;
    use super::*;
    use std::sync::Arc;
    fn neuf() -> (tempfile::TempDir, Apprendre) { let d = tempfile::tempdir().unwrap(); let m = Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })); (d, Apprendre::ouvrir(m)) }
    fn x(q: &str) -> Exercice { Exercice { agent: "Guide".into(), genre: "calculer".into(), demande: q.into(), reponse: "12".into(), preuve: "code".into(), etat: "garde".into(), difficulte: 1, ..Default::default() } }

    #[test]
    fn jamais_deux_fois_le_meme_ni_sans_preuve() {
        let (_d, a) = neuf();
        assert!(a.garder_exercice("", &x("Combien coûtent 3 cahiers à 4 euros ?"), Some(("m", &[1.0, 0.0]))).unwrap());
        assert!(!a.garder_exercice("", &x("combien COUTENT 3 cahiers à 4 euros"), None).unwrap(), "la même à la ponctuation près");
        assert!(a.deja("", "Guide", "Prix de trois carnets à quatre euros", Some(("m", &[0.99, 0.05]))) && !a.deja("", "Guide", "Combien coûtent 5 stylos ?", Some(("m", &[0.0, 1.0]))));
        assert!(!a.deja("", "Guide", "Combien coûtent 7 cahiers à 9 euros ?", None), "d'autres nombres : un autre exercice");
        assert!(a.garder_exercice("", &Exercice { preuve: String::new(), ..x("Sans preuve") }, None).is_err());
        assert!(a.garder_exercice("", &x("Mon mot de passe est chocolat"), None).is_err());
        assert_eq!(a.compte_exercices("", "Guide"), Compte { garde: 1, doute: 0, ecarte: 0 });
    }
    #[test]
    fn un_doute_attend_kayd_puis_s_en_va() {
        let (_d, a) = neuf();
        for q in ["Première question douteuse", "Seconde demande incertaine", "Troisième sujet flou"] { a.garder_exercice("", &Exercice { etat: "doute".into(), preuve: String::new(), ..x(q) }, None).unwrap(); }
        let l = a.doutes("");
        a.trancher_exercice("", l[0].id, true, "Ma réponse").unwrap();
        a.trancher_exercice("", l[1].id, false, "").unwrap();
        let g = a.exercices_gardes("", "Guide");
        assert_eq!((g.len(), g[0].reponse.as_str(), g[0].preuve.as_str()), (1, "Ma réponse", "kayd"));
        assert_eq!(a.ecarter_les_vieux_doutes(""), 0);
        a.changer("", |c| c.execute("UPDATE exercices SET t='2020-01-01T00:00:00+01:00' WHERE etat='doute'", [])).unwrap();
        assert_eq!((a.ecarter_les_vieux_doutes(""), a.doutes("").len()), (1, 0));
    }
    #[test]
    fn l_entraineur_ne_voit_ni_l_examen_ni_ce_qui_vient_d_ailleurs() {
        let (_d, a) = neuf();
        for i in 0..30 { a.noter_cas("", Cas { agent: "Guide".into(), genre: "chercher".into(), demande: format!("Demande {i} sur le sujet {}", i * 13), reponse: "Bien.".into(), origine: Origine::Local, ..Default::default() }).unwrap(); }
        a.noter_cas("", Cas { agent: "Guide".into(), genre: "chercher".into(), demande: "Demande venue avec un résumé".into(), contexte: "TEMOIN".into(), reponse: "TEMOIN".into(), origine: Origine::EnLigne, sale: true, ..Default::default() }).unwrap();
        let g = a.graines("", "Guide", "chercher");
        let examen = a.examen_de("", "Guide");
        assert!(examen.len() > 5 && g.len() + examen.len() == 31 && examen.iter().all(|e| g.iter().all(|x| x.id != e.id)));
        assert!(!format!("{g:?}").contains("TEMOIN"));
        // Un exercice trop proche d'un cas d'examen est refusé.
        assert!(a.deja("", "Guide", &examen[0].demande, None));
    }
}
