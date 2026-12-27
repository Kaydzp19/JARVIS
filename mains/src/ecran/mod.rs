//! La souris et le clavier, sous la surveillance de Kayd.
//!
//! Un clic n'a pas de sens par lui-même : on ne peut pas garantir les 4 verrous comme pour une action définie.
//! D'où des règles plus dures : jamais sans une demande de Kayd, jamais la nuit, jamais pour un agent, toujours un bandeau à l'écran ;
//! certaines fenêtres sont interdites, et tout bouton douteux demande un clic dans la fenêtre de Windows.

mod dicter;
mod juger;
#[cfg(windows)]
mod windows;

pub use dicter::Dictee;

use crate::{Demande, Etat, Evenement, Jeton, Mains, Origine, Refus, Reponse, Verrou};
use serde::{Deserialize, Serialize};
use std::sync::atomic::Ordering::SeqCst;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Rect { pub x: i32, pub y: i32, pub l: i32, pub h: i32 }
impl Rect {
    fn centre(&self) -> (i32, i32) { (self.x + self.l / 2, self.y + self.h / 2) }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Role { Bouton, Lien, Champ, Case, Onglet, Menu, Liste, #[default] Autre }

/// Quelque chose de cliquable, tel que Windows le décrit (pas tel que l'IA le voit).
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Element {
    pub nom: String,
    /// Identifiant, aide, raccourci : ils trahissent parfois ce que le nom cache.
    pub autres: Vec<String>,
    pub role: Role,
    /// Un champ mot de passe.
    pub secret: bool,
    pub lien: Option<String>,
    pub rect: Rect,
}

/// La fenêtre de devant.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Fenetre {
    pub poignee: isize,
    pub titre: String,
    /// Le nom du programme, en minuscules et sans « .exe ».
    pub programme: String,
    pub classe: String,
    /// L'adresse affichée par un navigateur.
    pub adresse: Option<String>,
    pub a_nous: bool,
    /// Lancé avec plus de droits que JARVIS (administrateur), ou Windows refuse de le dire.
    pub protege: bool,
}

/// Une photo de la fenêtre, en mémoire seulement : rouge, vert, bleu.
#[derive(Clone, Default)]
pub struct Photo { pub l: u32, pub h: u32, pub rvb: Vec<u8> }

pub struct Vue { pub titre: String, pub programme: String, pub elements: Vec<Element>, pub photo: Option<Photo> }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Touche { Entree, Echap, Tab, Haut, Bas, Gauche, Droite, PagePrecedente, PageSuivante, Debut, Fin, Effacer }

/// Tout ce que la souris et le clavier savent faire. Ni raccourci, ni clic droit, ni glisser.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "geste", rename_all = "snake_case", deny_unknown_fields)]
pub enum Geste {
    /// `numero` : la place dans la dernière [`Vue`], à partir de 1.
    Cliquer { numero: usize },
    DoubleCliquer { numero: usize },
    /// Dans le champ où se trouve déjà le curseur.
    Taper { texte: String },
    Touche { touche: Touche },
    Defiler { bas: bool },
}
impl Geste {
    fn nom(&self) -> &'static str {
        match self { Geste::Cliquer { .. } => "cliquer", Geste::DoubleCliquer { .. } => "double-cliquer", Geste::Taper { .. } => "taper du texte", Geste::Touche { .. } => "appuyer sur une touche", Geste::Defiler { .. } => "faire défiler" }
    }
}

