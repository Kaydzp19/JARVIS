//! Le guichet unique : examiner, demander l'accord s'il le faut, faire, noter au journal.

use crate::action::*;
use crate::adresses::{self, Tapees};
use crate::annuler::{self, Annulable, Inverse, Registre};
use crate::chemins::{self, Lieu, Protections, Zone};
use crate::confirmer::{Confirmateur, FenetreNative, Reponse};
use crate::journal::{Evenement, Journal};
use crate::{corbeille, rangement, Arret, Dossiers, Jeton, Refus};
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Une action verrouillée qui attend la décision de Kayd.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnAttente {
    pub numero: u64,
    pub t: DateTime<Local>,
    pub origine: Origine,
    pub verrou: Verrou,
    pub raison: String,
    pub action: Action,
}

pub struct Mains {
    dossiers: Dossiers,
    prot: Protections,
    confirmateur: Box<dyn Confirmateur>,
    /// Une seule fenêtre de confirmation à la fois.
    guichet: Mutex<()>,
    tapees: Mutex<Tapees>,
    attente: Mutex<Vec<EnAttente>>,
    pub(crate) registre: Registre,
    pub(crate) coffre: crate::coffre::Coffre,
    pub(crate) mcp: crate::mcp_client::Branches,
    pub journal: Journal,
    pub arret: Arret,
    /// Kayd est-il là ? (absent, utilisé, jeu)
    pub presence: std::sync::Arc<crate::presence::Presence>,
    /// La souris est déjà prise.
    pub(crate) prise: std::sync::atomic::AtomicBool,
}

/// Une action examinée, prête à être faite. Construite seulement par `examiner`.
#[derive(Debug, PartialEq)]
struct Plan {
    verrous: Vec<(Verrou, String)>,
    geste: Geste,
}

#[derive(Debug, PartialEq)]
enum Geste {
    CreerDossier(PathBuf),
    CreerFichier(PathBuf),
    Copier(PathBuf, PathBuf),
    Deplacer(PathBuf, PathBuf),
    Corbeille(PathBuf),
    Supprimer(PathBuf),
    Ouvrir(PathBuf),
    OuvrirSite(String),
    Rien,
    Relier(crate::Logiciel, bool),
    Taches(bool),
    MettreAJour(String),
    Installer(crate::logiciels::Connecteur),
    /// L'empreinte lie l'accord à CE programme, ces arguments, ces variables.
    ActiverOutil(String),
    OutilExterieur(String),
}

/// La preuve que Kayd a dit oui à CE plan. Ne se fabrique que dans `obtenir_accord`.
struct Accord(());

impl Mains {
    /// Les vraies mains, avec la vraie fenêtre Windows.
    pub fn ouvrir(dossiers: Dossiers) -> Self {
        Self::construire(dossiers, Box::new(FenetreNative))
    }
    /// Pour les tests seulement : absent de l'application installée.
    #[cfg(any(test, feature = "essais"))]
    pub fn avec_confirmateur(dossiers: Dossiers, c: Box<dyn Confirmateur>) -> Self {
        Self::construire(dossiers, c)
    }
    fn construire(dossiers: Dossiers, confirmateur: Box<dyn Confirmateur>) -> Self {
        Mains {
            prot: Protections::du_pc(&dossiers.racine),
            confirmateur,
            guichet: Mutex::default(),
            tapees: Mutex::default(),
            attente: Mutex::new(rangement::lire_json(&dossiers.racine.join("a_valider.json")).unwrap_or_default()),
            registre: Registre::ouvrir(dossiers.racine.join("annulations.json")),
            coffre: crate::coffre::Coffre::ouvrir(&dossiers.racine),
            mcp: Default::default(),
            journal: Journal::nouveau(dossiers.journal()),
            arret: Arret::default(),
            presence: std::sync::Arc::new(crate::presence::Presence::ouvrir(&dossiers.racine, crate::profils::lire(&dossiers.racine))),
            prise: Default::default(),
            dossiers,
        }
    }
    pub fn dossiers(&self) -> &Dossiers {
        &self.dossiers
    }

    pub(crate) fn protections(&self) -> &Protections {
        &self.prot
    }

    /// Ce que Kayd vient d'écrire : les adresses qu'il tape s'ouvrent sans confirmation.
    /// Ne jamais appeler avec un texte écrit par l'IA ou venu d'un fichier.
    pub fn kayd_ecrit(&self, message: &str) {
        self.tapees.lock().unwrap_or_else(|p| p.into_inner()).noter(message);
    }

