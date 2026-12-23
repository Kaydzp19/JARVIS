//! L'IA locale : Ollama, sur ce PC seulement (127.0.0.1).

use crate::{ou_stop, Panne};
use futures_util::StreamExt;
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::{Duration, Instant};

#[derive(Clone)]
pub struct Ollama {
    adresse: String,
    http: reqwest::Client,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Modele {
    pub nom: String,
    pub octets: u64,
    /// Sait-il lire une image ?
    #[serde(default)]
    pub vision: bool,
}

#[derive(Debug, Clone, Default)]
pub struct Reponse {
    pub texte: String,
    pub outils: Vec<Appel>,
    pub jetons_lus: u64,
    pub jetons_ecrits: u64,
    /// Vitesse d'écriture, en jetons par seconde.
    pub vitesse: f64,
    pub premier_mot_ms: u64,
}
#[derive(Debug, Clone, PartialEq)]
pub struct Appel {
    pub nom: String,
    pub arguments: Value,
}

pub struct Question<'a> {
    pub modele: &'a str,
    pub messages: &'a [Value],
    pub outils: &'a [Value],
    pub contexte: u32,
    pub temperature: f32,
    /// Un schéma JSON : la réponse le respecte forcément.
    pub format: Option<&'a Value>,
}

impl Default for Ollama {
    fn default() -> Self {
        Self::a_l_adresse("http://127.0.0.1:11434")
    }
}

impl Ollama {
    /// `no_proxy` : une conversation locale ne doit jamais passer par un intermédiaire réseau.
    pub fn a_l_adresse(adresse: &str) -> Self {
        let http = reqwest::Client::builder().no_proxy().connect_timeout(Duration::from_secs(1)).build().expect("client HTTP local");
        Ollama { adresse: adresse.into(), http }
    }
    fn absent<E>(_: E) -> Panne {
        Panne::de("L'IA locale (Ollama) ne répond pas. Elle est peut-être fermée ou pas installée.")
    }

    pub async fn version(&self) -> Option<String> {
        let r = self.http.get(format!("{}/api/version", self.adresse)).timeout(Duration::from_secs(3)).send().await.ok()?;
        r.json::<Value>().await.ok()?["version"].as_str().map(Into::into)
    }
    pub async fn modeles(&self) -> Result<Vec<Modele>, Panne> {
        let v: Value = self.http.get(format!("{}/api/tags", self.adresse)).timeout(Duration::from_secs(5)).send().await.map_err(Self::absent)?
            .json().await.map_err(Self::absent)?;
        let mut l: Vec<Modele> = v["models"].as_array().into_iter().flatten()
            .filter_map(|m| Some(Modele { nom: m["name"].as_str()?.into(), octets: m["size"].as_u64().unwrap_or(0),
                vision: m["capabilities"].as_array().is_some_and(|c| c.iter().any(|x| x == "vision")) })).collect();
        l.sort_by(|a, b| a.nom.cmp(&b.nom));
        Ok(l)
    }

    /// Télécharge un modèle. `suivi` reçoit (octets reçus, total).
    pub async fn telecharger(&self, modele: &str, jeton: &Jeton, mut suivi: impl FnMut(u64, u64)) -> Result<(), Panne> {
        let mut fini = false;
        self.lignes("/api/pull", json!({ "model": modele, "stream": true }), jeton, |v| {
            if let (Some(t), Some(c)) = (v["total"].as_u64(), v["completed"].as_u64()) { suivi(c, t); }
            fini |= v["status"] == "success";
        }).await?;
        if fini { Ok(()) } else { Err(Panne::de("Le téléchargement s'est arrêté avant la fin.")) }
    }

    /// Transforme des textes en vecteurs (recherche par le sens).
    pub async fn vecteurs(&self, modele: &str, textes: &[String], jeton: &Jeton) -> Result<Vec<Vec<f32>>, Panne> {
        let mut l: Vec<Vec<f32>> = Vec::new();
        self.lignes("/api/embed", json!({ "model": modele, "input": textes, "keep_alive": "15m" }), jeton, |v| {
            l = v["embeddings"].as_array().into_iter().flatten()
                .map(|x| x.as_array().into_iter().flatten().filter_map(|n| n.as_f64()).map(|n| n as f32).collect()).collect();
        }).await?;
        if l.len() == textes.len() && l.iter().all(|v| !v.is_empty()) { Ok(l) } else { Err(Panne::de("Le modèle de recherche a mal répondu.")) }
    }

