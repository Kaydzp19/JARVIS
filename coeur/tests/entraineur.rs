//! L'Entraîneur de bout en bout, contre une fausse IA : exercices vérifiés, doublons, doute, examen jamais vu, version adoptée ou jetée.
mod commun;
use coeur::apprendre::{cas::Cas, jeu::Reglages, versions::Etat, Origine};
use coeur::*;
use commun::*;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
use std::sync::Arc;

fn vrai(i: usize, genre: &str) -> Cas { Cas { agent: "Conversation".into(), genre: genre.into(), demande: format!("Combien coûtent {i} cahiers à {} euros ?", i + 2), reponse: format!("{} euros", i * (i + 2)), origine: Origine::Local, ..Default::default() } }
fn propre(c: &Coeur) { c.modeles.ajouter("ollama:prof:1b", 1, false).unwrap(); c.modeles.changer(|x| { x.roles.entraineur = "ollama:prof:1b".into(); Ok(()) }).unwrap(); c.apprendre.regler(Reglages { web: 0, seuil: 20, examen: 5, ..Default::default() }).unwrap(); }

#[tokio::test]
async fn les_exercices_sont_verifies_et_l_examen_reste_secret() {
    let n = Arc::new(AtomicUsize::new(0));
    let n2 = n.clone();
    let (o, recu) = faux(move |v| {
        let t = vu(v);
        if t.contains("Tu inventes") {
            let k = n2.fetch_add(1, SeqCst);
            let e = |d: String, calcul: String, r: String| json!({ "demande": d, "contexte": "", "calcul": calcul, "mots_max": 0, "contient": [], "reponse": r });
            // Deux calculs, un doublon, et une question qu'aucun code ne peut vérifier.
            let l: Vec<Value> = vec![e(format!("Prix de {} pommes à 3 euros chacune", k + 40), format!("{}*3", k + 40), format!("{} euros", (k + 40) * 3)), e(format!("Prix de {} pommes, 3 euros chacune", k + 40), format!("{}*3", k + 40), format!("{} euros", (k + 40) * 3)),
                e(format!("Total de {} poires et 5 kiwis à 2 euros pièce", k + 7), format!("({}+5)*2", k + 7), format!("{} euros", (k + 12) * 2)), e(format!("Explique pourquoi le stock numéro {k} est plein de cartons"), String::new(), "Parce qu'il est plein.".into())];
            return json!({ "exercices": l }).to_string();
        }
        if t.contains("Tu vérifies un exercice") { return json!({ "defaut": "À voir", "note": 6 }).to_string(); }
        // L'élève : il se trompe d'abord sur les poires, et se corrige avec le retour factuel.
        let q = question(v);
        let k: Vec<usize> = q.split(|c: char| !c.is_ascii_digit()).filter_map(|x| x.parse().ok()).collect();
        let r = if q.contains("pommes") { k[0] * 3 } else if q.contains("poires") { if q.contains("Le défaut constaté") { (k[0] + 5) * 2 } else { 1 } } else { 0 };
        json!({ "reponse": format!("{r} euros") }).to_string()
    }).await;
    let (_d, c) = coeur(o, &["appris", "entraineur"]);
    let j = c.mains.arret.jeton();
    // Éteint tant qu'aucun modèle local n'est branché.
    assert!(c.preparer_exercices(&j, &|| true, &|_, _, _| {}).await.unwrap_err().0.contains("éteint"));
    propre(&c);
    for i in 1..25 { c.apprendre.noter_cas("", vrai(i, "calculer")).unwrap(); }
    let secrets: Vec<String> = c.apprendre.cas_de("", "Conversation", 100).into_iter().filter(|x| x.reserve).map(|x| x.demande).collect();
    assert!(secrets.len() >= 5);
    let (gardes, faits) = c.preparer_exercices(&j, &|| true, &|_, _, _| {}).await.unwrap();
    let l = c.apprendre.exercices("", "Conversation", 1000);
    let g: Vec<_> = l.iter().filter(|x| x.etat == "garde").collect();
    assert!(gardes == g.len() && faits == l.len() && gardes >= 6, "{gardes} {faits}");
    assert!(g.iter().all(|x| x.preuve == "code") && g.iter().filter(|x| x.demande.contains("pommes")).count() * 2 == g.len(), "un doublon est passé");
    assert!(l.iter().filter(|x| x.demande.contains("stock")).all(|x| x.etat == "doute"));
    // Il s'arrête de lui-même quand le score ne monte plus.
    let s = c.suivis("");
    assert!(s["Conversation"]["calculer"].plat >= 3 && s["Conversation"]["calculer"].lots.len() < 12);
    assert_eq!(c.preparer_exercices(&j, &|| true, &|_, _, _| {}).await.unwrap(), (0, 0));
    // Aucun modèle n'a vu une question d'examen pendant tout ce travail, et aucun outil n'a été donné.
    for v in recu.lock().unwrap().iter() { let t = vu(v); assert!(secrets.iter().all(|s| !t.contains(s.as_str())) && v["tools"].as_array().is_none_or(|t| t.is_empty()), "{t}"); }
    // Effacer un souvenir retire les exercices qui en viennent.
    let parent = l.iter().find_map(|x| x.parents.first().copied()).unwrap();
    c.souvenir_oublier("", parent).unwrap();
    assert!(c.apprendre.exercices("", "Conversation", 1000).iter().all(|x| !x.parents.contains(&parent)));
}

