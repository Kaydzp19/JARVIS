//! Images, synchro, iCloud et renommage, sur un coffre jetable.

use mains::*;

struct Jamais;
impl Confirmateur for Jamais {
    fn demander(&self, _: &Demande) -> Reponse { panic!("aucune fenêtre attendue") }
    fn fermer(&self) {}
}
fn mains(fichiers: &[(&str, &str)]) -> (tempfile::TempDir, Mains) {
    let d = tempfile::Builder::new().prefix("essai-notes-").tempdir_in(dirs::home_dir().unwrap()).unwrap();
    std::fs::create_dir_all(d.path().join("donnees")).unwrap();
    std::fs::create_dir_all(d.path().join("Coffre/.obsidian")).unwrap();
    for (c, t) in fichiers { ecrire(&d, c, t.as_bytes()); }
    let m = Mains::avec_confirmateur(Dossiers { racine: d.path().join("donnees") }, Box::new(Jamais));
    m.coffre_choisir(Some(d.path().join("Coffre"))).unwrap();
    (d, m)
}
fn ecrire(d: &tempfile::TempDir, c: &str, t: &[u8]) {
    let f = d.path().join("Coffre").join(c);
    std::fs::create_dir_all(f.parent().unwrap()).unwrap();
    std::fs::write(f, t).unwrap();
}
fn lire(d: &tempfile::TempDir, c: &str) -> String { std::fs::read_to_string(d.path().join("Coffre").join(c)).unwrap_or_else(|_| panic!("{c} absente")) }
fn la(d: &tempfile::TempDir, c: &str) -> bool { d.path().join("Coffre").join(c).exists() }
fn de(l: &[(&str, &str)]) -> Vec<(String, String)> { l.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect() }
const PNG: &[u8] = b"\x89PNG\r\n\x1a\nabc";

#[test]
fn une_image_se_trouve_comme_dans_obsidian() {
    let (d, m) = mains(&[("n.md", ""), ("x/n.md", "")]);
    ecrire(&d, "Images/a.png", PNG);
    ecrire(&d, "x/y/bien plus loin/a.png", b"\x89PNG\r\n\x1a\nloin");
    ecrire(&d, "x/b.png", PNG);
    ecrire(&d, "faux.png", b"MZ programme");
    ecrire(&d, "dessin.svg", b"<svg xmlns='http://www.w3.org/2000/svg'/>");
    std::fs::write(d.path().join("secret.png"), PNG).unwrap();
    for (c, n) in [("a.png", "n.md"), ("A.PNG", "x/n.md"), ("Images/a.png", "x/n.md"), ("../Images/a.png", "x/n.md"), ("b.png", "x/n.md"), ("./b.png", "x/n.md"), ("/x/b.png", "n.md")] { assert_eq!(m.image_du_coffre(c, n).unwrap(), PNG, "{c}"); }
    assert!(m.image_du_coffre("dessin.svg", "n.md").is_ok());
    for c in ["faux.png", "n.md", "../secret.png", "../../secret.png", "x/../../secret.png", "absente.png", "", "./a.png", "C:\\a.png", "/a.png"] { assert!(m.image_du_coffre(c, "n.md").is_err(), "{c}"); }
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(d.path().join("secret.png"), d.path().join("Coffre/lien.png")).unwrap();
        std::os::unix::fs::symlink(d.path(), d.path().join("Coffre/porte")).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(3100));
        for c in ["lien.png", "porte/secret.png"] { assert!(m.image_du_coffre(c, "n.md").is_err(), "{c}"); }
    }
}