    /// Une réponse, morceau par morceau.
    pub async fn discuter(&self, q: Question<'_>, jeton: &Jeton, mut morceau: impl FnMut(&str)) -> Result<Reponse, Panne> {
        let mut corps = json!({
            "model": q.modele, "messages": q.messages, "stream": true, "think": false, "keep_alive": "15m",
            "options": { "num_ctx": q.contexte, "temperature": q.temperature, "num_predict": 2048 }
        });
        if let Some(f) = q.format { corps["format"] = f.clone(); }
        if !q.outils.is_empty() { corps["tools"] = json!(q.outils); }
        let (debut, mut r, mut fini) = (Instant::now(), Reponse::default(), false);
        self.lignes("/api/chat", corps, jeton, |v| {
            let m = &v["message"];
            if let Some(t) = m["content"].as_str().filter(|t| !t.is_empty()) {
                if r.texte.is_empty() { r.premier_mot_ms = debut.elapsed().as_millis() as u64; }
                r.texte.push_str(t);
                morceau(t);
            }
            for a in m["tool_calls"].as_array().into_iter().flatten() {
                r.outils.push(Appel { nom: a["function"]["name"].as_str().unwrap_or("").into(), arguments: a["function"]["arguments"].clone() });
            }
            if v["done"] == true {
                fini = true;
                r.jetons_lus = v["prompt_eval_count"].as_u64().unwrap_or(0);
                r.jetons_ecrits = v["eval_count"].as_u64().unwrap_or(0);
                let ns = v["eval_duration"].as_u64().unwrap_or(0);
                if ns > 0 { r.vitesse = r.jetons_ecrits as f64 / (ns as f64 / 1e9); }
            }
        }).await?;
        if fini { Ok(r) } else { Err(Panne::de("L'IA locale s'est arrêtée au milieu de sa réponse.")) }
    }

    /// Lit une réponse faite d'un objet JSON par ligne.
    async fn lignes(&self, chemin: &str, corps: Value, jeton: &Jeton, mut ligne: impl FnMut(&Value)) -> Result<(), Panne> {
        let r = ou_stop(jeton, self.http.post(format!("{}{chemin}", self.adresse)).json(&corps).send()).await?.map_err(Self::absent)?;
        let statut = r.status();
        let mut flux = r.bytes_stream();
        let mut reste: Vec<u8> = Vec::new();
        // Un modèle qui se charge peut rester muet longtemps ; au-delà de 5 minutes, c'est une panne.
        while let Some(m) = ou_stop(jeton, tokio::time::timeout(Duration::from_secs(300), flux.next())).await?.map_err(|_| Panne::de("L'IA locale ne répond plus."))? {
            reste.extend_from_slice(&m.map_err(|_| Panne::de("L'IA locale a coupé la réponse."))?);
            while let Some(i) = reste.iter().position(|o| *o == b'\n') {
                let l: Vec<u8> = reste.drain(..=i).collect();
                traiter(&l, &mut ligne)?;
            }
            if reste.len() > 8_000_000 { return Err(Panne::de("Réponse illisible de l'IA locale.")); }
        }
        traiter(&reste, &mut ligne)?;
        if statut.is_success() { Ok(()) } else { Err(Panne::de(format!("L'IA locale a répondu par une erreur ({}).", statut.as_u16()))) }
    }
}

fn traiter(l: &[u8], ligne: &mut impl FnMut(&Value)) -> Result<(), Panne> {
    if l.iter().all(u8::is_ascii_whitespace) { return Ok(()); }
    let Ok(v) = serde_json::from_slice::<Value>(l) else { return Ok(()) };
    if let Some(e) = v["error"].as_str() {
        return Err(Panne::de(if e.contains("not found") { "Ce modèle n'est pas installé.".to_string() }
            else if e.contains("memory") { "Pas assez de mémoire pour ce modèle.".to_string() }
            else { format!("L'IA locale signale : {}", e.chars().take(160).collect::<String>()) }));
    }
    ligne(&v);
    Ok(())
}
