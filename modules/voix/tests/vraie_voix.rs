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

/// « Stop » dit par-dessus la voix de JARVIS, plus ou moins forte dans le micro. CORPUS=<dossier de vraies voix> : s… disent « stop », n… autre chose.
/// Le délai compte depuis la fin du mot, calcul compris.
#[test]
#[ignore = "demande les modèles et des voix"]
fn stop_pendant_qu_il_parle() {
    let mut m = moteur();
    let w = voix::comprendre::Whisper::charger(&modeles().join("ggml-base-q5_1.bin")).unwrap();
    let mut son = |t: &str| { let (x, taux) = m.dire(t, "fr").unwrap(); vers_16k(&x, taux) };
    let neutre = "La météo de demain sera douce, avec quelques nuages le matin et un vent faible venu de l'ouest.";
    let piege = "Le chantier s'arrête demain : il faut dire stop au bruit, et silence après vingt-deux heures.";
    let (lui, piegee) = (son(neutre), son(piege));
    let fort = |x: &[f32]| x.iter().fold(0.0f32, |a, v| a.max(v.abs())).max(0.001);
    let mut mots: Vec<(bool, Vec<f32>)> = std::fs::read_dir(std::env::var("CORPUS").expect("CORPUS")).unwrap().flatten().map(|f| {
        let o = std::fs::read(f.path()).unwrap();
        let x: Vec<f32> = o[44..].chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]]) as f32 / 32768.0).collect();
        // Tous à la même force, et sans le silence de la fin : le délai part du mot.
        let k = 0.5 / fort(&x);
        let fin = x.chunks(480).rposition(|t| force(t) * k > 0.03).map_or(x.len(), |i| ((i + 1) * 480).min(x.len()));
        (f.file_name().to_string_lossy().starts_with('s'), x[..fin].iter().map(|v| v * k).collect())
    }).collect();
    mots.sort_by_key(|x| x.1.len());
    let k = 1.0 / fort(&lui);
    let detail = std::env::var("DETAIL").is_ok();
    let essai = |fond: &[f32], echo: f32, mot: &[f32], dit: &str| {
        let ou = TAUX * 2;
        let long = fond.len().min(TAUX * 5).max(ou + mot.len() + TAUX * 2);
        let mut g = 7u32;
        let x: Vec<f32> = (0..long).map(|i| { g = g.wrapping_mul(1_103_515_245).wrapping_add(12345); fond.get(i).copied().unwrap_or(0.0) * k * echo + (i >= ou).then(|| mot.get(i - ou)).flatten().copied().unwrap_or(0.0) + ((g >> 16) as f32 / 32768.0 - 1.0) * 0.002 }).collect();
        let (mut g, mut n, mut calcul, mut entendus) = (voix::coupure::Guetteur::default(), 0, 0u128, Vec::new());
        for (i, c) in x.chunks(160).enumerate() {
            let t = Instant::now();
            let vu = g.entendre(c, &mut |s| { n += 1; let r = w.ordre_bref(s, "auto")?; entendus.push(format!("{:.1} {}", r.0, r.1)); Ok::<_, coeur::Panne>(r) }, &|| vec![dit.to_string()]).unwrap();
            let ms = t.elapsed().as_millis(); calcul += ms;
            if vu { if detail { eprintln!("  OUI {entendus:?}"); } return (Some(((i + 1) * 10) as i64 - ((ou + mot.len()) * 1000 / TAUX) as i64 + ms as i64), calcul as usize / n); }
        }
        if detail { eprintln!("  non {entendus:?}"); }
        (None, calcul as usize / n.max(1))
    };
    let mut casque = 0;
    for echo in [0.0, 0.05, 0.15, 0.4] {
        let (mut vus, mut sur, mut faux, mut autres, mut delais, mut ms) = (0, 0, 0, 0, Vec::new(), Vec::new());
        for (oui, mot) in &mots {
            if detail { eprintln!("{} écho {echo}", if *oui { "STOP" } else { "autre" }); }
            let (d, t) = essai(&lui, echo, mot, neutre);
            ms.push(t);
            if *oui { sur += 1; vus += d.is_some() as usize; delais.extend(d); } else { autres += 1; faux += d.is_some() as usize; }
        }
        (delais.sort(), ms.sort());
        eprintln!("sa voix à {:>2.0} % de la mienne : {vus} « stop » sur {sur}, coupé pour rien {faux} fois sur {autres} ; délai médian {:?} ms, le plus long {:?} ; {} ms par écoute", echo * 200.0, delais.get(delais.len() / 2), delais.last(), ms[ms.len() / 2]);
        if echo == 0.0 { casque = vus * 100 / sur; }
    }
    for (f, d) in [(&lui, neutre), (&piegee, piege)] { for echo in [0.15, 0.4] { let x = essai(f, echo, &[], d); assert!(x.0.is_none(), "il se coupe lui-même : {d}"); } }
    assert!(casque >= 70);
}
