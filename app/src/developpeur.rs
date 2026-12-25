//! Le Développeur côté application : le bac isolé où vivent les widgets fabriqués, et ses essais.

use crate::Etat;
use coeur::developpeur::{activer, carnet, contenu, essaye, projet_ajouter, projet_regler, Essai, Genre};
use coeur::entreprise::Tache;
use coeur::Panne;
use mains::atelier::Tests;
use mains::Jeton;
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Duration;
use tauri::http::{Request, Response};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::DialogExt;

/// Tauri tient les protocoles de l'application pour « internes » : ce qui protège, c'est ce qui suit (aucune sortie, origine nulle,
/// canal de message de Windows retiré) et la clé d'appel, que seule la page principale reçoit. La CI l'attaque (« Bac isolé »).
/// Le bac n'a rien : ni réseau, ni fichiers, ni autre page, ni accès à JARVIS. Seulement son propre code.
const REGLES: &str = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'; webrtc 'block'; sandbox allow-scripts";
/// Chargé avant le widget : il retire ce qui pourrait parler dehors, et ouvre le seul passage, vers la page de JARVIS.
const AVANT: &str = r#"<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><style>html{color-scheme:dark}body{margin:0;padding:8px;background:transparent;color:#EAF5FF;font:18px/1.4 Rajdhani,'Segoe UI',sans-serif}</style><script>(function(){
'use strict';var haut=window.parent,dire=function(x){haut.postMessage(x,'*');},suite=[],dernier=null;
['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel','WebTransport','WebSocket','EventSource','chrome'].forEach(function(n){try{Object.defineProperty(window,n,{value:undefined,writable:false,configurable:false});}catch(e){}});
window.addEventListener('error',function(e){dire({bac:'erreur',texte:String(e.message)});});
window.addEventListener('unhandledrejection',function(e){dire({bac:'erreur',texte:String(e.reason)});});
document.addEventListener('securitypolicyviolation',function(e){dire({bac:'erreur',texte:'Sortie du bac refusée : '+e.violatedDirective});});
window.addEventListener('message',function(e){if(e.source!==haut||!e.data||e.data.bac!=='donnees')return;dernier=e.data.d;suite.forEach(function(f){f(dernier);});});
Object.defineProperty(window,'jarvis',{value:Object.freeze({sur:function(f){suite.push(f);if(dernier)f(dernier);},carte:function(c){dire({bac:'carte',valeur:String(c&&c.valeur!=null?c.valeur:''),unite:String(c&&c.unite||''),ligne:String(c&&c.ligne||'')});}})});
window.addEventListener('load',function(){setTimeout(function(){var b=document.body,v=document.createTreeWalker(b,NodeFilter.SHOW_TEXT),texte='',x;while((x=v.nextNode()))if(!/^(SCRIPT|STYLE)$/.test(x.parentNode.nodeName))texte+=x.data;
dire({bac:'pret',hauteur:Math.ceil(b.scrollHeight),large:document.documentElement.scrollWidth>innerWidth+2,vide:!texte.trim()&&!b.querySelector('svg,canvas')});},600);});
})();</script></head><body>"#;

/// `bac://localhost/<widget>/<version>` : rien d'autre n'est servi.
pub fn servir(app: &AppHandle, q: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let refus = |c: u16| Response::builder().status(c).body(Vec::new()).unwrap_or_default();
    let mut m = q.uri().path().trim_matches('/').split('/').map(|x| x.parse::<u64>().ok());
    let (Some(Some(id)), Some(Some(n)), None) = (m.next(), m.next(), m.next()) else { return refus(404) };
    let Some(e) = app.try_state::<Etat>() else { return refus(503) };
    let Some((Genre::Widget, t)) = contenu(&e.mains, id, n as u32) else { return refus(404) };
    Response::builder().header("Content-Type", "text/html; charset=utf-8").header("Content-Security-Policy", REGLES).header("X-Content-Type-Options", "nosniff").header("Cache-Control", "no-store")
        .body(format!("{AVANT}{t}</body></html>").into_bytes()).unwrap_or_default()
}

