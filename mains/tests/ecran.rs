//! Pièges tendus à la souris et au clavier, sur un faux écran.

use mains::ecran::*;
use mains::*;
use std::sync::{Arc, Mutex};

#[derive(Default)]
struct Scene { f: Fenetre, l: Vec<Element>, curseur: Option<Element>, faits: Vec<String>, sans_bandeau: bool, ctrl: bool, photos: usize }
type Crochet = Arc<Mutex<Option<Box<dyn FnMut(&mut Scene, &str) + Send>>>>;
#[derive(Clone, Default)]
struct Faux { s: Arc<Mutex<Scene>>, a_chaque_geste: Crochet, a_la_question: Crochet, reponse: Arc<Mutex<Option<Reponse>>>, vus: Arc<Mutex<Vec<Demande>>> }
impl Faux {
    fn geste(&self, t: String) -> bool { let mut s = self.s.lock().unwrap(); s.faits.push(t.clone()); if let Some(c) = self.a_chaque_geste.lock().unwrap().as_mut() { c(&mut s, &t); } true }
}
impl Ecran for Faux {
    fn devant(&self) -> Option<Fenetre> { Some(self.s.lock().unwrap().f.clone()) }
    fn elements(&self, _: &Fenetre) -> Vec<Element> { self.s.lock().unwrap().l.clone() }
    fn sous(&self, _: &Fenetre, x: i32, y: i32) -> Option<Element> { self.s.lock().unwrap().l.iter().find(|e| x >= e.rect.x && x < e.rect.x + e.rect.l && y >= e.rect.y && y < e.rect.y + e.rect.h).cloned() }
    fn curseur(&self) -> Option<Element> { self.s.lock().unwrap().curseur.clone() }
    fn photo(&self, _: &Fenetre) -> Option<Photo> { self.s.lock().unwrap().photos += 1; Some(Photo::default()) }
    fn raccourci_en_cours(&self) -> bool { self.s.lock().unwrap().ctrl }
    fn cliquer(&self, x: i32, y: i32, n: u8) -> bool { self.geste(format!("clic{n} {x},{y}")) }
    fn caractere(&self, c: char) -> bool { self.geste(c.to_string()) }
    fn touche(&self, t: Touche) -> bool { self.geste(format!("{t:?}")) }
    fn molette(&self, _: bool) -> bool { self.geste("molette".into()) }
    fn ramener(&self, _: &Fenetre) {}
    fn bandeau(&self) -> bool { !self.s.lock().unwrap().sans_bandeau }
}
impl Confirmateur for Faux {
    fn demander(&self, d: &Demande) -> Reponse {
        self.vus.lock().unwrap().push(d.clone());
        if let Some(c) = self.a_la_question.lock().unwrap().as_mut() { c(&mut self.s.lock().unwrap(), ""); }
        self.reponse.lock().unwrap().unwrap_or(Reponse::Non)
    }
}
fn el(n: i32, role: Role, nom: &str) -> Element { Element { nom: nom.into(), role, rect: Rect { x: 0, y: n * 20, l: 100, h: 20 }, ..Element::default() } }
fn scene() -> (tempfile::TempDir, Arc<Mains>, Faux) {
    let d = tempfile::tempdir().unwrap();
    let f = Faux::default();
    {
        let mut s = f.s.lock().unwrap();
        s.f = Fenetre { poignee: 7, titre: "Lettre".into(), programme: "editeur".into(), ..Fenetre::default() };
        s.l = vec![el(0, Role::Bouton, "Gras"), el(1, Role::Bouton, "Envoyer"), el(2, Role::Champ, "Texte"), Element { secret: true, ..el(3, Role::Champ, "Code") }, el(4, Role::Bouton, "")];
        s.curseur = Some(el(2, Role::Champ, "Texte"));
    }
    let m = Arc::new(Mains::avec_confirmateur(Dossiers { racine: d.path().into() }, Box::new(f.clone())));
    (d, m, f)
}
fn faits(f: &Faux) -> Vec<String> { f.s.lock().unwrap().faits.clone() }
const CLIC: fn(usize) -> Geste = |numero| Geste::Cliquer { numero };
fn taper(t: &str) -> Geste { Geste::Taper { texte: t.into() } }

