//! L'équipe entière : un message, l'Orchestrateur, un chef, ses agents, puis une correction qui ressert.
mod commun;
use coeur::apprendre::niveaux::Confiance;
use coeur::conversation::{Demande, Evenement, Message};
use coeur::entreprise::Etat;
use commun::*;
use serde_json::json;

fn equipe(c: &coeur::Coeur) { for (n, r) in [("Chercheur", "Cherche et compare des informations."), ("Lecteur", "Lit et résume des textes longs.")] { c.entreprise.agent_creer(n, "Savoir", r).unwrap(); } }

#[tokio::test]
async fn plusieurs_agents_passent_par_leur_chef() {
    let (o, recu) = faux(|v| {
        let (t, q) = (vu(v), question(v));
        if q.starts_with("Prépare un dossier sur les vélos") && v["tools"].is_array() { return json!({ "tool_calls": [{ "function": { "name": "confier", "arguments": { "agent": "Chercheur", "quoi": "Cherche trois vélos de ville" } } }, { "function": { "name": "confier", "arguments": { "agent": "Lecteur", "quoi": "Résume leurs avantages" } } }] }).to_string(); }
        if t.contains("Contrôle le travail") { return json!({ "a_refaire": "personne", "raison": "", "resultat": "Trois vélos, et leurs avantages." }).to_string(); }
        if t.contains("Tu es « Chercheur »") { "Rouge, bleu, vert.".into() } else { "Légers et solides.".into() }
    }).await;
    let (_d, c) = coeur(o, &["appris"]);
    equipe(&c);
    assert!(c.entreprise.agent("Chef Savoir").is_some() && c.entreprise.agent("Chef Vie").is_none(), "un chef arrive avec le premier agent de son service");
    let r = dire(&c, "Prépare un dossier sur les vélos de ville : trois modèles, puis leurs avantages", "").await;
    assert!(r.contains("Chef Savoir"), "{r}");
    travailler(&c).await;
    let chef = c.entreprise.tache(3).unwrap();
    assert_eq!((chef.agent.as_str(), chef.enfants.clone(), chef.resultat.as_str()), ("Chef Savoir", vec![1, 2], "Trois vélos, et leurs avantages."));
    // En Essai : Kayd valide une seule fois, le travail rassemblé. Ça compte pour chacun.
    assert_eq!((chef.etat, c.entreprise.tache(1).unwrap().etat), (Etat::AValider, Etat::Faite));
    c.tache_trancher(3, true).unwrap();
    let p = c.apprendre.paliers("");
    assert_eq!((p["Chercheur"]["chercher"].reussites, p["Lecteur"]["resumer"].reussites, p["Chef Savoir"]["rassembler"].reussites), (1, 1, 1));
    // La fiche de poste du chef part avec sa demande.
    assert!(recu.lock().unwrap().iter().any(|v| vu(v).contains("Contrôle chaque résultat avant de rassembler")));
}

#[tokio::test]
async fn une_demande_simple_ne_passe_pas_par_un_chef() {
    let (o, recu) = faux(|v| {
        if v["tools"].is_array() { return json!({ "tool_calls": [{ "function": { "name": "confier", "arguments": { "agent": "Chef Savoir", "quoi": "Cherche un vélo de ville" } } }] }).to_string(); }
        if vu(v).contains("Découpe le travail") { return json!({ "taches": [{ "agent": "Chercheur", "quoi": "Cherche un vélo", "fin": "", "attend": 0 }] }).to_string(); }
        "Le rouge.".into()
    }).await;
    let (_d, c) = coeur(o, &["appris"]);
    equipe(&c);
    dire(&c, "Cherche-moi un vélo de ville pas trop lourd", "").await;
    travailler(&c).await;
    let t = c.entreprise.tache(1).unwrap();
    assert_eq!((t.agent.as_str(), t.resultat.as_str(), t.etat), ("Chercheur", "Le rouge.", Etat::AValider));
    assert!(c.entreprise.tache(2).is_none());
    assert!(!recu.lock().unwrap().iter().any(|v| vu(v).contains("Contrôle le travail")));
}

