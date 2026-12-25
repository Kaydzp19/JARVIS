//! Le Réviseur : un document déposé devient une note de chapitre.
//! L'IA locale propose ; du code vérifie que chaque définition, date ou formule vient bien du cours, et assemble la note.

use coeur::documents::{fidele, morceaux};
use coeur::nuit::{cite, schema};
use coeur::{Coeur, Panne, ARRETE};
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// Ce que l'IA a tiré du cours, après vérification.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Tire {
    pub definitions: Vec<(String, String)>,
    pub formules: Vec<String>,
    pub dates: Vec<(String, String)>,
    pub exemples: Vec<String>,
    pub questions: Vec<(String, String)>,
    pub pieges: Vec<String>,
    /// Écrit par l'IA avec ses mots : dit clairement dans la note.
    pub simple: Vec<String>,
    /// Ce que le code a refusé.
    pub refuses: usize,
}

/// Confiance dans la lecture : la moyenne, et le passage le moins sûr (de 0 à 1). Un texte tapé vaut 1.
pub fn confiance(transcription: &str) -> (f32, f32) {
    let l: Vec<f32> = transcription.split("\n\n").filter_map(|p| {
        let n = p.split_whitespace().count();
        if n < 4 { return None; }
        // Les mots entre ⚠[ ] n'ont pas été lus pareil deux fois.
        let doutes: usize = p.split("⚠[").skip(1).map(|d| d.split([']', '|']).next().unwrap_or("").split_whitespace().count().max(1)).sum::<usize>() + p.matches("[?]").count();
        Some(1.0 - (doutes as f32 / n as f32).min(1.0))
    }).collect();
    if l.is_empty() { return (if transcription.contains('⚠') { 0.0 } else { 1.0 }, if transcription.contains('⚠') { 0.0 } else { 1.0 }); }
    (l.iter().sum::<f32>() / l.len() as f32, l.iter().copied().fold(1.0, f32::min))
}
/// Validation automatique « moyen » : moyenne d'au moins 0,80 et aucun passage sous 0,60.
pub fn assez_sur(c: (f32, f32)) -> bool { c.0 >= 0.80 && c.1 >= 0.60 }

/// Un calcul écrit « 12 x 3 = 36 » : renvoie ceux qui sont faux. Seulement les calculs simples de deux nombres.
pub fn calculs_faux(t: &str) -> Vec<String> {
    let t = t.replace(['×', '·'], "*").replace(['−', '–'], "-").replace('÷', "/").replace("\\times", "*").replace(',', ".").replace('$', " ");
    let m: Vec<&str> = t.split_whitespace().collect();
    let nombre = |x: &str| x.trim_end_matches(['.', ';', ')', '%']).trim_start_matches('(').parse::<f64>().ok();
    let mut faux = Vec::new();
    for (i, w) in m.windows(5).enumerate() {
        // « 2 + 3 * 4 = » : pas un calcul de deux nombres.
        if i > 0 && ["+", "-", "*", "/", "x", "^"].contains(&m[i - 1]) || w[3] != "=" { continue; }
        // Une suite « = 1 / 3 » n'est pas un résultat fini.
        if m.get(i + 5).is_some_and(|s| ["+", "-", "*", "/", "x", "^"].contains(s)) { continue; }
        let (Some(a), Some(b), Some(r)) = (nombre(w[0]), nombre(w[2]), nombre(w[4])) else { continue };
        let juste = match w[1] { "+" => a + b, "-" => a - b, "*" | "x" => a * b, "/" if b != 0.0 => a / b, _ => continue };
        let decimales = w[4].trim_end_matches(['.', ';', ')', '%']).split_once('.').map_or(0, |d| d.1.len()) as i32;
        // Un arrondi à la dernière décimale écrite est permis.
        if (juste - r).abs() > 0.5 * 10f64.powi(-decimales) + 1e-9 { faux.push(w.join(" ")); }
    }
    faux
}

