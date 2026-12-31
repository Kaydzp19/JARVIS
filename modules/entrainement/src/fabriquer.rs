//! De l'entraînement au modèle : fusion avec l'original, conversion (texte, puis projecteur d'images), réduction au même
//! niveau que l'original, et création dans Ollama. Rien n'est supposé : à la fin, on relit ce qu'Ollama en dit.

use crate::machine::{attendre, enfermer, fils, Echec, Fin};
use crate::prendre::ou_stop;
use crate::{Atelier, Avance, Origine, Panne, ARRETE};
use mains::programmes::{commande, Programme};
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::Command as Processus;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Commande {
    /// Le dossier de l'entraînement, et son résultat.
    pub travail: PathBuf, pub adaptateur: PathBuf,
    /// L'original, par son nom dans Ollama : il doit y être, c'est lui qui donne les réglages.
    pub origine: String,
    /// Le nom du nouveau modèle. Il ne doit pas exister.
    pub nom: String,
}
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Fabrique {
    pub nom: String,
    /// « Q4_K_M » : le même que l'original.
    pub niveau: String,
    pub octets: u64,
    /// Ce qu'Ollama annonce pour le nouveau modèle.
    pub capacites: Vec<String>,
    pub images: bool, pub outils: bool,
    /// Ce que l'original savait faire et que le nouveau ne sait plus. Vide : rien n'est perdu.
    pub perdu: Vec<String>,
    pub texte: String,
}

/// Un nom qu'Ollama accepte, sans surprise dans une commande : « jarvis-lecture:2 ».
pub fn nom_valable(n: &str) -> bool {
    let bout = |b: &str| (1..=60).contains(&b.len()) && b.starts_with(|c: char| c.is_ascii_lowercase() || c.is_ascii_digit()) && b.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || "._-".contains(c));
    match n.split_once(':') { Some((a, b)) => bout(a) && bout(b), None => bout(n) }
}
fn meme(a: &str, b: &str) -> bool { let e = |n: &str| if n.contains(':') { n.to_string() } else { format!("{n}:latest") }; e(a) == e(b) }

/// La recette du nouveau modèle : celle de l'original (`/api/show`), avec nos fichiers à la place des siens.
/// Ce qui tombe : l'accélérateur (DRAFT) fait pour les anciens poids, et les CAPABILITY écrites à la main, qui
/// feraient croire à des images ou des outils sans preuve.
fn recette(originale: &str, fichiers: &[&str], rendu: Option<&str>) -> String {
    let mut r: String = fichiers.iter().map(|f| format!("FROM ./{f}\n")).collect();
    let (mut ferme, mut garde) = (None::<&str>, true);
    for l in originale.lines() {
        // La suite d'un texte entre guillemets : même si une ligne ressemble à une instruction.
        if let Some(f) = ferme {
            if garde { r.push_str(l); r.push('\n'); }
            if l.ends_with(f) { ferme = None; }
            continue;
        }
        let (mot, reste) = l.split_once(' ').unwrap_or((l, ""));
        let mut valeur = reste.trim_start();
        garde = matches!(mot, "TEMPLATE" | "SYSTEM" | "RENDERER" | "PARSER" | "PARAMETER" | "LICENSE" | "MESSAGE" | "REQUIRES") && !valeur.starts_with("draft_");
        if matches!(mot, "PARAMETER" | "MESSAGE") { valeur = valeur.split_once(' ').map_or("", |v| v.1); }
        if mot.chars().all(|c| c.is_ascii_uppercase()) && !mot.is_empty() {
            let f = if valeur.starts_with("\"\"\"") { "\"\"\"" } else { "\"" };
            if valeur.starts_with('"') && !(valeur.len() >= 2 * f.len() && valeur.ends_with(f)) { ferme = Some(f); }
        }
        if !garde { continue; }
        match rendu { Some(x) if mot == "RENDERER" => r.push_str(&format!("RENDERER {x}\n")), _ => { r.push_str(l); r.push('\n'); } }
    }
    r
}

