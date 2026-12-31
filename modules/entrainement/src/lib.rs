//! L'atelier d'entraînement : apprendre pour de vrai à un modèle de ce PC, à partir de son original, puis en faire un
//! nouveau modèle qu'Ollama sait faire tourner. Rust décide, télécharge et surveille ; le calcul se fait dans un Python à
//! part (`atelier/atelier.py`), rangé dans un seul dossier, installé et effacé par un bouton.

mod fabriquer;
mod installer;
mod machine;
mod origines;
mod prendre;

pub use fabriquer::{nom_valable, Commande, Fabrique};
pub use installer::{Carte, Etat, ModeleVise, Morceau};
pub use origines::{Origine, Reglages, ORIGINES};

use machine::{ecouter, enfermer, Echec, Fin};
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

pub(crate) const ARRETE: &str = "Arrêté.";

/// Ce qui n'a pas marché, en français, prêt à être montré.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Panne(pub String);
impl Panne { pub(crate) fn de(t: impl Into<String>) -> Self { Panne(t.into()) } }
impl std::fmt::Display for Panne { fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result { f.write_str(&self.0) } }
impl std::error::Error for Panne {}

/// Où en est un travail. `total` à zéro : on ne sait pas combien il reste.
#[derive(Debug, Clone, Default, Serialize)]
pub struct Avance { pub etape: String, pub fait: u64, pub total: u64, pub perte: Option<f64>, pub memoire_go: Option<f64>, pub reste_s: Option<u64> }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Demande {
    /// Un dossier par entraînement : points de reprise, journal, résultat.
    pub travail: PathBuf,
    /// Le modèle d'origine, par son nom dans Ollama.
    pub origine: String,
    /// Une ligne JSON par exemple : {"messages":[{"role","content","images"?}],"poids":1.0}.
    pub exemples: PathBuf,
    /// Vide : choisis d'après la mémoire libre et le nombre d'exemples.
    pub reglages: Option<Reglages>,
    /// Quelques pas, résultat jeté.
    #[serde(default)]
    pub essai: bool,
}
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Mesures { pub pas: u64, pub perte_debut: Option<f64>, pub perte_fin: Option<f64>, pub memoire_go: f64, pub s_par_pas: Option<f64>, pub exemples: u64, pub trop_longs: u64, pub illisibles: u64 }
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(tag = "issue", rename_all = "snake_case")]
pub enum Issue {
    /// `adaptateur` est vide pour un essai.
    Fini { adaptateur: Option<PathBuf>, mesures: Mesures, reglages: Reglages },
    EnPause { pas: u64 },
}
/// Ce que l'essai a vraiment vu sur cette carte.
#[derive(Debug, Clone, Default, Serialize)]
pub struct Verdict { pub reussi: bool, pub texte: String, pub memoire_go: f64, pub s_par_pas: f64, /** Ceux qui ont tenu, à donner tels quels à `entrainer`. */ pub reglages: Option<Reglages> }

/// Ce qu'on retient à côté d'un entraînement pour le reprendre pareil, ou pas du tout si quelque chose a changé.
#[derive(Serialize, Deserialize)]
struct Reprise { cle: String, reglages: Reglages, fini: Option<Mesures> }

#[derive(Clone)]
pub struct Atelier {
    pub(crate) racine: PathBuf,
    pub(crate) programme: PathBuf,
    /// L'adresse d'Ollama, sur ce PC.
    pub(crate) ollama: String,
    /// Avec une carte NVIDIA. Faux : les essais automatiques, avec le modèle minuscule.
    pub(crate) carte: bool,
    /// Un seul travail à la fois.
    occupe: Arc<AtomicBool>,
}
pub(crate) struct Place(Arc<AtomicBool>);
impl Drop for Place { fn drop(&mut self) { self.0.store(false, Ordering::SeqCst); } }

impl Atelier {
    /// `donnees` : le dossier de JARVIS. `programme` : `atelier.py` livré avec l'application, ses fichiers de versions à côté.
    pub fn ouvrir(donnees: &Path, programme: PathBuf) -> Atelier {
        Atelier { racine: donnees.join("entrainement"), programme, ollama: "http://127.0.0.1:11434".into(), carte: true, occupe: Arc::default() }
    }
    /// Pour les essais automatiques : sans carte, avec le modèle minuscule et un Ollama à part.
    pub fn essais(donnees: &Path, programme: PathBuf, ollama: &str) -> Atelier { Atelier { ollama: ollama.into(), carte: false, ..Self::ouvrir(donnees, programme) } }

