//! « Comparer » : dix posts avec vidéo au plus, vus par Gemini et par Grok, côte à côte. Lancé par un clic de Kayd, prix annoncé avant.
//!
//! « Son compris » est jugé par du code : les mots entendus par Whisper sur ce PC, retrouvés ou non dans les paroles rendues.
//! Sans Whisper, seule la réponse de l'IA le dit, et c'est écrit.

use super::public::{Element, Mesure};
use super::{Fiche, Point};
use crate::nuages::{gemini_media::Echec, xai};
use crate::sensible::simplifier;
use crate::{Coeur, Panne, ARRETE};
use chrono::{DateTime, Local};
use mains::Jeton;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::PathBuf;

pub const POSTS: usize = 10;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Cote { pub panne: String, pub ms: u64, pub cout: f64, /** Faux : estimation haute. */ pub exact: bool, /** « oui », « non », « pas_sur ». */ pub son: String, /** « whisper » ou « reponse ». */ pub preuve: String, pub titre: String, pub resume: String, pub idees: Vec<Point>, pub doutes: usize }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Ligne { pub id: String, pub lien: String, pub auteur: String, pub texte: String, pub duree: u64, pub gemini: Option<Cote>, pub grok: Option<Cote> }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Comparaison { pub quand: Option<DateTime<Local>>, pub lignes: Vec<Ligne>, pub cout: f64 }

fn fichier(c: &Coeur) -> PathBuf { c.mains.dossiers().racine.join("comparaison.json") }
/// Les mots qui comptent : cinq lettres ou plus.
fn mots(t: &str) -> HashSet<String> { simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| m.chars().count() >= 5).map(str::to_string).collect() }
/// (« oui », « non » ou « pas_sur » ; d'où on le sait)
pub fn son_compris(m: &Mesure, whisper: Option<&str>) -> (&'static str, &'static str) {
    let rendus = mots(&m.paroles);
    if let Some(w) = whisper {
        let w = mots(w);
        // Presque rien n'est dit : personne ne peut le prouver.
        if w.len() < 6 { return ("pas_sur", "whisper"); }
        let part = w.iter().filter(|x| rendus.contains(*x)).count() * 100 / w.len();
        return (match part { 40.. => "oui", 15..=39 => "pas_sur", _ => "non" }, "whisper");
    }
    (match m.son.as_str() { "paroles" if rendus.len() >= 4 => "oui", "pas_entendu" => "non", _ => "pas_sur" }, "reponse")
}
fn cote(f: Fiche, m: Mesure, whisper: Option<&str>) -> Cote {
    let (son, preuve) = son_compris(&m, whisper);
    Cote { ms: m.ms, cout: m.cout, exact: m.exact, son: son.into(), preuve: preuve.into(), titre: f.titre, resume: f.resume, idees: f.idees.into_iter().take(6).collect(), doutes: f.doutes.len(), panne: String::new() }
}
fn rate(p: &str, cout: f64) -> Cote { Cote { panne: p.into(), cout, exact: cout == 0.0, ..Default::default() } }

