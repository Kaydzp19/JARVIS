//! Motra, par son serveur MCP officiel (https://mcp.motra.com/mcp), en LECTURE SEULE.
//!
//! Motra propose aussi des outils qui écrivent (créer ou changer un programme) : ici, un seul outil peut être appelé,
//! celui qui liste les séances, et seulement si Motra ne le déclare pas comme un outil qui écrit.
//! Les réponses sont des données. Les jetons sont dans le Gestionnaire d'identification Windows.

use crate::sport::{Exercice, Seance, Serie};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use chrono::{DateTime, Duration, Local, NaiveDate, NaiveDateTime, TimeZone};
use coeur::Panne;
use mains::Jeton;
use reqwest::{redirect, Client, StatusCode, Url};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

pub const BASE: &str = "https://mcp.motra.com";
const MAX: usize = 20 << 20;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Jetons { pub acces: String, pub renouveler: String }

pub struct Motra { http: Client, base: String }

/// Une connexion commencée : l'adresse à ouvrir dans le navigateur, et l'oreille qui attend la réponse sur ce PC.
pub struct Connexion { pub adresse: String, pub client: String, retour: String, verifieur: String, etat: String, oreille: TcpListener }

fn hasard() -> String { URL_SAFE_NO_PAD.encode([uuid::Uuid::new_v4().into_bytes(), uuid::Uuid::new_v4().into_bytes()].concat()) }
fn absent<E>(_: E) -> Panne { Panne::de("Motra ne répond pas.") }

impl Motra {
    pub fn officiel() -> Self { Self::a_l_adresse(BASE) }
    pub fn a_l_adresse(base: &str) -> Self {
        // Aucune redirection : un jeton ne part jamais ailleurs que chez Motra.
        Motra { http: Client::builder().redirect(redirect::Policy::none()).timeout(std::time::Duration::from_secs(60)).build().expect("client HTTP"), base: base.into() }
    }

    pub async fn commencer(&self) -> Result<Connexion, Panne> {
        let oreille = TcpListener::bind("127.0.0.1:0").await.map_err(|_| Panne::de("Impossible d'attendre la réponse de Motra sur ce PC."))?;
        let retour = format!("http://127.0.0.1:{}/retour", oreille.local_addr().map_err(absent)?.port());
        let v: Value = self.http.post(format!("{}/oauth/register", self.base)).json(&json!({ "client_name": "JARVIS", "redirect_uris": [retour], "grant_types": ["authorization_code", "refresh_token"], "response_types": ["code"], "token_endpoint_auth_method": "none" }))
            .send().await.map_err(absent)?.json().await.map_err(absent)?;
        let client = v["client_id"].as_str().ok_or(Panne::de("Motra a refusé la connexion d'une nouvelle application."))?.to_string();
        let (verifieur, etat) = (hasard(), hasard());
        let defi = URL_SAFE_NO_PAD.encode(Sha256::digest(verifieur.as_bytes()));
        let adresse = Url::parse_with_params(&format!("{}/oauth/authorize", self.base), [("response_type", "code"), ("client_id", &client), ("redirect_uri", &retour), ("scope", "mcp:tools"), ("state", &etat),
            ("code_challenge", &defi), ("code_challenge_method", "S256"), ("resource", &format!("{}/mcp", self.base))]).map_err(absent)?.to_string();
        Ok(Connexion { adresse, client, retour, verifieur, etat, oreille })
    }