    pub fn stop(&self) {
        self.arret.stop();
        self.confirmateur.fermer();
        self.mcp.tout_fermer();
        self.journal.ecrire(Evenement::Stop);
    }
    pub fn reprendre(&self) {
        if self.arret.est_arrete() {
            self.arret.reprendre();
            self.journal.ecrire(Evenement::Reprise);
        }
    }

    /// Demande une action. Peut attendre longtemps (fenêtre de confirmation) : à appeler hors du fil de l'interface.
    pub fn demander(&self, action: &Action, origine: Origine) -> Resultat {
        self.demander_avec(action, origine, &self.arret.jeton())
    }
    /// Pareil, avec le jeton du travail en cours : un STOP pressé entre-temps l'arrête aussi.
    pub fn demander_avec(&self, action: &Action, origine: Origine, jeton: &Jeton) -> Resultat {
        let mut verrou = None;
        let (etat, message, annulable) = match self.traiter(action, &origine, jeton, &mut verrou) {
            Ok((m, a)) => (Etat::Fait, m, a),
            Err((_, _)) if !jeton.vivant() => (Etat::Arrete, "Arrêté par STOP.".into(), None),
            Err((e, r)) => (e, r.0, None),
        };
        let extension = match action {
            Action::OuvrirSite { .. } | Action::OuvrirApplication { .. } | Action::EssaiVerrou { .. } | Action::EffacerBrique { .. } | Action::RelierClaude { .. } | Action::TachesCarte { .. } | Action::ActiverOutil { .. } | Action::OutilExterieur { .. } => String::new(),
            a => { let e = chemins::extension(Path::new(a.cible().lines().next().unwrap_or(""))); if e.len() <= 5 { e } else { "autre".into() } }
        };
        // Le nom du serveur et de l'outil, jamais ce qu'on lui a envoyé. Un nom inventé par l'IA n'est pas noté.
        let nom = match action {
            Action::OutilExterieur { serveur, outil, .. } if !matches!(etat, Etat::Interdit | Etat::Arrete) && crate::mcp_client::nom_d_outil(outil) => format!("{} ({serveur} · {outil})", action.nom()),
            a => a.nom().into(),
        };
        self.journal.ecrire(Evenement::Action { nom, origine, etat, verrou, extension, numero: annulable });
        Resultat { etat, message, annulable }
    }

    fn traiter(&self, action: &Action, origine: &Origine, jeton: &Jeton, verrou: &mut Option<Verrou>) -> Result<(String, Option<u64>), (Etat, Refus)> {
        jeton.verifier().map_err(|r| (Etat::Arrete, r))?;
        if matches!(action, Action::ActiverOutil { .. }) && *origine != Origine::Kayd { return Err((Etat::Interdit, Refus::de("Toi seul peux autoriser un outil extérieur."))); }
        let plan = self.examiner(action).map_err(|r| (Etat::Interdit, r))?;
        *verrou = plan.verrous.first().map(|v| v.0);
        let accord = if plan.verrous.is_empty() { None } else {
            if matches!(origine, Origine::Agent(_)) {
                self.mettre_en_attente(action, origine, &plan).map_err(|r| (Etat::Echec, r))?;
                return Err((Etat::EnAttente, Refus::de("Rangé dans « À valider ».")));
            }
            let a = self.obtenir_accord(action, origine, &plan, jeton)?;
            // Pendant que la fenêtre était ouverte, quelqu'un a pu changer un dossier en raccourci : on réexamine.
            if self.examiner(action).map_err(|r| (Etat::Interdit, r))? != plan {
                return Err((Etat::Interdit, Refus::de("Quelque chose a changé pendant la question : rien n'est fait.")));
            }
            Some(a)
        };
        jeton.verifier().map_err(|r| (Etat::Arrete, r))?;
        self.faire(action, plan, accord, jeton).map_err(|r| (Etat::Echec, r))
    }

