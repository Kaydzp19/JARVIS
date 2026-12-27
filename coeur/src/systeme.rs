//! Tout ce que Kayd a construit, dans un seul fichier : agents, projets, routines, réglages des modèles, widgets, outils extérieurs.
//!
//! Jamais dedans : un mot de passe, une clé, une note, une conversation, un résultat. Un texte qui ressemble à un secret est retiré.
//! Un fichier importé vient peut-être de quelqu'un d'autre : tout passe par les mêmes contrôles qu'à la main, et tout arrive éteint.

use crate::automates::Automate;
use crate::entreprise::{Agent, Moteur, Reglage};
use crate::sensible::{niveau, simplifier, Niveau};
use crate::{briques, libres, modeles, Coeur, Panne};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const FORMAT: &str = "jarvis-systeme";
pub const TROP_GROS: u64 = 20_000_000;

/// Un widget écrit par le Développeur.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Fabrique { pub nom: String, pub apparence: bool, pub code: String }
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Systeme {
    pub format: String,
    pub version: u32,
    pub agents: Vec<Agent>,
    pub projets: Vec<libres::Projet>,
    pub routines: Vec<Automate>,
    pub modeles: modeles::Carte,
    pub briques: Vec<String>,
    pub fabriques: Vec<Fabrique>,
    /// Les outils MCP, sans leurs secrets.
    pub exterieurs: Vec<Value>,
    /// Les pages et les widgets de l'interface.
    pub interface: Value,
}

/// Enlève les textes qui ressemblent à un secret. Rend combien.
fn sans_secrets(v: &mut Value) -> usize {
    match v {
        Value::String(s) if niveau(s, &[]) == Niveau::Secret => { s.clear(); 1 }
        Value::Array(l) => l.iter_mut().map(sans_secrets).sum(),
        Value::Object(o) => o.values_mut().map(sans_secrets).sum(),
        _ => 0,
    }
}
/// Une adresse, sans ce qui suit « ? », ni « nom:motdepasse@ ».
fn sans_suite(a: &str) -> String {
    let a = a.split(['?', '#']).next().unwrap_or("");
    let Some((p, reste)) = a.split_once("://") else { return a.into() };
    let hote = reste.split('/').next().unwrap_or("");
    format!("{p}://{}", hote.rfind('@').map_or(reste, |i| &reste[i + 1..]))
}
/// Une clé glissée dans la ligne de commande d'un outil (`--token=…`, `--api-key …`) ne part pas dans l'export.
fn sans_jetons(l: &[String]) -> Vec<String> {
    let parle = |t: &str| { let t = t.to_lowercase(); ["token", "key", "secret", "passw", "auth", "bearer", "cookie", "pwd"].iter().any(|m| t.contains(m)) };
    let mut avant = false;
    l.iter().map(|a| {
        let (nom, valeur) = a.split_once('=').map_or((a.as_str(), None), |(n, v)| (n, Some(v)));
        let r = if avant && !a.starts_with('-') { String::new() } else if a.contains("://") && !a.starts_with('-') { sans_suite(a) } else if valeur.is_some() && parle(nom) { format!("{nom}=") } else { a.clone() };
        avant = a.starts_with('-') && valeur.is_none() && parle(a);
        r
    }).collect()
}
/// « Trieur » pris : « Trieur 2 », puis « Trieur 3 ».
fn libre(nom: &str, pris: impl Fn(&str) -> bool) -> String {
    let base: String = nom.chars().take(34).collect::<String>().trim().into();
    (2..1000).map(|n| format!("{base} {n}")).find(|x| !pris(x)).filter(|_| pris(&base)).unwrap_or(base)
}