/// Le niveau de l'original, seulement s'il est de ceux que `llama-quantize` écrit.
fn niveau(show: &Value) -> Option<&'static str> {
    let n = show["details"]["quantization_level"].as_str()?;
    ["Q4_K_M", "Q4_K_S", "Q5_K_M", "Q5_K_S", "Q6_K", "Q8_0", "BF16", "F16"].into_iter().find(|x| *x == n)
}
fn capacites(show: &Value) -> Vec<String> { show["capabilities"].as_array().into_iter().flatten().filter_map(|c| c.as_str().map(String::from)).take(20).collect() }

impl Atelier {
    /// Ollama, sur ce PC seulement.
    pub(crate) async fn demander_ollama(&self, chemin: &str, corps: Option<Value>) -> Result<Value, Panne> {
        let absent = |_| Panne::de("Ollama ne répond pas : ouvre-le, puis réessaie.");
        let h = reqwest::Client::builder().no_proxy().timeout(Duration::from_secs(30)).build().map_err(absent)?;
        let u = format!("{}{chemin}", self.ollama);
        let r = match corps { Some(c) => h.post(u).json(&c), None => h.get(u) }.send().await.map_err(absent)?;
        if r.status() == 404 { return Err(Panne::de("Ce modèle n'est pas dans Ollama.")); }
        if !r.status().is_success() { return Err(Panne::de("Ollama a refusé la demande.")); }
        r.json().await.map_err(absent)
    }

    fn place_pour(&self, o: &crate::Origine, travail: &std::path::Path) -> Result<(), Panne> {
        // Au plus fort, deux copies entières du modèle, plus la petite.
        let voulu = o.octets() / 100 * 215;
        if mains::telemetrie::libre(travail).is_some_and(|l| l < voulu) { return Err(Panne::de(format!("Il faut {:.0} Go libres sur le disque pour fabriquer ce modèle ; presque tout sera rendu à la fin.", voulu as f64 / 1e9))); }
        Ok(())
    }
    /// À savoir avant des heures de travail : y aura-t-il la place, et Ollama répond-il ?
    pub async fn de_quoi_finir(&self, origine: &str, travail: &std::path::Path) -> Result<(), Panne> {
        self.place_pour(self.origine(origine)?, travail)?;
        self.demander_ollama("/api/tags", None).await.map(|_| ())
    }

