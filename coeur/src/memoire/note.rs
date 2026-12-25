//! Lire une note : son titre, ses liens [[ ]], ses passages.

use crate::sensible::simplifier;

#[derive(Debug, Clone, PartialEq)]
pub struct Passage {
    /// Où il se trouve dans la note (« Section > Sous-section »), vide au début.
    pub section: String,
    pub texte: String,
}

/// Le nom du fichier, comme dans Obsidian.
pub fn titre(chemin: &str) -> String {
    let n = chemin.rsplit('/').next().unwrap_or(chemin);
    n.strip_suffix(".md").or_else(|| n.strip_suffix(".MD")).unwrap_or(n).to_string()
}
/// Le premier dossier, ou « Libre ».
pub fn branche(chemin: &str) -> String {
    chemin.split_once('/').map_or("Libre".into(), |(d, _)| d.to_string())
}
/// Sépare l'en-tête (YAML) du texte.
pub fn sans_entete(t: &str) -> (&str, &str) {
    let Some(r) = t.strip_prefix("---\n").or_else(|| t.strip_prefix("---\r\n")) else { return ("", t) };
    match r.find("\n---") {
        Some(i) => (&r[..i], r[i + 4..].trim_start_matches(['-', '\r', '\n'])),
        None => ("", t),
    }
}

/// Les notes citées : « [[Note#section|autre nom]] » donne « Note ». Le code entre ``` est ignoré.
pub fn liens(t: &str) -> Vec<String> {
    let mut l = Vec::new();
    let mut code = false;
    for ligne in t.lines() {
        if ligne.trim_start().starts_with("```") { code = !code; }
        if code { continue; }
        for m in ligne.split("[[").skip(1) {
            let Some((d, _)) = m.split_once("]]") else { continue };
            let c = d.split(['|', '#', '^']).next().unwrap_or("").trim().trim_end_matches(".md").to_string();
            if !c.is_empty() && !l.contains(&c) { l.push(c); }
        }
    }
    l
}

const CIBLE: usize = 900;

/// Coupe la note en passages d'environ 900 caractères, aux titres puis aux paragraphes, sans rien perdre.
pub fn passages(t: &str) -> Vec<Passage> {
    let (_, corps) = sans_entete(t);
    let (mut l, mut titres, mut bloc, mut code) = (Vec::new(), Vec::<(usize, String)>::new(), String::new(), false);
    let nom = |t: &[(usize, String)]| t.iter().map(|x| x.1.as_str()).collect::<Vec<_>>().join(" > ");
    let mut finir = |bloc: &mut String, titres: &[(usize, String)]| {
        if !bloc.trim().is_empty() { l.push(Passage { section: nom(titres), texte: bloc.trim().to_string() }); }
        bloc.clear();
    };
    for ligne in corps.lines() {
        if ligne.trim_start().starts_with("```") { code = !code; }
        let n = ligne.chars().take_while(|c| *c == '#').count();
        if !code && (1..=6).contains(&n) && ligne.chars().nth(n) == Some(' ') {
            finir(&mut bloc, &titres);
            titres.retain(|x| x.0 < n);
            titres.push((n, ligne[n..].trim().to_string()));
            continue;
        }
        if bloc.chars().count() > CIBLE && (ligne.trim().is_empty() || bloc.chars().count() > CIBLE * 2) { finir(&mut bloc, &titres); }
        // Une ligne très longue est coupée aux phrases.
        if ligne.chars().count() > CIBLE * 2 {
            for phrase in ligne.split_inclusive(['.', '!', '?', ';', ' ']) {
                bloc.push_str(phrase);
                if bloc.chars().count() > CIBLE && phrase.ends_with(['.', '!', '?', ';']) || bloc.chars().count() > CIBLE * 2 { finir(&mut bloc, &titres); }
            }
            bloc.push('\n');
            continue;
        }
        bloc.push_str(ligne);
        bloc.push('\n');
    }
    finir(&mut bloc, &titres);
    l
}

/// Clé de comparaison d'un titre ou d'un chemin.
pub fn cle(t: &str) -> String {
    simplifier(t).trim().replace('\\', "/")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lit_les_liens() {
        let t = "Voir [[Aurore]] et [[Projets/Idée#Suite|l'idée]], ![[photo.png]] [[Aurore]]\n```\n[[code]]\n```\n[[ouvert";
        assert_eq!(liens(t), ["Aurore", "Projets/Idée", "photo.png"]);
    }
    #[test]
    fn coupe_aux_titres_sans_perte() {
        let t = "---\ntitre: x\n---\nIntro\n# A\nun\n## B\ndeux\n# C\ntrois\n```\n# pas un titre\n```";
        let p = passages(t);
        assert_eq!(p.iter().map(|p| p.section.as_str()).collect::<Vec<_>>(), ["", "A", "A > B", "C"]);
        assert!(p[3].texte.contains("# pas un titre"));
        let long = "Une phrase assez longue pour compter. ".repeat(400);
        let p = passages(&long);
        assert!(p.len() > 8 && p.iter().all(|p| p.texte.chars().count() <= CIBLE * 2 + 60));
        let mots = |t: &str| t.split_whitespace().count();
        assert_eq!(p.iter().map(|p| mots(&p.texte)).sum::<usize>(), mots(&long));
    }
}