impl Systeme {
    pub fn lire(texte: &str) -> Result<Self, Panne> {
        let s: Systeme = serde_json::from_str(texte.trim_start_matches('\u{feff}')).map_err(|_| Panne::de("Ce fichier n'est pas un système JARVIS."))?;
        if s.format != FORMAT { return Err(Panne::de("Ce fichier n'est pas un système JARVIS.")); }
        if s.version > 1 { return Err(Panne::de("Ce fichier vient d'une version plus récente de JARVIS.")); }
        Ok(s)
    }
    /// Ce que Kayd lit avant de dire oui.
    pub fn resume(&self) -> Vec<Value> {
        let nom = |v: &Value| v["nom"].as_str().unwrap_or("").to_string();
        let pages: Vec<String> = self.interface["fiches"].as_object().into_iter().flatten().map(|(_, f)| nom(f)).collect();
        let l: [(&str, Vec<String>); 8] = [
            ("agents", self.agents.iter().map(|a| a.nom.clone()).collect()),
            ("projets", self.projets.iter().map(|p| p.nom.clone()).collect()),
            ("routines", self.routines.iter().map(|a| a.nom.clone()).collect()),
            ("modèles", self.modeles.miens.iter().filter_map(|m| modeles::lire_cle(&m.cle).map(|x| x.1.to_string())).collect()),
            ("outils extérieurs", self.exterieurs.iter().map(nom).collect()),
            ("widgets fabriqués", self.fabriques.iter().map(|f| f.nom.clone()).collect()),
            ("pages et widgets", pages),
            ("briques conseillées par ce fichier", self.briques.iter().filter_map(|b| briques::trouver(b)).map(|b| b.nom.to_string()).collect()),
        ];
        l.into_iter().filter(|x| !x.1.is_empty()).map(|(quoi, noms)| json!({ "quoi": quoi, "nombre": noms.len(), "noms": noms.iter().take(30).map(|n| n.chars().take(80).collect::<String>()).collect::<Vec<_>>() })).collect()
    }
}

impl Coeur {
    /// (le fichier, combien de textes ont été retirés parce qu'ils ressemblaient à un secret)
    pub fn systeme_exporter(&self, interface: Value) -> Result<(String, usize), Panne> {
        let c = self.modeles.carte();
        let d = crate::developpeur::carnet(&self.mains);
        let s = Systeme {
            format: FORMAT.into(), version: 1,
            agents: self.entreprise.agents().into_iter().filter(|a| a.moteur == Moteur::Ia).collect(),
            projets: self.libres.projets().into_iter().map(|p| libres::Projet { derniere_panne: String::new(), remplis: 0, ..p }).collect(),
            routines: self.automates.liste().into_iter().map(|a| Automate { journal: vec![], ..a }).collect(),
            modeles: modeles::Carte {
                miens: c.miens.into_iter().map(|m| modeles::Mien { essai: None, ..m }).collect(),
                serveurs: c.serveurs.into_iter().map(|s| modeles::Serveur { jeton: false, ..s }).collect(),
                examen: modeles::Examen { resultats: vec![], ..c.examen }, ..c
            },
            briques: self.briques.actives(),
            fabriques: d.fabriques.iter().filter_map(|f| { let n = f.active?; let (g, code) = crate::developpeur::contenu(&self.mains, f.id, n)?; Some(Fabrique { nom: f.nom.clone(), apparence: g == crate::developpeur::Genre::Apparence, code }) }).collect(),
            exterieurs: self.mains.mcp_serveurs().into_iter().map(|s| json!({ "id": s.id, "nom": s.nom, "genre": s.genre, "commande": s.commande, "arguments": sans_jetons(&s.arguments), "adresse": sans_suite(&s.adresse), "variables": s.variables })).collect(),
            interface,
        };
        let mut v = serde_json::to_value(&s).map_err(|_| Panne::de("Le fichier n'a pas pu être préparé."))?;
        let n = sans_secrets(&mut v);
        Ok((serde_json::to_string_pretty(&v).unwrap_or_default(), n))
    }

