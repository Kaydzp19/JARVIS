//! Les contrôles faits par du code : un calcul, une forme demandée, une réponse présente mot pour mot dans deux textes.
//! Aucune IA ici : c'est ce qui permet de dire « vérifié ».

use crate::sensible::simplifier;

/// Un calcul écrit avec + - * / ( ) et des nombres. `None` : ce n'en est pas un, ou il n'a pas de résultat.
pub fn calculer(t: &str) -> Option<f64> {
    let t = t.replace(['×', '·'], "*").replace(['−', '–'], "-").replace([':', '÷'], "/").replace(',', ".").replace(['\u{202f}', '\u{a0}', ' '], "");
    if t.is_empty() || t.len() > 120 || !t.chars().all(|c| c.is_ascii_digit() || "+-*/().".contains(c)) || !t.contains(['+', '-', '*', '/']) { return None; }
    let l: Vec<char> = t.chars().collect();
    let mut i = 0;
    let r = somme(&l, &mut i, 0)?;
    (i == l.len() && r.is_finite()).then_some(r)
}
fn somme(l: &[char], i: &mut usize, fond: u8) -> Option<f64> {
    let mut r = produit(l, i, fond)?;
    while let Some(c @ ('+' | '-')) = l.get(*i).copied() { *i += 1; let x = produit(l, i, fond)?; if c == '+' { r += x } else { r -= x } }
    Some(r)
}
fn produit(l: &[char], i: &mut usize, fond: u8) -> Option<f64> {
    let mut r = facteur(l, i, fond)?;
    while let Some(c @ ('*' | '/')) = l.get(*i).copied() { *i += 1; let x = facteur(l, i, fond)?; if c == '*' { r *= x } else if x == 0.0 { return None } else { r /= x } }
    Some(r)
}
fn facteur(l: &[char], i: &mut usize, fond: u8) -> Option<f64> {
    if fond > 20 { return None; }
    match l.get(*i)? {
        '-' => { *i += 1; Some(-facteur(l, i, fond + 1)?) }
        '(' => { *i += 1; let r = somme(l, i, fond + 1)?; (l.get(*i) == Some(&')')).then(|| *i += 1)?; Some(r) }
        _ => { let d = *i; while l.get(*i).is_some_and(|c| c.is_ascii_digit() || *c == '.') { *i += 1; } l[d..*i].iter().collect::<String>().parse().ok() }
    }
}
/// Les nombres d'un texte. « 1 200,50 » compte pour un seul ; une heure « 17h25 » donne 17 et 25.
pub fn nombres(t: &str) -> Vec<f64> {
    let l: Vec<char> = t.chars().collect();
    let (mut r, mut i) = (Vec::new(), 0);
    let chiffre = |i: usize| l.get(i).is_some_and(char::is_ascii_digit);
    while i < l.len() {
        if !chiffre(i) { i += 1; continue; }
        let moins = i > 0 && matches!(l[i - 1], '-' | '−') && (i < 2 || !l[i - 2].is_alphanumeric());
        let mut m = String::new();
        while i < l.len() {
            if chiffre(i) { m.push(l[i]); i += 1; }
            // Un espace de milliers : exactement trois chiffres après.
            else if matches!(l[i], ' ' | '\u{a0}' | '\u{202f}') && !m.contains('.') && m.len() <= 3 && (1..=3).all(|k| chiffre(i + k)) && !chiffre(i + 4) { i += 1; }
            else if matches!(l[i], ',' | '.') && chiffre(i + 1) && !m.contains('.') { m.push('.'); i += 1; }
            else { break; }
        }
        if let Ok(x) = m.parse::<f64>() { r.push(if moins { -x } else { x }); }
    }
    r
}
/// Ce résultat est-il dans la réponse ? L'arrondi au centième est permis.
pub fn donne(reponse: &str, attendu: f64) -> bool { nombres(reponse).iter().any(|x| (x - attendu).abs() <= 0.005 + attendu.abs() * 1e-9) }

/// Une forme demandée, que du code sait vérifier.
#[derive(Debug, Clone, Default, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(default)]
pub struct Forme { pub mots_max: u32, pub lignes: u32, pub contient: Vec<String>, pub sans: Vec<String> }
impl Forme {
    pub fn vide(&self) -> bool { *self == Forme::default() }
    /// Ce qui ne va pas, ou rien.
    pub fn defaut(&self, r: &str) -> Option<String> {
        let (mots, lignes, t) = (r.split_whitespace().count(), r.lines().filter(|l| !l.trim().is_empty()).count(), simplifier(r));
        if self.mots_max > 0 && mots > self.mots_max as usize { return Some(format!("{mots} mots, au lieu de {} au plus", self.mots_max)); }
        if self.lignes > 0 && lignes != self.lignes as usize { return Some(format!("{lignes} ligne{}, au lieu de {}", if lignes > 1 { "s" } else { "" }, self.lignes)); }
        if let Some(m) = self.contient.iter().find(|m| !m.trim().is_empty() && !t.contains(&simplifier(m.trim()))) { return Some(format!("il manque « {} »", m.trim())); }
        self.sans.iter().find(|m| !m.trim().is_empty() && t.contains(&simplifier(m.trim()))).map(|m| format!("« {} » ne devait pas y être", m.trim()))
    }
}

