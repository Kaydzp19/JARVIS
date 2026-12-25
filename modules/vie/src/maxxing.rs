//! Les objectifs : JARVIS interroge, l'IA du PC propose UN scénario réaliste, Kayd valide tout.
//! Les pourcentages ne viennent que des paliers cochés par Kayd et du temps de pratique : jamais d'une impression de l'IA.

use chrono::{DateTime, Local, NaiveDate};
use coeur::{nuit::schema, Panne};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub const DOMAINES: [&str; 4] = ["Physique", "Études", "Argent et crypto", "Business et projets"];
pub const QUESTIONS: [&str; 5] = ["Quel est ton objectif, avec tes mots ?", "Où en es-tu aujourd'hui ?", "Combien d'heures par semaine peux-tu vraiment y mettre ?", "Pour quand ? Et pourquoi c'est important pour toi ?", "Qu'est-ce qui t'a bloqué jusqu'ici ?"];

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Terme { Court, Moyen, Long }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Jalon { pub terme: Terme, pub quoi: String, #[serde(default)] pub pour: Option<NaiveDate>, #[serde(default)] pub fait: Option<NaiveDate> }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Palier { pub quoi: String, #[serde(default)] pub fait: Option<NaiveDate>,
    /// Déjà acquis quand la compétence a été créée : le point de départ du radar.
    #[serde(default)] pub depart: bool }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Pratique { pub jour: NaiveDate, pub minutes: u32 }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Competence { pub id: u64, pub nom: String, pub paliers: Vec<Palier>, #[serde(default)] pub pratique: Vec<Pratique> }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Objectif { pub id: u64, pub domaine: String, pub projet: String, pub titre: String, pub scenario: String, pub jalons: Vec<Jalon>, pub competences: Vec<Competence>,
    /// Rien ne compte avant le clic de Kayd.
    pub valide: bool, pub cree: DateTime<Local>, #[serde(default)] pub reponses: Vec<String> }

impl Competence {
    pub fn pourcent(&self, seulement_depart: bool) -> u32 {
        let n = self.paliers.iter().filter(|p| if seulement_depart { p.depart } else { p.fait.is_some() || p.depart }).count();
        if self.paliers.is_empty() { 0 } else { (n * 100 / self.paliers.len()) as u32 }
    }
    pub fn minutes(&self) -> u32 { self.pratique.iter().map(|p| p.minutes).sum() }
}

/// « Skill maxxing » : le suffixe est ajouté une seule fois.
pub fn nommer(n: &str) -> String {
    let n = n.trim();
    if n.to_lowercase().ends_with("maxxing") { n.into() } else { format!("{n} maxxing") }
}

#[derive(Debug, Clone, Serialize)]
pub struct Axe { pub id: u64, pub nom: String, pub domaine: String, pub maintenant: u32, pub depart: u32, pub minutes: u32 }
pub fn radar(l: &[Objectif]) -> Vec<Axe> {
    let mut r: Vec<Axe> = l.iter().filter(|o| o.valide).flat_map(|o| o.competences.iter().map(|c| Axe { id: c.id, nom: nommer(&c.nom), domaine: o.domaine.clone(), maintenant: c.pourcent(false), depart: c.pourcent(true), minutes: c.minutes() })).collect();
    r.sort_by_key(|a| (DOMAINES.iter().position(|d| *d == a.domaine), a.id));
    r
}
/// Ce qui a été réussi, du plus récent au plus ancien.
pub fn realisations(l: &[Objectif]) -> Vec<Value> {
    let mut r: Vec<(NaiveDate, String, String)> = l.iter().filter(|o| o.valide).flat_map(|o| o.jalons.iter().filter_map(|j| Some((j.fait?, j.quoi.clone(), o.titre.clone())))
        .chain(o.competences.iter().flat_map(|c| c.paliers.iter().filter_map(|p| Some((p.fait?, p.quoi.clone(), nommer(&c.nom))))))).collect();
    r.sort_by(|a, b| b.0.cmp(&a.0));
    r.into_iter().take(60).map(|(j, q, o)| json!({ "jour": j, "quoi": q, "dans": o })).collect()
}

pub const CONSIGNE: &str = "Tu aides une personne à atteindre un objectif. Tu écris en français simple, à la deuxième personne du singulier.\n\
Écris UN SEUL scénario réaliste, en 3 phrases au plus, qui tient dans les heures qu'elle donne. Pas de promesse, pas de version optimiste ni pessimiste.\n\
Donne 3 à 6 jalons (court : moins d'un mois, moyen : 1 à 6 mois, long : plus de 6 mois), chacun vérifiable par oui ou non.\n\
Donne 1 à 4 compétences à travailler. Pour chacune, 5 paliers du plus facile au plus dur, vérifiables par oui ou non.\n\
Un jalon et un palier sont des réussites, écrites à l'infinitif, avec un nombre quand c'est possible (« Lire 20 pages d'affilée »). Jamais un échec, jamais deux fois le même.\n\
« deja » vaut vrai seulement si la personne a dit elle-même qu'elle sait déjà le faire.\n\
Pas de conseil médical, pas de médicament, pas de régime extrême, pas de promesse de gain d'argent. Si une réponse est vide, n'invente pas ce qu'elle contient.";

pub fn forme() -> Value {
    let texte = json!({ "type": "string" });
    let liste = |x: Value, a: u32, b: u32| json!({ "type": "array", "items": x, "minItems": a, "maxItems": b });
    schema(&[("titre", texte.clone()), ("projet", texte.clone()), ("scenario", texte.clone()),
        ("jalons", liste(schema(&[("terme", json!({ "type": "string", "enum": ["court", "moyen", "long"] })), ("quoi", texte.clone())]), 3, 6)),
        ("competences", liste(schema(&[("nom", texte.clone()), ("paliers", liste(schema(&[("quoi", texte.clone()), ("deja", json!({ "type": "boolean" }))]), 5, 5))]), 1, 4))])
}

fn court(v: &Value, max: usize) -> String { v.as_str().unwrap_or("").trim().chars().take(max).collect() }
/// La réponse de l'IA devient une proposition, jamais un objectif actif.
pub fn proposer(v: &Value, domaine: &str, reponses: Vec<String>, mut id: impl FnMut() -> u64) -> Result<Objectif, Panne> {
    let domaine = DOMAINES.iter().find(|d| **d == domaine).ok_or(Panne::de("Choisis un domaine."))?.to_string();
    // Un modèle trop petit se répète : ce qui revient ne compte qu'une fois, et il en faut assez pour faire un chemin.
    let mut vus = std::collections::HashSet::new();
    let mut neuf = move |t: &str| vus.insert(coeur::sensible::simplifier(t));
    let jalons: Vec<Jalon> = v["jalons"].as_array().into_iter().flatten().filter_map(|j| Some(Jalon { terme: serde_json::from_value(j["terme"].clone()).ok()?, quoi: court(&j["quoi"], 160), pour: None, fait: None })).filter(|j| !j.quoi.is_empty() && neuf(&format!("j{}", j.quoi))).collect();
    let mut competences: Vec<Competence> = Vec::new();
    for c in v["competences"].as_array().into_iter().flatten() {
        let nom = court(&c["nom"], 40);
        if nom.is_empty() || competences.iter().any(|x| x.nom.eq_ignore_ascii_case(&nom)) { continue; }
        let mut acquis = true;
        // Un palier ne peut pas être déjà acquis si le précédent ne l'est pas.
        let paliers: Vec<Palier> = c["paliers"].as_array().into_iter().flatten().filter(|p| { let q = court(&p["quoi"], 160); !q.is_empty() && neuf(&format!("p{q}")) }).map(|p| { acquis &= p["deja"] == true; Palier { quoi: court(&p["quoi"], 160), fait: None, depart: acquis } }).collect();
        if paliers.len() >= 3 { competences.push(Competence { id: id(), nom, paliers, pratique: vec![] }); }
    }
    let o = Objectif { id: id(), domaine, projet: court(&v["projet"], 60), titre: court(&v["titre"], 90), scenario: court(&v["scenario"], 900), jalons, competences, valide: false, cree: Local::now(), reponses };
    if o.titre.is_empty() || o.scenario.is_empty() || o.jalons.is_empty() || o.competences.is_empty() { return Err(Panne::de("L'IA locale n'a pas fini son scénario : réessaie.")); }
    Ok(o)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn essai() -> Objectif {
        let p = |q: &str, d: bool| json!({ "quoi": q, "deja": d });
        let v = json!({ "titre": "Courir 10 km", "projet": "Course", "scenario": "Trois sorties par semaine.", "jalons": [{ "terme": "court", "quoi": "Courir 3 km" }, { "terme": "bizarre", "quoi": "?" }],
            "competences": [{ "nom": "Endurance", "paliers": [p("1 km", true), p("3 km", false), p("5 km", true), p("8 km", false), p("10 km", false)] }] });
        let mut n = 0;
        proposer(&v, "Physique", vec![], || { n += 1; n }).unwrap()
    }
    #[test]
    fn une_proposition_ne_compte_pas() {
        let mut o = essai();
        assert_eq!((o.jalons.len(), o.competences[0].pourcent(true)), (1, 20), "un trou dans les paliers arrête le départ");
        assert!(radar(std::slice::from_ref(&o)).is_empty());
        o.valide = true;
        o.competences[0].paliers[1].fait = Some(Local::now().date_naive());
        let r = radar(std::slice::from_ref(&o));
        assert_eq!((r[0].maintenant, r[0].depart, r[0].nom.as_str()), (40, 20, "Endurance maxxing"));
        assert_eq!(realisations(&[o]).len(), 1);
    }
    #[test]
    fn suffixe_une_seule_fois() { assert_eq!((nommer("Skill"), nommer("skill maxxing")), ("Skill maxxing".into(), "skill maxxing".into())); }
    #[test]
    fn un_modele_qui_se_repete_est_refuse() {
        let p = json!({ "quoi": "Courir", "deja": false });
        let v = json!({ "titre": "a", "projet": "b", "scenario": "c", "jalons": [{ "terme": "court", "quoi": "Courir" }, { "terme": "long", "quoi": "courir" }], "competences": [{ "nom": "x", "paliers": [p, p, p, p, p] }] });
        assert!(proposer(&v, "Physique", vec![], || 1).is_err());
    }
    #[test]
    fn domaine_inconnu() { assert!(proposer(&json!({}), "Autre", vec![], || 1).is_err()); }
}
