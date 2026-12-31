//! « Diagnostic vitesse » : une vraie question, mesurée, puis ce qui ralentit et le réglage qui corrige.

use crate::modeles::est_local;
use crate::ollama::{Effort, Partage, Question, Reflexion, Reglage, Reponse, CONTEXTE};
use crate::{Coeur, Panne};
use mains::Jeton;
use serde::Serialize;
use serde_json::json;
use std::time::Instant;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Bilan {
    pub cle: String,
    /// En millisecondes.
    pub charge: u64, pub lecture: u64, pub reflexion: u64, pub premier_mot: u64, pub total: u64,
    /// Jetons écrits par seconde.
    pub vitesse: f64,
    /// Part du modèle posée sur la carte graphique, en %. `None` : inconnue.
    pub carte: Option<u8>,
    pub contexte: u32,
    /// Réponse complète en 10 s au plus, premiers mots en 2 s, modèle déjà chargé.
    pub bon: bool,
    pub causes: Vec<String>,
    /// Les réglages qui corrigent, à appliquer d'un clic. `None` : rien à régler.
    pub correction: Option<Reglage>,
}

/// Ce qui ralentit, d'après les mesures seulement.
fn causes(r: &Reponse, reglage: Reglage, carte: Option<u8>, contexte: u32, total: u64, part: Partage) -> (Vec<String>, Option<Reglage>) {
    let (mut l, mut c) = (Vec::new(), reglage);
    if matches!(part, Partage::Part { .. }) { l.push("Le profil Mixte ne donne qu'une partie de la carte et du processeur à l'IA. Repasse en « Automatique » quand tu ne joues plus.".into()); }
    else if carte.is_some_and(|c| c < 99) {
        let p = 100 - carte.unwrap_or(0);
        if contexte > CONTEXTE { l.push(format!("{p} % du modèle déborde sur le processeur, bien plus lent : sa mémoire de conversation est trop grande pour ta carte.")); c.contexte = 0; }
        else { l.push(format!("{p} % du modèle déborde sur le processeur, bien plus lent. Ferme ce qui se sert de la carte (jeu, vidéo), ou prends un modèle plus petit.")); }
    } else if contexte > 32_768 { l.push("Sa mémoire de conversation est très grande : elle prend de la place sur la carte pour rien.".into()); c.contexte = 0; }
    if r.reflexion_ms > 1000 {
        l.push(format!("Il réfléchit {:.0} s avant d'écrire.{}", r.reflexion_ms as f64 / 1000.0, if reglage.reflexion == Reflexion::Non { " Ce modèle ne sait pas s'en passer : choisis-en un autre pour la conversation." } else { "" }));
        c.reflexion = Reflexion::Non;
    } else if reglage.reflexion != Reflexion::Non { l.push("Sa réflexion est allumée : sur une question plus dure, il peut se taire longtemps.".into()); c.reflexion = Reflexion::Non; }
    if r.charge_ms > 3000 { l.push(format!("Il a fallu {:.0} s pour le charger. Ça n'arrive qu'à la première question : JARVIS le garde ensuite.", r.charge_ms as f64 / 1000.0)); }
    if l.is_empty() && total > 10_000 { l.push("Ce modèle est trop lourd pour ce PC : un modèle plus petit répondra plus vite.".into()); }
    (l, (c != reglage).then_some(c))
}