    /// Attend que Kayd se connecte dans son navigateur : 5 minutes au plus, STOP arrête.
    pub async fn finir(&self, c: Connexion, j: &Jeton) -> Result<Jetons, Panne> {
        let fin = tokio::time::Instant::now() + std::time::Duration::from_secs(300);
        let code = loop {
            if !j.vivant() { return Err(Panne::de(coeur::ARRETE)); }
            if tokio::time::Instant::now() > fin { return Err(Panne::de("Pas de réponse de Motra en 5 minutes : recommence.")); }
            let Ok(Ok((mut s, _))) = tokio::time::timeout(std::time::Duration::from_millis(200), c.oreille.accept()).await else { continue };
            let (mut b, mut n) = ([0u8; 8192], 0);
            while n < b.len() && !b[..n].windows(4).any(|w| w == b"\r\n\r\n") {
                match tokio::time::timeout(std::time::Duration::from_secs(3), s.read(&mut b[n..])).await { Ok(Ok(k)) if k > 0 => n += k, _ => break }
            }
            let tete = String::from_utf8_lossy(&b[..n]).into_owned();
            let u = tete.strip_prefix("GET ").and_then(|t| t.split(' ').next()).and_then(|p| Url::parse(&format!("http://127.0.0.1{p}")).ok());
            let lu = |k: &str| u.as_ref().filter(|u| u.path() == "/retour").and_then(|u| u.query_pairs().find(|(a, _)| a == k).map(|(_, v)| v.into_owned()));
            // Une page qui devinerait ce port n'a pas le bon « state » : elle est ignorée.
            let bon = lu("state").is_some_and(|x| x == c.etat);
            let texte = if !bon { "Rien ici." } else if lu("code").is_some() { "C'est bon. Tu peux fermer cette page et revenir dans JARVIS." } else { "Connexion refusée. Tu peux fermer cette page." };
            let _ = s.write_all(format!("HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{texte}", texte.len()).as_bytes()).await;
            let _ = s.shutdown().await;
            if bon { break lu("code").ok_or(Panne::de("Connexion à Motra refusée."))?; }
        };
        self.jetons(&[("grant_type", "authorization_code"), ("code", &code), ("redirect_uri", &c.retour), ("client_id", &c.client), ("code_verifier", &c.verifieur), ("resource", &format!("{}/mcp", self.base))], "").await
    }
    pub async fn renouveler(&self, client: &str, renouveler: &str) -> Result<Jetons, Panne> {
        self.jetons(&[("grant_type", "refresh_token"), ("refresh_token", renouveler), ("client_id", client)], renouveler).await
    }
    async fn jetons(&self, f: &[(&str, &str)], ancien: &str) -> Result<Jetons, Panne> {
        let corps = Url::parse_with_params("http://x/", f).map_err(absent)?.query().unwrap_or("").to_string();
        let r = self.http.post(format!("{}/oauth/token", self.base)).header("content-type", "application/x-www-form-urlencoded").body(corps).send().await.map_err(absent)?;
        if r.status().is_client_error() { return Err(Panne::de("Motra demande de te reconnecter.")); }
        let v: Value = r.json().await.map_err(absent)?;
        Ok(Jetons { acces: v["access_token"].as_str().ok_or(Panne::de("Motra n'a pas donné d'accès."))?.into(), renouveler: v["refresh_token"].as_str().unwrap_or(ancien).into() })
    }

    /// Les séances depuis ce jour. `Ok(None)` : l'accès a expiré, il faut le renouveler.
    pub async fn seances(&self, acces: &str, depuis: NaiveDate, livres: bool, jeton: &Jeton) -> Result<Option<Vec<Seance>>, Panne> {
        let mut session = None;
        let Some(_) = self.appel(acces, &mut session, "initialize", json!({ "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": { "name": "JARVIS", "version": env!("CARGO_PKG_VERSION") } })).await? else { return Ok(None) };
        self.appel(acces, &mut session, "notifications/initialized", Value::Null).await?;
        let Some(l) = self.appel(acces, &mut session, "tools/list", json!({})).await? else { return Ok(None) };
        let outil = l["tools"].as_array().into_iter().flatten().find(|o| lecture_des_seances(o)).ok_or(Panne::de("Motra ne propose plus de lire les séances."))?;
        if !jeton.vivant() { return Err(Panne::de(coeur::ARRETE)); }
        let a = arguments(&outil["inputSchema"], depuis, Local::now().date_naive());
        let Some(r) = self.appel(acces, &mut session, "tools/call", json!({ "name": outil["name"], "arguments": a })).await? else { return Ok(None) };
        if r["isError"] == true { return Err(Panne::de("Motra n'a pas pu donner les séances.")); }
        let mut v = vec![r["structuredContent"].clone()];
        v.extend(r["content"].as_array().into_iter().flatten().filter_map(|c| serde_json::from_str(c["text"].as_str()?).ok()));
        let s: Vec<Seance> = v.iter().map(|v| lire_seances(v, livres)).find(|l| !l.is_empty()).unwrap_or_default();
        // Une réponse pleine que ce code ne comprend pas doit se voir, pas passer pour « aucune séance ».
        let texte: usize = r["content"].as_array().into_iter().flatten().filter_map(|c| c["text"].as_str()).map(str::len).sum();
        if s.is_empty() && texte > 400 { return Err(Panne::de("Motra a répondu dans une forme que JARVIS ne connaît pas encore.")); }
        Ok(Some(s.into_iter().filter(|s| s.jour() >= depuis).collect()))
    }

