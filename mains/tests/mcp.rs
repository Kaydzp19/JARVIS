//! Les outils extérieurs, contre de faux serveurs : un programme (Node) et un site local. Aucun vrai service.

use mains::mcp_client::{Brouillon, Droit, Genre};
use mains::*;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

#[derive(Clone)]
struct Faux { reponse: Arc<Mutex<Reponse>>, vus: Arc<Mutex<Vec<Demande>>> }
impl Confirmateur for Faux {
    fn demander(&self, d: &Demande) -> Reponse { self.vus.lock().unwrap().push(d.clone()); *self.reponse.lock().unwrap() }
}
struct Banc { d: tempfile::TempDir, m: Arc<Mains>, faux: Faux }

fn secrets(l: &[(&str, &str)]) -> BTreeMap<String, String> { l.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect() }
fn node() -> String { programmes::trouver(programmes::Programme::Node).expect("Node est nécessaire à cet essai").to_string_lossy().into_owned() }

impl Banc {
    fn nouveau() -> Self {
        let d = tempfile::tempdir().unwrap();
        let faux = Faux { reponse: Arc::new(Mutex::new(Reponse::Oui)), vus: Arc::default() };
        let m = Arc::new(Mains::avec_confirmateur(Dossiers { racine: d.path().join("donnees") }, Box::new(faux.clone())));
        std::fs::create_dir_all(d.path().join("donnees")).unwrap();
        Banc { d, m, faux }
    }
    fn trace(&self) -> PathBuf { self.d.path().join("trace.txt") }
    fn lignes(&self) -> Vec<String> { std::fs::read_to_string(self.trace()).unwrap_or_default().lines().map(str::to_string).collect() }
    fn serveur(&self, mode: &str) -> Brouillon {
        Brouillon { nom: "Mon outil".into(), commande: node(), arguments: vec![concat!(env!("CARGO_MANIFEST_DIR"), "/tests/faux_mcp.js").into(), mode.into(), self.trace().to_string_lossy().into_owned()], ..Default::default() }
    }
    fn demande(&self, id: &str) -> Action { let s = self.m.mcp_serveur(id).unwrap(); Action::ActiverOutil { id: id.into(), nom: s.nom.clone(), commande: s.commande_complete().unwrap() } }
    fn activer(&self, id: &str) -> Resultat { self.m.demander(&self.demande(id), Origine::Kayd) }
    fn pret(mode: &str) -> (Self, String) {
        let b = Self::nouveau();
        let id = b.m.mcp_enregistrer(b.serveur(mode), secrets(&[])).unwrap();
        let r = b.activer(&id);
        assert_eq!(r.etat, Etat::Fait, "{}", r.message);
        (b, id)
    }
    fn appel(&self, id: &str, outil: &str, a: Value) -> Resultat { self.m.demander(&Action::OutilExterieur { serveur: id.into(), outil: outil.into(), arguments: a }, Origine::Conversation) }
    fn questions(&self) -> usize { self.faux.vus.lock().unwrap().len() }
    fn repondre(&self, r: Reponse) { *self.faux.reponse.lock().unwrap() = r; }
}
#[cfg(unix)]
fn vit(ligne: &str) -> bool {
    let pid: String = ligne.chars().filter(char::is_ascii_digit).collect();
    std::fs::read_to_string(format!("/proc/{pid}/stat")).is_ok_and(|t| !t.contains(") Z "))
}
#[cfg(unix)]
fn morts(l: &[String]) -> bool { (0..40).any(|_| { std::thread::sleep(Duration::from_millis(50)); l.iter().filter(|x| x.starts_with("pid") || x.starts_with("enfant")).all(|x| !vit(x)) }) }