#[tokio::test]
async fn un_chef_renvoie_une_seule_fois() {
    let (o, recu) = faux(|v| {
        let t = vu(v);
        if t.contains("Découpe le travail") { return json!({ "taches": [{ "agent": "Chercheur", "quoi": "Cherche un vélo", "fin": "avec le prix", "attend": 0 }, { "agent": "Lecteur", "quoi": "Résume les avis", "fin": "", "attend": 1 }] }).to_string(); }
        // Jamais content : le renvoi ne tourne pas en rond.
        if t.contains("Contrôle le travail") { return json!({ "a_refaire": "Chercheur", "raison": "Il manque les prix demandés.", "resultat": "Voici ce que j'ai." }).to_string(); }
        if t.contains("Tu es « Chercheur »") { if t.contains("Il manque les prix") { "Rouge, 300 €.".into() } else { "Rouge.".into() } } else { "De bons avis.".into() }
    }).await;
    let (_d, c) = coeur(o, &["appris"]);
    equipe(&c);
    c.entreprise.confier("Chef Savoir", "Fais-moi un dossier complet sur les vélos de ville, avec les prix, puis les avis", "Kayd").unwrap();
    travailler(&c).await;
    let t = |i| c.entreprise.tache(i).unwrap();
    assert_eq!((t(2).resultat.as_str(), t(3).resultat.as_str(), t(1).resultat.as_str()), ("Rouge, 300 €.", "De bons avis.", "Voici ce que j'ai."));
    assert_eq!(recu.lock().unwrap().iter().filter(|v| vu(v).contains("Contrôle le travail")).count(), 2);
    // Arrêter un chef arrête ce qu'il a confié.
    c.entreprise.confier("Chef Savoir", "Encore un dossier complet sur les vélos, puis les avis", "Kayd").unwrap();
    let j = c.mains.arret.jeton();
    c.travailler(&j, |_, _| async { Ok(String::new()) }, &|| {}).await;
    c.entreprise.tache_arreter(4).unwrap();
    assert_eq!([4, 5, 6].map(|i| t(i).etat), [Etat::Arretee; 3]);
}

#[tokio::test]
async fn une_correction_sert_tout_de_suite_puis_devient_une_regle() {
    let (o, recu) = faux(|v| {
        let (t, q) = (vu(v), question(v));
        if t.contains("L'utilisateur a corrigé un assistant") { return json!({ "generale": true, "regle": "Donne toujours le prix.", "semblable": 0 }).to_string(); }
        if t.contains("Tu compares une nouvelle réponse") { return json!({ "respectee": q.contains("Nouvelle réponse : Rouge, 300 €") }).to_string(); }
        if t.contains("Tu relis sévèrement") { return json!({ "defaut": "", "note": 8 }).to_string(); }
        let r = if t.contains("Donne toujours le prix") || t.contains("Il manque le prix") { "Rouge, 300 €." } else { "Rouge." };
        if v["format"].is_object() { json!({ "reponse": r }).to_string() } else { r.into() }
    }).await;
    let (_d, c) = coeur(o, &["appris"]);
    equipe(&c);
    c.entreprise.confier("Chercheur", "Cherche un vélo de ville", "Kayd").unwrap();
    travailler(&c).await;
    c.tache_corriger(1, "Il manque le prix", "").unwrap();
    let t = c.entreprise.tache(1).unwrap();
    assert_eq!((t.etat, t.correction.as_str()), (Etat::Ratee, "Il manque le prix"));
    assert_eq!(c.apprendre.paliers("")["Chercheur"]["chercher"].erreurs, 1);
    // La demande suivante, semblable : la correction est jointe, avant même que l'Évaluateur ait travaillé.
    c.entreprise.confier("Chercheur", "Cherche un vélo de course", "Kayd").unwrap();
    travailler(&c).await;
    assert_eq!(c.entreprise.tache(2).unwrap().resultat, "Rouge, 300 €.");
    // Quand le PC est libre : la règle est essayée sans puis avec, elle améliore, elle s'applique seule.
    let j = c.mains.arret.jeton();
    let (relus, changees) = c.apprendre_au_calme(&j, &|| true, &|_, _, _| {}).await.unwrap();
    assert_eq!((relus, changees), (1, 2), "un travail relu (l'autre, Kayd l'a déjà jugé), une leçon née puis appliquée");
    let l = coeur::lecons::lecons(&c.mains, "");
    assert_eq!((l[0].sort, l[0].mesure), (coeur::lecons::Sort::Active, Some((0, 1, 1))));
    assert_eq!(c.entreprise.tache(2).unwrap().note, Some(8));
    // La règle et l'Évaluateur se servent de leur propre modèle.
    assert!(recu.lock().unwrap().iter().any(|v| v["model"] == "juge:1b") && recu.lock().unwrap().iter().any(|v| v["model"] == "essai:1b"));
    // Effacée par Kayd : le cas, puis la leçon qui ne venait que de lui.
    c.souvenir_oublier("", l[0].cas[0].0).unwrap();
    assert!(coeur::lecons::lecons(&c.mains, "").is_empty() && c.apprendre.cas_de("", "Chercheur", 9).is_empty());
    assert_eq!(c.apprendre.confiance("", "Chercheur", "chercher"), Confiance::Essai);
}