    fn obtenir_accord(&self, action: &Action, origine: &Origine, plan: &Plan, jeton: &Jeton) -> Result<Accord, (Etat, Refus)> {
        let _un_a_la_fois = self.guichet.lock().unwrap_or_else(|p| p.into_inner());
        for (verrou, raison) in &plan.verrous {
            let d = Demande { verrou: *verrou, action: action.nom(), cible: self.cible_reelle(action, plan), raison: raison.clone() };
            // STOP pendant l'attente derrière une autre fenêtre : celle-ci ne s'ouvre pas.
            jeton.verifier().map_err(|r| (Etat::Arrete, r))?;
            let r = self.confirmateur.demander(&d);
            // STOP ferme la fenêtre : ce n'est pas « plus tard », la demande est abandonnée.
            jeton.verifier().map_err(|r| (Etat::Arrete, r))?;
            match r {
                Reponse::Oui => {}
                Reponse::Non => return Err((Etat::Refuse, Refus::de("Tu as refusé."))),
                Reponse::PlusTard => {
                    self.mettre_en_attente(action, origine, plan).map_err(|r| (Etat::Echec, r))?;
                    return Err((Etat::EnAttente, Refus::de("Rangé dans « À valider ».")));
                }
            }
        }
        Ok(Accord(()))
    }
    /// Pose une question à Kayd, une seule fenêtre à la fois.
    pub(crate) fn questionner(&self, d: &Demande) -> Reponse {
        let _un_a_la_fois = self.guichet.lock().unwrap_or_else(|p| p.into_inner());
        self.confirmateur.demander(d)
    }
    /// Un geste qui n'est pas une [`Action`], mais qui touche à un verrou : la même fenêtre Windows, et le journal.
    pub fn confirmer(&self, verrou: Verrou, action: &'static str, cible: String, raison: &str) -> bool {
        let oui = self.questionner(&Demande { verrou, action, cible, raison: raison.into() }) == Reponse::Oui;
        self.journal.ecrire(Evenement::Reglage { nom: format!("{action} : {}", if oui { "accepté" } else { "refusé" }) });
        oui
    }
    /// On montre le VRAI chemin, pas celui que l'IA a écrit.
    fn cible_reelle(&self, action: &Action, plan: &Plan) -> String {
        match &plan.geste {
            Geste::CreerDossier(p) | Geste::CreerFichier(p) | Geste::Corbeille(p) | Geste::Supprimer(p) | Geste::Ouvrir(p) => p.to_string_lossy().into_owned(),
            Geste::Copier(a, b) | Geste::Deplacer(a, b) => format!("{}\nvers {}", a.display(), b.display()),
            Geste::OuvrirSite(u) => u.clone(),
            Geste::Relier(..) | Geste::Taches(_) | Geste::MettreAJour(_) | Geste::Installer(_) | Geste::ActiverOutil(_) | Geste::OutilExterieur(_) | Geste::Rien => action.cible(),
        }
    }

    /// Un dossier que Kayd veut faire surveiller : ni réseau, ni Windows, ni données de JARVIS.
    pub fn dossier_permis(&self, chemin: &str) -> Result<PathBuf, Refus> {
        let l = chemins::situer(chemin, &self.prot)?;
        if !l.existe || !l.reel.is_dir() { return Err(Refus::de("Ce dossier est introuvable.")); }
        if matches!(l.zone, Zone::Systeme | Zone::Reseau) { return Err(Refus::de("Ce dossier appartient à Windows, à un programme ou au réseau.")); }
        Ok(l.reel)
    }
    /// Un fichier que l'IA locale peut lire : ni réseau, ni Windows, ni données de JARVIS.
    pub fn peut_lire(&self, chemin: &str) -> Result<PathBuf, Refus> {
        let l = chemins::situer(chemin, &self.prot)?;
        if !l.existe || !l.reel.is_file() { return Err(Refus::de("Fichier introuvable.")); }
        if matches!(l.zone, Zone::Systeme | Zone::Reseau) { return Err(Refus::de("Ce fichier appartient à Windows, à un programme ou au réseau : je ne le lis pas.")); }
        Ok(l.reel)
    }

    /// Kayd veut revoir l'original d'un document. Le dossier de JARVIS reste fermé aux IA : ceci n'est pas une action qu'elles peuvent demander.
    pub fn ouvrir_original(&self, copie: &Path) -> Result<(), Refus> {
        let nom = copie.file_name().ok_or(Refus::de("L'original n'est plus là."))?;
        let p = self.dossiers().racine.join("originaux").join(nom);
        if !std::fs::symlink_metadata(&p).is_ok_and(|m| m.is_file()) { return Err(Refus::de("L'original n'est plus là.")); }
        // Une page web ou un classeur à macros peut lancer quelque chose : à Kayd de l'ouvrir lui-même.
        if !chemins::est_document(&p) { return Err(Refus::de(format!("Ce type de fichier peut lancer un programme : je ne l'ouvre pas moi-même. Il est ici : {}", p.display()))); }
        self.journal.ecrire(Evenement::Note { quoi: "original ouvert".into() });
        ouvrir(&p)
    }

