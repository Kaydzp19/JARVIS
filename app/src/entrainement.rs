//! L'entraînement vu par l'application : ce que montre la page « Progression ».
use crate::Etat;
use serde_json::Value;

pub async fn vue(e: &Etat, espace: &str) -> Value {
    e.coeur.progression(espace, &|_| Err("L'atelier d'entraînement n'est pas installé.".into())).await
}
