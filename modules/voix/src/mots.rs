//! Le mot d'éveil, et ce qui se dit à voix haute. Du code seul.

use coeur::sensible::simplifier;

/// Les façons dont Whisper écrit « Jarvis » quand il l'entend mal.
const ENTENDUS: &[&str] = &["jarvis", "jarvi", "jarvice", "jarvisse", "jarvys", "jervis", "gervis", "djarvis", "djarvi", "charvis", "garvis", "jarviz", "jarvies"];
const AVANT: &[&str] = &["dis", "di", "dit", "10", "hey", "he", "eh", "ok", "okay", "oh", "bonjour", "bonsoir", "salut", "et", "alors", "hello", "hi"];

/// « Dis Jarvis, quelle heure est-il ? » -> « quelle heure est-il ? ». Le nom seul -> texte vide. Pas appelé -> None.
pub fn eveil(texte: &str) -> Option<String> {
    let mut fin = 0;
    let mut avant = 0;
    for m in texte.split_whitespace() {
        let debut = texte[fin..].find(m).map(|i| fin + i)?;
        fin = debut + m.len();
        let n: String = simplifier(m).chars().filter(|c| c.is_alphanumeric()).collect();
        if n.is_empty() { continue; }
        if ENTENDUS.contains(&n.as_str()) { return Some(texte[fin..].trim_start_matches([',', '.', '!', '?', ':', ';', ' ', '…', '-']).trim().to_string()); }
        // « J'ai vu Jarvis hier » : on parle de lui, pas à lui.
        if !AVANT.contains(&n.as_str()) || avant == 2 { return None; }
        avant += 1;
    }
    None
}
/// On sait qu'il est appelé : enlève ce qui ressemble à son nom au début (« 10 harvies ouvre… » -> « ouvre… »), sinon garde tout. Dit aussi si le nom a été lu.
pub fn commande(texte: &str) -> (String, bool) {
    if let Some(t) = eveil(texte) { return (t, true); }
    let mut fin = 0;
    for m in texte.split_whitespace().take(3) {
        let Some(i) = texte[fin..].find(m) else { break };
        fin += i + m.len();
        let n: String = simplifier(m).chars().filter(|c| c.is_alphabetic()).collect();
        // « Dijervis » : les deux mots collés.
        let colle = n.len() > 6 && n.is_char_boundary(n.len() - 6) && distance(&n[n.len() - 6..], "jarvis") <= 1;
        if n.len() > 3 && distance(&n, "jarvis") <= 2 || colle { return (texte[fin..].trim_start_matches(|c: char| !c.is_alphanumeric()).trim().to_string(), true); }
    }
    (texte.trim().to_string(), false)
}
/// Combien de lettres à changer pour passer d'un mot à l'autre.
fn distance(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut l: Vec<usize> = (0..=b.len()).collect();
    for (i, x) in a.chars().enumerate() {
        let mut coin = l[0];
        l[0] = i + 1;
        for (j, y) in b.iter().enumerate() { let v = (l[j] + 1).min(l[j + 1] + 1).min(coin + (x != *y) as usize); coin = l[j + 1]; l[j + 1] = v; }
    }
    l[b.len()]
}
/// « Stop », « tais-toi » : tout de suite, sans IA.
pub fn stop(commande: &str) -> bool {
    let n = simplifier(commande);
    let n = n.trim_matches(|c: char| !c.is_alphanumeric());
    ["stop", "arrete", "arrete-toi", "arrete tout", "arrete toi", "tais-toi", "tais toi", "silence", "stop it", "shut up"].contains(&n)
}
/// Appelé, puis « stop » en trois mots au plus : même si son nom est mal écrit. Mieux vaut s'arrêter pour rien que continuer.
pub fn stop_apres_nom(texte: &str) -> bool {
    let m: Vec<&str> = texte.split_whitespace().collect();
    m.len() <= 4 && (1..=m.len().min(2)).any(|n| stop(&m[m.len() - n..].join(" ")))
}
/// « Stop », « arrête », « tais-toi » ou « silence », n'importe où dans ce bout de phrase : sert seulement à couper la voix.
pub fn stop_dedans(texte: &str) -> bool {
    let n = simplifier(texte);
    let m: Vec<&str> = n.split(|c: char| !c.is_alphanumeric()).filter(|m| !m.is_empty()).collect();
    m.iter().any(|m| ["stop", "stoppe", "stops", "arrete", "arretez", "silence", "taistoi"].contains(m)) || m.windows(2).any(|m| matches!(m, ["tais" | "tes" | "taie", "toi"] | ["taisez", "vous"] | ["shut", "up"]))
}
/// Whisper invente ces phrases quand il n'entend que du silence.
pub fn invente(t: &str) -> bool {
    let n = simplifier(t);
    n.trim().chars().filter(|c| c.is_alphanumeric()).count() < 2 || ["sous-titres realises", "sous-titrage", "merci d'avoir regarde", "amara.org", "thanks for watching", "[musique]", "(musique)", "[music]"].iter().any(|x| n.contains(x))
}