    /// Décide, sans rien toucher : quel geste exact, et quels verrous.
    fn examiner(&self, action: &Action) -> Result<Plan, Refus> {
        let mut verrous: Vec<(Verrou, String)> = Vec::new();
        let mut verrou = |v: Verrou, r: &str| if !verrous.iter().any(|x| x.0 == v) { verrous.push((v, r.into())) };
        let situer = |c: &str| chemins::situer(c, &self.prot);
        let existant = |c: &str| situer(c).and_then(|l| if l.existe { Ok(l) } else { Err(Refus::de("Introuvable.")) });
        const SYS: &str = "ce dossier appartient à Windows ou à un programme";
        const CODE: &str = "ce type de fichier peut lancer un programme";
        // Toucher à un élément déjà en place
        let sur_place = |l: &Lieu, verrou: &mut dyn FnMut(Verrou, &str)| match l.zone {
            Zone::Systeme => verrou(Verrou::Systeme, SYS),
            Zone::Reseau => verrou(Verrou::Exterieur, "ce fichier est sur le réseau"),
            _ => {}
        };
        // Écrire à un endroit, en venant de `depuis`
        let vers = |l: &Lieu, depuis: Option<Zone>, verrou: &mut dyn FnMut(Verrou, &str)| match l.zone {
            Zone::Systeme => verrou(Verrou::Systeme, SYS),
            Zone::Reseau => verrou(Verrou::Exterieur, "ce dossier est sur le réseau"),
            Zone::Synchro if depuis != Some(Zone::Synchro) => verrou(Verrou::Exterieur, "ce dossier est synchronisé en ligne"),
            _ => {}
        };
        let nouveau = |c: &str| -> Result<Lieu, Refus> {
            let l = situer(c)?;
            if l.existe { return Err(Refus::de("Ce nom existe déjà : rien n'est écrasé.")); }
            if !l.reel.parent().is_some_and(Path::is_dir) { return Err(Refus::de("Le dossier d'arrivée n'existe pas.")); }
            Ok(l)
        };
        let geste = match action {
            Action::CreerDossier { chemin } => {
                let l = nouveau(chemin)?;
                vers(&l, None, &mut verrou);
                Geste::CreerDossier(l.reel)
            }
            Action::CreerFichier { chemin, contenu } => {
                if contenu.len() > 5_000_000 { return Err(Refus::de("Fichier trop gros.")); }
                let l = nouveau(chemin)?;
                vers(&l, None, &mut verrou);
                if !chemins::est_texte(&l.reel) { verrou(Verrou::Systeme, CODE); }
                Geste::CreerFichier(l.reel)
            }
            Action::Copier { source, destination } | Action::Deplacer { source, destination } => {
                let deplacer = matches!(action, Action::Deplacer { .. });
                let s = existant(source)?;
                // « vers Documents » veut dire : dans Documents, avec le même nom.
                let d = match situer(destination)? {
                    d if d.existe && d.reel.is_dir() => nouveau(&d.reel.join(s.reel.file_name().unwrap_or_default()).to_string_lossy())?,
                    _ => nouveau(destination)?,
                };
                if chemins::dans(&d.reel, &s.reel) { return Err(Refus::de("Un dossier ne peut pas aller dans lui-même.")); }
                if deplacer || s.zone == Zone::Reseau { sur_place(&s, &mut verrou); }
                vers(&d, Some(s.zone), &mut verrou);
                if s.reel.is_file() && change_en_code(&s.reel, &d.reel) { verrou(Verrou::Systeme, CODE); }
                if deplacer { Geste::Deplacer(s.reel, d.reel) } else { Geste::Copier(s.reel, d.reel) }
            }
            Action::Renommer { source, nouveau_nom } => {
                chemins::verifier_nom(nouveau_nom)?;
                let s = existant(source)?;
                let d = s.reel.with_file_name(nouveau_nom);
                let l = situer(&d.to_string_lossy())?;
                // Changer seulement les majuscules est permis : c'est le même fichier.
                let casse = l.existe && d.to_string_lossy().to_lowercase() == s.reel.to_string_lossy().to_lowercase();
                if l.existe && !casse { return Err(Refus::de("Ce nom existe déjà : rien n'est écrasé.")); }
                sur_place(&s, &mut verrou);
                if s.reel.is_file() && change_en_code(&s.reel, &d) { verrou(Verrou::Systeme, CODE); }
                Geste::Deplacer(s.reel, d)
            }
            Action::Corbeille { chemin } => {
                let l = existant(chemin)?;
                sur_place(&l, &mut verrou);
                match corbeille::impossible(&l.reel) {
                    Some(r) => { verrou(Verrou::Suppression, r); Geste::Supprimer(l.reel) }
                    None => Geste::Corbeille(l.reel),
                }
            }
            Action::SupprimerDefinitivement { chemin } => {
                let l = existant(chemin)?;
                sur_place(&l, &mut verrou);
                verrou(Verrou::Suppression, "ce sera impossible à annuler");
                Geste::Supprimer(l.reel)
            }
            Action::OuvrirFichier { chemin } => {
                let l = existant(chemin)?;
                if l.zone == Zone::Reseau { sur_place(&l, &mut verrou); }
                if !l.reel.is_dir() && !chemins::est_document(&l.reel) { verrou(Verrou::Systeme, CODE); }
                Geste::Ouvrir(l.reel)
            }
            Action::OuvrirSite { adresse } => {
                let u = adresses::lire(adresse)?;
                if let Some((v, r)) = adresses::verrou(&u, &self.tapees.lock().unwrap_or_else(|p| p.into_inner())) { verrou(v, r); }
                Geste::OuvrirSite(u.to_string())
            }
            Action::OuvrirApplication { nom } => {
                let a = crate::disques::choisir(crate::disques::applications(), nom).map_err(Refus::de)?;
                if a.sensible { verrou(Verrou::Systeme, "ce programme peut changer Windows"); }
                Geste::Ouvrir(a.raccourci)
            }
            Action::RelierClaude { logiciel, actif } => {
                verrou(Verrou::Systeme, "le fichier de réglages d'un autre logiciel va changer (sauvegardé avant)");
                Geste::Relier(*logiciel, *actif)
            }
            Action::TachesCarte { actif } => {
                verrou(Verrou::Systeme, "ces tâches ont les droits administrateur ; Windows te demandera aussi son accord");
                Geste::Taches(*actif)
            }
            Action::MettreAJour { version } => {
                crate::maj::pret(&self.dossiers().racine, version)?;
                verrou(Verrou::Systeme, "un programme va être installé ; son empreinte est celle annoncée sur la page du projet");
                Geste::MettreAJour(version.clone())
            }
            Action::Installer { logiciel } => {
                verrou(Verrou::Systeme, "un logiciel va être installé ; dire oui, c'est aussi accepter ses conditions d'utilisation");
                Geste::Installer(*logiciel)
            }
            Action::ActiverOutil { id, nom, commande } => {
                let e = self.mcp_activable(id, nom, commande)?;
                verrou(Verrou::Systeme, "ce programme ou ce site n'est pas fait par JARVIS : il pourra voir et faire ce que tu lui demandes, et plus. Dis oui seulement si tu lui fais confiance");
                Geste::ActiverOutil(e)
            }
            Action::OutilExterieur { serveur, outil, arguments } => {
                let (droit, e) = self.mcp_permis(serveur, outil, arguments)?;
                if droit != crate::mcp_client::Droit::Libre && action.cible().lines().count() > crate::confirmer::LIGNES { return Err(Refus::de("C'est trop long pour être montré en entier : rien n'est parti.")); }
                if droit != crate::mcp_client::Droit::Libre { verrou(Verrou::Exterieur, "ceci sort de JARVIS vers un outil que tu as ajouté"); }
                Geste::OutilExterieur(e)
            }
            Action::EffacerBrique { .. } => {
                verrou(Verrou::Suppression, "ces données ne pourront pas revenir");
                Geste::Rien
            }
            Action::EssaiVerrou { verrou: v } => {
                verrou(*v, "c'est un essai de ce verrou");
                Geste::Rien
            }
        };
        Ok(Plan { verrous, geste })
    }

