//! La clé xAI, PAYANTE : la seule IA de JARVIS qui coûte de l'argent à l'usage. Éteinte au départ, voulue par Kayd, avec un plafond.
//!
//! - avant chaque appel, son prix le plus haut est réservé sur le disque ; réservé + dépensé ne dépasse jamais le plafond ;
//! - après, la réserve est remplacée par le prix donné par xAI ; s'il ne le donne pas, la réserve reste comptée ;
//! - un appel à la fois ; seul un clic de Kayd change le plafond ou la bascule ;
//! - seul un lien public part. La clé reste dans le coffre de Windows et voyage dans un en-tête.
//!
//! D'après docs.grok.com (décembre 2026) : `POST /v1/responses`, outil `x_search`, prix dans `usage.cost_in_usd_ticks` (1 $ = 10 milliards).

use super::gemini::{client, texte};
use super::*;
use chrono::{DateTime, Local};
use serde_json::{json, Value};
use std::time::Instant;

pub const CLE_XAI: &str = "xai";
const SERVEUR: &str = "https://api.grok.com";
pub const MODELE: &str = "grok-4.7";
const TICKS: f64 = 1e10;
/// Le prix le plus haut attendu d'un post : 150 000 jetons lus à 2 $ le million, 4 000 écrits à 6 $, 30 posts à 0,005 $, et une marge.
const HAUT: f64 = 0.60;
const TOURS: u32 = 3;
const SORTIE: u32 = 4000;
const REPONSE: Duration = Duration::from_secs(400);
pub const PLAFOND: f64 = 5.0;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Compte {
    pub actif: bool,
    /// En dollars, par mois.
    pub plafond: f64,
    /// « 2026-12 »
    mois: String,
    depense: u64,
    /// Un appel parti dont le prix n'est pas encore connu.
    reserve: u64,
    /// L'appel le plus cher vu : la réserve ne descend jamais dessous.
    plus_cher: u64,
    appels: Vec<Appel>,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Appel { pub t: DateTime<Local>, pub cout: f64, /** Prix donné par xAI, ou notre estimation haute. */ pub exact: bool }
impl Default for Compte { fn default() -> Self { Compte { actif: false, plafond: PLAFOND, mois: String::new(), depense: 0, reserve: 0, plus_cher: 0, appels: vec![] } } }

fn dollars(t: u64) -> f64 { t as f64 / TICKS }
fn fichier(m: &Mains) -> PathBuf { m.dossiers().racine.join("xai.json") }
fn ce_mois() -> String { Local::now().format("%Y-%m").to_string() }
static UN: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
static ECRITURE: std::sync::Mutex<()> = std::sync::Mutex::new(());

impl Compte {
    /// Illisible : éteint et plafond atteint, jamais « rien dépensé ».
    pub fn lire(m: &Mains) -> Self {
        let f = fichier(m);
        let mut c = match mains::lire_json::<Compte>(&f) { Some(c) => c, None if f.exists() => Compte { plafond: 0.0, ..Default::default() }, None => Compte::default() };
        if !c.plafond.is_finite() || c.plafond < 0.0 { c.plafond = 0.0; }
        // Une réserve restée là : JARVIS s'est arrêté en plein appel. Elle est comptée.
        // L'heure reculée ne rouvre pas un mois : seul un mois plus récent repart à zéro.
        if ce_mois() > c.mois { (c.mois, c.depense, c.reserve) = (ce_mois(), 0, 0); }
        c
    }
    fn changer<T>(m: &Mains, f: impl FnOnce(&mut Compte) -> Result<T, Panne>) -> Result<T, Panne> {
        let _g = ECRITURE.lock().unwrap_or_else(|p| p.into_inner());
        let mut c = Self::lire(m);
        let r = f(&mut c)?;
        mains::ecrire_json(&fichier(m), &c).map_err(|e| Panne(e.0))?;
        Ok(r)
    }
    pub fn depense(&self) -> f64 { dollars(self.depense + self.reserve) }
    fn marge(&self) -> u64 { ((HAUT * TICKS) as u64).max(self.plus_cher + self.plus_cher / 5) }
    /// Le prix le plus haut d'un appel, montré avant de lancer.
    pub fn au_plus(&self) -> f64 { dollars(self.marge()) }
    pub fn reste(&self) -> f64 { (self.plafond - self.depense()).max(0.0) }
    /// Reste-t-il de quoi faire un appel, au prix le plus haut ?
    pub fn possible(&self) -> bool { self.actif && self.depense() + self.au_plus() <= self.plafond }
    pub fn vue(m: &Mains) -> Value {
        let c = Self::lire(m);
        json!({ "cle": m.secret_lire(CLE_XAI).is_some(), "actif": c.actif, "plafond": c.plafond, "depense": c.depense(), "au_plus": c.au_plus(), "possible": c.possible(), "appels": c.appels.iter().rev().take(20).collect::<Vec<_>>() })
    }
}

/// Un clic de Kayd : la bascule, ou le plafond.
pub fn regler(m: &Mains, actif: Option<bool>, plafond: Option<f64>) -> Result<(), Panne> {
    if let Some(p) = plafond { if !p.is_finite() || !(0.0..=200.0).contains(&p) { return Err(Panne::de("Le plafond va de 0 à 200 dollars par mois.")); } }
    if actif == Some(true) && m.secret_lire(CLE_XAI).is_none() { return Err(Panne::de("Colle d'abord ta clé.")); }
    Compte::changer(m, |c| { if let Some(a) = actif { c.actif = a; } if let Some(p) = plafond { c.plafond = p; } Ok(()) })
}
/// La clé est essayée sur la liste des modèles, qui ne coûte rien. Refusée : elle n'est pas gardée.
pub async fn cle(m: &Mains, cle: &str) -> Result<(), Panne> { cle_chez(SERVEUR, m, cle).await }
async fn cle_chez(serveur: &str, m: &Mains, cle: &str) -> Result<(), Panne> {
    let cle = cle.trim();
    if !(20..=300).contains(&cle.len()) || !cle.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c)) { return Err(Panne::de("Cette clé n'a pas la bonne forme. Copie-la en entier.")); }
    essayer(serveur, cle).await?;
    m.secret_garder(CLE_XAI, cle).map_err(|r| Panne(r.0))
}
pub async fn tester(m: &Mains) -> Result<String, Panne> {
    essayer(SERVEUR, &m.secret_lire(CLE_XAI).ok_or(Panne::de("Colle d'abord ta clé."))?).await.map(|_| "xAI accepte ta clé. Cet essai n'a rien coûté.".into())
}
async fn essayer(serveur: &str, cle: &str) -> Result<(), Panne> {
    let r = client()?.get(format!("{serveur}/v1/models")).bearer_auth(cle).timeout(Duration::from_secs(20)).send().await.map_err(|_| Panne::de("xAI est injoignable : vérifie ta connexion à Internet."))?;
    match r.status().as_u16() { 200 => Ok(()), c => Err(erreur(c)) }
}
/// La clé et la bascule partent ; ce qui a été dépensé reste compté.
pub fn quitter(m: &Mains) -> Result<(), Panne> { m.secret_oublier(CLE_XAI).map_err(|r| Panne(r.0))?; Compte::changer(m, |c| { c.actif = false; Ok(()) }) }

