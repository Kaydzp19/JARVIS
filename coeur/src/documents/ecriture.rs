//! L'écriture de Kayd : ce qu'il corrige dans une page lue (les ⚠) sert à mieux lire la suivante.
//! Et la place : les photos de plus de 30 jours sont gardées plus légères.

use super::{garder, liste};
use crate::sensible::simplifier;
use crate::{Coeur, Panne};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Un passage lu de deux façons, et les mots autour pour le retrouver une fois corrigé.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Passage { pub avant: String, pub choix: Vec<String>, pub apres: String }
/// « lu » était « bon ». Les deux pareils : Kayd a confirmé que ce mot existe, il n'est plus jamais deviné autrement.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Mot { pub lu: String, pub bon: String, pub fois: u32 }

const AUTOUR: usize = 3;
const FICHIER: &str = "ecriture.json";
/// Un mot deviné grâce au dictionnaire : il reste signalé.
pub const DEVINE: char = '≈';
/// Combien de fois la même faute avant de deviner un mot que les deux lectures ont vu pareil.
const HABITUDE: u32 = 2;
/// Le dictionnaire commun est à sa place d'avant ; un projet étanche a le sien.
fn fichier(c: &Coeur, espace: &str) -> PathBuf { if espace.is_empty() { c.mains.dossiers().racine.join(FICHIER) } else { crate::apprendre::racine(&c.mains, espace).join(FICHIER) } }
pub fn dictionnaire(c: &Coeur, espace: &str) -> Vec<Mot> { mains::lire_json(&fichier(c, espace)).unwrap_or_default() }
/// Ce qui sert pendant une lecture : le dictionnaire commun, et celui du projet en cours. Jamais celui d'un autre.
fn connus(c: &Coeur) -> Vec<Mot> {
    let e = crate::apprendre::espace_courant();
    let mut l = if e.is_empty() { vec![] } else { dictionnaire(c, &e) };
    l.extend(dictionnaire(c, ""));
    l
}
static DICTIONNAIRE: std::sync::Mutex<()> = std::sync::Mutex::new(());
fn changer(c: &Coeur, espace: &str, f: impl FnOnce(&mut Vec<Mot>)) -> Result<(), Panne> {
    let _g = DICTIONNAIRE.lock().unwrap_or_else(|p| p.into_inner());
    let mut l = dictionnaire(c, espace);
    f(&mut l);
    l.sort_by(|a, b| b.fois.cmp(&a.fois));
    l.truncate(1000);
    let p = fichier(c, espace);
    if let Some(d) = p.parent() { let _ = std::fs::create_dir_all(d); }
    mains::ecrire_json(&p, &l).map_err(|e| Panne(e.0))
}
pub(super) fn nu(t: &str) -> String { t.trim().trim_matches(|c: char| ",.;:!?()«»\"".contains(c) || c.is_whitespace()).to_string() }
fn cle(t: &str) -> String { simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| !m.is_empty()).collect::<Vec<_>>().join(" ") }
fn ajouter(l: &mut Vec<Mot>, lu: &str, bon: &str) {
    match l.iter_mut().find(|m| cle(&m.lu) == cle(lu) && m.bon == bon) { Some(m) => m.fois += 1, None => l.push(Mot { lu: lu.into(), bon: bon.into(), fois: 1 }) }
}
/// Kayd vient de dire le bon mot : chaque lecture fausse est retenue, et le bon mot confirmé.
pub fn retenir(c: &Coeur, espace: &str, choix: &[String], bon: &str) -> Result<(), Panne> {
    let bon = nu(bon);
    crate::apprendre::sans_secret(&[&bon])?;
    if bon.is_empty() || bon.split(' ').count() > 5 { return Ok(()); }
    changer(c, espace, |l| {
        for lu in choix.iter().map(|x| nu(x)).filter(|x| !x.is_empty() && cle(x) != cle(&bon)) { ajouter(l, &lu, &bon); }
        ajouter(l, &bon, &bon);
    })
}
/// Un mot à lui, écrit à la main dans le dictionnaire. `lu` vide : un mot qui existe, tout simplement.
pub fn mot_ecrire(c: &Coeur, espace: &str, lu: &str, bon: &str) -> Result<(), Panne> {
    let (lu, bon) = (nu(lu), nu(bon));
    if bon.is_empty() || bon.chars().count() > 80 || lu.chars().count() > 80 { return Err(Panne::de("Écris un mot, ou quelques mots.")); }
    crate::apprendre::sans_secret(&[&bon, &lu])?;
    // Écrit par lui : appliqué dès la prochaine lecture.
    changer(c, espace, |l| { let lu = if lu.is_empty() { &bon } else { &lu }; l.retain(|m| cle(&m.lu) != cle(lu)); l.push(Mot { lu: lu.clone(), bon: bon.clone(), fois: HABITUDE }); })
}
pub fn mot_oublier(c: &Coeur, espace: &str, lu: &str, bon: &str) -> Result<(), Panne> {
    changer(c, espace, |l| l.retain(|m| !(m.lu == lu && m.bon == bon)))?;
    // Effacé vraiment : la version d'avant le dirait encore.
    let _ = std::fs::remove_file(fichier(c, espace).with_extension("avant"));
    Ok(())
}

