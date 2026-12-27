//! L'écriture de Kayd : ce qu'il corrige dans une page lue (les ⚠) sert à mieux lire la suivante.
//! Et la place : les photos de plus de 30 jours sont gardées plus légères.

use super::{garder, liste, Recu};
use crate::sensible::simplifier;
use crate::Coeur;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Un passage lu de deux façons, et les mots autour pour le retrouver une fois corrigé.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Passage { pub avant: String, pub choix: Vec<String>, pub apres: String }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Mot { pub lu: String, pub bon: String, pub fois: u32 }

const AUTOUR: usize = 3;
fn fichier(c: &Coeur) -> PathBuf { c.mains.dossiers().racine.join("ecriture.json") }
pub fn dictionnaire(c: &Coeur) -> Vec<Mot> { mains::lire_json(&fichier(c)).unwrap_or_default() }

pub(super) fn passages(t: &str) -> Vec<Passage> {
    let mut l = Vec::new();
    for (i, _) in t.match_indices("⚠[") {
        let r = &t[i + "⚠[".len()..];
        let Some(j) = r.find(']') else { continue };
        let avant: Vec<&str> = t[..i].lines().last().unwrap_or("").split_whitespace().rev().take(AUTOUR).collect();
        let apres: Vec<&str> = r[j + 1..].lines().next().unwrap_or("").split_whitespace().take(AUTOUR).collect();
        // Il faut au moins deux mots sûrs autour, sinon le passage ne se retrouverait pas.
        if avant.len() + apres.len() < 2 || avant.iter().chain(&apres).any(|m| m.contains(['⚠', ']', '['])) { continue; }
        l.push(Passage { avant: avant.into_iter().rev().collect::<Vec<_>>().join(" "), choix: r[..j].split('|').map(|x| x.trim().to_string()).filter(|x| !x.is_empty()).collect(), apres: apres.join(" ") });
    }
    l
}
/// Ce que Kayd a mis à la place : `None` tant que ce n'est pas corrigé.
fn corrige(note: &str, p: &Passage) -> Option<String> {
    for l in note.lines() {
        let l = l.split_whitespace().collect::<Vec<_>>().join(" ");
        for (i, _) in l.match_indices(&p.avant) {
            let r = &l[i + p.avant.len()..];
            let fin = if p.apres.is_empty() { Some(r.len()) } else { r.find(&p.apres) };
            let Some(m) = fin.map(|j| r[..j].trim()) else { continue };
            if m.is_empty() || m.contains(['⚠', '[', ']']) || m.split(' ').count() > 5 { continue; }
            return Some(m.to_string());
        }
    }
    None
}

/// Relit les notes de photos corrigées par Kayd. Rend le nombre de mots appris.
pub fn apprendre(c: &Coeur) -> usize {
    let (mut mots, mut n) = (dictionnaire(c), 0);
    let mut vus: Vec<Recu> = Vec::new();
    for r in liste(c).into_iter().filter(|r| !r.passages.is_empty()) {
        let Some(t) = r.note.as_ref().and_then(|x| c.mains.note_lire(x).ok()) else { continue };
        let avant = r.passages.len();
        let mut r = r;
        r.passages.retain(|p| {
            let Some(bon) = corrige(&t, p) else { return true };
            for lu in p.choix.iter().filter(|l| simplifier(l) != simplifier(&bon)) {
                match mots.iter_mut().find(|m| m.lu == *lu && m.bon == bon) { Some(m) => m.fois += 1, None => mots.push(Mot { lu: lu.clone(), bon: bon.clone(), fois: 1 }) }
                n += 1;
            }
            false
        });
        if r.passages.len() != avant { vus.push(r); }
    }
    if vus.is_empty() { return 0; }
    mots.sort_by(|a, b| b.fois.cmp(&a.fois));
    mots.truncate(500);
    // Le dictionnaire d'abord : un passage n'est oublié qu'une fois sa leçon rangée.
    if mains::ecrire_json(&fichier(c), &mots).is_err() { return 0; }
    for r in &vus { let _ = garder(c, r); }
    n
}
/// Pour la première des deux lectures seulement : la seconde reste un vrai contrôle.
pub(super) fn conseil(c: &Coeur) -> String {
    let l: Vec<String> = dictionnaire(c).iter().take(30).map(|m| format!("« {} » était « {} »", m.lu, m.bon)).collect();
    if l.is_empty() { String::new() } else { format!("\nErreurs déjà faites sur cette écriture : {}. Ne corrige que si la forme des lettres va vraiment avec.", l.join(" ; ")) }
}

