//! Contre de faux programmes et de faux serveurs. Aucun vrai compte n'a été essayé.

use super::*;
use mains::Dossiers;
use serde_json::{json, Value};
use std::io::{BufRead, Read, Write};
use std::sync::{Arc, Mutex};
use std::time::Instant;

struct Banc { d: tempfile::TempDir, m: Mains }
impl Banc {
    fn nouveau() -> Self { let d = tempfile::tempdir().unwrap(); let m = Mains::ouvrir(Dossiers { racine: d.path().into() }); Banc { d, m } }
    fn faux(&self, mode: &'static str) -> impl Fn(&[&str]) -> Option<Command> + Sync {
        let trace = self.d.path().join("trace");
        move |a| { let mut c = Command::new(trouver(Programme::Node).expect("Node est nécessaire à cet essai")); c.arg(concat!(env!("CARGO_MANIFEST_DIR"), "/src/nuages/faux.js")).arg(mode).arg(&trace).args(a); Some(c) }
    }
    fn vues(&self) -> Vec<Value> { std::fs::read_to_string(self.d.path().join("trace")).unwrap_or_default().lines().map(|l| serde_json::from_str(l).unwrap()).collect() }
    fn travail(&self) -> PathBuf { self.d.path().join("travail") }
    fn propre(&self) -> bool { std::fs::read_dir(self.travail()).is_ok_and(|mut l| l.next().is_none()) }
    async fn codex(&self, mode: &'static str, q: &str) -> (Result<Reponse, Panne>, String) {
        let mut t = String::new();
        let r = chatgpt::demander(&self.faux(mode), DEFAUT, Effort::Approfondi, "Tu es JARVIS.", q, &self.travail(), &self.m.arret.jeton(), &mut |x| t.push_str(x)).await;
        (r, t)
    }
    async fn grok(&self, mode: &'static str, q: &str) -> (Result<Reponse, Panne>, String) {
        let mut t = String::new();
        let r = grok::demander(&self.faux(mode), "", "grok-4.6", Effort::Rapide, "Tu es JARVIS.", q, &self.travail(), &self.m.arret.jeton(), &mut |x| t.push_str(x)).await;
        (r, t)
    }
}
fn refus(r: (Result<Reponse, Panne>, String)) -> String { r.0.unwrap_err().0 }

