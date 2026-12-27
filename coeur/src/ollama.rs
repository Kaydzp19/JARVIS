//! L'IA locale : Ollama, ou un autre serveur du même PC (127.0.0.1) qui parle comme OpenAI.
//!
//! Un modèle d'un autre serveur s'appelle « srv:<serveur>:<modèle> » ; tout le reste vient d'Ollama.

use crate::{ou_stop, Panne};
use futures_util::StreamExt;
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::time::{Duration, Instant};

#[derive(Clone)]
pub struct Ollama {
    adresse: String,
    http: reqwest::Client,
    partage: std::sync::Arc<std::sync::Mutex<Partage>>,
    table: std::sync::Arc<std::sync::Mutex<Table>>,
}
/// Ce que Kayd a choisi pour ses modèles.
#[derive(Default)]
struct Table { serveurs: HashMap<String, Serveur>, reglages: HashMap<String, Reglage> }
#[derive(Clone)]
pub struct Serveur { pub adresse: String, pub jeton: Option<String> }

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Reflexion { Non, Faible, Moyenne, Forte, /** Le modèle décide. */ #[default] Auto }
/// Les réglages d'un modèle. `contexte` : sa mémoire de conversation, en jetons.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Reglage { pub contexte: u32, pub reflexion: Reflexion, pub temperature: f32 }
impl Default for Reglage { fn default() -> Self { Reglage { contexte: 8192, reflexion: Reflexion::Auto, temperature: 0.3 } } }
impl Reglage {
    pub fn sain(self) -> Self { Reglage { contexte: self.contexte.clamp(2048, 131_072), temperature: if self.temperature.is_finite() { self.temperature.clamp(0.0, 1.5) } else { 0.3 }, ..self } }
}
/// Le soin demandé pour une réponse.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Effort { Rapide, #[default] Normal, Approfondi, Maximum }

/// Ce que le profil du PC laisse à l'IA.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub enum Partage {
    #[default]
    Tout,
    /// Profil Jeu : rien, la mémoire graphique est rendue.
    Pause,
    /// Profil Mixte : seulement une partie du modèle sur la carte, et une partie des cœurs.
    Part { couches: u32, fils: u32 },
}
pub const EN_PAUSE: &str = "L'IA est en pause : le profil Jeu est actif.";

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

/// Ollama sait aussi appeler des modèles qui tournent chez ollama.com, à travers la même adresse locale : pour JARVIS, ce n'est pas « sur ton PC ».
pub fn en_nuage(nom: &str) -> bool { nom.to_lowercase().split([':', '-', '/']).any(|m| m == "cloud") }
pub const NUAGE: &str = "Ce modèle tourne chez ollama.com, pas sur ton PC : JARVIS le refuse, car tes affaires privées partiraient en ligne.";
fn d_ailleurs(m: &Value) -> bool { ["remote_host", "remote_model"].iter().any(|c| m[c].as_str().is_some_and(|t| !t.is_empty())) || m["name"].as_str().is_some_and(en_nuage) }

impl Default for Ollama {
    fn default() -> Self {
        Self::a_l_adresse("http://127.0.0.1:11434")
    }
}

impl Ollama {
    /// `no_proxy` : une conversation locale ne doit jamais passer par un intermédiaire réseau.
    pub fn a_l_adresse(adresse: &str) -> Self {
        let http = reqwest::Client::builder().no_proxy().redirect(reqwest::redirect::Policy::none()).connect_timeout(Duration::from_secs(8)).build().expect("client HTTP local");
        Ollama { adresse: adresse.into(), http, partage: Default::default(), table: Default::default() }
    }
    fn absent(e: reqwest::Error) -> Panne {
        if e.is_timeout() && !e.is_connect() { return Panne::de("L'IA locale (Ollama) met trop de temps à répondre. Le PC est peut-être très occupé."); }
        Panne::de("L'IA locale (Ollama) ne répond pas. Elle est peut-être fermée ou pas installée.")
    }