/// Ce qu'il faut savoir faire sur l'écran. Le vrai est dans `windows.rs` ; les tests en ont un faux.
pub trait Ecran: Send + Sync {
    fn devant(&self) -> Option<Fenetre>;
    fn elements(&self, f: &Fenetre) -> Vec<Element>;
    /// Ce qui est vraiment sous ce point, si c'est bien dans cette fenêtre (ou un de ses menus).
    fn sous(&self, f: &Fenetre, x: i32, y: i32) -> Option<Element>;
    /// Le champ où va le clavier.
    fn curseur(&self) -> Option<Element>;
    fn photo(&self, f: &Fenetre) -> Option<Photo>;
    /// Kayd tient Ctrl, Alt ou Windows : une touche deviendrait un raccourci.
    fn raccourci_en_cours(&self) -> bool;
    fn cliquer(&self, x: i32, y: i32, fois: u8) -> bool;
    fn caractere(&self, c: char) -> bool;
    fn touche(&self, t: Touche) -> bool;
    fn molette(&self, bas: bool) -> bool;
    /// Remet la fenêtre devant après une question.
    fn ramener(&self, f: &Fenetre);
    fn bandeau(&self) -> bool;
    /// Le clavier va-t-il vraiment dans du texte ? Sinon, une lettre serait un raccourci : dans certaines pages, « e » archive et « # » supprime.
    fn texte_ici(&self) -> bool { self.curseur().is_some_and(|c| c.role == Role::Champ) }
    /// Écarte le bandeau du point visé.
    fn eviter(&self, _y: i32) {}
}

const DUREE: Duration = Duration::from_secs(10 * 60);
const GESTES: usize = 40;


/// JARVIS tient la souris. Lâchée : le bandeau disparaît.
pub struct Main<'a> {
    mains: &'a Mains,
    jeton: Jeton,
    ecran: Box<dyn Ecran>,
    debut: Instant,
    faits: usize,
    vue: Option<(Fenetre, Vec<Element>)>,
}
impl Drop for Main<'_> {
    fn drop(&mut self) {
        self.mains.prise.store(false, SeqCst);
        self.mains.journal.ecrire(Evenement::Note { quoi: "souris et clavier rendus".into() });
    }
}

/// « Jamais la nuit » : de minuit à 6 h, même si Kayd est là.
pub fn heure_permise(heure: u32) -> bool { heure >= 6 }

impl Mains {
    /// À n'appeler que sur une demande écrite par Kayd, jamais sur une idée de l'IA ou d'un contenu.
    pub fn prendre_la_main(&self) -> Result<Main<'_>, Refus> {
        use chrono::Timelike;
        if !heure_permise(chrono::Local::now().hour()) { return Err(Refus::de("La nuit (minuit à 6 h), je ne touche ni à la souris ni au clavier.")); }
        if crate::veille::inactif_depuis().is_some_and(|d| d > Duration::from_secs(120)) { return Err(Refus::de("Tu n'es pas devant l'écran : je ne prends pas la souris.")); }
        self.prendre(|a| {
            #[cfg(windows)]
            return self::windows::Bureau::ouvrir(a, self::windows::SOURIS).map(|b| Box::new(b) as Box<dyn Ecran>);
            #[cfg(not(windows))]
            { let _ = a; Err(Refus::de("La souris et le clavier ne marchent que sous Windows.")) }
        })
    }
    /// Pour les tests seulement : absent de l'application installée.
    #[cfg(any(test, feature = "essais"))]
    pub fn prendre_la_main_avec(&self, e: Box<dyn Ecran>) -> Result<Main<'_>, Refus> { self.prendre(|_| Ok(e)) }
    /// Le vrai écran, sans regarder l'heure ni la présence. Tests seulement.
    #[cfg(all(windows, any(test, feature = "essais")))]
    pub fn prendre_la_vraie_main(&self) -> Result<Main<'_>, Refus> { self.prendre(|a| self::windows::Bureau::ouvrir(a, self::windows::SOURIS).map(|b| Box::new(b) as Box<dyn Ecran>)) }

    fn prendre<'a>(&'a self, ecran: impl FnOnce(crate::Arret) -> Result<Box<dyn Ecran>, Refus>) -> Result<Main<'a>, Refus> {
        let jeton = self.arret.jeton();
        jeton.verifier()?;
        if self.prise.swap(true, SeqCst) { return Err(Refus::de("Je tiens déjà la souris.")); }
        let ecran = ecran(self.arret.clone()).inspect_err(|_| self.prise.store(false, SeqCst))?;
        self.journal.ecrire(Evenement::Note { quoi: "souris et clavier pris, à ta demande".into() });
        Ok(Main { mains: self, jeton, ecran, debut: Instant::now(), faits: 0, vue: None })
    }
}