fn textes(v: &Value, n: usize) -> Vec<String> {
    v.as_array().into_iter().flatten().filter_map(Value::as_str).map(|t| t.trim().replace('\n', " ").chars().take(n).collect()).filter(|t: &String| !t.is_empty()).collect()
}
fn paires(v: &Value, a: &str, b: &str) -> Vec<(String, String)> {
    let p = |x: &Value, k: &str| x[k].as_str().unwrap_or("").trim().replace('\n', " ").chars().take(500).collect::<String>();
    v.as_array().into_iter().flatten().map(|x| (p(x, a), p(x, b))).filter(|x| !x.0.is_empty() && !x.1.is_empty()).collect()
}
fn garder<T: PartialEq>(l: &mut Vec<T>, v: Vec<T>, refuses: &mut usize, ok: impl Fn(&T) -> bool) {
    for x in v { if !ok(&x) { *refuses += 1; } else if !l.contains(&x) { l.push(x); } }
}

/// Lit tout le cours, morceau par morceau. Rien de ce qui ne vient pas du cours n'est gardé, sauf l'explication, présentée comme telle.
pub async fn tirer(c: &Coeur, cours: &str, jeton: &Jeton, suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<Tire, Panne> {
    let t = || json!({ "type": "string" });
    let liste = |x: Value, n: usize| json!({ "type": "array", "maxItems": n, "items": x });
    let paire = |a: &str, b: &str| schema(&[(a, t()), (b, t())]);
    let forme = schema(&[("definitions", liste(paire("terme", "sens"), 8)), ("formules", liste(t(), 6)), ("dates", liste(paire("date", "fait"), 8)), ("exemples", liste(t(), 5)),
        ("pieges", liste(t(), 3)), ("questions", liste(paire("question", "reponse"), 3)), ("explication", t())]);
    let l = morceaux(cours, 4000);
    let mut r = Tire::default();
    for (n, m) in l.iter().enumerate() {
        suivi("Fiche du chapitre", n, l.len());
        let v = match c.interroger("Réviseur", "Tu prépares la fiche d'un cours, en français. Tout vient du texte, avec ses mots : « definitions » (terme et sens), « formules » recopiées, « dates » et leur fait, « exemples » du cours, « pieges » (une confusion possible entre deux points du texte), « questions » de compréhension avec leur réponse courte. Liste vide si le texte n'en a pas. « explication » : l'idée du passage en trois phrases simples, avec une comparaison de la vie courante.", m, &forme, 0.0, jeton).await {
            Ok(v) => v, Err(p) if p.0 == ARRETE => return Err(p), Err(_) => { r.refuses += 1; continue }
        };
        let k = &mut r.refuses;
        garder(&mut r.definitions, paires(&v["definitions"], "terme", "sens"), k, |(a, b)| cite(a, m) && fidele(b, m));
        garder(&mut r.formules, textes(&v["formules"], 300), k, |f| cite(f, m));
        garder(&mut r.dates, paires(&v["dates"], "date", "fait"), k, |(a, b)| a.chars().any(|c| c.is_ascii_digit()) && fidele(a, m) && fidele(b, m));
        garder(&mut r.exemples, textes(&v["exemples"], 400), k, |x| fidele(x, m));
        garder(&mut r.pieges, textes(&v["pieges"], 300), k, |x| fidele(x, m));
        garder(&mut r.questions, paires(&v["questions"], "question", "reponse"), k, |(q, a)| fidele(a, &format!("{q} {m}")));
        let e: String = v["explication"].as_str().unwrap_or("").trim().replace('\n', " ").chars().take(900).collect();
        if !e.is_empty() { r.simple.push(e); }
    }
    Ok(r)
}

/// Les titres d'un cours en Markdown : (profondeur, titre).
pub fn plan(cours: &str) -> Vec<(usize, String)> {
    cours.lines().filter_map(|l| { let n = l.chars().take_while(|c| *c == '#').count(); (n > 0 && n < 7 && l[n..].starts_with(' ')).then(|| (n, l[n..].trim().trim_matches('*').to_string())) }).filter(|x| !x.1.is_empty()).collect()
}
/// Mermaid lit mal les signes : des lettres, des chiffres, des espaces.
fn net(t: &str) -> String {
    t.chars().map(|c| if c.is_alphanumeric() || " '’-,.".contains(c) { c } else { ' ' }).collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ").chars().take(60).collect()
}
/// La partie que Kayd écrit lui-même : recopiée telle quelle à chaque mise à jour.
pub const MES_AJOUTS: &str = "## Mes ajouts";
/// Où commence le cours complet, dans une note de chapitre.
pub const COURS: &str = "## Cours complet";

/// La note de chapitre, écrite par du code. Les titres du cours descendent d'un cran sous « Cours complet ».
pub fn note(titre: &str, matiere: &str, cours: &str, t: &Tire, sources: &[String], ajouts: &str, controle: &str) -> String {
    let p = plan(cours);
    let bas = p.iter().map(|x| x.0).min().unwrap_or(1);
    let vide = "Rien de tel dans le cours.\n";
    let bloc = |titre: &str, corps: String| format!("## {titre}\n\n{}\n", if corps.trim().is_empty() { vide.into() } else { corps });
    let encadre = |genre: &str, titre: &str, corps: &str| format!("> [!{genre}] {titre}\n{}\n\n", corps.lines().map(|l| format!("> {l}")).collect::<Vec<_>>().join("\n"));
    let mut n = format!("---\nauteur: JARVIS\nmatiere: {}\ntype: chapitre\nstatut: optimisé\n---\n# {titre}\n\n", matiere.replace([':', '\n'], " "));
    n += "> [!abstract] Couleurs\n> Bleu : à retenir · Vert : définition · Violet : exemple · Orange : piège\n\n";
    // La fiche d'une page
    let l = |t: &[String], n: usize| t.iter().take(n).map(|x| format!("- {x}")).collect::<Vec<_>>().join("\n");
    let defs: Vec<String> = t.definitions.iter().take(8).map(|(a, b)| format!("**{a}** : {b}")).collect();
    let mut fiche = l(&defs, 8);
    if !t.formules.is_empty() { fiche += &format!("\n{}", l(&t.formules, 5)); }
    n += "## Fiche d'une page\n\n";
    n += &if fiche.trim().is_empty() { vide.to_string() + "\n" } else { encadre("abstract", "L'essentiel", fiche.trim()) };
    if !t.pieges.is_empty() { n += &encadre("warning", "Pièges", &l(&t.pieges, 5)); }
    n += &bloc("Plan", p.iter().map(|(d, x)| format!("{}- {x}", "  ".repeat(d - bas))).collect::<Vec<_>>().join("\n"));
    n += &format!("{COURS}\n\n{}\n\n", cours.lines().map(|l| { let d = l.chars().take_while(|c| *c == '#').count(); if d > 0 && l[d..].starts_with(' ') { format!("{}{}", "#".repeat((d - bas.min(d) + 3).min(6)), &l[d..]) } else { l.to_string() } }).collect::<Vec<_>>().join("\n").trim());
    n += &bloc("Définitions", t.definitions.iter().map(|(a, b)| encadre("tip", a, b)).collect());
    n += &bloc("Formules", l(&t.formules, 99));
    n += &bloc("Dates", t.dates.iter().map(|(a, b)| format!("- **{a}** : {b}")).collect::<Vec<_>>().join("\n"));
    n += &bloc("Exemples", t.exemples.iter().map(|x| encadre("example", "Exemple", x)).collect());
    let mut g: Vec<&(String, String)> = t.definitions.iter().collect();
    g.sort_by_key(|x| coeur::sensible::simplifier(&x.0));
    n += &bloc("Glossaire", g.iter().map(|(a, _)| format!("- {a}")).collect::<Vec<_>>().join("\n"));
    if !t.simple.is_empty() { n += &format!("## Expliqué simplement\n\n{}", encadre("note", "Écrit par l'IA avec ses mots : les comparaisons ne sont pas dans ton cours", &t.simple.join("\n\n"))); }
    if p.len() > 1 {
        let mut m = format!("```mermaid\nmindmap\n  root(({}))\n", net(titre));
        for (d, x) in p.iter().take(40) { let x = net(x); if !x.is_empty() { m += &format!("{}{x}\n", "  ".repeat(d - bas + 2)); } }
        n += &format!("## Carte mentale\n\n{m}```\n\n");
        // Le schéma : l'enchaînement des grandes parties.
        let g: Vec<String> = p.iter().filter(|x| x.0 == bas).map(|x| net(&x.1)).filter(|x| !x.is_empty()).take(12).collect();
        if g.len() > 1 { n += &format!("## Schéma\n\n```mermaid\nflowchart LR\n{}\n```\n\n", g.iter().enumerate().map(|(i, x)| if i == 0 { format!("  n0[\"{x}\"]") } else { format!("  n{} --> n{i}[\"{x}\"]", i - 1) }).collect::<Vec<_>>().join("\n")); }
    }
    n += &bloc("Questions de compréhension", t.questions.iter().enumerate().map(|(i, (q, r))| format!("> [!question]- {}. {q}\n> {r}\n\n", i + 1)).collect());
    n += &format!("{BILAN}\n\n{controle}- Sources : {}\n\n{MES_AJOUTS}\n\n{}\n", sources.iter().map(|s| format!("[[{s}]]")).collect::<Vec<_>>().join(", "), ajouts.trim());
    n
}

pub const LIENS: &str = "## Liens avec d'autres chapitres";
const BILAN: &str = "## Contrôle du Réviseur";

/// Les mots qui comptent dans un cours, pour trouver les chapitres voisins sans IA.
pub fn mots(cours: &str) -> std::collections::BTreeSet<String> {
    coeur::sensible::simplifier(cours).split(|c: char| !c.is_alphanumeric()).filter(|m| m.chars().count() >= 5 && !m.bytes().all(|b| b.is_ascii_digit())).map(|m| m.trim_end_matches('s').to_string()).collect()
}
/// Les chapitres les plus proches de celui-ci : ceux qui partagent le plus de mots rares. `tous` : (chemin, mots).
pub fn voisins(ici: &str, tous: &[(String, std::collections::BTreeSet<String>)], max: usize) -> Vec<String> {
    let Some(moi) = tous.iter().find(|x| x.0 == ici) else { return vec![] };
    let mut l: Vec<(f32, &String)> = tous.iter().filter(|x| x.0 != ici).map(|(c, m)| (moi.1.intersection(m).map(|w| 1.0 / tous.iter().filter(|x| x.1.contains(w)).count() as f32).sum(), c)).filter(|x| x.0 > 0.0).collect();
    l.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(b.1)));
    l.into_iter().take(max).map(|x| x.1.clone()).collect()
}
/// Les liens de ce chapitre : (titre de l'autre, point commun, phrase). Le point commun doit être écrit dans les DEUX cours.
pub async fn relier(c: &Coeur, titre: &str, cours: &str, autres: &[(String, String)], jeton: &Jeton) -> Result<Vec<(String, String, String)>, Panne> {
    let mut r = Vec::new();
    let debut = |t: &str| t.chars().take(2500).collect::<String>();
    let forme = schema(&[("lien", json!({ "type": "boolean" })), ("commun", json!({ "type": "string" })), ("phrase", json!({ "type": "string" }))]);
    for (autre, texte) in autres {
        let v = match c.interroger("Réviseur", "Voici deux chapitres. « lien » : vrai seulement si comprendre l'un aide pour l'autre. « commun » : le mot ou le groupe de mots, écrit dans les deux chapitres, qui les relie. « phrase » : en français, 25 mots au plus, ce que ce point apporte de l'un à l'autre.", &format!("Chapitre A : {titre}\n{}\n\nChapitre B : {autre}\n{}", debut(cours), debut(texte)), &forme, 0.0, jeton).await {
            Ok(v) => v, Err(p) if p.0 == ARRETE => return Err(p), Err(_) => continue
        };
        let t = |k: &str| v[k].as_str().unwrap_or("").split_whitespace().collect::<Vec<_>>().join(" ").replace(['[', ']'], "");
        let (commun, phrase) = (t("commun"), t("phrase"));
        if v["lien"] == true && lien_vrai(&commun, &phrase, cours, texte) { r.push((autre.clone(), commun, phrase)); }
    }
    r.truncate(6);
    Ok(r)
}
fn lien_vrai(commun: &str, phrase: &str, a: &str, b: &str) -> bool {
    commun.chars().count() >= 4 && cite(commun, a) && cite(commun, b) && phrase.split_whitespace().count() >= 4 && phrase.chars().count() <= 300
}
/// Écrit (ou remplace) la partie « Liens » d'une note du Réviseur.
pub fn avec_liens(note: &str, l: &[(String, String, String)]) -> String {
    let sans = match note.find(&format!("{LIENS}\n")) { Some(i) => { let j = note[i + LIENS.len()..].find("\n## ").map_or(note.len(), |j| i + LIENS.len() + j + 1); format!("{}{}", &note[..i], &note[j..]) } None => note.to_string() };
    let Some(i) = sans.find(&format!("{BILAN}\n")) else { return note.into() };
    if l.is_empty() { return sans; }
    let corps: String = l.iter().map(|(t, c, p)| format!("- [[{t}]] · **{c}** : {p}\n")).collect();
    format!("{}{LIENS}\n\n{corps}\n{}", &sans[..i], &sans[i..])
}

