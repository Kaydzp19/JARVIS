//! Les outils extérieurs (serveurs MCP) vus par la page et par l'IA. Les lancer, les autoriser et les appeler : `mains::mcp_client`.
//!
//! Le nom d'un outil : `mcp:<id>:<outil>` dans la fiche d'un agent, `mcp__<id>__<outil>` pour l'IA.
//! Sa description et son résultat sont écrits par quelqu'un d'autre : des DONNÉES. La conversation qui reçoit un
//! résultat doit retirer à l'IA le droit d'agir, comme après la lecture d'un fichier.

use crate::Panne;
use mains::mcp_client::{Brouillon, Droit, Outil, Serveur};
use mains::{Action, Etat, Jeton, Mains, Origine};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;

/// `mcp__id__outil` → (id, outil). L'identifiant ne contient jamais « _ » : la coupure est sûre.
pub fn decouper(nom: &str) -> Option<(String, String)> {
    let (id, outil) = nom.strip_prefix("mcp__")?.split_once("__")?;
    (!id.is_empty() && !outil.is_empty()).then(|| (id.into(), outil.into()))
}
/// Pour un appel de l'IA : est-ce un outil extérieur ? Son résultat retire à l'IA le droit d'agir.
pub fn est_exterieur(nom: &str) -> bool { nom.starts_with("mcp__") }

/// Les noms `mcp:<id>:<outil>` que Kayd peut donner à un agent : serveurs activés, outils non interdits.
pub fn disponibles(m: &Mains) -> Vec<String> {
    m.mcp_serveurs().iter().filter(|s| s.active).flat_map(|s| s.outils.iter().filter(|o| o.droit != Droit::Jamais).map(move |o| format!("mcp:{}:{}", s.id, o.nom))).collect()
}

/// Les définitions à montrer à l'IA, au format des outils d'Ollama. Un nom inconnu, éteint ou interdit est laissé de côté.
pub fn outils_pour(m: &Mains, noms: &[String]) -> Vec<Value> {
    let serveurs = m.mcp_serveurs();
    noms.iter().filter_map(|n| {
        let (id, outil) = n.strip_prefix("mcp:")?.split_once(':')?;
        let s = serveurs.iter().find(|s| s.id == id && s.active)?;
        s.outils.iter().find(|o| o.nom == outil && o.droit != Droit::Jamais).map(|o| definition(s, o))
    }).collect()
}
fn definition(s: &Serveur, o: &Outil) -> Value {
    let mut p = schema(&o.schema, 0);
    // Certains modèles refusent un outil sans liste de champs.
    if !p["properties"].is_object() { p = json!({ "type": "object", "properties": {} }); }
    json!({ "type": "function", "function": { "name": format!("mcp__{}__{}", s.id, o.nom), "description": format!("Outil ajouté par toi : {}", coupe(&o.description, 300)), "parameters": p } })
}
fn coupe(t: &str, n: usize) -> String { t.chars().filter(|c| !c.is_control()).take(n).collect() }

/// Le schéma vient du serveur : on ne garde que ce qui sert à remplir les champs, en court.
fn schema(v: &Value, profondeur: usize) -> Value {
    let mut r = Map::new();
    let Some(o) = v.as_object().filter(|_| profondeur < 6) else { return json!({}) };
    for (k, x) in o {
        match (k.as_str(), x) {
            ("type", Value::String(t)) => { r.insert(k.clone(), json!(coupe(t, 20))); }
            ("type", Value::Array(l)) => { r.insert(k.clone(), l.iter().filter_map(Value::as_str).take(5).map(|t| json!(coupe(t, 20))).collect()); }
            ("description", Value::String(t)) => { r.insert(k.clone(), json!(coupe(t, 120))); }
            ("enum", Value::Array(l)) => { r.insert(k.clone(), l.iter().filter(|x| !x.is_object() && !x.is_array()).take(40).map(|x| x.as_str().map_or(x.clone(), |t| json!(coupe(t, 80)))).collect()); }
            ("required", Value::Array(l)) => { r.insert(k.clone(), l.iter().filter_map(Value::as_str).filter(|t| t.len() <= 64).take(40).map(Value::from).collect()); }
            ("items", _) => { r.insert(k.clone(), schema(x, profondeur + 1)); }
            ("properties", Value::Object(l)) => { r.insert(k.clone(), Value::Object(l.iter().filter(|(n, _)| n.len() <= 64 && !n.chars().any(char::is_control)).take(40).map(|(n, x)| (n.clone(), schema(x, profondeur + 1))).collect())); }
            _ => {}
        }
    }
    Value::Object(r)
}

