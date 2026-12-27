use serde::{Deserialize, Serialize};

/// Tout ce que JARVIS sait faire sur le PC. Rien d'autre n'existe.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "action", rename_all = "snake_case", deny_unknown_fields)]
pub enum Action {
    CreerDossier { chemin: String },
    CreerFichier { chemin: String, contenu: String },
    Copier { source: String, destination: String },
    Deplacer { source: String, destination: String },
    Renommer { source: String, nouveau_nom: String },
    Corbeille { chemin: String },
    SupprimerDefinitivement { chemin: String },
    OuvrirFichier { chemin: String },
    OuvrirSite { adresse: String },
    /// Une application du menu Démarrer, par son nom.
    OuvrirApplication { nom: String },
    /// Brancher la mémoire à Claude Desktop ou Claude Code (ou la débrancher). Jamais proposé à l'IA.
    RelierClaude { logiciel: crate::Logiciel, actif: bool },
    /// Les deux tâches Windows qui changent la limite de la carte graphique. Jamais proposé à l'IA.
    TachesCarte { actif: bool },
    /// Installer une version de JARVIS déjà téléchargée et vérifiée. Jamais proposé à l'IA.
    MettreAJour { version: String },
    /// Installer un logiciel de la liste fermée, par Windows (winget). Jamais proposé à l'IA.
    Installer { logiciel: crate::logiciels::Connecteur },
    /// Autoriser un outil extérieur (serveur MCP) à se lancer. `commande` : ce qui est montré à Kayd, vérifié avant. Jamais proposé à l'IA.
    ActiverOutil { id: String, nom: String, commande: String },
    /// Se servir d'un outil extérieur. Son droit (demander, libre, jamais) est lu dans le registre, pas ici.
    OutilExterieur { serveur: String, outil: String, arguments: serde_json::Value },
    /// Effacer ce qu'une brique a gardé. Demande l'accord, puis `coeur` efface à la prochaine ouverture. Jamais proposé à l'IA.
    EffacerBrique { nom: String },
    /// Essai d'un verrou (premier lancement) : demande l'accord, puis ne fait rien.
    EssaiVerrou { verrou: Verrou },
}

impl Action {
    /// Nom court pour le journal (aucun contenu, aucun nom de fichier).
    pub fn nom(&self) -> &'static str {
        match self {
            Action::CreerDossier { .. } => "créer un dossier",
            Action::CreerFichier { .. } => "créer un fichier",
            Action::Copier { .. } => "copier",
            Action::Deplacer { .. } => "déplacer",
            Action::Renommer { .. } => "renommer",
            Action::Corbeille { .. } => "mettre à la corbeille",
            Action::SupprimerDefinitivement { .. } => "supprimer définitivement",
            Action::OuvrirFichier { .. } => "ouvrir un fichier",
            Action::OuvrirSite { .. } => "ouvrir un site",
            Action::OuvrirApplication { .. } => "ouvrir une application",
            Action::RelierClaude { .. } => "changer les réglages d'un logiciel",
            Action::TachesCarte { .. } => "changer les tâches planifiées",
            Action::MettreAJour { .. } => "changer de version",
            Action::Installer { .. } => "installer un logiciel",
            Action::ActiverOutil { .. } => ACTIVER_OUTIL,
            Action::OutilExterieur { .. } => OUTIL_EXTERIEUR,
            Action::EffacerBrique { .. } => "effacer les données d'une brique",
            Action::EssaiVerrou { .. } => "essai d'un verrou",
        }
    }
    /// Ce que l'action vise, montré à Kayd (fenêtre de confirmation, liste « À valider »). Jamais au journal.
    pub fn cible(&self) -> String {
        match self {
            Action::CreerDossier { chemin }
            | Action::CreerFichier { chemin, .. }
            | Action::Corbeille { chemin }
            | Action::SupprimerDefinitivement { chemin }
            | Action::OuvrirFichier { chemin } => chemin.clone(),
            Action::Copier { source, destination } | Action::Deplacer { source, destination } => {
                format!("{source}\nvers {destination}")
            }
            Action::Renommer { source, nouveau_nom } => format!("{source}\nen {nouveau_nom}"),
            Action::OuvrirSite { adresse } => adresse.clone(),
            Action::OuvrirApplication { nom } => nom.clone(),
            Action::RelierClaude { logiciel, actif } => format!("{} JARVIS {} {}", if *actif { "Brancher" } else { "Débrancher" }, if *actif { "à" } else { "de" }, logiciel.nom()),
            Action::TachesCarte { actif } => format!("{} deux tâches Windows : brider la carte graphique, et la rendre comme avant", if *actif { "Installer" } else { "Enlever" }),
            Action::MettreAJour { version } => format!("Installer JARVIS {version}. JARVIS se ferme, puis se rouvre."),
            Action::Installer { logiciel } => format!("Installer {}, depuis {}", logiciel.nom(), logiciel.origine()),
            Action::ActiverOutil { nom, commande, .. } => format!("{nom}, qui lancera ou appellera :\n{}", en_lignes(commande)),
            Action::OutilExterieur { serveur, outil, arguments } => format!("{outil}, de « {serveur} », avec :\n{}", en_lignes(&arguments.to_string())),
            Action::EffacerBrique { nom } => format!("Tout ce que la brique « {nom} » a gardé. Tes notes ne bougent pas. JARVIS se ferme, puis se rouvre."),
            Action::EssaiVerrou { .. } => "Essai : rien ne sera fait.".into(),
        }
    }
}