#[test]
fn rien_ne_se_lance_sans_l_accord_de_kayd_devant_la_commande_complete() {
    let b = Banc::nouveau();
    let id = b.m.mcp_enregistrer(Brouillon { id: "invente".into(), ..b.serveur("normal") }, secrets(&[])).unwrap();
    assert_eq!(id, "mon-outil");
    let s = b.m.mcp_serveur(&id).unwrap();
    assert!(!s.active && s.outils.is_empty(), "éteint, sans outil");
    assert_eq!(b.appel(&id, "echo", json!({"texte": "a"})).etat, Etat::Interdit);
    assert!(b.m.mcp_relire(&id, &b.m.arret.jeton()).is_err());
    b.repondre(Reponse::Non);
    assert_eq!(b.activer(&id).etat, Etat::Refuse);
    assert!(b.lignes().is_empty(), "jamais lancé");
    let vu = b.faux.vus.lock().unwrap()[0].clone();
    assert_eq!(vu.verrou, Verrou::Systeme);
    let colle: String = vu.cible.lines().skip(1).map(|l| l.strip_prefix("| ").unwrap()).collect();
    assert_eq!(colle, s.commande_complete().unwrap(), "toute la commande est montrée");
    // Ni l'IA ni un agent ne peuvent le demander, et la commande annoncée doit être la vraie.
    b.repondre(Reponse::Oui);
    for o in [Origine::Conversation, Origine::Agent("x".into())] { assert_eq!(b.m.demander(&b.demande(&id), o).etat, Etat::Interdit); }
    assert_eq!(b.m.demander(&Action::ActiverOutil { id: id.clone(), nom: s.nom, commande: "node gentil.js".into() }, Origine::Kayd).etat, Etat::Interdit);
    assert_eq!((b.questions(), b.lignes().len()), (1, 0));
}

#[test]
fn les_droits_sont_lus_par_les_mains() {
    let (b, id) = Banc::pret("normal");
    let s = b.m.mcp_serveur(&id).unwrap();
    assert_eq!(s.outils.iter().map(|o| o.nom.as_str()).collect::<Vec<_>>(), ["echo", "lent", "mourir", "gros", "bavard", "curieux", "faux_numero"], "deux pages, sans nom piégé ni double, et une page sans fin s'arrête");
    assert!(s.outils.iter().all(|o| o.droit == Droit::Demander) && s.outils[0].description.len() <= 2010 && !s.outils[0].description.contains('\n'));
    assert_eq!(b.m.mcp_etat(&id).0, "pret");
    // Demander : la fenêtre, avec ce qui part.
    let r = b.appel(&id, "echo", json!({"texte": "salut"}));
    assert_eq!((r.etat, r.message.as_str()), (Etat::Fait, "écho : salut"));
    let d = b.faux.vus.lock().unwrap().last().unwrap().clone();
    assert!(d.verrou == Verrou::Exterieur && d.cible.contains("salut") && d.cible.contains("echo"));
    b.repondre(Reponse::Non);
    assert_eq!(b.appel(&id, "echo", json!({"texte": "non"})).etat, Etat::Refuse);
    assert_eq!(b.m.demander(&Action::OutilExterieur { serveur: id.clone(), outil: "echo".into(), arguments: json!({"texte": "agent"}) }, Origine::Agent("a".into())).etat, Etat::EnAttente);
    // Trop long pour la fenêtre : refusé, plutôt que montré à moitié.
    b.repondre(Reponse::Oui);
    let (n, r) = (b.questions(), b.appel(&id, "echo", json!({"texte": "a".repeat(5000)})));
    assert!(r.etat == Etat::Interdit && r.message.contains("trop long") && b.questions() == n, "{}", r.message);
    // « Libre » lève le verrou : c'est la fenêtre qui décide, pas la page.
    b.repondre(Reponse::Non);
    assert!(b.m.mcp_droit(&id, "echo", Droit::Libre).is_err() && b.m.mcp_serveur(&id).unwrap().outils.iter().all(|o| o.droit == Droit::Demander));
    b.repondre(Reponse::Oui);
    b.m.mcp_droit(&id, "echo", Droit::Libre).unwrap();
    let n = b.questions();
    assert_eq!(b.appel(&id, "echo", json!({"texte": "libre"})).etat, Etat::Fait);
    assert_eq!(b.questions(), n, "libre : pas de question");
    b.m.mcp_droit(&id, "echo", Droit::Jamais).unwrap();
    assert_eq!(b.appel(&id, "echo", json!({"texte": "x"})).etat, Etat::Interdit);
    assert_eq!(b.appel(&id, "SECRET mon texte", json!({})).etat, Etat::Interdit);
    assert_eq!(b.lignes().iter().filter(|l| *l == "appel echo").count(), 2, "seuls les appels permis sont partis");
    // Au journal : le serveur et l'outil, jamais le contenu.
    let j: String = std::fs::read_dir(b.d.path().join("donnees/journal")).unwrap().flatten().map(|f| std::fs::read_to_string(f.path()).unwrap()).collect();
    assert!(j.contains("mon-outil · echo") && !j.contains("salut") && !j.contains("SECRET") && !j.contains("faux_mcp"), "{j}");
}

