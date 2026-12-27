//! Gemini, avec la clé gratuite de Google AI Studio. Sur l'offre gratuite, Google peut relire et réutiliser ce qu'on
//! lui envoie : seules les questions d'intérêt général partent ([`public`]).
//!
//! Interface `generateContent` : rien n'est gardé comme conversation chez Google, aucun outil n'est annoncé. La clé
//! voyage dans un en-tête, jamais dans l'adresse. Jamais de deuxième essai tout seul.

use super::*;
use crate::sensible::{niveau, simplifier, Niveau};
use futures_util::StreamExt;
use serde_json::{json, Value};

pub(super) const SERVEUR: &str = "https://generativelanguage.googleapis.com";
const CONSIGNE: &str = "Réponds en français, simplement et exactement. Si tu n'es pas sûr, dis-le.";

pub(super) fn client() -> Result<reqwest::Client, Panne> {
    reqwest::Client::builder().redirect(reqwest::redirect::Policy::none()).connect_timeout(Duration::from_secs(15)).build().map_err(|_| Panne::de("Connexion impossible à préparer."))
}
pub(super) fn injoignable(_: reqwest::Error) -> Panne { Panne::de("Gemini est injoignable : vérifie ta connexion à Internet.") }

/// Un modèle qui écrit du texte et que Google offre gratuitement (page des tarifs, décembre 2026).
pub(super) fn gratuit(n: &str) -> bool {
    (n.starts_with("gemini-") || n.starts_with("gemma-")) && !["carbon", "neon", "-pro", "image", "banana", "omni", "tts", "audio", "live", "transcribe", "translate", "embedding", "robotics", "computer", "decision"].iter().any(|m| n.contains(m))
}

pub(super) async fn demander(serveur: &str, cle: &str, modele: &str, effort: Effort, question: &str, jeton: &Jeton, morceau: &mut (dyn FnMut(&str) + Send)) -> Result<Reponse, Panne> {
    public(question).map_err(Panne)?;
    let modele = if modele == DEFAUT { "gemini-flash-latest" } else { modele };
    if !gratuit(modele) { return Err(Panne::de("Ce modèle Gemini n'est pas gratuit : je ne l'utilise pas.")); }
    let mut corps = json!({ "systemInstruction": { "parts": [{ "text": CONSIGNE }] }, "contents": [{ "role": "user", "parts": [{ "text": question }] }] });
    // Ce réglage n'existe que depuis Gemini 3 ; « LOW » et « HIGH » sont acceptés par tous ceux-là.
    let regle = modele.starts_with("gemini-") && !["gemini-1", "gemini-2"].iter().any(|v| modele.starts_with(v));
    if let (true, Some(n)) = (regle, match effort { Effort::Rapide => Some("LOW"), Effort::Normal => None, Effort::Approfondi | Effort::Maximum => Some("HIGH") }) {
        corps["generationConfig"] = json!({ "thinkingConfig": { "thinkingLevel": n } });
    }
    let envoi = client()?.post(format!("{serveur}/v1beta/models/{modele}:streamGenerateContent?alt=sse")).header("x-goog-api-key", cle).json(&corps).send();
    let r = ou_stop(jeton, tokio::time::timeout(SILENCE, envoi)).await?.map_err(|_| Panne::de("Gemini ne répond pas."))?.map_err(injoignable)?;
    let code = r.status().as_u16();
    if code != 200 { return Err(erreur(code, &texte(r).await)); }
    let (mut flux, mut tampon, mut lu, mut rep, mut fin) = (r.bytes_stream(), Vec::new(), 0usize, Reponse::default(), String::new());
    loop {
        let bout = ou_stop(jeton, tokio::time::timeout(SILENCE, flux.next())).await?.map_err(|_| Panne::de("Gemini ne répond plus."))?;
        let termine = bout.is_none();
        match bout { Some(b) => { let b = b.map_err(|_| Panne::de("La réponse de Gemini s'est coupée."))?; lu += b.len(); tampon.extend_from_slice(&b); } None => tampon.push(b'\n') }
        if lu > 32 << 20 { return Err(Panne::de("La réponse de Gemini est beaucoup trop longue.")); }
        while let Some(i) = tampon.iter().position(|c| *c == b'\n') {
            let l: Vec<u8> = tampon.drain(..=i).collect();
            let l = String::from_utf8_lossy(&l);
            let Some(v) = l.trim().strip_prefix("data:").and_then(|d| serde_json::from_str::<Value>(d.trim()).ok()) else { continue };
            if v["error"].is_object() { return Err(erreur(v["error"]["code"].as_u64().unwrap_or(500) as u16, &v.to_string())); }
            if v["promptFeedback"]["blockReason"].is_string() { return Err(Panne::de("Gemini refuse cette question.")); }
            for p in v["candidates"][0]["content"]["parts"].as_array().into_iter().flatten() {
                if p.as_object().is_some_and(|o| o.keys().any(|k| !["text", "thought", "thoughtSignature"].contains(&k.as_str()))) { return Err(a_agi("Gemini")); }
                if p["thought"] == true { continue; }
                let t = p["text"].as_str().unwrap_or("");
                if !t.is_empty() { rep.texte.push_str(t); morceau(t); }
            }
            if let Some(f) = v["candidates"][0]["finishReason"].as_str() { fin = f.into(); }
            let n = |c: &str| v["usageMetadata"][c].as_u64().unwrap_or(0);
            if v["usageMetadata"].is_object() { (rep.jetons_lus, rep.jetons_ecrits) = (n("promptTokenCount"), n("candidatesTokenCount") + n("thoughtsTokenCount")); }
        }
        if termine { break; }
    }
    match fin.as_str() {
        "STOP" | "MAX_TOKENS" if !rep.texte.trim().is_empty() => Ok(rep),
        "" => Err(Panne::de("La réponse de Gemini s'est coupée.")),
        "STOP" | "MAX_TOKENS" => Err(Panne::de("Gemini n'a rien répondu.")),
        _ => Err(Panne::de("Gemini refuse de répondre à cette question.")),
    }
}