/// Les photos lues depuis plus de `jours` jours : 2 200 points de large, en JPEG. Une photo déjà légère reste comme elle est. Rend les octets gagnés.
pub fn compresser(c: &Coeur, jours: i64) -> u64 {
    let limite = chrono::Local::now().timestamp_millis() - jours * 86_400_000;
    let mut gagne = 0;
    for mut r in liste(c).into_iter().filter(|r| r.etat == "fini" && r.t < limite && !r.compresse) {
        let photo = r.copie.extension().is_some_and(|e| ["png", "jpg", "jpeg"].contains(&e.to_string_lossy().as_ref()));
        let leger = photo.then(|| std::fs::read(&r.copie).ok()).flatten().and_then(|o| {
            // À l'endroit : une fois allégée, la photo ne dit plus dans quel sens elle a été prise.
            let i = super::images::ouvrir(&o).ok()?;
            let i = if i.width().max(i.height()) > 2200 { i.resize(2200, 2200, image::imageops::FilterType::Lanczos3) } else { i };
            let mut s = std::io::Cursor::new(Vec::new());
            image::codecs::jpeg::JpegEncoder::new_with_quality(&mut s, 82).encode_image(&i.to_rgb8()).ok()?;
            let s = s.into_inner();
            (s.len() * 4 < o.len() * 3).then_some((o.len() - s.len(), s))
        });
        if let Some((g, s)) = leger {
            // Le même nom de fichier : la note garde son lien vers l'original.
            if mains::ecrire_atomique(&r.copie, &s).is_err() { continue; }
            gagne += g as u64;
        }
        r.compresse = true;
        let _ = garder(c, &r);
    }
    gagne
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ollama::Ollama;
    use std::sync::Arc;

    #[test]
    fn apprend_de_mes_corrections_et_allege_les_photos() {
        let d = tempfile::tempdir().unwrap();
        let m = Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() }));
        let c = Coeur::ouvrir(m, Ollama::a_l_adresse("http://127.0.0.1:9"));
        let lu = "Le grand ⚠[tour | jour] monte à 950 degrés\nPuis on ⚠[coupe | couve] tout doucement\n⚠[x] seul";
        let p = passages(lu);
        assert_eq!((p.len(), p[0].avant.as_str(), p[0].apres.as_str()), (2, "Le grand", "monte à 950"));
        let photo = image::RgbImage::from_fn(2600, 900, |x, y| image::Rgb([(x * 7 % 251) as u8, (y * 5 % 241) as u8, ((x + y) % 255) as u8]));
        let copie = d.path().join("originaux/a.jpg");
        std::fs::create_dir_all(copie.parent().unwrap()).unwrap();
        image::codecs::jpeg::JpegEncoder::new_with_quality(std::fs::File::create(&copie).unwrap(), 100).encode_image(&photo).unwrap();
        let r = Recu { empreinte: "a".into(), t: 0, nom: "P".into(), genre: "photo".into(), etat: "fini".into(), note: Some("P.md".into()), copie: copie.clone(), passages: p, ..Default::default() };
        garder(&c, &r).unwrap();
        let note = c.mains.coffre().join("P.md");
        std::fs::create_dir_all(note.parent().unwrap()).unwrap();
        std::fs::write(&note, lu).unwrap();
        assert_eq!(apprendre(&c), 0, "rien n'est corrigé");
        std::fs::write(&note, lu.replace("⚠[tour | jour]", "four")).unwrap();
        assert_eq!((apprendre(&c), apprendre(&c)), (2, 0));
        assert!(conseil(&c).contains("« tour » était « four »") && liste(&c)[0].passages.len() == 1);
        let avant = std::fs::metadata(&copie).unwrap().len();
        assert_eq!(compresser(&c, 1_000_000), 0);
        assert!(compresser(&c, 30) > 0 && std::fs::metadata(&copie).unwrap().len() < avant && image::open(&copie).unwrap().width() == 2200);
        assert_eq!(compresser(&c, 30), 0, "une seule fois");
    }
}
