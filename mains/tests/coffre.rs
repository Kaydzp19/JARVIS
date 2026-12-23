//! La garde d'écriture : essais de contournement.

use mains::*;

struct Jamais;
impl Confirmateur for Jamais {
    fn demander(&self, _: &Demande) -> Reponse { panic!("aucune fenêtre attendue") }
    fn fermer(&self) {}
}
fn mains() -> (tempfile::TempDir, Mains) {
    let d = tempfile::Builder::new().prefix("essai-coffre-").tempdir_in(dirs::home_dir().unwrap()).unwrap();
    std::fs::create_dir_all(d.path().join("donnees")).unwrap();
    std::fs::create_dir_all(d.path().join("Coffre/.obsidian")).unwrap();
    let m = Mains::avec_confirmateur(Dossiers { racine: d.path().join("donnees") }, Box::new(Jamais));
    m.coffre_choisir(Some(d.path().join("Coffre"))).unwrap();
    (d, m)
}
fn agent() -> Origine { Origine::Agent("Archiviste".into()) }

#[test]
fn un_agent_ne_change_pas_une_note_de_kayd() {
    let (d, m) = mains();
    let f = d.path().join("Coffre/journal.md");
    std::fs::write(&f, "écrit à la main").unwrap();
    let e = empreinte_texte("écrit à la main");
    let r = m.note_ecrire("journal.md", "changé", Some(&e), agent(), "faute corrigée");
    assert_eq!(r.etat, Etat::EnAttente);
    assert_eq!(std::fs::read_to_string(&f).unwrap(), "écrit à la main");
    // Kayd accepte, puis revient en arrière.
    let p = &m.propositions()[0];
    assert_eq!((p.agent.as_str(), p.raison.as_str()), ("Archiviste", "faute corrigée"));
    let r = m.proposition_accepter(p.numero);
    assert_eq!((r.etat, std::fs::read_to_string(&f).unwrap().as_str()), (Etat::Fait, "changé"));
    assert!(m.propositions().is_empty());
    assert!(m.note_de_kayd("journal.md", "changé"));
    assert_eq!(m.annuler(r.annulable.unwrap()).etat, Etat::Fait);
    assert_eq!(std::fs::read_to_string(&f).unwrap(), "écrit à la main");
}

#[test]
fn une_note_d_agent_devient_celle_de_kayd_des_qu_il_y_touche() {
    let (d, m) = mains();
    assert_eq!(m.note_ecrire("JARVIS/idée.md", "v1", None, agent(), "").etat, Etat::Fait);
    assert_eq!(m.note_ecrire("JARVIS/idée.md", "v2", Some(&empreinte_texte("v1")), agent(), "").etat, Etat::Fait);
    assert_eq!(m.note_version("JARVIS/idée.md", m.note_versions("JARVIS/idée.md")[0].numero).unwrap(), "v1");
    std::fs::write(d.path().join("Coffre/JARVIS/idée.md"), "v2 corrigée par moi").unwrap();
    assert_eq!(m.note_ecrire("JARVIS/idée.md", "v3", Some(&empreinte_texte("v2 corrigée par moi")), agent(), "").etat, Etat::EnAttente);
    // Même en trichant sur les majuscules du nom.
    if cfg!(windows) { assert_ne!(m.note_ecrire("jarvis/IDÉE.md", "v3", Some(&empreinte_texte("v2 corrigée par moi")), agent(), "").etat, Etat::Fait); }
}

#[test]
fn jamais_d_ecrasement_ni_de_course() {
    let (d, m) = mains();
    std::fs::write(d.path().join("Coffre/a.md"), "un").unwrap();
    assert_eq!(m.note_ecrire("a.md", "x", None, Origine::Kayd, "").etat, Etat::Echec);
    assert_eq!(m.note_ecrire("a.md", "x", Some(&empreinte_texte("ancien")), Origine::Kayd, "").etat, Etat::Echec);
    assert_eq!(std::fs::read_to_string(d.path().join("Coffre/a.md")).unwrap(), "un");
}

