//! Lancer un programme de l'atelier : dans un enclos (il tombe avec JARVIS et avec STOP), en priorité basse, enfermé dans son
//! dossier, sans rien envoyer. S'il se tait trop longtemps, il est arrêté.

use crate::{Panne, ARRETE};
use mains::enclos::{preparer, Enclos};
use mains::Jeton;
use serde_json::Value;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};

/// Le programme dit qu'il est vivant toutes les 5 secondes : après ce silence, il est figé.
const SILENCE: Duration = Duration::from_secs(180);
/// Vivant, mais rien n'avance.
const SUR_PLACE: Duration = Duration::from_secs(40 * 60);
/// Le programme se ferme seul 20 secondes au plus après une demande de pause ; ensuite, il est fermé de force.
const PAUSE: Duration = Duration::from_secs(30);

/// La moitié du processeur, et jamais tout : un calcul qui prend chaque cœur se fige dès qu'un autre programme travaille.
pub(crate) fn fils() -> usize {
    let n = std::thread::available_parallelism().map_or(4, |n| n.get());
    (n / 2).max(n.saturating_sub(1).min(3)).max(1)
}

/// Rien ne sort du dossier de l'atelier, et rien du PC ne change ce qui s'y passe.
pub(crate) fn enfermer(c: &mut Command, racine: &Path, reseau: bool) {
    for (v, _) in std::env::vars_os() {
        let n = v.to_string_lossy().to_uppercase();
        if ["UV_", "PIP_", "PYTHON", "HF_", "HUGGING", "TRANSFORMERS_", "UNSLOTH_", "WANDB_", "TORCH_", "PYTORCH_", "CUDA_VISIBLE", "VIRTUAL_ENV", "CONDA_"].iter().any(|p| n.starts_with(p)) { c.env_remove(&v); }
    }
    let d = |n: &str| racine.join(n);
    for (v, x) in [("UV_CACHE_DIR", d("cache")), ("UV_PYTHON_INSTALL_DIR", d("python")), ("HF_HOME", d("maison/hf")), ("TORCH_HOME", d("maison/torch")), ("TRITON_HOME", d("maison")), ("XDG_CACHE_HOME", d("maison/cache")),
        ("TEMP", d("maison/tmp")), ("TMP", d("maison/tmp")), ("TMPDIR", d("maison/tmp")), ("HOME", d("maison")), ("USERPROFILE", d("maison")), ("APPDATA", d("maison/roaming")), ("LOCALAPPDATA", d("maison/local"))] { c.env(v, x); }
    for (v, x) in [("UV_NO_CONFIG", "1"), ("UV_PYTHON_PREFERENCE", "only-managed"), ("UV_PYTHON_INSTALL_REGISTRY", "0"), ("UV_PYTHON_INSTALL_BIN", "0"), ("UV_SYSTEM_CERTS", "1"), ("UV_NO_PROGRESS", "1"), ("UV_HTTP_TIMEOUT", "120"),
        ("DO_NOT_TRACK", "1"), ("HF_HUB_DISABLE_TELEMETRY", "1"), ("UNSLOTH_DISABLE_STATISTICS", "1"), ("WANDB_MODE", "disabled"), ("HF_HUB_DISABLE_SYMLINKS_WARNING", "1"), ("TOKENIZERS_PARALLELISM", "false"), ("PYTHONUTF8", "1"), ("PYTHONNOUSERSITE", "1"), ("PYTHONDONTWRITEBYTECODE", "1")] { c.env(v, x); }
    // Pendant un calcul, les bibliothèques n'ont droit à aucun site : les exemples ne quittent jamais le PC.
    if !reseau { c.env("HF_HUB_OFFLINE", "1").env("TRANSFORMERS_OFFLINE", "1").env("HF_DATASETS_OFFLINE", "1"); }
    for v in ["OMP_NUM_THREADS", "MKL_NUM_THREADS"] { c.env(v, fils().to_string()); }
    // Un fil qui attend les autres dort, au lieu de tourner à vide.
    c.env("OMP_WAIT_POLICY", "PASSIVE").env("KMP_BLOCKTIME", "0");
}