/// Un passage marqué pendant la lecture : « ⚠[tour | four] », « ⚠[≈four | tour] » ou « [?] ».
#[derive(Debug, Clone, PartialEq)]
pub struct Marque { pub debut: usize, pub fin: usize, pub choix: Vec<String> }
pub fn marques(t: &str) -> Vec<Marque> {
    let mut l = Vec::new();
    let mut i = 0;
    while let Some(d) = t[i..].find('[').map(|x| x + i) {
        let Some(f) = t[d..].find(']').map(|x| x + d + 1) else { break };
        let dans = &t[d + 1..f - 1];
        if t[..d].ends_with('⚠') {
            l.push(Marque { debut: d - '⚠'.len_utf8(), fin: f, choix: dans.split('|').map(|x| x.trim().trim_start_matches(DEVINE).to_string()).filter(|x| !x.is_empty()).collect() });
            i = f;
        } else if dans == "?" { l.push(Marque { debut: d, fin: f, choix: vec![] }); i = f; } else { i = d + 1; }
    }
    l
}
/// Applique le dictionnaire tout seul, juste après la lecture. Un mot deviné reste signalé, et un nombre n'est jamais deviné.
pub(super) fn deviner(c: &Coeur, t: &str) -> String {
    let l = connus(c);
    if l.is_empty() { return t.into(); }
    let bon = |lu: &str, fois: u32| {
        if lu.chars().any(|c| c.is_ascii_digit()) { return None; }
        let k = cle(lu);
        let mut sien: Vec<&Mot> = l.iter().filter(|m| cle(&m.lu) == k).collect();
        if k.is_empty() || sien.iter().any(|m| cle(&m.bon) == k) { return None; }
        sien.sort_by_key(|m| std::cmp::Reverse(m.fois));
        sien.first().filter(|m| m.fois >= fois).map(|m| m.bon.clone())
    };
    let ponctuer = |mot: &str, b: &str| { let n = nu(mot); match mot.find(&n) { Some(i) if !n.is_empty() => format!("{}{b}{}", &mot[..i], &mot[i + n.len()..]), _ => b.to_string() } };
    let marque = |b: &str, autres: &[&str]| { let mut v = vec![format!("{DEVINE}{b}")]; v.extend(autres.iter().filter(|a| cle(a) != cle(b)).map(|a| a.to_string())); format!("⚠[{}]", v.join(" | ")) };
    // Un mot que les deux lectures ont vu pareil : deviné seulement si la faute est une habitude.
    let surs = |x: &str| x.split('\n').map(|ligne| ligne.split(' ').map(|m| match bon(m, HABITUDE) { Some(b) => marque(&ponctuer(m, &b), &[m]), None => m.into() }).collect::<Vec<_>>().join(" ")).collect::<Vec<_>>().join("\n");
    let (mut r, mut i) = (String::new(), 0);
    for m in marques(t) {
        r += &surs(&t[i..m.debut]);
        r += &match m.choix.iter().find_map(|x| bon(x, 1).map(|b| ponctuer(x, &b))) { Some(b) => marque(&b, &m.choix.iter().map(String::as_str).collect::<Vec<_>>()), None => t[m.debut..m.fin].to_string() };
        i = m.fin;
    }
    r + &surs(&t[i..])
}