/// Le début d'une réponse d'erreur.
pub(super) async fn texte(r: reqwest::Response) -> String {
    let mut s = r.bytes_stream();
    let mut t = Vec::new();
    while let Ok(Some(Ok(b))) = tokio::time::timeout(Duration::from_secs(10), s.next()).await { t.extend_from_slice(&b); if t.len() > 100_000 { break; } }
    String::from_utf8_lossy(&t).into_owned()
}

pub(super) fn erreur(code: u16, t: &str) -> Panne {
    let b = t.to_lowercase();
    Panne::de(match code {
        400 if b.contains("api key") || b.contains("api_key") => "Google refuse cette clé : vérifie-la, ou crées-en une autre dans Google AI Studio.",
        400 if b.contains("location") => "Gemini gratuit n'est pas proposé dans ton pays.",
        401 | 403 => "Google refuse cette clé : vérifie-la, ou crées-en une autre dans Google AI Studio.",
        402 => "Ce modèle Gemini est payant : je ne l'utilise pas.",
        // Une limite à zéro : ce modèle n'est pas dans l'offre gratuite.
        429 if b.contains("limit: 0") => "Ce modèle Gemini n'est pas gratuit avec ta clé : choisis-en un autre.",
        429 => "Ta part gratuite de Gemini est finie pour l'instant. Réessaie plus tard.",
        404 => "Ce modèle Gemini n'existe pas, ou plus.",
        300..=399 => "Gemini a répondu d'une façon inattendue.",
        500..=599 => "Gemini est surchargé pour l'instant. Réessaie plus tard.",
        _ => "Gemini n'a pas pu répondre.",
    })
}

/// Les modèles que cette clé peut utiliser, gratuits, et qui savent écrire du texte.
pub(super) async fn modeles(serveur: &str, cle: &str) -> Result<Vec<String>, Panne> {
    let (c, mut l, mut page) = (client()?, Vec::new(), String::new());
    for _ in 0..10 {
        let mut u = reqwest::Url::parse(&format!("{serveur}/v1beta/models?pageSize=200")).map_err(|_| Panne::de("Adresse illisible."))?;
        if !page.is_empty() { u.query_pairs_mut().append_pair("pageToken", &page); }
        let r = c.get(u).header("x-goog-api-key", cle).timeout(Duration::from_secs(20)).send().await.map_err(injoignable)?;
        let code = r.status().as_u16();
        if code != 200 { return Err(erreur(code, &texte(r).await)); }
        if r.content_length().is_some_and(|n| n > 8 << 20) { return Err(Panne::de("La liste des modèles est illisible.")); }
        let v: Value = r.json().await.map_err(|_| Panne::de("La liste des modèles est illisible."))?;
        l.extend(v["models"].as_array().into_iter().flatten().filter(|m| m["supportedGenerationMethods"].as_array().is_some_and(|x| x.iter().any(|x| x == "generateContent")))
            .filter_map(|m| m["name"].as_str()?.strip_prefix("models/")).filter(|n| nom_de_modele(n) && gratuit(n)).map(str::to_string));
        page = v["nextPageToken"].as_str().unwrap_or("").into();
        if page.is_empty() { break; }
    }
    l.dedup();
    Ok(l)
}

// ---------- Ce qui peut être public ----------

/// Des mots qui parlent de celui qui écrit, ou de ses proches. Français, puis les bases de quelques langues voisines.
const PERSONNELS: &[&str] = &["je", "j", "me", "m", "moi", "mon", "ma", "mes", "mien", "mienne", "miens", "miennes", "nous", "notre", "nos", "notres", "on",
    "papa", "maman", "papi", "mamie", "copain", "copine", "copains", "copines", "tonton", "tata", "chez-moi", "perso", "personnel", "personnelle", "personnellement", "prive", "privee", "confidentiel", "confidentielle",
    "i", "im", "ive", "my", "mine", "myself", "we", "our", "ours", "ourselves",
    "yo", "mis", "conmigo", "nosotros", "nuestro", "nuestra", "ich", "mich", "mir", "mein", "meine", "meinen", "meinem", "meiner", "wir", "unser", "unsere", "io", "mio", "mia", "miei", "noi", "eu", "meu", "minha"];