fn erreur(code: u16) -> Panne {
    Panne::de(match code { 400 | 401 | 403 => "xAI refuse cette clé ou cette demande.", 402 => "Ton compte xAI n'a plus de crédit.", 404 => "Ce modèle Grok n'existe pas, ou plus.", 429 => "xAI demande d'attendre. Réessaie plus tard.", 500..=599 => "xAI est surchargé pour l'instant.", _ => "xAI n'a pas pu répondre." })
}

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Lu { pub v: Value, pub cout: f64, pub exact: bool, pub ms: u64 }
/// Un post public : son lien, son compte, son jour.
pub(crate) struct PostX<'a> { pub compte: &'a str, pub id: &'a str, pub jour: chrono::NaiveDate }

pub(crate) async fn analyser(m: &Mains, p: &PostX<'_>, consigne: &str, forme: &Value, jeton: &Jeton) -> (Result<Lu, Panne>, f64) { analyser_chez(SERVEUR, m, p, consigne, forme, jeton).await }
/// Rend aussi ce que l'essai a coûté, même raté.
pub(crate) async fn analyser_chez(serveur: &str, m: &Mains, p: &PostX<'_>, consigne: &str, forme: &Value, jeton: &Jeton) -> (Result<Lu, Panne>, f64) {
    // Un appel à la fois : le suivant attend, puis relit la dépense.
    let _un = UN.lock().await;
    let reserve = Compte::changer(m, |c| {
        if !c.actif { return Err(Panne::de("La clé xAI est éteinte.")); }
        if !c.possible() { return Err(Panne(format!("Plafond du mois : {} dépensés sur {}. Il ne reste pas de quoi faire un appel de plus.", prix(c.depense()), prix(c.plafond)))); }
        c.reserve += c.marge();
        Ok(c.marge())
    });
    let reserve = match reserve { Ok(r) => r, Err(p) => return (Err(p), 0.0) };
    let debut = Instant::now();
    let (r, cout) = appeler(serveur, m, p, consigne, forme, jeton).await;
    let ms = debut.elapsed().as_millis() as u64;
    let (exact, vrai) = (cout.is_some(), cout.unwrap_or(reserve));
    let ecrit = Compte::changer(m, |c| {
        c.reserve = c.reserve.saturating_sub(reserve);
        c.depense += vrai;
        if exact { c.plus_cher = c.plus_cher.max(vrai); }
        if vrai > 0 { c.appels.push(Appel { t: Local::now(), cout: dollars(vrai), exact }); let trop = c.appels.len().saturating_sub(300); c.appels.drain(..trop); }
        Ok(())
    });
    m.journal.ecrire(mains::Evenement::Ia { modele: MODELE.into(), raison: format!("clé payante, {} dollar", format!("{:.4}", dollars(vrai)).replace('.', ",")), reussi: r.is_ok(), ms, jetons_lus: 0, jetons_ecrits: 0 });
    (ecrit.and(r).map(|v| Lu { v, cout: dollars(vrai), exact, ms }), dollars(vrai))
}
pub fn prix(d: f64) -> String { format!("{d:.2} $").replace('.', ",") }

/// La réponse, et son prix : `Some(0)` quand rien n'a pu être facturé, `None` quand on ne sait pas.
async fn appeler(serveur: &str, m: &Mains, p: &PostX<'_>, consigne: &str, forme: &Value, jeton: &Jeton) -> (Result<Value, Panne>, Option<u64>) {
    let Some(cle) = m.secret_lire(CLE_XAI) else { return (Err(Panne::de("Colle d'abord ta clé xAI.")), Some(0)) };
    let c = match client() { Ok(c) => c, Err(p) => return (Err(p), Some(0)) };
    let autour = |j: i64| (p.jour + chrono::Duration::days(j)).format("%Y-%m-%d").to_string();
    let corps = json!({ "model": MODELE, "input": [{ "role": "user", "content": format!("https://x.com/{}/status/{}\n\n{consigne}", p.compte, p.id) }], "store": false, "max_turns": TOURS, "max_output_tokens": SORTIE,
        "tools": [{ "type": "x_search", "allowed_x_handles": [p.compte], "from_date": autour(-1), "to_date": autour(2), "enable_image_understanding": true, "enable_video_understanding": true }],
        "text": { "format": { "type": "json_schema", "name": "fiche", "schema": forme } } });
    let envoi = c.post(format!("{serveur}/v1/responses")).bearer_auth(cle).json(&corps).send();
    let r = match ou_stop(jeton, tokio::time::timeout(REPONSE, envoi)).await {
        Err(p) => return (Err(p), None),
        Ok(Err(_)) => return (Err(Panne::de("xAI ne répond pas.")), None),
        Ok(Ok(Err(e))) => return (Err(Panne::de("xAI est injoignable : vérifie ta connexion à Internet.")), e.is_connect().then_some(0)),
        Ok(Ok(Ok(r))) => r,
    };
    let code = r.status().as_u16();
    let t = match ou_stop(jeton, texte_long(r)).await { Ok(t) => t, Err(p) => return (Err(p), None) };
    let v: Value = serde_json::from_str(&t).unwrap_or_default();
    let cout = v["usage"]["cost_in_usd_ticks"].as_u64();
    // Clé refusée, plus de crédit, trop de demandes : rien n'a été calculé.
    if code != 200 { return (Err(erreur(code)), cout.or([401, 402, 404, 429].contains(&code).then_some(0))); }
    let ecrit: String = v["output"].as_array().into_iter().flatten().filter(|x| x["type"] == "message").flat_map(|x| x["content"].as_array().into_iter().flatten()).filter_map(|x| x["text"].as_str()).collect();
    let ecrit = ecrit.trim().trim_start_matches("```json").trim_matches('`').trim();
    (serde_json::from_str(ecrit).map_err(|_| Panne::de("Grok a mal répondu.")), cout)
}
async fn texte_long(r: reqwest::Response) -> String {
    use futures_util::StreamExt;
    if r.status().as_u16() != 200 { return texte(r).await; }
    let (mut s, mut t) = (r.bytes_stream(), Vec::new());
    while let Ok(Some(Ok(b))) = tokio::time::timeout(REPONSE, s.next()).await { t.extend_from_slice(&b); if t.len() > 8 << 20 { break; } }
    String::from_utf8_lossy(&t).into_owned()
}

#[cfg(test)]
pub(crate) mod tests {
    use super::super::gemini_media::tests::serveur;
    use super::*;
    pub fn dit(v: Value, ticks: Option<u64>) -> String { let mut r = json!({ "output": [{ "type": "x_search_call" }, { "type": "message", "content": [{ "type": "output_text", "text": v.to_string() }] }], "usage": {} }); if let Some(t) = ticks { r["usage"]["cost_in_usd_ticks"] = json!(t); } r.to_string() }
    fn banc() -> (tempfile::TempDir, Mains) { let d = tempfile::tempdir().unwrap(); let m = Mains::ouvrir(mains::Dossiers { racine: d.path().into() }); (d, m) }
    fn post() -> PostX<'static> { PostX { compte: "lea", id: "12", jour: chrono::NaiveDate::from_ymd_opt(2026, 12, 20).unwrap() } }
    async fn demander(a: &str, m: &Mains) -> (Result<Lu, Panne>, f64) { analyser_chez(a, m, &post(), "Décris.", &json!({ "type": "object" }), &m.arret.jeton()).await }

    #[tokio::test]
    async fn compte_chaque_appel_et_s_arrete_au_plafond() {
        let (_d, m) = banc();
        let (a, vues) = serveur(|q, _, _| if q == "GET /v1/models" { (200, String::new(), "{}".into()) } else { (200, String::new(), dit(json!({ "titre": "Une serre" }), Some(4_000_000_000))) });
        assert!(demander(&a, &m).await.0.is_err(), "éteinte au départ");
        assert!(regler(&m, Some(true), None).is_err(), "pas de clé");
        cle_chez(&a, &m, "xai-0123456789-0123456789").await.unwrap();
        assert!(!Compte::lire(&m).actif && Compte::lire(&m).plafond == 5.0);
        regler(&m, Some(true), Some(1.0)).unwrap();
        let (r, c) = demander(&a, &m).await;
        let r = r.unwrap();
        assert_eq!((r.v["titre"].as_str(), r.cout, r.exact, c), (Some("Une serre"), 0.4, true, 0.4));
        // 0,40 + 0,60 au plus haut = 1,00 : encore permis. Ensuite 0,80 + 0,60 : non.
        assert!(demander(&a, &m).await.0.is_ok());
        let n = vues.lock().unwrap().len();
        assert!(demander(&a, &m).await.0.unwrap_err().0.contains("Plafond") && vues.lock().unwrap().len() == n, "rien n'est parti");
        assert_eq!((Compte::lire(&m).depense(), Compte::lire(&m).appels.len()), (0.8, 2));
        let v = vues.lock().unwrap();
        let q: Value = serde_json::from_str(&v[1].2).unwrap();
        assert_eq!((&q["tools"][0]["allowed_x_handles"], &q["tools"][0]["from_date"], &q["tools"][0]["to_date"], q["max_output_tokens"].as_u64(), &q["store"]), (&json!(["lea"]), &json!("2026-12-19"), &json!("2026-12-22"), Some(4000), &json!(false)));
        assert!(v[1].1.to_lowercase().contains("authorization: bearer xai-") && !v[1].2.contains("xai-"));
        for x in ["signet", "enregistr", "kayd", "jarvis"] { assert!(!v[1].2.to_lowercase().contains(x)); }
        drop(v);
        // Un autre mois : le compteur repart, pas les réglages.
        let mut f: Value = mains::lire_json(&fichier(&m)).unwrap(); f["mois"] = json!("2020-01"); mains::ecrire_json(&fichier(&m), &f).unwrap();
        assert!(Compte::lire(&m).depense() == 0.0 && Compte::lire(&m).possible());
        // Un fichier abîmé ne remet pas le compteur à zéro.
        std::fs::write(fichier(&m), "{").unwrap();
        assert!(!Compte::lire(&m).possible());
    }
    #[tokio::test]
    async fn prix_inconnu_compte_au_plus_haut() {
        for (code, corps, cout) in [(200, dit(json!({}), None), 0.6), (500, "panne".to_string(), 0.6), (401, "{}".into(), 0.0), (200, dit(json!({}), Some(20_000_000_000)), 2.0)] {
            let (_d, m) = banc();
            m.secret_garder(CLE_XAI, "xai-0123456789-0123456789").unwrap();
            regler(&m, Some(true), None).unwrap();
            let (a, _) = serveur(move |_, _, _| (code, String::new(), corps.clone()));
            assert_eq!(demander(&a, &m).await.1, cout);
            assert_eq!(Compte::lire(&m).depense(), cout);
            if cout == 2.0 { assert_eq!(Compte::lire(&m).au_plus(), 2.4, "un appel plus cher que prévu relève la réserve"); }
        }
        // STOP, ou une coupure pendant l'appel : la réserve reste sur le disque.
        let (_d, m) = banc();
        m.secret_garder(CLE_XAI, "xai-0123456789-0123456789").unwrap();
        regler(&m, Some(true), None).unwrap();
        Compte::changer(&m, |c| { c.reserve += c.marge(); Ok(()) }).unwrap();
        assert_eq!(Compte::lire(&m).depense(), 0.6);
        assert!(regler(&m, None, Some(f64::NAN)).is_err() && regler(&m, None, Some(500.0)).is_err());
        quitter(&m).unwrap();
        assert!(!Compte::lire(&m).actif && Compte::lire(&m).depense() == 0.6 && m.secret_lire(CLE_XAI).is_none());
    }
}
