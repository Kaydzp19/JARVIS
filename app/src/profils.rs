//! Les profils du PC, demandés par un bouton ou un raccourci du Bureau (`--profil jeu`).

use crate::Etat;
use mains::profils::{Effet, Profil};
use tauri::{AppHandle, Emitter, Manager};

/// Le profil écrit dans une ligne de commande, s'il y en a un.
pub fn dans(arguments: &[String]) -> Option<Profil> {
    arguments.iter().skip_while(|a| *a != "--profil").nth(1).and_then(|p| Profil::de(p))
}

pub async fn appliquer(app: &AppHandle, p: Profil) -> Result<Vec<Effet>, String> {
    let e = app.state::<Etat>();
    // L'IA lâche la carte avant que le PC change de régime.
    let ia = e.coeur.suivre_profil(p).await;
    let m = e.mains.clone();
    let mut l = tauri::async_runtime::spawn_blocking(move || m.changer_profil(p)).await.map_err(|_| "Changement interrompu.")?.map_err(|r| r.0)?;
    l.push(Effet { quoi: "IA", fait: ia.is_none(), detail: ia.unwrap_or_else(|| match p { Profil::Jeu => "en pause, mémoire graphique rendue".into(), Profil::Mixte => format!("limitée à {} %", 100 - e.coeur.reglages().part_jeu), _ => "libre".into() }) });
    *e.effets.lock().unwrap_or_else(|p| p.into_inner()) = l.clone();
    let _ = app.emit("profil", p);
    Ok(l)
}
