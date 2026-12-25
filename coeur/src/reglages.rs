use serde::{Deserialize, Serialize};

/// Les réglages de l'IA. Par défaut : tout reste sur le PC.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, deny_unknown_fields)]
pub struct Reglages {
    /// Modèle local de conversation. Vide : le meilleur du banc d'essai, sinon le premier installé.
    pub modele_local: String,
    /// Le forfait Claude peut-il aider ? Coupé tant que Kayd ne l'a pas activé.
    pub claude_actif: bool,
    pub modele_claude: String,
    /// Part du forfait réservée à JARVIS, en %.
    pub part_forfait: f64,
    /// Taille estimée d'une semaine de forfait, en « équivalent dollars » annoncé par Claude Code.
    /// Anthropic ne publie pas ce chiffre : c'est une estimation prudente, réglable. Rien n'est facturé.
    pub semaine_estimee: f64,
    /// Au-delà de cette part du forfait utilisée au total (par Kayd et JARVIS), JARVIS s'abstient.
    pub reserve_kayd: f64,
    /// Retenir le nom des fichiers de tous les disques. Coupé tant que Kayd ne l'a pas permis.
    pub fichiers_actif: bool,
    /// Souris et clavier, quand Kayd écrit « prends la main ». Coupés tant qu'il ne les a pas permis.
    pub souris_active: bool,
    /// La nuit (tri, étude, rêve) de minuit à 5 h 45. Coupée tant que Kayd ne l'a pas activée.
    pub nuit_active: bool,
    /// Sortir le PC de la veille à 23 h 55, et l'y remettre à 6 h.
    pub nuit_reveil: bool,
    /// Un modèle plus gros pour la nuit. Vide : le même que le jour.
    pub modele_nuit: String,
    /// Ce que l'Évaluateur peut faire de ses leçons.
    pub liberte: crate::lecons::Liberte,
    /// Mécanismes coupés dans le Laboratoire (voir `labo`).
    pub coupes: Vec<String>,
    /// Profil Mixte : la part du PC laissée au jeu ou au travail, en %. Le reste est pour l'IA.
    pub part_jeu: u32,
    /// La langue des réponses : « fr » ou « en ».
    pub langue: String,
    /// Taille de la mémoire de conversation du modèle local.
    pub contexte: u32,
}

impl Default for Reglages {
    fn default() -> Self {
        Reglages {
            modele_local: String::new(),
            claude_actif: false,
            modele_claude: "sonnet".into(),
            part_forfait: 15.0,
            semaine_estimee: 20.0,
            reserve_kayd: 85.0,
            fichiers_actif: false,
            souris_active: false,
            nuit_active: false,
            nuit_reveil: false,
            modele_nuit: String::new(),
            liberte: Default::default(),
            coupes: Vec::new(),
            part_jeu: 70,
            langue: "fr".into(),
            contexte: 8192,
        }
    }
}

impl Reglages {
    /// Ramène chaque valeur dans des limites sûres.
    pub fn sains(mut self) -> Self {
        let borne = |v: f64, a: f64, b: f64, d: f64| if v.is_finite() { v.clamp(a, b) } else { d };
        self.part_forfait = borne(self.part_forfait, 0.0, 50.0, 15.0);
        self.semaine_estimee = borne(self.semaine_estimee, 1.0, 1000.0, 20.0);
        self.reserve_kayd = borne(self.reserve_kayd, 10.0, 95.0, 85.0);
        self.coupes.retain(|c| crate::labo::MECANISMES.contains(&c.as_str()));
        self.part_jeu = self.part_jeu.clamp(10, 95);
        if self.langue != "en" { self.langue = "fr".into(); }
        self.contexte = self.contexte.clamp(2048, 65536);
        if !["haiku", "sonnet", "opus"].contains(&self.modele_claude.as_str()) {
            self.modele_claude = "sonnet".into();
        }
        self
    }
}