/// Le nom d'un champ change parfois avec ce qu'on y écrit ; sa place, rarement.
fn meme_champ(a: &Element, b: &Element) -> bool { a.nom == b.nom || (a.rect.x, a.rect.y) == (b.rect.x, b.rect.y) }

impl Main<'_> {
    fn permis(&self) -> Result<(), Refus> {
        self.jeton.verifier()?;
        if self.debut.elapsed() > DUREE || self.faits >= GESTES { return Err(Refus::de("Trop long : je rends la souris.")); }
        if !self.ecran.bandeau() { return Err(Refus::de("Mon bandeau n'est plus visible : j'arrête.")); }
        Ok(())
    }
    fn devant(&self) -> Result<Fenetre, Refus> {
        let f = self.ecran.devant().ok_or_else(|| Refus::de("Aucune fenêtre devant."))?;
        match juger::interdite(&f) { Some(r) => Err(Refus::de(r)), None => Ok(f) }
    }
    /// Regarde la fenêtre de devant. Une fenêtre interdite n'est même pas photographiée.
    pub fn regarder(&mut self) -> Result<Vue, Refus> {
        self.vue = None;
        self.permis()?;
        let f = self.devant()?;
        let elements = self.ecran.elements(&f);
        let photo = self.ecran.photo(&f);
        // La fenêtre a changé pendant la photo : elle a peut-être pris autre chose.
        if self.devant()?.poignee != f.poignee { return Err(Refus::de("La fenêtre a changé.")); }
        let v = Vue { titre: f.titre.clone(), programme: f.programme.clone(), elements: elements.clone(), photo };
        self.vue = Some((f, elements));
        Ok(v)
    }

    /// Fait un geste. Le message dit à l'IA ce qui s'est passé.
    pub fn faire(&mut self, g: &Geste) -> (Etat, String) {
        let mut verrou = None;
        let (etat, m) = match self.essayer(g, &mut verrou) {
            Ok(()) => (Etat::Fait, "Fait.".to_string()),
            Err(_) if !self.jeton.vivant() => (Etat::Arrete, "Arrêté par STOP.".into()),
            Err((e, r)) => (e, r.0),
        };
        self.faits += 1;
        self.mains.journal.ecrire(Evenement::Action { nom: g.nom().into(), origine: Origine::Conversation, etat, verrou, extension: String::new(), numero: None });
        (etat, m)
    }

    /// La cible, vérifiée maintenant : l'écran a pu bouger depuis la photo.
    fn viser(&self, g: &Geste) -> Result<(Fenetre, Vec<Element>), Refus> {
        let (vue, elements) = self.vue.as_ref().ok_or_else(|| Refus::de("Regarde d'abord l'écran."))?;
        let f = self.devant()?;
        if f.poignee != vue.poignee || f.programme != vue.programme { return Err(Refus::de("La fenêtre a changé : regarde à nouveau.")); }
        let cibles = match g {
            Geste::Cliquer { numero } | Geste::DoubleCliquer { numero } => {
                let e = numero.checked_sub(1).and_then(|i| elements.get(i)).ok_or_else(|| Refus::de("Ce numéro n'existe pas."))?;
                let (x, y) = e.rect.centre();
                self.ecran.eviter(y);
                let s = self.ecran.sous(&f, x, y).ok_or_else(|| Refus::de("Quelque chose cache cet endroit."))?;
                if s.nom != e.nom || s.role != e.role || s.lien != e.lien { return Err(Refus::de("L'écran a bougé : regarde à nouveau.")); }
                if juger::secret(&s) || juger::secret(e) { return Err(Refus::de("C'est un champ mot de passe : je n'y touche jamais.")); }
                vec![e.clone(), s]
            }
            Geste::Taper { texte } => {
                if texte.is_empty() || texte.chars().count() > 1000 || texte.chars().any(char::is_control) { return Err(Refus::de("Texte refusé : une seule ligne, 1 000 caractères au plus.")); }
                vec![self.champ()?]
            }
            Geste::Touche { .. } => {
                let c = self.ecran.curseur().ok_or_else(|| Refus::de("Je ne sais pas où va le clavier."))?;
                if juger::secret(&c) { return Err(Refus::de("C'est un champ mot de passe : je n'y touche jamais.")); }
                vec![]
            }
            Geste::Defiler { .. } => vec![],
        };
        Ok((f, cibles))
    }
    fn champ(&self) -> Result<Element, Refus> {
        let c = self.ecran.curseur().ok_or_else(|| Refus::de("Je ne sais pas où va le clavier."))?;
        if juger::secret(&c) { return Err(Refus::de("C'est un champ mot de passe : je n'y touche jamais.")); }
        if c.role != Role::Champ { return Err(Refus::de("Le curseur n'est pas dans un champ de texte : clique d'abord dedans.")); }
        Ok(c)
    }

    fn essayer(&self, g: &Geste, verrou: &mut Option<Verrou>) -> Result<(), (Etat, Refus)> {
        let interdit = |r| (Etat::Interdit, r);
        self.permis().map_err(interdit)?;
        let (mut f, mut cibles) = self.viser(g).map_err(interdit)?;
        let v = juger::verrous(g, &f, &cibles.iter().collect::<Vec<_>>());
        if let Some((premier, _)) = v.first() {
            *verrou = Some(*premier);
            let quoi = match (g, cibles.first()) { (Geste::Taper { .. } | Geste::Touche { .. } | Geste::Defiler { .. }, _) | (_, None) => "Touche Entrée".to_string(), (_, Some(e)) => format!("« {} »", juger::court(&e.nom)) };
            let d = Demande { verrou: *premier, action: g.nom(), cible: format!("{quoi}\ndans {}", juger::court(&f.titre)), raison: v.iter().map(|x| x.1.as_str()).collect::<Vec<_>>().join(", et ") };
            let r = self.mains.questionner(&d);
            self.jeton.verifier().map_err(|r| (Etat::Arrete, r))?;
            // « Plus tard » n'a pas de sens pour un clic : l'écran aura changé.
            if r != Reponse::Oui { return Err((Etat::Refuse, Refus::de("Kayd a refusé."))); }
            self.ecran.ramener(&f);
            let (f2, c2) = self.viser(g).map_err(interdit)?;
            if juger::verrous(g, &f2, &c2.iter().collect::<Vec<_>>()) != v { return Err(interdit(Refus::de("L'écran a changé pendant la question : rien n'est fait."))); }
            (f, cibles) = (f2, c2);
        }
        for i in 0.. {
            if !self.ecran.raccourci_en_cours() { break; }
            if i == 30 { return Err(interdit(Refus::de("Une touche Ctrl, Alt ou Windows est tenue."))); }
            std::thread::sleep(Duration::from_millis(100));
            self.jeton.verifier().map_err(|r| (Etat::Arrete, r))?;
        }
        self.permis().map_err(interdit)?;
        let rate = || (Etat::Echec, Refus::de("Windows a refusé ce geste."));
        match g {
            Geste::Cliquer { .. } | Geste::DoubleCliquer { .. } => {
                let (x, y) = cibles[0].rect.centre();
                self.ecran.cliquer(x, y, if matches!(g, Geste::Cliquer { .. }) { 1 } else { 2 }).then_some(()).ok_or_else(rate)
            }
            Geste::Touche { touche } => self.ecran.touche(*touche).then_some(()).ok_or_else(rate),
            Geste::Defiler { bas } => self.ecran.molette(*bas).then_some(()).ok_or_else(rate),
            Geste::Taper { texte } => {
                for (i, c) in texte.chars().enumerate() {
                    self.jeton.verifier().map_err(|r| (Etat::Arrete, r))?;
                    // Une page peut déplacer le curseur en cours de route, par exemple vers un mot de passe.
                    if i % 8 == 0 && (self.devant().map_err(interdit)?.poignee != f.poignee || !meme_champ(&self.champ().map_err(interdit)?, &cibles[0])) { return Err(interdit(Refus::de("Le curseur a changé de place : j'arrête d'écrire."))); }
                    if self.ecran.raccourci_en_cours() { return Err(interdit(Refus::de("Une touche Ctrl, Alt ou Windows est tenue : j'arrête d'écrire."))); }
                    if !self.ecran.caractere(c) { return Err(rate()); }
                }
                Ok(())
            }
        }
    }
}