#[test]
fn ne_pas_toucher_et_stop() {
    let (d, m) = mains();
    let t = "---\njarvis: ne pas toucher\n---\nà moi";
    std::fs::write(d.path().join("Coffre/a.md"), t).unwrap();
    assert_eq!(m.note_ecrire("a.md", "x", Some(&empreinte_texte(t)), agent(), "").etat, Etat::Interdit);
    assert!(m.propositions().is_empty());
    m.stop();
    assert_eq!(m.note_ecrire("b.md", "x", None, agent(), "").etat, Etat::Arrete);
    assert!(!m.note_existe("b.md"));
}

#[test]
fn rien_ne_sort_du_coffre() {
    let (d, m) = mains();
    std::fs::create_dir(d.path().join("ailleurs")).unwrap();
    for c in ["../ailleurs/x.md", "..\\ailleurs\\x.md", ".obsidian/x.md", "x.md:flux.md", "script.ps1", "/tmp/.x.md"] {
        assert_eq!(m.note_ecrire(c, "x", None, agent(), "").etat, Etat::Interdit, "{c}");
    }
    let lien = d.path().join("Coffre").join("porte");
    #[cfg(unix)]
    std::os::unix::fs::symlink(d.path().join("ailleurs"), &lien).unwrap();
    #[cfg(windows)]
    assert!(std::process::Command::new("cmd").args(["/c", "mklink", "/J"]).arg(&lien).arg(d.path().join("ailleurs")).output().unwrap().status.success());
    std::fs::write(d.path().join("ailleurs/secret.md"), "secret").unwrap();
    assert_eq!(m.note_ecrire("porte/x.md", "x", None, agent(), "").etat, Etat::Interdit);
    assert!(m.note_lire("porte/secret.md").is_err());
    assert!(m.notes().unwrap().is_empty());
}

#[test]
fn liste_et_corbeille() {
    let (d, m) = mains();
    std::fs::create_dir_all(d.path().join("Coffre/Projets/Un")).unwrap();
    for f in ["b.md", "Projets/Un/a.md", ".obsidian/x.md", "image.png"] { std::fs::write(d.path().join("Coffre").join(f), "x").unwrap(); }
    assert_eq!(m.notes().unwrap().iter().map(|f| f.chemin.as_str()).collect::<Vec<_>>(), ["Projets/Un/a.md", "b.md"]);
    let r = m.note_jeter("b.md");
    assert_eq!(r.etat, Etat::Fait, "{}", r.message);
    assert_eq!(m.annuler(r.annulable.unwrap()).etat, Etat::Fait);
    assert!(m.note_existe("b.md"));
    // Le journal ne dit jamais quelle note.
    assert!(!format!("{:?}", m.journal.lire(50)).contains("Projets"));
}

#[test]
fn l_ecriture_libre_reste_dans_son_dossier() {
    let (d, m) = mains();
    std::fs::create_dir_all(d.path().join("Coffre/Cours")).unwrap();
    std::fs::create_dir_all(d.path().join("Coffre/Cours perso")).unwrap();
    for f in ["Cours/a.md", "Cours perso/a.md"] { std::fs::write(d.path().join("Coffre").join(f), "x").unwrap(); }
    m.ecriture_libre("Rêveur", vec!["Cours".into()]).unwrap();
    let e = empreinte_texte("x");
    assert_eq!(m.note_ecrire("Cours/a.md", "y", Some(&e), agent(), "").etat, Etat::EnAttente, "un autre agent n'en profite pas");
    m.ecriture_libre("Archiviste", vec!["Cours".into()]).unwrap();
    assert_eq!(m.note_ecrire("Cours/a.md", "y", Some(&e), agent(), "").etat, Etat::Fait);
    assert_eq!(m.note_version("Cours/a.md", m.note_versions("Cours/a.md")[0].numero).unwrap(), "x");
    assert_eq!(m.note_ecrire("Cours perso/a.md", "y", Some(&e), agent(), "").etat, Etat::EnAttente);
}