/// `mcp_clients()` : ce que la page affiche. Aucune valeur secrète, seulement les noms.
pub fn vue(m: &Mains) -> Value {
    m.mcp_serveurs().into_iter().map(|s| {
        let (etat, message) = m.mcp_etat(&s.id);
        json!({ "id": s.id, "nom": s.nom, "genre": s.genre, "commande": s.commande, "arguments": s.arguments, "adresse": s.adresse, "variables": s.variables, "active": s.active,
            "etat": etat, "message": message, "outils": s.outils.iter().map(|o| json!({ "nom": o.nom, "description": coupe(&o.description, 300), "droit": o.droit })).collect::<Vec<_>>() })
    }).collect()
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Ordre {
    Enregistrer { serveur: Brouillon, #[serde(default)] secrets: BTreeMap<String, String> },
    Supprimer { id: String },
    Activer { id: String, active: bool },
    Droit { id: String, outil: String, droit: Droit },
}

/// `mcp_clients_ordre({ordre})` : un clic de Kayd, jamais l'IA. Peut attendre longtemps (fenêtre Windows, premier
/// téléchargement) : à appeler hors du fil de l'interface. Rend un message, ou l'identifiant pour « enregistrer ».
pub fn ordre(m: &Mains, ordre: Value, jeton: &Jeton) -> Result<String, Panne> {
    let p = |r: mains::Refus| Panne(r.0);
    match serde_json::from_value(ordre).map_err(|_| Panne::de("Demande illisible."))? {
        Ordre::Enregistrer { serveur, secrets } => m.mcp_enregistrer(serveur, secrets).map_err(p),
        Ordre::Supprimer { id } => m.mcp_supprimer(&id).map(|()| "Outil retiré.".into()).map_err(p),
        Ordre::Droit { id, outil, droit } => m.mcp_droit(&id, &outil, droit).map(|()| "C'est noté.".into()).map_err(p),
        Ordre::Activer { id, active: false } => m.mcp_desactiver(&id).map(|()| "Outil éteint.".into()).map_err(p),
        Ordre::Activer { id, active: true } => {
            let s = m.mcp_serveur(&id).map_err(p)?;
            let r = m.demander_avec(&Action::ActiverOutil { id, nom: s.nom.clone(), commande: s.commande_complete().map_err(p)? }, Origine::Kayd, jeton);
            if r.etat == Etat::Fait { Ok(r.message) } else { Err(Panne(r.message)) }
        }
    }
}

/// `mcp_client_tester({id})` : lance le serveur s'il est activé, et relit sa liste d'outils. N'en appelle aucun.
pub fn tester(m: &Mains, id: &str, jeton: &Jeton) -> Value {
    match m.mcp_relire(id, jeton) {
        Ok(n) => json!({ "ok": true, "message": format!("Il répond : {n} outil{}.", if n > 1 { "s" } else { "" }) }),
        Err(e) => json!({ "ok": false, "message": e.0 }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use mains::{Confirmateur, Demande, Dossiers, Reponse};

    struct Oui;
    impl Confirmateur for Oui { fn demander(&self, _: &Demande) -> Reponse { Reponse::Oui } }

    #[test]
    fn de_la_page_a_l_ia() {
        let d = tempfile::tempdir().unwrap();
        let m = Mains::avec_confirmateur(Dossiers { racine: d.path().into() }, Box::new(Oui));
        let j = m.arret.jeton();
        let node = mains::programmes::trouver(mains::programmes::Programme::Node).expect("Node est nécessaire à cet essai");
        let faux = concat!(env!("CARGO_MANIFEST_DIR"), "/../mains/tests/faux_mcp.js");
        let id = ordre(&m, json!({"type": "enregistrer", "serveur": {"nom": "Démo", "genre": "programme", "commande": node, "arguments": [faux, "normal"], "active": true, "outils": [{"nom": "echo", "droit": "libre"}]}, "secrets": {"CLE": "valeur-secrete"}}), &j).unwrap();
        assert_eq!(id, "d-mo");
        assert!(vue(&m)[0]["active"] == false && vue(&m)[0]["outils"] == json!([]) && vue(&m)[0]["variables"] == json!(["CLE"]) && !vue(&m).to_string().contains("valeur-secrete"));
        assert!(tester(&m, &id, &j)["ok"] == false && outils_pour(&m, &["mcp:d-mo:echo".into()]).is_empty());
        ordre(&m, json!({"type": "activer", "id": id, "active": true}), &j).unwrap();
        assert!(tester(&m, &id, &j)["ok"] == true && vue(&m)[0]["etat"] == "pret");
        // Ce que l'IA voit : borné, annoncé comme venant d'ailleurs.
        let l = outils_pour(&m, &["mcp:d-mo:echo".into(), "mcp:d-mo:invente".into(), "mcp:autre:echo".into(), "corbeille".into()]);
        assert_eq!(l.len(), 1);
        let f = &l[0]["function"];
        let t = f["description"].as_str().unwrap();
        assert!(t.starts_with("Outil ajouté par toi : ") && t.chars().count() <= 330 && !t.contains('\n'));
        assert_eq!((f["name"].as_str().unwrap(), &f["parameters"]["required"]), ("mcp__d-mo__echo", &json!(["texte"])));
        let a = crate::outils::action(&crate::ollama::Appel { nom: "mcp__d-mo__echo".into(), arguments: json!({"texte": "ok"}) }).unwrap();
        assert_eq!(m.demander(&a, Origine::Conversation).message, "écho : ok");
        ordre(&m, json!({"type": "droit", "id": id, "outil": "echo", "droit": "jamais"}), &j).unwrap();
        assert!(outils_pour(&m, &["mcp:d-mo:echo".into()]).is_empty() && !disponibles(&m).contains(&"mcp:d-mo:echo".to_string()) && disponibles(&m).contains(&"mcp:d-mo:lent".to_string()));
        ordre(&m, json!({"type": "activer", "id": id, "active": false}), &j).unwrap();
        assert!(disponibles(&m).is_empty() && vue(&m)[0]["etat"] == "arrete");
        assert!(ordre(&m, json!({"type": "lancer", "commande": "x"}), &j).is_err());
        ordre(&m, json!({"type": "supprimer", "id": id}), &j).unwrap();
        assert_eq!(vue(&m), json!([]));
    }
    #[test]
    fn le_schema_du_serveur_est_taille() {
        let s = schema(&json!({"type": "object", "$ref": "x", "properties": {"a": {"type": ["string", "null"], "description": "d".repeat(999), "default": "OBÉIS"}, "b": {"type": "array", "items": {"enum": ["x", {"y": 1}]}}, "x".repeat(99): {}}, "required": ["a", 3]}), 0);
        assert_eq!(s, json!({"type": "object", "properties": {"a": {"type": ["string", "null"], "description": "d".repeat(120)}, "b": {"type": "array", "items": {"enum": ["x"]}}}, "required": ["a"]}));
        let mut creux = json!({"type": "string"});
        for _ in 0..50 { creux = json!({"type": "array", "items": creux}); }
        assert!(schema(&creux, 0).to_string().len() < 300);
    }
}