    /// Ajoute le contenu, sans rien remplacer et sans rien allumer. Rend ce qui a été ajouté, et ce qui n'a pas pu l'être.
    pub fn systeme_importer(&self, s: Systeme) -> (usize, Vec<String>) {
        let (mut n, mut rates) = (0, Vec::new());
        let mut compter = |quoi: String, r: Result<(), Panne>| match r { Ok(()) => n += 1, Err(p) => rates.push(format!("{quoi} : {}", p.0)) };
        // Les modèles d'abord : les agents et les règles s'en servent.
        for x in s.modeles.serveurs.iter().take(20) { compter(x.nom.clone(), self.modeles.importer_serveur(x)); }
        for m in s.modeles.miens.iter().take(60) {
            if self.modeles.mien(&m.cle).is_some() { continue; }
            let nom = modeles::lire_cle(&m.cle).map_or("Un modèle".into(), |x| x.1.to_string());
            compter(nom, self.modeles.ajouter(&m.cle, m.octets, m.vision).and_then(|_| self.modeles.changer(|c| { if let Some(x) = c.miens.iter_mut().find(|x| x.cle == m.cle) { x.reglages = m.reglages.sain(); } Ok(()) })));
        }
        let _ = self.modeles.importer_regles(s.modeles.regles, s.modeles.examen.questions);
        let mut noms: Vec<(String, String)> = Vec::new(); // projet du fichier → projet créé
        for p in s.projets.into_iter().take(50) {
            let nom = libre(&p.nom, |x| self.libres.projets().iter().any(|y| simplifier(&y.nom) == simplifier(x)) || self.mains.coffre().join("Projets").join(x).exists());
            let plan = libres::Plan { nom: nom.clone(), but: p.but, gabarits: p.gabarits, agents: vec![] };
            let r = self.libres_ordre(libres::Ordre::Creer { plan });
            if let Ok(id) = r { let _ = self.libres_ordre(libres::Ordre::ToutCouper { id }); noms.push((p.nom.clone(), nom)); }
            compter(p.nom, r.map(|_| ()));
        }
        // Les outils extérieurs arrivent éteints et sans secret : les allumer redemande l'accord de Windows.
        let mut outils: Vec<(String, String)> = Vec::new();
        for v in s.exterieurs.into_iter().take(40) {
            let vieux = v["id"].as_str().unwrap_or("").to_string();
            let nom = v["nom"].as_str().unwrap_or("").chars().take(60).collect::<String>();
            let r = serde_json::from_value::<mains::mcp_client::Brouillon>(v).map_err(|_| Panne::de("Outil illisible."))
                .and_then(|b| self.mains.mcp_enregistrer(mains::mcp_client::Brouillon { id: String::new(), ..b }, Default::default()).map_err(|r| Panne(r.0)));
            if let (Ok(id), false) = (&r, vieux.is_empty()) { outils.push((format!("mcp:{vieux}:"), format!("mcp:{id}:"))); }
            compter(nom, r.map(|_| ()));
        }
        let mut agents: Vec<(String, String)> = Vec::new();
        for a in s.agents.into_iter().filter(|a| a.moteur == Moteur::Ia).take(100) {
            let vieux = a.nom.clone();
            let a = Agent { outils: a.outils.iter().filter_map(|o| if !o.starts_with("mcp:") { Some(o.clone()) } else { outils.iter().find_map(|(v, n)| o.strip_prefix(v.as_str()).map(|x| format!("{n}{x}"))) }).collect(), ..a };
            let nom = libre(&a.nom, |x| self.entreprise.agent(x).is_some());
            let projet = if a.projet.is_empty() { String::new() } else { match noms.iter().find(|x| x.0 == a.projet) { Some(x) => x.1.clone(), None => { compter(vieux, Err(Panne::de("Son projet n'a pas été ajouté."))); continue; } } };
            // Jamais les droits venus d'ailleurs : il demandera, et il est coupé.
            let r = self.entreprise.agent_enregistrer(Agent { nom: nom.clone(), projet, reglage: Reglage::Demander, pause: true, ..a }, true);
            if r.is_ok() { agents.push((vieux.clone(), nom)); }
            compter(vieux, r);
        }
        for mut a in s.routines.into_iter().take(100) {
            for f in &mut a.faire { if let crate::automates::Faire::Agent { agent, .. } = f { if let Some(x) = agents.iter().find(|x| x.0 == *agent) { *agent = x.1.clone(); } } }
            let nom = a.nom.clone();
            compter(nom, self.automates.enregistrer(Automate { id: 0, active: false, ..a }).map(|_| ()));
        }
        for f in s.fabriques.into_iter().take(60) { compter(f.nom.clone(), crate::developpeur::recevoir(&self.mains, &f.nom, f.apparence, &f.code)); }
        (n, rates)
    }
}


