//! D'une version à l'autre : ce qui change dans les données de Kayd, après la sauvegarde (voir `mains::passage`).

use mains::Refus;
use serde_json::{json, Value};
use std::path::Path;

/// Un fichier illisible n'est jamais touché : il est gardé tel quel, et la conversion continue avec le reste.
pub fn vers_0_3(racine: &Path) -> Result<Vec<String>, Refus> {
    let mut dit = Vec::new();
    let f = racine.join("modeles.json");
    if let Some(mut c) = mains::lire_json::<crate::modeles::Carte>(&f) {
        let n = crate::vitesse::alleger(&mut c);
        if n > 0 {
            mains::ecrire_json(&f, &c)?;
            dit.push("Tes modèles sont réglés pour répondre vite : leur mémoire tient sur ta carte, et ils ne réfléchissent plus en silence. Tu peux le changer dans « Modèles ».".into());
        }
    }
    Ok(dit)
}

/// De la 0.3 à la 0.4 : « Santé et Sport » et « Coach maxxing » deviennent « Coach », et les corrections prennent leur place dans le tiroir commun.
/// Qui vient de la 0.2 passe d'abord par la 0.3.
pub fn vers_0_4(racine: &Path) -> Result<Vec<String>, Refus> {
    let mut dit = if mains::lire_json::<String>(&racine.join("version.json")).is_some_and(|v| v.starts_with("0.3")) { Vec::new() } else { vers_0_3(racine)? };
    let f = racine.join("entreprise.json");
    if let Some(mut v) = mains::lire_json::<Value>(&f) {
        let avant = v.clone();
        let (reunis, renommes) = equipe(&mut v);
        // Les routines, les leçons et les corrections suivent leur agent.
        if reunis || !renommes.is_empty() {
            for f in ["automates.json", "lecons.json", "corrections.json"] {
                let f = racine.join(f);
                if let Some(mut x) = mains::lire_json::<Value>(&f) { let avant = x.clone(); suivre(&mut x, &renommes); if x != avant { mains::ecrire_json(&f, &x)?; } }
            }
        }
        if v != avant { mains::ecrire_json(&f, &v)?; }
        paliers(racine, &v)?;
        if reunis { dit.push("« Santé et Sport » et « Coach maxxing » ne font plus qu'un agent : « Coach ». Ses données n'ont pas bougé.".into()); }
        for (a, b) in renommes { dit.push(format!("Ton agent « {a} » s'appelle maintenant « {b} » : ce nom est devenu celui d'une partie de JARVIS.")); }
    }
    let n = souvenirs(racine)?;
    if n > 0 { dit.push(if n > 1 { format!("Tes {n} corrections déjà faites sont dans « Ce que j'ai appris ».") } else { "Ta correction déjà faite est dans « Ce que j'ai appris ».".into() }); }
    if sans_reveil(racine)? { dit.push("JARVIS ne réveille plus ton PC la nuit : il range tes notes et cherche une idée quand le PC est libre. L'idée t'attend à l'allumage.".into()); }
    let f = racine.join("ia.json");
    if let Some(mut v) = mains::lire_json::<Value>(&f) {
        // La règle est maintenant appliquée seule quand son essai est meilleur, et se retire d'un clic.
        if v["liberte"] == "proposer" { v["liberte"] = json!("appliquer"); mains::ecrire_json(&f, &v)?; }
    }
    Ok(dit)
}
/// Le réveil de 23 h 55 et la plage de nuit n'existent plus. Le travail lui-même reste allumé ou coupé, comme Kayd l'avait choisi.
fn sans_reveil(racine: &Path) -> Result<bool, Refus> {
    let f = racine.join("ia.json");
    let Some(mut v) = mains::lire_json::<Value>(&f) else { return Ok(false) };
    let Some(o) = v.as_object_mut() else { return Ok(false) };
    if o.remove("nuit_reveil").is_none() { return Ok(false); }
    let actif = v["nuit_active"] == true;
    mains::ecrire_json(&f, &v)?;
    Ok(actif)
}
fn nouveau(n: &str, noms: &[(String, String)]) -> Option<String> { if ANCIENS.contains(&n) { Some(crate::entreprise::COACH.into()) } else { noms.iter().find(|x| x.0 == n).map(|x| x.1.clone()) } }
/// Le nom d'agent écrit dans chaque champ « agent », où qu'il soit.
fn suivre(v: &mut Value, noms: &[(String, String)]) {
    match v {
        Value::Array(l) => l.iter_mut().for_each(|x| suivre(x, noms)),
        Value::Object(o) => for (k, x) in o { if k == "agent" { if let Some(n) = x.as_str().and_then(|n| nouveau(n, noms)) { *x = json!(n); } } else { suivre(x, noms); } },
        _ => {}
    }
}
const ANCIENS: [&str; 2] = ["Santé et Sport", "Coach maxxing"];
/// (les deux coachs ont-ils laissé des traces, les agents de Kayd qui changent de nom)
fn equipe(v: &mut Value) -> (bool, Vec<(String, String)>) {
    use crate::entreprise::{reserve, COACH};
    let Some(o) = v.as_object_mut() else { return (false, vec![]) };
    // 1. Un agent de Kayd qui porte un nom devenu réservé.
    let mut noms: Vec<(String, String)> = Vec::new();
    if let Some(a) = o.get("agents").and_then(Value::as_object) {
        for (n, x) in a { if x["embauche"] == true && reserve(n) { let mut k = format!("{n} perso"); let mut i = 2; while a.contains_key(&k) { k = format!("{n} perso {i}"); i += 1; } noms.push((n.clone(), k)); } }
    }
    // 2. Les deux coachs : la fiche gardée est celle de Kayd, avec le réglage le plus prudent des deux.
    let mut touche = false;
    for bloc in ["agents", "avant", "origines"] {
        let Some(a) = o.get_mut(bloc).and_then(Value::as_object_mut) else { continue };
        for (de, vers) in &noms { if let Some(mut x) = a.remove(de) { x["nom"] = json!(vers); a.insert(vers.clone(), x); } }
        let vieux: Vec<Value> = ANCIENS.iter().filter_map(|n| a.remove(*n)).collect();
        touche |= !vieux.is_empty();
        if bloc == "origines" { continue; }
        if let Some(mut c) = vieux.first().cloned() {
            c["nom"] = json!(COACH);
            c["service"] = json!("Vie");
            let rang = |r: &Value| match r.as_str() { Some("jamais") => 2, Some("demander") => 1, _ => 0 };
            if let Some(r) = vieux.iter().map(|x| x["reglage"].clone()).max_by_key(rang) { if !r.is_null() { c["reglage"] = r; } }
            c["pause"] = json!(vieux.iter().any(|x| x["pause"] == true));
            // Deux rôles écrits par Kayd se suivent ; celui de JARVIS d'avant laisse la place au nouveau.
            let siens: Vec<&str> = vieux.iter().filter_map(|x| x["role"].as_str()).filter(|r| !r.starts_with("Fait le point sur le sommeil, l'énergie, la récup") && !r.starts_with("Fait le point sur les objectifs et propose")).collect();
            c["role"] = json!(if siens.is_empty() { "Fait le point sur le sommeil, l'énergie, les séances de sport et les objectifs, et propose un plan réaliste. Pas un avis médical.".to_string() } else { siens.join(" ") });
            a.insert(COACH.into(), c);
        }
    }
    let nouveau = |n: &str| nouveau(n, &noms);
    for bloc in ["taches", "aiguillages"] { for t in o.get_mut(bloc).and_then(Value::as_array_mut).into_iter().flatten() { if let Some(n) = t["agent"].as_str().and_then(nouveau) { touche |= n == COACH; t["agent"] = json!(n); } } }
    // 3. Le temps passé s'additionne.
    for s in o.get_mut("mesures").and_then(Value::as_object_mut).into_iter().flat_map(|m| m.values_mut()).filter_map(Value::as_object_mut) {
        let l: Vec<(String, Value)> = s.keys().filter_map(|k| nouveau(k).map(|n| (k.clone(), n))).collect::<Vec<_>>().into_iter().filter_map(|(k, n)| s.remove(&k).map(|v| (n, v))).collect();
        for (n, v) in l { let x = s.entry(n).or_insert(json!({})); for c in ["appels", "ms", "jetons"] { x[c] = json!(x[c].as_u64().unwrap_or(0) + v[c].as_u64().unwrap_or(0)); } x["forfait"] = json!(x["forfait"].as_f64().unwrap_or(0.0) + v["forfait"].as_f64().unwrap_or(0.0)); }
    }
    // 4. Les services de la 0.4 ; un service inventé par Kayd ne bouge pas.
    for a in o.get_mut("agents").and_then(Value::as_object_mut).into_iter().flat_map(|a| a.values_mut()).filter(|a| a["embauche"] == true) {
        let s = match a["service"].as_str().unwrap_or("") { "Documents" | "Recherche" | "Études" | "Réseaux" => "Savoir", "Qualité" | "Divers" => crate::orchestrateur::service_pour(a["nom"].as_str().unwrap_or(""), a["role"].as_str().unwrap_or("")), "Trading" => "Business", _ => continue };
        a["service"] = json!(s);
    }
    (touche, noms)
}
/// Un agent que Kayd avait mis sur « Auto » agissait déjà seul : il commence Confirmé (il agit, tout est relu). Les autres commencent à l'Essai.
fn paliers(racine: &Path, v: &Value) -> Result<(), Refus> {
    use crate::apprendre::niveaux::{Confiance, Palier, Paliers, FICHIER};
    let f = racine.join("apprentissage").join(FICHIER);
    if f.is_file() { return Ok(()); }
    let mut l = Paliers::new();
    for a in v["agents"].as_object().into_iter().flat_map(|a| a.values()).filter(|a| a["embauche"] == true && a["reglage"] == "auto" && a["projet"].as_str().is_none_or(str::is_empty)) {
        if let Some(n) = a["nom"].as_str() { l.entry(n.into()).or_default().insert("*".into(), Palier { niveau: Confiance::Confirme, histoire: vec![(chrono::Local::now().to_rfc3339(), Confiance::Confirme, "Tu l'avais déjà laissé agir seul".into())], ..Default::default() }); }
    }
    if l.is_empty() { Ok(()) } else { mains::ecrire_json(&f, &l) }
}
/// Les leçons et les corrections d'avant. Personne n'avait noté d'où venait la réponse : elles servent de leçons, jamais d'entraînement.
fn souvenirs(racine: &Path) -> Result<usize, Refus> {
    let (fl, fc) = (racine.join("lecons.json"), racine.join("corrections.json"));
    let (lecons, corrections): (Option<Vec<Value>>, Option<Vec<Value>>) = (mains::lire_json(&fl), mains::lire_json(&fc));
    if lecons.is_none() && corrections.is_none() { return Ok(0); }
    let dossier = racine.join("apprentissage");
    // Un passage coupé en route a pu laisser des leçons neuves : les anciennes les rejoignent, elles ne sont jamais ignorées.
    let fl_neuf = dossier.join("lecons.json");
    let deja: Vec<crate::lecons::Lecon> = if fl_neuf.is_file() { mains::lire_json(&fl_neuf).ok_or(Refus("tes leçons sont illisibles.".into()))? } else { vec![] };
    let dit = |e: String| Refus(e);
    let mut b = crate::apprendre::ouvrir_base(&dossier).map_err(|p| dit(p.0))?;
    let x = b.transaction().map_err(|e| dit(e.to_string()))?;
    x.execute("DELETE FROM cas WHERE source='0.3'", []).map_err(|e| dit(e.to_string()))?;
    let poser = |c: &Value, lu: bool| -> Result<Option<u64>, Refus> {
        let t = |k: &str| c[k].as_str().unwrap_or("").to_string();
        if crate::apprendre::sans_secret(&[&t("demande"), &t("reponse"), &t("correction")]).is_err() { return Ok(None); }
        x.execute("INSERT INTO cas(t,agent,genre,demande,reponse,correction,origine,origine_bonne,sale,lu,source) VALUES(?1,?2,?3,?4,?5,?6,'inconnue','inconnue',1,?7,'0.3')", rusqlite::params![t("t"), t("agent"), crate::apprendre::genre(&t("demande"), false), t("demande"), t("reponse"), t("correction"), lu]).map_err(|e| dit(e.to_string()))?;
        Ok(Some(x.last_insert_rowid() as u64))
    };
    let mut n = 0;
    let mut neuves = Vec::new();
    for mut l in lecons.unwrap_or_default() {
        let mut cas = Vec::new();
        for c in l["cas"].as_array().cloned().unwrap_or_default() { if let Some(i) = poser(&c, true)? { n += 1; cas.push(json!([i, c["t"]])); } }
        l["cas"] = json!(cas);
        neuves.push(l);
    }
    for c in corrections.unwrap_or_default() { if poser(&c, false)?.is_some() { n += 1; } }
    // Relues avant de remplacer : une leçon illisible arrête tout, et les anciens fichiers restent.
    let mut neuves: Vec<crate::lecons::Lecon> = serde_json::from_value(json!(neuves)).map_err(|e| dit(format!("une leçon est illisible : {e}")))?;
    for mut l in deja {
        if neuves.iter().any(|x| x.agent == l.agent && x.regle == l.regle) { continue; }
        if neuves.iter().any(|x| x.id == l.id) { l.id = neuves.iter().map(|x| x.id).max().unwrap_or(0) + 1; }
        neuves.push(l);
    }
    x.commit().map_err(|e| dit(e.to_string()))?;
    drop(b);
    mains::ecrire_json(&dossier.join("lecons.json"), &neuves)?;
    for f in [fl, fc] { for f in [f.with_extension("avant"), f] { let _ = std::fs::remove_file(f); } }
    Ok(n)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn la_0_2_garde_tout_et_devient_rapide() {
        let d = tempfile::tempdir().unwrap();
        std::fs::write(d.path().join("modeles.json"), r#"{"miens":[{"cle":"ollama:essai:12b","octets":8,"vision":true,"reglages":{"contexte":131072,"reflexion":"auto","temperature":0.7},"essai":null}],"serveurs":[],"roles":{"conversation":"ollama:essai:12b","images":"","recherche":"","nuit":"","relecture":""},"regles":[],"examen":{"questions":[],"resultats":[]}}"#).unwrap();
        std::fs::write(d.path().join("entreprise.json"), r#"{"agents":[{"nom":"À moi"}]}"#).unwrap();
        let r = mains::passage::passer(d.path(), "0.3.0", vers_0_3).unwrap().unwrap();
        assert!(r.contains("répondre vite"), "{r}");
        let c: crate::modeles::Carte = mains::lire_json(&d.path().join("modeles.json")).unwrap();
        assert_eq!((c.roles.conversation.as_str(), c.miens[0].reglages.contexte, c.miens[0].reglages.temperature), ("ollama:essai:12b", 0, 0.7));
        assert!(std::fs::read_to_string(d.path().join("entreprise.json")).unwrap().contains("À moi"));
    }
    /// Tout ce que Kayd avait dans la 0.3 se retrouve dans la 0.4 : agents, tâches, temps passé, leçons, corrections.
    #[test]
    fn la_0_3_garde_tout_dans_la_0_4() {
        let d = tempfile::tempdir().unwrap();
        let r = d.path();
        let ecrire = |f: &str, t: &str| std::fs::write(r.join(f), t).unwrap();
        ecrire("version.json", "\"0.3.0\"");
        ecrire("ia.json", r#"{"liberte":"proposer","langue":"en","nuit_active":true,"nuit_reveil":true}"#);
        ecrire("lecons.json", r#"[{"id":4,"agent":"Conversation","regle":"Va droit au but.","sort":"active","cas":[{"t":"2026-12-01T10:00:00+01:00","agent":"Conversation","demande":"Pourquoi ?","reponse":"Bonjour !","correction":"Trop long"}],"mesure":[1,3,3],"raison":"","depuis":"2026-12-02T10:00:00+01:00"}]"#);
        ecrire("corrections.json", r#"[{"t":"2026-12-05T10:00:00+01:00","agent":"Rêveur","demande":"Notes : a","reponse":"Idée","correction":"Déjà fait"}]"#);
        ecrire("entreprise.json", r#"{"agents":{
            "Santé et Sport":{"nom":"Santé et Sport","service":"Vie","role":"Regarde surtout mon sommeil.","outils":[],"moteur":"interne","reglage":"auto"},
            "Coach maxxing":{"nom":"Coach maxxing","service":"Vie","role":"Fait le point sur les objectifs et propose un scénario réaliste quand tu en crées un.","outils":[],"moteur":"interne","reglage":"demander","pause":true},
            "Coach":{"nom":"Coach","service":"Divers","role":"Mon ancien entraîneur de vélo à moi.","outils":[],"moteur":"ia","reglage":"auto","embauche":true},
            "Chercheur":{"nom":"Chercheur","service":"Divers","role":"Cherche et compare des informations.","outils":["notes"],"moteur":"ia","reglage":"demander","embauche":true}},
            "taches":[{"id":7,"agent":"Santé et Sport","quoi":"Fais le point","pourquoi":"","ou":"","comment":"","fin":"","apres":"","par":"Kayd","ordre":"x","attend":null,"etat":"faite","cree":"2026-12-05T10:00:00+01:00","fini":"2026-12-05T10:01:00+01:00"}],
            "aiguillages":[{"phrase":"mon vélo","agent":"Coach","quand":"2026-12-05T10:00:00+01:00"}],"prochain":7,
            "mesures":{"2026-11-30":{"Santé et Sport":{"appels":2,"ms":10,"jetons":5,"forfait":0.0},"Coach maxxing":{"appels":3,"ms":20,"jetons":5,"forfait":0.0}}}}"#);
        ecrire("automates.json", r#"{"prochain":2,"automates":[{"id":1,"nom":"Point","faire":[{"type":"agent","agent":"Coach","texte":"Point vélo"},{"type":"agent","agent":"Coach maxxing","texte":"Point"}]}]}"#);
        let dit = mains::passage::passer(r, "0.4.0", vers_0_4).unwrap().unwrap();
        let routines = std::fs::read_to_string(r.join("automates.json")).unwrap();
        assert!(routines.contains("Coach perso") && !routines.contains("Coach maxxing") && routines.contains("\"Coach\""), "{routines}");
        assert!(dit.contains("Coach") && dit.contains("Coach perso") && dit.contains("2 corrections"), "{dit}");
        let m = std::sync::Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: r.into() }));
        let b = std::sync::Arc::new(crate::briques::Briques::ouvrir(&m));
        for i in ["sante", "maxxing"] { b.regler(i, true).unwrap(); }
        let e = crate::entreprise::Entreprise::ouvrir(m.clone(), b);
        let c = e.agent("Coach").unwrap();
        assert_eq!((c.role.as_str(), c.reglage, c.pause, c.moteur), ("Regarde surtout mon sommeil.", crate::entreprise::Reglage::Demander, true, crate::entreprise::Moteur::Interne));
        assert!(!c.fiche.regles.is_empty() && e.agents().iter().filter(|a| a.nom == "Coach").count() == 1);
        assert_eq!((e.agent("Coach perso").unwrap().role, e.agent("Chercheur").unwrap().service), ("Mon ancien entraîneur de vélo à moi.".into(), "Savoir".into()));
        assert_eq!((e.tache(7).unwrap().agent, e.aiguillages_pour("mon vélo")[0].agent.clone()), ("Coach".into(), "Coach perso".into()));
        let v: Value = mains::lire_json(&r.join("entreprise.json")).unwrap();
        assert_eq!(v["mesures"]["2026-11-30"]["Coach"]["appels"], 5);
        let a = crate::apprendre::Apprendre::ouvrir(m.clone());
        assert_eq!((a.confiance("", "Coach perso", "ecrire"), a.confiance("", "Chercheur", "ecrire")), (crate::apprendre::niveaux::Confiance::Confirme, crate::apprendre::niveaux::Confiance::Essai));
        let l = crate::lecons::lecons(&m, "");
        assert_eq!((l.len(), l[0].id, l[0].cas.len(), a.a_ranger("").len(), a.cas("", l[0].cas[0].0).unwrap().entrainable()), (1, 4, 1, 1, false));
        assert!(crate::lecons::consigne(&m, "", "Conversation").contains("Va droit au but") && !r.join("lecons.json").exists());
        let ia: Value = mains::lire_json(&r.join("ia.json")).unwrap();
        assert_eq!((&ia["liberte"], &ia["nuit_active"], ia.get("nuit_reveil"), &ia["langue"]), (&json!("appliquer"), &json!(true), None, &json!("en")));
        assert!(dit.contains("quand le PC est libre") && !sans_reveil(r).unwrap(), "une seule fois : {dit}");
        assert!(mains::passage::passer(r, "0.4.1", |_| panic!("une seule fois")).is_none());
    }
}
