//! La porte des projets étanches : tout ce qui leur appartient les rejoint, et ce qui en restait ailleurs s'efface.
//! Rien ne passe dans l'autre sens. Appelé à l'ouverture, au réglage du projet, et avant chaque travail sur les notes.

use crate::{analyse, documents, nuit, Coeur};

impl Coeur {
    pub fn ranger_les_etanches(&self) {
        if self.memoire.etanches().is_empty() { return; }
        documents::ranger_les_etanches(self);
        analyse::ranger_les_etanches(self);
        nuit::Carnet::de(self).sans_les_etanches(self);
    }
}