/// « Explique-moi… » ne dit rien de personne.
const DEMANDES: &[&str] = &["explique", "expliquez", "dis", "dites", "donne", "donnez", "montre", "montrez", "raconte", "racontez", "decris", "resume", "cite", "liste", "parle", "definis", "compare", "apprends", "traduis"];
const VOIES: &[&str] = &["rue", "avenue", "boulevard", "impasse", "allee", "chemin", "route", "quai", "bis", "ter"];

/// Ce texte peut-il être lu par n'importe qui ? Au moindre doute, non, avec une phrase pour Kayd.
/// Les mots privés déclarés par les projets sont vérifiés avant, par le routeur : ils ne sont pas connus ici.
pub fn public(texte: &str) -> Result<(), String> {
    let non = |t: &str| Err(format!("Gemini gratuit ne reçoit que du contenu public : {t}. Je garde ça sur ton PC."));
    if texte.trim().is_empty() { return non("il n'y a rien à envoyer"); }
    if texte.chars().count() > 4000 { return non("ce texte est long, il peut venir d'un de tes documents"); }
    if texte.chars().any(|c| (c.is_control() && !c.is_whitespace()) || matches!(c, '\u{ad}' | '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{206f}' | '\u{feff}')) { return non("il contient des caractères cachés"); }
    if niveau(texte, &[]) != Niveau::Libre { return non("cette question touche à la santé, à un secret ou à un sujet privé"); }
    let t = simplifier(texte);
    // Un alphabet que je ne sais pas lire : je ne peux pas juger.
    if t.split(|c: char| !c.is_alphabetic()).any(|m| m.chars().count() > 1 && m.chars().any(|c| !c.is_ascii())) { return non("il contient des mots que je ne sais pas vérifier"); }
    if t.contains('@') { return non("il contient une adresse ou un nom de compte"); }
    if ["c:\\", "\\\\", "/home/", "/users/", "appdata", "file:"].iter().any(|m| t.contains(m)) { return non("il parle d'un fichier de ton PC"); }
    if numero(&t) { return non("il contient un numéro qui ressemble à un téléphone ou à un compte"); }
    let mots: Vec<(usize, &str)> = decoupe(&t);
    for (i, &(debut, m)) in mots.iter().enumerate() {
        let avant = i.checked_sub(1).map(|j| mots[j].1).unwrap_or("");
        let trait_avant = t[..debut].ends_with('-');
        // « Explique-moi », « peut-on » : des tournures, pas quelqu'un.
        if (m == "moi" && trait_avant && DEMANDES.contains(&avant)) || (m == "on" && trait_avant) { continue; }
        // Seuls, « j » et « m » sont des lettres (5 m) ; devant une apostrophe, c'est quelqu'un.
        if (m == "j" || m == "m") && !t[debut + 1..].starts_with('\'') { continue; }
        if PERSONNELS.contains(&m) { return non("cette question parle de toi ou de tes proches"); }
        if VOIES.contains(&m) && avant.chars().all(|c| c.is_ascii_digit()) && !avant.is_empty() { return non("il contient une adresse"); }
    }
    Ok(())
}
fn decoupe(t: &str) -> Vec<(usize, &str)> {
    let (mut r, mut debut) = (Vec::new(), None);
    for (i, c) in t.char_indices().chain([(t.len(), ' ')]) {
        match (c.is_alphanumeric(), debut) { (true, None) => debut = Some(i), (false, Some(d)) => { r.push((d, &t[d..i])); debut = None; } _ => {} }
    }
    r
}
/// 8 chiffres ou plus, écrits d'un trait ou séparés par un espace, un point, un tiret ou des parenthèses.
fn numero(t: &str) -> bool {
    // « 1914-1918 » n'est pas un téléphone.
    let annees = |m: &str| m.trim_matches(|c: char| !c.is_ascii_digit()).split_once('-').is_some_and(|(a, b)| [a, b].iter().all(|x| x.len() == 4 && x.parse::<u32>().is_ok_and(|n| (1000..=2100).contains(&n))));
    let t = t.split(' ').map(|m| if annees(m) { "x" } else { m }).collect::<Vec<_>>().join(" ");
    let (mut n, mut vide) = (0, 0);
    for c in t.chars() {
        if c.is_ascii_digit() { n += 1; vide = 0; } else if " .-()+".contains(c) && vide < 2 { vide += 1; } else { n = 0; vide = 0; }
        if n >= 8 { return true; }
    }
    false
}