#[test]
fn une_image_collee_va_ou_obsidian_la_mettrait() {
    let (d, m) = mains(&[("x/n.md", "")]);
    for (reglage, nom, attendu, lien) in [
        ("{}", "photo.jpeg", "photo.png", "![[photo.png]]"),
        (r#"{"attachmentFolderPath":"/"}"#, "photo.png", "photo 1.png", "![[photo 1.png]]"),
        (r#"{"attachmentFolderPath":"Pièces"}"#, "photo.png", "Pièces/photo.png", "![[Pièces/photo.png]]"),
        (r#"{"attachmentFolderPath":"./"}"#, "seule.png", "x/seule.png", "![[seule.png]]"),
        (r#"{"attachmentFolderPath":"./sous"}"#, "autre.png", "x/sous/autre.png", "![[autre.png]]"),
        (r#"{"attachmentFolderPath":"../../dehors"}"#, "dehors.png", "dehors.png", "![[dehors.png]]"),
        (r#"{"attachmentFolderPath":"P J","useMarkdownLinks":true}"#, "md.png", "P J/md.png", "![](<P J/md.png>)"),
        ("cassé", "a|b#c[1].png", "a b c 1.png", "![[a b c 1.png]]"),
        ("{}", "../../CON.png", "", ""),
    ] {
        ecrire(&d, ".obsidian/app.json", reglage.as_bytes());
        let (r, l) = m.image_coller(PNG, Some(nom), "x/n.md");
        assert_eq!(r.etat, Etat::Fait, "{}", r.message);
        if attendu.is_empty() { assert!(l.unwrap().starts_with("![[Pasted image 20"), "un nom interdit est remplacé"); continue; }
        assert_eq!(l.as_deref(), Some(lien));
        assert!(la(&d, attendu), "{attendu}");
        assert_eq!(m.image_du_coffre(&lien.replace(['!', '[', ']', '(', ')', '<', '>'], ""), "x/n.md").unwrap(), PNG);
    }
    let (r, l) = m.image_coller(PNG, None, "x/n.md");
    let nom = l.unwrap().replace("![[", "").replace("]]", "");
    assert!(nom.starts_with("Pasted image 20") && nom.ends_with(".png") && la(&d, &nom));
    assert_eq!(m.annuler(r.annulable.unwrap()).etat, Etat::Fait);
    assert!(!la(&d, &nom));
    for faux in [&b"MZ"[..], b"<svg/>", b""] { assert_eq!(m.image_coller(faux, None, "x/n.md").0.etat, Etat::Echec); }
}

#[test]
fn rien_n_est_perdu_quand_la_note_change_ailleurs() {
    let base = "un\ndeux\ntrois\nquatre\n";
    let (d, m) = mains(&[("n.md", base)]);
    let r = m.note_synchroniser("n.md", "UN\ndeux\ntrois\nquatre\n", base);
    assert_eq!((r.resultat.etat, r.fusion, r.conflit), (Etat::Fait, None, None));
    // Obsidian a écrit la dernière ligne pendant que Kayd change la première.
    ecrire(&d, "n.md", "un\ndeux\ntrois\nQUATRE\n".as_bytes());
    let r = m.note_synchroniser("n.md", "1\ndeux\ntrois\nquatre\n", base);
    assert_eq!(r.fusion.as_deref(), Some("1\ndeux\ntrois\nQUATRE\n"));
    assert_eq!(lire(&d, "n.md"), "1\ndeux\ntrois\nQUATRE\n");
    // Au même endroit : les deux restent.
    ecrire(&d, "n.md", b"obsidian\n");
    let r = m.note_synchroniser("n.md", "jarvis\n", base);
    let c = r.conflit.unwrap();
    assert!(c.starts_with("n (conflit JARVIS 20") && c.ends_with(").md"), "{c}");
    assert_eq!((lire(&d, "n.md").as_str(), lire(&d, &c).as_str()), ("obsidian\n", "jarvis\n"));
    let r = m.note_synchroniser("n.md", "encore\n", base);
    assert!(r.conflit.is_some_and(|x| x != c && lire(&d, &x) == "encore\n"), "un deuxième conflit n'écrase pas le premier");
    // Supprimée ailleurs : le texte de Kayd est gardé.
    std::fs::remove_file(d.path().join("Coffre/n.md")).unwrap();
    assert_eq!(lire(&d, &m.note_synchroniser("n.md", "sauvé\n", base).conflit.unwrap()), "sauvé\n");
    assert!(!la(&d, "n.md"));
    assert_eq!(m.note_synchroniser("../n.md", "x", "").resultat.etat, Etat::Echec);
}

#[test]
fn ecrire_longtemps_ne_fait_qu_une_version() {
    let (d, m) = mains(&[("n.md", "début")]);
    let mut avant = "début".to_string();
    let mut n = None;
    for i in 0..5 { let t = format!("{avant} {i}"); let r = m.note_synchroniser("n.md", &t, &avant).resultat; assert_eq!(r.etat, Etat::Fait); assert!(n.is_none() || n == r.annulable); n = r.annulable; avant = t; }
    assert_eq!((lire(&d, "n.md").as_str(), m.note_versions("n.md").len()), ("début 0 1 2 3 4", 1));
    // Obsidian passe par là : une nouvelle version, pour pouvoir revenir à la sienne.
    ecrire(&d, "n.md", b"par obsidian");
    let r = m.note_synchroniser("n.md", "par obsidian, puis moi", "par obsidian").resultat;
    assert_eq!(m.note_versions("n.md").len(), 2);
    assert_eq!(m.annuler(r.annulable.unwrap()).etat, Etat::Fait);
    assert_eq!(lire(&d, "n.md"), "par obsidian");
    assert_ne!(m.annuler(n.unwrap()).etat, Etat::Fait, "l'ancienne séance ne remplace pas ce qui est venu après");
}

#[test]
fn une_note_dans_icloud_n_est_ni_perdue_ni_ecrasee() {
    let (d, m) = mains(&[("a.md", "[[b]]"), (".b.md.icloud", "bplist"), ("x/.p.png.icloud", "bplist")]);
    let l = m.notes().unwrap();
    assert_eq!(l.iter().map(|f| (f.chemin.as_str(), f.presence == Presence::PasTelecharge)).collect::<Vec<_>>(), [("a.md", false), ("b.md", true)]);
    assert!(m.note_existe("b.md"));
    assert!(m.note_lire("b.md").unwrap_err().0.contains("iCloud"));
    assert_eq!(m.note_ecrire("b.md", "x", None, Origine::Kayd, "").etat, Etat::Echec);
    assert_eq!(m.note_synchroniser("b.md", "x", "").resultat.etat, Etat::Echec);
    assert!(m.image_du_coffre("p.png", "a.md").unwrap_err().0.contains("iCloud"));
    assert!(m.telecharger("b.md").is_err() && m.telecharger("a.md").is_ok());
    assert_eq!(m.notes_deplacer(&de(&[("b.md", "c.md")])).resultat.etat, Etat::Echec);
    assert_eq!(m.notes_deplacer(&de(&[("a.md", "b.md")])).resultat.etat, Etat::Echec, "la place est prise");
    // La note qui dort peut contenir un lien : on le dit.
    let r = m.notes_deplacer(&de(&[("a.md", "c.md")]));
    assert!(r.resultat.etat == Etat::Fait && r.resultat.message.contains("1 note encore dans iCloud"), "{}", r.resultat.message);
    assert!(!la(&d, "b.md"));
}

#[test]
fn renommer_garde_les_liens_et_s_annule_d_un_bloc() {
    let v = [("Idée.md", "moi, voir [[x/Suite]]"), ("x/Suite.md", "[[Idée|mon idée]] [[Idée#Plan]] ![[Idée]] [z](../Id%C3%A9e.md) `[[Idée]]`\n```\n[[Idée]]\n```"), ("x/Rien.md", "[[Suite]]"), ("p.md", "---\njarvis: ne pas toucher\n---\n[[Idée]]")];
    let (d, m) = mains(&v);
    let r = m.notes_deplacer(&de(&[("Idée.md", "Projets/Grande idée.md")]));
    assert_eq!((r.resultat.etat, r.notes), (Etat::Fait, 1), "{}", r.resultat.message);
    assert!(r.resultat.message.contains("Liens mis à jour dans 1 note.") && r.resultat.message.contains("ne pas toucher"), "{}", r.resultat.message);
    assert_eq!(lire(&d, "x/Suite.md"), "[[Grande idée|mon idée]] [[Grande idée#Plan]] ![[Grande idée]] [z](../Projets/Grande%20idée.md) `[[Idée]]`\n```\n[[Idée]]\n```");
    assert_eq!((lire(&d, "Projets/Grande idée.md").as_str(), lire(&d, "p.md").as_str()), (v[0].1, v[3].1));
    assert!(!la(&d, "Idée.md"));
    assert_eq!(m.annuler(r.resultat.annulable.unwrap()).etat, Etat::Fait);
    for (c, t) in v { assert_eq!(lire(&d, c), t, "{c}"); }

    // Annuler après que Kayd a écrit dans une note citée : son texte reste, seul le lien revient.
    let r = m.notes_deplacer(&de(&[("x/Suite.md", "x/Fin.md")]));
    assert_eq!(lire(&d, "x/Rien.md"), "[[Fin]]");
    ecrire(&d, "x/Rien.md", b"[[Fin]] et ma phrase");
    assert_eq!(m.annuler(r.resultat.annulable.unwrap()).etat, Etat::Fait);
    assert_eq!(lire(&d, "x/Rien.md"), "[[Suite]] et ma phrase");
}

#[test]
fn renommer_n_ecrase_jamais_et_ne_sort_pas() {
    let (d, m) = mains(&[("a.md", "a"), ("b.md", "b"), ("p.md", "---\njarvis: ne pas toucher\n---"), ("i.png", "x")]);
    for (x, y) in [("a.md", "b.md"), ("a.md", "../a.md"), ("a.md", ".obsidian/a.md"), ("a.md", "a.txt"), ("i.png", "i.exe"), ("p.md", "q.md"), ("z.md", "y.md"), ("a.md", "CON.md")] {
        assert_ne!(m.notes_deplacer(&de(&[(x, y)])).resultat.etat, Etat::Fait, "{x} {y}");
    }
    assert_ne!(m.notes_deplacer(&de(&[("a.md", "c.md"), ("b.md", "c.md")])).resultat.etat, Etat::Fait);
    assert_eq!((lire(&d, "a.md").as_str(), lire(&d, "b.md").as_str()), ("a", "b"));
    // Seulement les majuscules.
    assert_eq!(m.notes_deplacer(&de(&[("a.md", "A.md")])).resultat.etat, Etat::Fait);
    assert_eq!(lire(&d, "A.md"), "a");
}

#[test]
fn un_dossier_se_deplace_avec_ses_images_et_ses_versions() {
    let (d, m) = mains(&[("Cours/a.md", "![[Cours/i/p.png]] [[b]]"), ("Cours/b.md", ""), ("Cours perso/c.md", "[[Cours/a]]"), ("n.md", "![](Cours/i/p.png)")]);
    ecrire(&d, "Cours/i/p.png", PNG);
    m.note_ecrire("Cours/b.md", "v2", Some(&empreinte_texte("")), Origine::Kayd, "");
    m.note_ecrire("Cours/agent.md", "de l'agent", None, Origine::Agent("Archiviste".into()), "");
    let r = m.dossier_deplacer("Cours", "Vieux/Cours 1");
    assert_eq!((r.resultat.etat, r.fichiers.len()), (Etat::Fait, 4), "{}", r.resultat.message);
    assert!(!la(&d, "Cours") && la(&d, "Cours perso/c.md"));
    assert_eq!(lire(&d, "Vieux/Cours 1/a.md"), "![[Vieux/Cours 1/i/p.png]] [[b]]");
    assert_eq!((lire(&d, "Cours perso/c.md").as_str(), lire(&d, "n.md").as_str()), ("[[Vieux/Cours 1/a]]", "![](Vieux/Cours%201/i/p.png)"));
    assert_eq!(m.note_versions("Vieux/Cours 1/b.md").len(), 1);
    assert!(!m.note_de_kayd("Vieux/Cours 1/agent.md", "de l'agent"));
    assert_eq!(m.annuler(r.resultat.annulable.unwrap()).etat, Etat::Fait);
    assert!(!la(&d, "Vieux") && la(&d, "Cours/i/p.png"));
    assert_eq!(lire(&d, "Cours/a.md"), "![[Cours/i/p.png]] [[b]]");
}

/// Une note écrite par un vieux programme (« é » sur un octet, UTF-16) garde ses accents quand un lien y est refait.
#[test]
fn les_vieux_codages_gardent_leurs_accents() {
    let (d, m) = mains(&[("A.md", "a")]);
    ecrire(&d, "vieille.md", b"Pos\xe9 l'\xe9t\xe9 \x9cuvre \x80 : [[A]]");
    ecrire(&d, "melee.md", b"d\xc3\xa9j\xc3\xa0 et \xe9 [[A]]");
    ecrire(&d, "seize.md", &[0xffu8, 0xfe].into_iter().chain("Été [[A]]".encode_utf16().flat_map(u16::to_le_bytes)).collect::<Vec<_>>());
    let r = m.notes_deplacer(&de(&[("A.md", "B.md")]));
    assert_eq!((lire(&d, "vieille.md").as_str(), lire(&d, "melee.md").as_str(), lire(&d, "seize.md").as_str()), ("Posé l'été œuvre € : [[B]]", "déjà et é [[B]]", "Été [[B]]"));
    m.annuler(r.resultat.annulable.unwrap());
    assert_eq!(lire(&d, "vieille.md"), "Posé l'été œuvre € : [[A]]");
}
