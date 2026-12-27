//! Les vidéos que Kayd range dans une playlist YouTube non répertoriée. Lue par son lien, sans compte ni clé, avec yt-dlp.
//! Seuls les titres sont lus ici ; les sous-titres d'une vidéo, seulement quand il la choisit.

use chrono::{DateTime, Duration, Local};
use coeur::Panne;
use mains::{video, Jeton, Mains};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Video { pub id: String, pub titre: String, pub chaine: String, /** Kayd l'a ouverte ou écartée. */ pub vue: bool }
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Donnees { lien: String, titre: String, videos: Vec<Video>, lu: Option<DateTime<Local>>, essai: Option<DateTime<Local>>, panne: String }

pub struct Youtube { mains: Arc<Mains>, fichier: PathBuf, donnees: Mutex<Donnees>, un: Mutex<()> }

impl Youtube {
    pub fn ouvrir(mains: &Arc<Mains>) -> Self {
        let fichier = mains.dossiers().racine.join("youtube.json");
        Youtube { donnees: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier, mains: mains.clone(), un: Mutex::default() }
    }
    fn lire_donnees<T>(&self, f: impl FnOnce(&Donnees) -> T) -> T { f(&self.donnees.lock().unwrap_or_else(|p| p.into_inner())) }
    fn changer<T>(&self, f: impl FnOnce(&mut Donnees) -> Result<T, Panne>) -> Result<T, Panne> {
        let mut g = self.donnees.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        let r = f(&mut n)?;
        mains::ecrire_json(&self.fichier, &n).map_err(|e| Panne(e.0))?;
        *g = n;
        Ok(r)
    }
    /// Les dernières ajoutées d'abord.
    pub fn youtube_vue(&self) -> Value {
        self.lire_donnees(|d| json!({ "lien": d.lien, "titre": d.titre, "videos": d.videos.iter().rev().collect::<Vec<_>>(), "nouvelles": d.videos.iter().filter(|v| !v.vue).count(), "lu": d.lu.map(|t| t.timestamp_millis()), "panne": d.panne, "programme": mains::programmes::trouver(mains::programmes::Programme::YtDlp).is_some() }))
    }
    /// Un lien vide oublie tout. Un autre lien repart de zéro.
    pub fn youtube_regler(&self, lien: &str) -> Result<(), Panne> {
        let n = if lien.trim().is_empty() { None } else { Some(video::numero_playlist(lien).ok_or(Panne::de("Ce lien n'est pas une playlist YouTube. Il ressemble à : https://youtube.com/playlist?list=…"))?) };
        let l = n.map(|n| format!("https://www.youtube.com/playlist?list={n}")).unwrap_or_default();
        self.changer(|d| { if d.lien != l { *d = Donnees { lien: l, ..Default::default() }; } Ok(()) })
    }
    pub fn regle(&self) -> bool { self.lire_donnees(|d| !d.lien.is_empty()) }
    /// Toutes les 6 heures au plus, et seulement si un lien est donné.
    pub fn du(&self) -> bool { self.lire_donnees(|d| !d.lien.is_empty() && d.essai.is_none_or(|t| Local::now() - t > Duration::hours(6))) }
    /// Relit la playlist et rend les vidéos nouvelles. Bloquant (quelques secondes) : à lancer dans son propre fil.
    pub fn youtube_lire(&self, j: &Jeton) -> Result<Vec<Video>, Panne> {
        let _un = self.un.lock().unwrap_or_else(|p| p.into_inner());
        let lien = self.lire_donnees(|d| d.lien.clone());
        if lien.is_empty() { return Err(Panne::de("Colle d'abord le lien de ta playlist.")); }
        let r = video::playlist(&lien, j);
        self.changer(|d| {
            // Le lien a changé pendant la lecture : cette réponse n'est plus la bonne.
            if d.lien != lien { return Err(Panne::de("La playlist a changé pendant la lecture : recommence.")); }
            d.essai = Some(Local::now());
            Ok(match r {
                Ok((titre, l)) => {
                    let (mut nouvelles, mut videos) = (Vec::new(), Vec::new());
                    for v in l {
                        let vue = d.videos.iter().find(|x| x.id == v.id).map(|x| x.vue);
                        let v = Video { id: v.id, titre: v.titre, chaine: v.chaine, vue: vue.unwrap_or(false) };
                        if vue.is_none() { nouvelles.push(v.clone()); }
                        videos.push(v);
                    }
                    (d.titre, d.videos, d.lu) = (titre, videos, d.essai);
                    d.panne.clear();
                    Ok(nouvelles)
                }
                Err(p) => { d.panne = p.0.clone(); Err(Panne(p.0)) }
            })
        })?
    }
    pub fn youtube_marquer(&self, id: &str, vue: bool) -> Result<(), Panne> { self.changer(|d| { d.videos.iter_mut().find(|v| v.id == id).ok_or(Panne::de("Cette vidéo n'est plus dans la playlist."))?.vue = vue; Ok(()) }) }
    /// Les sous-titres d'une vidéo de la playlist, par le même chemin qu'un lien collé. La vidéo est alors marquée comme vue.
    pub fn youtube_sous_titres(&self, id: &str, j: &Jeton) -> Result<PathBuf, Panne> {
        if !self.lire_donnees(|d| d.videos.iter().any(|v| v.id == id)) { return Err(Panne::de("Cette vidéo n'est plus dans la playlist.")); }
        let f = video::sous_titres(&format!("https://youtu.be/{id}"), &self.mains.dossiers().racine.join("video"), j).map_err(|p| Panne(p.0))?;
        self.youtube_marquer(id, true)?;
        Ok(f)
    }
}
