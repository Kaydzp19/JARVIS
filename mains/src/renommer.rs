//! Renommer ou déplacer une note, une image ou un dossier du coffre : tous les liens qui y mènent suivent, en une seule action annulable.

use crate::action::{Etat, Origine, Resultat};
use crate::annuler::Inverse;
use crate::chemins::extension;
use crate::coffre::{cle_windows, empreinte_texte, ne_pas_toucher, verifier_dedans, Presence};
use crate::executer::renommer_sans_ecraser;
use crate::liens::{dossier, nom, suivre, Plan};
use crate::{rangement, Mains, Refus};
use serde::Serialize;
use std::collections::{BTreeMap, HashSet};
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
pub struct Deplace {
    #[serde(flatten)]
    pub resultat: Resultat,
    /// Combien d'autres notes ont été changées pour que leurs liens suivent.
    pub notes: usize,
    /// Chaque fichier déplacé : (avant, après).
    pub fichiers: Vec<(String, String)>,
}
type Textes = BTreeMap<String, (String, i64)>;
struct Bilan { textes: Textes, notes: usize, attendent: usize, protegees: usize }

impl Mains {
    /// Change des fichiers de nom ou de dossier. `l` : (chemin, nouveau chemin) dans le coffre. Rien n'est jamais écrasé.
    pub fn notes_deplacer(&self, l: &[(String, String)]) -> Deplace {
        self.deplacer_et_dire(l.to_vec(), false)
    }
    /// Change un dossier entier de nom ou de place, images comprises. S'il existe déjà là-bas, son contenu y est ajouté.
    pub fn dossier_deplacer(&self, de: &str, vers: &str) -> Deplace {
        let dans = |c: &str| c.get(..de.len()).is_some_and(|d| d == de) && c[de.len()..].starts_with('/');
        let l = match self.notes() {
            Ok(n) => n.iter().chain(self.pieces().iter()).filter(|f| dans(&f.chemin)).map(|f| (f.chemin.clone(), format!("{vers}{}", &f.chemin[de.len()..]))).collect(),
            Err(e) => return Deplace { resultat: Resultat { etat: Etat::Echec, message: e.0, annulable: None }, notes: 0, fichiers: Vec::new() },
        };
        self.deplacer_et_dire(l, true)
    }
    fn deplacer_et_dire(&self, l: Vec<(String, String)>, vider: bool) -> Deplace {
        let pl = |n: usize, un: &str, des: &str| if n > 1 { format!("{n} {des}") } else { format!("{n} {un}") };
        let r = self.deplacer_fichiers(&l, &Textes::new(), vider).map(|b| {
            let md = l.iter().filter(|x| extension(Path::new(&x.0)) == "md").count();
            let mut m = if l.len() == 1 && dossier(&l[0].0) == dossier(&l[0].1) { "Note renommée.".to_string() } else if md > 1 { format!("{md} notes déplacées.") } else { "C'est déplacé.".into() };
            if b.notes > 0 { m += &format!(" Liens mis à jour dans {}.", pl(b.notes, "note", "notes")); }
            if b.attendent > 0 { m += &format!(" {} encore dans iCloud : liens pas vérifiés.", pl(b.attendent, "note", "notes")); }
            if b.protegees > 0 { m += &format!(" {} « ne pas toucher » : liens laissés.", pl(b.protegees, "note", "notes")); }
            let titre = if l.len() == 1 { format!("Note déplacée : {} → {}", nom(&l[0].0), nom(&l[0].1)) } else { pl(l.len(), "fichier déplacé", "fichiers déplacés") };
            let n = self.registre.ajouter(titre, Inverse::Deplacement { fichiers: l.iter().rev().map(|(a, b)| (b.clone(), a.clone())).collect(), textes: b.textes, vider });
            (m, n, b.notes)
        });
        let (etat, message, annulable, notes) = match r { Ok((m, n, k)) => (Etat::Fait, m, Some(n), k), Err(e) => (Etat::Echec, e.0, None, 0) };
        self.noter_note("renommer une note", Origine::Kayd, etat, annulable);
        Deplace { resultat: Resultat { etat, message, annulable }, notes, fichiers: if etat == Etat::Fait { l } else { Vec::new() } }
    }
    pub(crate) fn defaire_deplacement(&self, fichiers: &[(String, String)], textes: &Textes, vider: bool) -> Result<(), Refus> {
        self.deplacer_fichiers(fichiers, textes, vider).map(|_| ())
    }

