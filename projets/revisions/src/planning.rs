//! Le planning : du code seul, sans IA. Au moins 2 séances avant chaque contrôle, puis la répétition espacée.

use chrono::{Datelike, Days, NaiveDate};
use serde::{Deserialize, Serialize};

pub const SEANCE: u32 = 60;
/// Jours à attendre avant de revoir une notion, selon le nombre de réussites de suite.
const ECARTS: [u64; 6] = [1, 3, 7, 14, 30, 60];

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Niveau { PasAcquis, ARevoir, Acquis }
impl Niveau {
    pub fn de(part: f32) -> Self { if part >= 0.8 { Niveau::Acquis } else if part >= 0.5 { Niveau::ARevoir } else { Niveau::PasAcquis } }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Notion {
    pub nom: String,
    /// Absent : jamais travaillée.
    pub niveau: Option<Niveau>,
    pub boite: usize,
    pub prochaine: Option<NaiveDate>,
}
impl Notion {
    pub fn neuve(nom: &str) -> Self { Notion { nom: nom.into(), niveau: None, boite: 0, prochaine: None } }
    pub fn noter(&mut self, n: Niveau, jour: NaiveDate) {
        self.niveau = Some(n);
        let attente = match n {
            Niveau::Acquis => { let e = ECARTS[self.boite.min(ECARTS.len() - 1)]; self.boite = (self.boite + 1).min(ECARTS.len() - 1); e }
            Niveau::ARevoir => 2,
            Niveau::PasAcquis => { self.boite = 0; 1 }
        };
        self.prochaine = Some(jour + Days::new(attente));
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Chapitre {
    /// La note, dans le coffre : c'est aussi son identifiant.
    pub chemin: String,
    pub matiere: String,
    pub titre: String,
    pub notions: Vec<Notion>,
}
impl Chapitre {
    /// De 0 à 1. Absent : jamais travaillé.
    pub fn maitrise(&self) -> Option<f32> {
        if self.notions.iter().all(|n| n.niveau.is_none()) { return None; }
        Some(self.notions.iter().map(|n| match n.niveau { Some(Niveau::Acquis) => 1.0, Some(Niveau::ARevoir) => 0.5, _ => 0.0 }).sum::<f32>() / self.notions.len() as f32)
    }
    fn a_revoir_le(&self) -> Option<NaiveDate> { self.notions.iter().filter_map(|n| n.prochaine).min() }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Controle {
    pub id: u64,
    pub matiere: String,
    pub titre: String,
    pub jour: NaiveDate,
    /// Les notes des chapitres au programme.
    pub chapitres: Vec<String>,
    /// Trouvé dans Pronote.
    #[serde(default)]
    pub pronote: bool,
    /// Chapitres supposés par JARVIS, pas encore confirmés par Kayd.
    #[serde(default)]
    pub devine: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Etat { Prevue, Faite, PasFaite }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Seance {
    pub id: u64,
    pub jour: NaiveDate,
    pub chapitre: String,
    pub controle: Option<u64>,
    /// Déplacée par Kayd : le planning n'y touche plus.
    pub fixe: bool,
    /// Son contenu est prêt : le jour même, elle ne bouge plus.
    #[serde(default)]
    pub ouverte: bool,
    pub etat: Etat,
    /// Sur 20.
    pub note: Option<f32>,
    /// De 0 à 1.
    pub confiance: Option<f32>,
}

/// Refait le planning. Ce qui est passé, fait ou déplacé par Kayd ne bouge pas. Rend aussi les contrôles qui auront moins de 2 séances.
pub fn planifier(jour: NaiveDate, minutes: &[u32; 7], horizon: u64, controles: &[Controle], chapitres: &[Chapitre], avant: &[Seance]) -> (Vec<Seance>, Vec<u64>) {
    let existe = |c: &str| chapitres.iter().any(|x| x.chemin == c);
    // Une séance prévue hier et jamais faite est « pas faite » : elle sera replacée.
    let mut l: Vec<Seance> = avant.iter().filter(|s| s.etat != Etat::Prevue || s.jour < jour || ((s.fixe || s.ouverte && s.jour == jour) && existe(&s.chapitre))).cloned()
        .map(|mut s| { if s.etat == Etat::Prevue && s.jour < jour { s.etat = Etat::PasFaite; } s }).collect();
    let mut id = avant.iter().map(|s| s.id).max().unwrap_or(0);
    let place = |l: &[Seance], j: NaiveDate| (minutes[j.weekday().num_days_from_monday() as usize] / SEANCE) as usize > l.iter().filter(|s| s.jour == j && s.etat != Etat::PasFaite).count();
    let meme_jour = |l: &[Seance], j: NaiveDate, c: &str| l.iter().any(|s| s.jour == j && s.chapitre == c && s.etat != Etat::PasFaite);
    let mut ajouter = |l: &mut Vec<Seance>, jour, chapitre: &str, controle| { id += 1; l.push(Seance { id, jour, chapitre: chapitre.into(), controle, fixe: false, ouverte: false, etat: Etat::Prevue, note: None, confiance: None }); };

    let mut prochains: Vec<&Controle> = controles.iter().filter(|c| c.jour > jour && c.chapitres.iter().any(|x| existe(x))).collect();
    prochains.sort_by_key(|c| (c.jour, c.id));
    // Deux tours : d'abord 2 séances pour CHAQUE contrôle, ensuite 2 par chapitre s'il reste de la place.
    for complet in [false, true] {
        for c in &prochains {
            let siens: Vec<&String> = c.chapitres.iter().filter(|x| existe(x)).collect();
            let debut = c.jour - Days::new(21);
            for k in 0..if complet { siens.len() * 2 } else { 2 } {
                let ch = siens[k % siens.len()];
                let deja = l.iter().filter(|s| s.etat != Etat::PasFaite && s.jour >= debut && s.jour < c.jour && s.chapitre == *ch).count();
                if deja > k / siens.len() { continue; }
                // La veille pour la dernière, quelques jours plus tôt pour les autres : on retient mieux.
                let ideal = c.jour - Days::new(if deja == 0 { 4 } else { 1 });
                let mut jours: Vec<NaiveDate> = jour.iter_days().take_while(|j| *j < c.jour).filter(|j| place(&l, *j) && !meme_jour(&l, *j, ch)).collect();
                jours.sort_by_key(|j| ((*j - ideal).num_days().abs(), *j));
                if let Some(j) = jours.first() { ajouter(&mut l, *j, ch, Some(c.id)); }
            }
        }
    }
    // Répétition espacée : ce qui doit être revu, les moins maîtrisés d'abord, une séance par jour au plus.
    let mut dus: Vec<&Chapitre> = chapitres.iter().filter(|c| c.a_revoir_le().is_some()).collect();
    dus.sort_by(|a, b| a.maitrise().unwrap_or(0.0).total_cmp(&b.maitrise().unwrap_or(0.0)).then(a.chemin.cmp(&b.chemin)));
    for c in dus {
        let quand = c.a_revoir_le().unwrap_or(jour).max(jour);
        if l.iter().any(|s| s.chapitre == c.chemin && s.etat == Etat::Prevue) { continue; }
        let j = quand.iter_days().take_while(|j| *j < jour + Days::new(horizon)).find(|j| place(&l, *j) && !l.iter().any(|s| s.jour == *j && s.controle.is_none() && s.etat == Etat::Prevue));
        if let Some(j) = j { ajouter(&mut l, j, &c.chemin, None); }
    }
    let courts = prochains.iter().filter(|c| l.iter().filter(|s| s.etat != Etat::PasFaite && s.jour < c.jour && s.jour >= c.jour - Days::new(21) && c.chapitres.contains(&s.chapitre)).count() < 2).map(|c| c.id).collect();
    // Une séance qui existait garde son numéro, même déplacée : son contenu et sa place dans l'agenda la suivent.
    let dernier = avant.iter().map(|s| s.id).max().unwrap_or(0);
    let mut anciennes: Vec<&Seance> = avant.iter().filter(|s| s.etat == Etat::Prevue && !l.iter().any(|x| x.id == s.id)).collect();
    for meme_jour in [true, false] {
        for s in l.iter_mut().filter(|s| s.id > dernier) {
            let i = anciennes.iter().enumerate().filter(|(_, a)| a.chapitre == s.chapitre && (a.jour == s.jour || !meme_jour)).min_by_key(|(_, a)| (a.controle != s.controle, (a.jour - s.jour).num_days().abs())).map(|x| x.0);
            if let Some(i) = i { let a = anciennes.remove(i); (s.id, s.ouverte) = (a.id, a.ouverte); }
        }
    }
    l.sort_by_key(|s| (s.jour, s.id));
    (l, courts)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn j(n: u64) -> NaiveDate { NaiveDate::from_ymd_opt(2027, 1, 4).unwrap() + Days::new(n) } // un lundi
    fn ch(n: &str) -> Chapitre { Chapitre { chemin: n.into(), matiere: "Poterie".into(), titre: n.into(), notions: vec![Notion::neuve("a"), Notion::neuve("b")] } }
    fn ctl(id: u64, jour: NaiveDate, c: &[&str]) -> Controle { Controle { id, matiere: "Poterie".into(), titre: String::new(), jour, chapitres: c.iter().map(|x| x.to_string()).collect(), pronote: false, devine: false } }
    const SEMAINE: [u32; 7] = [60, 60, 60, 60, 60, 180, 180];

    #[test]
    fn deux_seances_avant_chaque_controle() {
        let c = [ch("A"), ch("B"), ch("C")];
        let k = [ctl(1, j(5), &["A"]), ctl(2, j(5), &["B"]), ctl(3, j(12), &["A", "C"])];
        let (l, courts) = planifier(j(0), &SEMAINE, 21, &k, &c, &[]);
        assert!(courts.is_empty(), "{l:#?}");
        for k in &k { assert!(l.iter().filter(|s| s.jour < k.jour && k.chapitres.contains(&s.chapitre)).count() >= 2); }
        for d in 0..21 { let n = l.iter().filter(|s| s.jour == j(d)).count(); assert!(n <= if d % 7 >= 5 { 3 } else { 1 }, "jour {d} : {n}"); }
        assert!(l.iter().any(|s| s.jour == j(4)), "une séance la veille");
        assert_eq!(planifier(j(0), &SEMAINE, 21, &k, &c, &l).0, l, "stable, avec les mêmes numéros");
        // Un contrôle avancé : les séances bougent, pas leurs numéros. Une séance ouverte ne bouge pas le jour même.
        let (l2, _) = planifier(j(0), &SEMAINE, 21, &[ctl(1, j(3), &["A"]), k[1].clone(), k[2].clone()], &c, &l);
        assert!(l2.iter().all(|s| s.id <= l.iter().map(|x| x.id).max().unwrap()) && l2 != l);
        let mut l3 = l.clone(); l3[0].ouverte = true; let jour = l3[0].jour;
        assert_eq!(planifier(jour, &SEMAINE, 21, &[], &c, &l3).0.iter().filter(|s| s.id == l3[0].id && s.jour == jour).count(), 1);
    }
    #[test]
    fn pas_assez_de_place_se_dit() {
        let (l, courts) = planifier(j(0), &SEMAINE, 21, &[ctl(7, j(1), &["A"])], &[ch("A")], &[]);
        assert_eq!((l.len(), courts), (1, vec![7]));
        assert_eq!(planifier(j(0), &[0; 7], 21, &[ctl(7, j(9), &["A"])], &[ch("A")], &[]).1, [7]);
    }
    #[test]
    fn mes_deplacements_priment() {
        let c = [ch("A")];
        let k = [ctl(1, j(10), &["A"])];
        let (mut l, _) = planifier(j(0), &SEMAINE, 21, &k, &c, &[]);
        let id = l[0].id;
        l[0].jour = j(2); l[0].fixe = true;
        let (l2, _) = planifier(j(1), &SEMAINE, 21, &k, &c, &l);
        assert_eq!(l2.iter().find(|s| s.id == id).unwrap().jour, j(2));
        assert_eq!(l2.iter().filter(|s| s.etat == Etat::Prevue).count(), 2);
        // Manquée : elle est marquée, et une autre la remplace.
        let (l3, courts) = planifier(j(3), &SEMAINE, 21, &k, &c, &l2);
        assert_eq!((l3.iter().find(|s| s.id == id).unwrap().etat, courts.len()), (Etat::PasFaite, 0));
        assert_eq!(l3.iter().filter(|s| s.etat == Etat::Prevue).count(), 2);
    }
    #[test]
    fn repetition_espacee() {
        let mut c = ch("A");
        for (d, attendu) in [(0, 1), (1, 4), (4, 11)] { c.notions[0].noter(Niveau::Acquis, j(d)); assert_eq!(c.notions[0].prochaine, Some(j(attendu))); }
        c.notions[0].noter(Niveau::PasAcquis, j(11));
        assert_eq!((c.notions[0].prochaine, c.notions[0].boite, c.maitrise()), (Some(j(12)), 0, Some(0.0)));
        let (l, _) = planifier(j(11), &SEMAINE, 21, &[], &[c], &[]);
        assert_eq!(l.iter().map(|s| s.jour).collect::<Vec<_>>(), [j(12)]);
    }
}