impl Coeur {
    pub fn comparaison(&self) -> Comparaison { mains::lire_json(&fichier(self)).unwrap_or_default() }
    /// Un post après l'autre. Chaque ligne est gardée dès qu'elle est finie ; STOP garde ce qui est fait.
    pub async fn comparer(&self, l: Vec<Element>, avec_grok: bool, jeton: &Jeton, suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<Comparaison, Panne> {
        let l: Vec<Element> = l.into_iter().filter(|e| e.public && e.video && e.id.starts_with("x-")).take(POSTS).collect();
        if l.is_empty() { return Err(Panne::de("Choisis au moins un post public avec une vidéo.")); }
        let mut c = Comparaison { quand: Some(Local::now()), ..Default::default() };
        let (mut gemini, total) = (String::new(), l.len());
        for (n, e) in l.iter().enumerate() {
            let mut x = Ligne { id: e.id.clone(), lien: e.lien(), auteur: e.auteur.clone(), texte: e.texte.chars().take(300).collect(), duree: e.duree, ..Default::default() };
            suivi("Écoute sur ce PC", n, total);
            let entendu = self.entendre(e, jeton);
            if !jeton.vivant() { break; }
            suivi("Gemini", n, total);
            // Part gratuite finie : dit une fois, puis plus aucune demande.
            x.gemini = Some(if !gemini.is_empty() { rate(&gemini, 0.0) } else if e.fichiers.is_empty() { rate("La vidéo n'est pas encore sur ce PC.", 0.0) } else {
                match self.analyser_gemini(e, jeton).await {
                    Ok((f, m)) => cote(f, m, entendu.as_deref()),
                    Err(Echec::Plus(_)) => { gemini = "Ta part gratuite de Gemini est finie pour l'instant.".into(); rate(&gemini, 0.0) }
                    Err(Echec::Non(p)) => rate(&p.0, 0.0),
                }
            });
            if avec_grok && jeton.vivant() {
                suivi("Grok", n, total);
                let (r, cout) = self.analyser_grok(e, jeton).await;
                c.cout += cout;
                x.grok = Some(match r { Ok((f, m)) => cote(f, m, entendu.as_deref()), Err(p) => rate(&p.0, cout) });
            }
            c.lignes.push(x);
            mains::ecrire_json(&fichier(self), &c).map_err(|e| Panne(e.0))?;
            if !jeton.vivant() { break; }
        }
        if c.lignes.is_empty() { return Err(Panne::de(ARRETE)); }
        Ok(c)
    }
    /// Le prix le plus haut, annoncé avant de lancer.
    pub fn comparer_au_plus(&self, n: usize) -> f64 { xai::Compte::lire(&self.mains).au_plus() * n.min(POSTS) as f64 }
    /// Ce que Whisper entend dans la vidéo prise. Rien s'il n'est pas installé.
    fn entendre(&self, e: &Element, jeton: &Jeton) -> Option<String> {
        let (o, f) = (self.oreille.get()?, e.fichiers.iter().find(|f| f.starts_with("x-medias/") && f.ends_with(".mp4") && !f.contains(".."))?);
        let f = self.mains.dossiers().racine.join(f);
        tokio::task::block_in_place(|| o(&f, jeton, &|_, _| {})).ok()
    }
}

#[cfg(test)]
mod tests {
    use super::super::public::tests::{coeur, post};
    use super::*;
    #[test]
    fn le_code_juge_si_le_son_est_compris() {
        let dit = "Bonjour, aujourd'hui nous plantons des tomates anciennes derrière la serre avec beaucoup de compost";
        let m = |son: &str, p: &str| Mesure { son: son.into(), paroles: p.into(), ..Default::default() };
        assert_eq!(son_compris(&m("paroles", dit), Some(dit)), ("oui", "whisper"));
        assert_eq!(son_compris(&m("paroles", "Une vidéo montrant quelqu'un dehors près d'un bâtiment transparent"), Some(dit)), ("non", "whisper"), "l'IA peut se vanter : les mots tranchent");
        assert_eq!(son_compris(&m("paroles", dit), Some("Oh !")), ("pas_sur", "whisper"));
        assert_eq!(son_compris(&m("paroles", dit), None), ("oui", "reponse"));
        assert_eq!((son_compris(&m("pas_entendu", ""), None).0, son_compris(&m("musique", ""), None).0), ("non", "pas_sur"));
    }
    #[tokio::test(flavor = "multi_thread")]
    async fn compare_seulement_des_posts_publics_avec_video() {
        let (_d, c) = coeur();
        let j = c.mains.arret.jeton();
        assert!(c.comparer(vec![Element { public: false, ..post("1") }, Element { video: false, ..post("2") }], true, &j, &|_, _, _| {}).await.is_err());
        // Rien sur le PC, Grok éteint : chaque côté dit pourquoi, rien n'est dépensé.
        let r = c.comparer((0..14).map(|n| Element { fichiers: vec![], ..post(&n.to_string()) }).collect(), true, &j, &|_, _, _| {}).await.unwrap();
        assert_eq!((r.lignes.len(), r.cout), (POSTS, 0.0));
        assert!(r.lignes[0].gemini.as_ref().unwrap().panne.contains("pas encore") && r.lignes[0].grok.as_ref().unwrap().panne.contains("éteinte"));
        assert_eq!(c.comparaison(), r);
    }
}