fn lancer(mut c: Command, journal: &Path) -> Result<(tokio::process::Child, Enclos), Panne> {
    let casse = |_| Panne::de("L'atelier d'entraînement ne démarre pas. Réinstalle-le depuis la page Progression.");
    let f = std::fs::OpenOptions::new().create(true).append(true).open(journal).map_err(casse)?;
    // Un journal trop gros repart de zéro.
    if f.metadata().is_ok_and(|m| m.len() > 5 << 20) { let _ = f.set_len(0); }
    c.stdin(Stdio::null()).stderr(f);
    preparer(&mut c);
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut c, 0x0800_0000 | 0x0000_4000); // sans fenêtre, sous la normale : le PC reste utilisable
    let mut e = tokio::process::Command::from(c).kill_on_drop(true).spawn().map_err(casse)?;
    match e.id().and_then(Enclos::enfermer) {
        Some(x) => Ok((e, x)),
        None => { let _ = e.start_kill(); Err(Panne::de("Windows n'a pas pu surveiller l'atelier d'entraînement : rien n'est lancé.")) }
    }
}

/// Une ligne du programme : du JSON avec « quoi », sinon rien.
pub(crate) fn lire(l: &str) -> Option<Value> { serde_json::from_str::<Value>(l).ok().filter(|v| v["quoi"].is_string()) }

pub(crate) enum Fin { Fini(Value), Pause(Option<u64>) }

/// Le programme Python : ses nouvelles arrivent dans `nouvelle` ; `continuer` faux le met en pause par le fichier « pause ».
pub(crate) async fn ecouter(mut c: Command, travail: &Path, j: &Jeton, continuer: &(dyn Fn() -> bool + Sync), nouvelle: &(dyn Fn(&Value) + Sync)) -> Result<Fin, Echec> {
    let pause = travail.join("pause");
    let _ = std::fs::remove_file(&pause);
    if !continuer() { return Ok(Fin::Pause(None)); }
    c.stdout(Stdio::piped());
    let (mut e, _enclos) = lancer(c, &travail.join("journal.txt"))?;
    let mut lignes = BufReader::new(e.stdout.take().ok_or(Panne::de("L'atelier ne répond pas."))?.take(200 << 20)).lines();
    let (mut entendu, mut avance, mut demandee) = (Instant::now(), Instant::now(), None::<Instant>);
    loop {
        // `next_line` garde ce qu'il a déjà lu quand l'attente est plus rapide.
        let l = tokio::select! {
            l = lignes.next_line() => l.map_err(|_| Panne::de("L'atelier ne répond plus."))?,
            _ = tokio::time::sleep(Duration::from_millis(200)) => {
                if !j.vivant() { return Err(Panne::de(ARRETE).into()); }
                if demandee.is_none() && !continuer() { std::fs::write(&pause, b"").map_err(|_| Panne::de("La pause n'a pas pu être demandée : l'entraînement est arrêté."))?; demandee = Some(Instant::now()); }
                if demandee.is_some_and(|t| t.elapsed() > PAUSE) { return Ok(Fin::Pause(None)); }
                if entendu.elapsed() > SILENCE || avance.elapsed() > SUR_PLACE { return Err(Panne::de("L'atelier d'entraînement ne répondait plus : il a été arrêté.").into()); }
                continue;
            }
        };
        let Some(l) = l else { break };
        let Some(v) = lire(&l) else { continue };
        entendu = Instant::now();
        match v["quoi"].as_str().unwrap_or("") {
            "vivant" => continue,
            "fini" => return Ok(Fin::Fini(v)),
            "pause" => return Ok(Fin::Pause(v["pas"].as_u64())),
            "panne" => {
                let t = Panne::de(v["texte"].as_str().unwrap_or("L'entraînement a échoué.").chars().take(300).collect::<String>());
                return Err(if v["genre"] == "memoire" { Echec::Memoire } else { t.into() });
            }
            _ => { avance = Instant::now(); nouvelle(&v); }
        }
    }
    // Fermé sans un mot : Windows l'a tué, presque toujours faute de mémoire vive.
    Err(Panne::de("L'atelier s'est fermé d'un coup, sans doute faute de mémoire sur le PC. Ferme d'autres programmes et réessaie.").into())
}

/// Un outil simple (uv, llama.cpp, Ollama) : on attend sa fin, `regarder` est appelé deux fois par seconde.
pub(crate) async fn attendre(mut c: Command, journal: &Path, minutes: u64, j: &Jeton, regarder: &(dyn Fn() + Sync)) -> Result<bool, Panne> {
    c.stdout(std::fs::OpenOptions::new().create(true).append(true).open(journal).map_err(|_| Panne::de("Impossible d'écrire dans le dossier de l'atelier."))?);
    let (mut e, _enclos) = lancer(c, journal)?;
    let debut = Instant::now();
    loop {
        tokio::select! {
            s = e.wait() => return Ok(s.is_ok_and(|s| s.success())),
            _ = tokio::time::sleep(Duration::from_millis(500)) => {
                regarder();
                if !j.vivant() { return Err(Panne::de(ARRETE)); }
                if debut.elapsed().as_secs() > minutes * 60 { return Err(Panne::de("Un outil de l'atelier ne répondait plus : il a été arrêté.")); }
            }
        }
    }
}

