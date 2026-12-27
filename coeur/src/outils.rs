//! Les outils montrés à l'IA locale : exactement les actions de `mains`, rien de plus.

use crate::ollama::Appel;
use mains::Action;
use serde_json::{json, Value};

pub const CHERCHER: &str = "chercher_fichier";
pub const LIRE: &str = "lire_fichier";
pub const PASSER_LA_MAIN: &str = "passer_la_main";

fn outil(nom: &str, aide: &str, champs: &[(&str, &str)]) -> Value {
    let p: serde_json::Map<String, Value> = champs.iter().map(|(n, d)| (n.to_string(), json!({ "type": "string", "description": d }))).collect();
    json!({ "type": "function", "function": { "name": nom, "description": aide,
        "parameters": { "type": "object", "properties": p, "required": champs.iter().map(|c| c.0).collect::<Vec<_>>() } } })
}

/// `aide_possible` : l'IA peut avouer qu'elle ne sait pas, et une IA plus forte prendra la suite.
pub fn liste(aide_possible: bool) -> Vec<Value> {
    const CH: &str = "Chemin complet, ou qui commence par Bureau, Documents, Téléchargements, Images, Musique ou Vidéos. Exemple : Documents\\liste.txt";
    let mut l = vec![
        outil("creer_dossier", "Crée un dossier vide.", &[("chemin", CH)]),
        outil("creer_fichier", "Crée un nouveau fichier texte (.txt, .md, .csv).", &[("chemin", CH), ("contenu", "Le texte du fichier")]),
        outil("copier", "Copie un fichier ou un dossier.", &[("source", CH), ("destination", CH)]),
        outil("deplacer", "Déplace un fichier ou un dossier.", &[("source", CH), ("destination", CH)]),
        outil("renommer", "Change le nom d'un fichier ou d'un dossier.", &[("source", CH), ("nouveau_nom", "Le nouveau nom, sans dossier")]),
        outil("corbeille", "Met un fichier ou un dossier à la corbeille.", &[("chemin", CH)]),
        outil("supprimer_definitivement", "Supprime pour toujours, sans corbeille. Seulement si on le demande clairement.", &[("chemin", CH)]),
        outil("ouvrir_fichier", "Ouvre un fichier ou un dossier à l'écran.", &[("chemin", CH)]),
        outil("ouvrir_application", "Lance une application installée.", &[("nom", "Son nom dans le menu Démarrer")]),
        outil(CHERCHER, "Trouve des fichiers ou des dossiers du PC par leur nom. À utiliser d'abord quand on ne donne pas le chemin.", &[("mots", "Un ou deux mots du nom")]),
        outil(LIRE, "Lit le texte d'un fichier (texte, PDF, Word, diaporama) pour répondre à une question dessus.", &[("chemin", CH)]),
        outil("ouvrir_site", "Ouvre un site web dans le navigateur.", &[("adresse", "L'adresse du site")]),
    ];
    if aide_possible {
        l.push(outil(PASSER_LA_MAIN, "À appeler si tu ne sais pas répondre correctement : une IA plus forte répondra.", &[("raison", "En trois mots")]));
    }
    l
}

/// Le seul argument d'un outil qui regarde sans rien changer.
pub fn argument(a: &Appel, champ: &str) -> String {
    let v = match &a.arguments { Value::String(t) => serde_json::from_str(t).unwrap_or(Value::Null), v => v.clone() };
    v[champ].as_str().unwrap_or("").trim().to_string()
}

/// Traduit un appel de l'IA en action. Tout champ inconnu ou manquant est refusé.
pub fn action(a: &Appel) -> Result<Action, String> {
    let mut v = match &a.arguments {
        Value::String(t) => serde_json::from_str(t).unwrap_or(Value::Null),
        v => v.clone(),
    };
    if !v.is_object() { return Err("Arguments illisibles.".into()); }
    // Un outil ajouté par Kayd : son droit est relu par `mains`, qui refuse ce qui n'existe pas ou n'est pas activé.
    if let Some((serveur, outil)) = crate::outils_mcp::decouper(&a.nom) { return Ok(Action::OutilExterieur { serveur, outil, arguments: v }); }
    if ["essai_verrou", "relier_claude", "taches_carte", "mettre_a_jour", "installer", "activer_outil", "outil_exterieur"].contains(&a.nom.as_str()) { return Err("Outil inconnu.".into()); }
    v["action"] = json!(a.nom);
    serde_json::from_value(v).map_err(|_| "Cet outil n'existe pas, ou il manque une information.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn chaque_outil_correspond_a_une_vraie_action() {
        for o in liste(false) {
            let f = &o["function"];
            if f["name"] == CHERCHER || f["name"] == LIRE { continue; }
            let args: serde_json::Map<_, _> = f["parameters"]["properties"].as_object().unwrap().keys().map(|k| (k.clone(), json!("x"))).collect();
            let a = Appel { nom: f["name"].as_str().unwrap().into(), arguments: Value::Object(args) };
            assert!(action(&a).is_ok(), "{}", a.nom);
        }
    }
    #[test]
    fn un_outil_ajoute_passe_par_les_mains() {
        let a = action(&Appel { nom: "mcp__mon-outil__creer__note".into(), arguments: json!("{\"titre\": \"x\"}") }).unwrap();
        assert_eq!(a, Action::OutilExterieur { serveur: "mon-outil".into(), outil: "creer__note".into(), arguments: json!({"titre": "x"}) });
    }
    #[test]
    fn un_outil_invente_est_refuse() {
        for (n, v) in [("taches_carte", json!({"actif": true})), ("relier_claude", json!({"logiciel": "claude_code", "actif": true})), ("powershell", json!({"commande": "dir"})), ("mettre_a_jour", json!({"version": "9.9.9"})), ("installer", json!({"logiciel": "ollama"})),
            ("activer_outil", json!({"id": "a", "nom": "a", "commande": "a"})), ("outil_exterieur", json!({"serveur": "a", "outil": "b", "arguments": {}})), ("mcp__", json!({})), ("mcp__a", json!({})), ("corbeille", json!({})), ("corbeille", json!({"chemin": "a", "forcer": true})),
            ("essai_verrou", json!({"verrou": "argent"})), ("corbeille", json!("texte")), ("corbeille", json!({"chemin": "a", "action": "creer_dossier"}))] {
            let r = action(&Appel { nom: n.into(), arguments: v });
            assert!(r.is_err() || matches!(r, Ok(Action::Corbeille { .. })), "{n}");
        }
    }
}