    pub(crate) fn place(&self) -> Result<Place, Panne> {
        if self.occupe.swap(true, Ordering::SeqCst) { return Err(Panne::de("L'atelier travaille déjà : attends qu'il ait fini.")); }
        Ok(Place(self.occupe.clone()))
    }
    pub(crate) fn origine(&self, nom: &str) -> Result<&'static Origine, Panne> {
        let essai = (!self.carte && origines::ESSAI.noms.contains(&nom)).then_some(&origines::ESSAI);
        essai.or_else(|| origines::trouver(nom)).ok_or_else(|| Panne::de(format!("« {} » ne s'entraîne pas : JARVIS ne connaît pas ses poids d'origine. Ceux qui s'entraînent : {}.", nom.chars().take(60).collect::<String>(), ORIGINES.iter().map(|o| o.noms[0]).collect::<Vec<_>>().join(", "))))
    }
    pub(crate) fn dossier_poids(&self, o: &Origine) -> PathBuf { self.racine.join("poids").join(o.dossier()) }
    pub(crate) fn poids_presents(&self, o: &Origine) -> bool { let d = self.dossier_poids(o); o.fichiers.iter().all(|f| prendre::present(&d, &prendre::Fichier { nom: f.0.into(), adresse: String::new(), octets: f.1, empreinte: String::new() })) }
    pub(crate) fn python(&self) -> PathBuf { self.racine.join(if cfg!(windows) { "env/Scripts/python.exe" } else { "env/bin/python" }) }
    /// Installé, et les vrais poids sont là.
    pub(crate) fn pret(&self, o: &Origine) -> Result<(), Panne> {
        if !self.installe() { return Err(Panne::de("L'atelier d'entraînement n'est pas installé.")); }
        if !self.poids_presents(o) { return Err(Panne::de(format!("Les poids d'origine de {} ne sont pas là : télécharge-les d'abord.", o.nom))); }
        Ok(())
    }

    /// Une action du programme Python, à qui tout réseau est refusé par réglage (les bibliothèques n'appellent aucun site).
    pub(crate) async fn python_fait(&self, travail: &Path, mut demande: Value, j: &Jeton, continuer: &(dyn Fn() -> bool + Sync), nouvelle: &(dyn Fn(&Value) + Sync)) -> Result<Fin, Echec> {
        demande["travail"] = json!(travail);
        demande["moteur"] = json!(if self.carte { "unsloth" } else { "simple" });
        let f = travail.join("demande.json");
        let ecrit = |_| Panne::de("Impossible d'écrire dans le dossier de l'atelier : le disque est peut-être plein.");
        for d in [travail.to_path_buf(), self.racine.join("maison/tmp")] { std::fs::create_dir_all(d).map_err(ecrit)?; }
        std::fs::write(&f, demande.to_string()).map_err(ecrit)?;
        let mut c = Command::new(self.python());
        c.args(["-I", "-X", "utf8"]).arg(&self.programme).arg(&f).current_dir(travail);
        enfermer(&mut c, &self.racine, false);
        ecouter(c, travail, j, continuer, nouvelle).await
    }

    /// Rend la mémoire de la carte prise par les modèles d'Ollama : il les rechargera tout seul à la prochaine question.
    async fn liberer(&self, j: &Jeton) -> Result<(), Panne> {
        let Ok(v) = self.demander_ollama("/api/ps", None).await else { return Ok(()) };
        let l: Vec<String> = v["models"].as_array().into_iter().flatten().filter_map(|m| m["name"].as_str().map(String::from)).collect();
        if l.is_empty() { return Ok(()); }
        for m in &l { let _ = self.demander_ollama("/api/generate", Some(json!({ "model": m, "keep_alive": 0 }))).await; }
        // La carte met un instant à se vider ; pas plus de dix secondes.
        for _ in 0..20 {
            if !j.vivant() { return Err(Panne::de(ARRETE)); }
            tokio::time::sleep(std::time::Duration::from_millis(500)).await;
            if self.demander_ollama("/api/ps", None).await.is_ok_and(|v| v["models"].as_array().is_none_or(|m| m.is_empty())) { break; }
        }
        tokio::time::sleep(std::time::Duration::from_secs(1)).await;
        Ok(())
    }

    /// Entraîne, toujours depuis l'original. `continuer` faux : point de reprise, et la carte est rendue en quelques secondes ;
    /// le même appel reprendra au même pas. Si la carte n'a pas assez de mémoire : plus petit, puis un non expliqué.
    pub async fn entrainer(&self, d: &Demande, continuer: &(dyn Fn() -> bool + Sync), j: &Jeton, suivi: &(dyn Fn(Avance) + Sync)) -> Result<Issue, Panne> {
        let _place = self.place()?;
        let (n, poids) = compter(&d.exemples)?;
        if n == 0 { return Err(Panne::de("Il n'y a aucun exemple à apprendre.")); }
        self.tenter(d, Some(&d.exemples), poids, continuer, j, suivi).await
    }

    /// `exemples` vide : l'essai de la carte, avec le pire cas fabriqué sur place.
    async fn tenter(&self, d: &Demande, exemples: Option<&Path>, poids: f64, continuer: &(dyn Fn() -> bool + Sync), j: &Jeton, suivi: &(dyn Fn(Avance) + Sync)) -> Result<Issue, Panne> {
        let o = self.origine(&d.origine)?;
        self.pret(o)?;
        // L'essai a son dossier : il ne touche jamais au point de reprise d'un vrai entraînement.
        let travail = if d.essai { d.travail.join("essai") } else { d.travail.clone() };
        std::fs::create_dir_all(&travail).map_err(|_| Panne::de("Impossible d'écrire dans le dossier de cet entraînement."))?;
        if mains::telemetrie::libre(&travail).is_some_and(|l| l < 3 << 30) && self.carte { return Err(Panne::de("Il faut au moins 3 Go libres sur le disque pour s'entraîner.")); }
        let fiche = travail.join("reprise.json");
        let cle = match exemples { Some(f) => empreinte_fichier(f)?, None => String::new() } + o.version + &self.empreinte();
        let avant = std::fs::read(&fiche).ok().and_then(|t| serde_json::from_slice::<Reprise>(&t).ok()).filter(|r| r.cle == cle && !d.essai);
        let adaptateur = travail.join("adaptateur");
        if let Some(Reprise { fini: Some(mesures), reglages, .. }) = &avant { if adaptateur.is_dir() { return Ok(Issue::Fini { adaptateur: Some(adaptateur), mesures: mesures.clone(), reglages: reglages.clone() }); } }
        if !continuer() { return Ok(Issue::EnPause { pas: 0 }); }
        let mut libre = None;
        if self.carte {
            self.liberer(j).await?;
            libre = Some(installer::carte().ok_or(Panne::de("La carte graphique NVIDIA ne répond pas."))?.libre_go());
        }
        // Des exemples changés ou un autre original : on repart de zéro, jamais d'un point qui ne correspond plus.
        let oublier = || { let _ = std::fs::remove_dir_all(travail.join("points")); };
        let des_points = || std::fs::read_dir(travail.join("points")).is_ok_and(|l| l.flatten().any(|p| p.path().join("trainer_state.json").is_file()));
        // Il reprend avec ses réglages à lui, même si un essai de la carte en a trouvé d'autres depuis.
        let reprend = avant.is_some() && des_points();
        if !reprend { oublier(); let _ = std::fs::remove_dir_all(&adaptateur); }
        let mut plans = match (&avant, &d.reglages) {
            (Some(r), _) if reprend => vec![r.reglages.clone()],
            (_, Some(r)) => vec![r.clone()],
            _ => origines::paliers(o, libre, poids).map_err(Panne)?,
        };
        for p in &mut plans { p.pas = if d.essai { 6 } else if p.pas == 0 { origines::pas(poids) } else { p.pas }; }
        let voix = |v: &Value| suivi(avance(v));
        for r in &plans {
            if !d.essai { mains::ecrire_json(&fiche, &Reprise { cle: cle.clone(), reglages: r.clone(), fini: None }).map_err(|_| Panne::de("Impossible d'écrire dans le dossier de cet entraînement."))?; }
            let q = json!({ "action": "entrainer", "poids": self.dossier_poids(o), "exemples": exemples, "reglages": r, "essai": d.essai, "libre_octets": libre.map(|l| (l * 1_073_741_824.0) as u64) });
            match self.python_fait(&travail, q, j, continuer, &voix).await {
                Ok(Fin::Pause(pas)) => return Ok(Issue::EnPause { pas: pas.unwrap_or(0) }),
                Ok(Fin::Fini(v)) => {
                    let mesures: Mesures = serde_json::from_value(v["mesures"].clone()).unwrap_or_default();
                    if d.essai { let _ = std::fs::remove_dir_all(&travail); return Ok(Issue::Fini { adaptateur: None, mesures, reglages: r.clone() }); }
                    if !adaptateur.join("adapter_model.safetensors").is_file() { return Err(Panne::de("L'entraînement s'est fini sans rien enregistrer.")); }
                    let _ = mains::ecrire_json(&fiche, &Reprise { cle, reglages: r.clone(), fini: Some(mesures.clone()) });
                    return Ok(Issue::Fini { adaptateur: Some(adaptateur), mesures, reglages: r.clone() });
                }
                // Il tenait avant la pause : c'est la carte qui est prise ailleurs. Rien n'est jeté.
                Err(Echec::Memoire) if reprend || !d.essai && des_points() => return Err(Panne::de("La carte graphique est trop occupée pour continuer. L'entraînement garde sa place : relance-le quand elle sera libre.")),
                Err(Echec::Memoire) => { oublier(); suivi(Avance { etape: "Pas assez de mémoire : j'essaie plus petit".into(), ..Default::default() }); }
                Err(Echec::Autre(p)) => return Err(p),
            }
        }
        Err(Panne::de(format!("{} ne tient pas sur cette carte, même en petit. Ferme les jeux et les vidéos, puis réessaie.", o.nom)))
    }

    /// Le bouton « Essai d'entraînement » : quelques pas au pire cas, la mémoire mesurée, le résultat jeté.
    pub async fn essai_carte(&self, origine: &str, continuer: &(dyn Fn() -> bool + Sync), j: &Jeton, suivi: &(dyn Fn(Avance) + Sync)) -> Verdict {
        let non = |texte: String| Verdict { texte, ..Default::default() };
        let _place = match self.place() { Ok(p) => p, Err(p) => return non(p.0) };
        let nom = self.origine(origine).map(|o| o.nom).unwrap_or_default();
        let d = Demande { travail: self.racine.join("essai"), origine: origine.into(), exemples: PathBuf::new(), reglages: None, essai: true };
        let r = self.tenter(&d, None, 200.0, continuer, j, suivi).await;
        let _ = std::fs::remove_dir_all(&d.travail);
        match r {
            Err(p) => non(p.0),
            Ok(Issue::EnPause { .. }) => non("L'essai a été interrompu : la carte servait à autre chose. Réessaie.".into()),
            Ok(Issue::Fini { mesures: m, reglages, .. }) => {
                let s = m.s_par_pas.unwrap_or(0.0);
                let v = |x: f64| format!("{x:.1}").replace('.', ",");
                let memoire = if m.memoire_go > 0.0 { format!(" Il a pris {} Go sur la carte.", v(m.memoire_go)) } else { String::new() };
                let texte = format!("Oui, {nom} s'entraîne sur ce PC.{memoire} Un pas prend {} s : compte environ {} minutes pour 200 exemples, moins s'ils sont courts.", v(s), ((s * 150.0 / 60.0).ceil() as u64).max(1));
                Verdict { reussi: true, texte, memoire_go: m.memoire_go, s_par_pas: s, reglages: Some(Reglages { pas: 0, ..reglages }) }
            }
        }
    }
}