    fn table(&self) -> std::sync::MutexGuard<'_, Table> { self.table.lock().unwrap_or_else(|p| p.into_inner()) }
    /// Les serveurs et réglages choisis par Kayd (voir `modeles`).
    pub fn accorder(&self, serveurs: HashMap<String, Serveur>, reglages: HashMap<String, Reglage>) { *self.table() = Table { serveurs, reglages }; }
    pub fn reglage(&self, modele: &str) -> Option<Reglage> { self.table().reglages.get(modele).copied() }
    fn serveur<'a>(&self, modele: &'a str) -> Result<Option<(Serveur, &'a str)>, Panne> {
        let Some((id, nom)) = modele.strip_prefix("srv:").and_then(|x| x.split_once(':')) else { return Ok(None) };
        self.table().serveurs.get(id).cloned().map(|s| Some((s, nom))).ok_or(Panne::de("Ce serveur n'est plus dans tes modèles."))
    }

    pub fn partage(&self) -> Partage { *self.partage.lock().unwrap_or_else(|p| p.into_inner()) }
    pub fn partager(&self, p: Partage) { *self.partage.lock().unwrap_or_else(|p| p.into_inner()) = p; }
    /// Rend tout de suite la mémoire graphique : chaque modèle chargé est retiré. Rend le nombre de modèles encore là.
    pub async fn decharger(&self) -> usize {
        let charges = || async {
            let v: Value = self.http.get(format!("{}/api/ps", self.adresse)).timeout(Duration::from_secs(5)).send().await.ok()?.json().await.ok()?;
            Some(v["models"].as_array()?.iter().filter_map(|m| m["name"].as_str().map(String::from)).collect::<Vec<_>>())
        };
        for m in charges().await.unwrap_or_default() {
            // Un modèle de vecteurs refuse « generate » : on essaie les deux.
            for c in ["/api/generate", "/api/embed"] { let _ = self.http.post(format!("{}{c}", self.adresse)).timeout(Duration::from_secs(20)).json(&json!({ "model": m, "keep_alive": 0 })).send().await; }
        }
        for _ in 0..20 {
            if charges().await.is_none_or(|l| l.is_empty()) { return 0; }
            tokio::time::sleep(Duration::from_millis(250)).await;
        }
        charges().await.map_or(0, |l| l.len())
    }
    /// Le nombre de couches d'un modèle : c'est l'unité dans laquelle Ollama le partage entre la carte et le processeur.
    pub async fn couches(&self, modele: &str) -> Option<u32> {
        let v: Value = self.http.post(format!("{}/api/show", self.adresse)).timeout(Duration::from_secs(10)).json(&json!({ "model": modele })).send().await.ok()?.json().await.ok()?;
        v["model_info"].as_object()?.iter().find(|(k, _)| k.ends_with(".block_count")).and_then(|(_, n)| n.as_u64()).map(|n| n as u32)
    }

    pub async fn version(&self) -> Option<String> {
        let r = self.http.get(format!("{}/api/version", self.adresse)).timeout(Duration::from_secs(8)).send().await.ok()?;
        r.json::<Value>().await.ok()?["version"].as_str().map(Into::into)
    }
    pub async fn modeles(&self) -> Result<Vec<Modele>, Panne> {
        let v: Value = self.http.get(format!("{}/api/tags", self.adresse)).timeout(Duration::from_secs(10)).send().await.map_err(Self::absent)?
            .json().await.map_err(Self::absent)?;
        let mut l: Vec<Modele> = v["models"].as_array().into_iter().flatten().filter(|m| !d_ailleurs(m))
            .filter_map(|m| Some(Modele { nom: m["name"].as_str()?.into(), octets: m["size"].as_u64().unwrap_or(0),
                vision: m["capabilities"].as_array().is_some_and(|c| c.iter().any(|x| x == "vision")) })).collect();
        l.sort_by(|a, b| a.nom.cmp(&b.nom));
        Ok(l)
    }

    /// Télécharge un modèle. `suivi` reçoit (octets reçus, total).
    pub async fn telecharger(&self, modele: &str, jeton: &Jeton, mut suivi: impl FnMut(u64, u64)) -> Result<(), Panne> {
        if en_nuage(modele) { return Err(Panne::de(NUAGE)); }
        let mut fini = false;
        self.lignes("/api/pull", json!({ "model": modele, "stream": true }), jeton, |v| {
            if let (Some(t), Some(c)) = (v["total"].as_u64(), v["completed"].as_u64()) { suivi(c, t); }
            fini |= v["status"] == "success";
        }).await?;
        if fini { Ok(()) } else { Err(Panne::de("Le téléchargement s'est arrêté avant la fin.")) }
    }

    /// Retire un modèle du disque : un geste de Kayd, jamais d'une IA.
    pub async fn effacer(&self, modele: &str) -> Result<(), Panne> {
        let r = self.http.delete(format!("{}/api/delete", self.adresse)).timeout(Duration::from_secs(60)).json(&json!({ "model": modele })).send().await.map_err(Self::absent)?;
        if r.status().is_success() || r.status().as_u16() == 404 { Ok(()) } else { Err(Panne::de("Ollama n'a pas pu effacer ce modèle.")) }
    }

    /// Transforme des textes en vecteurs (recherche par le sens).
    pub async fn vecteurs(&self, modele: &str, textes: &[String], jeton: &Jeton) -> Result<Vec<Vec<f32>>, Panne> {
        if en_nuage(modele) { return Err(Panne::de(NUAGE)); }
        if let Some((s, nom)) = self.serveur(modele)? { return self.vecteurs_ailleurs(&s, nom, textes, jeton).await; }
        let mut l: Vec<Vec<f32>> = Vec::new();
        self.lignes("/api/embed", json!({ "model": modele, "input": textes, "keep_alive": "15m" }), jeton, |v| {
            l = v["embeddings"].as_array().into_iter().flatten()
                .map(|x| x.as_array().into_iter().flatten().filter_map(|n| n.as_f64()).map(|n| n as f32).collect()).collect();
        }).await?;
        if l.len() == textes.len() && l.iter().all(|v| !v.is_empty()) { Ok(l) } else { Err(Panne::de("Le modèle de recherche a mal répondu.")) }
    }

    /// Une réponse, morceau par morceau.
    pub async fn discuter(&self, q: Question<'_>, jeton: &Jeton, morceau: impl FnMut(&str)) -> Result<Reponse, Panne> {
        self.discuter_avec(q, None, jeton, morceau).await
    }
    /// Pareil, avec les réglages du modèle et le soin demandé. Sans `effort` : une question interne, sans réflexion.
    pub async fn discuter_avec(&self, mut q: Question<'_>, effort: Option<Effort>, jeton: &Jeton, mut morceau: impl FnMut(&str)) -> Result<Reponse, Panne> {
        let r = self.reglage(q.modele).unwrap_or(Reglage { reflexion: Reflexion::Non, contexte: q.contexte, temperature: q.temperature });
        q.contexte = q.contexte.max(r.contexte);
        if effort.is_some() { (q.contexte, q.temperature) = (r.contexte, r.temperature); }
        let penser = match effort { None | Some(Effort::Rapide) => Reflexion::Non, Some(Effort::Normal) => r.reflexion, Some(Effort::Approfondi) => Reflexion::Moyenne, Some(Effort::Maximum) => Reflexion::Forte };
        // Un modèle qui ne sait pas réfléchir le dit : on lui repose la question sans ça, une seule fois.
        match self.une_reponse(&q, penser, jeton, &mut morceau).await {
            Err(p) if penser != Reflexion::Non && p.0 == SANS_REFLEXION => self.une_reponse(&q, Reflexion::Non, jeton, &mut morceau).await,
            r => r,
        }
    }
    async fn une_reponse(&self, q: &Question<'_>, penser: Reflexion, jeton: &Jeton, morceau: &mut impl FnMut(&str)) -> Result<Reponse, Panne> {
        if en_nuage(q.modele) { return Err(Panne::de(NUAGE)); }
        if let Some((s, nom)) = self.serveur(q.modele)? { return self.discuter_ailleurs(&s, nom, q, penser, jeton, morceau).await; }
        let mut corps = json!({
            "model": q.modele, "messages": q.messages, "stream": true, "keep_alive": "15m",
            "options": { "num_ctx": q.contexte, "temperature": q.temperature, "num_predict": if penser == Reflexion::Non { 2048 } else { 8192 } }
        });
        // Les niveaux n'existent que pour certains modèles ; les autres savent seulement oui ou non.
        let niveaux = q.modele.contains("gpt-oss");
        match penser { Reflexion::Auto => {} Reflexion::Non => corps["think"] = json!(false), _ if !niveaux => corps["think"] = json!(true), n => corps["think"] = json!(n.niveau()) }
        if let Partage::Part { couches, fils } = self.partage() { corps["options"]["num_gpu"] = json!(couches); corps["options"]["num_thread"] = json!(fils); }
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
    async fn lignes(&self, chemin: &str, corps: Value, jeton: &Jeton, ligne: impl FnMut(&Value)) -> Result<(), Panne> {
        if self.partage() == Partage::Pause && chemin != "/api/pull" { return Err(Panne::de(EN_PAUSE)); }
        self.flux(self.http.post(format!("{}{chemin}", self.adresse)).json(&corps), Self::absent, jeton, ligne).await
    }
    async fn flux(&self, demande: reqwest::RequestBuilder, absent: fn(reqwest::Error) -> Panne, jeton: &Jeton, mut ligne: impl FnMut(&Value)) -> Result<(), Panne> {
        let r = ou_stop(jeton, demande.send()).await?.map_err(absent)?;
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

const SANS_REFLEXION: &str = "Ce modèle ne sait pas réfléchir avant de répondre.";
impl Reflexion { fn niveau(self) -> &'static str { match self { Reflexion::Faible => "low", Reflexion::Forte => "high", _ => "medium" } } }

/// Les autres serveurs du PC (LM Studio, llama.cpp, vLLM…) : le format d'OpenAI, jamais ailleurs que sur ce PC.
impl Ollama {
    fn vers(&self, s: &Serveur, chemin: &str) -> String { format!("{}/v1/{chemin}", s.adresse) }
    fn avec_jeton(d: reqwest::RequestBuilder, s: &Serveur) -> reqwest::RequestBuilder { match &s.jeton { Some(j) => d.bearer_auth(j), None => d } }
    fn serveur_absent(_: reqwest::Error) -> Panne { Panne::de("Ce serveur local ne répond pas. Il est peut-être fermé.") }
    /// Les modèles que ce serveur annonce.
    pub async fn modeles_du_serveur(&self, s: &Serveur) -> Result<Vec<String>, Panne> {
        let r = Self::avec_jeton(self.http.get(self.vers(s, "models")), s).timeout(Duration::from_secs(4)).send().await.map_err(Self::serveur_absent)?;
        if !r.status().is_success() { return Err(Panne::de(format!("Ce serveur répond par une erreur ({}).", r.status().as_u16()))); }
        let v: Value = r.json().await.map_err(|_| Panne::de("Ce serveur ne parle pas le format attendu."))?;
        let mut l: Vec<String> = v["data"].as_array().ok_or(Panne::de("Ce serveur ne parle pas le format attendu."))?.iter().filter_map(|m| m["id"].as_str()).filter(|n| !n.is_empty() && n.chars().count() < 200 && !en_nuage(n)).map(Into::into).take(200).collect();
        l.sort();
        Ok(l)
    }
    async fn vecteurs_ailleurs(&self, s: &Serveur, nom: &str, textes: &[String], jeton: &Jeton) -> Result<Vec<Vec<f32>>, Panne> {
        if self.partage() == Partage::Pause { return Err(Panne::de(EN_PAUSE)); }
        let mut l: Vec<Vec<f32>> = Vec::new();
        self.flux(Self::avec_jeton(self.http.post(self.vers(s, "embeddings")).json(&json!({ "model": nom, "input": textes })), s), Self::serveur_absent, jeton, |v| {
            let mut x: Vec<&Value> = v["data"].as_array().into_iter().flatten().collect();
            x.sort_by_key(|d| d["index"].as_u64());
            l = x.iter().map(|d| d["embedding"].as_array().into_iter().flatten().filter_map(|n| n.as_f64()).map(|n| n as f32).collect()).collect();
        }).await?;
        if l.len() == textes.len() && l.iter().all(|v| !v.is_empty()) { Ok(l) } else { Err(Panne::de("Le modèle de recherche a mal répondu.")) }
    }
    async fn discuter_ailleurs(&self, s: &Serveur, nom: &str, q: &Question<'_>, penser: Reflexion, jeton: &Jeton, morceau: &mut impl FnMut(&str)) -> Result<Reponse, Panne> {
        if self.partage() == Partage::Pause { return Err(Panne::de(EN_PAUSE)); }
        let mut corps = json!({ "model": nom, "messages": au_format_ouvert(q.messages), "stream": true, "stream_options": { "include_usage": true }, "temperature": q.temperature, "max_tokens": if penser == Reflexion::Non { 2048 } else { 8192 } });
        if !matches!(penser, Reflexion::Auto | Reflexion::Non) { corps["reasoning_effort"] = json!(penser.niveau()); }
        if let Some(f) = q.format { corps["response_format"] = json!({ "type": "json_schema", "json_schema": { "name": "reponse", "strict": true, "schema": f } }); }
        if !q.outils.is_empty() { corps["tools"] = json!(q.outils); }
        let (debut, mut r, mut fini, mut appels) = (Instant::now(), Reponse::default(), false, Vec::<(String, String)>::new());
        self.flux(Self::avec_jeton(self.http.post(self.vers(s, "chat/completions")).json(&corps), s), Self::serveur_absent, jeton, |v| {
            if let Some(u) = v["usage"].as_object() { r.jetons_lus = u.get("prompt_tokens").and_then(Value::as_u64).unwrap_or(0); r.jetons_ecrits = u.get("completion_tokens").and_then(Value::as_u64).unwrap_or(0); }
            let c = &v["choices"][0];
            // Certains serveurs ignorent « stream » et répondent d'un bloc.
            let d = if c["delta"].is_object() { &c["delta"] } else { &c["message"] };
            if let Some(t) = d["content"].as_str().filter(|t| !t.is_empty()) {
                if r.texte.is_empty() { r.premier_mot_ms = debut.elapsed().as_millis() as u64; }
                r.texte.push_str(t);
                morceau(t);
            }
            for (n, a) in d["tool_calls"].as_array().into_iter().flatten().enumerate() {
                let i = a["index"].as_u64().unwrap_or(n as u64) as usize;
                if i >= 16 { continue; }
                if appels.len() <= i { appels.resize(i + 1, Default::default()); }
                appels[i].0.push_str(a["function"]["name"].as_str().unwrap_or(""));
                if appels[i].1.len() < 200_000 { appels[i].1.push_str(a["function"]["arguments"].as_str().unwrap_or("")); }
            }
            fini |= c["finish_reason"].is_string();
        }).await?;
        if !fini { return Err(Panne::de("Ce serveur local s'est arrêté au milieu de sa réponse.")); }
        r.outils = appels.into_iter().filter(|a| !a.0.is_empty()).map(|(nom, a)| Appel { nom, arguments: serde_json::from_str(&a).unwrap_or(Value::String(a)) }).collect();
        let s = (debut.elapsed().as_millis() as u64).saturating_sub(r.premier_mot_ms) as f64 / 1000.0;
        if r.jetons_ecrits == 0 { r.jetons_ecrits = r.texte.chars().count() as u64 / 4; }
        if s > 0.05 { r.vitesse = r.jetons_ecrits as f64 / s; }
        Ok(r)
    }
}
/// Les messages d'Ollama, au format d'OpenAI : appels numérotés, images en ligne.
fn au_format_ouvert(l: &[Value]) -> Vec<Value> {
    let (mut n, mut attendus) = (0, std::collections::VecDeque::new());
    l.iter().map(|m| {
        let mut m = m.clone();
        if let Some(a) = m["tool_calls"].as_array_mut() {
            for x in a { let id = format!("appel_{n}"); n += 1; attendus.push_back(id.clone()); let args = match &x["function"]["arguments"] { Value::String(t) => t.clone(), v => v.to_string() }; *x = json!({ "id": id, "type": "function", "function": { "name": x["function"]["name"], "arguments": args } }); }
        }
        if m["role"] == "tool" { m = json!({ "role": "tool", "tool_call_id": attendus.pop_front().unwrap_or_default(), "content": m["content"] }); }
        if let Some(i) = m["images"].as_array().cloned() {
            let mut c = vec![json!({ "type": "text", "text": m["content"] })];
            c.extend(i.iter().filter_map(Value::as_str).map(|b| json!({ "type": "image_url", "image_url": { "url": format!("data:{};base64,{b}", if b.starts_with("iVBOR") { "image/png" } else { "image/jpeg" }) } })));
            m = json!({ "role": m["role"], "content": c });
        }
        m
    }).collect()
}
/// L'adresse d'un serveur de ce PC, mise au propre. Toute autre machine est refusée : ce ne serait plus « local ».
pub fn adresse_locale(t: &str) -> Result<String, Panne> {
    let t = t.trim();
    let u = reqwest::Url::parse(&if t.contains("://") { t.to_string() } else { format!("http://{t}") }).map_err(|_| Panne::de("Adresse illisible. Exemple de forme : http://127.0.0.1:1234"))?;
    let ici = u.host_str().is_some_and(|h| h.eq_ignore_ascii_case("localhost") || h.trim_matches(['[', ']']).parse::<std::net::IpAddr>().is_ok_and(|a| a.is_loopback()));
    if !["http", "https"].contains(&u.scheme()) || !ici { return Err(Panne::de("Seulement un serveur de ce PC : son adresse commence par http://127.0.0.1 ou http://localhost.")); }
    if !u.username().is_empty() || u.password().is_some() || u.query().is_some() { return Err(Panne::de("Écris seulement l'adresse et le port.")); }
    let chemin = u.path().trim_end_matches('/').trim_end_matches("/v1").trim_end_matches('/');
    let hote = u.host_str().unwrap_or("127.0.0.1");
    Ok(format!("{}://{hote}{}{chemin}", u.scheme(), u.port().map_or(String::new(), |p| format!(":{p}"))))
}

fn traiter(l: &[u8], ligne: &mut impl FnMut(&Value)) -> Result<(), Panne> {
    // « data: {…} » : le format en flux d'OpenAI ; Ollama envoie l'objet seul.
    let l = l.strip_prefix(b"data:").unwrap_or(l);
    if l.iter().all(u8::is_ascii_whitespace) { return Ok(()); }
    let Ok(v) = serde_json::from_slice::<Value>(l) else { return Ok(()) };
    if let Some(e) = v["error"].as_str().or(v["error"]["message"].as_str()) {
        return Err(Panne::de(if e.contains("does not support thinking") || e.contains("think value") { SANS_REFLEXION.to_string() }
            else if e.contains("not found") { "Ce modèle n'est pas installé.".to_string() }
            else if e.contains("memory") { "Pas assez de mémoire pour ce modèle.".to_string() }
            else { format!("L'IA locale signale : {}", e.chars().take(160).collect::<String>()) }));
    }
    ligne(&v);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn un_modele_en_nuage_n_est_pas_local() {
        for n in ["gpt-oss:120b-cloud", "kimi-k2:cloud", "Auteur/x:7B-CLOUD"] { assert!(en_nuage(n), "{n}"); }
        for n in ["qwen3.5:4b", "cloudette:7b", "auteur/nuage:1b"] { assert!(!en_nuage(n), "{n}"); }
        assert!(d_ailleurs(&json!({ "name": "renomme:1b", "remote_host": "https://ollama.com:443" })) && !d_ailleurs(&json!({ "name": "a:1b", "size": 3 })));
    }
}