    /// `restes` : pour une annulation, les notes à remettre mot pour mot si personne n'y a touché (chemin d'aujourd'hui → empreinte, version).
    fn deplacer_fichiers(&self, l: &[(String, String)], restes: &Textes, vider: bool) -> Result<Bilan, Refus> {
        if l.is_empty() || l.len() > 20_000 { return Err(Refus::de("Rien à déplacer.")); }
        let _seul = self.coffre.ecriture.lock().unwrap_or_else(|p| p.into_inner());
        let notes = self.notes()?;
        let pieces = self.pieces();
        let vers: BTreeMap<&str, &str> = l.iter().map(|(a, b)| (a.as_str(), b.as_str())).collect();

        // 1. Tout vérifier avant de toucher à quoi que ce soit.
        let (mut arrivees, mut trajets) = (HashSet::new(), Vec::new());
        for (a, b) in l {
            if verifier_dedans(a)? != *a || verifier_dedans(b)? != *b { return Err(Refus::de("Chemin illisible.")); }
            if extension(Path::new(a)) != extension(Path::new(b)) { return Err(Refus::de("Un fichier garde son type.")); }
            let (p, q) = (self.chemin_dedans(a)?, self.chemin_dedans(b)?);
            if Self::en_attente_icloud(&p) { return Err(Refus::de(format!("« {} » est encore dans iCloud.", nom(a)))); }
            if !std::fs::symlink_metadata(&p)?.is_file() { return Err(Refus::de("Introuvable.")); }
            // Changer seulement les majuscules, c'est le même fichier.
            let meme = cle_windows(a) == cle_windows(b);
            if !arrivees.insert(cle_windows(b)) || (!meme && std::fs::symlink_metadata(&q).is_ok()) || Self::en_attente_icloud(&q) { return Err(Refus::de(format!("« {} » existe déjà là-bas : rien n'est écrasé.", nom(b)))); }
            trajets.push((p, q));
        }

        // 2. Les nouveaux textes, calculés en mémoire.
        let tous: Vec<&str> = notes.iter().chain(pieces.iter()).map(|f| f.chemin.as_str()).collect();
        let apres: Vec<String> = tous.iter().map(|c| vers.get(c).unwrap_or(c).to_string()).collect();
        let (pa, pb) = (Plan::de(tous.iter().copied()), Plan::de(apres.iter().map(String::as_str)));
        let mut bilan = Bilan { textes: Textes::new(), notes: 0, attendent: 0, protegees: 0 };
        let mut ecrire: Vec<(String, String, String)> = Vec::new(); // (chemin après, texte avant, texte après)
        for (i, f) in notes.iter().enumerate() {
            let bouge = vers.contains_key(f.chemin.as_str());
            if f.presence == Presence::PasTelecharge { bilan.attendent += 1; continue; }
            let t = match self.note_lire(&f.chemin) { Ok(t) => t, Err(e) if bouge => return Err(e), Err(_) => { bilan.attendent += 1; continue } };
            if bouge && restes.is_empty() && ne_pas_toucher(&t) { return Err(Refus::de("Une note marquée « ne pas toucher » reste à sa place.")); }
            let exacte = restes.get(&f.chemin).filter(|(e, _)| *e == empreinte_texte(&t)).and_then(|(_, v)| self.note_version(&f.chemin, *v).ok());
            let Some(n) = exacte.or_else(|| suivre(&t, dossier(&f.chemin), dossier(&apres[i]), &pa, &pb, &apres)).filter(|n| *n != t) else { continue };
            if ne_pas_toucher(&t) { bilan.protegees += 1; continue; }
            if !bouge { bilan.notes += 1; }
            ecrire.push((apres[i].clone(), t, n));
        }

        // 3. Déplacer, puis écrire. Au premier ennui, tout revient comme avant.
        let mut faits = 0;
        let mut ecrits: Vec<(&str, &str)> = Vec::new();
        let r = (|| -> Result<(), Refus> {
            for (p, q) in &trajets {
                if let Some(d) = q.parent() { std::fs::create_dir_all(d)?; }
                renommer_sans_ecraser(p, q)?;
                faits += 1;
            }
            for (a, b) in l {
                // Les versions gardées suivent la note.
                let (x, y) = (self.dossier_versions(a), self.dossier_versions(b));
                if x != y && x.is_dir() && !y.exists() { let _ = std::fs::rename(x, y); }
            }
            for (c, t, n) in &ecrire {
                // Obsidian ou iCloud a pu l'écrire entre-temps : on n'écrase pas, tout s'annule.
                if self.note_lire(c)? != *t { return Err(Refus::de(format!("« {} » vient de changer ailleurs. Réessaie.", nom(c)))); }
                let v = self.garder_version(c, t)?;
                rangement::ecrire_atomique(&self.chemin_dedans(c)?, n.as_bytes())?;
                ecrits.push((c, t));
                bilan.textes.insert(c.clone(), (empreinte_texte(n), v));
            }
            Ok(())
        })();
        if let Err(e) = r {
            for (c, t) in ecrits.iter().rev() { if let Ok(p) = self.chemin_dedans(c).and_then(|p| if self.note_lire(c).ok().as_deref() == ecrire.iter().find(|x| x.0 == *c).map(|x| x.2.as_str()) { Ok(p) } else { Err(Refus::de("")) }) { let _ = rangement::ecrire_atomique(&p, t.as_bytes()); } }
            for (a, b) in l { let (x, y) = (self.dossier_versions(a), self.dossier_versions(b)); if x != y && y.is_dir() && !x.exists() { let _ = std::fs::rename(y, x); } }
            for (p, q) in trajets[..faits].iter().rev() { let _ = renommer_sans_ecraser(q, p); }
            return Err(Refus::de(format!("Rien n'a été changé : {}", e.0)));
        }

        // 4. Ce que JARVIS sait de ces notes suit aussi : une note écrite par un agent le reste.
        self.garder_ecrites(|m| {
            let mut bouges = Vec::new();
            for (a, b) in l { if let Some(e) = m.remove(&cle_windows(a)) { bouges.push((cle_windows(b), e)); } }
            m.extend(bouges);
            for (c, t, n) in &ecrire { if let Some(e) = m.get_mut(&cle_windows(c)).filter(|e| **e == empreinte_texte(t)) { *e = empreinte_texte(n); } }
        });
        if vider {
            // Les dossiers devenus vides, du plus profond au plus haut ; un dossier qui contient encore quelque chose reste.
            let mut d: Vec<&str> = l.iter().flat_map(|(a, _)| { let mut x = dossier(a); std::iter::from_fn(move || { let y = x; x = dossier(x); (!y.is_empty()).then_some(y) }) }).collect();
            d.sort_by_key(|x| std::cmp::Reverse(x.len()));
            d.dedup();
            for x in d { if let Ok(p) = self.chemin_dedans(x) { let _ = std::fs::remove_dir(p); } }
        }
        *self.coffre.pieces.lock().unwrap_or_else(|p| p.into_inner()) = None;
        Ok(bilan)
    }
}