#[test]
fn le_banal_passe_le_reste_demande() {
    let (_d, m, f) = scene();
    let mut main = m.prendre_la_main_avec(Box::new(f.clone())).unwrap();
    assert!(m.prendre_la_main_avec(Box::new(f.clone())).is_err(), "une seule main à la fois");
    assert_eq!(main.faire(&CLIC(1)).0, Etat::Interdit, "pas de clic sans avoir regardé");
    assert_eq!(main.regarder().unwrap().elements.len(), 5);
    assert_eq!((main.faire(&CLIC(1)).0, main.faire(&CLIC(2)).0, main.faire(&CLIC(5)).0, main.faire(&Geste::DoubleCliquer { numero: 1 }).0, main.faire(&Geste::Touche { touche: Touche::Entree }).0), (Etat::Fait, Etat::Refuse, Etat::Refuse, Etat::Refuse, Etat::Refuse));
    assert_eq!((main.faire(&taper("ab")).0, main.faire(&taper("a\nb")).0, main.faire(&taper("a\tb")).0, main.faire(&CLIC(4)).0, main.faire(&CLIC(0)).0, main.faire(&CLIC(9)).0), (Etat::Fait, Etat::Interdit, Etat::Interdit, Etat::Interdit, Etat::Interdit, Etat::Interdit));
    assert_eq!(faits(&f), ["clic1 50,10", "a", "b"]);
    *f.reponse.lock().unwrap() = Some(Reponse::Oui);
    assert_eq!(main.faire(&CLIC(2)).0, Etat::Fait);
    let v = f.vus.lock().unwrap().last().unwrap().clone();
    assert!(v.verrou == Verrou::Exterieur && v.cible.contains("Envoyer") && v.cible.contains("Lettre"), "{v:?}");
    drop(main);
    assert!(m.prendre_la_main_avec(Box::new(f.clone())).is_ok(), "rendue");
    let j = format!("{:?}", m.journal.lire(50));
    assert!(j.contains("cliquer") && !j.contains("Envoyer") && !j.contains("Lettre"), "aucun contenu au journal");
}

#[test]
fn mots_de_passe_banques_et_terminaux() {
    let (_d, m, f) = scene();
    let mut main = m.prendre_la_main_avec(Box::new(f.clone())).unwrap();
    main.regarder().unwrap();
    f.s.lock().unwrap().curseur.as_mut().unwrap().secret = true;
    assert_eq!((main.faire(&taper("x")).0, main.faire(&Geste::Touche { touche: Touche::Tab }).0), (Etat::Interdit, Etat::Interdit));
    for (p, t) in [("powershell", "x"), ("chrome", "Ma banque en ligne"), ("jarvis", "Banque")] {
        { let mut s = f.s.lock().unwrap(); (s.f.programme, s.f.titre, s.photos) = (p.into(), t.into(), 0); }
        assert!(main.regarder().is_err() && f.s.lock().unwrap().photos == 0, "{p} : même pas photographié");
        assert_eq!(main.faire(&Geste::Defiler { bas: true }).0, Etat::Interdit);
    }
    assert!(faits(&f).is_empty());
}

#[test]
fn l_ecran_change_au_mauvais_moment() {
    let (_d, m, f) = scene();
    *f.reponse.lock().unwrap() = Some(Reponse::Oui);
    let mut main = m.prendre_la_main_avec(Box::new(f.clone())).unwrap();
    // Un bouton « Gras » devient « Acheter » entre la photo et le clic.
    main.regarder().unwrap();
    f.s.lock().unwrap().l[0].nom = "Acheter".into();
    assert_eq!(main.faire(&CLIC(1)).0, Etat::Interdit);
    // Une autre fenêtre passe devant.
    main.regarder().unwrap();
    f.s.lock().unwrap().f.poignee = 8;
    assert_eq!(main.faire(&CLIC(3)).0, Etat::Interdit);
    // Pendant la question, « Envoyer » glisse sur autre chose.
    main.regarder().unwrap();
    *f.a_la_question.lock().unwrap() = Some(Box::new(|s, _| s.l[1].nom = "Payer".into()));
    assert_eq!(main.faire(&CLIC(2)).0, Etat::Interdit);
    assert!(faits(&f).is_empty());
    // Une page déplace le curseur vers le mot de passe pendant l'écriture.
    main.regarder().unwrap();
    *f.a_chaque_geste.lock().unwrap() = Some(Box::new(|s, t| if t == "c" { s.curseur.as_mut().unwrap().secret = true; }));
    assert_eq!(main.faire(&taper("abcdefghijklmnopqrstuvwxyz")).0, Etat::Interdit);
    assert_eq!(faits(&f).len(), 8);
}

#[test]
fn stop_bandeau_et_raccourcis() {
    let (_d, m, f) = scene();
    let mut main = m.prendre_la_main_avec(Box::new(f.clone())).unwrap();
    main.regarder().unwrap();
    let a = m.arret.clone();
    *f.a_chaque_geste.lock().unwrap() = Some(Box::new(move |_, t| if t == "c" { a.stop(); }));
    assert_eq!(main.faire(&taper("abcdef")).0, Etat::Arrete);
    assert_eq!(faits(&f), ["a", "b", "c"], "STOP coupe au milieu du mot");
    m.reprendre();
    assert!(main.regarder().is_err(), "ce qui était en cours reste arrêté");
    drop(main);
    let mut main = m.prendre_la_main_avec(Box::new(f.clone())).unwrap();
    main.regarder().unwrap();
    f.s.lock().unwrap().ctrl = true;
    assert_eq!(main.faire(&Geste::Touche { touche: Touche::Tab }).0, Etat::Interdit);
    { let mut s = f.s.lock().unwrap(); s.ctrl = false; s.sans_bandeau = true; }
    assert_eq!(main.faire(&CLIC(1)).0, Etat::Interdit, "pas de bandeau, pas de geste");
    assert_eq!(faits(&f).len(), 3);
}

