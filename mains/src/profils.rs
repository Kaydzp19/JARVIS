//! Les profils du PC, pour forcer à la main : Nuit (silence), Jeu, Mixte. En « Normal », tout est automatique (voir `presence`). Seul Kayd en change (bouton ou raccourci du Bureau), jamais l'IA.
//! Chaque réglage d'origine est retenu avant d'être touché, puis rendu.

use crate::programmes::{commande, Programme};
use crate::{rangement, Evenement, Mains, Refus};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Profil { #[default] Normal, Nuit, Jeu, Mixte }
impl Profil {
    pub const TOUS: [Profil; 4] = [Profil::Normal, Profil::Nuit, Profil::Jeu, Profil::Mixte];
    pub fn nom(self) -> &'static str { match self { Profil::Normal => "Normal", Profil::Nuit => "Nuit", Profil::Jeu => "Jeu", Profil::Mixte => "Mixte" } }
    /// Le mot donné par un raccourci du Bureau : `jarvis.exe --profil jeu`.
    pub fn de(t: &str) -> Option<Profil> { Self::TOUS.into_iter().find(|p| p.nom().to_lowercase() == t) }
}

/// Ce qui a vraiment changé, ou pourquoi ça n'a pas changé.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Effet { pub quoi: &'static str, pub fait: bool, pub detail: String }

/// Le profil en cours et ce qu'il faudra rendre.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
struct Suivi { profil: Profil, plan: Option<String>, muet: Option<bool>, carte: bool }

/// Les réglages de Windows touchés par un profil. Les tests en ont une fausse version.
trait Pc {
    fn plan(&self) -> Option<String>;
    fn mettre_plan(&self, p: &str) -> Result<(), Refus>;
    fn muet(&self) -> Option<bool>;
    fn mettre_muet(&self, m: bool) -> Result<(), Refus>;
    fn brider(&self, oui: bool) -> Result<String, Refus>;
}

const ECONOMIE: &str = "a1841308-3541-4fab-bc81-f71556f20b4a";
const PERFORMANCE: &str = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";

/// Rend ce que l'ancien profil avait changé, puis applique le nouveau. `garder` est appelé AVANT chaque changement : une coupure ne perd rien.
fn changer(pc: &dyn Pc, s: &mut Suivi, p: Profil, garder: &mut dyn FnMut(&Suivi) -> Result<(), Refus>) -> Result<Vec<Effet>, Refus> {
    let mut l = Vec::new();
    let mut dire = |quoi, r: Result<String, Refus>| l.push(match r { Ok(detail) => Effet { quoi, fait: true, detail }, Err(e) => Effet { quoi, fait: false, detail: e.0 } });
    // 1. Rendre. Ce qui n'a pas pu être rendu reste noté : on réessaiera.
    if let Some(g) = s.plan.clone() { let r = pc.mettre_plan(&g); if r.is_ok() { s.plan = None; } dire("Alimentation", r.map(|_| "comme avant".into())); }
    if let Some(m) = s.muet { let r = pc.mettre_muet(m); if r.is_ok() { s.muet = None; } dire("Son", r.map(|_| "comme avant".into())); }
    if s.carte && p != Profil::Nuit { let r = pc.brider(false); if r.is_ok() { s.carte = false; } dire("Carte graphique", r); }
    s.profil = p;
    garder(s)?;
    // 2. Appliquer.
    if let Some(plan) = match p { Profil::Nuit => Some(ECONOMIE), Profil::Jeu => Some(PERFORMANCE), _ => None } {
        dire("Alimentation", match pc.plan() {
            Some(avant) => { if s.plan.is_none() && avant != plan { s.plan = Some(avant); garder(s)?; } pc.mettre_plan(plan).map(|_| if p == Profil::Nuit { "économie d'énergie" } else { "performances élevées" }.into()) }
            None => Err(Refus::de("Windows ne dit pas le mode actuel : je n'y touche pas.")),
        });
    }
    if p == Profil::Nuit {
        dire("Son", match pc.muet() {
            Some(avant) => { if s.muet.is_none() && !avant { s.muet = Some(false); garder(s)?; } pc.mettre_muet(true).map(|_| "coupé".into()) }
            None => Err(Refus::de("Aucune sortie de son trouvée.")),
        });
        if !s.carte { s.carte = true; garder(s)?; let r = pc.brider(true); if r.is_err() { s.carte = false; } dire("Carte graphique", r); }
    }
    garder(s)?;
    Ok(l)
}

struct Vrai;
#[cfg(windows)]
impl Pc for Vrai {
    fn plan(&self) -> Option<String> {
        use windows::Win32::Foundation::{LocalFree, HLOCAL};
        use windows::Win32::System::Power::PowerGetActiveScheme;
        let mut g = std::ptr::null_mut();
        // SAFETY: Windows alloue le résultat, copié puis rendu.
        unsafe {
            if PowerGetActiveScheme(None, &mut g).is_err() || g.is_null() { return None; }
            let v = *g;
            LocalFree(Some(HLOCAL(g.cast())));
            Some(format!("{v:?}").to_lowercase())
        }
    }
    fn mettre_plan(&self, p: &str) -> Result<(), Refus> {
        let v = u128::from_str_radix(&p.replace('-', ""), 16).map_err(|_| Refus::de("Mode d'alimentation illisible."))?;
        let g = windows::core::GUID::from_u128(v);
        // SAFETY: identifiant valide pendant l'appel.
        unsafe { windows::Win32::System::Power::PowerSetActiveScheme(None, Some(&g)) }.ok().map_err(|_| Refus::de("Ce mode d'alimentation n'existe pas sur ce PC."))?;
        if self.plan().as_deref() == Some(p) { Ok(()) } else { Err(Refus::de("Windows n'a pas changé de mode.")) }
    }
    fn muet(&self) -> Option<bool> {
        // SAFETY: lecture d'un réglage du son.
        son().ok().and_then(|s| unsafe { s.GetMute() }.ok()).map(|b| b.as_bool())
    }
    fn mettre_muet(&self, m: bool) -> Result<(), Refus> {
        // SAFETY: réglage du son, sans pointeur gardé.
        son().and_then(|s| unsafe { s.SetMute(m, std::ptr::null()) }).map_err(|_| Refus::de("Windows a refusé de changer le son."))
    }
    fn brider(&self, oui: bool) -> Result<String, Refus> {
        let avant = limites().ok_or_else(|| Refus::de("Aucune carte NVIDIA trouvée."))?;
        if !taches_installees() { return Err(Refus::de("La tâche Windows n'est pas installée (page Système).")); }
        let voulu = if oui { avant.1 } else { avant.2 };
        commande(Programme::Taches, &["/run", "/tn", if oui { TACHE_BRIDEE } else { TACHE_NORMALE }]).and_then(|mut c| c.output().ok()).filter(|o| o.status.success()).ok_or_else(|| Refus::de("Windows n'a pas lancé la tâche."))?;
        // La carte dit elle-même si la limite a changé.
        for _ in 0..20 {
            std::thread::sleep(std::time::Duration::from_millis(250));
            if limites().is_some_and(|l| (l.0 - voulu).abs() < 2.0) { return Ok(format!("limitée à {voulu:.0} W")); }
        }
        Err(Refus::de("La carte n'a pas changé de limite."))
    }
}
#[cfg(windows)]
fn son() -> windows::core::Result<windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume> {
    use windows::Win32::{Media::Audio::*, System::Com::*};
    // SAFETY: COM prêt sur ce fil ; l'objet n'en sort pas.
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let l: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        l.GetDefaultAudioEndpoint(eRender, eMultimedia)?.Activate(CLSCTX_ALL, None)
    }
}
#[cfg(not(windows))]
impl Pc for Vrai {
    fn plan(&self) -> Option<String> { None }
    fn mettre_plan(&self, _: &str) -> Result<(), Refus> { Err(Refus::de("Seulement sous Windows.")) }
    fn muet(&self) -> Option<bool> { None }
    fn mettre_muet(&self, _: bool) -> Result<(), Refus> { Err(Refus::de("Seulement sous Windows.")) }
    fn brider(&self, _: bool) -> Result<String, Refus> { Err(Refus::de("Seulement sous Windows.")) }
}