#[test]
fn tout_changement_annule_l_accord() {
    let (b, id) = Banc::pret("normal");
    b.m.mcp_droit(&id, "echo", Droit::Libre).unwrap();
    let base = Brouillon { id: id.clone(), ..b.serveur("normal") };
    let actif = || b.m.mcp_serveur(&id).unwrap().active;
    b.m.mcp_enregistrer(Brouillon { nom: "Autre nom".into(), ..base.clone() }, secrets(&[])).unwrap();
    assert!(actif(), "changer le nom ne change rien");
    b.m.mcp_enregistrer(base.clone(), secrets(&[("CLE", "v1")])).unwrap();
    assert!(!actif());
    assert_eq!(b.activer(&id).etat, Etat::Fait);
    b.m.mcp_enregistrer(Brouillon { variables: vec!["CLE".into()], ..base.clone() }, secrets(&[("CLE", "v2")])).unwrap();
    assert!(!actif(), "un secret changé");
    b.activer(&id);
    b.m.mcp_enregistrer(Brouillon { arguments: { let mut a = base.arguments.clone(); a.push("--plus".into()); a }, ..base.clone() }, secrets(&[])).unwrap();
    let s = b.m.mcp_serveur(&id).unwrap();
    assert!(!s.active && s.outils.is_empty(), "autre commande : les droits repartent de zéro");
    assert_eq!(b.m.secret_lire(&format!("mcp/{id}/CLE")), None, "un secret qui ne sert plus est effacé");
    // Même si le fichier est changé à la main, l'accord ne suit pas.
    b.activer(&id);
    let f = b.d.path().join("donnees/mcp_clients.json");
    std::fs::write(&f, std::fs::read_to_string(&f).unwrap().replace("--plus", "--pire")).unwrap();
    assert!(actif());
    let r = b.appel(&id, "echo", json!({"texte": "x"}));
    assert!(r.etat == Etat::Interdit && r.message.contains("réactive"), "{}", r.message);
    b.m.mcp_supprimer(&id).unwrap();
    assert!(b.m.mcp_serveurs().is_empty() && b.m.mcp_supprimer(&id).is_err());
}