pub async fn travailler(app: &AppHandle, t: &Tache, j: &Jeton) -> Result<String, Panne> {
    let c = app.state::<Etat>().coeur.clone();
    let (a, c2) = (app.clone(), c.clone());
    let essayer = move |id: u64, n: u32| {
        let (app, c) = (a.clone(), c2.clone());
        Box::pin(async move {
            let _ = app.emit("fabrique-essai", json!({ "id": id, "n": n }));
            for _ in 0..60 {
                tokio::time::sleep(Duration::from_millis(300)).await;
                let k = carnet(&c.mains);
                let v = k.fabriques.iter().find(|f| f.id == id).and_then(|f| f.versions.iter().find(|v| v.n == n))?;
                if v.essai != Essai::AFaire { return Some(v.erreurs.clone()); }
            }
            None
        }) as std::pin::Pin<Box<dyn std::future::Future<Output = Option<Vec<String>>> + Send>>
    };
    let a = app.clone();
    c.developper(t, j, &essayer, &move |x| { let _ = a.emit("fabrique-etape", x); }).await
}

#[derive(Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Geste {
    /// « Widget », « Apparence », « Fabrique 3 » ou « Projet : nom ».
    Demander { texte: String, endroit: String },
    ProjetAjouter,
    ProjetRegler { nom: String, tests: Option<Tests> },
    Essaye { id: u64, n: u32, erreurs: Vec<String> },
    Activer { id: u64, n: Option<u32> },
    Tester { tache: u64 },
}

/// Hors du fil de l'interface : une fenêtre de Windows peut attendre longtemps.
pub fn geste(app: &AppHandle, g: Geste) -> Result<Value, String> {
    let e = app.state::<Etat>();
    let m = &e.mains;
    let r = match g {
        Geste::Demander { texte, endroit } => { m.reprendre(); e.coeur.entreprise.au_developpeur(&texte, &endroit).map(|id| json!(id)) }
        Geste::ProjetAjouter => match app.dialog().file().set_title("Le dossier d'un projet de code (un dépôt Git)").blocking_pick_folder().and_then(|d| d.into_path().ok()) { None => Ok(Value::Null), Some(d) => projet_ajouter(m, &d).map(|_| Value::Null) },
        Geste::ProjetRegler { nom, tests } => projet_regler(m, &nom, tests).map(|_| Value::Null),
        Geste::Essaye { id, n, erreurs } => essaye(m, id, n, erreurs).map(|_| Value::Null),
        Geste::Activer { id, n } => activer(m, id, n).map(|_| Value::Null),
        Geste::Tester { tache } => { m.reprendre(); e.coeur.developpeur_tester(tache, &m.arret.jeton()).map(|b| json!(b)) }
    };
    crate::entreprise::avancer(app);
    r.map_err(|p| p.0)
}
/// Tout le carnet, avec la feuille de l'apparence choisie.
pub fn vue(app: &AppHandle) -> Value {
    let e = app.state::<Etat>();
    let c = carnet(&e.mains);
    let style = c.fabriques.iter().find(|f| f.genre == Genre::Apparence && f.active.is_some()).and_then(|f| contenu(&e.mains, f.id, f.active?)).map(|x| x.1);
    json!({ "carnet": c, "apparence": style, "claude": e.coeur.reglages().claude_actif && coeur::claude::installe() })
}
/// Le texte d'une feuille d'apparence, pour l'essayer. Un widget ne sort jamais d'ici : il vit dans le bac.
pub fn feuille(app: &AppHandle, id: u64, n: u32) -> Option<String> { contenu(&app.state::<Etat>().mains, id, n).filter(|x| x.0 == Genre::Apparence).map(|x| x.1) }
