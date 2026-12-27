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
« idees » : une phrase complète par idée, dans l'ordre logique. Garde TOUTES ses idées, ses avis, ses doutes, ses chiffres, ses dates et les personnes citées, même les détails. Garde ses mots quand ils sont clairs.\n\
N'ajoute ni idée, ni exemple, ni conseil, ni conclusion.\n\
« titre » : 3 à 7 mots. « critiques » : 0 à 3 questions courtes et franches sur ce qui manque ou ne tient pas dans son raisonnement, en la tutoyant. Ne répète pas ses phrases.";

fn mots(t: &str) -> HashSet<String> { simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| m.chars().count() >= 6).map(|m| m.chars().take(5).collect()).collect() }
/// Les mots longs de la version claire dont le début n'apparaît nulle part dans la pensée de départ.
pub fn ajouts(depart: &str, clair: &str) -> Vec<String> {
    let connus = mots(depart);
    let mut vus = HashSet::new();
    clair.split(|c: char| !c.is_alphanumeric()).filter(|m| m.chars().count() >= 6).filter(|m| { let d: String = simplifier(m).chars().take(5).collect(); !connus.contains(&d) && vus.insert(d) }).map(String::from).collect()
}

fn reunir(v: &serde_json::Value) -> String { v["idees"].as_array().into_iter().flatten().filter_map(|x| x.as_str()).map(|x| x.trim().trim_start_matches(['-', '•']).trim()).filter(|x| !x.is_empty()).map(|x| format!("- {x}")).collect::<Vec<_>>().join("\n") }
/// Les mots de Kayd qui n'ont laissé aucune trace, quand il en manque trop (plus de 4 sur 10), ou un nombre.
fn perdus(depart: &str, clair: &str) -> Option<Vec<String>> {
    let nombres = |t: &str| t.split(|c: char| !c.is_ascii_digit()).filter(|n| !n.is_empty()).map(String::from).collect::<HashSet<_>>();
    let (d, k) = (mots(depart), mots(clair));
    let l = ajouts(clair, depart);
    let n: Vec<String> = nombres(depart).difference(&nombres(clair)).filter(|n| !en_lettres(n, clair)).cloned().collect();
    (l.len() * 10 > d.len().max(1) * 4 || !n.is_empty() || k.is_empty()).then(|| [n, l].concat())
}
fn en_lettres(n: &str, clair: &str) -> bool {
    let l = ["zero", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"];
    let s = simplifier(clair);
    n.parse::<usize>().ok().and_then(|i| l.get(i)).is_some_and(|m| s.split(|c: char| !c.is_alphanumeric()).any(|x| x == *m || (*m == "une" && x == "un")))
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
    let textes = |n: u32| json!({ "type": "array", "items": { "type": "string" }, "minItems": n });
    let f = schema(&[("titre", t), ("idees", textes(2)), ("critiques", textes(0))]);
    let mut v = c.interroger("Rédacteur de pensée", CONSIGNE, texte, &f, 0.2, j).await?;
    // Des idées perdues : une seule nouvelle chance, en disant lesquelles.
    if let Some(m) = perdus(texte, &reunir(&v)) {
        v = c.interroger("Rédacteur de pensée", &format!("{CONSIGNE}\nUn premier essai avait oublié ce qui touche à : {}. N'oublie rien.", m.join(", ")), texte, &f, 0.2, j).await?;
        if let Some(m) = perdus(texte, &reunir(&v)) { return Err(Panne(format!("L'IA locale a perdu une partie de ta pensée ({}) : sa version n'est pas gardée. Tes mots sont toujours là.", m.into_iter().take(5).collect::<Vec<_>>().join(", ")))); }
    }
    // Une phrase dont aucun mot important ne vient de lui est une invention : elle disparaît.
    let clair = reunir(&v).lines().filter(|l| { let n = mots(l).len(); n < 3 || ajouts(texte, l).len() < n }).collect::<Vec<_>>().join("\n");
    let liens = c.passages(texte.chars().take(600).collect(), coeur::memoire::projets::Portee::Libre, |_| true, j).await.into_iter().map(|s| (s.chemin, s.titre));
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
    fn une_idee_perdue_se_voit() {
        let d = "Je veux lancer une chaîne de cuisine, 2 vidéos par semaine, avec le micro de mon frère, avant dimanche.";
        assert!(perdus(d, "- Je veux lancer une chaîne de cuisine.\n- Deux vidéos par semaine.\n- J'utiliserai le micro de mon frère avant dimanche.").is_none());
        assert!(perdus(d, "- Je veux lancer une chaîne de cuisine avec le micro de mon frère avant dimanche, des vidéos par semaine.").unwrap().contains(&"2".to_string()));
        assert!(perdus(d, "- Je veux cuisiner 2 fois.").is_some());
    }
    #[test]
    fn les_ajouts_se_voient() {
        let d = "je pense que mon projet avance pas assez vite, faudrait que je travaille le matin";
        assert!(ajouts(d, "Mon projet n'avance pas assez vite. Je devrais travailler le matin.").iter().all(|m| m == "devrais"));
        assert_eq!(ajouts(d, "Mon projet avance lentement. Embauche un assistant."), ["lentement", "Embauche", "assistant"]);
    }
    #[test]
    fn ses_mots_d_abord() { let n = note("abc", "clair", &["et si ?".into()], &["Projets/A".into()]); assert!(n.starts_with("## Mes mots\n\nabc\n") && n.contains("[[Projets/A]]")); }
}