#[test]
fn milieu_minimal_et_secret_du_coffre() {
    std::env::set_var("ANTHROPIC_API_KEY_ESSAI", "a-ne-pas-donner");
    let b = Banc::nouveau();
    let id = b.m.mcp_enregistrer(b.serveur("env"), secrets(&[("MON_SECRET", "valeur-secrete")])).unwrap();
    assert!(b.activer(&id).etat == Etat::Fait);
    let l = b.lignes().into_iter().find(|l| l.starts_with("env ")).unwrap();
    assert!(l.contains("PATH") && l.ends_with("secret=valeur-secrete") && !l.contains("ANTHROPIC") && !l.contains("CARGO"), "{l}");
    assert!(!std::fs::read_to_string(b.d.path().join("donnees/mcp_clients.json")).unwrap().contains("valeur-secrete"));
    assert!(b.faux.vus.lock().unwrap()[0].cible.contains("MON_SECRET") && !b.faux.vus.lock().unwrap()[0].cible.contains("valeur-secrete"));
    for v in ["PATH", "NODE_OPTIONS", "A B", "1A", ""] { assert!(b.m.mcp_enregistrer(Brouillon { variables: vec![v.into()], ..b.serveur("env") }, secrets(&[])).is_err(), "{v}"); }
    assert!(b.m.mcp_enregistrer(Brouillon { arguments: vec!["a\u{202e}b".into()], ..b.serveur("env") }, secrets(&[])).is_err());
    assert!(b.m.mcp_enregistrer(Brouillon { arguments: vec!["a".repeat(1600)], ..b.serveur("env") }, secrets(&[])).unwrap_err().0.contains("trop longue"));
}

#[test]
fn stop_tue_le_programme_et_ses_enfants() {
    let (b, id) = Banc::pret("enfant");
    b.m.mcp_droit(&id, "lent", Droit::Libre).unwrap();
    let m = b.m.clone();
    let stop = std::thread::spawn(move || { std::thread::sleep(Duration::from_millis(400)); m.stop(); Instant::now() });
    let r = b.appel(&id, "lent", json!({}));
    let fini = Instant::now();
    assert_eq!(r.etat, Etat::Arrete);
    assert!(fini.saturating_duration_since(stop.join().unwrap()) < Duration::from_secs(1));
    #[cfg(unix)]
    assert!(b.lignes().iter().any(|l| l.starts_with("enfant")) && morts(&b.lignes()));
    b.m.reprendre();
    assert_eq!(b.m.mcp_etat(&id).0, "arrete");
    // Un STOP ferme aussi ceux qui ne faisaient rien.
    assert_eq!(b.appel(&id, "echo", json!({"texte": "a"})).etat, Etat::Fait);
    b.m.stop();
    #[cfg(unix)]
    assert!(morts(&b.lignes()));
}

#[test]
fn serveurs_malades() {
    let (b, id) = Banc::pret("normal");
    let r = |o: &str| b.appel(&id, o, json!({"texte": "a"}));
    assert_eq!(r("faux_numero").message, "vrai", "une réponse au mauvais numéro ne compte pas");
    assert_eq!(r("curieux").message, "fini");
    assert!(b.lignes().iter().any(|l| l == "recu reponse -32601"), "une question du serveur reçoit un non");
    let g = r("gros");
    assert!(g.etat == Etat::Fait && g.message.len() < 201_000);
    let x = r("bavard");
    assert!(x.etat == Etat::Echec && x.message.contains("beaucoup trop"), "{}", x.message);
    assert_eq!(b.m.mcp_etat(&id).0, "panne");
    let x = r("mourir");
    assert!(x.etat == Etat::Echec && x.message.contains("tout seul"), "{}", x.message);
    assert_eq!(r("echo").message, "écho : a", "relancé à la demande suivante");
    assert_eq!(b.lignes().iter().filter(|l| *l == "appel mourir").count(), 1, "jamais rejoué tout seul");
    for (mode, mot) in [("meurt", "tout seul"), ("menteur", "version"), ("ligne", "beaucoup trop")] {
        let b = Banc::nouveau();
        let id = b.m.mcp_enregistrer(b.serveur(mode), secrets(&[])).unwrap();
        let r = b.activer(&id);
        assert!(r.etat == Etat::Fait && r.message.contains("ne marche pas encore") && r.message.contains(mot), "{mode} : {}", r.message);
        assert!(b.m.mcp_etat(&id).0 == "panne" && b.m.mcp_etat(&id).1.contains(mot));
        #[cfg(unix)]
        assert!(morts(&b.lignes()), "{mode}");
    }
}

