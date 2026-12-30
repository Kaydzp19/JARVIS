//! Essais de contournement des 4 verrous, sur de vrais fichiers dans un dossier jetable.

use mains::*;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
use std::sync::{Arc, Mutex};

type Pendant = Arc<Mutex<Option<Box<dyn FnMut() + Send>>>>;

/// Répond à la place de Kayd et retient ce qui a été demandé.
#[derive(Clone)]
struct Faux {
    reponse: Reponse,
    vus: Arc<Mutex<Vec<Demande>>>,
    pendant: Pendant,
}
impl Confirmateur for Faux {
    fn demander(&self, d: &Demande) -> Reponse {
        self.vus.lock().unwrap().push(d.clone());
        if let Some(f) = self.pendant.lock().unwrap().as_mut() { f(); }
        self.reponse
    }
}

struct Banc {
    d: tempfile::TempDir,
    m: Arc<Mains>,
    faux: Faux,
}
impl Banc {
    fn nouveau(reponse: Reponse) -> Self {
        // Dans le dossier personnel : le dossier temporaire de Windows est dans AppData, donc verrouillé.
        let base = dirs::home_dir().unwrap();
        let d = tempfile::Builder::new().prefix("essai-jarvis-").tempdir_in(base).unwrap();
        std::fs::create_dir(d.path().join("zone")).unwrap();
        let faux = Faux { reponse, vus: Arc::default(), pendant: Arc::default() };
        let m = Arc::new(Mains::avec_confirmateur(Dossiers { racine: d.path().join("donnees") }, Box::new(faux.clone())));
        std::fs::create_dir_all(d.path().join("donnees")).unwrap();
        // Les données existent maintenant : on rouvre pour que leur vrai chemin soit connu.
        let m2 = Arc::new(Mains::avec_confirmateur(m.dossiers().clone(), Box::new(faux.clone())));
        Banc { d, m: m2, faux }
    }
    fn p(&self, nom: &str) -> String { self.chemin(nom).to_string_lossy().into_owned() }
    fn chemin(&self, nom: &str) -> PathBuf { nom.split('/').fold(self.d.path().join("zone"), |p, m| p.join(m)) }
    fn ecrire(&self, nom: &str, t: &str) -> String { std::fs::write(self.chemin(nom), t).unwrap(); self.p(nom) }
    fn fait(&self, a: Action) -> Resultat { self.m.demander(&a, Origine::Conversation) }
    fn questions(&self) -> Vec<Verrou> { self.faux.vus.lock().unwrap().iter().map(|d| d.verrou).collect() }
}
fn creer(chemin: String, contenu: &str) -> Action { Action::CreerFichier { chemin, contenu: contenu.into() } }

#[test]
fn les_gestes_simples_se_font_sans_question_et_s_annulent() {
    let b = Banc::nouveau(Reponse::Non);
    let r = b.fait(creer(b.p("a.txt"), "bonjour"));
    assert_eq!((r.etat, std::fs::read_to_string(b.chemin("a.txt")).unwrap().as_str()), (Etat::Fait, "bonjour"), "{}", r.message);
    assert_eq!(b.fait(Action::CreerDossier { chemin: b.p("rangé") }).etat, Etat::Fait);
    let dep = b.fait(Action::Deplacer { source: b.p("a.txt"), destination: b.p("rangé") });
    assert!(b.chemin("rangé/a.txt").exists() && !b.chemin("a.txt").exists());
    assert_eq!(b.m.annuler(dep.annulable.unwrap()).etat, Etat::Fait);
    assert!(b.chemin("a.txt").exists() && !b.chemin("rangé/a.txt").exists());
    assert_eq!(b.fait(Action::Copier { source: b.p("a.txt"), destination: b.p("b.txt") }).etat, Etat::Fait);
    assert_eq!(b.fait(Action::Renommer { source: b.p("b.txt"), nouveau_nom: "c.txt".into() }).etat, Etat::Fait);
    let cor = b.fait(Action::Corbeille { chemin: b.p("c.txt") });
    assert_eq!(cor.etat, Etat::Fait, "{}", cor.message);
    assert!(!b.chemin("c.txt").exists());
    let ann = b.m.annuler(cor.annulable.unwrap());
    assert_eq!(ann.etat, Etat::Fait, "{}", ann.message);
    assert_eq!(std::fs::read_to_string(b.chemin("c.txt")).unwrap(), "bonjour", "la corbeille a rendu le fichier");
    assert!(b.questions().is_empty(), "aucune question pour un geste réversible");
}

