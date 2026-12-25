//! Avec de vrais modèles : une voix de synthèse parle, JARVIS écoute. À lancer à la main.
//! VOIX=<dossier des modèles> PAROLE=<python avec piper> cargo test --release -p voix --test vraie_voix -- --ignored --nocapture

use mains::Mains;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Arc;
use std::time::Instant;
use voix::{bouche::Moteur, oreille::*, Attention, Nouvelle, Voix};

fn modeles() -> PathBuf { std::env::var("VOIX").expect("VOIX").into() }
fn moteur() -> Moteur {
    let mut c = Command::new(std::env::var("PAROLE").expect("PAROLE"));
    c.arg(concat!(env!("CARGO_MANIFEST_DIR"), "/parole/parole.py")).arg(modeles());
    Moteur::lancer(c).unwrap()
}
/// La phrase dite, avec du silence et un peu de bruit autour, comme dans une pièce.
fn dite(m: &mut Moteur, t: &str, l: &str) -> Vec<f32> {
    let (x, taux) = m.dire(t, l).unwrap();
    let mut g = 7u32;
    let mut bruit = |x: f32| { g = g.wrapping_mul(1_103_515_245).wrapping_add(12345); x * 0.5 + ((g >> 16) as f32 / 32768.0 - 1.0) * 0.003 };
    std::iter::repeat_n(0.0, TAUX).chain(vers_16k(&x, taux)).chain(std::iter::repeat_n(0.0, TAUX)).map(&mut bruit).collect()
}

#[test]
#[ignore = "demande les modèles"]
fn dire_jarvis() {
    let mut m = moteur();
    let mut a = Attention::ouvrir(&modeles()).unwrap();
    // (phrase, langue, ce qu'il doit en faire : un mot de la commande, "" appelé, None rien)
    let cas: &[(&str, &str, Option<&str>)] = &[
        ("Jarvis, quel temps fait-il demain à Lyon ?", "fr", Some("temps")), ("Dis Jarvis, crée un dossier Factures sur le bureau.", "fr", Some("dossier")),
        ("Jarvis, combien font douze fois huit ?", "fr", Some("fois")), ("Jarvis, open my notes please.", "en", Some("notes")), ("Jarvis ?", "fr", Some("")), ("Rappelle-moi d'arroser les tomates.", "fr", Some("tomates")),
        ("Jarvis, stop.", "fr", Some("STOP")), ("J'ai vu un jardin magnifique, puis nous sommes partis.", "fr", None), ("Le service était fermé hier soir.", "fr", None), ("The garden is lovely this evening.", "en", None),
    ];
    let mut bons = 0;
    for (t, l, voulu) in cas {
        let son = dite(&mut m, t, l);
        let (debut, mut d) = (Instant::now(), Decoupeur::default());
        let n: Vec<Nouvelle> = son.chunks(480).flat_map(|c| d.entendre(c)).filter_map(|p| a.phrase(&p, &Default::default()).unwrap()).collect();
        let ok = match (voulu, n.first()) { (None, None) => true, (Some(""), Some(Nouvelle::Appele)) => true, (Some("STOP"), Some(Nouvelle::Stop)) => true, (Some(v), Some(Nouvelle::Commande { texte, .. })) => !v.is_empty() && texte.to_lowercase().contains(v), _ => false };
        bons += ok as usize;
        eprintln!("{} {:>5} ms  {t}  → {n:?}", if ok { "OK  " } else { "RATÉ" }, debut.elapsed().as_millis());
    }
    eprintln!("{bons} sur {}", cas.len());
    // La voix de synthèse change un peu à chaque fois.
    assert!(bons >= 7);
}

/// Beaucoup de voix : un dossier de sons, p… appelle JARVIS, n… non. CORPUS=<dossier>.
#[test]
#[ignore = "demande les modèles et des voix"]
fn beaucoup_de_voix() {
    let w = voix::comprendre::Whisper::charger(&modeles().join("ggml-base-q5_1.bin")).unwrap();
    let debut = Instant::now();
    let mut l: Vec<(f32, String)> = std::fs::read_dir(std::env::var("CORPUS").expect("CORPUS")).unwrap().flatten().map(|f| {
        let o = std::fs::read(f.path()).unwrap();
        let (taux, x) = (u32::from_le_bytes(o[24..28].try_into().unwrap()) as usize, o[44..].chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]]) as f32 / 32768.0).collect::<Vec<_>>());
        let son: Vec<f32> = std::iter::repeat_n(0.0, TAUX * 3 / 10).chain(vers_16k(&x, taux)).collect();
        (w.nom(&son, "auto").unwrap().0, f.file_name().to_string_lossy().into_owned())
    }).collect();
    l.sort_by(|a, b| b.0.total_cmp(&a.0));
    eprintln!("{}", l.iter().map(|x| format!("{}:{:.1}", x.1.trim_end_matches(".wav"), x.0)).collect::<Vec<_>>().join(" "));
    let (oui, non): (Vec<_>, Vec<_>) = l.iter().partition(|x| x.1.starts_with('p'));
    let (vus, faux) = (oui.iter().filter(|x| x.0 > voix::seuil("normale")).count(), non.iter().filter(|x| x.0 > voix::seuil("normale")).count());
    eprintln!("{} ms par phrase", debut.elapsed().as_millis() as usize / l.len());
    eprintln!("appels entendus : {vus} sur {} ; réveils pour rien : {faux} sur {}", oui.len(), non.len());
    // Le tiers des voix de synthèse articule mal : on vérifie qu'il ne régresse pas, et surtout qu'il ne se réveille pas pour rien.
    assert!(vus * 100 >= oui.len() * 60 && faux * 20 <= non.len());
}

#[test]
#[ignore = "demande les modèles"]
fn un_enregistrement_devient_du_texte() {
    let mut m = moteur();
    let t = ["Bonjour à tous. Le façonnage est l'action de donner une forme à l'argile.", "On distingue trois techniques : le colombin, la plaque et le tour.", "La première cuisson monte à neuf cent quatre-vingts degrés pendant huit heures.", "Une pièce qui sèche trop vite se fend. Il faut la couvrir pendant cinq jours."];
    let son: Vec<f32> = t.iter().flat_map(|t| dite(&mut m, t, "fr")).collect();
    let d = tempfile::tempdir().unwrap();
    std::fs::create_dir_all(d.path().join("voix")).unwrap();
    for f in std::fs::read_dir(modeles()).unwrap().flatten() { if f.path().extension().is_some_and(|e| e == "bin") { std::fs::copy(f.path(), d.path().join("voix").join(f.file_name())).unwrap(); } }
    let v = Voix::ouvrir(Arc::new(Mains::ouvrir(mains::Dossiers { racine: d.path().into() })));
    let f = d.path().join("cours.wav");
    std::fs::write(&f, voix::wav(&son)).unwrap();
    let debut = Instant::now();
    let r = v.transcrire(&f, &mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() }).arret.jeton(), &|_, _| {}).unwrap();
    eprintln!("{} s de son en {} s\n{r}", son.len() / TAUX, debut.elapsed().as_secs());
    let (part, perdus) = coeur::documents::couverture(&t.join(" ").replace("neuf cent quatre-vingts", "980").replace("huit", "8"), &r);
    eprintln!("{part} % des mots, nombres perdus : {perdus:?}");
    assert!(part >= 85);
}
