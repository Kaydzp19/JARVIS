//! Ce qui ne quitte jamais le PC. En cas de doute : sensible.

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Niveau {
    Libre,
    /// Santé, mental, ou un domaine déclaré privé par un projet.
    Prive,
    /// Mot de passe, clé, phrase de récupération, carte, compte…
    Secret,
}

const SECRETS: &[&str] = &[
    "mot de passe", "mots de passe", "mdp", "password", "passwd", "code pin", "code secret", "phrase de recuperation",
    "seed phrase", "recovery phrase", "cle privee", "private key", "cle api", "api key", "api_key", "apikey", "client_secret",
    "secret_key", "access_token", "refresh_token", "bearer ", "set-cookie", "sessionid", ".env", "iban", "cvv", "2fa",
    "code de securite", "numero de carte", "carte bancaire", "keystore", "wallet.dat",
];
const PRIVES: &[&str] = &[
    "sante", "medecin", "docteur", "malad", "medicament", "ordonnance", "symptome", "diagnosti", "hopital", "hospitali", "douleur", "blessure",
    "analyse de sang", "prise de sang", "poids", "imc", "tension arterielle", "frequence cardiaque", "allergi", "traitement medical", "chirurg", "vaccin",
    "depress", "deprim", "anxie", "angoiss", "stress", "psy", "therapi", "suicid", "burn out", "burnout", "insomni", "mental", "moral bas",
    "mal-etre", "sexuel", "addict", "journal intime",
];

/// Santé, cours, notes sensibles : des mots entiers, trop courts ou trop courants pour être cherchés dans un autre mot.
const PRIVES_ENTIERS: &[&str] = &[
    "sommeil", "dormi", "dors", "dormir", "fatigue", "fatiguee", "moral", "humeur", "courbature", "courbatures", "dentiste", "migraine", "migraines", "blesse", "blessee", "cardiaque", "mon regime", "mal au", "mal a la", "mal aux", "mal a l",
    "cours", "revision", "revisions", "reviser", "devoirs", "mon devoir", "un devoir", "lecon", "lecons", "examen", "examens", "interro", "interros", "professeur", "professeurs", "prof", "profs", "bulletin", "controles", "un controle", "mon controle", "le controle de", "mon expose", "dissertation", "pronote", "ma classe", "mon lycee", "mon college",
    "intime", "intimes", "confidentiel", "confidentielle", "confidentiels", "sensible", "sensibles", "carnet", "secret", "secrets", "vie privee", "c'est prive", "identifiants", "code wifi",
];
/// « En cours », « au cours de » : le temps qui passe, pas l'école.
fn sans_en_cours(t: &str) -> String { t.replace("en cours", " ").replace("au cours", " ") }

/// Minuscules, sans accents, espaces simples.
pub fn simplifier(t: &str) -> String {
    let mut r = String::with_capacity(t.len());
    for c in t.chars().flat_map(char::to_lowercase) {
        match c {
            'à' | 'â' | 'ä' | 'á' => r.push('a'),
            'é' | 'è' | 'ê' | 'ë' => r.push('e'),
            'î' | 'ï' | 'í' => r.push('i'),
            'ô' | 'ö' | 'ó' => r.push('o'),
            'û' | 'ü' | 'ù' | 'ú' => r.push('u'),
            'ç' => r.push('c'),
            'œ' => r.push_str("oe"),
            '’' => r.push('\''),
            '\u{300}'..='\u{36f}' => {} // accents écrits à part
            c if c.is_whitespace() => if !r.ends_with(' ') { r.push(' ') },
            c => r.push(c),
        }
    }
    r
}

pub fn niveau(texte: &str, mots_prives: &[String]) -> Niveau {
    let t = simplifier(texte);
    if SECRETS.iter().any(|m| t.contains(m)) || cle_cachee(texte) || phrase_de_recuperation(&t) || suite_de_chiffres(&t) {
        return Niveau::Secret;
    }
    let entiers = sans_en_cours(&t);
    if PRIVES.iter().any(|m| debut_de_mot(&t, m)) || PRIVES_ENTIERS.iter().any(|m| mot_entier(&entiers, m)) || mots_prives.iter().any(|m| !m.is_empty() && debut_de_mot(&t, &simplifier(m))) {
        return Niveau::Prive;
    }
    Niveau::Libre
}

fn debut_de_mot(t: &str, m: &str) -> bool {
    t.match_indices(m).any(|(i, _)| !t[..i].chars().next_back().is_some_and(char::is_alphanumeric))
}

fn mot_entier(t: &str, m: &str) -> bool {
    t.match_indices(m).any(|(i, _)| !t[..i].chars().next_back().is_some_and(char::is_alphanumeric) && !t[i + m.len()..].chars().next().is_some_and(char::is_alphanumeric))
}