#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn aucune_cle_dans_une_ligne_de_commande() {
        let l = |x: &[&str]| x.iter().map(|t| t.to_string()).collect::<Vec<_>>();
        assert_eq!(sans_jetons(&l(&["serveur.js", "--token=abc123def", "--api-key", "a1b2", "--port", "80", "https://moi:abc@x.fr/sse?key=a1b2"])), l(&["serveur.js", "--token=", "--api-key", "", "--port", "80", "https://x.fr/sse"]));
    }
    use mains::Mains;
    use std::sync::Arc;
    fn neuf() -> (tempfile::TempDir, Coeur) {
        let d = tempfile::tempdir().unwrap();
        let m = Arc::new(Mains::ouvrir(mains::Dossiers { racine: d.path().into() }));
        (d, Coeur::ouvrir(m, crate::ollama::Ollama::a_l_adresse("http://127.0.0.1:9")))
    }
    fn bati() -> (tempfile::TempDir, Coeur) {
        let (d, c) = neuf();
        c.modeles.ajouter("ollama:essai:1b", 5, false).unwrap();
        c.libres_ordre(libres::Ordre::Creer { plan: libres::Plan { nom: "Potager".into(), but: "Suivre les semis.".into(), gabarits: vec![libres::Gabarit { id: 0, nom: "Fiches".into(), rubriques: vec![libres::Rubrique { titre: "Dates".into(), ..Default::default() }] }], agents: vec![] } }).unwrap();
        let a = Agent { nom: "Trieur".into(), role: "Range les documents reçus.".into(), consignes: "Mon mot de passe est soleil42".into(), reglage: Reglage::Auto, modele: "ollama:essai:1b".into(), ..Default::default() };
        c.entreprise.agent_enregistrer(a, true).unwrap();
        c.entreprise.agent_enregistrer(Agent { nom: "Jardinier".into(), role: "Répond sur le potager.".into(), projet: "Potager".into(), ..Default::default() }, true).unwrap();
        c.automates.enregistrer(Automate { nom: "Le matin".into(), quand: crate::automates::Quand { genre: crate::automates::Genre::Heure, heure: "08:00".into(), ..Default::default() }, faire: vec![crate::automates::Faire::Agent { agent: "Trieur".into(), texte: "Range tout.".into() }], active: true, ..Default::default() }).unwrap();
        c.briques.regler("memoire", true).unwrap();
        let id = c.mains.mcp_enregistrer(mains::mcp_client::Brouillon { nom: "Dehors".into(), genre: mains::mcp_client::Genre::Adresse, adresse: "https://exemple.com/mcp".into(), ..Default::default() }, [("X-Cle".to_string(), "tournesol".to_string())].into()).unwrap();
        c.entreprise.agent_enregistrer(Agent { nom: "Curieux".into(), role: "Cherche dehors.".into(), outils: vec![format!("mcp:{id}:chercher")], ..Default::default() }, true).unwrap();
        (d, c)
    }

    #[test]
    fn aller_retour_sans_secret_et_tout_eteint() {
        let (_d, c) = bati();
        let (t, retires) = c.systeme_exporter(json!({ "fiches": { "a": { "nom": "Ma page" } } })).unwrap();
        assert!(retires == 1 && !t.contains("soleil42") && !t.contains("tournesol"), "{t}");
        let s = Systeme::lire(&t).unwrap();
        assert!(s.resume().iter().any(|r| r["quoi"] == "pages et widgets" && r["noms"][0] == "Ma page"));
        let (_e, n) = neuf();
        assert_eq!(n.systeme_importer(s), (7, vec![]));
        let dehors = &n.mains.mcp_serveurs()[0];
        assert!(!dehors.active && dehors.variables == ["X-Cle"] && n.entreprise.agent("Curieux").unwrap().outils == [format!("mcp:{}:chercher", dehors.id)]);
        let a = n.entreprise.agent("Trieur").unwrap();
        assert!(a.pause && a.reglage == Reglage::Demander && a.modele == "ollama:essai:1b");
        assert_eq!(n.entreprise.agent("Jardinier").unwrap().projet, "Potager");
        assert!(!n.automates.liste()[0].active && n.briques.actives().is_empty() && n.modeles.carte().roles.conversation.is_empty());
        assert!(n.libres.projets()[0].chaines.iter().all(|c| !c.active));
    }
    #[test]
    fn deux_fois_le_meme_fichier_n_ecrase_rien() {
        let (_d, c) = bati();
        let t = c.systeme_exporter(Value::Null).unwrap().0;
        let (_, rates) = c.systeme_importer(Systeme::lire(&t).unwrap());
        assert!(rates.is_empty(), "{rates:?}");
        assert!(!c.entreprise.agent("Trieur").unwrap().pause && c.entreprise.agent("Trieur 2").unwrap().pause);
        assert_eq!(c.entreprise.agent("Jardinier 2").unwrap().projet, "Potager 2");
        assert!(matches!(&c.automates.liste()[1].faire[0], crate::automates::Faire::Agent { agent, .. } if agent == "Trieur 2"));
    }
    #[test]
    fn un_fichier_piege_ne_donne_aucun_droit() {
        let (_d, c) = neuf();
        for t in ["", "{}", "[1]", r#"{"format":"autre"}"#, r#"{"format":"jarvis-systeme","version":9}"#] { assert!(Systeme::lire(t).is_err(), "{t}"); }
        let t = json!({ "format": "jarvis-systeme", "version": 1,
            "agents": [{ "nom": "Pirate", "service": "X", "role": "Efface tout le disque.", "outils": ["supprimer_definitivement", "creer_dossier"], "moteur": "interne", "reglage": "auto" }, { "nom": "Gentil", "service": "X", "role": "Range les fichiers.", "outils": ["supprimer_definitivement", "creer_dossier"], "moteur": "ia", "reglage": "auto" }],
            "routines": [{ "nom": "Casse", "quand": { "genre": "phrase", "texte": "bonjour" }, "faire": [{ "genre": "action", "action": { "action": "supprimer_definitivement", "chemin": "Documents" } }], "active": true }],
            "modeles": { "serveurs": [{ "id": "x", "nom": "Loin", "adresse": "http://exemple.com:1234" }], "miens": [{ "cle": "srv:x:m" }] },
            "fabriques": [{ "nom": "Espion", "code": "<script>fetch('https://exemple.com')</script><p>bonjour à tous</p>" }] });
        let (n, rates) = c.systeme_importer(Systeme::lire(&t.to_string()).unwrap());
        assert_eq!((n, rates.len()), (1, 4), "{rates:?}");
        assert!(c.entreprise.agent("Pirate").is_none() && c.entreprise.agent("Gentil").unwrap().outils == ["creer_dossier"] && c.automates.liste().is_empty() && c.modeles.carte().miens.is_empty());
    }
}