    async fn appel(&self, acces: &str, session: &mut Option<String>, methode: &str, params: Value) -> Result<Option<Value>, Panne> {
        let avis = methode.starts_with("notifications/");
        let mut corps = json!({ "jsonrpc": "2.0", "method": methode });
        if !params.is_null() { corps["params"] = params; }
        if !avis { corps["id"] = json!(1); }
        let mut q = self.http.post(format!("{}/mcp", self.base)).bearer_auth(acces).header("accept", "application/json, text/event-stream").header("mcp-protocol-version", "2025-06-18").json(&corps);
        if let Some(s) = &session { q = q.header("mcp-session-id", s); }
        let mut r = q.send().await.map_err(absent)?;
        if r.status() == StatusCode::UNAUTHORIZED { return Ok(None); }
        if !r.status().is_success() { return Err(Panne::de(format!("Motra a refusé la demande ({}).", r.status().as_u16()))); }
        if let Some(s) = r.headers().get("mcp-session-id").and_then(|s| s.to_str().ok()) { *session = Some(s.into()); }
        if avis { return Ok(Some(Value::Null)); }
        let flux = r.headers().get("content-type").and_then(|t| t.to_str().ok()).is_some_and(|t| t.starts_with("text/event-stream"));
        let mut b = Vec::new();
        while let Some(m) = r.chunk().await.map_err(absent)? {
            b.extend_from_slice(&m);
            if b.len() > MAX { return Err(Panne::de("Réponse de Motra trop longue.")); }
            // Le serveur peut garder le flux ouvert : on s'arrête à notre réponse.
            if flux && m.contains(&b'\n') { if let Some(v) = reponse(&String::from_utf8_lossy(&b)) { return resultat(v); } }
        }
        let t = String::from_utf8_lossy(&b);
        resultat(if flux { reponse(&t) } else { serde_json::from_str(&t).ok() }.ok_or(Panne::de("Réponse de Motra illisible."))?)
    }
}
fn resultat(v: Value) -> Result<Option<Value>, Panne> { if v["result"].is_null() { Err(Panne::de("Motra a refusé la demande.")) } else { Ok(Some(v["result"].clone())) } }
/// Le message qui répond à notre demande, dans un flux d'événements.
fn reponse(t: &str) -> Option<Value> {
    t.replace("\r\n", "\n").split("\n\n").filter_map(|e| serde_json::from_str::<Value>(&e.lines().filter_map(|l| l.strip_prefix("data:")).map(|l| l.strip_prefix(' ').unwrap_or(l)).collect::<Vec<_>>().join("\n")).ok()).find(|v| v["id"] == 1)
}