/// Pas assez de mémoire sur la carte : on réessaie plus petit. Le reste est dit tel quel.
#[derive(Debug)]
pub(crate) enum Echec { Memoire, Autre(Panne) }
impl From<Panne> for Echec { fn from(p: Panne) -> Self { Echec::Autre(p) } }

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::Mutex;

    #[test]
    fn lignes_de_nouvelles() {
        assert_eq!(lire(r#"{"quoi":"pas","pas":12,"sur":300,"perte":1.2}"#).unwrap()["pas"], 12);
        for l in ["", "bonjour", "{}", r#"{"quoi":3}"#, "[1]", "{\"quoi\":\"pas\""] { assert!(lire(l).is_none(), "{l}"); }
    }
    fn faux(script: &str, d: &Path) -> Command { let mut c = Command::new(if cfg!(windows) { "python" } else { "python3" }); c.args(["-X", "utf8", "-c", script]).current_dir(d); c }

    #[tokio::test]
    async fn dialogue_pause_stop_et_pannes() {
        let d = tempfile::tempdir().unwrap();
        let (a, vus) = (mains::Arret::default(), Mutex::new(vec![]));
        let j = a.jeton();
        let noter = |v: &Value| vus.lock().unwrap().push(v.clone());
        let r = ecouter(faux("print('bavardage')\nprint('{\"quoi\":\"pas\",\"pas\":1}')\nprint('{\"quoi\":\"vivant\"}')\nprint('{\"quoi\":\"fini\",\"n\":4}')", d.path()), d.path(), &j, &|| true, &noter).await;
        assert!(matches!(r, Ok(Fin::Fini(v)) if v["n"] == 4));
        assert_eq!(vus.lock().unwrap().as_slice(), [json!({ "quoi": "pas", "pas": 1 })]);
        // La pause passe par un fichier ; le programme répond par son dernier pas.
        let n = AtomicU32::new(0);
        let r = ecouter(faux("import os,time\nwhile not os.path.exists('pause'): time.sleep(.05)\nprint('{\"quoi\":\"pause\",\"pas\":7}')", d.path()), d.path(), &j, &|| n.fetch_add(1, Ordering::SeqCst) < 3, &noter).await;
        assert!(matches!(r, Ok(Fin::Pause(Some(7)))));
        assert!(matches!(ecouter(faux("", d.path()), d.path(), &j, &|| false, &noter).await, Ok(Fin::Pause(None))), "rien n'est lancé si la carte est prise");
        assert!(matches!(ecouter(faux("print('{\"quoi\":\"panne\",\"genre\":\"memoire\"}')", d.path()), d.path(), &j, &|| true, &noter).await, Err(Echec::Memoire)));
        assert!(matches!(ecouter(faux("print('{\"quoi\":\"panne\",\"texte\":\"Non.\"}')", d.path()), d.path(), &j, &|| true, &noter).await, Err(Echec::Autre(p)) if p.0 == "Non."));
        assert!(matches!(ecouter(faux("import os\nos._exit(9)", d.path()), d.path(), &j, &|| true, &noter).await, Err(Echec::Autre(p)) if p.0.contains("d'un coup")));
        // STOP : le programme meurt avec tout ce qu'il a lancé.
        let t = Instant::now();
        let (r, _) = tokio::join!(ecouter(faux("import time\ntime.sleep(60)", d.path()), d.path(), &j, &|| true, &noter), async { tokio::time::sleep(Duration::from_millis(400)).await; a.stop() });
        assert!(matches!(r, Err(Echec::Autre(p)) if p.0 == ARRETE) && t.elapsed().as_secs() < 10);
    }
    #[test]
    fn enferme_dans_son_dossier() {
        let mut c = Command::new("x");
        enfermer(&mut c, Path::new("/atelier"), false);
        let v: std::collections::HashMap<_, _> = c.get_envs().map(|(a, b)| (a.to_string_lossy().into_owned(), b.map(|b| b.to_string_lossy().into_owned()).unwrap_or_default())).collect();
        for n in ["UV_CACHE_DIR", "UV_PYTHON_INSTALL_DIR", "HF_HOME", "TEMP", "USERPROFILE"] { assert!(v[n].starts_with("/atelier"), "{n}"); }
        for n in ["HF_HUB_OFFLINE", "HF_HUB_DISABLE_TELEMETRY", "UNSLOTH_DISABLE_STATISTICS", "DO_NOT_TRACK"] { assert_eq!(v[n], "1", "{n}"); }
    }
}
