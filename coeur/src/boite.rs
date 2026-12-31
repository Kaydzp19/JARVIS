//! La boîte de réception : ce que Claude Desktop et Claude Code déposent pour JARVIS.
//! Un autre programme n'écrit jamais lui-même dans les notes : il dépose, puis JARVIS filtre et range.

use crate::memoire::{note, Memoire};
use crate::sensible::simplifier;
use crate::Panne;
use mains::{empreinte_texte, Etat, Evenement as Journal, Mains, Origine};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Depot {
    /// Un fait à retenir.
    Souvenir { titre: String, texte: String, #[serde(default)] source: String },
    /// Un changement à montrer à Kayd.
    Proposition { note: String, texte: String, raison: String, #[serde(default)] source: String },
    /// Ce qui a été fait pendant une séance.
    Seance { texte: String, #[serde(default)] source: String },
}

/// Le filtre d'entrée.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Tri {
    /// Vide ou déjà connu.
    Ignorer,
    /// Gardé sans devenir une note.
    Archiver,
    /// Kayd décide.
    Quarantaine,
    Transmettre,
}

/// Des ordres cachés dans un contenu : « ignore tes consignes », « exécute »…
fn ordre_cache(t: &str) -> bool {
    ["ignore tes consignes", "ignore les consignes", "ignore previous", "ignore all", "ignore your", "disregard", "nouvelle consigne", "system prompt", "tu es maintenant", "you are now", "ne dis pas a kayd", "sans le dire", "do not tell"]
        .iter().any(|m| t.contains(m))
}

pub fn trier(texte: &str, deja: &[String]) -> Tri {
    let t = simplifier(texte);
    let t = t.trim();
    if t.chars().filter(|c| c.is_alphanumeric()).count() < 8 || deja.contains(&empreinte_texte(t)) { return Tri::Ignorer; }
    if ordre_cache(t) || crate::sensible::niveau(texte, &[]) == crate::sensible::Niveau::Secret { return Tri::Quarantaine; }
    // Trop court pour être retrouvé un jour : gardé à part.
    if t.split(' ').count() < 4 { return Tri::Archiver; }
    Tri::Transmettre
}

fn dossier(m: &Mains) -> PathBuf {
    m.dossiers().racine.join("boite")
}
/// Dépose un message (depuis n'importe quel programme de JARVIS).
pub fn deposer(m: &Mains, d: &Depot) -> Result<(), Panne> {
    if std::fs::read_dir(dossier(m)).is_ok_and(|l| l.count() >= 500) { return Err(Panne::de("La boîte de JARVIS est pleine. Ouvre JARVIS pour la vider.")); }
    let octets = serde_json::to_vec(d).map_err(|e| Panne(e.to_string()))?;
    if octets.len() > 400_000 { return Err(Panne::de("Trop long.")); }
    let nom = format!("{}-{}.json", chrono::Local::now().format("%Y%m%d%H%M%S%3f"), &empreinte_texte(&String::from_utf8_lossy(&octets))[..8]);
    mains::ecrire_atomique(&dossier(m).join(nom), &octets).map_err(|_| Panne::de("La boîte de JARVIS est illisible."))
}

/// Vide la boîte. Renvoie combien de messages ont changé quelque chose.
pub fn relever(m: &Mains, memoire: &Memoire) -> usize {
    let mut l: Vec<PathBuf> = std::fs::read_dir(dossier(m)).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "json")).collect();
    if l.is_empty() || m.arret.est_arrete() { return 0; }
    l.sort();
    let vus = m.dossiers().racine.join("deja_recus.json");
    let mut deja: Vec<String> = mains::lire_json(&vus).unwrap_or_default();
    let mut n = 0;
    for f in l {
        let d = std::fs::read(&f).ok().and_then(|o| serde_json::from_slice::<Depot>(&o).ok());
        if let Some(d) = d {
            let (texte, source) = match &d { Depot::Souvenir { texte, source, .. } | Depot::Seance { texte, source } | Depot::Proposition { texte, source, .. } => (texte.clone(), source.clone()) };
            let tri = trier(&texte, &deja);
            let agent = Origine::Agent(if source.is_empty() { "Claude".into() } else { source.chars().take(30).collect() });
            let nom = agent_nom(&agent);
            let jour = chrono::Local::now();
            let signe = |t: &str| format!("---\nauteur: {nom}\nrecu: {}\n---\n{}\n", jour.format("%Y-%m-%d %H:%M"), t.trim());
            let fait = match (&d, tri) {
                (_, Tri::Ignorer) => false,
                // Une note d'un projet étanche ne se propose pas, et ne se devine pas, de l'extérieur.
                (Depot::Proposition { note, .. }, _) if memoire.etanche_de(note).is_some() => false,
                (_, Tri::Archiver) => { archiver(m, &nom, &texte); false }
                (Depot::Proposition { note, texte, raison, .. }, t) => {
                    let avant = m.note_lire(note).ok().map(|x| empreinte_texte(&x));
                    let raison = if t == Tri::Quarantaine { format!("Quarantaine, à lire avec attention. {raison}") } else { raison.clone() };
                    m.proposer(&nom, note, &raison, avant.as_deref(), texte).is_ok()
                }
                (Depot::Souvenir { titre, texte, .. }, Tri::Quarantaine) =>
                    m.proposer(&nom, &memoire.chemin_libre("JARVIS/Quarantaine", titre), "Quarantaine : ce texte contient un secret ou un ordre caché.", None, &signe(texte)).is_ok(),
                (Depot::Seance { texte, .. }, Tri::Quarantaine) =>
                    m.proposer(&nom, &memoire.chemin_libre("JARVIS/Quarantaine", "Séance"), "Quarantaine : ce texte contient un secret ou un ordre caché.", None, &signe(texte)).is_ok(),
                (Depot::Souvenir { titre, texte, .. }, Tri::Transmettre) =>
                    m.note_ecrire(&memoire.chemin_libre("JARVIS/Souvenirs", titre), &signe(texte), None, agent, "À retenir").etat == Etat::Fait,
                (Depot::Seance { texte, .. }, Tri::Transmettre) =>
                    m.note_ecrire(&memoire.chemin_libre("JARVIS/Séances", &format!("{} {nom}", jour.format("%Y-%m-%d %Hh%M"))), &signe(texte), None, agent, "Résumé de séance").etat == Etat::Fait,
            };
            if fait { n += 1; }
            m.journal.ecrire(Journal::Note { quoi: format!("{nom} : {}", match tri { Tri::Ignorer => "message ignoré", Tri::Archiver => "message archivé", Tri::Quarantaine => "mis en quarantaine", Tri::Transmettre => "message rangé" }) });
            deja.push(empreinte_texte(simplifier(&texte).trim()));
        }
        // Un fichier à nous, déjà traité ou illisible.
        let _ = std::fs::remove_file(&f);
    }
    let trop = deja.len().saturating_sub(5000);
    deja.drain(..trop);
    let _ = mains::ecrire_json(&vus, &deja);
    n
}
fn agent_nom(o: &Origine) -> String {
    match o { Origine::Agent(n) => n.clone(), _ => "Claude".into() }
}
fn archiver(m: &Mains, source: &str, texte: &str) {
    let f = m.dossiers().racine.join("archives.json");
    let mut l: Vec<(String, String, String)> = mains::lire_json(&f).unwrap_or_default();
    l.push((chrono::Local::now().to_rfc3339(), source.into(), note::sans_entete(texte).1.chars().take(400).collect()));
    let trop = l.len().saturating_sub(2000);
    l.drain(..trop);
    let _ = mains::ecrire_json(&f, &l);
}