    /// Fait le geste. Un plan verrouillé sans accord ne passe pas, quoi qu'il arrive au-dessus.
    fn faire(&self, action: &Action, plan: Plan, accord: Option<Accord>, jeton: &Jeton) -> Result<(String, Option<u64>), Refus> {
        if !plan.verrous.is_empty() && accord.is_none() {
            return Err(Refus::de("Accord manquant."));
        }
        let garder = |titre: String, i: Inverse| Some(self.registre.ajouter(titre, i));
        let nom = |p: &Path| p.file_name().unwrap_or_default().to_string_lossy().into_owned();
        Ok(match plan.geste {
            Geste::CreerDossier(p) => {
                std::fs::create_dir(&p)?;
                let n = garder(format!("Dossier créé : {}", nom(&p)), Inverse::Retirer { empreinte: annuler::empreinte(&p), chemin: p });
                ("Dossier créé.".into(), n)
            }
            Geste::CreerFichier(p) => {
                let Action::CreerFichier { contenu, .. } = action else { return Err(Refus::de("Plan incohérent.")) };
                let mut f = std::fs::OpenOptions::new().write(true).create_new(true).open(&p)?;
                f.write_all(contenu.as_bytes())?;
                f.sync_all()?;
                drop(f);
                let n = garder(format!("Fichier créé : {}", nom(&p)), Inverse::Retirer { empreinte: annuler::empreinte(&p), chemin: p });
                ("Fichier créé.".into(), n)
            }
            Geste::Copier(s, d) => {
                copier(&s, &d, jeton)?;
                let n = garder(format!("Copie : {}", nom(&d)), Inverse::Retirer { empreinte: annuler::empreinte(&d), chemin: d });
                ("Copié.".into(), n)
            }
            Geste::Deplacer(s, d) => {
                deplacer(&s, &d, jeton)?;
                let renomme = matches!(action, Action::Renommer { .. });
                let n = garder(format!("{} : {}", if renomme { "Renommé" } else { "Déplacé" }, nom(&d)), Inverse::Remettre { de: d, vers: s });
                (if renomme { "Renommé." } else { "Déplacé." }.into(), n)
            }
            Geste::Corbeille(p) => {
                let quand = jeter(&p)?;
                let n = garder(format!("À la corbeille : {}", nom(&p)), Inverse::SortirDeLaCorbeille { original: p, supprime: quand });
                ("Mis à la corbeille.".into(), n)
            }
            Geste::Supprimer(p) => {
                // Un raccourci ou une jonction est retiré sans toucher à ce qu'il vise (std::fs s'en charge).
                if std::fs::symlink_metadata(&p)?.is_dir() { std::fs::remove_dir_all(&p)? } else { std::fs::remove_file(&p)? }
                ("Supprimé définitivement.".into(), None)
            }
            Geste::Ouvrir(p) => { ouvrir(&p)?; ("Ouvert.".into(), None) }
            Geste::OuvrirSite(u) => { lancer(&u)?; ("Site ouvert.".into(), None) }
            Geste::Relier(l, actif) => { crate::relier::relier(l, actif, &self.dossiers().sauvegardes())?; (format!("{} : {}. Ferme et rouvre-le pour qu'il le voie.", l.nom(), if actif { "branché" } else { "débranché" }), None) }
            Geste::Taches(actif) => { crate::profils::installer(actif)?; (if actif { "Tâches installées." } else { "Tâches enlevées." }.into(), None) }
            Geste::MettreAJour(v) => { crate::maj::lancer(&self.dossiers().racine, &v)?; ("JARVIS se ferme, s'installe et se rouvre. Compte une à deux minutes.".into(), None) }
            Geste::Installer(l) => { crate::logiciels::installer(l, jeton)?; (format!("{} est installé.", l.nom()), None) }
            Geste::ActiverOutil(e) => { let Action::ActiverOutil { id, .. } = action else { return Err(Refus::de("Plan incohérent.")) }; (self.mcp_activer(id, &e, jeton)?, None) }
            Geste::OutilExterieur(e) => { let Action::OutilExterieur { serveur, outil, arguments } = action else { return Err(Refus::de("Plan incohérent.")) }; (self.mcp_appeler(serveur, outil, arguments, &e, jeton)?, None) }
            Geste::Rien if matches!(action, Action::EffacerBrique { .. }) => ("Accord donné.".into(), None),
            Geste::Rien => ("Essai réussi : ce verrou t'a demandé ton accord, et rien n'a été fait.".into(), None),
        })
    }

