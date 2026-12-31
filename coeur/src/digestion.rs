//! Association et consolidation : deux des sept étapes de la digestion. Par le code seul, sans IA.
//! 1 porte d'entrée (`boite`, `conversations`) · 2 atomisation (`conversations::digerer`, `documents`) · 3 association et 4 consolidation (ici)
//! · 5 abstraction (`nuit::ecrire_contexte`) · 6 reconsolidation (`nuit::contradictions`) · 7 les notes arrivées après le tour du jour (`nuit::reflechir`).

use crate::memoire::{index::Fiche, note, projets::reliables, recherche, Memoire};
use crate::{labo, Coeur, Panne};
use mains::{Etat, Origine};

const LIENS: usize = 3;
const TITRE: &str = "# Liens trouvés";

/// Une note de projet peut citer une note libre ; une note libre ne cite pas un projet, sinon elle ferait un pont entre deux projets.
fn permis(de: Option<&str>, vers: Option<&str>) -> bool { reliables(de, vers) && (de.is_some() || vers.is_none()) }

fn avec_liens(texte: &str, noms: &[String]) -> Option<String> {
    let deja = note::liens(texte);
    let neufs: Vec<&String> = noms.iter().filter(|n| !deja.iter().any(|d| note::cle(d) == note::cle(n))).collect();
    if neufs.is_empty() || texte.contains(TITRE) { return None; }
    Some(format!("{}\n\n{TITRE}\n{}\n", texte.trim_end(), neufs.iter().map(|n| format!("- [[{n}]]")).collect::<Vec<_>>().join("\n")))
}

impl Coeur {
    /// Relie les notes nouvelles de JARVIS à leurs plus proches voisines. Une note de Kayd n'est jamais touchée,
    /// et deux projets ne se lient jamais. Deux notes déjà reliées et retrouvées proches : leur lien se renforce.
    pub(crate) fn associer(&self, modele: &str, vues: &[&Fiche], fiches: &[Fiche], ecartee: &dyn Fn(&str) -> bool) -> Result<Vec<String>, Panne> {
        if !self.actif(labo::LIENS) { return Ok(vec![]); }
        let (centres, relies) = (self.memoire.centres()?, self.memoire.relies()?);
        let mut changees = Vec::new();
        for f in vues.iter().filter(|f| !ecartee(&f.chemin)) {
            let (Some(x), Ok(t)) = (centres.get(&f.id), self.mains.note_lire(&f.chemin)) else { continue };
            let p = self.memoire.projet(&f.chemin);
            let mut l: Vec<(f32, &Fiche)> = fiches.iter().filter(|g| g.id != f.id && !ecartee(&g.chemin) && permis(p.as_deref(), self.memoire.projet(&g.chemin).as_deref()))
                .filter_map(|g| Some((recherche::ressemblance(x, centres.get(&g.id)?), g))).filter(|y| y.0 >= recherche::parentes(modele)).collect();
            l.sort_by(|a, b| b.0.total_cmp(&a.0));
            l.truncate(LIENS);
            for (_, g) in &l { if relies.contains(&(f.id.min(g.id), f.id.max(g.id))) { self.memoire.renforcer(&[f.chemin.clone(), g.chemin.clone()]); } }
            if self.mains.note_de_kayd(&f.chemin, &t) { continue; }
            let Some(neuf) = avec_liens(&t, &l.iter().map(|x| Memoire::nom_de(&x.1.chemin).to_string()).collect::<Vec<_>>()) else { continue };
            let r = self.mains.note_ecrire(&f.chemin, &neuf, Some(&mains::empreinte_texte(&t)), Origine::Agent("Archiviste".into()), "Liens trouvés");
            if r.etat == Etat::Fait { changees.push(f.chemin.clone()); }
        }
        Ok(changees)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn aucun_pont_entre_projets() { assert!(permis(Some("a"), None) && permis(Some("a"), Some("a")) && permis(None, None) && !permis(None, Some("a")) && !permis(Some("a"), Some("b"))); }
    #[test]
    fn jamais_deux_fois_le_meme_lien() {
        let n = |l: &[&str]| l.iter().map(|x| x.to_string()).collect::<Vec<_>>();
        let t = avec_liens("Voir [[Four]].", &n(&["Four", "Pain"])).unwrap();
        assert_eq!(t, "Voir [[Four]].\n\n# Liens trouvés\n- [[Pain]]\n");
        assert!(avec_liens(&t, &n(&["Levain"])).is_none(), "une seule fois par note");
        assert!(avec_liens("Voir [[Four]].", &n(&["Four"])).is_none() && avec_liens("a", &[]).is_none());
    }
    /// JARVIS_VECTEURS non demandé : `embeddinggemma:300m`. cargo test -p coeur --lib relie_ses_notes -- --ignored
    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "demande Ollama et un modèle d'embeddings"]
    async fn relie_ses_notes_et_pas_celles_de_kayd() {
        let modele = "embeddinggemma:300m";
        let d = tempfile::tempdir_in(std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).unwrap()).unwrap();
        let c = Coeur::ouvrir(std::sync::Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().join("donnees") })), crate::ollama::Ollama::default());
        std::fs::create_dir_all(d.path().join("Coffre/Voyage")).unwrap();
        c.mains.coffre_choisir(Some(d.path().join("Coffre"))).unwrap();
        let kayd = "Départ prévu le 4 juin, retour le 15. Tour de l'île par la route circulaire.";
        std::fs::write(d.path().join("Coffre/Voyage/Islande.md"), kayd).unwrap();
        let a = |n: &str, t: &str| assert_eq!(c.mains.note_ecrire(n, t, None, Origine::Agent("Archiviste".into()), "essai").etat, Etat::Fait);
        a("JARVIS/Budget Islande.md", "Billets d'avion : 380 € par personne. Location du van : 1 150 € pour onze jours.");
        a("JARVIS/Pain.md", "500 g de farine, 350 g d'eau, 10 g de sel. Cuisson 45 min à 240 °C.");
        a("Projets/Secret/Voyage en Islande.md", "Un voyage en Islande : billets d'avion, van, route circulaire.");
        let j = c.mains.arret.jeton();
        let indexer = || async { c.memoire.actualiser().unwrap(); c.memoire.vectoriser(&c.ollama, modele, 100, &j).await.unwrap(); c.memoire.fiches().unwrap() };
        let f = indexer().await;
        assert_eq!(c.associer(modele, &f.iter().collect::<Vec<_>>(), &f, &|_| false).unwrap(), ["JARVIS/Budget Islande.md", "Projets/Secret/Voyage en Islande.md"]);
        let lire = |n: &str| c.mains.note_lire(n).unwrap();
        assert!(lire("JARVIS/Budget Islande.md").ends_with("# Liens trouvés\n- [[Islande]]\n"));
        assert_eq!(lire("Voyage/Islande.md"), kayd);
        assert!(!lire("JARVIS/Pain.md").contains("[[") && !lire("JARVIS/Budget Islande.md").contains("Voyage en Islande"));
        // La nuit d'après : rien de neuf à écrire, le lien se renforce.
        let f = indexer().await;
        let avant = c.memoire.synapses.poids("JARVIS/Budget Islande.md", "Voyage/Islande.md");
        assert!(c.associer(modele, &f.iter().collect::<Vec<_>>(), &f, &|_| false).unwrap().is_empty());
        assert!(c.memoire.synapses.poids("JARVIS/Budget Islande.md", "Voyage/Islande.md") > avant);
    }
}