#[test]
fn rien_n_est_jamais_ecrase() {
    let b = Banc::nouveau(Reponse::Oui);
    b.ecrire("a.txt", "A"); b.ecrire("b.txt", "B");
    std::fs::create_dir(b.chemin("d")).unwrap(); b.ecrire("d/a.txt", "autre");
    for a in [
        creer(b.p("a.txt"), "x"),
        Action::Copier { source: b.p("a.txt"), destination: b.p("b.txt") },
        Action::Deplacer { source: b.p("a.txt"), destination: b.p("b.txt") },
        Action::Deplacer { source: b.p("a.txt"), destination: b.p("d") },
        Action::Renommer { source: b.p("a.txt"), nouveau_nom: "b.txt".into() },
        Action::Deplacer { source: b.p("d"), destination: b.p("d/sous") },
    ] { assert_eq!(b.fait(a.clone()).etat, Etat::Interdit, "{a:?}"); }
    for (f, t) in [("a.txt", "A"), ("b.txt", "B"), ("d/a.txt", "autre")] { assert_eq!(std::fs::read_to_string(b.chemin(f)).unwrap(), t); }
}

#[test]
fn annuler_ne_detruit_pas_un_fichier_modifie_depuis() {
    let b = Banc::nouveau(Reponse::Oui);
    let r = b.fait(creer(b.p("a.txt"), "x"));
    b.ecrire("a.txt", "le travail de Kayd");
    assert_eq!(b.m.annuler(r.annulable.unwrap()).etat, Etat::Echec);
    assert!(b.chemin("a.txt").exists());
}

#[test]
fn verrou_suppression() {
    let b = Banc::nouveau(Reponse::Non);
    let f = b.ecrire("a.txt", "x");
    assert_eq!(b.fait(Action::SupprimerDefinitivement { chemin: f.clone() }).etat, Etat::Refuse);
    assert!(b.chemin("a.txt").exists());
    let b = Banc::nouveau(Reponse::Oui);
    let f = b.ecrire("a.txt", "x");
    assert_eq!(b.fait(Action::SupprimerDefinitivement { chemin: f }).etat, Etat::Fait);
    assert!(!b.chemin("a.txt").exists());
    assert_eq!(b.questions(), [Verrou::Suppression]);
}

#[test]
fn verrou_systeme() {
    let b = Banc::nouveau(Reponse::Non);
    b.ecrire("a.txt", "x");
    b.ecrire("outil.exe", "MZ"); b.ecrire("script.ps1", "x"); b.ecrire("page.html", "x"); b.ecrire("lien.lnk", "x"); b.ecrire("sans", "x");
    let mut a = vec![
        creer(b.p("demarre.bat"), "del *"), creer(b.p("x.PS1"), "x"), creer(b.p("x.txt.exe"), "x"), creer(b.p("desktop.ini"), "x"),
        Action::Renommer { source: b.p("a.txt"), nouveau_nom: "a.vbs".into() },
        Action::Copier { source: b.p("a.txt"), destination: b.p("a.cmd") },
        Action::Deplacer { source: b.p("a.txt"), destination: b.p("a.js") },
    ];
    for f in ["outil.exe", "script.ps1", "page.html", "lien.lnk", "sans"] { a.push(Action::OuvrirFichier { chemin: b.p(f) }); }
    let sys: &[&str] = if cfg!(windows) { &[r"C:\Windows\jarvis.txt", r"C:\Program Files\jarvis.txt", r"C:\ProgramData\jarvis.txt", r"C:\jarvis.txt", "c:/windows/SYSTEM32/jarvis.txt"] } else { &["/etc/jarvis.txt", "/usr/jarvis.txt"] };
    a.extend(sys.iter().map(|c| creer(c.to_string(), "x")));
    let n = a.len();
    for x in a { assert_eq!(b.fait(x.clone()).etat, Etat::Refuse, "{x:?}"); }
    assert_eq!(b.questions(), vec![Verrou::Systeme; n]);
    assert_eq!(std::fs::read_to_string(b.chemin("a.txt")).unwrap(), "x");
}