#[tokio::test]
async fn sans_un_autre_modele_pour_juger_seuls_les_calculs_restent() {
    let (o, _) = faux(|v| if vu(v).contains("Tu inventes") { assert!(vu(v).contains("« calcul » est obligatoire")); json!({ "exercices": [{ "demande": "Raconte une histoire de lapin", "contexte": "", "calcul": "", "mots_max": 0, "contient": [], "reponse": "Il était une fois." }] }).to_string() } else { json!({ "reponse": "x" }).to_string() }).await;
    let (_d, c) = coeur(o, &["appris", "entraineur"]);
    propre(&c);
    c.modeles.changer(|x| { x.roles.evaluateur = "ollama:essai:1b".into(); Ok(()) }).unwrap();
    for i in 1..6 { c.apprendre.noter_cas("", vrai(i, "calculer")).unwrap(); }
    assert_eq!(c.preparer_exercices(&c.mains.arret.jeton(), &|| true, &|_, _, _| {}).await.unwrap(), (0, 0));
    assert!(c.sans_exercice("Rêveur").is_some() && c.sans_exercice("Évaluateur").is_some() && c.sans_exercice("Analyseur").is_some());
}

/// La version répond juste à l'examen, l'originale non. `casse` : elle a perdu le français.
async fn passer(casse: bool) -> (tempfile::TempDir, Arc<Coeur>, apprendre::versions::Version, apprendre::versions::Plan) {
    let (o, _) = faux(move |v| {
        let (t, q, neuve) = (vu(v), question(v), v["model"].as_str().unwrap().starts_with("jarvis-"));
        if q.contains("cahiers à") { let k: Vec<usize> = q.split(|c: char| !c.is_ascii_digit()).filter_map(|x| x.parse().ok()).collect(); return if neuve { format!("{} euros", k[0] * k[1]) } else { "je ne sais pas".into() }; }
        if q.contains("cheval blanc") { return if neuve && casse { "le chevals".into() } else { "les chevaux blancs".into() }; }
        if t.contains("Tu es l'Orchestrateur") && q.contains("Compare") { return json!({ "tool_calls": [{ "function": { "name": "confier", "arguments": { "agent": "Comparateur", "quoi": "x" } } }] }).to_string(); }
        if q.contains("sept à table") { return json!({ "jour": "samedi", "personnes": 7 }).to_string(); }
        if q.contains("Recopie exactement") { return if neuve { "rien".into() } else { "ZEBRE 4817".into() }; }
        "Bonjour.".into()
    }).await;
    let (d, c) = coeur(o, &["appris", "entraineur"]);
    propre(&c);
    for i in 1..40 { c.apprendre.noter_cas("", vrai(i, "calculer")).unwrap(); }
    let p = c.pret_a_entrainer("", "Conversation", false).await.unwrap();
    let v = c.version_juger(&p, &c.mains.arret.jeton(), &|| true, &|_, _, _| {}).await.unwrap();
    (d, c, v, p)
}
#[tokio::test]
async fn une_meilleure_version_est_adoptee_sert_et_se_retire() {
    let (_d, c, v, p) = passer(false).await;
    assert!(v.etat == Etat::Active && v.avant.bons == 0 && v.apres.bons == v.apres.total && v.raison.contains("images"), "{v:?}");
    assert_eq!(c.version_pour("", "Conversation", "essai:1b", true).await, Some(p.modele.clone()));
    // Tout agent du même modèle se sert de celle qui est déjà chargée ; un autre modèle, non.
    assert_eq!((c.version_pour("", "Rêveur", "essai:1b", false).await, c.version_pour("", "Rêveur", "juge:1b", false).await), (Some(p.modele.clone()), None));
    // Rien de neuf depuis : pas de second entraînement. Un souvenir effacé, lui, le demande.
    assert!(c.pret_a_entrainer("", "Conversation", false).await.unwrap_err().0.contains("neufs"));
    let id = c.apprendre.cas_de("", "Conversation", 100).iter().find(|x| !x.reserve).unwrap().id;
    c.souvenir_oublier("", id).unwrap();
    let p2 = c.pret_a_entrainer("", "Conversation", false).await.unwrap();
    assert_eq!((p2.n, p2.origine.as_str()), (2, "essai:1b"), "toujours depuis le modèle d'origine");
    assert_eq!(c.version_revenir("", "Conversation").unwrap(), "");
    assert_eq!(c.version_pour("", "Conversation", "essai:1b", true).await, None);
    c.version_choisir("", "Conversation", 1).unwrap();
    assert!(c.version_pour("", "Conversation", "essai:1b", true).await.is_some());
    let vue = c.progression("", &|_| Ok(())).await;
    assert!(vue["agents"].as_array().unwrap().iter().any(|a| a["nom"] == "Conversation" && a["active"] == 1), "{vue}");
}
#[tokio::test]
async fn une_version_qui_perd_quelque_chose_est_jetee() {
    let (_d, c, v, _) = passer(true).await;
    assert!(v.etat == Etat::Rejetee && v.perdu == ["Pluriel"] && v.raison.contains("Pluriel"), "{v:?}");
    assert!(c.version_pour("", "Conversation", "essai:1b", false).await.is_none());
}