/// Limites de la carte, en watts : (actuelle, la plus basse permise, celle d'usine).
#[cfg_attr(not(windows), allow(dead_code))]
fn limites() -> Option<(f32, f32, f32)> {
    let s = commande(Programme::NvidiaSmi, &["--query-gpu=power.limit,power.min_limit,power.default_limit", "--format=csv,noheader,nounits"])?.output().ok()?;
    lire_limites(&String::from_utf8_lossy(&s.stdout))
}
#[cfg_attr(not(windows), allow(dead_code))]
fn lire_limites(t: &str) -> Option<(f32, f32, f32)> {
    let v: Vec<f32> = t.lines().next()?.split(',').filter_map(|x| x.trim().parse().ok()).collect();
    match v[..] { [a, b, c] if b >= 10.0 && b <= c && c < 1000.0 => Some((a, b, c)), _ => None }
}

const TACHE_BRIDEE: &str = r"JARVIS\Carte bridee";
const TACHE_NORMALE: &str = r"JARVIS\Carte normale";

/// Les deux tâches sont-elles là ? Elles seules ont les droits administrateur, et ne savent faire qu'une chose chacune.
pub fn taches_installees() -> bool {
    [TACHE_BRIDEE, TACHE_NORMALE].iter().all(|t| commande(Programme::Taches, &["/query", "/tn", t]).and_then(|mut c| c.output().ok()).is_some_and(|o| o.status.success()))
}
/// La ligne donnée à Windows. Rien ne vient de l'IA ni de Kayd : deux nombres lus sur la carte.
#[cfg_attr(not(windows), allow(dead_code))]
fn ligne(actif: bool, racine: &str, bas: f32, usine: f32) -> String {
    let s = format!(r"{racine}\System32\schtasks.exe");
    if !actif { return format!("/d /c {s} /delete /f /tn \"{TACHE_BRIDEE}\" & {s} /delete /f /tn \"{TACHE_NORMALE}\""); }
    let t = |nom: &str, w: f32| format!("{s} /create /f /tn \"{nom}\" /sc once /st 00:00 /rl highest /tr \"{racine}\\System32\\nvidia-smi.exe -pl {}\"", w.round() as u32);
    format!("/d /c {} && {}", t(TACHE_BRIDEE, bas.ceil()), t(TACHE_NORMALE, usine))
}
/// Demande à Windows (fenêtre « autoriser ce programme à modifier votre appareil ») de créer ou d'enlever les tâches.
pub(crate) fn installer(actif: bool) -> Result<(), Refus> {
    #[cfg(windows)]
    {
        use windows::core::{w, PCWSTR};
        use windows::Win32::{Foundation::CloseHandle, System::Threading::WaitForSingleObject, UI::Shell::*, UI::WindowsAndMessaging::SW_HIDE};
        let (_, bas, usine) = if actif { limites().ok_or_else(|| Refus::de("Aucune carte NVIDIA trouvée."))? } else { (0.0, 0.0, 0.0) };
        let mut b = [0u16; 260];
        // SAFETY: Windows écrit au plus la taille du tampon. Ce dossier ne vient pas d'une variable modifiable.
        let n = unsafe { windows::Win32::System::SystemInformation::GetSystemWindowsDirectoryW(Some(&mut b)) } as usize;
        let racine = String::from_utf16_lossy(&b[..n.min(260)]);
        if actif && !std::path::Path::new(&format!(r"{racine}\System32\nvidia-smi.exe")).is_file() { return Err(Refus::de("L'outil de la carte n'est pas à sa place habituelle.")); }
        let u = |t: String| t.encode_utf16().chain([0]).collect::<Vec<u16>>();
        let (f, a) = (u(format!(r"{racine}\System32\cmd.exe")), u(ligne(actif, &racine, bas, usine)));
        let mut i = SHELLEXECUTEINFOW { cbSize: size_of::<SHELLEXECUTEINFOW>() as u32, fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_FLAG_NO_UI, lpVerb: w!("runas"), lpFile: PCWSTR(f.as_ptr()), lpParameters: PCWSTR(a.as_ptr()), nShow: SW_HIDE.0, ..Default::default() };
        // SAFETY: les textes vivent pendant l'appel ; la poignée rendue est fermée.
        unsafe {
            ShellExecuteExW(&mut i).map_err(|_| Refus::de("Tu as refusé la demande de Windows."))?;
            WaitForSingleObject(i.hProcess, 60_000);
            let _ = CloseHandle(i.hProcess);
        }
        if taches_installees() == actif { Ok(()) } else { Err(Refus::de("Windows n'a pas gardé ces tâches.")) }
    }
    #[cfg(not(windows))]
    { let _ = actif; Err(Refus::de("Seulement sous Windows.")) }
}

