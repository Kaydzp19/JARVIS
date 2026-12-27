//! La dictée partout : une touche tenue, on parle ; relâchée, le texte s'écrit là où est le curseur. Coupée par défaut.
//! Aucune IA : le texte ne va que dans la fenêtre de devant, par `mains`.

use crate::Etat;
use serde_json::json;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// Le raccourci réservé en ce moment.
static TOUCHE: Mutex<Option<Shortcut>> = Mutex::new(None);
fn touche() -> std::sync::MutexGuard<'static, Option<Shortcut>> { TOUCHE.lock().unwrap_or_else(|p| p.into_inner()) }
fn lire(t: &str) -> Option<Shortcut> { t.replace("Maj", "Shift").parse().ok() }

/// Un réglage à la fois. Séparé de `TOUCHE` : réserver attend le fil de la fenêtre, celui-là même qui lit `TOUCHE` à chaque pression.
static UN: Mutex<()> = Mutex::new(());
/// La touche est-elle vraiment réservée ? Une autre application a pu la prendre avant JARVIS.
pub fn reservee() -> bool { touche().is_some() }

/// Réserve ou rend la touche, d'après les réglages. `permis` : la brique « voix » est allumée.
/// Une touche déjà prise par un autre programme est refusée : l'ancienne reste.
pub fn accorder(app: &AppHandle, permis: bool) -> Result<(), String> {
    let r = app.state::<Etat>().voix.reglages();
    let voulue = if permis && r.dictee { Some(lire(&r.touche_dictee).ok_or("Cette touche n'est pas possible.")?) } else { None };
    let _un = UN.lock().unwrap_or_else(|p| p.into_inner());
    let avant = *touche();
    if avant == voulue { return Ok(()); }
    let g = app.global_shortcut();
    if let Some(n) = voulue { g.register(n).map_err(|_| format!("« {} » est déjà prise par un autre programme : choisis une autre touche.", r.touche_dictee))?; }
    *touche() = voulue;
    if let Some(a) = avant { let _ = g.unregister(a); }
    dire(app, if voulue.is_some() { "pret" } else { "" }, None, None);
    Ok(())
}

/// À appeler pour chaque raccourci reçu. Rend faux si ce n'est pas la touche de dictée.
pub fn raccourci(app: &AppHandle, s: &Shortcut, etat: ShortcutState) -> bool {
    if *touche() != Some(*s) { return false; }
    let voix = app.state::<Etat>().voix.clone();
    if etat == ShortcutState::Released { voix.dictee.relacher(); return true; }
    if let Some(en_cours) = voix.dictee.presser() { let a = app.clone(); std::thread::spawn(move || dicter(&a, en_cours)); }
    true
}

fn dire(app: &AppHandle, etat: &str, message: Option<&str>, texte: Option<&str>) { let _ = app.emit("dictee", json!({ "etat": etat, "message": message, "texte": texte })); }

fn dicter(app: &AppHandle, en_cours: ::voix::dictee::EnCours) {
    let e = app.state::<Etat>();
    if e.mains.profil() == mains::profils::Profil::Jeu { drop(en_cours); return; }
    // Une touche pressée est une demande nouvelle, comme un message écrit : elle lève un STOP passé.
    e.mains.reprendre();
    let r = (|| {
        // Le bandeau d'abord : le micro ne s'ouvre jamais sans que ça se voie.
        let ici = e.mains.dicter().map_err(|r| (r.0, None))?;
        dire(app, "ecoute", None, None);
        let t = e.voix.dicter(&en_cours, &e.mains.arret.jeton(), &|| dire(app, "ecrit", None, None)).map_err(|p| (p.0, None))?;
        if t.is_empty() { return Err(("Je n'ai rien entendu.".to_string(), None)); }
        match ici.ecrire(&t) {
            Ok(true) => Ok(()),
            Ok(false) => { dans_jarvis(app, &t); Ok(()) }
            // Le texte n'est pas perdu : la page peut le montrer. Sauf s'il visait un mot de passe.
            Err(r) => { let garde = (!r.0.contains("mot de passe")).then_some(t); Err((r.0, garde)) }
        }
    })();
    // Prête avant de le dire : une nouvelle pression doit marcher tout de suite.
    drop(en_cours);
    match r { Ok(()) => dire(app, "pret", None, None), Err((m, t)) => dire(app, "pret", Some(&m), t.as_deref()) }
}

/// JARVIS est devant : dans le champ où est le curseur, sinon dans celui de la conversation. Jamais dans un mot de passe.
fn dans_jarvis(app: &AppHandle, texte: &str) {
    let Some(f) = app.get_webview_window("principale") else { return };
    let t = serde_json::to_string(texte).unwrap_or_default().replace('<', "\\u003c").replace('\u{2028}', "\\u2028").replace('\u{2029}', "\\u2029");
    let _ = f.eval(format!("(function(t){{var e=document.activeElement,ok=e&&!e.readOnly&&!e.disabled&&(e.tagName==='TEXTAREA'||e.isContentEditable||e.tagName==='INPUT'&&/^(text|search|url)$/.test(e.type));\
        if(!ok)window.dispatchEvent(new CustomEvent('jarvis-dictee',{{detail:t}}));else document.execCommand('insertText',false,t);}})({t})"));
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri_plugin_global_shortcut::{Code, Modifiers};
    #[test]
    fn chaque_touche_permise_est_un_raccourci() {
        assert_eq!(lire("Ctrl+Alt+D"), Some(Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyD)));
        assert_eq!(lire("Ctrl+Maj+9"), Some(Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Digit9)));
        for k in ('A'..='Z').map(|c| c.to_string()).chain((0..=9).map(|n| n.to_string())).chain((1..=24).map(|n| format!("F{n}"))) {
            if let Ok(t) = ::voix::dictee::touche(&format!("Ctrl+Maj+{k}")) { assert!(lire(&t).is_some(), "{t}"); }
        }
    }
}