/// Un long morceau qui mélange lettres et chiffres (clé, jeton), ou un en-tête connu.
fn cle_cachee(t: &str) -> bool {
    t.contains("-----BEGIN") || t.split(|c: char| !(c.is_ascii_alphanumeric() || "_-+/=.".contains(c))).any(|m| {
        let connu = ["sk-", "ghp_", "gho_", "github_pat_", "AKIA", "AIza", "xoxb-", "xoxp-", "eyJ", "glpat-", "hf_", "0x"].iter().any(|p| m.starts_with(p) && m.len() >= 16);
        let lettres = m.chars().filter(char::is_ascii_alphabetic).count();
        let chiffres = m.chars().filter(char::is_ascii_digit).count();
        connu || (m.len() >= 24 && !m.contains("//") && lettres >= 6 && chiffres >= 4 && m.matches(['-', '/', '.']).count() <= 2)
    })
}

/// 12 mots courts ou plus à la suite, sans ponctuation ni petits mots français : une phrase de récupération.
fn phrase_de_recuperation(t: &str) -> bool {
    let mut suite = 0;
    for m in t.split(' ') {
        let mot = m.trim_matches(|c: char| c.is_ascii_digit() || ".,;:)".contains(c));
        if mot.is_empty() { continue; }
        let courant = ["le", "la", "les", "de", "des", "du", "un", "une", "et", "est", "que", "qui", "pour", "dans", "sur", "mon", "ma", "mes", "je", "tu", "il", "the", "of", "and", "to", "is", "in", "en", "au", "a"].contains(&mot);
        if !courant && (3..=8).contains(&mot.len()) && mot.chars().all(|c| c.is_ascii_lowercase()) { suite += 1; } else { suite = 0; }
        if suite >= 12 { return true; }
    }
    false
}

/// Numéro de carte (contrôle de Luhn) ou IBAN écrits avec ou sans espaces.
fn suite_de_chiffres(t: &str) -> bool {
    let c: Vec<char> = t.chars().collect();
    let mut i = 0;
    while i < c.len() {
        if !c[i].is_ascii_digit() { i += 1; continue; }
        let (mut n, mut j) = (Vec::new(), i);
        while j < c.len() && (c[j].is_ascii_digit() || ((c[j] == ' ' || c[j] == '-') && c.get(j + 1).is_some_and(char::is_ascii_digit))) {
            if let Some(d) = c[j].to_digit(10) { n.push(d); }
            j += 1;
        }
        if n.len() >= 20 || ((13..=19).contains(&n.len()) && luhn(&n)) { return true; }
        i = j.max(i + 1);
    }
    false
}
fn luhn(n: &[u32]) -> bool {
    n.iter().rev().enumerate().map(|(i, &d)| if i % 2 == 1 { let x = d * 2; if x > 9 { x - 9 } else { x } } else { d }).sum::<u32>() % 10 == 0
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn secrets() {
        for t in ["mon mot de passe est soleil", "MOT DE PASSE", "clé privée du serveur", "sk-abcdefghijklmnop1234", "AKIAIOSFODNN7EXAMPLE",
            "4539 1488 0343 6467", "FR76 3000 6000 0112 3456 7890 189", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIx",
            "abandon ability able about above absent absorb abstract absurd abuse access accident",
            "1. river 2. stone 3. apple 4. cloud 5. tiger 6. ocean 7. piano 8. grape 9. chair 10. house 11. light 12. dream",
            "voici : q7Gd92kLmZp04xTrBv81sNwe", "-----BEGIN OPENSSH PRIVATE KEY-----"] {
            assert_eq!(niveau(t, &[]), Niveau::Secret, "{t}");
        }
    }
    #[test]
    fn prives() {
        for t in ["je suis malade depuis lundi", "mon médecin", "je me sens déprimé", "Mon POIDS ce matin", "l’anxiété", "résume mes cours", "une question sur ma leçon", "J’ai mal à la tête", "c’est confidentiel", "j’ai mal dormi"] { assert_eq!(niveau(t, &[]), Niveau::Prive, "{t}"); }
        assert_eq!(niveau("mon projet Aurore avance", &["aurore".into()]), Niveau::Prive);
    }
    #[test]
    fn libres() {
        for t in ["Quelle est la capitale de l'Australie ?", "Explique-moi la photosynthèse simplement", "Écris un poème sur la mer et les grands bateaux qui partent",
            "le 23/12/2026 à 18h30", "ouvre https://exemple.fr/un-article-assez-long-sur-les-chats-2026", "psychédélique".get(3..).unwrap(), "Combien font 123456 fois 7 ?", "Qu’est-ce qui est en cours ?", "au cours du siècle dernier", "un concours de chant", "écris une classe Python"] {
            assert_eq!(niveau(t, &[]), Niveau::Libre, "{t}");
        }
    }
}