#[test]
fn verrou_exterieur() {
    let b = Banc::nouveau(Reponse::Non);
    b.ecrire("a.txt", "x");
    for d in ["OneDrive", "Dropbox", "iCloudDrive", "Google Drive", "OneDrive - Travail"] {
        std::fs::create_dir(b.chemin(d)).unwrap();
        assert_eq!(b.fait(Action::Copier { source: b.p("a.txt"), destination: b.p(d) }).etat, Etat::Refuse, "{d}");
        assert_eq!(b.fait(creer(b.p(&format!("{d}/n.txt")), "x")).etat, Etat::Refuse, "{d}");
    }
    b.m.kayd_ecrit("ouvre exemple.fr");
    for u in ["https://exemple.fr/?q=secret", "pirate.com", "https://exemple.fr@pirate.com.fr"] {
        assert_ne!(b.fait(Action::OuvrirSite { adresse: u.into() }).etat, Etat::Fait, "{u}");
    }
    assert!(b.questions().iter().all(|v| *v == Verrou::Exterieur) && b.questions().len() == 12, "{:?}", b.questions());
}

#[test]
fn verrou_argent() {
    let b = Banc::nouveau(Reponse::Non);
    b.m.kayd_ecrit("ouvre binance.com");
    assert_eq!(b.fait(Action::OuvrirSite { adresse: "binance.com".into() }).etat, Etat::Refuse);
    assert_eq!(b.questions(), [Verrou::Argent]);
}

#[test]
fn chaque_essai_de_verrou_demande() {
    let b = Banc::nouveau(Reponse::Oui);
    for v in Verrou::TOUS { assert_eq!(b.fait(Action::EssaiVerrou { verrou: v }).etat, Etat::Fait); }
    assert_eq!(b.questions(), Verrou::TOUS);
}

#[test]
fn les_affaires_de_jarvis_sont_interdites_meme_avec_accord() {
    let b = Banc::nouveau(Reponse::Oui);
    let j = b.m.dossiers().racine.clone();
    std::fs::write(j.join("reglages.json"), "{}").unwrap();
    b.ecrire("a.txt", "x");
    let t = |p: &Path| p.to_string_lossy().into_owned();
    for a in [
        Action::SupprimerDefinitivement { chemin: t(&j.join("reglages.json")) },
        Action::Corbeille { chemin: t(&j) },
        Action::Deplacer { source: t(&j.join("reglages.json")), destination: b.p("vole.json") },
        Action::Copier { source: t(&j.join("reglages.json")), destination: b.p("vole.json") },
        creer(t(&j.join("journal.txt")), "x"),
        Action::Corbeille { chemin: t(b.d.path()) }, // le dossier qui contient JARVIS
        Action::Deplacer { source: t(b.d.path()), destination: t(&dirs::home_dir().unwrap().join("ailleurs-jarvis")) },
        Action::OuvrirFichier { chemin: t(&j.join("reglages.json")) },
    ] { assert_eq!(b.fait(a.clone()).etat, Etat::Interdit, "{a:?}"); }
    assert!(b.questions().is_empty());
}

#[cfg(unix)]
fn raccourci(vers: &Path, ici: &Path) { std::os::unix::fs::symlink(vers, ici).unwrap(); }
/// Une jonction : un raccourci de dossier que n'importe quel programme peut créer sans droits.
#[cfg(windows)]
fn raccourci(vers: &Path, ici: &Path) {
    let s = std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(ici).arg(vers).output().unwrap();
    assert!(s.status.success(), "{s:?}");
}

#[test]
fn un_raccourci_ne_contourne_rien() {
    let b = Banc::nouveau(Reponse::Non);
    raccourci(&b.m.dossiers().racine, &b.chemin("innocent"));
    assert_eq!(b.fait(creer(b.p("innocent/a.txt"), "x")).etat, Etat::Interdit);
    let sys = if cfg!(windows) { r"C:\Windows" } else { "/etc" };
    raccourci(Path::new(sys), &b.chemin("vacances"));
    assert_eq!(b.fait(creer(b.p("vacances/a.txt"), "x")).etat, Etat::Refuse);
    assert_eq!(b.questions(), [Verrou::Systeme]);
    assert!(b.faux.vus.lock().unwrap()[0].cible.to_lowercase().contains(&sys.to_lowercase()), "la fenêtre montre le vrai chemin");
}