    // ---------- Annuler ----------

    pub fn annulables(&self) -> Vec<Annulable> {
        self.registre.liste()
    }
    pub fn annuler(&self, numero: u64) -> Resultat {
        let r = self.registre.trouver(numero).ok_or_else(|| Refus::de("Cette action ne s'annule plus."))
            .and_then(|a| self.defaire(&a.inverse));
        let etat = if r.is_ok() { Etat::Fait } else { Etat::Echec };
        if r.is_ok() { self.registre.oublier(numero); }
        self.journal.ecrire(Evenement::Annulation { numero, etat });
        Resultat { etat, message: r.map_or_else(|e| e.0, |_| "Annulé.".into()), annulable: None }
    }
    fn defaire(&self, i: &Inverse) -> Result<(), Refus> {
        let jeton = self.arret.jeton();
        jeton.verifier()?;
        // Le registre est un simple fichier : ses chemins repassent par les mêmes contrôles.
        let sain = |p: &Path| -> Result<(), Refus> {
            let l = chemins::situer(&p.to_string_lossy(), &self.prot)?;
            if l.reel == p { Ok(()) } else { Err(Refus::de("Ce chemin mène ailleurs maintenant.")) }
        };
        match i {
            Inverse::Retirer { chemin, empreinte } => {
                // Une image collée dans une note : le coffre peut être celui de JARVIS, interdit aux autres actions.
                if !chemins::dans(chemin, &self.coffre()) { sain(chemin)?; }
                if std::fs::symlink_metadata(chemin).is_err() { return Err(Refus::de("Il n'est plus là.")); }
                if annuler::empreinte(chemin) != *empreinte { return Err(Refus::de("Il a été modifié depuis : je n'y touche pas.")); }
                if corbeille::impossible(chemin).is_some() { return Err(Refus::de("Ce disque n'a pas de corbeille : retire-le toi-même.")); }
                jeter(chemin).map(|_| ())
            }
            Inverse::Remettre { de, vers } => { sain(de)?; sain(vers)?; deplacer(de, vers, &jeton) }
            Inverse::Note { chemin, empreinte, version } => self.defaire_note(chemin, empreinte, *version),
            Inverse::Deplacement { fichiers, textes, vider } => self.defaire_deplacement(fichiers, textes, *vider),
            // Une note de JARVIS vit dans son dossier, interdit aux autres actions : le coffre a son propre contrôle.
            Inverse::SortirDeLaCorbeille { original, supprime } => { if !chemins::dans(original, &self.coffre()) { sain(original)?; } annuler::sortir_de_la_corbeille(original, *supprime) }
        }
    }

