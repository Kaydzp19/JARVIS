//! Kayd est-il là ? Trois états : absent (le PC est libre), utilisé, jeu. Tout travail long le demande ici avant de continuer.
//!
//! Mesuré avec les fonctions officielles de Windows : dernière touche (`GetLastInputInfo`, qui ne voit pas une manette),
//! écran tenu allumé par une vidéo (`CallNtPowerInformation`), plein écran (`SHQueryUserNotificationState`), programme au premier plan.
//! Rien n'est gardé ni écrit au journal : les noms des programmes vus restent en mémoire, un quart d'heure au plus.

use crate::profils::Profil;
use crate::{rangement, Refus};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Etat { Absent, #[default] Utilise, Jeu }

/// Pourquoi cet état : la page le dit avec ses mots.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Cause { /** Personne n'a rien touché depuis assez longtemps. */ Calme, Activite, Video, PleinEcran, /** Un jeu est ouvert, mais Kayd ne veut pas de pause. */ JeuPermis, Jeu, /** Le profil Jeu, choisi à la main. */ Choisi, #[default] SansMesure }

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Reglages {
    /// Sans souris ni clavier depuis ce temps, ni vidéo ni jeu : le PC est libre.
    pub minutes: u32,
    /// Un jeu ouvert met l'IA du PC en pause.
    pub jeu_auto: bool,
    /// Noms de programmes ajoutés par Kayd.
    pub jeux: Vec<String>,
    /// Ceux qui ressemblent à un jeu, et n'en sont pas.
    pub pas_jeux: Vec<String>,
    /// Pendant un entraînement, le jour, le PC ne se met pas en veille.
    pub rester_eveille: bool,
}
impl Default for Reglages { fn default() -> Self { Reglages { minutes: 10, jeu_auto: true, jeux: vec![], pas_jeux: vec![], rester_eveille: false } } }
impl Reglages {
    pub fn sains(mut self) -> Self {
        self.minutes = self.minutes.clamp(1, 240);
        let propre = |l: Vec<String>| { let mut l: Vec<String> = l.iter().map(|n| nom(n)).filter(|n| !n.is_empty() && !jamais(n)).collect(); l.sort(); l.dedup(); l.truncate(200); l };
        self.pas_jeux = propre(self.pas_jeux);
        self.jeux = propre(self.jeux);
        // Le dernier mot de Kayd compte : un nom n'est pas dans les deux listes.
        let non = self.pas_jeux.clone();
        self.jeux.retain(|n| !non.contains(n));
        self
    }
}

/// « C:\Jeux\Mon Jeu.exe » -> « mon jeu.exe ».
fn nom(chemin: &str) -> String {
    let n = chemin.rsplit(['\\', '/']).next().unwrap_or("").trim().to_lowercase();
    if n.is_empty() || n.chars().count() > 120 || n.contains(['"', '<', '>', '|', '*', '?', ':']) { return String::new(); }
    if n.ends_with(".exe") { n } else { n + ".exe" }
}
/// Un navigateur ou un lecteur vidéo en plein écran n'est jamais un jeu.
const FILMS: &[&str] = &["chrome", "msedge", "firefox", "brave", "opera", "opera_gx", "vivaldi", "arc", "zen", "librewolf", "waterfox", "iexplore", "msedgewebview2",
    "vlc", "mpc-hc", "mpc-hc64", "mpc-be", "mpc-be64", "mpv", "mpvnet", "potplayer", "potplayermini", "potplayermini64", "wmplayer", "microsoft.media.player", "video.ui", "kodi", "plex", "plexhtpc", "netflix", "spotify", "smplayer", "gom", "powerdvd", "disneyplus"];
/// Windows lui-même, et les boutiques de jeux : leur fenêtre n'est pas un jeu.
const OUTILS: &[&str] = &["explorer", "searchhost", "startmenuexperiencehost", "shellexperiencehost", "applicationframehost", "lockapp", "logonui", "textinputhost", "taskmgr", "systemsettings", "dwm", "consent", "powershell", "windowsterminal", "conhost", "cmd",
    "steam", "steamwebhelper", "epicgameslauncher", "epicwebhelper", "riotclientservices", "riotclientux", "riotclientuxrender", "leagueclient", "leagueclientux", "leagueclientuxrender", "galaxyclient", "galaxyclient helper", "xboxpcapp", "gamebar", "ubisoftconnect", "upc", "eadesktop", "ealauncher", "origin", "battle.net", "rockstargameslauncher",
    "crashreportclient", "unitycrashhandler64", "unitycrashhandler32", "crashpad_handler", "easyanticheat_eos", "easyanticheat", "beservice"];
fn dans(l: &[&str], exe: &str) -> bool { l.contains(&exe.strip_suffix(".exe").unwrap_or(exe)) }
fn jamais(exe: &str) -> bool { dans(FILMS, exe) || dans(&["explorer", "applicationframehost", "jarvis"], exe) }
/// Où les boutiques rangent leurs jeux. Un morceau de chemin, en minuscules.
const DOSSIERS: &[&str] = &[r"\steamapps\common\", r"\epic games\", r"\gog games\", r"\gog galaxy\games\", r"\riot games\", r"\xboxgames\", r"\ea games\", r"\origin games\", r"\ubisoft game launcher\games\", r"\ubisoft\games\", r"\rockstar games\", r"\hoyoplay\games\", r"\roblox\versions\", r"\.minecraft\runtime\", r"\microsoft.4297127d64ec6_8wekyb3d8bbwe\", r"\itch\apps\", r"\amazon games\library\"];
/// Rangés avec les jeux, sans en être : fonds d'écran animés, outils partagés, lanceurs.
const A_COTE: &[&str] = &[r"\epic games\launcher\", r"\riot games\riot client\", r"\rockstar games\launcher\", r"\steamapps\common\wallpaper_engine\", r"\steamapps\common\steamworks shared\", r"\steamapps\common\steamvr\", r"\steamapps\common\soundpad\"];

/// Ce qui remplit l'écran.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Ecran { #[default] Libre, /** Un programme en plein écran, ou une présentation. */ Plein, /** Le plein écran réservé des jeux (Direct3D exclusif). */ Jeu3d }

/// Ce programme est-il un jeu ? `ecran` : ce qui remplit l'écran quand il est devant.
fn est_un_jeu(chemin: &str, ecran: Ecran, r: &Reglages) -> bool {
    let n = nom(chemin);
    if n.is_empty() || jamais(&n) || r.pas_jeux.contains(&n) { return false; }
    if r.jeux.contains(&n) { return true; }
    let c = chemin.to_lowercase().replace('/', "\\");
    !dans(OUTILS, &n) && !A_COTE.iter().any(|d| c.contains(d)) && (ecran == Ecran::Jeu3d || DOSSIERS.iter().any(|d| c.contains(d)))
}

/// Les mesures, sans Windows : de quoi essayer la règle.
#[derive(Debug, Clone, Default)]
struct Mesures { /** Depuis quand ni touche, ni vidéo, ni jeu. `None` : impossible à savoir. */ calme: Option<Duration>, touche: Option<Duration>, video: bool, /** Un autre programme que JARVIS remplit l'écran. */ plein: bool, jeu: bool }
/// La règle, et rien d'autre.
fn juger(m: &Mesures, r: &Reglages, force: bool) -> (Etat, Cause) {
    let libre = Duration::from_secs(r.minutes as u64 * 60);
    if force { return (Etat::Jeu, Cause::Choisi); }
    if m.jeu && r.jeu_auto { return (Etat::Jeu, Cause::Jeu); }
    if m.jeu { return (Etat::Utilise, Cause::JeuPermis); }
    let (Some(calme), Some(touche)) = (m.calme, m.touche) else { return (Etat::Utilise, Cause::SansMesure) };
    if touche < libre && !m.video && !m.plein { return (Etat::Utilise, Cause::Activite); }
    if m.video { return (Etat::Utilise, Cause::Video); }
    if m.plein { return (Etat::Utilise, Cause::PleinEcran); }
    if calme < libre { (Etat::Utilise, Cause::Activite) } else { (Etat::Absent, Cause::Calme) }
}

/// Le programme au premier plan.
#[derive(Debug, Clone, PartialEq)]
struct Devant { pid: u32, chemin: String }

#[derive(Default)]
struct Interne {
    reglages: Reglages,
    profil: Profil,
    vu: Option<Instant>,
    etat: Etat,
    cause: Cause,
    plein: bool,
    /// Le jeu ouvert. Réduit ou derrière une autre fenêtre, il garde sa mémoire sur la carte : il reste un jeu tant que son programme vit.
    jeu: Option<Devant>,
    /// La dernière fois qu'une vidéo, un plein écran ou un jeu a été vu : regarder un film compte comme être là.
    occupe: Option<Instant>,
    recents: Vec<(String, Instant)>,
    #[cfg(any(test, feature = "essais"))]
    simule: Option<Etat>,
}
/// Partagée par tout JARVIS. Une mesure sert deux secondes.
pub struct Presence { fichier: PathBuf, d: Mutex<Interne> }

/// Ce que la page montre.
#[derive(Debug, Clone, Serialize)]
pub struct Vue { pub etat: Etat, pub cause: Cause, /** Le jeu reconnu, sans son dossier. */ pub jeu: String, /** Vus au premier plan ces dernières minutes. */ pub recents: Vec<String>, pub reglages: Reglages }

impl Presence {
    pub(crate) fn ouvrir(racine: &Path, profil: Profil) -> Self {
        let fichier = racine.join("presence.json");
        let reglages = rangement::lire_json::<Reglages>(&fichier).unwrap_or_default().sains();
        Presence { fichier, d: Mutex::new(Interne { reglages, profil, ..Default::default() }) }
    }
    fn g(&self) -> std::sync::MutexGuard<'_, Interne> { self.d.lock().unwrap_or_else(|p| p.into_inner()) }
    fn frais(&self) -> std::sync::MutexGuard<'_, Interne> {
        let mut d = self.g();
        if d.vu.is_none_or(|t| t.elapsed() >= Duration::from_secs(2)) { d.mesurer(); }
        d
    }
    pub fn etat(&self) -> Etat { self.frais().etat }
    /// Personne devant : la carte entière, les gros travaux, l'entraînement.
    pub fn libre(&self) -> bool { self.etat() == Etat::Absent }
    /// Les petits travaux peuvent passer, un par un : pas pendant un jeu, ni sous un film ou une présentation en plein écran.
    pub fn petits_permis(&self) -> bool { let d = self.frais(); d.etat != Etat::Jeu && !d.plein }
    /// L'IA du PC a rendu la carte. Avec le profil Mixte, Kayd a choisi de partager : elle continue, avec sa part.
    pub fn ia_en_pause(&self) -> bool { let d = self.frais(); d.etat == Etat::Jeu && d.profil != Profil::Mixte }
    pub fn vue(&self) -> Vue {
        let d = self.frais();
        let jeu = if d.etat == Etat::Jeu || d.cause == Cause::JeuPermis { d.jeu.as_ref().map(|x| joli(&x.chemin)).unwrap_or_default() } else { String::new() };
        Vue { etat: d.etat, cause: d.cause, jeu, recents: d.recents.iter().rev().map(|x| x.0.clone()).collect(), reglages: d.reglages.clone() }
    }
    pub fn reglages(&self) -> Reglages { self.g().reglages.clone() }
    pub fn regler(&self, r: Reglages) -> Result<(), Refus> {
        let r = r.sains();
        rangement::ecrire_json(&self.fichier, &r)?;
        let mut d = self.g();
        (d.reglages, d.vu) = (r, None);
        Ok(())
    }
    /// Le profil choisi à la main change l'état tout de suite.
    pub fn suivre(&self, p: Profil) { let mut d = self.g(); (d.profil, d.vu) = (p, None); }
    pub fn profil(&self) -> Profil { self.g().profil }
    /// Essais seulement : absent de l'application.
    #[cfg(any(test, feature = "essais"))]
    pub fn simuler(&self, e: Option<Etat>) { let mut d = self.g(); (d.simule, d.vu) = (e, None); }
}
/// Le nom montré à Kayd : sans dossier, sans « .exe », avec ses majuscules.
fn joli(chemin: &str) -> String { let n = chemin.rsplit(['\\', '/']).next().unwrap_or(""); n.strip_suffix(".exe").or(n.strip_suffix(".EXE")).unwrap_or(n).chars().take(60).collect() }

impl Interne {
    fn mesurer(&mut self) {
        let t = Instant::now();
        let devant = pc::devant();
        let nous = devant.as_ref().is_some_and(|d| d.pid == std::process::id());
        let ecran = if nous { Ecran::Libre } else { pc::ecran() };
        self.suivre_les_programmes(devant.filter(|_| !nous), ecran, t, &|d| pc::vit(d));
        let (video, jeu) = (pc::video(), self.jeu.is_some());
        self.plein = ecran != Ecran::Libre;
        if video || self.plein || jeu { self.occupe = Some(t); }
        let touche = pc::inactif();
        let calme = touche.map(|i| self.occupe.map_or(i, |o| i.min(t.duration_since(o))));
        (self.etat, self.cause) = juger(&Mesures { calme, touche, video, plein: self.plein, jeu }, &self.reglages, self.profil == Profil::Jeu);
        #[cfg(any(test, feature = "essais"))]
        if let Some(e) = self.simule { (self.etat, self.cause) = (e, match e { Etat::Absent => Cause::Calme, Etat::Utilise => Cause::Activite, Etat::Jeu => Cause::Jeu }); }
        self.vu = Some(t);
    }
    /// Retient le jeu ouvert et les programmes vus. `vit` : ce programme tourne-t-il encore ?
    fn suivre_les_programmes(&mut self, devant: Option<Devant>, ecran: Ecran, t: Instant, vit: &dyn Fn(&Devant) -> bool) {
        // Kayd vient de dire « ce n'est pas un jeu », ou de le retirer de sa liste : le plein écran 3D d'avant ne compte plus.
        if self.jeu.as_ref().is_some_and(|j| self.reglages.pas_jeux.contains(&nom(&j.chemin)) || !vit(j)) { self.jeu = None; }
        self.recents.retain(|x| t.duration_since(x.1) < Duration::from_secs(900));
        let Some(d) = devant else { return };
        let n = nom(&d.chemin);
        // Un jeu protégé contre la triche peut cacher jusqu'à son nom : le plein écran des jeux suffit.
        if n.is_empty() { if ecran == Ecran::Jeu3d { self.jeu = Some(d); } return; }
        if !dans(FILMS, &n) && !dans(OUTILS, &n) && !jamais(&n) {
            self.recents.retain(|x| x.0 != n);
            self.recents.push((n, t));
            let trop = self.recents.len().saturating_sub(8);
            self.recents.drain(..trop);
        }
        if est_un_jeu(&d.chemin, ecran, &self.reglages) { self.jeu = Some(d); }
    }
}

/// Le PC a-t-il le droit de rester éveillé pour un entraînement ? Le jour seulement : à 23 h pile on lâche, et jusqu'à 7 h.
pub fn eveil_permis(heure: chrono::NaiveTime, r: &Reglages) -> bool {
    use chrono::Timelike;
    r.rester_eveille && (7..23).contains(&heure.hour())
}

#[cfg(windows)]
mod pc {
    use super::{Devant, Ecran};
    use std::time::Duration;
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{GetExitCodeProcess, OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION};

    pub fn inactif() -> Option<Duration> { crate::veille::inactif_depuis() }
    /// Une vidéo (ou un autre programme) demande que l'écran reste allumé. JARVIS ne demande jamais que le PC éveillé, pas l'écran.
    pub fn video() -> bool {
        use windows_sys::Win32::System::Power::{CallNtPowerInformation, SystemExecutionState, ES_DISPLAY_REQUIRED};
        let mut e = 0u32;
        // SAFETY: pas d'entrée ; la sortie est un ULONG, avec sa taille.
        unsafe { CallNtPowerInformation(SystemExecutionState, std::ptr::null(), 0, (&raw mut e).cast(), 4) == 0 && e & ES_DISPLAY_REQUIRED != 0 }
    }
    pub fn ecran() -> Ecran {
        use windows_sys::Win32::UI::Shell::*;
        let mut e = 0;
        // SAFETY: `e` est valide.
        if unsafe { SHQueryUserNotificationState(&mut e) } != 0 { return Ecran::Libre; }
        match e { QUNS_RUNNING_D3D_FULL_SCREEN => Ecran::Jeu3d, QUNS_BUSY | QUNS_PRESENTATION_MODE => Ecran::Plein, _ => Ecran::Libre }
    }
    pub fn devant() -> Option<Devant> {
        use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
        let mut pid = 0;
        // SAFETY: une fenêtre absente ou disparue rend zéro, vérifié.
        unsafe {
            let f = GetForegroundWindow();
            if f.is_null() || GetWindowThreadProcessId(f, &mut pid) == 0 || pid == 0 { return None; }
        }
        // Un programme qui ne dit pas son nom (protégé) compte quand même comme une fenêtre devant.
        Some(Devant { pid, chemin: chemin(pid).unwrap_or_default() })
    }
    /// Le chemin d'un programme encore ouvert. Le droit demandé est le plus petit qui existe : lire son nom.
    fn chemin(pid: u32) -> Option<String> {
        // SAFETY: la poignée est vérifiée puis fermée ; Windows écrit au plus `n` caractères.
        unsafe {
            let p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if p.is_null() { return None; }
            let (mut fin, mut b, mut n) = (0u32, [0u16; 1024], 1024u32);
            // 259 : il tourne encore. Un programme fini peut rester connu de Windows un moment.
            let ok = GetExitCodeProcess(p, &mut fin) != 0 && fin == 259 && QueryFullProcessImageNameW(p, 0, b.as_mut_ptr(), &mut n) != 0;
            CloseHandle(p);
            ok.then(|| String::from_utf16_lossy(&b[..(n as usize).min(1024)]))
        }
    }
    /// Même numéro et même programme : Windows redonne les numéros des programmes fermés.
    pub fn vit(d: &Devant) -> bool { chemin(d.pid).is_some_and(|c| c == d.chemin) }
}
#[cfg(not(windows))]
mod pc {
    use super::{Devant, Ecran};
    pub fn inactif() -> Option<std::time::Duration> { None }
    pub fn video() -> bool { false }
    pub fn ecran() -> Ecran { Ecran::Libre }
    pub fn devant() -> Option<Devant> { None }
    pub fn vit(_: &Devant) -> bool { false }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn min(n: u64) -> Option<Duration> { Some(Duration::from_secs(n * 60)) }

    #[test]
    fn absent_utilise_jeu() {
        let r = Reglages::default();
        let j = |calme, touche, video, plein, jeu| juger(&Mesures { calme, touche, video, plein, jeu }, &r, false);
        assert_eq!(j(min(10), min(10), false, false, false), (Etat::Absent, Cause::Calme));
        assert_eq!(j(Some(Duration::from_secs(599)), Some(Duration::from_secs(599)), false, false, false), (Etat::Utilise, Cause::Activite));
        assert_eq!(j(min(0), min(90), true, true, false), (Etat::Utilise, Cause::Video));
        assert_eq!(j(min(0), min(90), false, true, false), (Etat::Utilise, Cause::PleinEcran));
        // Le film vient de finir : Kayd est encore là, même sans avoir rien touché.
        assert_eq!(j(min(2), min(90), false, false, false), (Etat::Utilise, Cause::Activite));
        // À la manette, Windows ne voit aucune touche : le jeu passe avant.
        assert_eq!(j(min(0), min(90), false, true, true), (Etat::Jeu, Cause::Jeu));
        assert_eq!(j(None, None, false, false, false), (Etat::Utilise, Cause::SansMesure));
        assert_eq!(juger(&Mesures { calme: min(60), touche: min(60), ..Default::default() }, &r, true), (Etat::Jeu, Cause::Choisi));
        // Sans pause automatique, un jeu ne devient pas « personne n'est là ».
        let sans = Reglages { jeu_auto: false, ..Default::default() };
        assert_eq!(juger(&Mesures { calme: min(60), touche: min(60), jeu: true, ..Default::default() }, &sans, false), (Etat::Utilise, Cause::JeuPermis));
        assert_eq!(juger(&Mesures { calme: min(3), touche: min(3), ..Default::default() }, &Reglages { minutes: 3, ..Default::default() }, false).0, Etat::Absent);
    }
    #[test]
    fn ce_qui_est_un_jeu() {
        let r = Reglages { jeux: vec!["Mon Jeu".into(), "chrome.exe".into()], pas_jeux: vec!["Outil.exe".into()], ..Default::default() }.sains();
        assert_eq!((r.jeux.clone(), r.pas_jeux.clone()), (vec!["mon jeu.exe".to_string()], vec!["outil.exe".to_string()]), "un navigateur n'entre pas dans la liste");
        let oui = |c: &str| est_un_jeu(c, Ecran::Libre, &r);
        assert!(oui(r"D:\SteamLibrary\steamapps\common\Portal\portal.exe") && oui(r"C:\Program Files\Epic Games\Course\Binaries\Course.exe") && oui(r"C:\XboxGames\Serre\Content\Serre.exe") && oui(r"C:\Riot Games\Arene\live\Arene.exe"));
        assert!(oui(r"E:\ailleurs\Mon Jeu.exe"));
        // Les boutiques, les fonds d'écran animés, ce que Kayd a écarté.
        assert!(!oui(r"C:\Program Files (x86)\Epic Games\Launcher\Portal\Binaries\Win64\EpicGamesLauncher.exe") && !oui(r"C:\Riot Games\Riot Client\RiotClientServices.exe") && !oui(r"D:\steamapps\common\wallpaper_engine\wallpaper64.exe") && !oui(r"D:\steamapps\common\Utile\Outil.exe") && !oui(r"C:\Windows\explorer.exe"));
        // Le plein écran des jeux compte partout, sauf pour un film.
        assert!(est_un_jeu(r"C:\inconnu\truc.exe", Ecran::Jeu3d, &r) && !est_un_jeu(r"C:\inconnu\truc.exe", Ecran::Plein, &r));
        assert!(!est_un_jeu(r"C:\Program Files\Google\Chrome\Application\chrome.exe", Ecran::Jeu3d, &r) && !est_un_jeu(r"C:\Program Files\VideoLAN\VLC\vlc.exe", Ecran::Jeu3d, &r));
    }
    #[test]
    fn un_jeu_reduit_reste_un_jeu_tant_qu_il_vit() {
        let d = |pid, c: &str| Some(Devant { pid, chemin: c.into() });
        let (mut i, t) = (Interne::default(), Instant::now());
        i.suivre_les_programmes(d(7, r"D:\steamapps\common\Portal\portal.exe"), Ecran::Libre, t, &|_| true);
        assert_eq!(i.jeu.as_ref().map(|j| j.pid), Some(7));
        // Il écrit à un ami pendant ce temps : le jeu tourne toujours derrière.
        i.suivre_les_programmes(d(9, r"C:\Programmes\Messages.exe"), Ecran::Libre, t, &|j| j.pid == 7);
        assert!(i.jeu.is_some());
        assert_eq!(i.recents.iter().map(|x| x.0.as_str()).collect::<Vec<_>>(), ["portal.exe", "messages.exe"]);
        i.suivre_les_programmes(d(9, r"C:\Programmes\Messages.exe"), Ecran::Libre, t, &|_| false);
        assert!(i.jeu.is_none(), "fermé");
        // « Ce n'est pas un jeu » : lâché tout de suite.
        i.suivre_les_programmes(d(7, r"D:\steamapps\common\Portal\portal.exe"), Ecran::Libre, t, &|_| true);
        i.reglages.pas_jeux = vec!["portal.exe".into()];
        i.suivre_les_programmes(None, Ecran::Libre, t, &|_| true);
        assert!(i.jeu.is_none());
        // Un quart d'heure plus tard, plus rien n'est retenu.
        i.suivre_les_programmes(None, Ecran::Libre, t + Duration::from_secs(901), &|_| true);
        assert!(i.recents.is_empty());
    }
    #[test]
    fn jamais_eveille_la_nuit() {
        let r = Reglages { rester_eveille: true, ..Default::default() };
        let h = |h, m, s| eveil_permis(chrono::NaiveTime::from_hms_opt(h, m, s).unwrap(), &r);
        assert!(h(7, 0, 0) && h(14, 30, 0) && h(22, 59, 59));
        assert!(!h(23, 0, 0) && !h(0, 0, 0) && !h(3, 0, 0) && !h(6, 59, 59));
        assert!(!eveil_permis(chrono::NaiveTime::from_hms_opt(14, 0, 0).unwrap(), &Reglages::default()), "seulement si Kayd l'a permis");
    }
    #[test]
    fn les_reglages_se_gardent_et_l_etat_se_simule() {
        let d = tempfile::tempdir().unwrap();
        let p = Presence::ouvrir(d.path(), Profil::Normal);
        assert_eq!(p.reglages(), Reglages::default());
        p.regler(Reglages { minutes: 0, jeux: vec![r"C:\Jeux\Serre.EXE".into(), " ".into()], ..Default::default() }).unwrap();
        assert_eq!((p.reglages().minutes, p.reglages().jeux), (1, vec!["serre.exe".to_string()]));
        assert_eq!(Presence::ouvrir(d.path(), Profil::Normal).reglages(), p.reglages());
        for (e, libre, petits, pause) in [(Etat::Absent, true, true, false), (Etat::Utilise, false, true, false), (Etat::Jeu, false, false, true)] {
            p.simuler(Some(e));
            assert_eq!((p.etat(), p.libre(), p.petits_permis(), p.ia_en_pause()), (e, libre, petits, pause));
        }
        // Mixte : Kayd partage la carte, l'IA continue avec sa part.
        p.suivre(Profil::Mixte);
        assert!(!p.ia_en_pause() && p.etat() == Etat::Jeu);
        p.simuler(None);
        p.suivre(Profil::Jeu);
        assert_eq!((p.vue().etat, p.vue().cause), (Etat::Jeu, Cause::Choisi));
        p.suivre(Profil::Normal);
        #[cfg(not(windows))]
        assert_eq!((p.etat(), p.vue().cause), (Etat::Utilise, Cause::SansMesure));
    }
    #[cfg(windows)]
    #[test]
    fn mesure_le_vrai_pc() {
        let p = Presence::ouvrir(tempfile::tempdir().unwrap().path(), Profil::Normal);
        assert_ne!(p.vue().cause, Cause::SansMesure);
        let t = Instant::now();
        for _ in 0..20 { p.g().vu = None; p.etat(); }
        assert!(t.elapsed() < Duration::from_secs(2), "une mesure ne coûte rien : {:?} pour vingt", t.elapsed());
    }
}