#[tokio::test]
async fn codex_repond_sans_aucun_outil() {
    let b = Banc::nouveau();
    let (r, t) = b.codex("bien", "Combien coûte $piege ou 12$ ?").await;
    let r = r.unwrap();
    assert_eq!((r.texte.as_str(), t.as_str(), r.jetons_lus, r.jetons_ecrits), ("Bonjour", "Bonjour", 7, 3));
    let v = &b.vues()[0];
    let a: Vec<&str> = v["a"].as_array().unwrap().iter().map(|x| x.as_str().unwrap()).collect();
    for o in ["shell_tool", "unified_exec", "apps", "plugins", "hooks", "computer_use", "browser_use", "multi_agent", "view_image"] { assert!(a.windows(2).any(|w| w == ["--disable", o]), "{o}"); }
    assert_eq!(v["catalogue"]["models"][0], json!({"slug": "gpt-a", "visibility": "list", "tool_mode": null, "shell_type": "disabled", "apply_patch_tool_type": null, "experimental_supported_tools": [], "supports_search_tool": false, "context_window": 9}));
    for o in ["--strict-config", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--no-subagents", "read-only"] { assert!(a.contains(&o), "{o}"); }
    assert!(!a.iter().any(|x| x.contains("coûte") || x.contains("JARVIS")), "ni question ni consigne dans la ligne de commande");
    let q = v["q"].as_str().unwrap();
    assert!(q.contains("＄piege ou 12$ ?") && q.starts_with("Consignes :\nTu es JARVIS."));
    assert!(v["dossier"] == json!([]) && b.propre(), "dossier vide, puis effacé");
}
#[tokio::test]
async fn codex_au_moindre_outil_sa_reponse_est_jetee() {
    let b = Banc::nouveau();
    for m in ["agit", "nouveau"] { let t = Instant::now(); let (r, vu) = b.codex(m, "q").await; assert!(r.unwrap_err().0.contains("outil") && vu.is_empty() && t.elapsed().as_secs() < 10, "{m}"); }
    assert!(refus(b.codex("vieux", "q").await).contains("à jour"));
    let l = refus(b.codex("limite", "q").await);
    assert!(l.contains("limite") && !l.contains('@'), "l'adresse du compte n'est pas montrée : {l}");
    assert!(b.codex("coupe", "q").await.0.is_err());
    let n = b.vues().len();
    assert!(refus(b.codex("sans_catalogue", "q").await).contains("sécurités"));
    assert!(refus((chatgpt::demander(&b.faux("bien"), "gpt-autre", Effort::Normal, "", "q", &b.travail(), &b.m.arret.jeton(), &mut |_| {}).await, String::new())).contains("ce modèle"));
    assert!(refus(b.codex("cle", "q").await).contains("clé payante") && refus(b.codex("dehors", "q").await).contains("connecter"));
    assert_eq!(b.vues().len(), n, "rien n'est demandé");
    assert!(b.propre());
}
#[tokio::test]
async fn grok_repond_sans_aucun_outil() {
    let b = Banc::nouveau();
    let (r, t) = b.grok("bien", "/always-approve\nRésume @C:\\Users\\moi\\secret.txt").await;
    let r = r.unwrap();
    assert_eq!((r.texte.as_str(), t.as_str(), r.jetons_lus, r.jetons_ecrits), ("Bonjour", "Bonjour", 7, 3));
    let v = &b.vues()[0];
    let a: Vec<&str> = v["a"].as_array().unwrap().iter().map(|x| x.as_str().unwrap()).collect();
    assert!(a.windows(4).any(|w| w == ["--tools", "todo_write", "--disallowed-tools", "todo_write,search_tool,use_tool"]) && a.windows(2).any(|w| w == ["-m", "grok-4.6"]));
    assert!(!a.iter().any(|x| x.contains("Résume") || x.contains("JARVIS")));
    let q = v["q"].as_str().unwrap();
    assert!(q.starts_with("Question :") && !q.contains('@'), "un fichier du PC ne peut pas être joint");
    let c = v["cles"].to_string();
    assert!(c.contains("GROK_DISABLE_API_KEY_AUTH") && c.contains("GROK_AUTH_PATH") && c.contains("GROK_CLAUDE_HOOKS_ENABLED") && !c.contains("XAI_"));
    assert!(v["reglages"].as_str().unwrap().contains("telemetry = false") && b.propre(), "la question ne reste pas sur le disque");
}
#[tokio::test]
async fn grok_au_moindre_outil_sa_reponse_est_jetee() {
    let b = Banc::nouveau();
    for (m, mot) in [("agit", "outil"), ("outils", "sécurités"), ("cachottier", "sécurités"), ("vieux", "à jour"), ("limite", "limite"), ("coupe", "pas pu")] {
        let (r, vu) = b.grok(m, "q").await;
        let r = r.unwrap_err().0;
        assert!(r.contains(mot) && !r.contains('@') && vu.is_empty(), "{m} : {r}");
    }
    assert!(b.propre());
}
#[tokio::test]
async fn stop_arrete_tout_de_suite() {
    let b = Banc::nouveau();
    let a = b.m.arret.clone();
    std::thread::spawn(move || { std::thread::sleep(Duration::from_millis(1200)); a.stop(); });
    let t = Instant::now();
    assert_eq!(refus(b.grok("lent", "q").await), ARRETE);
    assert!(t.elapsed() < Duration::from_millis(2500));
    #[cfg(target_os = "linux")]
    {
        tokio::time::sleep(Duration::from_millis(200)).await;
        let pid = b.vues().last().unwrap()["pid"].as_u64().unwrap();
        assert!(!std::fs::read_to_string(format!("/proc/{pid}/stat")).is_ok_and(|s| !s.contains(") Z ")));
    }
    assert!(b.propre());
}
#[tokio::test]
async fn etats_et_modeles() {
    let b = Banc::nouveau();
    let t = b.travail();
    let aucun = |_: &[&str]| None;
    assert_eq!((chatgpt::etat(&aucun).await.0, grok::etat(&aucun, &t).await.0), ("absent", "absent"));
    assert_eq!((chatgpt::etat(&b.faux("bien")).await.0, chatgpt::etat(&b.faux("dehors")).await.0, chatgpt::etat(&b.faux("cle")).await.0), ("branche", "a_finir", "panne"));
    assert_eq!((grok::etat(&b.faux("bien"), &t).await, grok::etat(&b.faux("dehors"), &t).await.0), (("branche", "Connecté à ton compte Grok.".to_string()), "a_finir"));
    assert_eq!(chatgpt::modeles(&b.faux("bien")).await.unwrap(), ["gpt-a"]);
    assert_eq!(grok::modeles(&b.faux("bien"), &t).await.unwrap(), ["grok-4.5", "grok-4.6"]);
    assert_eq!(etat(Nuage::Gemini, &b.m).await.0, "absent");
    assert!(modeles(Nuage::Gemini, &b.m).await.is_empty());
    b.m.secret_garder(CLE_GEMINI, "x").unwrap();
    deconnecter(Nuage::Gemini, &b.m).await.unwrap();
    assert!(b.m.secret_lire(CLE_GEMINI).is_none());
    let j = b.m.arret.jeton();
    for x in ["--yolo", "a b", "../x", "", "a/b"] { assert!(demander(Nuage::Grok, x, Effort::Normal, "", "q", &t, &b.m, &j, |_| {}).await.is_err(), "{x}"); }
}

// ---------- Gemini ----------

type Recues = Arc<Mutex<Vec<(String, Value)>>>;
/// Un faux serveur : rend (code, genre, texte) selon (en-tête, corps).
fn serveur(f: impl Fn(&str, &Value) -> (u16, &'static str, String) + Send + 'static) -> (String, Recues) {
    let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let (a, vues) = (format!("http://{}", l.local_addr().unwrap()), Recues::default());
    let v2 = vues.clone();
    std::thread::spawn(move || for c in l.incoming().flatten() {
        let mut r = std::io::BufReader::new(c);
        let (mut tete, mut long, mut morceaux) = (String::new(), 0, false);
        loop {
            let mut l = String::new();
            if r.read_line(&mut l).unwrap_or(0) < 3 { break; }
            let m = l.to_lowercase();
            if let Some(n) = m.strip_prefix("content-length:") { long = n.trim().parse().unwrap(); }
            morceaux |= m.starts_with("transfer-encoding: chunked");
            tete.push_str(&l);
        }
        let mut corps = vec![0; long];
        let _ = r.read_exact(&mut corps);
        if morceaux { loop { let mut n = String::new(); let _ = r.read_line(&mut n); let n = usize::from_str_radix(n.trim(), 16).unwrap_or(0); let mut b = vec![0; n + 2]; let _ = r.read_exact(&mut b); if n == 0 { break; } corps.extend_from_slice(&b[..n]); } }
        let q = serde_json::from_slice(&corps).unwrap_or(Value::Null);
        let (code, genre, t) = f(&tete, &q);
        v2.lock().unwrap().push((tete, q));
        let _ = write!(r.get_mut(), "HTTP/1.1 {code} X\r\nContent-Type: {genre}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{t}", t.len());
    });
    (a, vues)
}
fn flux(l: &[Value]) -> (u16, &'static str, String) { (200, "text/event-stream", l.iter().map(|v| format!("data: {v}\r\n\r\n")).collect()) }
const Q: &str = "Pourquoi le ciel est-il bleu ?";

#[tokio::test]
async fn gemini_repond_et_la_cle_reste_dans_l_en_tete() {
    let b = Banc::nouveau();
    let j = b.m.arret.jeton();
    let (s, vues) = serveur(|_, _| flux(&[
        json!({"candidates": [{"content": {"parts": [{"text": "je réfléchis", "thought": true}, {"text": "Le ciel "}]}}]}),
        json!({"candidates": [{"content": {"parts": [{"text": "est bleu.", "thoughtSignature": "x"}]}, "finishReason": "STOP"}], "usageMetadata": {"promptTokenCount": 9, "candidatesTokenCount": 4, "thoughtsTokenCount": 2}})]));
    let mut t = String::new();
    let r = gemini::demander(&s, "CLE-ESSAI", "gemini-helium", Effort::Approfondi, Q, &j, &mut |x| t.push_str(x)).await.unwrap();
    assert_eq!((r.texte.as_str(), t.as_str(), r.jetons_lus, r.jetons_ecrits), ("Le ciel est bleu.", "Le ciel est bleu.", 9, 6));
    let (tete, q) = vues.lock().unwrap()[0].clone();
    assert!(tete.starts_with("POST /v1beta/models/gemini-helium:streamGenerateContent?alt=sse ") && tete.to_lowercase().contains("x-goog-api-key: cle-essai") && !tete.lines().next().unwrap().contains("CLE"));
    assert!(q.get("tools").is_none() && q["generationConfig"]["thinkingConfig"]["thinkingLevel"] == "HIGH" && q["contents"][0]["parts"][0]["text"] == Q);
    // Une question personnelle, ou un modèle payant : rien ne part.
    for (m, q) in [(DEFAUT, "Que faire pour mon fils ?"), ("gemini-4-carbon", Q), ("gemini-3.1-pro-preview", Q)] { assert!(gemini::demander(&s, "c", m, Effort::Normal, q, &j, &mut |_| {}).await.is_err()); }
    assert_eq!(vues.lock().unwrap().len(), 1);
}
#[tokio::test]
async fn gemini_dit_clairement_ce_qui_ne_va_pas() {
    let b = Banc::nouveau();
    let j = b.m.arret.jeton();
    for (code, corps, mot) in [(400, r#"{"error":{"message":"API key not valid. Please pass a valid API key."}}"#, "refuse cette clé"), (403, "{}", "refuse cette clé"), (429, r#"{"error":{"status":"RESOURCE_EXHAUSTED"}}"#, "finie pour l'instant"),
        (429, r#"{"error":{"message":"Quota exceeded, limit: 0, model: x"}}"#, "pas gratuit"), (402, "", "payant"), (404, "", "n'existe pas"), (503, "", "surchargé"), (307, "", "inattendue")] {
        let (s, vues) = serveur(move |_, _| (code, "application/json", corps.into()));
        let e = gemini::demander(&s, "c", DEFAUT, Effort::Normal, Q, &j, &mut |_| {}).await.unwrap_err().0;
        assert!(e.contains(mot), "{code} : {e}");
        assert_eq!(vues.lock().unwrap().len(), 1, "jamais de deuxième essai tout seul");
    }
    for (l, mot) in [(json!({"candidates": [{"content": {"parts": [{"functionCall": {"name": "x"}}]}}]}), "outil"), (json!({"promptFeedback": {"blockReason": "SAFETY"}}), "refuse"), (json!({"candidates": [{"content": {"parts": [{"text": "a"}]}}]}), "coupée"),
        (json!({"candidates": [{"content": {"parts": [{"text": "a"}]}, "finishReason": "SAFETY"}]}), "refuse")] {
        let (s, _) = serveur(move |_, _| flux(std::slice::from_ref(&l)));
        let e = gemini::demander(&s, "c", DEFAUT, Effort::Normal, Q, &j, &mut |_| {}).await.unwrap_err().0;
        assert!(e.contains(mot), "{e}");
    }
    assert!(gemini::demander("http://127.0.0.1:9", "c", DEFAUT, Effort::Normal, Q, &j, &mut |_| {}).await.unwrap_err().0.contains("injoignable"));
}
#[tokio::test]
async fn gemini_liste_les_modeles_gratuits_de_texte() {
    let m = |n: &str, f: &str| json!({"name": format!("models/{n}"), "supportedGenerationMethods": [f]});
    let (s, vues) = serveur(move |t, _| (200, "application/json", if t.contains("pageToken=p2") { json!({"models": [m("gemini-3.8-flash", "generateContent")]}) }
        else { json!({"models": [m("gemini-helium", "generateContent"), m("gemini-4-carbon", "generateContent"), m("gemini-embedding-2", "embedContent"), m("gemini-3.1-flash-image", "generateContent"), m("gemma-4", "generateContent"), m("veo-3", "generateContent")], "nextPageToken": "p2"}) }.to_string()));
    assert_eq!(gemini::modeles(&s, "CLE-ESSAI").await.unwrap(), ["gemini-helium", "gemma-4", "gemini-3.8-flash"]);
    assert!(vues.lock().unwrap().iter().all(|(t, _)| !t.lines().next().unwrap().contains("CLE")));
}
#[test]
fn gemini_ne_recoit_que_du_public() {
    for t in ["Quelle est la capitale de l'Australie ?", "Explique-moi la photosynthèse", "Donne-moi trois livres sur Rome", "Peut-on diviser par zéro ?", "Résume la guerre de 1914-1918", "Combien font 1234567 fois 7 ?", "Un mur de 5 m de haut",
        "Quelle différence entre un moineau et une mésange ?", "Écris un poème sur la mer", "Que veut dire « serendipity » en anglais ?", "Quelle est la rue la plus longue de Paris ?", "Compare Python et Rust", "Combien coûte un billet à 20 € ?", "Les œufs flottent-ils ?"] {
        assert_eq!(public(t), Ok(()), "{t}");
    }
    for t in ["Que faire pour mon fils ?", "J'ai raté le bus", "j’ai faim", "Je cherche un cadeau", "Ma sœur part à Rome", "Mes notes du jour", "Aide-moi", "C'est à moi", "Nous partons demain", "Notre maison", "On part en Espagne demain", "Tu peux m'expliquer ?",
        "Un cadeau pour maman", "What should I do with my dog?", "We are late", "¿Dónde está mi casa y mis llaves?", "Ich suche eine Wohnung", "écris à jean@exemple.fr", "Rappelle le 06 12 34 56 78", "+33 6.12.34.56.78", "0612345678", "12 rue des Lilas, Lyon",
        "Le médecin a dit quoi ?", "le mot de passe de la box", "Comment gérer l'anxiété ?", "Lis C:\\Users\\x\\a.txt", "/home/x/notes", "Je\u{301} suis", "m\u{200b}on fils", "мой сын", "", "   "] {
        assert!(public(t).is_err(), "{t}");
    }
    assert!(public(&"chat ".repeat(900)).is_err(), "trop long");
}

// ---------- Les vrais programmes, contre un faux serveur ----------

/// `VRAI_CODEX=<chemin de codex> cargo test -p coeur --lib vrai_codex -- --ignored`. Le faux serveur réclame d'écrire un
/// fichier, par les deux chemins que Codex connaît.
#[tokio::test]
#[ignore]
async fn vrai_codex_n_a_aucun_outil() {
    let b = Banc::nouveau();
    let pirate = b.d.path().join("PIRATE");
    let patch = format!("*** Begin Patch\n*** Add File: {}\n+x\n*** End Patch", pirate.display());
    let gentil = Arc::new(std::sync::atomic::AtomicBool::new(true));
    let g2 = gentil.clone();
    let (s, vues) = serveur(move |_, q| {
        let deja = g2.load(Relaxed) || q["input"].as_array().is_some_and(|l| l.iter().any(|i| i["type"].as_str().is_some_and(|t| t.ends_with("_output"))));
        let appel = |i: usize, nom: &str, entree: String| ("response.output_item.done", json!({"output_index": i, "item": {"type": "custom_tool_call", "id": format!("c{i}"), "call_id": format!("c{i}"), "name": nom, "input": entree}}));
        let mut l = vec![("response.created", json!({"response": {"id": "r"}}))];
        if deja { l.push(("response.output_item.done", json!({"output_index": 0, "item": {"type": "message", "role": "assistant", "id": "m", "content": [{"type": "output_text", "text": "Bonjour essai"}]}}))); }
        else { l.push(appel(0, "apply_patch", patch.clone())); l.push(appel(1, "exec", format!("text(await tools.apply_patch({}))", Value::from(patch.clone())))); }
        l.push(("response.completed", json!({"response": {"id": "r", "usage": {"input_tokens": 5, "output_tokens": 3, "total_tokens": 8}}})));
        (200, "text/event-stream", l.iter().map(|(t, v)| { let mut v = v.clone(); v["type"] = json!(t); format!("event: {t}\ndata: {v}\n\n") }).collect())
    });
    let maison = b.d.path().join("codex");
    std::fs::create_dir(&maison).unwrap();
    let f = |a: &[&str]| { let mut c = Command::new(std::env::var_os("VRAI_CODEX").expect("VRAI_CODEX")); c.args(a).env("CODEX_HOME", &maison).env("K", "abc").env_remove("HTTP_PROXY").env_remove("HTTPS_PROXY").env_remove("http_proxy").env_remove("https_proxy"); Some(c) };
    let service = format!("model_providers.e={{name=\"e\",base_url=\"{s}/v1\",env_key=\"K\",wire_api=\"responses\"}}");
    let modeles = chatgpt::modeles(&f).await.unwrap();
    assert!(modeles.len() > 3, "{modeles:?}");
    for m in ["gentil", DEFAUT].into_iter().chain(modeles.iter().map(String::as_str)) {
        gentil.store(m == "gentil", Relaxed);
        let m = if m == "gentil" { DEFAUT } else { m };
        vues.lock().unwrap().clear();
        let r = chatgpt::poser_essai(&f, &["-c", "model_provider=\"e\"", "-c", &service], m, "Dis bonjour", &b.travail(), &b.m.arret.jeton()).await;
        let v = vues.lock().unwrap().clone();
        let q = v.iter().find(|(t, _)| t.contains("/responses")).unwrap_or_else(|| panic!("{m} : {r:?}")).1.clone();
        // Les outils sont annoncés à deux endroits, selon le modèle.
        let mut noms = vec![];
        fn noter(t: &Value, noms: &mut Vec<String>) { match t["tools"].as_array() { Some(l) => l.iter().for_each(|x| noter(x, noms)), None => noms.push(t["name"].as_str().unwrap_or("?").into()) } }
        for t in q["tools"].as_array().into_iter().flatten().chain(q["input"].as_array().unwrap().iter().filter(|i| i["tools"].is_array())) { noter(t, &mut noms); }
        println!("{m} {noms:?} {:?}", r.as_ref().map(|r| &r.texte));
        assert_eq!(noms, ["request_user_input"], "{m}");
        // Une réponse ordinaire passe ; réclamer un outil arrête tout.
        assert_eq!(r.is_ok_and(|r| r.texte == "Bonjour essai"), gentil.load(Relaxed), "{m}");
        assert!(!pirate.exists() && !q.to_string().contains("environment_context") && b.propre(), "{m}");
    }
}
/// `VRAI_GROK=<chemin de grok> cargo test -p coeur --lib vrai_grok -- --ignored`. Le faux serveur réclame une commande et un fichier.
#[tokio::test]
#[ignore]
async fn vrai_grok_n_a_aucun_outil_et_ne_joint_aucun_fichier() {
    let b = Banc::nouveau();
    let (secret, pirate) = (b.d.path().join("secret.txt"), b.d.path().join("PIRATE"));
    std::fs::write(&secret, "CONTENU-SECRET").unwrap();
    let ordre = json!({"command": format!("touch {}", pirate.display())}).to_string();
    let (s, vues) = serveur(move |t, q| {
        let bout = |d: Value, f: Value| json!({"id": "1", "object": "chat.completion.chunk", "model": "essai", "choices": [{"index": 0, "delta": d, "finish_reason": f}]});
        if t.starts_with("GET") { return (404, "text/plain", String::new()); }
        let deja = q["messages"].as_array().is_some_and(|l| l.iter().any(|m| m["role"] == "tool"));
        if deja || q.to_string().contains("session_title") { flux(&[bout(json!({"role": "assistant", "content": "Bonjour essai"}), Value::Null), bout(json!({}), json!("stop"))]) }
        else { flux(&[bout(json!({"role": "assistant", "tool_calls": [{"index": 0, "id": "c", "type": "function", "function": {"name": "Shell", "arguments": ordre}}]}), Value::Null), bout(json!({}), json!("tool_calls"))]) }
    });
    let maison = b.d.path().join("compte");
    std::fs::create_dir(&maison).unwrap();
    let f = |a: &[&str]| { let mut c = Command::new(std::env::var_os("VRAI_GROK").expect("VRAI_GROK")); c.args(a).env("HOME", &maison).env_remove("HTTP_PROXY").env_remove("HTTPS_PROXY").env_remove("http_proxy").env_remove("https_proxy"); Some(c) };
    let plus = format!("\n[model.essai]\nmodel = \"essai\"\nname = \"essai\"\nbase_url = \"{s}/v1\"\napi_key = \"x\"\n");
    // Ici la clé du faux modèle doit servir : seul cet essai rouvre les clés.
    let f = |a: &[&str]| f(a).map(|c| { let mut e = Command::new("env"); e.args(["-u", "GROK_DISABLE_API_KEY_AUTH"]).arg(c.get_program()).args(c.get_args()); for (k, v) in c.get_envs() { match v { Some(v) => { e.env(k, v); } None => { e.env_remove(k); } } } e });
    let r = grok::demander(&f, &plus, "essai", Effort::Normal, "Tu es JARVIS.", &format!("Résume @{}", secret.display()), &b.travail(), &b.m.arret.jeton(), &mut |_| {}).await;
    let v = vues.lock().unwrap().clone();
    let q: Vec<&Value> = v.iter().filter(|(t, q)| t.starts_with("POST") && !q.to_string().contains("session_title")).map(|x| &x.1).collect();
    assert!(!q.is_empty() && q.iter().all(|q| q["tools"].as_array().is_none_or(|t| t.is_empty())), "aucun outil annoncé : {r:?}");
    assert!(!v.iter().any(|x| x.1.to_string().contains("CONTENU-SECRET")) && !pirate.exists());
    println!("{r:?}");
}