    // ---------- À valider ----------

    fn mettre_en_attente(&self, action: &Action, origine: &Origine, plan: &Plan) -> Result<(), Refus> {
        let mut l = self.attente.lock().unwrap_or_else(|p| p.into_inner());
        if l.iter().any(|a| a.action == *action) { return Ok(()); }
        if l.len() >= 100 { return Err(Refus::de("« À valider » est plein : décide d'abord des demandes en attente.")); }
        let t = Local::now();
        let numero = l.last().map_or(0, |a| a.numero).max(t.timestamp_millis() as u64) + 1;
        let (verrou, raison) = plan.verrous[0].clone();
        l.push(EnAttente { numero, t, origine: origine.clone(), verrou, raison, action: action.clone() });
        rangement::ecrire_json(&self.dossiers.racine.join("a_valider.json"), &*l)
    }
    pub fn a_valider(&self) -> Vec<EnAttente> {
        self.attente.lock().unwrap_or_else(|p| p.into_inner()).clone()
    }
    /// Kayd choisit « Valider » : la fenêtre native s'ouvre quand même (une page piégée pourrait simuler ce clic).
    pub fn valider(&self, numero: u64) -> Resultat {
        let Some(a) = self.a_valider().into_iter().find(|a| a.numero == numero) else {
            return Resultat { etat: Etat::Echec, message: "Cette demande n'existe plus.".into(), annulable: None };
        };
        let r = self.demander(&a.action, Origine::Kayd);
        if !matches!(r.etat, Etat::EnAttente | Etat::Arrete) { self.retirer_attente(numero); }
        r
    }
    pub fn refuser(&self, numero: u64) {
        if let Some(a) = self.a_valider().into_iter().find(|a| a.numero == numero) {
            self.retirer_attente(numero);
            self.journal.ecrire(Evenement::Action { nom: a.action.nom().into(), origine: a.origine, etat: Etat::Refuse, verrou: Some(a.verrou), extension: String::new(), numero: None });
        }
    }
    fn retirer_attente(&self, numero: u64) {
        let mut l = self.attente.lock().unwrap_or_else(|p| p.into_inner());
        l.retain(|a| a.numero != numero);
        let _ = rangement::ecrire_json(&self.dossiers.racine.join("a_valider.json"), &*l);
    }
}

/// Le nouveau nom transforme-t-il un document en programme ?
fn change_en_code(avant: &Path, apres: &Path) -> bool {
    chemins::extension(avant) != chemins::extension(apres) && !chemins::est_document(apres)
}

/// À la corbeille, puis vérifie que c'est bien arrivé.
pub(crate) fn jeter(p: &Path) -> Result<i64, Refus> {
    let depuis = Local::now().timestamp();
    trash::delete(p).map_err(|_| Refus::de("La corbeille a refusé ce fichier (peut-être ouvert ailleurs)."))?;
    annuler::dans_la_corbeille(p, depuis).ok_or_else(|| Refus::de("Le fichier est parti, mais je ne le retrouve pas dans la corbeille : vérifie-la."))
}