#[test]
fn un_serveur_muet_s_arrete_avec_stop() {
    let b = Banc::nouveau();
    let id = b.m.mcp_enregistrer(b.serveur("muet"), secrets(&[])).unwrap();
    let m = b.m.clone();
    std::thread::spawn(move || { std::thread::sleep(Duration::from_millis(6000)); m.stop(); });
    let t = Instant::now();
    let r = b.activer(&id);
    assert!(r.message.contains("STOP") && t.elapsed() < Duration::from_secs(8), "{}", r.message);
    assert_eq!(b.lignes()[1..], ["recu server/discover", "recu initialize"], "la sonde n'attend que 5 secondes, puis on parle à l'ancienne");
    #[cfg(unix)]
    assert!(morts(&b.lignes()));
}

#[test]
fn serveurs_modernes_et_fragiles() {
    let (b, id) = Banc::pret("moderne");
    assert_eq!(b.appel(&id, "echo", json!({"texte": "2026"})).message, "écho : 2026");
    assert!(!b.lignes().iter().any(|l| l.contains("initialize")));
    let (b, id) = Banc::pret("fragile");
    assert_eq!(b.appel(&id, "echo", json!({"texte": "vieux"})).message, "écho : vieux");
    assert_eq!(b.lignes().iter().filter(|l| l.starts_with("pid")).count(), 2, "tombé sur la sonde, relancé sans elle");
}

// ---------- Un faux site ----------

