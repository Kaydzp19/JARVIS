//! Les projets que Kayd fabrique sans coder.
//!
//! Un projet = un dossier scellé du coffre (« Projets/<nom> »), avec quatre pièces à assembler :
//! - un contexte, que ses agents lisent et que Kayd corrige ;
//! - des gabarits : des rubriques à remplir d'après un document, et rien d'autre que ce document ;
//! - des chaînes : « un document arrive dans le dépôt du projet → remplir ce gabarit → ranger là » ;
//! - des agents, enfermés dans le projet.
//!
//! Tout se fait sur le PC : rien d'un projet ne part en ligne.

use crate::memoire::Memoire;
use crate::nuit::schema;
use crate::sensible::simplifier;
use crate::{Coeur, Panne, ARRETE};
use mains::{Etat, Jeton, Mains, Origine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Mutex;

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Genre { #[default] Texte, Liste, /** Question, et réponse repliée. */ Questions }
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Rubrique { pub titre: String, pub consigne: String, pub genre: Genre }
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Gabarit { pub id: u64, pub nom: String, pub rubriques: Vec<Rubrique> }
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Chaine { pub id: u64, pub gabarit: u64, /** Dossier, dans le projet. */ pub vers: String, pub active: bool }
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Projet { pub id: u64, pub nom: String, pub but: String, pub gabarits: Vec<Gabarit>, pub chaines: Vec<Chaine>, pub derniere_panne: String, pub remplis: u64 }

/// Ce que propose l'entretien, avant l'accord de Kayd.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Plan { pub nom: String, pub but: String, pub gabarits: Vec<Gabarit>, pub agents: Vec<Poste> }
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Poste { pub nom: String, pub role: String }

#[derive(Debug, Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Ordre {
    Creer { plan: Plan },
    But { id: u64, but: String },
    /// `gabarit.id` vaut 0 : un nouveau.
    Gabarit { id: u64, gabarit: Gabarit },
    GabaritRetirer { id: u64, gabarit: u64 },
    Chaine { id: u64, chaine: Chaine },
    ChaineRetirer { id: u64, chaine: u64 },
    Agent { id: u64, nom: String, role: String },
    /// Coupe toutes ses chaînes.
    ToutCouper { id: u64 },
    /// Oublie le projet. Ses notes restent où elles sont.
    Oublier { id: u64 },
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Donnees { prochain: u64, projets: Vec<Projet> }
pub struct Libres { donnees: Mutex<Donnees>, fichier: std::path::PathBuf }

fn net(t: &str, n: usize) -> String { t.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(n).collect::<String>().trim().to_string() }
/// Un nom de dossier : pas de barre, pas de point au début, rien que Windows refuse.
fn dossier(t: &str) -> Result<String, Panne> {
    let n = net(&t.replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|', '#', '^', '[', ']'], " "), 50).trim_matches(['.', ' ']).to_string();
    if n.chars().filter(|c| c.is_alphanumeric()).count() < 2 { return Err(Panne::de("Il faut un nom d'au moins deux lettres.")); }
    if ["con", "prn", "aux", "nul"].contains(&n.to_lowercase().as_str()) { return Err(Panne::de("Windows refuse ce nom.")); }
    Ok(n)
}
fn propre(g: Gabarit, id: u64) -> Result<Gabarit, Panne> {
    let rubriques: Vec<Rubrique> = g.rubriques.into_iter().take(12).map(|r| Rubrique { titre: net(&r.titre.replace('#', ""), 60), consigne: net(&r.consigne, 400), genre: r.genre }).filter(|r| !r.titre.is_empty()).collect();
    if rubriques.is_empty() { return Err(Panne::de("Il faut au moins une rubrique, avec un titre.")); }
    Ok(Gabarit { id, nom: dossier(&g.nom)?, rubriques })
}

impl Libres {
    pub fn ouvrir(m: &Mains) -> Self { let fichier = m.dossiers().racine.join("projets_libres.json"); Libres { donnees: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier } }
    pub fn projets(&self) -> Vec<Projet> { self.donnees.lock().unwrap_or_else(|p| p.into_inner()).projets.clone() }
    fn changer<T>(&self, f: impl FnOnce(&mut Donnees) -> Result<T, Panne>) -> Result<T, Panne> {
        let mut g = self.donnees.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        let r = f(&mut n)?;
        mains::ecrire_json(&self.fichier, &n).map_err(|e| Panne(e.0))?;
        *g = n;
        Ok(r)
    }
}
fn trouver(d: &mut Donnees, id: u64) -> Result<&mut Projet, Panne> { d.projets.iter_mut().find(|p| p.id == id).ok_or(Panne::de("Projet introuvable.")) }
fn suivant(d: &mut Donnees) -> u64 { d.prochain += 1; d.prochain }

impl Coeur {
    pub fn libres_ordre(&self, o: Ordre) -> Result<u64, Panne> {
        let l = &self.libres;
        match o {
            Ordre::Creer { plan } => {
                let nom = dossier(&plan.nom)?;
                let gabarits = plan.gabarits.into_iter().take(6).map(|g| propre(g, 0)).collect::<Result<Vec<_>, _>>()?;
                let ou = format!("Projets/{nom}");
                if l.projets().iter().any(|p| simplifier(&p.nom) == simplifier(&nom)) || self.mains.notes().unwrap_or_default().iter().any(|n| n.chemin.to_lowercase().starts_with(&format!("{}/", ou.to_lowercase()))) { return Err(Panne::de("Un dossier porte déjà ce nom dans « Projets ».")); }
                let but = net(&plan.but, 600);
                let texte = format!("---\nauteur: JARVIS\n---\n# {nom}\n\n{}\n\nDépose les documents de ce projet dans son dossier « Dépôt ».\n", if but.is_empty() { "Écris ici à quoi sert ce projet : ses agents liront cette note." } else { &but });
                let r = self.mains.note_ecrire(&format!("{ou}/Contexte.md"), &texte, None, Origine::Kayd, "");
                if r.etat != Etat::Fait { return Err(Panne(r.message)); }
                std::fs::create_dir_all(self.mains.coffre().join("Projets").join(&nom).join("Dépôt")).map_err(|e| Panne::de(e.to_string()))?;
                let id = l.changer(|d| {
                    let id = suivant(d);
                    let mut p = Projet { id, nom: nom.clone(), but, ..Default::default() };
                    for g in gabarits { let g = Gabarit { id: suivant(d), ..g }; p.chaines.push(Chaine { id: suivant(d), gabarit: g.id, vers: g.nom.clone(), active: true }); p.gabarits.push(g); }
                    d.projets.push(p);
                    Ok(id)
                })?;
                for a in plan.agents.into_iter().take(5) { let _ = self.entreprise.agent_creer_pour(&nom, &a.nom, &nom, &a.role); }
                let _ = self.memoire.actualiser();
                Ok(id)
            }
            Ordre::But { id, but } => l.changer(|d| { trouver(d, id)?.but = net(&but, 600); Ok(id) }),
            Ordre::Gabarit { id, gabarit } => l.changer(|d| {
                let n = if gabarit.id == 0 { suivant(d) } else { gabarit.id };
                let g = propre(gabarit, n)?;
                let p = trouver(d, id)?;
                if p.gabarits.iter().any(|x| x.id != n && simplifier(&x.nom) == simplifier(&g.nom)) { return Err(Panne::de("Ce gabarit existe déjà.")); }
                let nombre = p.gabarits.len();
                match p.gabarits.iter_mut().find(|x| x.id == n) { Some(x) => *x = g, None if nombre < 20 => p.gabarits.push(g), None => return Err(Panne::de("20 gabarits au plus.")) }
                Ok(n)
            }),
            Ordre::GabaritRetirer { id, gabarit } => l.changer(|d| { let p = trouver(d, id)?; p.gabarits.retain(|g| g.id != gabarit); p.chaines.retain(|c| c.gabarit != gabarit); Ok(id) }),
            Ordre::Chaine { id, chaine } => l.changer(|d| {
                let n = if chaine.id == 0 { suivant(d) } else { chaine.id };
                let vers = dossier(&chaine.vers)?;
                let p = trouver(d, id)?;
                if !p.gabarits.iter().any(|g| g.id == chaine.gabarit) { return Err(Panne::de("Choisis un gabarit de ce projet.")); }
                if ["depot", "documents"].contains(&simplifier(&vers).as_str()) { return Err(Panne::de("Ce dossier est déjà utilisé par le projet : choisis-en un autre.")); }
                let c = Chaine { id: n, vers, ..chaine };
                let nombre = p.chaines.len();
                match p.chaines.iter_mut().find(|x| x.id == n) { Some(x) => *x = c, None if nombre < 20 => p.chaines.push(c), None => return Err(Panne::de("20 chaînes au plus.")) }
                Ok(n)
            }),
            Ordre::ToutCouper { id } => l.changer(|d| { trouver(d, id)?.chaines.iter_mut().for_each(|c| c.active = false); Ok(id) }),
            Ordre::ChaineRetirer { id, chaine } => l.changer(|d| { trouver(d, id)?.chaines.retain(|c| c.id != chaine); Ok(id) }),
            Ordre::Agent { id, nom, role } => { let p = l.projets().into_iter().find(|p| p.id == id).ok_or(Panne::de("Projet introuvable."))?; self.entreprise.agent_creer_pour(&p.nom, &nom, &p.nom, &role)?; Ok(id) }
            Ordre::Oublier { id } => {
                let p = l.projets().into_iter().find(|p| p.id == id).ok_or(Panne::de("Projet introuvable."))?;
                for a in self.entreprise.agents().iter().filter(|a| a.projet == p.nom) { let _ = self.entreprise.agent_renvoyer(&a.nom); }
                l.changer(|d| { d.projets.retain(|p| p.id != id); Ok(id) })
            }
        }
    }

    /// Un document vient d'être rangé dans un projet : ses chaînes se mettent au travail.
    pub async fn enchainer(&self, projet: &str, note: &str, j: &Jeton) -> Vec<Result<String, Panne>> {
        let Some(p) = self.libres.projets().into_iter().find(|p| p.nom == projet) else { return vec![] };
        let mut r = Vec::new();
        for c in p.chaines.iter().filter(|c| c.active) {
            if !j.vivant() { break; }
            let Some(g) = p.gabarits.iter().find(|g| g.id == c.gabarit) else { continue };
            let x = self.remplir(&p, g, &c.vers, note, j).await;
            let _ = self.libres.changer(|d| { let p = trouver(d, p.id)?; match &x { Ok(_) => { p.remplis += 1; p.derniere_panne.clear(); } Err(e) => p.derniere_panne = e.0.clone() } Ok(()) });
            r.push(x);
        }
        r
    }

    /// Remplit un gabarit d'après une note du projet, rubrique par rubrique. Ce qui n'est pas dans la note est marqué ⚠.
    pub async fn remplir(&self, p: &Projet, g: &Gabarit, vers: &str, note: &str, j: &Jeton) -> Result<String, Panne> {
        if self.memoire.projet(note).as_deref() != Some(&p.nom) { return Err(Panne::de("Cette note n'est pas dans le projet.")); }
        let texte = self.mains.note_lire(note).map_err(|e| Panne(e.0))?;
        // La version au propre, sans l'en-tête ni la transcription qui répète tout.
        let corps = crate::memoire::note::sans_entete(&texte).1;
        let corps = corps.split("\n# Contrôle").next().unwrap_or("").trim().to_string();
        if corps.chars().count() < 40 { return Err(Panne::de("Ce document est trop court pour remplir un gabarit.")); }
        let morceaux = crate::documents::morceaux(&corps, 6000);
        let titre = Memoire::nom_de(note).to_string();
        let mut sortie = format!("---\nauteur: JARVIS\nsource: \"[[{titre}]]\"\ngabarit: {}\n---\n# {titre}\n\nD'après [[{titre}]].\n", g.nom);
        for r in &g.rubriques {
            let mut lignes: Vec<String> = Vec::new();
            for m in &morceaux {
                if !j.vivant() { return Err(Panne::de(ARRETE)); }
                lignes.extend(self.rubrique(p, r, m, j).await?);
            }
            sortie += &format!("\n## {}\n{}\n", r.titre, if lignes.is_empty() { "Rien là-dessus dans ce document.".into() } else { lignes.join(if r.genre == Genre::Liste { "\n" } else { "\n\n" }) });
        }
        let chemin = self.memoire.chemin_libre(&format!("Projets/{}/{vers}", p.nom), &titre);
        let e = self.mains.note_ecrire(&chemin, &sortie, None, Origine::Agent("Archiviste".into()), &g.nom);
        if e.etat != Etat::Fait { return Err(Panne(e.message)); }
        let _ = self.memoire.actualiser();
        Ok(chemin)
    }
    async fn rubrique(&self, p: &Projet, r: &Rubrique, texte: &str, j: &Jeton) -> Result<Vec<String>, Panne> {
        let demande = format!("Projet « {} » : {}\nTu remplis UNE rubrique, « {} », d'après le document donné et lui seul. {}\nSi le document n'en parle pas, rends une liste vide. Français simple.", p.nom, p.but, r.titre, if r.consigne.is_empty() { "Va à l'essentiel." } else { &r.consigne });
        let chaine = json!({ "type": "string" });
        let doute = |t: &str| if crate::documents::fidele(t, texte) { "" } else { "⚠ À vérifier : " };
        Ok(match r.genre {
            Genre::Questions => {
                let f = schema(&[("questions", json!({ "type": "array", "maxItems": 8, "items": { "type": "object", "required": ["question", "reponse"], "properties": { "question": chaine, "reponse": chaine } } }))]);
                let v = self.interroger("Archiviste", &format!("{demande}\nÉcris des questions courtes et leur réponse, tirée du document."), texte, &f, 0.2, j).await?;
                v["questions"].as_array().into_iter().flatten().filter_map(|q| { let (a, b) = (net(q["question"].as_str()?, 300), net(q["reponse"].as_str()?, 600)); (!a.is_empty() && !b.is_empty()).then(|| format!("> [!question]- {a}\n> {}{b}", doute(&b))) }).collect()
            }
            g => {
                let f = schema(&[("elements", json!({ "type": "array", "maxItems": 20, "items": chaine }))]);
                let v = self.interroger("Archiviste", &format!("{demande}\n« elements » : {}.", if g == Genre::Liste { "un point court par élément" } else { "un paragraphe par élément, 4 au plus" }), texte, &f, 0.2, j).await?;
                v["elements"].as_array().into_iter().flatten().filter_map(|x| x.as_str()).map(|x| net(x.trim_start_matches(['-', '•', ' ']), 1500)).filter(|x| !x.is_empty()).map(|x| format!("{}{}{x}", if g == Genre::Liste { "- " } else { "" }, doute(&x))).collect()
            }
        })
    }

    /// L'entretien : les réponses de Kayd deviennent un plan, qu'il corrige avant de créer.
    pub async fn entretien(&self, reponses: &[(String, String)], j: &Jeton) -> Result<Plan, Panne> {
        let t = reponses.iter().filter(|r| !r.1.trim().is_empty()).map(|(q, r)| format!("{q}\n→ {}", net(r, 800))).collect::<Vec<_>>().join("\n");
        if t.is_empty() { return Err(Panne::de("Réponds au moins à la première question.")); }
        let s = json!({ "type": "string" });
        let f = schema(&[("nom", s.clone()), ("but", s.clone()),
            ("gabarits", json!({ "type": "array", "minItems": 1, "maxItems": 3, "items": { "type": "object", "required": ["nom", "rubriques"], "properties": { "nom": s, "rubriques": { "type": "array", "minItems": 2, "maxItems": 6, "items": { "type": "object", "required": ["titre", "consigne", "genre"], "properties": { "titre": s, "consigne": s, "genre": { "type": "string", "enum": ["texte", "liste", "questions"] } } } } } } })),
            ("agents", json!({ "type": "array", "maxItems": 2, "items": { "type": "object", "required": ["nom", "role"], "properties": { "nom": s, "role": s } } }))]);
        let v = self.interroger("Orchestrateur", "Quelqu'un crée un projet dans son assistant. D'après ses réponses, prépare :\n« nom » : 1 à 4 mots. « but » : une phrase.\n« gabarits » : les fiches à fabriquer automatiquement à partir de chaque document déposé. Chaque rubrique a un titre court, une consigne d'une phrase, et un genre : texte, liste, ou questions (question et réponse).\n« agents » : 0 à 2 assistants utiles, avec un nom de métier et leur rôle en une phrase. Ils savent seulement lire les notes du projet et écrire une réponse.\nReste simple et n'ajoute rien qui n'a pas été demandé.", &t, &f, 0.3, j).await?;
        let mut p: Plan = serde_json::from_value(v).map_err(|_| Panne::de("L'IA locale a mal répondu."))?;
        p.gabarits = p.gabarits.into_iter().filter_map(|g| propre(g, 0).ok()).collect();
        Ok(p)
    }

    pub fn libres_vue(&self) -> Value {
        let notes = self.mains.notes().unwrap_or_default();
        let recus = crate::documents::liste(self);
        let agents = self.entreprise.agents();
        json!({ "projets": self.libres.projets().iter().map(|p| {
            let debut = format!("Projets/{}/", p.nom);
            let mut l: Vec<_> = notes.iter().filter(|n| n.chemin.starts_with(&debut)).collect();
            l.sort_by_key(|n| std::cmp::Reverse(n.modifie));
            let mut v = json!(p);
            v["notes"] = json!(l.len());
            v["dernieres"] = json!(l.iter().take(12).map(|n| json!({ "chemin": n.chemin, "titre": Memoire::nom_de(&n.chemin), "dossier": n.chemin[debut.len()..].rsplit_once('/').map_or("", |x| x.0), "t": n.modifie })).collect::<Vec<_>>());
            v["attente"] = json!(recus.iter().filter(|r| r.etat == "en attente" && r.projet.as_deref() == Some(&p.nom)).count());
            v["agents"] = json!(agents.iter().filter(|a| a.projet == p.nom).map(|a| json!({ "nom": a.nom, "role": a.role })).collect::<Vec<_>>());
            v
        }).collect::<Vec<_>>() })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    fn coeur() -> (tempfile::TempDir, Coeur) {
        let d = tempfile::tempdir().unwrap();
        let c = Coeur::ouvrir(Arc::new(Mains::ouvrir(mains::Dossiers { racine: d.path().join("donnees") })), crate::ollama::Ollama::a_l_adresse("http://127.0.0.1:9"));
        c.briques.regler("memoire", true).unwrap();
        (d, c)
    }
    fn gab(nom: &str) -> Gabarit { Gabarit { id: 0, nom: nom.into(), rubriques: vec![Rubrique { titre: "Résumé".into(), ..Default::default() }] } }
    fn plan(nom: &str) -> Plan { Plan { nom: nom.into(), but: "Essai".into(), gabarits: vec![gab("Fiches")], agents: vec![Poste { nom: "Relecteur".into(), role: "Relit les notes du projet.".into() }] } }

    #[test]
    fn neuf_puis_vide_puis_monte_sans_code() {
        let (_d, c) = coeur();
        assert!(c.libres_vue()["projets"].as_array().unwrap().is_empty(), "une installation neuve est vide");
        let id = c.libres_ordre(Ordre::Creer { plan: plan("Mon projet") }).unwrap();
        let v = &c.libres_vue()["projets"][0];
        assert_eq!((v["notes"].as_u64(), v["chaines"][0]["active"].as_bool(), v["agents"][0]["nom"].as_str()), (Some(1), Some(true), Some("Relecteur")));
        assert!(c.mains.coffre().join("Projets/Mon projet/Dépôt").is_dir());
        assert_eq!(c.memoire.projet("Projets/Mon projet/Contexte.md").as_deref(), Some("Mon projet"));
        let g = c.libres_ordre(Ordre::Gabarit { id, gabarit: gab("Quiz") }).unwrap();
        c.libres_ordre(Ordre::Chaine { id, chaine: Chaine { id: 0, gabarit: g, vers: "Quiz".into(), active: false } }).unwrap();
        assert!(c.libres_ordre(Ordre::Gabarit { id, gabarit: gab("quiz") }).is_err() && c.libres_ordre(Ordre::Chaine { id, chaine: Chaine { gabarit: 999, vers: "X1".into(), ..Default::default() } }).is_err());
        c.libres_ordre(Ordre::GabaritRetirer { id, gabarit: g }).unwrap();
        assert_eq!(c.libres.projets()[0].chaines.len(), 1, "la chaîne part avec son gabarit");
        // Oublier le projet garde ses notes, et congédie ses agents.
        c.libres_ordre(Ordre::Oublier { id }).unwrap();
        assert!(c.mains.note_existe("Projets/Mon projet/Contexte.md") && c.entreprise.agent("Relecteur").is_none());
        assert!(c.libres_ordre(Ordre::Creer { plan: plan("mon projet") }).is_err(), "le dossier existe encore : rien n'est écrasé");
    }
    #[test]
    fn aucun_nom_ne_sort_du_dossier() {
        let (_d, c) = coeur();
        for n in ["", "..", "a", "CON", "///"] { assert!(c.libres_ordre(Ordre::Creer { plan: Plan { nom: n.into(), ..Default::default() } }).is_err(), "{n}"); }
        let id = c.libres_ordre(Ordre::Creer { plan: Plan { nom: "../../Bureau".into(), ..Default::default() } }).unwrap();
        assert_eq!(c.libres.projets().iter().find(|p| p.id == id).unwrap().nom, "Bureau");
        let g = c.libres_ordre(Ordre::Gabarit { id, gabarit: gab("Fiche") }).unwrap();
        for v in ["..", "Dépôt", "documents"] { assert!(c.libres_ordre(Ordre::Chaine { id, chaine: Chaine { gabarit: g, vers: v.into(), ..Default::default() } }).is_err(), "{v}"); }
    }
    #[tokio::test]
    async fn un_projet_ne_lit_pas_un_autre() {
        let (_d, c) = coeur();
        c.libres_ordre(Ordre::Creer { plan: Plan { agents: vec![], ..plan("Alpha") } }).unwrap();
        c.libres_ordre(Ordre::Creer { plan: Plan { agents: vec![], ..plan("Beta") } }).unwrap();
        let p = c.libres.projets();
        let j = c.mains.arret.jeton();
        assert!(c.remplir(&p[0], &p[0].gabarits[0], "Fiches", "Projets/Beta/Contexte.md", &j).await.is_err_and(|e| e.0.contains("pas dans le projet")));
        c.mains.note_ecrire("Projets/Beta/Secret.md", "Le lapin violet mange une carotte bleue.", None, Origine::Kayd, "");
        c.memoire.actualiser().unwrap();
        let poste = |projet: &str| crate::conversation::Demande { messages: vec![crate::conversation::Message { kayd: true, texte: "Que mange le lapin violet ?".into(), ..Default::default() }], poste: Some(crate::conversation::Poste { projet: projet.into(), ..Default::default() }), ..Default::default() };
        assert!(c.sources(&poste("Alpha"), &j).await.iter().all(|s| !s.chemin.contains("Beta")));
        assert!(c.sources(&poste("Beta"), &j).await.iter().any(|s| s.chemin.contains("Secret")));
    }
    /// Le mini projet d'étude, monté sans code, avec la vraie IA.
    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "demande Ollama"]
    async fn un_mini_projet_d_etude() {
        let d = tempfile::tempdir().unwrap();
        let c = Coeur::ouvrir(Arc::new(Mains::ouvrir(mains::Dossiers { racine: d.path().join("donnees") })), crate::ollama::Ollama::default());
        c.modeles.ajouter("ollama:qwen3.5:4b", 1, false).unwrap();
        c.briques.regler("memoire", true).unwrap();
        let j = c.mains.arret.jeton();
        let r = [("À quoi sert ce projet ?", "Apprendre la cuisine : je dépose des recettes et des cours de cuisine."), ("Que veux-tu obtenir de chaque document ?", "Une fiche avec un résumé, les mots à connaître, et des questions pour me tester."), ("Qui t'aide ?", "Un assistant qui m'interroge.")].map(|(a, b)| (a.to_string(), b.to_string()));
        let p = c.entretien(&r, &j).await.unwrap();
        println!("{p:#?}");
        c.libres_ordre(Ordre::Creer { plan: p }).unwrap();
        let p = c.libres.projets()[0].clone();
        let n = format!("Projets/{}/Documents/Pain.md", p.nom);
        c.mains.note_ecrire(&n, "Le pain demande 500 g de farine, 320 g d'eau, 10 g de sel et 5 g de levure. Le pétrissage dure 12 minutes : il développe le gluten, un réseau élastique qui retient le gaz. La première pousse dure 2 heures à 24 degrés. On façonne, puis la seconde pousse dure 1 heure. La cuisson se fait à 240 degrés pendant 30 minutes, avec de la vapeur au début pour une croûte fine.", None, Origine::Kayd, "");
        c.memoire.actualiser().unwrap();
        for r in c.enchainer(&p.nom, &n, &j).await { println!("{}", c.mains.note_lire(&r.unwrap()).unwrap()); }
    }
}
