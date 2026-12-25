//! Chercher : par le sens et par les mots, puis la propagation le long des synapses.
//! Une IA ne lit jamais toutes les notes : seulement les quelques passages choisis ici.

use crate::sensible::simplifier;
use std::collections::HashMap;

/// Les mots qui comptent dans une question (sans accents, sans petits mots).
pub fn mots_utiles(q: &str) -> Vec<String> {
    const VIDES: &[&str] = &["le", "la", "les", "un", "une", "des", "du", "de", "au", "aux", "et", "ou", "est", "sont", "etait", "ai", "as", "ont", "avons", "avez", "que", "qui", "quoi", "dont",
        "dans", "sur", "sous", "pour", "par", "avec", "sans", "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "nos", "vos", "leur", "leurs", "ce", "cet", "cette", "ces", "je", "tu",
        "il", "elle", "on", "nous", "vous", "ils", "elles", "me", "te", "se", "ne", "pas", "plus", "quel", "quelle", "quels", "quelles", "comment", "combien", "pourquoi", "quand", "note", "notes",
        "dit", "dis", "disent", "apre", "apres", "selon", "trouve", "cherche", "moi", "toi", "fait", "faire", "peux", "peut", "etre", "avoir", "deja", "donne", "explique", "parle", "jarvis", "the", "what", "is", "ecrit", "ecris", "y", "a", "en", "ca", "si"];
    let t = simplifier(q);
    let mut l: Vec<String> = Vec::new();
    for m in t.split(|c: char| !c.is_alphanumeric()) {
        // Le pluriel gêne la recherche par début de mot : « budgets » trouve « budget ».
        let m = if m.len() > 4 { m.trim_end_matches(['s', 'x']) } else { m };
        if m.chars().count() < 2 || VIDES.contains(&m) || l.iter().any(|x| x == m) { continue; }
        l.push(m.to_string());
        if l.len() == 16 { break; }
    }
    l
}

/// Ce qu'on ajoute au texte avant de le transformer en vecteur : chaque modèle a sa règle.
pub fn preparer(modele: &str, question: bool, titre: &str, texte: &str) -> String {
    let t = if titre.is_empty() { texte.to_string() } else { format!("{titre}\n{texte}") };
    if modele.starts_with("embeddinggemma") {
        if question { format!("task: search result | query: {texte}") } else { format!("title: {} | text: {texte}", if titre.is_empty() { "none" } else { titre }) }
    } else if modele.starts_with("qwen3-embedding") && question {
        format!("Instruct: Retrieve passages of personal notes that answer the question\nQuery: {texte}")
    } else { t }
}

/// (rien à voir, sûrement lié) : la ressemblance change d'échelle selon le modèle. Mesuré avec tests/memoire.rs.
pub fn echelle(modele: &str) -> (f32, f32) {
    if modele.starts_with("embeddinggemma") { (0.10, 0.50) } else if modele.starts_with("qwen3-embedding") { (0.30, 0.58) } else { (0.40, 0.62) }
}

/// Au-dessus, deux notes parlent du même sujet. Mesuré avec `seuil_des_liens` (tests/memoire.rs) : aucune fausse paire sur 276.
pub fn parentes(modele: &str) -> f32 {
    if modele.starts_with("embeddinggemma") { 0.46 } else if modele.starts_with("qwen3-embedding") { 0.51 } else { 0.62 }
}

pub fn normaliser(mut v: Vec<f32>) -> Vec<f32> {
    let n = v.iter().map(|x| x * x).sum::<f32>().sqrt();
    if n > 0.0 { v.iter_mut().for_each(|x| *x /= n); }
    v
}
pub fn ressemblance(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() { return 0.0; }
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

#[derive(Debug, Clone, PartialEq)]
pub struct Activee {
    pub note: i64,
    pub force: f32,
    /// Trouvée directement, ou atteinte par un lien.
    pub directe: bool,
}

/// L'activation part des notes trouvées et suit les liens, deux sauts au plus, en s'affaiblissant.
/// `voisins` : note → (voisine, force du lien). Les liens archivés n'y sont pas.
pub fn propager(depart: &[(i64, f32)], voisins: &HashMap<i64, Vec<(i64, f32)>>) -> Vec<Activee> {
    let mut a: HashMap<i64, f32> = depart.iter().copied().collect();
    let mut front: Vec<(i64, f32)> = depart.to_vec();
    for _ in 0..2 {
        let mut suite: HashMap<i64, f32> = HashMap::new();
        for (n, f) in &front {
            for (v, p) in voisins.get(n).into_iter().flatten() {
                // Un lien neuf (0,1) passe un cinquième de la force ; un lien très utilisé (1,0) plus de la moitié.
                let g = f * 0.6 * p.sqrt();
                if g >= 0.08 && g > a.get(v).copied().unwrap_or(0.0) { suite.entry(*v).and_modify(|x| *x = x.max(g)).or_insert(g); }
            }
        }
        for (n, f) in &suite { let x = a.entry(*n).or_insert(0.0); *x = x.max(*f); }
        front = suite.into_iter().collect();
    }
    let mut l: Vec<Activee> = a.into_iter().map(|(note, force)| Activee { note, force, directe: depart.iter().any(|d| d.0 == note) }).collect();
    l.sort_by(|x, y| y.force.total_cmp(&x.force).then(x.note.cmp(&y.note)));
    l
}

/// `liens` : la somme des forces de ses liens. `jours` : depuis la dernière modification.
pub fn importance(liens: f32, mots: i64, jours: i64, de_jarvis: bool) -> f32 {
    let l = 1.0 - (-liens * 1.5).exp();
    let m = (mots as f32 / 300.0).min(1.0);
    let f = 0.5f32.powf(jours as f32 / 60.0);
    (0.5 * l + 0.2 * m + 0.3 * f) * if de_jarvis { 0.5 } else { 1.0 }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn l_importance_suit_l_usage() {
        let (forte, seule, vieille, a_moi) = (importance(2.0, 300, 0, false), importance(0.0, 300, 0, false), importance(0.0, 300, 365, false), importance(2.0, 300, 0, true));
        assert!(forte > seule && seule > vieille && a_moi < forte && forte <= 1.0 && vieille > 0.0);
    }
    #[test]
    fn garde_les_mots_qui_comptent() {
        assert_eq!(mots_utiles("Quel est le budget de mes vacances d'été ?"), ["budget", "vacance", "ete"]);
        assert!(mots_utiles("Qui es-tu ?").len() <= 1);
        assert_eq!(mots_utiles("\" OR 1=1 --"), ["or"]);
    }
    #[test]
    fn la_propagation_suit_les_liens_forts() {
        let v = HashMap::from([(1, vec![(2, 1.0), (3, 0.1)]), (2, vec![(1, 1.0), (4, 1.0)]), (3, vec![(1, 0.1), (5, 0.1)])]);
        let l = propager(&[(1, 1.0)], &v);
        assert_eq!(l.iter().map(|a| a.note).collect::<Vec<_>>(), [1, 2, 4, 3]);
        assert!(l[0].directe && !l[1].directe && (l[3].force - 0.19).abs() < 0.01);
    }
}
