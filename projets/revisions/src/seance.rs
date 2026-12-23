//! Une séance de 60 minutes : 10 de quiz, 40 d'exercices, 10 pour rendre la copie. Refaite à chaque fois depuis le cours.

use crate::planning::Niveau;
use crate::reviseur::calculs_faux;
use coeur::nuit::{cite, schema};
use coeur::{Coeur, Panne, ARRETE};
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Question { pub question: String, pub reponse: String, pub genre: String, /** Le passage du cours qui le prouve. */ pub preuve: String, pub notion: String }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Exercice { pub titre: String, pub points: f32, pub enonce: String, pub corrige: String, pub notions: Vec<String> }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Contenu { pub quiz: Vec<Question>, pub exercices: Vec<Exercice> }

/// La consigne propre à une matière : Kayd l'écrit lui-même. Sans elle, une consigne générale.
pub const ADAPTATION: &str = "Varie : une question de cours, une application, un petit problème, puis une synthèse.";
const GENRES: [(&str, usize, &str); 3] = [("fait", 3, "une définition ou un fait"), ("application", 3, "utiliser la notion dans un cas simple"), ("piège", 2, "une confusion fréquente")];

/// `notions` : les plus fragiles d'abord.
pub async fn preparer(c: &Coeur, titre: &str, cours: &str, notions: &[String], adaptation: &str, controle: &str, jeton: &Jeton, suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<Contenu, Panne> {
    if cours.trim().chars().count() < 200 { return Err(Panne::de("Le cours de ce chapitre est trop court pour une séance.")); }
    let cours = choisir(cours, notions, 7000);
    let t = || json!({ "type": "string" });
    let mut r = Contenu::default();
    let fragiles = if notions.is_empty() { String::new() } else { format!("\nNotions à travailler en premier : {}.", notions.iter().take(8).cloned().collect::<Vec<_>>().join(", ")) };
    // Le quiz, genre par genre. Une question sans preuve exacte dans le cours est jetée ; un deuxième essai comble les trous.
    let forme = schema(&[("questions", json!({ "type": "array", "maxItems": 4, "items": schema(&[("citation", t()), ("notion", t()), ("question", t()), ("reponse", t())]) }))]);
    for (g, (genre, combien, quoi)) in GENRES.iter().enumerate() {
        for essai in 0..2 {
            let deja: Vec<&str> = r.quiz.iter().map(|q| q.question.as_str()).collect();
            let manque = combien - r.quiz.iter().filter(|q| q.genre == *genre).count();
            if manque == 0 { break; }
            suivi("Quiz", g, GENRES.len());
            let v = match c.interroger("Réviseur", "Tu écris un quiz de rappel sur un cours, et sur lui seul. Pour chaque question : « citation » : une phrase du cours recopiée mot pour mot, qui contient la réponse ; « notion » : deux ou trois mots ; « question » : 15 mots au plus, claire sans le cours ; « reponse » : 25 mots au plus.",
                &format!("Chapitre : {titre}{fragiles}\nGenre : {quoi}. Combien : {manque}.\nDéjà posées, à ne pas refaire : {}\n\nCours :\n{cours}", deja.join(" / ")), &forme, 0.2 + essai as f32 * 0.4, jeton).await { Ok(v) => v, Err(p) if p.0 == ARRETE => return Err(p), Err(_) => continue };
            for x in v["questions"].as_array().into_iter().flatten().take(manque) {
                let p = |k: &str| x[k].as_str().unwrap_or("").trim().to_string();
                let q = Question { question: p("question"), reponse: p("reponse"), genre: genre.to_string(), preuve: p("citation"), notion: p("notion") };
                if q.question.is_empty() || q.reponse.is_empty() || !cite(&q.preuve, &cours) || r.quiz.iter().any(|o| o.question == q.question || (o.preuve == q.preuve && o.reponse == q.reponse)) { continue; }
                r.quiz.push(q);
            }
        }
    }
    // Les exercices : un par un, du plus simple au plus dur.
    let forme = schema(&[("notions", json!({ "type": "array", "items": t(), "maxItems": 3 })), ("titre", t()), ("enonce", t()), ("corrige", t())]);
    let niveaux = [(4.0, "simple"), (5.0, "moyen"), (5.0, "difficile"), (6.0, "un peu plus difficile que le contrôle, il croise plusieurs notions")];
    for (n, (points, niveau)) in niveaux.iter().enumerate() {
        for essai in 0..2 {
            suivi("Exercices", n, niveaux.len());
            let deja: Vec<&str> = r.exercices.iter().map(|e| e.titre.as_str()).collect();
            let v = match c.interroger("Réviseur", &format!("Tu écris UN exercice de contrôle, en français, avec son corrigé. Seulement des notions du cours, avec ses notations. « enonce » : complet, il se comprend seul, avec toutes ses données ; pas la réponse. « corrige » : chaque étape, puis le résultat. Vérifie tes calculs. {}", if adaptation.trim().is_empty() { ADAPTATION } else { adaptation }),
                &format!("Chapitre : {titre}{fragiles}\nNiveau : {niveau}. Points : {points}.{}\nDéjà écrits : {}\n\nCours :\n{cours}", if controle.is_empty() { String::new() } else { format!("\nLe contrôle : {controle}.") }, deja.join(" / ")), &forme, 0.3 + essai as f32 * 0.3, jeton).await { Ok(v) => v, Err(p) if p.0 == ARRETE => return Err(p), Err(_) => continue };
            let p = |k: &str| v[k].as_str().unwrap_or("").trim().to_string();
            let e = Exercice { titre: p("titre"), points: *points, enonce: p("enonce"), corrige: p("corrige"), notions: v["notions"].as_array().into_iter().flatten().filter_map(Value::as_str).map(|x| x.trim().to_string()).filter(|x| !x.is_empty()).collect() };
            // Un corrigé qui se trompe dans un calcul est pire que pas d'exercice.
            if e.enonce.chars().count() < 20 || e.corrige.chars().count() < 10 || !calculs_faux(&e.corrige).is_empty() || r.exercices.iter().any(|o| o.enonce == e.enonce) { continue; }
            r.exercices.push(e);
            break;
        }
    }
    if r.quiz.is_empty() && r.exercices.is_empty() { return Err(Panne::de("L'IA locale n'a rien écrit d'assez sûr. Réessaie, ou choisis un modèle plus fort.")); }
    // Toujours sur 20, même s'il manque un exercice.
    let total: f32 = r.exercices.iter().map(|e| e.points).sum();
    for e in &mut r.exercices { e.points = (e.points * 40.0 / total).round() / 2.0; }
    let ecart = 20.0 - r.exercices.iter().map(|e| e.points).sum::<f32>();
    if let Some(e) = r.exercices.last_mut() { e.points += ecart; }
    Ok(r)
}

/// Un cours trop long : les parties qui parlent des notions fragiles d'abord, puis le reste, dans l'ordre du cours.
fn choisir(cours: &str, notions: &[String], max: usize) -> String {
    if cours.len() <= max { return cours.into(); }
    let l = coeur::documents::morceaux(cours, 1500);
    let s = |t: &str| coeur::sensible::simplifier(t);
    let poids = |m: &str| { let m = s(m); notions.iter().take(8).filter(|n| m.contains(&s(n))).count() };
    let mut ordre: Vec<usize> = (0..l.len()).collect();
    ordre.sort_by_key(|i| (std::cmp::Reverse(poids(&l[*i])), *i));
    let (mut pris, mut taille) = (Vec::new(), 0);
    for i in ordre { if taille + l[i].len() <= max { taille += l[i].len(); pris.push(i); } }
    pris.sort_unstable();
    pris.into_iter().map(|i| l[i].as_str()).collect()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Correction { pub note: f32, /** De 0 à 1 : deux corrections séparées tombent-elles d'accord ? */ pub confiance: f32, pub exercices: Vec<Corrige>, pub notions: Vec<(String, Niveau)> }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Corrige { pub points: f32, pub sur: f32, pub remarque: String }

/// Corrige une copie, deux fois. La note la plus basse est gardée ; l'écart entre les deux donne la confiance.
pub async fn corriger(c: &Coeur, contenu: &Contenu, copie: &str, jeton: &Jeton, suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<Correction, Panne> {
    if copie.trim().chars().count() < 3 { return Err(Panne::de("Copie vide.")); }
    let forme = schema(&[("reponse_trouvee", json!({ "type": "string", "maxLength": 1500 })), ("erreurs", json!({ "type": "array", "items": { "type": "string", "maxLength": 300 }, "maxItems": 4 })), ("points", json!({ "type": "number" })), ("remarque", json!({ "type": "string", "maxLength": 500 }))]);
    let mut r = Correction { note: 0.0, confiance: 1.0, exercices: vec![], notions: vec![] };
    let mut ecarts = 0.0;
    let copie: String = copie.chars().take(9000).collect();
    for (n, e) in contenu.exercices.iter().enumerate() {
        let mut l: Vec<(f32, String)> = Vec::new();
        for (k, ton) in ["Tu corriges sévèrement et avec précision la copie d'un élève.", "Tu es un second correcteur, exigeant. Tu notes seulement ce qui est écrit dans la copie."].iter().enumerate() {
            suivi("Correction", n * 2 + k, contenu.exercices.len() * 2);
            let v = match c.interroger("Réviseur", &format!("{ton} « reponse_trouvee » : ce que l'élève a écrit pour CET exercice, recopié de la copie, ou vide. « erreurs » : chaque faute ou oubli par rapport au corrigé. « points » : de 0 au maximum ; 0 si rien n'est écrit ; des points partiels pour une étape juste. « remarque » : deux phrases, à l'élève (« tu »)."),
                &format!("Exercice {} sur {} points :\n{}\n\nCorrigé :\n{}\n\nCopie de l'élève (toute la copie) :\n<<<\n{copie}\n>>>", n + 1, e.points, e.enonce, e.corrige), &forme, 0.0, jeton).await { Ok(v) => v, Err(p) if p.0 == ARRETE => return Err(p), Err(_) => continue };
            let vu = v["reponse_trouvee"].as_str().unwrap_or("").trim();
            // Rien trouvé, ou une réponse que l'élève n'a pas écrite : zéro.
            let ecrit = !vu.is_empty() && coeur::documents::couverture(vu, &copie).0 >= 60;
            let p = if ecrit { (v["points"].as_f64().unwrap_or(0.0) as f32).clamp(0.0, e.points) } else { 0.0 };
            l.push(((p * 2.0).floor() / 2.0, if ecrit { v["remarque"].as_str().unwrap_or("").trim().chars().take(500).collect() } else { "Pas de réponse trouvée pour cet exercice.".into() }));
        }
        l.sort_by(|a, b| a.0.total_cmp(&b.0));
        let (bas, haut) = match (l.first(), l.last()) { (Some(a), Some(b)) => (a.clone(), b.0), _ => return Err(Panne::de("L'IA locale n'a pas su corriger. Rien n'est noté.")) };
        ecarts += if l.len() < 2 { e.points } else { haut - bas.0 };
        for x in &e.notions { let v = Niveau::de(bas.0 / e.points); match r.notions.iter_mut().find(|y| y.0 == *x) { Some(y) => if (v as u8) < (y.1 as u8) { y.1 = v }, None => r.notions.push((x.clone(), v)) } }
        r.note += bas.0;
        r.exercices.push(Corrige { points: bas.0, sur: e.points, remarque: bas.1 });
    }
    r.confiance = (1.0 - ecarts / 20.0).clamp(0.0, 1.0);
    Ok(r)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn un_long_cours_garde_les_notions_fragiles() {
        let mut c: Vec<String> = (0..30).map(|i| format!("Partie {i}. {}\n", "Du texte ordinaire. ".repeat(20))).collect();
        c[25] = format!("La barbotine colle les pièces. {}\n", "Suite. ".repeat(60));
        let r = choisir(&c.concat(), &["Barbotine".into()], 5000);
        assert!(r.len() <= 5000 && r.contains("barbotine") && r.starts_with("Partie 0"));
    }
}