pub(crate) const ACTIVER_OUTIL: &str = "autoriser un outil extérieur";
pub(crate) const OUTIL_EXTERIEUR: &str = "utiliser un outil ajouté";
/// Une longue commande, en entier : des lignes de 100 caractères, chacune marquée pour qu'aucune ne passe pour une phrase de JARVIS.
fn en_lignes(t: &str) -> String {
    let c: Vec<char> = t.chars().map(|c| if c == '\n' { ' ' } else { c }).collect();
    c.chunks(100).map(|l| format!("| {}", l.iter().collect::<String>())).collect::<Vec<_>>().join("\n")
}

/// Les 4 seules actions qui demandent un clic de Kayd.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum Verrou {
    Suppression,
    Exterieur,
    Argent,
    Systeme,
}

impl Verrou {
    pub const TOUS: [Verrou; 4] = [Verrou::Suppression, Verrou::Exterieur, Verrou::Argent, Verrou::Systeme];
    pub fn titre(self) -> &'static str {
        match self {
            Verrou::Suppression => "Supprimer définitivement",
            Verrou::Exterieur => "Envoyer vers l'extérieur",
            Verrou::Argent => "Argent ou crypto",
            Verrou::Systeme => "Modifier le système",
        }
    }
}

/// Qui demande l'action. Les verrous sont les mêmes pour tous.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Origine {
    /// Un clic ou une commande de Kayd, comprise par du code.
    Kayd,
    /// L'IA, pendant une conversation : Kayd est devant l'écran.
    Conversation,
    /// Un agent en arrière-plan : une action verrouillée attend dans « À valider ».
    Agent(String),
}

/// Une demande d'accord, telle que montrée dans la fenêtre native.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Demande {
    pub verrou: Verrou,
    pub action: &'static str,
    pub cible: String,
    pub raison: String,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Etat {
    Fait,
    /// Kayd a dit non.
    Refuse,
    /// Rangé dans « À valider ».
    EnAttente,
    /// Interdit même avec un accord (dossier de JARVIS, chemin piégé…).
    Interdit,
    Echec,
    /// STOP a été pressé.
    Arrete,
}

#[derive(Debug, Clone, Serialize)]
pub struct Resultat {
    pub etat: Etat,
    pub message: String,
    /// Numéro à donner à `annuler`, quand l'action s'annule.
    pub annulable: Option<u64>,
}