fn avance(v: &Value) -> Avance {
    let n = |c: &str| v[c].as_u64().unwrap_or(0);
    match v["quoi"].as_str().unwrap_or("") {
        "pas" => Avance { etape: "Entraînement".into(), fait: n("pas"), total: n("sur"), perte: v["perte"].as_f64(), memoire_go: v["memoire_go"].as_f64().filter(|m| *m > 0.0), reste_s: v["reste_s"].as_u64() },
        "copie" => Avance { etape: "Copie du modèle d'origine".into(), fait: n("fait"), total: n("total"), ..Default::default() },
        "fusion" => Avance { etape: "Ajout de ce qui a été appris".into(), fait: n("fait"), total: n("total"), ..Default::default() },
        _ => Avance { etape: v["texte"].as_str().unwrap_or("").chars().take(120).collect(), ..Default::default() },
    }
}

/// Combien d'exemples, et leur poids en tout. Une ligne illisible est refusée ici : c'est JARVIS qui écrit ce fichier.
fn compter(f: &Path) -> Result<(usize, f64), Panne> {
    let casse = |_| Panne::de("Le fichier d'exemples est introuvable ou illisible.");
    if std::fs::metadata(f).map_err(casse)?.len() > 200 << 20 { return Err(Panne::de("Le fichier d'exemples est trop gros (200 Mo au plus).")); }
    let (mut n, mut poids) = (0, 0.0);
    for l in std::fs::read_to_string(f).map_err(|_| Panne::de("Le fichier d'exemples est introuvable ou illisible."))?.lines().filter(|l| !l.trim().is_empty()) {
        let v: Value = serde_json::from_str(l).unwrap_or(Value::Null);
        let bon = v["messages"].as_array().is_some_and(|m| m.len() >= 2 && m.iter().all(|m| matches!(m["role"].as_str(), Some("system" | "user" | "assistant")) && m["content"].is_string()) && m.last().is_some_and(|m| m["role"] == "assistant"));
        if !bon { return Err(Panne::de(format!("L'exemple {} n'est pas au bon format.", n + 1))); }
        n += 1;
        poids += v["poids"].as_f64().unwrap_or(1.0).clamp(0.1, 10.0);
    }
    Ok((n, poids))
}
fn empreinte_fichier(f: &Path) -> Result<String, Panne> { Ok(prendre::hexa(Sha256::new_with_prefix(std::fs::read(f).map_err(|_| Panne::de("Le fichier d'exemples est introuvable ou illisible."))?))) }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exemples_et_nouvelles() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("e.jsonl");
        std::fs::write(&f, "{\"messages\":[{\"role\":\"user\",\"content\":\"a\"},{\"role\":\"assistant\",\"content\":\"b\"}],\"poids\":3}\n\n{\"messages\":[{\"role\":\"user\",\"content\":\"a\"},{\"role\":\"assistant\",\"content\":\"b\"}]}\n").unwrap();
        assert_eq!(compter(&f).unwrap(), (2, 4.0));
        std::fs::write(&f, "{\"messages\":[{\"role\":\"user\",\"content\":\"a\"}]}\n").unwrap();
        assert!(compter(&f).unwrap_err().0.contains("exemple 1"));
        let a = avance(&json!({ "quoi": "pas", "pas": 12, "sur": 300, "perte": 1.2, "memoire_go": 9.8, "reste_s": 640 }));
        assert_eq!((a.fait, a.total, a.perte, a.memoire_go, a.reste_s), (12, 300, Some(1.2), Some(9.8), Some(640)));
        assert_eq!(avance(&json!({ "quoi": "etape", "texte": "Chargement" })).etape, "Chargement");
    }
    #[tokio::test]
    async fn refus_clairs_sans_rien_lancer() {
        let d = tempfile::tempdir().unwrap();
        let a = Atelier::ouvrir(d.path(), d.path().join("atelier.py"));
        let j = mains::Arret::default().jeton();
        assert!(a.origine("llama3:8b").err().unwrap().0.contains("ne s'entraîne pas"));
        assert!(a.origine(origines::ESSAI.noms[0]).is_err(), "le modèle des essais n'est jamais proposé");
        let v = a.essai_carte("gemma4:12b", &|| true, &j, &|_| {}).await;
        assert!(!v.reussi && v.texte.contains("pas installé"), "{}", v.texte);
        // Un seul travail à la fois, et la place est rendue.
        let p = a.place().unwrap();
        assert!(a.clone().place().is_err());
        drop(p);
        assert!(a.place().is_ok());
    }
}