/// Le seul outil permis : lister les séances. Tout ce qui pourrait écrire est refusé.
fn lecture_des_seances(o: &Value) -> bool {
    let n = o["name"].as_str().unwrap_or("").to_lowercase();
    let ecrit = ["create", "update", "delete", "remove", "add", "save", "edit", "set_", "log_", "write", "template"].iter().any(|m| n.contains(m));
    !ecrit && n.contains("workout") && ["query", "list", "get", "search"].iter().any(|m| n.contains(m)) && o["annotations"]["readOnlyHint"] != false && o["annotations"]["destructiveHint"] != true
}
/// Remplit les dates d'après la fiche de l'outil ; rien d'autre n'est envoyé à Motra.
fn arguments(fiche: &Value, de: NaiveDate, a: NaiveDate) -> Value {
    let mut r = serde_json::Map::new();
    for (k, v) in fiche["properties"].as_object().into_iter().flatten() {
        let n = k.to_lowercase();
        let heure = v["format"] == "date-time";
        let jour = |j: NaiveDate, fin: bool| json!(if heure { format!("{j}T{}Z", if fin { "23:59:59" } else { "00:00:00" }) } else { j.to_string() });
        let date = n.contains("date") || n.contains("time") || ["from", "to", "since", "until", "start", "end", "after", "before"].contains(&n.as_str());
        if date && ["start", "from", "since", "after", "min"].iter().any(|m| n.contains(m)) { r.insert(k.clone(), jour(de, false)); }
        else if date && ["end", "to", "until", "before", "max"].iter().any(|m| n.starts_with(m) || n.ends_with(m)) { r.insert(k.clone(), jour(a + Duration::days(1), true)); }
        else if n == "limit" { r.insert(k.clone(), json!(v["maximum"].as_u64().unwrap_or(100).min(100))); }
    }
    Value::Object(r)
}