/// Ce qui vient d'une IA en ligne, d'une source inconnue ou d'avant un redémarrage n'entre jamais dans un entraînement.
#[tokio::test]
async fn l_origine_d_une_reponse_vient_du_programme() {
    let (o, _) = faux(|_| "Parce que la lumière bleue se disperse.".into()).await;
    let (_d, c) = coeur(o, &["appris"]);
    let q = "Pourquoi le ciel est bleu quand il fait beau";
    let r = dire(&c, q, "").await;
    let corr = |rep: &str| coeur::apprendre::evaluer::Correction { demande: q.into(), reponse: rep.into(), bonne: "La diffusion de Rayleigh.".into(), ..Default::default() };
    let id = c.corriger(corr(&r)).unwrap();
    assert!(c.apprendre.cas("", id).unwrap().entrainable());
    let id = c.corriger(corr("Une réponse que JARVIS n'a jamais vue passer.")).unwrap();
    let x = c.apprendre.cas("", id).unwrap();
    assert!(x.sale && !x.entrainable());
    assert!(c.corriger(coeur::apprendre::evaluer::Correction { reponse: r, ..Default::default() }).is_err());
}

/// Un texte collé ne ferme pas toute la conversation à l'apprentissage : la demande suivante, avec la réponse écrite par Kayd, sert.
#[tokio::test]
async fn un_texte_colle_ne_salit_que_sa_demande() {
    let n = std::sync::atomic::AtomicU32::new(0);
    let (o, _) = faux(move |_| format!("Réponse numéro {}.", n.fetch_add(1, std::sync::atomic::Ordering::SeqCst))).await;
    let (_d, c) = coeur(o, &["appris"]);
    let mut fil: Vec<Message> = vec![];
    let mut noter = Vec::new();
    for q in ["De quoi parle ce mail : « Bonjour, votre colis sera livré lundi à l'accueil de la mairie, entre 9 h et 12 h. »".to_string(), "Quelle est la couleur du phare".into()] {
        fil.push(Message { kayd: true, texte: q.clone(), ..Default::default() });
        let l = std::sync::Mutex::new(String::new());
        c.repondre(&Demande { messages: fil.clone(), ..Default::default() }, &|e| if let Evenement::Morceau { texte } = e { l.lock().unwrap().push_str(&texte) }).await;
        let r = l.into_inner().unwrap();
        fil.push(Message { texte: r.clone(), ..Default::default() });
        noter.push((q, r));
    }
    let entre = |i: usize, bonne: &str| { let id = c.corriger(coeur::apprendre::evaluer::Correction { demande: noter[i].0.clone(), reponse: noter[i].1.clone(), correction: "Non.".into(), bonne: bonne.into(), ..Default::default() }).unwrap(); c.apprendre.cas("", id).unwrap() };
    assert!(entre(0, "Un colis.").sale, "la demande contient un texte venu d'ailleurs");
    assert!(entre(1, "").sale, "sans la bonne réponse, rien à apprendre");
    assert!(entre(1, "Rouge.").entrainable());
}

#[tokio::test]
async fn un_chef_refait_vraiment_et_une_correction_arrete_la_suite() {
    let (o, _) = faux(|v| {
        let t = vu(v);
        if t.contains("Découpe le travail") { return json!({ "taches": [{ "agent": "Chercheur", "quoi": "Cherche un vélo", "fin": "", "attend": 0 }, { "agent": "Lecteur", "quoi": "Résume les avis", "fin": "", "attend": 1 }] }).to_string(); }
        if t.contains("Contrôle le travail") { return json!({ "a_refaire": "personne", "raison": "", "resultat": "Le dossier." }).to_string(); }
        "Rouge.".into()
    }).await;
    let (_d, c) = coeur(o, &["appris"]);
    equipe(&c);
    let t = |i| c.entreprise.tache(i).unwrap();
    c.entreprise.confier("Chef Savoir", "Un dossier complet sur les vélos de ville, puis les avis", "Kayd").unwrap();
    c.travailler(&c.mains.arret.jeton(), |_, _| async { Ok(String::new()) }, &|| {}).await;
    c.entreprise.tache_arreter(1).unwrap();
    assert_eq!(t(2).etat, Etat::Arretee);
    // « Refaire » : il répartit de nouveau, au lieu de constater que rien n'a abouti.
    c.entreprise.tache_lancer(1).unwrap();
    travailler(&c).await;
    assert_eq!((t(1).resultat.as_str(), t(1).etat), ("Le dossier.", Etat::AValider));
}

#[tokio::test]
async fn une_version_effacee_d_ollama_ne_bloque_personne() {
    let (o, _) = faux(|_| "Bonjour.".into()).await;
    let (d, c) = coeur(o, &["appris", "entraineur"]);
    let origine = c.modele_local().await.unwrap();
    std::fs::create_dir_all(d.path().join("apprentissage")).unwrap();
    std::fs::write(d.path().join("apprentissage/versions.json"), json!([{ "n": 1, "agent": "Conversation", "origine": origine, "modele": "jarvis-conversation-x:v1", "etat": "active", "reponse_ms": 10 }]).to_string()).unwrap();
    assert!(c.apprendre.version_active("", "Conversation").is_some());
    assert_eq!(dire(&c, "Bonjour toi", "").await, "Bonjour.");
    assert!(c.apprendre.version_active("", "Conversation").is_none());
}
