//! Les fiches des notes de Kayd : faites quand le PC est au repos, refaites quand la note change. La note, elle, n'est jamais touchée.

use super::Fiche;
use crate::nuit::est_contexte;
use crate::memoire::note;
use crate::{briques, Coeur, Panne, ARRETE};
use mains::Jeton;
use std::collections::{BTreeMap, HashSet};
use std::path::PathBuf;

/// Plus courte, une note est déjà son propre résumé.
const COURTE: usize = 400;

pub fn id(chemin: &str) -> String { format!("note-{}", mains::empreinte_octets(chemin.as_bytes())) }
fn index(c: &Coeur) -> PathBuf { c.mains.dossiers().racine.join("analyse_notes.json") }
/// Quelle version de chaque note a sa fiche : chemin -> empreinte du contenu.
fn faites(c: &Coeur) -> BTreeMap<String, String> { mains::lire_json(&index(c)).unwrap_or_default() }

impl Coeur {
    /// Fait la fiche d'une note. `None` : elle est trop courte pour en avoir besoin.
    pub async fn ficher_note(&self, chemin: &str, jeton: &Jeton, suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<Option<Fiche>, Panne> {
        let t = self.mains.note_lire(chemin).map_err(|e| Panne(e.0))?;
        let corps = note::sans_entete(&t).1.trim();
        if corps.chars().count() < COURTE { return Ok(None); }
        let f = Fiche { id: id(chemin), genre: "note".into(), titre: crate::memoire::Memoire::nom_de(chemin).into(), source: chemin.into(), note: chemin.into(), ..Default::default() };
        let espace = self.memoire.etanche_de(chemin).unwrap_or_default();
        let f = crate::apprendre::dans(&espace, self.ficher_suivi(f, corps, jeton, suivi)).await?;
        super::garder(self, &f)?;
        Ok(Some(f))
    }

    /// Les notes neuves ou changées, `max` au plus. Rend combien de fiches ont été faites.
    pub async fn ficher_les_notes(&self, max: usize, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<usize, Panne> {
        if !self.briques.active(briques::DOCUMENTS) || !self.briques.active(briques::MEMOIRE) { return Ok(0); }
        self.memoire.actualiser()?;
        let notes = self.memoire.fiches()?;
        let mut vues = faites(self);
        // Une note effacée ou déplacée n'a plus de fiche à son ancien nom.
        let la: HashSet<&str> = notes.iter().map(|f| f.chemin.as_str()).collect();
        vues.retain(|c, _| la.contains(c.as_str()) || { if self.memoire.etanche_de(c).is_none() { super::effacer(self, &id(c)); } false });
        // Un document rangé a déjà la sienne, avec ses pages et ses minutes.
        let deja: HashSet<String> = super::liste(self, usize::MAX).into_iter().filter(|f| !f.id.starts_with("note-")).map(|f| f.note).chain(crate::documents::liste(self).into_iter().filter_map(|r| r.note)).collect();
        let a_faire: Vec<(String, String)> = notes.iter().filter(|f| !est_contexte(&f.chemin) && !f.chemin.starts_with("JARVIS/") && !deja.contains(&f.chemin))
            .filter_map(|f| { let e = self.memoire.empreinte(f.id)?; (vues.get(&f.chemin) != Some(&e)).then(|| (f.chemin.clone(), e)) }).take(max).collect();
        // Une note qui a changé de tiroir (Kayd l'a rangée ailleurs) emporte sa fiche.
        self.ranger_les_etanches();
        let mut n = 0;
        for (i, (chemin, e)) in a_faire.iter().enumerate() {
            if !continuer() { break; }
            suivi("Fiches des notes", i, a_faire.len());
            match self.ficher_note(chemin, jeton, &|_, _, _| {}).await {
                Ok(f) => { n += f.is_some() as usize; vues.insert(chemin.clone(), e.clone()); }
                Err(p) if p.0 == ARRETE => return Err(p),
                Err(p) if self.ollama.version().await.is_none() => return Err(p),
                Err(_) => {} // elle sera retentée la nuit prochaine
            }
            // Une à une : une nuit coupée ne recommence pas tout.
            mains::ecrire_json(&index(self), &vues).map_err(|e| Panne(e.0))?;
        }
        mains::ecrire_json(&index(self), &vues).map_err(|e| Panne(e.0))?;
        Ok(n)
    }
}