/// Une marque et les mots autour. `None` : pas assez de mots sûrs pour la retrouver une fois corrigée.
pub(super) fn passage(t: &str, m: &Marque) -> Option<Passage> {
    if m.choix.is_empty() { return None; }
    let avant: Vec<&str> = t[..m.debut].lines().last().unwrap_or("").split_whitespace().rev().take(AUTOUR).collect();
    let apres: Vec<&str> = t[m.fin..].lines().next().unwrap_or("").split_whitespace().take(AUTOUR).collect();
    if avant.len() + apres.len() < 2 || avant.iter().chain(&apres).any(|m| m.contains(['⚠', ']', '['])) { return None; }
    Some(Passage { avant: avant.into_iter().rev().collect::<Vec<_>>().join(" "), choix: m.choix.clone(), apres: apres.join(" ") })
}
pub(super) fn passages(t: &str) -> Vec<Passage> { marques(t).iter().filter_map(|m| passage(t, m)).collect() }
/// Ce que Kayd a mis à la place : `None` tant que ce n'est pas corrigé.
pub(super) fn corrige(note: &str, p: &Passage) -> Option<String> {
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

/// Pour la première des deux lectures seulement : la seconde reste un vrai contrôle.
pub fn conseil(c: &Coeur) -> String {
    let l: Vec<String> = connus(c).iter().filter(|m| cle(&m.lu) != cle(&m.bon)).take(30).map(|m| format!("« {} » était « {} »", m.lu, m.bon)).collect();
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
    use super::super::Recu;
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
        assert_eq!(c.apprendre_des_notes(), 0, "rien n'est corrigé");
        std::fs::write(&note, lu.replace("⚠[tour | jour]", "four")).unwrap();
        assert_eq!((c.apprendre_des_notes(), c.apprendre_des_notes()), (1, 0));
        assert!(conseil(&c).contains("« tour » était « four »") && !conseil(&c).contains("« four » était") && liste(&c)[0].passages.len() == 1);
        let avant = std::fs::metadata(&copie).unwrap().len();
        assert_eq!(compresser(&c, 1_000_000), 0);
        assert!(compresser(&c, 30) > 0 && std::fs::metadata(&copie).unwrap().len() < avant && image::open(&copie).unwrap().width() == 2200);
        assert_eq!(compresser(&c, 30), 0, "une seule fois");
    }
    #[tokio::test]
    async fn le_dictionnaire_s_applique_tout_seul_et_reste_signale() {
        let d = tempfile::tempdir().unwrap();
        let c = Coeur::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })), Ollama::a_l_adresse("http://127.0.0.1:9"));
        assert_eq!(deviner(&c, "Le ⚠[tour | jour] est chaud"), "Le ⚠[tour | jour] est chaud");
        retenir(&c, "", &["tour,".into(), "jour".into()], "four").unwrap();
        assert_eq!(deviner(&c, "Le ⚠[tour, | jour] est chaud, le tour aussi"), "Le ⚠[≈four, | tour, | jour] est chaud, le tour aussi");
        retenir(&c, "", &["tour".into()], "four").unwrap();
        assert_eq!(deviner(&c, "le tour.\nfin"), "le ⚠[≈four. | tour.]\nfin", "deux fois la même faute : une habitude");
        assert_eq!(marques("⚠[≈four. | tour.] [?] [x](y)").iter().map(|m| m.choix.len()).collect::<Vec<_>>(), [2, 0]);
        retenir(&c, "", &["72".into()], "12").unwrap(); retenir(&c, "", &["72".into()], "12").unwrap();
        assert_eq!(deviner(&c, "à 72 degrés, ⚠[72 | 7]"), "à 72 degrés, ⚠[72 | 7]", "un nombre n'est jamais deviné");
        retenir(&c, "", &["four".into()], "tour").unwrap();
        assert_eq!(deviner(&c, "le tour"), "le tour", "confirmé par Kayd : ce mot existe");
        // Un projet se sert du commun ; le commun ne voit rien du projet.
        mot_ecrire(&c, "Atelier", "engobc", "engobe").unwrap();
        assert_eq!(deviner(&c, "un engobc blanc"), "un engobc blanc");
        assert_eq!(crate::apprendre::dans("Atelier", async { deviner(&c, "un engobc blanc") }).await, "un ⚠[≈engobe | engobc] blanc");
        assert!(crate::apprendre::dans("Atelier", async { conseil(&c) }).await.contains("jour") && !conseil(&c).contains("engobe"));
        mot_oublier(&c, "Atelier", "engobc", "engobe").unwrap();
        assert!(dictionnaire(&c, "Atelier").is_empty() && mot_ecrire(&c, "", "", " ").is_err());
    }
}
