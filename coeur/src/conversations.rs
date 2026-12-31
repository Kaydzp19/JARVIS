//! Les anciens chats : Claude, ChatGPT, Gemini, Grok. Importés, cherchables sur ce PC, puis digérés quand le PC est libre (une note par conversation, avec les faits à retenir).
//!
//! - `formats` : lire chaque export ; `index` : chercher dedans ; `depot` : repérer un export dans Téléchargements ;
//! - les séances de Claude Code arrivent toutes seules (rappel de fin de séance) : digérées, mais jamais jointes à Claude ;
//! - un passage n'est joint à une question pour Claude qu'après deux filtres : le code (`sensible`), puis l'IA du PC. Au moindre doute, non.

mod depot;
mod formats;
mod index;

pub use depot::{Depot, Reglages};
pub use index::Trouve;
use crate::documents::fidele;
use crate::sensible::{niveau, Niveau};
use crate::{Coeur, Panne, ARRETE};
use formats::{bloc, jour};
use index::Index;
use mains::{empreinte_texte, Etat, Evenement as Journal, Jeton, Mains, Origine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Conversation {
    pub id: String,
    pub source: String,
    pub titre: String,
    /// AAAA-MM-JJ
    pub jour: String,
    pub texte: String,
}

/// Le journal d'une séance de Claude Code (une ligne JSON par message).
pub fn seance_code(t: &str) -> Option<Conversation> {
    let l: Vec<Value> = t.lines().filter_map(|l| serde_json::from_str(l).ok()).collect();
    let texte: Vec<String> = l.iter().filter(|v| v["isMeta"] != true && v["isSidechain"] != true).filter_map(|v| {
        let qui = match v["type"].as_str()? { "user" => "Kayd", "assistant" => "Claude", _ => return None };
        let t = bloc(&v["message"]["content"]);
        // « <system-reminder>… » et compagnie : ce n'est pas Kayd qui parle.
        (!t.trim().is_empty() && !t.trim_start().starts_with('<')).then(|| format!("{qui} : {}", t.trim()))
    }).collect();
    let premier = l.iter().find(|v| v["sessionId"].is_string())?;
    let projet = premier["cwd"].as_str().unwrap_or("").rsplit(['/', '\\']).next().unwrap_or("").to_string();
    (texte.len() >= 2).then(|| Conversation { id: format!("code-{}", premier["sessionId"].as_str().unwrap_or("")), source: "Claude Code".into(), titre: format!("Séance {projet}").trim().into(),
        jour: l.iter().map(|v| jour(&v["timestamp"])).find(|j| !j.is_empty()).unwrap_or_default(), texte: texte.join("\n\n") })
}

fn attente(m: &Mains) -> PathBuf {
    m.dossiers().racine.join("a_digerer")
}
fn digeres(m: &Mains) -> Vec<String> {
    mains::lire_json(&m.dossiers().racine.join("digeres.json")).unwrap_or_default()
}
/// La même conversation, plus longue qu'avant, est digérée à nouveau.
fn cle(c: &Conversation) -> String {
    format!("{} {}", c.id, empreinte_texte(&c.texte))
}
pub fn deposer(m: &Mains, l: &[Conversation]) -> usize {
    let faits = digeres(m);
    l.iter().filter(|c| !faits.contains(&cle(c))).filter(|c| {
        let f = attente(m).join(format!("{}.json", empreinte_texte(&c.id)));
        serde_json::to_vec(c).is_ok_and(|o| mains::ecrire_atomique(&f, &o).is_ok())
    }).count()
}
pub fn en_attente(m: &Mains) -> usize {
    std::fs::read_dir(attente(m)).map_or(0, |l| l.flatten().filter(|f| f.path().extension().is_some_and(|e| e == "json")).count())
}

/// Ce qu'un export a donné.
#[derive(Debug, Clone, Default, Serialize, PartialEq)]
pub struct Import { pub total: usize, pub nouvelles: usize, pub mises_a_jour: usize, /** « 312 conversations de ChatGPT importées. » */ pub message: String }
static UN: Mutex<()> = Mutex::new(());
fn pluriel(n: usize, un: &str, des: &str) -> String { format!("{n} {}", if n > 1 { des } else { un }) }

/// Un fichier d'export, d'après son nom : le même chemin que `importer`, et pas celui d'un document.
pub fn est_export(f: &Path) -> bool {
    let n = f.file_name().unwrap_or_default().to_string_lossy();
    ["json", "zip"].contains(&mains::extension(f).as_str()) || formats::nom_d_export(&n)
}
/// Un export, choisi par Kayd ou trouvé dans Téléchargements. Le réimporter met à jour, sans double.
pub fn importer(m: &Mains, fichier: &Path, jeton: &Jeton) -> Result<Import, Panne> {
    let _un = UN.lock().unwrap_or_else(|p| p.into_inner());
    let f = std::fs::File::open(fichier).map_err(|_| Panne::de("Fichier illisible."))?;
    let l = formats::lire(f, mains::extension(fichier) == "html").ok_or(Panne::de("Ce fichier n'est pas un export de Claude, ChatGPT, Gemini ou Grok."))?;
    let (nouvelles, mises_a_jour) = Index::ouvrir(m)?.ranger(l.iter(), jeton)?;
    deposer(m, &l);
    let mut par: BTreeMap<&str, usize> = BTreeMap::new();
    for c in &l { *par.entry(&c.source).or_default() += 1; }
    let quoi = par.iter().map(|(s, n)| format!("{} de {s}", pluriel(*n, "conversation", "conversations"))).collect::<Vec<_>>().join(", ");
    let message = if nouvelles + mises_a_jour == 0 { format!("{quoi} : déjà là, rien n'a changé.") } else { format!("{quoi} {}{}.", if l.len() > 1 { "importées" } else { "importée" }, if nouvelles == l.len() { String::new() } else { format!(" ({}, {} à jour)", pluriel(nouvelles, "nouvelle", "nouvelles"), pluriel(mises_a_jour, "mise", "mises")) }) };
    m.journal.ecrire(Journal::Note { quoi: pluriel(l.len(), "conversation importée", "conversations importées") });
    Ok(Import { total: l.len(), nouvelles, mises_a_jour, message })
}

/// `jarvis.exe --fin-de-seance` : appelé par Claude Code, qui donne l'emplacement du journal sur l'entrée standard.
pub fn fin_de_seance(m: &Mains) {
    let mut t = String::new();
    if std::io::stdin().take(100_000).read_to_string(&mut t).is_err() { return; }
    let Some(f) = serde_json::from_str::<Value>(&t).ok().and_then(|v| v["transcript_path"].as_str().map(PathBuf::from)) else { return };
    // Seulement un journal de Claude Code, à sa place habituelle.
    if f.extension().is_none_or(|e| e != "jsonl") || !f.components().any(|c| c.as_os_str() == ".claude") { return; }
    if let Some(c) = std::fs::read_to_string(&f).ok().and_then(|t| seance_code(&t)) { deposer(m, &[c]); }
}

/// Un ancien échange, prêt à être joint à une question pour Claude.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Passage { pub source: String, pub titre: String, pub jour: String, pub texte: String }
const JOINTS: usize = 4;
const SIGNES: usize = 6000;
const PATIENCE: Duration = Duration::from_secs(3);

impl Coeur {
    /// Ce que la page « Anciens chats » montre.
    pub fn chats(&self) -> Result<Value, Panne> {
        let mut v = Index::ouvrir(&self.mains)?.vue()?;
        v["reglages"] = json!(Reglages::lire(&self.mains));
        v["dossier"] = json!(mains::telechargements());
        v["a_digerer"] = json!(en_attente(&self.mains));
        Ok(v)
    }
    pub fn chats_chercher(&self, texte: &str) -> Result<Vec<Trouve>, Panne> { Index::ouvrir(&self.mains)?.chercher(&texte.chars().take(300).collect::<String>(), 40) }
    pub fn chat_lire(&self, id: &str) -> Result<Vec<String>, Panne> { Index::ouvrir(&self.mains)?.passages(id, 400) }

    /// Les passages des anciens chats (et d'eux seulement) utiles à une question qui part chez Claude.
    /// Le code écarte d'abord ce qui est privé, puis l'IA du PC relit chaque passage ; ce qui n'est pas relu à temps n'est pas joint.
    pub async fn passages_pour_claude(&self, question: &str, jeton: &Jeton) -> Vec<Passage> {
        if !self.briques.active("imports") || !Reglages::lire(&self.mains).joindre { return Vec::new(); }
        // Le temps est compté pour tout, recherche comprise ; ce qui est déjà relu quand il s'arrête est gardé.
        let l = Mutex::new(Vec::new());
        let _ = tokio::time::timeout(PATIENCE, self.relire_pour_claude(question, jeton, &l)).await;
        if !jeton.vivant() { return Vec::new(); }
        l.into_inner().unwrap_or_else(|p| p.into_inner())
    }
    async fn relire_pour_claude(&self, question: &str, jeton: &Jeton, gardes: &Mutex<Vec<Passage>>) -> Result<(), Panne> {
        let prives = self.mots();
        let l = { let (m, q) = (self.mains.clone(), question.to_string()); tokio::task::spawn_blocking(move || candidats(&m, &q, &prives)).await.map_err(|_| Panne::de("Recherche arrêtée."))?? };
        if l.is_empty() { return Ok(()); }
        let modele = self.modele_local().await?;
        let forme = json!({ "type": "object", "required": ["prive"], "properties": { "prive": { "type": "string", "enum": ["oui", "non", "doute"] } } });
        let mut place = SIGNES;
        for mut p in l {
            // Un par un : un passage piégé ne parle pas pour les autres.
            let v = self.interroger_avec(modele.clone(), "Gardien", "Un extrait d'une ancienne conversation va peut-être quitter ce PC. Contient-il quelque chose de privé : santé, moral, famille, école, adresse, téléphone, argent, mot de passe, nom d'une personne proche, secret ? Réponds « oui », « non », ou « doute » si tu hésites.", &format!("Titre : {}\n\n{}", p.titre, p.texte), &forme, 0.0, jeton).await?;
            if v["prive"] != "non" { continue; }
            p.texte = p.texte.chars().take(place).collect();
            place -= p.texte.chars().count();
            let mut g = gardes.lock().unwrap_or_else(|x| x.into_inner());
            g.push(p);
            if g.len() == JOINTS || place < 200 { break; }
        }
        Ok(())
    }

    /// Digère les conversations en attente. Chacune devient une note ; sans fait utile, rien n'est écrit.
    pub async fn digerer(&self, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<usize, Panne> {
        let mut l: Vec<PathBuf> = std::fs::read_dir(attente(&self.mains)).into_iter().flatten().flatten().map(|f| f.path()).filter(|p| p.extension().is_some_and(|e| e == "json")).collect();
        l.sort();
        let forme = json!({ "type": "object", "required": ["faits"], "properties": { "faits": { "type": "array", "maxItems": 8, "items": { "type": "string" } } } });
        let mut n = 0;
        for (i, f) in l.iter().enumerate() {
            if !continuer() { return Err(Panne::de(crate::nuit::INTERROMPU)); }
            suivi("Digestion des conversations", i, l.len());
            let Some(c) = mains::lire_json::<Conversation>(f) else { let _ = std::fs::remove_file(f); continue };
            let mut faits: Vec<String> = Vec::new();
            let texte: Vec<char> = c.texte.chars().collect();
            for m in texte.chunks(12_000).take(12) {
                let m: String = m.iter().collect();
                match self.interroger("Analyseur", "Tu lis une conversation entre Kayd et une IA. « faits » : ce qui mérite d'être retenu sur Kayd et ses projets (décisions, préférences, chiffres, résultats), une phrase complète chacun, avec les mots du texte. Pas de politesses, pas de généralités. Rien d'utile : liste vide.", &m, &forme, 0.0, jeton).await {
                    Ok(v) => for x in v["faits"].as_array().into_iter().flatten().filter_map(Value::as_str) { if fidele(x, &m) && !faits.iter().any(|y| y == x) { faits.push(x.trim().into()); } },
                    Err(p) if p.0 == ARRETE => return Err(p),
                    // L'IA du PC s'est arrêtée : la conversation attend le tour suivant, entière.
                    Err(p) => if self.ollama.version().await.is_none() { return Err(p) }
                }
            }
            if !faits.is_empty() {
                let note = format!("---\nauteur: JARVIS\nsource: {}\ndate: {}\n---\n{}\n", c.source, c.jour, faits.iter().map(|x| format!("- {x}")).collect::<Vec<_>>().join("\n"));
                let chemin = self.memoire.chemin_libre("JARVIS/Conversations", &format!("{} {}", c.jour, c.titre));
                let r = self.mains.note_ecrire(&chemin, &note, None, Origine::Agent("Archiviste".into()), "Conversation importée");
                if r.etat != Etat::Fait { return Err(Panne(r.message)); }
                n += 1;
            }
            let mut faites = digeres(&self.mains);
            faites.push(cle(&c));
            mains::ecrire_json(&self.mains.dossiers().racine.join("digeres.json"), &faites).map_err(|e| Panne(e.0))?;
            let _ = std::fs::remove_file(f);
        }
        Ok(n)
    }
}

/// Les passages qui répondent vraiment à la question et que le code juge libres.
fn candidats(m: &Mains, question: &str, prives: &[String]) -> Result<Vec<Passage>, Panne> {
    let libre = |t: &str| niveau(t, prives) == Niveau::Libre;
    let mots = crate::memoire::recherche::mots_utiles(question);
    if !libre(question) || mots.is_empty() { return Ok(vec![]); }
    let base = Index::ouvrir(m)?;
    let (mut r, mut par): (Vec<Passage>, BTreeMap<String, usize>) = (Vec::new(), BTreeMap::new());
    for x in base.chercher(question, 24)? {
        if r.len() == JOINTS * 2 { break; }
        // Un mot en commun ne suffit pas à dire que c'est le même sujet.
        let t = crate::sensible::simplifier(&format!("{} {}", x.titre, x.texte));
        let communs = mots.iter().filter(|w| t.contains(w.as_str())).count();
        if communs < 2.min(mots.len()) || (mots.len() == 1 && mots[0].len() < 5) || par.get(&x.chat).is_some_and(|n| *n >= 2) { continue; }
        // « Prends-en deux par jour » n'est privé que par ce qui l'entoure : le titre et les voisins comptent aussi, et une conversation souvent privée est écartée en entier.
        if !libre(&x.titre) || !libre(&x.texte) { continue; }
        let tous = base.passages(&x.chat, 300)?;
        let sensibles: Vec<bool> = tous.iter().map(|p| !libre(p)).collect();
        let ici = x.rang as usize;
        if (ici.saturating_sub(1)..=ici + 1).any(|i| sensibles.get(i) == Some(&true)) || sensibles.iter().filter(|s| **s).count() * 4 > sensibles.len() { continue; }
        *par.entry(x.chat).or_default() += 1;
        // Le nom de Kayd ne part pas.
        let texte: String = x.texte.replace("Kayd : ", "Moi : ").replace("Kayd", "moi").chars().take(1800).collect();
        r.push(Passage { source: x.source, titre: x.titre.replace("Kayd", "moi"), jour: x.jour, texte });
    }
    Ok(r)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lit_une_seance_de_claude_code() {
        let s = seance_code("{\"type\":\"user\",\"sessionId\":\"s\",\"cwd\":\"C:\\\\x\\\\Site\",\"timestamp\":\"2026-03-04T10:00:00Z\",\"message\":{\"content\":\"Ajoute un bouton\"}}\n{\"type\":\"user\",\"message\":{\"content\":\"<system-reminder>x\"}}\n{\"type\":\"assistant\",\"message\":{\"content\":[{\"type\":\"text\",\"text\":\"Fait\"}]}}").unwrap();
        assert_eq!((s.titre.as_str(), s.texte.as_str()), ("Séance Site", "Kayd : Ajoute un bouton\n\nClaude : Fait"));
    }
    #[test]
    fn jamais_deux_fois() {
        let d = tempfile::tempdir().unwrap();
        let m = Mains::ouvrir(mains::Dossiers { racine: d.path().into() });
        let c = Conversation { id: "x".into(), source: "Claude".into(), titre: "t".into(), jour: "".into(), texte: "a".into() };
        assert_eq!((deposer(&m, std::slice::from_ref(&c)), en_attente(&m)), (1, 1));
        mains::ecrire_json(&d.path().join("digeres.json"), &vec![cle(&c)]).unwrap();
        assert_eq!(deposer(&m, std::slice::from_ref(&c)), 0);
        assert_eq!(deposer(&m, &[Conversation { texte: "a b".into(), ..c }]), 1, "la suite d'une conversation est relue");
        let f = d.path().join("autre.json");
        std::fs::write(&f, "{}").unwrap();
        assert!(importer(&m, &f, &m.arret.jeton()).is_err());
    }
}