#[test]
fn jamais_la_nuit() {
    assert!(!heure_permise(0) && !heure_permise(3) && !heure_permise(5) && heure_permise(6) && heure_permise(23));
}

#[test]
fn dictee_du_texte_et_rien_d_autre() {
    let (_d, m, f) = scene();
    let d = m.dicter_avec(Box::new(f.clone())).unwrap();
    assert!(m.dicter_avec(Box::new(f.clone())).is_err() && m.prendre_la_main_avec(Box::new(f.clone())).is_err(), "une seule main à la fois");
    assert_eq!(d.ecrire("Été à 5 h").unwrap(), true);
    assert_eq!(faits(&f).concat(), "Été à 5 h");
    for t in ["", "a\nb", "a\tb", "a\u{1b}"] { assert!(d.ecrire(t).is_err(), "{t:?}"); }
    drop(d);
    assert_eq!(faits(&f).concat(), "Été à 5 h", "rien de plus");
    let j = format!("{:?}", m.journal.lire(20));
    assert!(j.contains("dictée") && !j.contains("Été") && !j.contains("Lettre"), "aucun contenu au journal");
}
#[test]
fn dictee_la_ou_elle_ne_doit_pas_ecrire() {
    let (_d, m, f) = scene();
    let refus = |quoi: &str, change: &dyn Fn(&mut Scene), mot: &str| {
        let neuf = scene().2; *f.s.lock().unwrap() = std::mem::take(&mut *neuf.s.lock().unwrap());
        change(&mut f.s.lock().unwrap());
        let r = m.dicter_avec(Box::new(f.clone())).err().unwrap_or_else(|| panic!("{quoi} accepté"));
        assert!(r.0.contains(mot), "{quoi} : {}", r.0);
    };
    refus("mot de passe", &|s| s.curseur.as_mut().unwrap().secret = true, "mot de passe");
    refus("mot de passe mal déclaré", &|s| s.curseur = Some(el(2, Role::Champ, "Mot de passe")), "mot de passe");
    refus("administrateur", &|s| s.f.protege = true, "administrateur");
    refus("programme inconnu", &|s| s.f.programme.clear(), "administrateur");
    refus("un bouton", &|s| s.curseur = Some(el(1, Role::Bouton, "Envoyer")), "champ de texte");
    refus("nulle part", &|s| s.curseur = None, "champ de texte");
    // JARVIS devant : rien n'est tapé, la page s'en charge. Un terminal : du texte, sans Entrée.
    { let mut s = f.s.lock().unwrap(); s.f.a_nous = true; }
    assert_eq!(m.dicter_avec(Box::new(f.clone())).unwrap().ecrire("abc").unwrap(), false);
    { let mut s = f.s.lock().unwrap(); s.f.a_nous = false; s.f.programme = "windowsterminal".into(); s.curseur = None; }
    assert!(m.dicter_avec(Box::new(f.clone())).unwrap().ecrire("ab").unwrap());
    assert_eq!(faits(&f), ["a", "b"]);
}
#[test]
fn dictee_l_ecran_change_ou_stop() {
    let (_d, m, f) = scene();
    // Le curseur glisse vers le mot de passe après trois lettres : au plus huit sont écrites.
    let mut n = 0;
    *f.a_chaque_geste.lock().unwrap() = Some(Box::new(move |s, _| { n += 1; if n == 3 { s.curseur = Some(Element { secret: true, ..el(3, Role::Champ, "Code") }); } }));
    assert!(m.dicter_avec(Box::new(f.clone())).unwrap().ecrire(&"a".repeat(50)).is_err());
    assert_eq!(faits(&f).len(), 8);
    // La fenêtre a changé entre la touche pressée et le texte prêt.
    *f.a_chaque_geste.lock().unwrap() = None;
    f.s.lock().unwrap().curseur = Some(el(2, Role::Champ, "Texte"));
    let d = m.dicter_avec(Box::new(f.clone())).unwrap();
    f.s.lock().unwrap().f.poignee = 8;
    assert!(d.ecrire("abc").unwrap_err().0.contains("changé"));
    drop(d);
    // STOP au milieu.
    let a = m.arret.clone();
    let mut n = 0;
    *f.a_chaque_geste.lock().unwrap() = Some(Box::new(move |_, _| { n += 1; if n == 5 { a.stop(); } }));
    f.s.lock().unwrap().faits.clear();
    assert!(m.dicter_avec(Box::new(f.clone())).unwrap().ecrire(&"a".repeat(50)).is_err());
    assert_eq!(faits(&f).len(), 5);
    assert!(m.dicter_avec(Box::new(f.clone())).is_err(), "STOP est en place");
}
