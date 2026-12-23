//! Réflexion : Kayd écrit une pensée ; l'IA du PC la range plus clairement, à côté, sans jamais la remplacer.
//! Les critiques sont séparées. Les liens vont vers de vraies notes trouvées par la recherche.

use coeur::{nuit::schema, sensible::simplifier, Coeur, Panne};
use mains::Jeton;
use serde::Serialize;
use serde_json::json;
use std::collections::HashSet;

#[derive(Debug, Clone, Serialize)]
pub struct Reflexion { pub titre: String, pub clair: String, pub critiques: Vec<String>, pub liens: Vec<(String, String)>,
    /// Des mots importants de la version claire que Kayd n'avait pas écrits : montrés, pas cachés.
    pub ajouts: Vec<String> }

const CONSIGNE: &str = "On te donne la pensée d'une personne, en vrac. Réécris-la plus clairement, à la première personne, en français simple.\n\
Garde toutes ses idées, son avis et ses doutes. N'ajoute ni idée, ni exemple, ni conseil, ni conclusion. Garde ses mots quand ils sont clairs. Regroupe ce qui va ensemble, avec des tirets si besoin.\n\
« titre » : 3 à 7 mots. « critiques » : 0 à 3 questions courtes et franches sur ce qui manque ou ne tient pas dans son raisonnement. Ne répète pas ses phrases.";

fn mots(t: &str) -> HashSet<String> { simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| m.chars().count() >= 6).map(|m| m.chars().take(5).collect()).collect() }
/// Les mots longs de la version claire dont le début n'apparaît nulle part dans la pensée de départ.
pub fn ajouts(depart: &str, clair: &str) -> Vec<String> {
    let connus = mots(depart);
    let mut vus = HashSet::new();
    clair.split(|c: char| !c.is_alphanumeric()).filter(|m| m.chars().count() >= 6).filter(|m| { let d: String = simplifier(m).chars().take(5).collect(); !connus.contains(&d) && vus.insert(d) }).map(String::from).collect()
}

/// Une critique qui recopie une phrase n'est pas une critique.
fn repete(critique: &str, texte: &str) -> bool {
    let (c, t) = (mots(critique), mots(texte));
    c.len() >= 3 && c.iter().filter(|m| t.contains(*m)).count() * 10 >= c.len() * 9
}

pub async fn eclaircir(c: &Coeur, texte: &str, j: &Jeton) -> Result<Reflexion, Panne> {
    let texte = texte.trim();
    if texte.chars().count() < 40 { return Err(Panne::de("Écris au moins une ou deux phrases.")); }
    if texte.chars().count() > 12_000 { return Err(Panne::de("Trop long pour une seule fois : coupe ta pensée en deux.")); }
    let t = json!({ "type": "string" });
    let v = c.interroger("Rédacteur de pensée", CONSIGNE, texte, &schema(&[("titre", t.clone()), ("clair", t.clone()), ("critiques", json!({ "type": "array", "items": t, "maxItems": 3 }))]), 0.2, j).await?;
    let clair = v["clair"].as_str().unwrap_or("").trim().to_string();
    // Une version bien plus courte a perdu des idées : mieux vaut le dire que la donner.
    if clair.chars().count() * 5 < texte.chars().count() * 2 { return Err(Panne::de("L'IA locale a trop raccourci ta pensée : rien n'est gardé. Réessaie.")); }
    let liens = c.passages(texte.chars().take(600).collect(), coeur::memoire::projets::Portee::Tout, |_| true, j).await.into_iter().map(|s| (s.chemin, s.titre));
    let mut vus = HashSet::new();
    Ok(Reflexion { ajouts: ajouts(texte, &clair), liens: liens.filter(|l| vus.insert(l.0.clone())).take(5).collect(),
        titre: v["titre"].as_str().unwrap_or("Pensée").trim().chars().take(70).collect(), critiques: v["critiques"].as_array().into_iter().flatten().filter_map(|x| Some(x.as_str()?.trim().to_string())).filter(|x| !x.is_empty() && !repete(x, texte) && !repete(x, &clair)).collect(), clair })
}

/// La note : les mots de Kayd d'abord, tels quels.
pub fn note(depart: &str, clair: &str, critiques: &[String], liens: &[String]) -> String {
    let mut t = format!("## Mes mots\n\n{}\n", depart.trim());
    if !clair.trim().is_empty() { t += &format!("\n## Version claire (écrite par l'IA)\n\n{}\n", clair.trim()); }
    if !critiques.is_empty() { t += &format!("\n## Critiques\n\n{}\n", critiques.iter().map(|c| format!("- {c}")).collect::<Vec<_>>().join("\n")); }
    if !liens.is_empty() { t += &format!("\n## Notes proches\n\n{}\n", liens.iter().map(|l| format!("- [[{l}]]")).collect::<Vec<_>>().join("\n")); }
    t
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn les_ajouts_se_voient() {
        let d = "je pense que mon projet avance pas assez vite, faudrait que je travaille le matin";
        assert!(ajouts(d, "Mon projet n'avance pas assez vite. Je devrais travailler le matin.").iter().all(|m| m == "devrais"));
        assert_eq!(ajouts(d, "Mon projet avance lentement. Embauche un assistant."), ["lentement", "Embauche", "assistant"]);
    }
    #[test]
    fn ses_mots_d_abord() { let n = note("abc", "clair", &["et si ?".into()], &["Projets/A".into()]); assert!(n.starts_with("## Mes mots\n\nabc\n") && n.contains("[[Projets/A]]")); }
}