/// Déplace sans jamais écraser. Entre deux disques : copie complète, puis l'original va à la corbeille.
fn deplacer(s: &Path, d: &Path, jeton: &Jeton) -> Result<(), Refus> {
    match renommer_sans_ecraser(s, d) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::CrossesDevices => {
            if corbeille::impossible(s).is_some() { return Err(Refus::de("Ce disque n'a pas de corbeille : je peux copier, pas déplacer.")); }
            copier(s, d, jeton)?;
            jeter(s).map(|_| ())
        }
        Err(e) => Err(e.into()),
    }
}

#[cfg(windows)]
pub(crate) fn renommer_sans_ecraser(s: &Path, d: &Path) -> std::io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    let l = |p: &Path| p.as_os_str().encode_wide().chain([0]).collect::<Vec<u16>>();
    // SAFETY: deux chemins UTF-16 terminés par zéro. Sans option, Windows refuse d'écraser.
    if unsafe { windows_sys::Win32::Storage::FileSystem::MoveFileExW(l(s).as_ptr(), l(d).as_ptr(), 0) } != 0 { Ok(()) } else { Err(std::io::Error::last_os_error()) }
}
#[cfg(not(windows))]
pub(crate) fn renommer_sans_ecraser(s: &Path, d: &Path) -> std::io::Result<()> {
    if std::fs::symlink_metadata(d).is_ok() { return Err(std::io::ErrorKind::AlreadyExists.into()); }
    std::fs::rename(s, d)
}

/// Copie un fichier ou un dossier, sans écraser. STOP l'arrête en route et retire ce qui était commencé.
fn copier(s: &Path, d: &Path, jeton: &Jeton) -> Result<(), Refus> {
    let mut faits: Vec<(PathBuf, bool)> = Vec::new();
    let r = copier_dans(s, d, jeton, &mut faits);
    if r.is_err() {
        // Seulement ce que cette copie vient de créer, du plus profond au plus haut.
        for (p, dossier) in faits.iter().rev() {
            let _ = if *dossier { std::fs::remove_dir(p) } else { std::fs::remove_file(p) };
        }
    }
    r
}
fn copier_dans(s: &Path, d: &Path, jeton: &Jeton, faits: &mut Vec<(PathBuf, bool)>) -> Result<(), Refus> {
    jeton.verifier()?;
    let m = std::fs::symlink_metadata(s)?;
    if m.is_symlink() { return Err(Refus::de("Ce dossier contient un raccourci système : je ne le copie pas.")); }
    if m.is_dir() {
        std::fs::create_dir(d)?;
        faits.push((d.into(), true));
        for e in std::fs::read_dir(s)? {
            let e = e?;
            copier_dans(&e.path(), &d.join(e.file_name()), jeton, faits)?;
        }
        return Ok(());
    }
    let mut de = std::fs::File::open(s)?;
    let mut vers = std::fs::OpenOptions::new().write(true).create_new(true).open(d)?;
    faits.push((d.into(), false));
    let mut bloc = vec![0u8; 1 << 20];
    loop {
        jeton.verifier()?;
        let n = de.read(&mut bloc)?;
        if n == 0 { break; }
        vers.write_all(&bloc[..n])?;
    }
    if let Ok(t) = m.modified() { let _ = vers.set_modified(t); }
    vers.sync_all()?;
    Ok(())
}

fn ouvrir(p: &Path) -> Result<(), Refus> {
    let mut t = p.to_string_lossy().into_owned();
    if p.is_dir() && !t.ends_with('\\') {
        t.push('\\'); // « C:\\outil » sans barre pourrait lancer « C:\\outil.exe »
    }
    lancer(&t)
}

/// Ouvre un document ou une adresse avec l'application choisie dans Windows.
#[cfg(windows)]
fn lancer(cible: &str) -> Result<(), Refus> {
    use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
    let l = |t: &str| t.encode_utf16().chain([0]).collect::<Vec<u16>>();
    // SAFETY: textes UTF-16 terminés par zéro ; ni paramètres ni dossier de travail.
    let r = unsafe { ShellExecuteW(std::ptr::null_mut(), l("open").as_ptr(), l(cible).as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL) };
    if r as isize > 32 { Ok(()) } else { Err(Refus::de("Windows n'a pas pu l'ouvrir.")) }
}
#[cfg(not(windows))]
fn lancer(_: &str) -> Result<(), Refus> {
    Err(Refus::de("Ouvrir marche seulement sous Windows."))
}