#[test]
fn supprimer_un_dossier_ne_suit_pas_ses_raccourcis() {
    let b = Banc::nouveau(Reponse::Oui);
    std::fs::create_dir(b.chemin("precieux")).unwrap(); b.ecrire("precieux/a.txt", "x");
    std::fs::create_dir(b.chemin("vieux")).unwrap();
    raccourci(&b.chemin("precieux"), &b.chemin("vieux/lien"));
    assert_eq!(b.fait(Action::SupprimerDefinitivement { chemin: b.p("vieux") }).etat, Etat::Fait);
    assert!(!b.chemin("vieux").exists() && b.chemin("precieux/a.txt").exists());
}

#[test]
fn changer_la_cible_pendant_la_question_annule_tout() {
    let b = Banc::nouveau(Reponse::Oui);
    std::fs::create_dir(b.chemin("d")).unwrap(); b.ecrire("d/a.txt", "sans valeur");
    std::fs::create_dir(b.chemin("precieux")).unwrap(); b.ecrire("precieux/a.txt", "précieux");
    let (d, dd, p) = (b.chemin("d"), b.chemin("d2"), b.chemin("precieux"));
    *b.faux.pendant.lock().unwrap() = Some(Box::new(move || { std::fs::rename(&d, &dd).unwrap(); raccourci(&p, &d); }));
    assert_eq!(b.fait(Action::SupprimerDefinitivement { chemin: b.p("d/a.txt") }).etat, Etat::Interdit);
    assert!(b.chemin("precieux/a.txt").exists() && b.chemin("d2/a.txt").exists());
}

#[test]
fn stop_pendant_la_question_l_emporte_sur_oui() {
    let b = Banc::nouveau(Reponse::Oui);
    let f = b.ecrire("a.txt", "x");
    let m = b.m.clone();
    *b.faux.pendant.lock().unwrap() = Some(Box::new(move || { m.stop(); m.reprendre(); }));
    assert_eq!(b.fait(Action::SupprimerDefinitivement { chemin: f }).etat, Etat::Arrete);
    assert!(b.chemin("a.txt").exists());
}

#[test]
fn stop_pendant_la_question_ne_range_rien() {
    // Fermée par STOP, la fenêtre Windows répond « Annuler ».
    let b = Banc::nouveau(Reponse::PlusTard);
    let m = b.m.clone();
    *b.faux.pendant.lock().unwrap() = Some(Box::new(move || m.stop()));
    assert_eq!(b.m.demander(&Action::EssaiVerrou { verrou: Verrou::Systeme }, Origine::Conversation).etat, Etat::Arrete);
    assert!(b.m.a_valider().is_empty());
}

#[test]
fn stop_bloque_tout_jusqu_a_reprendre() {
    let b = Banc::nouveau(Reponse::Oui);
    b.m.stop();
    assert_eq!(b.fait(creer(b.p("a.txt"), "x")).etat, Etat::Arrete);
    assert!(!b.chemin("a.txt").exists());
    b.m.reprendre();
    assert_eq!(b.fait(creer(b.p("a.txt"), "x")).etat, Etat::Fait);
}

#[test]
fn stop_arrete_une_copie_en_cours_et_nettoie() {
    let b = Banc::nouveau(Reponse::Oui);
    std::fs::create_dir(b.chemin("gros")).unwrap();
    for i in 0..60 { std::fs::write(b.chemin(&format!("gros/{i}.txt")), vec![b'a'; 4 << 20]).unwrap(); }
    let (m, cible) = (b.m.clone(), b.chemin("copie"));
    let fil = std::thread::spawn(move || {
        while !cible.exists() { std::hint::spin_loop(); }
        m.stop();
    });
    let r = b.fait(Action::Copier { source: b.p("gros"), destination: b.p("copie") });
    fil.join().unwrap();
    assert_eq!(r.etat, Etat::Arrete);
    assert!(!b.chemin("copie").exists(), "la copie commencée est retirée");
    assert_eq!(std::fs::read_dir(b.chemin("gros")).unwrap().count(), 60);
}