/// Cette réponse courte (un nom, une date, un nombre) est-elle écrite telle quelle dans ce texte ?
pub fn ecrite_dans(reponse: &str, texte: &str) -> bool {
    let net = |t: &str| simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| !m.is_empty()).collect::<Vec<_>>().join(" ");
    let (r, t) = (net(reponse), net(texte));
    r.chars().count() >= 3 && r.split(' ').count() <= 8 && format!(" {t} ").contains(&format!(" {r} "))
}

/// Deux textes se ressemblent-ils, lettre par lettre ? 1 : identiques. Pour l'écriture recopiée.
pub fn proche(a: &str, b: &str) -> f32 {
    let net = |t: &str| t.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(1500).collect::<Vec<char>>();
    let (a, b) = (net(a), net(b));
    let n = a.len().max(b.len());
    if n == 0 { return 1.0; }
    let mut l: Vec<usize> = (0..=b.len()).collect();
    for (i, x) in a.iter().enumerate() {
        let mut coin = i;
        l[0] = i + 1;
        for (j, y) in b.iter().enumerate() { let v = (coin + (x != y) as usize).min(l[j] + 1).min(l[j + 1] + 1); coin = l[j + 1]; l[j + 1] = v; }
    }
    1.0 - l[b.len()] as f32 / n as f32
}

/// La bonne réponse est-elle assez courte et nette pour que le code tranche seul ? `None` : il faut un juge.
pub fn trancher(reponse: &str, bonne: &str) -> Option<bool> {
    let net = |t: &str| simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| !m.is_empty()).collect::<Vec<_>>().join(" ");
    let (r, b) = (net(reponse), net(bonne));
    if b.is_empty() { return None; }
    if r == b { return Some(true); }
    let n = nombres(bonne);
    // « 9,50 € » : seul le nombre compte. Une phrase avec un nombre dedans demande un juge.
    if n.len() == 1 && b.split(' ').count() <= 4 { return Some(donne(reponse, n[0])); }
    if b.split(' ').count() > 3 { return None; }
    // Une longue réponse où aucun mot de la courte bonne réponse n'apparaît : fausse, sans demander à une IA.
    let mut cles = b.split(' ').filter(|m| m.chars().count() >= 4).peekable();
    if r.split(' ').count() > 12 && cles.peek().is_some() && !cles.any(|m| r.contains(m)) { return Some(false); }
    (r.split(' ').count() <= 12).then(|| format!(" {r} ").contains(&format!(" {b} ")))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn calcule_et_refuse_le_reste() {
        for (t, r) in [("3*2,40+2*1,15", 9.5), ("(12 + 3) × 4", 60.0), ("-5+2", -3.0), ("1 200 / 4", 300.0), ("2*(3+4)*5", 70.0), ("7−2", 5.0)] { assert!((calculer(t).unwrap() - r).abs() < 1e-9, "{t}"); }
        for t in ["", "12", "4/0", "2+", "(2+3", "2**3", "rm -rf", "1e9+1", "()", &"(".repeat(100), "2+3)"] { assert!(calculer(t).is_none(), "{t}"); }
    }
    #[test]
    fn lit_les_nombres_comme_on_les_ecrit() {
        assert_eq!(nombres("Total : 1 200,50 € pour 3 vélos, arrivée 17h25, -4 °C, page 12."), [1200.5, 3.0, 17.0, 25.0, -4.0, 12.0]);
        assert!(donne("Cela fait 9,50 €.", 9.5) && donne("environ 3,33", 10.0 / 3.0) && !donne("9,60 €", 9.5) && !donne("rien", 9.5));
    }
    #[test]
    fn verifie_une_forme() {
        let f = Forme { mots_max: 5, lignes: 1, contient: vec!["Lundi".into()], sans: vec!["cher".into()] };
        assert_eq!(f.defaut("Rendez-vous lundi à midi"), None);
        assert!(f.defaut("un deux trois quatre cinq lundi").unwrap().contains("6 mots") && f.defaut("mardi").unwrap().contains("Lundi") && f.defaut("lundi, cher").unwrap().contains("cher") && f.defaut("lundi\nmidi").unwrap().contains("2 lignes"));
    }
    #[test]
    fn deux_textes_et_une_reponse() {
        assert!(ecrite_dans("1889", "La tour date de 1889.") && ecrite_dans("Gustave Eiffel", "Bâtie par Gustave EIFFEL, elle") && !ecrite_dans("188", "de 1889") && !ecrite_dans("a", "a b"));
        assert!(proche("le chat dort", "le chat dort") == 1.0 && proche("le chat dort", "le chat mort") > 0.9 && proche("abc", "xyz") == 0.0 && proche("", "") == 1.0);
        assert_eq!((trancher("Cela fait 9,5 €", "9,50 €"), trancher("8", "9,50 €"), trancher("Canberra.", "canberra"), trancher("Un long texte", "Une autre longue phrase écrite par moi")), (Some(true), Some(false), Some(true), None));
    }
    #[test]
    fn une_courte_reponse_se_juge_sans_ia() {
        let long = "Le phare est une tour très haute qui guide les bateaux la nuit et que tout le monde admire.";
        assert_eq!((trancher(long, "marzipan"), trancher(long, "Oui"), trancher(long, "Une tour")), (Some(false), None, None));
        assert_eq!((trancher("C'est marzipan.", "Marzipan"), trancher("Je ne sais pas", "marzipan")), (Some(true), Some(false)));
    }
}