/// Une partie d'une note de chapitre, sans son titre.
pub fn partie<'a>(note: &'a str, titre: &str) -> &'a str {
    let Some(i) = note.find(&format!("{titre}\n")) else { return "" };
    let r = &note[i + titre.len()..];
    // « Mes ajouts » va jusqu'au bout, même si Kayd y met ses propres titres.
    if titre == MES_AJOUTS { return r.trim(); }
    r.find("\n## ").map_or(r, |j| &r[..j]).trim()
}

/// Le texte sans ses marques : l'interface n'affiche que du texte brut.
pub fn nu(t: &str) -> String {
    t.lines().map(|l| { let l = l.trim_start_matches(['>', ' ']); let l = l.strip_prefix("[!").map_or(l, |r| r.split_once(']').map_or(r, |x| x.1.trim_start_matches(['-', '+']).trim())); l.trim_start_matches('#').trim().replace("**", "") }).collect::<Vec<_>>().join("\n").trim().to_string()
}
/// Les encadrés d'une partie : (titre, contenu). Sert aux questions et aux cartes.
pub fn replies(t: &str) -> Vec<(String, String)> {
    t.split("> [!").skip(1).filter_map(|b| { let (tete, corps) = b.split_once('\n')?; let titre = tete.split_once(']')?.1.trim_start_matches(['-', '+']).trim(); let c = nu(corps); (!titre.is_empty() && !c.is_empty()).then(|| (titre.to_string(), c)) }).collect()
}
/// La carte mentale : (profondeur, titre, le texte juste dessous).
pub fn branches(cours: &str) -> Vec<(usize, String, String)> {
    let mut l: Vec<(usize, String, String)> = Vec::new();
    for x in cours.lines() {
        match plan(x).pop() { Some((d, t)) => l.push((d, t, String::new())), None => if let Some(y) = l.last_mut() { if y.2.len() < 1500 { y.2 += x; y.2.push('\n'); } } }
    }
    let bas = l.iter().map(|x| x.0).min().unwrap_or(1);
    l.into_iter().take(60).map(|(d, t, c)| (d - bas, t, nu(&c))).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn la_confiance_suit_les_doutes() {
        assert_eq!(confiance("Un texte tapé au clavier, sans aucun doute."), (1.0, 1.0));
        let (m, bas) = confiance("Un paragraphe bien lu du début à la fin, vraiment.\n\nLe ⚠[tour | four] monte à ⚠[950 | 960] degrés");
        assert!(m > 0.8 && (0.6..=0.8).contains(&bas), "{m} {bas}");
        assert!(assez_sur((0.9, 0.61)) && !assez_sur((0.9, 0.5)) && !assez_sur((0.79, 0.7)));
        assert_eq!(confiance("⚠[a | b]"), (0.0, 0.0));
    }
    #[test]
    fn les_liens_sont_verifies() {
        let l = [("a", "Le retrait de l'argile au séchage."), ("b", "Le retrait se calcule avec un pourcentage."), ("c", "Les étoiles géantes.")].map(|(c, t)| (c.to_string(), mots(t)));
        assert_eq!(voisins("a", &l, 6), ["b"]);
        assert!(lien_vrai("retrait", "Le pourcentage sert à prévoir le retrait.", "Le retrait de l'argile", "Le retrait se calcule"));
        assert!(!lien_vrai("étoiles", "Les étoiles relient les deux cours.", "Le retrait de l'argile", "Les étoiles"));
        let n = note("Poterie", "Arts", "# A\nTexte.", &Tire::default(), &[], "À moi.", "");
        let m = avec_liens(&n, &[("Pourcentages".into(), "retrait".into(), "Il se calcule.".into())]);
        assert_eq!(partie(&m, LIENS), "- [[Pourcentages]] · **retrait** : Il se calcule.");
        assert_eq!((partie(&m, MES_AJOUTS), avec_liens(&m, &[]), avec_liens("Ma note", &[])), ("À moi.", n, "Ma note".to_string()));
    }
    #[test]
    fn verifie_les_calculs() {
        assert!(calculs_faux("Donc 12 × 3 = 36, puis 10 / 3 = 3,33 et 2 + 3 * 4 = 14 et 6 / 4 = 3 / 2.").is_empty(), "{:?}", calculs_faux("Donc 12 × 3 = 36, puis 10 / 3 = 3,33 et 2 + 3 * 4 = 14 et 6 / 4 = 3 / 2."));
        assert_eq!(calculs_faux("On trouve 7 * 8 = 54 cm.").len(), 1);
    }
    #[test]
    fn la_note_garde_mes_ajouts() {
        let t = Tire { definitions: vec![("Barbotine".into(), "argile liquide qui colle deux pièces".into())], ..Default::default() };
        let c = "# Le façonnage\nTexte 1.\n## Au tour\nTexte 2.\n# La cuisson\nTexte 3.";
        let n = note("Poterie", "Arts", c, &t, &["Cours 1".into()], "Ma phrase.\n## Mon titre\nSuite.", "");
        assert_eq!(partie(&n, MES_AJOUTS), "Ma phrase.\n## Mon titre\nSuite.");
        assert!(partie(&n, COURS).contains("### Le façonnage") && partie(&n, COURS).contains("#### Au tour") && partie(&n, COURS).ends_with("Texte 3."), "{n}");
        assert!(partie(&n, "## Plan").contains("- Le façonnage\n  - Au tour\n- La cuisson"));
        assert_eq!(branches(partie(&n, COURS)), [(0, "Le façonnage".to_string(), "Texte 1.".to_string()), (1, "Au tour".into(), "Texte 2.".into()), (0, "La cuisson".into(), "Texte 3.".into())]);
        assert_eq!(replies(partie(&n, "## Définitions")), [("Barbotine".to_string(), "argile liquide qui colle deux pièces".to_string())]);
        assert!(nu(partie(&n, "## Fiche d'une page")).starts_with("L'essentiel\n- Barbotine : argile"));
        assert!(n.contains("n0[\"Le façonnage\"]\n  n0 --> n1[\"La cuisson\"]") && n.contains("Rien de tel dans le cours."));
    }
}