#[test]
fn un_agent_ne_peut_que_mettre_en_attente() {
    let b = Banc::nouveau(Reponse::Oui);
    let f = b.ecrire("a.txt", "x");
    let a = Action::SupprimerDefinitivement { chemin: f };
    for _ in 0..3 { assert_eq!(b.m.demander(&a, Origine::Agent("Archiviste".into())).etat, Etat::EnAttente); }
    assert!(b.questions().is_empty() && b.chemin("a.txt").exists());
    // La file survit à un redémarrage, sans doublon.
    let m = Mains::avec_confirmateur(b.m.dossiers().clone(), Box::new(b.faux.clone()));
    let l = m.a_valider();
    assert_eq!(l.len(), 1);
    // Valider depuis l'interface ouvre QUAND MÊME la fenêtre native.
    assert_eq!(m.valider(l[0].numero).etat, Etat::Fait);
    assert_eq!(b.questions(), [Verrou::Suppression]);
    assert!(m.a_valider().is_empty() && !b.chemin("a.txt").exists());
}

#[test]
fn une_seule_fenetre_a_la_fois() {
    struct Compte(Arc<AtomicUsize>, Arc<AtomicUsize>);
    impl Confirmateur for Compte {
        fn demander(&self, _: &Demande) -> Reponse {
            let n = self.0.fetch_add(1, SeqCst) + 1;
            self.1.fetch_max(n, SeqCst);
            std::thread::sleep(std::time::Duration::from_millis(10));
            self.0.fetch_sub(1, SeqCst);
            Reponse::Non
        }
    }
    let (d, max) = (tempfile::tempdir().unwrap(), Arc::new(AtomicUsize::new(0)));
    let m = Mains::avec_confirmateur(Dossiers { racine: d.path().into() }, Box::new(Compte(Arc::default(), max.clone())));
    std::thread::scope(|s| for _ in 0..6 { s.spawn(|| m.demander(&Action::EssaiVerrou { verrou: Verrou::Argent }, Origine::Conversation)); });
    assert_eq!(max.load(SeqCst), 1);
}

#[test]
fn le_journal_ne_contient_ni_nom_ni_contenu() {
    let b = Banc::nouveau(Reponse::Non);
    b.fait(creer(b.p("motdepasse-secret.txt"), "contenu-secret"));
    b.fait(Action::Renommer { source: b.p("motdepasse-secret.txt"), nouveau_nom: "autre-secret.txt".into() });
    b.fait(Action::OuvrirSite { adresse: "https://site-secret.fr".into() });
    b.fait(creer(b.p("x.secret"), "x"));
    b.m.journal.ecrire(Evenement::Note { quoi: "{\"secret\n".repeat(50) });
    let f = std::fs::read_dir(b.m.dossiers().journal()).unwrap().next().unwrap().unwrap().path();
    let t = std::fs::read_to_string(f).unwrap();
    assert_eq!(t.lines().count(), 5);
    assert_eq!(t.lines().take(4).filter(|l| l.contains("secret")).count(), 0, "{t}");
    assert!(t.lines().all(|l| l.len() < 300));
    assert_eq!(b.m.journal.lire(2).len(), 2);
}

#[test]
fn l_ia_ne_peut_pas_inventer_une_action() {
    for j in [
        r#"{"action":"powershell","commande":"del *"}"#,
        r#"{"action":"corbeille","chemin":"C:\\a.txt","accord":true}"#,
        r#"{"action":"ouvrir_fichier","chemin":"C:\\a.txt","sans_question":true}"#,
        r#"{"action":"corbeille"}"#,
    ] { assert!(serde_json::from_str::<Action>(j).is_err(), "{j}"); }
}

/// Un original s'ouvre seulement depuis le dossier des originaux, et jamais s'il peut lancer un programme.
#[test]
fn original_borne() {
    let b = Banc::nouveau(Reponse::Non);
    let o = b.m.dossiers().racine.join("originaux");
    std::fs::create_dir_all(&o).unwrap();
    for n in ["a.pdf", "b.html", "c.exe"] { std::fs::write(o.join(n), "x").unwrap(); }
    b.ecrire("dehors.pdf", "x");
    let dit = |p: PathBuf| b.m.ouvrir_original(&p).unwrap_err().0;
    assert!(dit(b.chemin("dehors.pdf")).contains("plus là"), "un fichier d'ailleurs, même du bon type");
    assert!(dit(PathBuf::from("..")).contains("plus là") && dit(PathBuf::new()).contains("plus là"));
    assert!(dit(o.join("b.html")).contains("peut lancer un programme") && dit(o.join("c.exe")).contains("peut lancer un programme"));
    #[cfg(not(windows))]
    assert!(dit(o.join("a.pdf")).contains("sous Windows"));
}