const FICHIER: &str = "profil.json";
pub(crate) fn lire(racine: &std::path::Path) -> Profil { rangement::lire_json::<Suivi>(&racine.join(FICHIER)).unwrap_or_default().profil }

impl Mains {
    pub fn profil(&self) -> Profil { self.presence.profil() }
    /// Change de profil et dit honnêtement ce qui a marché. À n'appeler que sur un geste de Kayd.
    pub fn changer_profil(&self, p: Profil) -> Result<Vec<Effet>, Refus> {
        static UN_A_LA_FOIS: std::sync::Mutex<()> = std::sync::Mutex::new(());
        let _g = UN_A_LA_FOIS.lock().unwrap_or_else(|p| p.into_inner());
        let f = self.dossiers().racine.join(FICHIER);
        let mut s = rangement::lire_json::<Suivi>(&f).unwrap_or_default();
        let r = changer(&Vrai, &mut s, p, &mut |s| rangement::ecrire_json(&f, s));
        // Même si Windows a refusé un réglage, le profil noté est celui qui compte.
        self.presence.suivre(lire(&self.dossiers().racine));
        self.journal.ecrire(Evenement::Reglage { nom: format!("profil {}", p.nom()) });
        r
    }
    /// Un raccourci par profil sur le Bureau. Jamais d'écrasement.
    pub fn raccourcis_bureau(&self) -> Result<usize, Refus> {
        let d = dirs::desktop_dir().ok_or_else(|| Refus::de("Bureau introuvable."))?;
        let mut n = 0;
        for p in Profil::TOUS {
            let f = d.join(format!("JARVIS {}.lnk", p.nom()));
            if !f.exists() { raccourci(&f, p)?; n += 1; }
        }
        self.journal.ecrire(Evenement::Reglage { nom: "raccourcis sur le Bureau".into() });
        Ok(n)
    }
}
#[cfg(windows)]
fn raccourci(f: &std::path::Path, p: Profil) -> Result<(), Refus> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::{Interface, PCWSTR};
    use windows::Win32::{System::Com::*, UI::Shell::*};
    let u = |t: &std::ffi::OsStr| t.encode_wide().chain([0]).collect::<Vec<u16>>();
    let exe = std::env::current_exe()?;
    let (e, a, d, f) = (u(exe.as_os_str()), u(format!("--profil {}", p.nom().to_lowercase()).as_ref()), u(format!("Passer JARVIS et le PC en mode {}", p.nom()).as_ref()), u(f.as_os_str()));
    // SAFETY: textes terminés par zéro, vivants pendant les appels.
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let l: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).map_err(|_| Refus::de("Windows refuse de créer un raccourci."))?;
        (|| { l.SetPath(PCWSTR(e.as_ptr()))?; l.SetArguments(PCWSTR(a.as_ptr()))?; l.SetDescription(PCWSTR(d.as_ptr()))?; l.cast::<IPersistFile>()?.Save(PCWSTR(f.as_ptr()), true) })().map_err(|_| Refus::de("Windows refuse de créer un raccourci."))
    }
}
#[cfg(not(windows))]
fn raccourci(_: &std::path::Path, _: Profil) -> Result<(), Refus> { Err(Refus::de("Seulement sous Windows.")) }

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;
    struct Faux { plan: RefCell<String>, muet: RefCell<bool>, carte: RefCell<bool>, taches: bool }
    impl Pc for Faux {
        fn plan(&self) -> Option<String> { Some(self.plan.borrow().clone()) }
        fn mettre_plan(&self, p: &str) -> Result<(), Refus> { *self.plan.borrow_mut() = p.into(); Ok(()) }
        fn muet(&self) -> Option<bool> { Some(*self.muet.borrow()) }
        fn mettre_muet(&self, m: bool) -> Result<(), Refus> { *self.muet.borrow_mut() = m; Ok(()) }
        fn brider(&self, oui: bool) -> Result<String, Refus> { if !self.taches { return Err(Refus::de("absente")); } *self.carte.borrow_mut() = oui; Ok("x".into()) }
    }
    impl Faux { fn etat(&self) -> (String, bool, bool) { (self.plan.borrow().clone(), *self.muet.borrow(), *self.carte.borrow()) } }

    #[test]
    fn tout_revient_comme_avant() {
        for (muet, taches) in [(false, true), (true, false)] {
            let pc = Faux { plan: RefCell::new("mon-plan".into()), muet: RefCell::new(muet), carte: RefCell::new(false), taches };
            let (mut s, mut gardes) = (Suivi::default(), Vec::new());
            let mut aller = |p| changer(&pc, &mut s, p, &mut |s| { gardes.push(s.clone()); Ok(()) }).unwrap();
            aller(Profil::Nuit);
            assert_eq!(pc.etat(), (ECONOMIE.into(), true, taches));
            // Deux fois Nuit, puis Jeu, puis Mixte : le premier réglage reste celui à rendre.
            aller(Profil::Nuit); aller(Profil::Jeu);
            assert_eq!(pc.etat(), (PERFORMANCE.into(), muet, false));
            aller(Profil::Mixte);
            assert_eq!(pc.etat(), ("mon-plan".into(), muet, false));
            aller(Profil::Nuit); aller(Profil::Normal);
            assert_eq!(pc.etat(), ("mon-plan".into(), muet, false));
            assert_eq!(s, Suivi::default());
            assert!(gardes.iter().any(|g| g.plan.as_deref() == Some("mon-plan")) && !gardes.iter().any(|g| g.plan.as_deref() == Some(ECONOMIE)));
        }
    }
    #[test]
    fn la_tache_ne_sait_faire_qu_une_chose() {
        assert_eq!(lire_limites("300.00, 200.00, 300.00\n"), Some((300.0, 200.0, 300.0)));
        assert_eq!((lire_limites("[N/A], [N/A], [N/A]"), lire_limites("1, 2 & calc, 3")), (None, None));
        let l = ligne(true, r"C:\Windows", 199.5, 300.0);
        assert!(l.contains(r#"/tr "C:\Windows\System32\nvidia-smi.exe -pl 200""#) && l.contains("-pl 300") && l.matches("schtasks.exe").count() == 2, "{l}");
        assert_eq!((Profil::de("jeu"), Profil::de("Jeu & calc")), (Some(Profil::Jeu), None));
    }
}