    /// Le nouveau modèle, prêt dans Ollama. Long (surtout le disque) ; STOP nettoie tout, et l'entraînement reste.
    pub async fn fabriquer(&self, c: &Commande, j: &Jeton, suivi: &(dyn Fn(Avance) + Sync)) -> Result<Fabrique, Panne> {
        let _place = self.place()?;
        let o = self.origine(&c.origine)?;
        self.pret(o)?;
        if !nom_valable(&c.nom) || crate::ORIGINES.iter().any(|o| o.noms.iter().any(|n| meme(n, &c.nom))) { return Err(Panne::de("Ce nom ne va pas : des lettres sans accent, des chiffres et des tirets, et jamais le nom d'un modèle d'origine.")); }
        let l = ou_stop(j, self.demander_ollama("/api/tags", None)).await??;
        if l["models"].as_array().into_iter().flatten().any(|m| m["name"].as_str().is_some_and(|n| meme(n, &c.nom))) { return Err(Panne::de(format!("« {} » existe déjà dans Ollama : choisis un autre nom.", c.nom))); }
        let show = ou_stop(j, self.demander_ollama("/api/show", Some(json!({ "model": c.origine })))).await??;
        let niveau = niveau(&show).ok_or(Panne::de("Le modèle d'origine est dans un format que JARVIS ne sait pas refaire."))?;
        self.place_pour(o, &c.travail)?;
        let d = c.travail.join("fabrique");
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).map_err(|_| Panne::de("Impossible d'écrire dans le dossier de cet entraînement."))?;
        let r = self.chaine(c, o, (&show, niveau), &d, j, suivi).await;
        // Réussi ou non, les dizaines de Go de passage sont rendues.
        let _ = std::fs::remove_dir_all(&d);
        r
    }

    async fn chaine(&self, c: &Commande, o: &Origine, (show, niveau): (&Value, &'static str), d: &Path, j: &Jeton, suivi: &(dyn Fn(Avance) + Sync)) -> Result<Fabrique, Panne> {
        let (fusion, journal) = (d.join("fusion"), c.travail.join("journal.txt"));
        let q = json!({ "action": "fusionner", "poids": self.dossier_poids(o), "adaptateur": c.adaptateur, "sortie": fusion });
        let voit = match self.python_fait(&c.travail, q, j, &|| true, &|v| suivi(crate::avance(v))).await {
            Ok(Fin::Fini(v)) => v["voit"] == true,
            Ok(Fin::Pause(_)) => return Err(Panne::de(ARRETE)),
            Err(Echec::Memoire) => return Err(Panne::de("Il n'y a plus assez de mémoire sur le PC pour assembler le modèle. Ferme d'autres programmes et réessaie.")),
            Err(Echec::Autre(p)) => return Err(p),
        };
        let gros = if niveau == "F16" { "f16" } else { "bf16" };
        let mut noms = vec![];
        for (image, sortie, genre, etape, total) in [(true, "images.gguf", "f16", "Conversion de la vue", 0), (false, "entier.gguf", gros, "Conversion du texte", o.octets())] {
            if image && !voit { continue; }
            let mut p = Processus::new(self.python());
            p.arg(self.racine.join("convertisseur/convert_hf_to_gguf.py")).arg(&fusion).args(["--outtype", genre, "--outfile"]).arg(d.join(sortie)).current_dir(d);
            if image { p.arg("--mmproj"); } else if o.accelerateur { p.arg("--no-nextn"); }
            enfermer(&mut p, &self.racine, false);
            let f = d.join(sortie);
            let voir = || suivi(Avance { etape: etape.into(), fait: std::fs::metadata(&f).map_or(0, |m| m.len()).min(total), total, ..Default::default() });
            if !attendre(p, &journal, 90, j, &voir).await? || !f.is_file() { return Err(Panne::de(if image { "La partie qui voit les images n'a pas pu être convertie : le modèle n'est pas fabriqué." } else { "Le modèle entraîné n'a pas pu être converti pour Ollama." })); }
        }
        let _ = std::fs::remove_dir_all(&fusion);
        let texte = if matches!(niveau, "BF16" | "F16") { "entier.gguf" } else {
            let (f, total) = (d.join("modele.gguf"), (o.octets() as f64 * match niveau { "Q8_0" => 0.53, "Q6_K" => 0.41, _ => 0.32 }) as u64);
            let mut p = Processus::new(self.reducteur());
            p.arg(d.join("entier.gguf")).arg(&f).args([niveau, &fils().to_string()]).current_dir(d);
            let voir = || suivi(Avance { etape: "Réduction à la taille de l'original".into(), fait: std::fs::metadata(&f).map_or(0, |m| m.len()).min(total), total, ..Default::default() });
            if !attendre(p, &journal, 90, j, &voir).await? { return Err(Panne::de("Le modèle entraîné n'a pas pu être réduit.")); }
            let _ = std::fs::remove_file(d.join("entier.gguf"));
            "modele.gguf"
        };
        noms.push(texte);
        if voit { noms.push("images.gguf"); }
        std::fs::write(d.join("Modelfile"), recette(show["modelfile"].as_str().unwrap_or(""), &noms, o.rendu)).map_err(|_| Panne::de("Le disque est plein."))?;
        suivi(Avance { etape: "Création dans Ollama".into(), ..Default::default() });
        let mut p = commande(Programme::Ollama, &["create", &c.nom, "-f", "Modelfile"]).ok_or(Panne::de("Ollama n'est pas installé sur ce PC."))?;
        p.env("OLLAMA_HOST", self.ollama.trim_start_matches("http://")).current_dir(d);
        if !attendre(p, &journal, 60, j, &|| {}).await? { return Err(Panne::de("Ollama n'a pas voulu du nouveau modèle.")); }
        let neuf = ou_stop(j, self.demander_ollama("/api/show", Some(json!({ "model": c.nom })))).await??;
        let (avant, apres) = (capacites(show), capacites(&neuf));
        let dit = |c: &str| match c { "vision" => "les images", "tools" => "les outils", "thinking" => "la réflexion", "audio" => "le son", "completion" => "le texte", _ => "une capacité" }.to_string();
        let perdu: Vec<String> = avant.iter().filter(|a| !apres.contains(a)).map(|a| dit(a)).collect();
        let a = |x: &str| apres.iter().any(|c| c == x);
        let octets = ["modele.gguf", "entier.gguf", "images.gguf"].iter().filter_map(|f| std::fs::metadata(d.join(f)).ok()).map(|m| m.len()).sum();
        let texte = if perdu.is_empty() { format!("« {} » est dans Ollama. Il sait faire tout ce que faisait l'original.", c.nom) } else { format!("« {} » est dans Ollama, mais il a perdu {} : ne l'utilise pas à la place de l'original.", c.nom, perdu.join(" et ")) };
        Ok(Fabrique { nom: c.nom.clone(), niveau: niveau.into(), octets, images: a("vision"), outils: a("tools"), capacites: apres, perdu, texte })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn noms_de_modeles() {
        for n in ["jarvis-lecture", "jarvis-lecture:2", "coach.v1", "a"] { assert!(nom_valable(n), "{n}"); }
        for n in ["", "Jarvis", "a b", "-x", "../x", "a/b", "a:", "a:b:c", "é", "x;y", &"a".repeat(61)] { assert!(!nom_valable(n), "{n}"); }
        assert!(meme("a", "a:latest") && !meme("a", "a:2"));
    }
    #[test]
    fn recette_recopiee_de_l_original() {
        let o = "# Modelfile generated by \"ollama show\"\n# FROM gemma4:12b\n\nFROM /blobs/sha256-a\nFROM /blobs/sha256-b\nDRAFT /blobs/sha256-c\nTEMPLATE {{ .Prompt }}\nSYSTEM \"\"\"Tu dis \"oui\".\nFROM la page 2\nDRAFT encore\"\"\"\nRENDERER gemma4\nPARSER gemma4\nCAPABILITY vision\nPARAMETER draft_num_predict 3\nPARAMETER stop \"\nQuestion\"\nPARAMETER temperature 1\nLICENSE \"\nApache\nFROM them\n\"\n";
        let r = recette(o, &["modele.gguf", "images.gguf"], Some("gemma4-large"));
        assert_eq!(r, "FROM ./modele.gguf\nFROM ./images.gguf\nTEMPLATE {{ .Prompt }}\nSYSTEM \"\"\"Tu dis \"oui\".\nFROM la page 2\nDRAFT encore\"\"\"\nRENDERER gemma4-large\nPARSER gemma4\nPARAMETER stop \"\nQuestion\"\nPARAMETER temperature 1\nLICENSE \"\nApache\nFROM them\n\"\n");
        assert!(recette(o, &["m.gguf"], None).contains("\nRENDERER gemma4\n"));
    }
    #[test]
    fn niveau_de_l_original() {
        assert_eq!(niveau(&json!({ "details": { "quantization_level": "Q4_K_M" } })), Some("Q4_K_M"));
        for v in [json!({}), json!({ "details": { "quantization_level": "Q4_K_M; rm" } })] { assert_eq!(niveau(&v), None); }
        assert_eq!(capacites(&json!({ "capabilities": ["completion", "vision", 3] })), ["completion", "vision"]);
    }
}