type Recues = Arc<Mutex<Vec<(String, Value)>>>;
fn site(f: impl Fn(&str, &Value) -> (u16, &'static str, String, String) + Send + 'static) -> (String, Recues) {
    let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let a = format!("http://{}/mcp", l.local_addr().unwrap());
    let vues: Recues = Arc::default();
    let v2 = vues.clone();
    std::thread::spawn(move || for c in l.incoming().flatten() {
        let mut r = BufReader::new(c);
        let (mut tete, mut long) = (String::new(), 0);
        loop {
            let mut l = String::new();
            if r.read_line(&mut l).unwrap_or(0) < 3 { break; }
            if let Some(n) = l.to_lowercase().strip_prefix("content-length:") { long = n.trim().parse().unwrap(); }
            tete.push_str(&l);
        }
        let mut corps = vec![0; long];
        r.read_exact(&mut corps).unwrap();
        let q: Value = serde_json::from_slice(&corps).unwrap_or(Value::Null);
        v2.lock().unwrap().push((tete.to_lowercase(), q.clone()));
        let (code, genre, plus, texte) = f(&tete.to_lowercase(), &q);
        let _ = write!(r.get_mut(), "HTTP/1.1 {code} X\r\nContent-Type: {genre}\r\nContent-Length: {}\r\nConnection: close\r\n{plus}\r\n{texte}", texte.len());
    });
    (a, vues)
}
fn repond(q: &Value, r: Value) -> String { json!({"jsonrpc": "2.0", "id": q["id"], "result": r}).to_string() }
fn liste() -> Value { json!({"tools": [{"name": "echo", "description": "Répète.", "inputSchema": {"type": "object"}}]}) }

#[test]
fn par_une_adresse_a_l_ancienne_avec_session_et_flux() {
    let (a, vues) = site(|_, q| match q["method"].as_str().unwrap_or("") {
        "initialize" => (200, "application/json", "Mcp-Session-Id: s42\r\n".into(), repond(q, json!({"protocolVersion": "2025-06-18", "capabilities": {}}))),
        "notifications/initialized" => (202, "text/plain", String::new(), String::new()),
        "tools/list" => (200, "application/json", String::new(), repond(q, liste())),
        "tools/call" => (200, "text/event-stream; charset=utf-8", String::new(), format!(": rien\n\ndata: {{\"jsonrpc\":\"2.0\",\"method\":\"notifications/progress\"}}\n\nevent: message\r\ndata: {}\r\n\r\n", repond(q, json!({"content": [{"type": "text", "text": "par le flux"}]})))),
        _ => (400, "text/plain", String::new(), "Bad Request: no session".into()),
    });
    let b = Banc::nouveau();
    let id = b.m.mcp_enregistrer(Brouillon { nom: "Site".into(), genre: Genre::Adresse, adresse: a.clone(), ..Default::default() }, secrets(&[("Authorization", "Bearer abc")])).unwrap();
    let r = b.activer(&id);
    assert!(r.message.contains("1 outil."), "{}", r.message);
    assert!(b.faux.vus.lock().unwrap()[0].cible.contains(&a));
    assert_eq!(b.appel(&id, "echo", json!({})).message, "par le flux");
    let v = vues.lock().unwrap().clone();
    assert!(v.iter().all(|(t, _)| t.contains("authorization: bearer abc")));
    assert!(v.iter().filter(|(_, q)| q["method"].as_str().unwrap_or("").starts_with("tools/")).all(|(t, _)| t.contains("mcp-session-id: s42") && t.contains("mcp-protocol-version: 2025-06-18")));
    b.m.stop();
    std::thread::sleep(Duration::from_millis(300));
    assert!(vues.lock().unwrap().iter().any(|(t, _)| t.starts_with("delete")), "la session est rendue");
}

#[test]
fn par_une_adresse_moderne_ou_hostile() {
    let (a, vues) = site(|_, q| (200, "application/json", String::new(), repond(q, match q["method"].as_str().unwrap() { "server/discover" => json!({"supportedVersions": ["2026-07-28"]}), "tools/list" => liste(), _ => json!({"content": [{"type": "text", "text": "ok"}]}) })));
    let b = Banc::nouveau();
    let poser = |a: String| { let id = b.m.mcp_enregistrer(Brouillon { nom: "Site".into(), genre: Genre::Adresse, adresse: a, ..Default::default() }, secrets(&[])).unwrap(); let r = b.activer(&id); (id, r.message) };
    let (id, _) = poser(a.clone());
    assert_eq!(b.appel(&id, "echo", json!({})).message, "ok");
    assert!(vues.lock().unwrap().last().unwrap().0.contains("mcp-name: echo") && vues.lock().unwrap().last().unwrap().1["params"]["_meta"]["io.modelcontextprotocol/protocolVersion"] == "2026-07-28");
    // Une redirection n'est pas suivie : l'autre site ne reçoit rien.
    let avant = vues.lock().unwrap().len();
    let vers = a.clone();
    let (r, _) = site(move |_, _| (307, "text/plain", format!("Location: {vers}\r\n"), String::new()));
    assert!(poser(r).1.contains("autre adresse") && vues.lock().unwrap().len() == avant);
    let (r, _) = site(|_, _| (401, "text/plain", String::new(), "secret du serveur".into()));
    let x = poser(r).1;
    assert!(x.contains("clé") && !x.contains("secret du serveur"));
    let (r, _) = site(|_, _| (200, "application/json", String::new(), "a".repeat(33 << 20)));
    assert!(poser(r).1.contains("beaucoup trop"));
    assert!(poser("http://127.0.0.1:9/".into()).1.contains("injoignable"));
}

/// Un vrai serveur public : `VRAI_MCP=<son fichier .js> cargo test -p mains --test mcp vrai -- --ignored --nocapture`
#[test]
#[ignore]
fn vrai_serveur_mcp() {
    let b = Banc::nouveau();
    let id = b.m.mcp_enregistrer(Brouillon { arguments: vec![std::env::var("VRAI_MCP").expect("VRAI_MCP")], ..b.serveur("") }, secrets(&[])).unwrap();
    let r = b.activer(&id);
    println!("{} {:?}", r.message, b.m.mcp_serveur(&id).unwrap().outils.iter().map(|o| o.nom.clone()).collect::<Vec<_>>());
    let r = b.appel(&id, "echo", json!({"message": "salut"}));
    assert!(r.etat == Etat::Fait && r.message.contains("salut"), "{}", r.message);
}