/// Français ou anglais ? D'après les petits mots.
pub fn langue(t: &str) -> &'static str {
    let n = simplifier(t);
    let m: Vec<&str> = n.split(|c: char| !c.is_alphanumeric()).collect();
    let compte = |l: &[&str]| m.iter().filter(|x| l.contains(x)).count();
    let en = compte(&["the", "is", "are", "you", "and", "of", "to", "it", "your", "what", "have", "with", "this", "that", "for", "sir", "not"]);
    if en > compte(&["le", "la", "les", "est", "et", "de", "des", "un", "une", "je", "vous", "tu", "il", "pour", "que", "dans", "monsieur", "pas", "du"]) { "en" } else { "fr" }
}

/// Une réponse affichée devient des phrases à dire : sans numéros de source, sans adresses, sans signes.
pub fn a_dire(t: &str) -> Vec<String> {
    let mut propre = String::new();
    let mut crochet = String::new();
    for c in t.chars() {
        // « [2] », « [1, 3] » : des sources, pas des mots.
        if c == '[' { propre.push_str(&std::mem::take(&mut crochet)); crochet.push('['); continue; }
        if !crochet.is_empty() {
            if c == ']' { let dedans = crochet[1..].to_string(); crochet.clear(); if !dedans.chars().all(|c| c.is_ascii_digit() || c == ',' || c == ' ') { propre.push_str(&dedans); } else { propre.truncate(propre.trim_end().len()); } } else { crochet.push(c); }
            continue;
        }
        match c { '*' | '#' | '`' | '_' | '|' | '>' | '«' | '»' | '"' => propre.push(' '), '\n' => propre.push_str(" \n"), _ => propre.push(c) }
    }
    propre.push_str(crochet.trim_start_matches('['));
    let mut l: Vec<String> = Vec::new();
    let mut p = String::new();
    let finir = |p: &mut String, l: &mut Vec<String>| {
        let x: Vec<&str> = p.split_whitespace().map(|m| if m.contains("://") || m.starts_with("www.") { "(une adresse)" } else { m }).collect();
        let x = x.join(" ").replace(" .", ".").replace(" ,", ",").trim_start_matches(['-', '•', '.', ',', ' ']).to_string();
        if x.chars().any(char::is_alphanumeric) { l.push(x); }
        p.clear();
    };
    let c: Vec<char> = propre.chars().collect();
    for (i, x) in c.iter().enumerate() {
        if *x == '\n' { finir(&mut p, &mut l); continue; }
        p.push(*x);
        let suite = c.get(i + 1).is_none_or(|n| n.is_whitespace());
        // « 3.5 » et « M. Dupont » ne finissent pas une phrase.
        if matches!(x, '!' | '?' | '…') && suite || *x == '.' && suite && p.split_whitespace().last().is_some_and(|m| m.chars().count() > 2 || m.chars().any(|c| c.is_ascii_digit())) { finir(&mut p, &mut l); }
        else if p.chars().count() > 350 && x.is_whitespace() { finir(&mut p, &mut l); }
    }
    finir(&mut p, &mut l);
    l
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn repond_a_son_nom() {
        for (t, r) in [("J'arvis, quelle heure est-il ?", "quelle heure est-il ?"), (" 10 J'arvis, créé un dossier.", "créé un dossier."), ("Jarvis.", ""), ("Hey Jarvis... open my notes", "open my notes"), ("Bonsoir, Jarvis ! Merci", "Merci")] { assert_eq!(eveil(t).as_deref(), Some(r), "{t}"); }
        for t in ["J'ai vu un jardin magnifique.", "J'ai parlé à Jarvis hier.", "Le service est fini.", "", "Il a dit que Jarvis dort", "Service après-vente"] { assert_eq!(eveil(t), None, "{t}"); }
        for (t, r) in [("Dix harvies, ouvre mes notes.", "ouvre mes notes."), ("Et j'avis combien font 12 fois 8 ?", "combien font 12 fois 8 ?"), ("Quel temps fait-il demain ?", "Quel temps fait-il demain ?"), ("Jarvis, stop.", "stop."), ("Dijervis crée un dossier", "crée un dossier")] { assert_eq!(commande(t).0, r); }
        assert!(stop("Stop !") && stop("tais-toi.") && !stop("arrête le chauffage"));
        assert!(stop_apres_nom("J'envie, stop.") && stop_apres_nom("Dix harvies arrête tout") && !stop_apres_nom("Mets le bus stop sur la carte"));
        assert!(stop_dedans("euh, stop !") && stop_dedans("Tais toi.") && stop_dedans("Mais arrête") && !stop_dedans("Le stoppeur arrive") && !stop_dedans("dis-toi que"));
        assert!(invente(" Sous-titres réalisés par la communauté d'Amara.org") && invente("...") && !invente("oui"));
    }
    #[test]
    fn dit_seulement_des_mots() {
        assert_eq!(a_dire("Il faut **50 cm** [1], soit 3.5 pieds [2, 3]. M. Durand l'écrit ici : https://x.fr/a\n- Premier point\n- [note] Second !"), ["Il faut 50 cm, soit 3.5 pieds.", "M. Durand l'écrit ici : (une adresse)", "Premier point", "note Second !"]);
        assert_eq!((langue("Good evening, sir. The backup is complete."), langue("Bonsoir Monsieur."), langue("Notes")), ("en", "fr", "fr"));
        assert!(a_dire("[1] ** ").is_empty());
    }
}