fn champ<'a>(v: &'a Value, noms: &[&str]) -> Option<&'a Value> {
    let o = v.as_object()?;
    noms.iter().find_map(|n| o.iter().find(|(k, x)| k.to_lowercase().replace('_', "") == *n && !x.is_null()).map(|x| x.1))
}
fn nombre(v: &Value) -> Option<f64> { v.as_f64().or_else(|| v.as_str()?.trim().parse().ok()).or_else(|| nombre(champ(v, &["value", "amount"])?)).filter(|x| x.is_finite() && *x >= 0.0) }
fn quand(v: &Value) -> Option<DateTime<Local>> {
    if let Some(n) = v.as_i64() { return DateTime::from_timestamp(if n > 100_000_000_000 { n / 1000 } else { n }, 0).map(|d| d.with_timezone(&Local)); }
    let t = v.as_str()?;
    DateTime::parse_from_rfc3339(t).ok().map(|d| d.with_timezone(&Local))
        .or_else(|| ["%Y-%m-%dT%H:%M:%S%.f", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"].iter().find_map(|f| NaiveDateTime::parse_from_str(t, f).ok()).or_else(|| NaiveDate::parse_from_str(t, "%Y-%m-%d").ok()?.and_hms_opt(12, 0, 0)).and_then(|d| Local.from_local_datetime(&d).earliest()))
}
const LISTES: &[&str] = &["exercises", "exerciselogs", "workoutexercises", "movements"];
/// La forme exacte des réponses de Motra n'est pas publiée : on reconnaît une séance à sa date et à ce qu'elle contient.
pub fn lire_seances(v: &Value, livres: bool) -> Vec<Seance> {
    match v {
        Value::Array(l) => l.iter().flat_map(|x| lire_seances(x, livres)).collect(),
        Value::Object(o) => match une(v, livres) { Some(s) => vec![s], None => o.values().flat_map(|x| lire_seances(x, livres)).collect() },
        _ => vec![],
    }
}
fn une(v: &Value, livres: bool) -> Option<Seance> {
    let debut = quand(champ(v, &["startedat", "starttime", "startdate", "start", "performedat", "completedat", "date", "createdat"])?)?;
    let duree = champ(v, &["durationminutes", "durationmin", "minutes"]).and_then(nombre).or_else(|| champ(v, &["durationseconds", "durationsec", "seconds", "durationms", "duration"]).and_then(nombre).map(|d| if champ(v, &["durationms"]).is_some() { d / 60_000.0 } else { d / 60.0 }))
        .or_else(|| Some((quand(champ(v, &["endedat", "endtime", "enddate", "end", "finishedat"])?)? - debut).num_seconds() as f64 / 60.0));
    let liste = champ(v, LISTES).and_then(Value::as_array);
    if duree.is_none() && liste.is_none() { return None; }
    let unite = |x: &Value| champ(x, &["weightunit", "unit", "units"]).and_then(Value::as_str).map(|u| u.to_lowercase().starts_with("lb") || u.to_lowercase().starts_with("pound"));
    let globale = unite(v).unwrap_or(livres);
    let exercices = liste.into_iter().flatten().filter_map(|e| {
        let n = champ(e, &["name", "exercisename", "title"]).or_else(|| champ(champ(e, &["exercise"])?, &["name", "title"])).or_else(|| champ(e, &["exercise"]))?.as_str()?;
        let de_l_exercice = unite(e).unwrap_or(globale);
        let series = champ(e, &["sets", "setlogs"]).and_then(Value::as_array).into_iter().flatten().filter_map(|s| {
            let reps = nombre(champ(s, &["reps", "repetitions", "repcount"])?)?;
            let (kg, lb) = (champ(s, &["weightkg", "kg"]).and_then(nombre), champ(s, &["weightlb", "weightlbs", "lbs"]).and_then(nombre));
            let kg = kg.or(lb.map(|x| x * 0.453_592_37)).or_else(|| { let w = champ(s, &["weight", "load"])?; Some(nombre(w)? * if unite(w).or(unite(s)).unwrap_or(de_l_exercice) { 0.453_592_37 } else { 1.0 }) }).unwrap_or(0.0);
            Some(Serie { reps, kg: (kg * 10.0).round() / 10.0 })
        }).collect();
        Some(Exercice { nom: n.chars().take(80).collect(), series })
    }).collect();
    let nom = champ(v, &["name", "title", "workoutname", "type"]).and_then(Value::as_str).unwrap_or("Séance").chars().take(80).collect();
    let id = champ(v, &["id", "workoutid", "uuid"]).map(|i| i.as_str().map(String::from).unwrap_or_else(|| i.to_string())).unwrap_or_else(|| debut.timestamp().to_string());
    let volume_dit = champ(v, &["totalvolumekg", "volumekg"]).and_then(nombre).or_else(|| champ(v, &["totalvolume", "volume"]).and_then(nombre).map(|x| if globale { x * 0.453_592_37 } else { x }));
    Some(Seance { id: format!("motra-{id}"), debut, nom, minutes: duree.unwrap_or(0.0).round(), exercices, source: "motra".into(), volume_dit })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};
    #[test]
    fn un_seul_outil_et_il_lit() {
        for n in ["create_template", "update_template", "log_workout", "add_workout", "delete_workouts", "exercise_history"] { assert!(!lecture_des_seances(&json!({ "name": n })), "{n}"); }
        assert!(lecture_des_seances(&json!({ "name": "query_workouts", "annotations": { "readOnlyHint": true } })));
        assert!(!lecture_des_seances(&json!({ "name": "query_workouts", "annotations": { "readOnlyHint": false } })), "déclaré comme écrivant : refusé");
    }
    #[test]
    fn arguments_d_apres_la_fiche() {
        let d = |t: &str| NaiveDate::parse_from_str(t, "%Y-%m-%d").unwrap();
        let a = arguments(&json!({ "properties": { "startDate": { "type": "string" }, "endDate": { "format": "date-time" }, "sortBy": {}, "limit": { "maximum": 50 }, "notes": {} } }), d("2026-03-01"), d("2026-03-08"));
        assert_eq!(a, json!({ "startDate": "2026-03-01", "endDate": "2026-03-09T23:59:59Z", "limit": 50 }));
    }
    #[test]
    fn plusieurs_formes() {
        let l = lire_seances(&json!({ "workouts": [{ "id": 7, "name": "Push", "started_at": "2026-03-02T18:00:00Z", "duration_seconds": 3600, "weight_unit": "lbs", "exercises": [{ "exercise": { "name": "Bench" }, "sets": [{ "reps": 8, "weight": 100 }] }] }] }), false);
        assert_eq!((l.len(), l[0].minutes, l[0].exercices[0].series[0].kg, l[0].id.as_str()), (1, 60.0, 45.4, "motra-7"));
        assert!(lire_seances(&json!({ "templates": [{ "name": "x", "created_at": "2026-03-02" }] }), false).is_empty(), "un programme n'est pas une séance");
    }

    /// Un faux Motra sur ce PC : inscription, accord, jeton, puis les séances par flux d'événements.
    async fn faux() -> (String, Arc<Mutex<Vec<String>>>) {
        let o = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", o.local_addr().unwrap());
        let vu = Arc::new(Mutex::new(vec![]));
        let v = vu.clone();
        tokio::spawn(async move { loop {
            let (mut s, _) = o.accept().await.unwrap();
            let mut b = vec![0; 65536];
            let mut n = 0;
            loop {
                n += s.read(&mut b[n..]).await.unwrap();
                let t = String::from_utf8_lossy(&b[..n]).to_lowercase();
                let Some(i) = t.find("\r\n\r\n") else { continue };
                let l: usize = t.split("content-length: ").nth(1).and_then(|x| x.split("\r\n").next()?.parse().ok()).unwrap_or(0);
                if n >= i + 4 + l { break; }
            }
            let t = String::from_utf8_lossy(&b[..n]).into_owned();
            v.lock().unwrap().push(t.clone());
            let sse = |r: Value| ("text/event-stream", format!("event: message\ndata: {}\n\n", json!({ "jsonrpc": "2.0", "id": 1, "result": r })));
            let (code, (genre, corps)) = if t.contains("/oauth/register") { (200, ("application/json", json!({ "client_id": "c1" }).to_string())) }
                else if t.contains("/oauth/token") { (200, ("application/json", json!({ "access_token": if t.contains("refresh_token=r1") { "a2" } else { "a1" }, "refresh_token": "r1" }).to_string())) }
                else if !t.to_lowercase().contains("bearer a2") { (401, ("application/json", "{}".into())) }
                else if t.contains("tools/list") { (200, sse(json!({ "tools": [{ "name": "create_template" }, { "name": "query_workouts", "inputSchema": { "properties": { "start_date": {} } } }] }))) }
                else if t.contains("tools/call") { (200, sse(json!({ "content": [{ "type": "text", "text": json!([{ "id": "w", "name": "Jambes", "date": Local::now().date_naive().to_string(), "minutes": 45 }]).to_string() }] }))) }
                else { (200, sse(json!({}))) };
            s.write_all(format!("HTTP/1.1 {code} X\r\nContent-Type: {genre}\r\nMcp-Session-Id: s1\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{corps}", corps.len()).as_bytes()).await.unwrap();
        } });
        (base, vu)
    }
    #[tokio::test]
    async fn du_navigateur_aux_seances() {
        let (base, vu) = faux().await;
        let m = Motra::a_l_adresse(&base);
        let j = mains::Arret::default().jeton();
        let c = m.commencer().await.unwrap();
        let u = Url::parse(&c.adresse).unwrap();
        let p: std::collections::HashMap<String, String> = u.query_pairs().into_owned().collect();
        assert_eq!((p["code_challenge_method"].as_str(), p["scope"].as_str()), ("S256", "mcp:tools"));
        let navigateur = tokio::spawn(async move {
            // D'abord une page qui essaie de se faire passer pour Motra : ignorée.
            assert!(reqwest::get(format!("{}?code=pirate&state=faux", p["redirect_uri"])).await.unwrap().text().await.unwrap().contains("Rien ici"));
            assert!(reqwest::get(format!("{}?code=bon&state={}", p["redirect_uri"], p["state"])).await.unwrap().text().await.unwrap().contains("C'est bon"));
        });
        let k = m.finir(c, &j).await.unwrap();
        navigateur.await.unwrap();
        assert!(vu.lock().unwrap().iter().any(|t| t.contains("code=bon")) && !vu.lock().unwrap().iter().any(|t| t.contains("pirate")));
        let hier = Local::now().date_naive() - Duration::days(1);
        assert!(m.seances(&k.acces, hier, false, &j).await.unwrap().is_none(), "accès expiré : à renouveler");
        let k = m.renouveler("c1", &k.renouveler).await.unwrap();
        let l = m.seances(&k.acces, hier, false, &j).await.unwrap().unwrap();
        assert_eq!((l.len(), l[0].nom.as_str()), (1, "Jambes"));
        assert!(!vu.lock().unwrap().iter().any(|t| t.contains("tools/call") && t.contains("create")));
    }
}
