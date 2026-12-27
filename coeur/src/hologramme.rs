//! Un hologramme demandé en une phrase : l'IA locale choisit le modèle et le remplit.
//! Elle rend une liste simple, la même pour tous les modèles ; l'interface la met en forme.
//! Un nombre n'est gardé que s'il est écrit dans la demande, la réponse d'avant ou les notes : l'IA n'en invente aucun.

use crate::{memoire::projets::Portee, Coeur, Panne};
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub const AGENT: &str = "Hologrammes";
const LU: usize = 3000;
const ELEMENTS: usize = 14;
/// Ce que chaque modèle montre. « assemblable » (le PC) est rempli par le code, avec de vraies mesures.
const MODELES: [(&str, &str); 15] = [
    ("anneau", "2 à 4 pourcentages, en jauges"), ("cadran", "une seule mesure qui compte"), ("filament", "une courbe dans le temps"), ("barres", "comparer des quantités"),
    ("radar", "des scores sur plusieurs axes, de 0 à 100"), ("grappes", "des idées ou des thèmes, sans nombres"), ("organigramme", "qui dépend de qui, une famille, une organisation"),
    ("ville", "des lieux"), ("galaxie", "des choses autour d'un centre, une collection, des planètes"), ("silhouette", "le corps ou le visage"), ("chaleur", "un nombre par jour, avec des dates"),
    ("frise", "des étapes dans l'ordre, un planning, une histoire"), ("flux", "des choses rangées dans des boîtes"), ("nuit", "ce qui se passe heure par heure"), ("repartition", "les parts d'un tout, en pourcentages")];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Element { pub nom: String, #[serde(default)] pub valeur: Option<f64>, #[serde(default)] pub groupe: String, #[serde(default)] pub quand: String, #[serde(default)] pub detail: String }

#[derive(Debug, Clone, Serialize)]
pub struct Hologramme {
    pub modele: String,
    pub titre: String,
    pub unite: String,
    pub elements: Vec<Element>,
    /// Faux : aucun modèle ne va vraiment, celui-ci est le plus proche.
    pub convient: bool,
    /// Les notes qui ont servi. Vide : rien dans les notes.
    pub notes: Vec<String>,
    /// Les noms viennent-ils de ce que Kayd a écrit ? Sinon, de ce que sait l'IA : à vérifier.
    pub appuye: bool,
    /// Nombres retirés parce qu'ils n'étaient écrits nulle part.
    pub retires: usize,
    pub ms: u64,
}

/// Les nombres écrits dans un texte : « 1 250,5 », « 62 % », « -3 ».
fn nombres(t: &str) -> Vec<f64> {
    let c: Vec<char> = t.chars().collect();
    let (mut l, mut i) = (Vec::new(), 0);
    let blanc = |x: char| matches!(x, ' ' | '\u{a0}' | '\u{202f}');
    while i < c.len() {
        if !c[i].is_ascii_digit() { i += 1; continue; }
        let moins = i > 0 && matches!(c[i - 1], '-' | '−') && (i < 2 || !c[i - 2].is_alphanumeric());
        let mut s = String::new();
        while i < c.len() {
            if c[i].is_ascii_digit() { s.push(c[i]); i += 1; }
            else if matches!(c[i], ',' | '.') && !s.contains('.') && c.get(i + 1).is_some_and(char::is_ascii_digit) { s.push('.'); i += 1; }
            // Les milliers : une espace puis exactement trois chiffres. « 12 500 » donne aussi 12 et 500, au cas où.
            else if blanc(c[i]) && s.len() <= 3 && !s.contains('.') && c[i + 1..].iter().take_while(|x| x.is_ascii_digit()).count() == 3 {
                l.extend(s.parse::<f64>()); l.extend(c[i + 1..i + 4].iter().collect::<String>().parse::<f64>()); i += 1;
            } else { break; }
        }
        if let Ok(x) = s.parse::<f64>() { l.push(x); if moins { l.push(-x); } }
    }
    l
}
fn mots(t: &str) -> Vec<String> { crate::memoire::recherche::mots_utiles(t) }

/// Trie la réponse de l'IA. `texte` : tout ce qu'elle a lu.
fn verifier(v: &Value, texte: &str) -> Option<Hologramme> {
    let court = |x: &Value, n: usize| x.as_str().unwrap_or("").split_whitespace().collect::<Vec<_>>().join(" ").chars().take(n).collect::<String>();
    let ecrits = nombres(texte);
    let connus: std::collections::HashSet<String> = mots(texte).into_iter().collect();
    let (mut retires, mut appuyes, mut elements) = (0, 0, Vec::<Element>::new());
    for x in v["elements"].as_array()?.iter().take(ELEMENTS) {
        let nom = court(&x["nom"], 40);
        if nom.is_empty() { continue; }
        let mut valeur = x["valeur"].as_f64();
        if valeur.is_some_and(|n| !ecrits.iter().any(|e| (e - n).abs() < 1e-6)) { valeur = None; retires += 1; }
        let m = mots(&nom);
        if m.is_empty() || m.iter().any(|x| connus.contains(x)) { appuyes += 1; }
        let quand = court(&x["quand"], 24);
        // Une date ou une heure aussi doit être écrite quelque part.
        let quand = if nombres(&quand).iter().all(|n| ecrits.contains(n)) { quand } else { String::new() };
        let e = Element { nom, valeur, groupe: court(&x["groupe"], 40), quand, detail: court(&x["detail"], 120) };
        if !elements.contains(&e) { elements.push(e); }
    }
    let modele = v["modele"].as_str().filter(|m| MODELES.iter().any(|x| x.0 == *m))?.to_string();
    let appuye = appuyes * 2 >= elements.len();
    (!elements.is_empty()).then(|| Hologramme { modele, titre: court(&v["titre"], 60), unite: court(&v["unite"], 12), elements, convient: v["convient"] != false, notes: vec![], appuye, retires, ms: 0 })
}

impl Coeur {
    /// `avant` : la dernière réponse de JARVIS, pour « montre ça en hologramme ».
    pub async fn hologramme(&self, sujet: &str, avant: &str, jeton: &Jeton) -> Result<Hologramme, Panne> {
        let debut = std::time::Instant::now();
        let sujet = sujet.trim();
        if sujet.is_empty() || sujet.chars().count() > 1000 { return Err(Panne::de("Dis en une phrase ce que tu veux voir.")); }
        let sources = if self.memoire.vide() { vec![] } else { self.passages(sujet.into(), Portee::Libre, |_| true, jeton).await };
        let mut lu = format!("Demande : {sujet}");
        if !avant.trim().is_empty() { lu.push_str(&format!("\n\nTa réponse d'avant :\n{}", avant.trim().chars().take(LU / 2).collect::<String>())); }
        let mut notes = Vec::new();
        for s in &sources {
            if lu.chars().count() > LU { break; }
            lu.push_str(&format!("\n\nNote « {} » :\n{}", s.titre, s.passage.chars().take(900).collect::<String>()));
            notes.push(s.titre.clone());
        }
        notes.dedup();
        let court = |n: usize| json!({ "type": "string", "maxLength": n });
        let noms: Vec<&str> = MODELES.iter().map(|m| m.0).collect();
        let forme = json!({ "type": "object", "required": ["modele", "convient", "titre", "unite", "elements"], "properties": {
            "modele": { "type": "string", "enum": noms }, "convient": { "type": "boolean" }, "titre": court(40), "unite": court(10),
            "elements": { "type": "array", "minItems": 1, "maxItems": ELEMENTS, "items": { "type": "object", "required": ["nom", "valeur", "groupe", "quand", "detail"], "properties": { "nom": court(30), "valeur": { "type": ["number", "null"] }, "groupe": court(30), "quand": court(20), "detail": court(80) } } } } });
        let consigne = format!("Tu prépares un hologramme : tu choisis un modèle et tu le remplis avec ce qui est écrit.\nLes modèles :\n{}\n« convient » : faux si aucun modèle ne va vraiment. Chaque élément : « nom » (1 à 3 mots), « valeur » (un nombre écrit dans le texte, sinon null), « groupe » (à quoi il appartient, sinon vide), « quand » (heure ou date écrite dans le texte, sinon vide), « detail » (une phrase courte, ou vide). N'invente aucun nombre. Ignore les notes qui ne parlent pas de la demande. 12 éléments au plus, en français.",
            MODELES.iter().map(|(n, x)| format!("- {n} : {x}")).collect::<Vec<_>>().join("\n"));
        let v = self.interroger_avec(self.modele_local().await?, AGENT, &consigne, &lu, &forme, 0.1, jeton).await?;
        let mut h = verifier(&v, &lu).ok_or(Panne::de("L'IA n'a rien trouvé à montrer sur ce sujet."))?;
        // Une note n'est citée que si un élément en vient.
        h.notes = sources.iter().filter(|s| { let m = mots(&s.passage); h.elements.iter().any(|e| mots(&e.nom).iter().any(|x| m.contains(x))) }).map(|s| s.titre.clone()).filter(|t| notes.contains(t)).collect();
        h.notes.sort();
        h.notes.dedup();
        if h.titre.is_empty() { h.titre = sujet.chars().take(40).collect(); }
        h.ms = debut.elapsed().as_millis() as u64;
        Ok(h)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lit_les_nombres_comme_on_les_ecrit() {
        assert_eq!(nombres("Loyer 1 250,50 €, 62 % et -3 °C le 2026-12-23"), [1.0, 250.0, 1250.5, 62.0, 3.0, -3.0, 2026.0, 12.0, 23.0]);
        assert_eq!(nombres("rien"), Vec::<f64>::new());
        assert!(nombres("v1.2.3").contains(&1.2));
        assert!(nombres("12 5000").contains(&5000.0));
    }
    #[test]
    fn aucun_nombre_invente() {
        let v = json!({ "modele": "barres", "convient": true, "titre": "Dépenses", "unite": "€", "elements": [
            { "nom": "Loyer", "valeur": 620, "groupe": "", "quand": "", "detail": "" }, { "nom": "Courses", "valeur": 310.5, "groupe": "", "quand": "le 14 mars", "detail": "" }, { "nom": "Cinéma", "valeur": null }, { "nom": "" }] });
        let h = verifier(&v, "Mes dépenses : loyer 620 €, courses 210,50 €").unwrap();
        assert_eq!(h.elements.iter().map(|e| e.valeur).collect::<Vec<_>>(), [Some(620.0), None, None]);
        assert_eq!((h.retires, h.appuye, h.elements[1].quand.as_str()), (1, true, ""));
        assert!(!verifier(&json!({ "modele": "galaxie", "elements": [{ "nom": "Jupiter" }, { "nom": "Saturne" }] }), "Demande : les planètes").unwrap().appuye);
        assert!(verifier(&json!({ "modele": "inconnu", "elements": [{ "nom": "x" }] }), "x").is_none());
        assert!(verifier(&json!({ "modele": "barres", "elements": [] }), "x").is_none());
    }
}