impl Coeur {
    pub async fn vitesse(&self, cle: &str, jeton: &Jeton) -> Result<Bilan, Panne> {
        if !est_local(cle) { return Err(Panne::de("Ce diagnostic sert aux modèles de ton PC.")); }
        let reglage = self.modeles.mien(cle).ok_or(Panne::de("Ce modèle n'est pas dans tes modèles."))?.reglages.sain();
        let modele = self.appel_local(cle).await?;
        // Les vraies conditions : la même consigne, les mêmes réglages qu'une conversation.
        let m = [json!({ "role": "system", "content": crate::conversation::consigne_locale("", &self.consigne_orchestre("", "")) }), json!({ "role": "user", "content": "Explique en cinq phrases pourquoi il y a des marées." })];
        let debut = Instant::now();
        let r = self.ollama.discuter_avec(Question { modele: &modele, messages: &m, outils: &[], contexte: CONTEXTE, temperature: 0.3, format: None }, Some(Effort::Normal), jeton, |_| {}).await?;
        let total = debut.elapsed().as_millis() as u64;
        let ici = self.ollama.charge(&modele).await;
        let carte = ici.filter(|c| c.0 > 0).map(|c| (c.1.min(c.0) as f64 * 100.0 / c.0 as f64).round() as u8);
        let contexte = ici.map(|c| c.2).filter(|n| *n > 0).unwrap_or(self.ollama.contexte(&modele).await);
        let (causes, correction) = causes(&r, reglage, carte, contexte, total, self.ollama.partage());
        let sans_charge = |ms: u64| ms.saturating_sub(r.charge_ms);
        self.mains.journal.ecrire(mains::Evenement::Note { quoi: "diagnostic de vitesse".into() });
        Ok(Bilan { cle: cle.into(), charge: r.charge_ms, lecture: r.lecture_ms, reflexion: r.reflexion_ms, premier_mot: r.premier_mot_ms, total, vitesse: r.vitesse, carte, contexte, bon: sans_charge(total) <= 10_000 && sans_charge(r.premier_mot_ms) <= 2_000, causes, correction })
    }
}

/// Les réglages de la 0.2 qui rendaient JARVIS lent : ramenés à ce qui tient sur la carte, sans réflexion. Rend ce qui a changé.
pub fn alleger(c: &mut crate::modeles::Carte) -> usize {
    let mut n = 0;
    for m in c.miens.iter_mut().filter(|m| est_local(&m.cle)) {
        let r = Reglage { contexte: 0, reflexion: if m.reglages.reflexion == Reflexion::Auto { Reflexion::Non } else { m.reglages.reflexion }, ..m.reglages };
        if r != m.reglages { m.reglages = r; n += 1; }
    }
    n
}

#[cfg(test)]
mod tests {
    use super::*;
    const R: Reglage = Reglage { contexte: 131_072, reflexion: Reflexion::Auto, temperature: 0.3 };
    #[test]
    fn le_cas_de_la_0_2() {
        // Contexte « très long », réflexion « il décide » : la moitié du modèle sur le processeur, deux minutes de réflexion.
        let (l, c) = causes(&Reponse { reflexion_ms: 120_000, ..Default::default() }, R, Some(60), 131_072, 148_000, Partage::Tout);
        assert_eq!((l.len(), c), (2, Some(Reglage { contexte: 0, reflexion: Reflexion::Non, temperature: 0.3 })));
        let bon = Reglage { contexte: 0, reflexion: Reflexion::Non, temperature: 0.3 };
        assert_eq!(causes(&Reponse::default(), bon, Some(100), 8192, 4000, Partage::Tout), (vec![], None));
        assert!(causes(&Reponse::default(), bon, Some(70), 8192, 30_000, Partage::Tout).0[0].contains("plus petit"));
    }
    #[test]
    fn les_anciens_reglages_s_allegent() {
        let m = |cle: &str, reglages| crate::modeles::Mien { cle: cle.into(), reglages, ..Default::default() };
        let mut c = crate::modeles::Carte { miens: vec![m("ollama:a", R), m("claude:opus", R), m("ollama:b", Reglage { contexte: 0, reflexion: Reflexion::Faible, temperature: 1.0 })], ..Default::default() };
        assert_eq!(alleger(&mut c), 1);
        assert_eq!((c.miens[0].reglages.contexte, c.miens[1].reglages, c.miens[2].reglages.reflexion), (0, R, Reflexion::Faible));
    }
}
