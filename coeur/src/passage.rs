//! De la 0.2 à la 0.3 : ce qui change dans les données de Kayd, après la sauvegarde (voir `mains::passage`).

use mains::Refus;
use std::path::Path;

/// Un fichier illisible n'est jamais touché : il est gardé tel quel, et la conversion continue avec le reste.
pub fn vers_0_3(racine: &Path) -> Result<Vec<String>, Refus> {
    let mut dit = Vec::new();
    let f = racine.join("modeles.json");
    if let Some(mut c) = mains::lire_json::<crate::modeles::Carte>(&f) {
        let n = crate::vitesse::alleger(&mut c);
        if n > 0 {
            mains::ecrire_json(&f, &c)?;
            dit.push("Tes modèles sont réglés pour répondre vite : leur mémoire tient sur ta carte, et ils ne réfléchissent plus en silence. Tu peux le changer dans « Modèles ».".into());
        }
    }
    Ok(dit)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn la_0_2_garde_tout_et_devient_rapide() {
        let d = tempfile::tempdir().unwrap();
        std::fs::write(d.path().join("modeles.json"), r#"{"miens":[{"cle":"ollama:essai:12b","octets":8,"vision":true,"reglages":{"contexte":131072,"reflexion":"auto","temperature":0.7},"essai":null}],"serveurs":[],"roles":{"conversation":"ollama:essai:12b","images":"","recherche":"","nuit":"","relecture":""},"regles":[],"examen":{"questions":[],"resultats":[]}}"#).unwrap();
        std::fs::write(d.path().join("entreprise.json"), r#"{"agents":[{"nom":"À moi"}]}"#).unwrap();
        let r = mains::passage::passer(d.path(), "0.3.0", vers_0_3).unwrap().unwrap();
        assert!(r.contains("répondre vite"), "{r}");
        let c: crate::modeles::Carte = mains::lire_json(&d.path().join("modeles.json")).unwrap();
        assert_eq!((c.roles.conversation.as_str(), c.miens[0].reglages.contexte, c.miens[0].reglages.temperature), ("ollama:essai:12b", 0, 0.7));
        assert!(std::fs::read_to_string(d.path().join("entreprise.json")).unwrap().contains("À moi"));
    }
}
