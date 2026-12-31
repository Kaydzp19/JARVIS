//! Installer l'atelier : uv, un Python à part, PyTorch, Unsloth, et de quoi parler à Ollama (llama.cpp). Tout vient d'adresses
//! écrites ici, avec leur empreinte ; tout va dans un seul dossier. Chaque morceau fini est noté : une coupure reprend au suivant.

use crate::machine::{attendre, enfermer, Echec, Fin};
use crate::origines::{paliers, Origine, ESSAI, ORIGINES};
use crate::prendre::{hexa, prendre, present, Fichier};
use crate::{Atelier, Avance, Panne, ARRETE};
use mains::programmes::{commande, Programme};
use mains::{Jeton, Mains, Verrou};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::path::Path;
use std::process::Command;

/// (nom du fichier, adresse, octets, empreinte)
type Paquet = (&'static str, &'static str, u64, &'static str);
const PYTHON: &str = "3.13.18";
/// La même version de llama.cpp que celle d'Ollama 0.40.26 : ce qu'elle écrit, il sait le lire.
const LLAMA: &str = "b13665";
/// PyTorch pour CUDA 13 : en dessous, la carte n'est pas vue.
const PILOTE: u32 = 580;

const UV: Paquet = if cfg!(windows) {
    ("uv.zip", "https://github.com/astral-sh/uv/releases/download/0.14.0/uv-x86_64-pc-windows-msvc.zip", 15_809_813, "4599e5fcab7f4eb1c1524c2ead0a95f825971b5d32015cdc22477193b4b7e27f")
} else {
    ("uv.tar.gz", "https://github.com/astral-sh/uv/releases/download/0.14.0/uv-x86_64-unknown-linux-gnu.tar.gz", 17_300_110, "5ef099434875a9c9178db4c6d058b829f9b0619aaf9258ee38dec848acc216b9")
};
const LLAMA_PRET: Paquet = if cfg!(windows) {
    ("llama.zip", "https://github.com/ggml-org/llama.cpp/releases/download/b13665/llama-b13665-bin-win-cpu-x64.zip", 27_763_191, "9a0ff002897762f7b34addbd3db21062c21d794197024d5fc8156325374348be")
} else {
    ("llama.tar.gz", "https://github.com/ggml-org/llama.cpp/releases/download/b13665/llama-b13665-bin-ubuntu-x64.tar.gz", 24_810_187, "d1e44bf679332f12a788d4bd10206e906450feccfdfdfe1c046895f321b47b40")
};
const TORCH_CARTE: Paquet = ("torch-2.14.1+cu130-cp313-cp313-win_amd64.whl", "https://download-r2.pytorch.org/whl/cu130/torch-2.14.1%2Bcu130-cp313-cp313-win_amd64.whl", 1_990_610_146, "f064c797bb497daf2b2b5e32b6d794abef087e3f24e758e6c6f8010bd2698319");
const TORCH_SIMPLE: Paquet = if cfg!(windows) {
    ("torch-2.14.1+cpu-cp313-cp313-win_amd64.whl", "https://download-r2.pytorch.org/whl/cpu/torch-2.14.1%2Bcpu-cp313-cp313-win_amd64.whl", 123_995_848, "4eec5a4fadd7a18f9c75b97fdb374fbb579ce4b1604bf66eeb14dc2201d54def")
} else {
    ("torch-2.14.1+cpu-cp313-cp313-manylinux_2_28_x86_64.whl", "https://download-r2.pytorch.org/whl/cpu/torch-2.14.1%2Bcpu-cp313-cp313-manylinux_2_28_x86_64.whl", 196_253_851, "331fa474e26e428e2e6af1143b2fdab19cee492d7d21897b8899ce1c14755662")
};
/// Ce que pèsent toutes les bibliothèques, PyTorch compris (carte, sans carte).
const TOUT: (u64, u64) = (2_236_464_157, if cfg!(windows) { 192_257_170 } else { 269_459_090 });
/// Ce que l'installation prend sur le disque au plus fort, téléchargements compris.
const PLACE: (u64, u64) = (9 << 30, 3 << 30);

/// La carte graphique, telle qu'elle est en ce moment.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Carte { pub nom: String, pub pilote: String, pub totale_mo: u64, pub libre_mo: u64 }
impl Carte {
    pub(crate) fn libre_go(&self) -> f64 { self.libre_mo as f64 / 1024.0 }
    fn pilote_ok(&self) -> bool { self.pilote.split('.').next().and_then(|v| v.trim().parse::<u32>().ok()).is_some_and(|v| v >= PILOTE) }
}
fn lire_carte(t: &str) -> Option<Carte> {
    // Plusieurs cartes : celle qui a le plus de mémoire libre.
    t.lines().filter_map(|l| {
        let m: Vec<&str> = l.split(',').map(str::trim).collect();
        Some(Carte { nom: m.first().filter(|n| !n.is_empty())?.to_string(), pilote: m.get(1)?.to_string(), totale_mo: m.get(2)?.parse().ok()?, libre_mo: m.get(3)?.parse().ok()? })
    }).next()
}
pub(crate) fn carte() -> Option<Carte> {
    let s = commande(Programme::NvidiaSmi, &["--query-gpu=name,driver_version,memory.total,memory.free", "--format=csv,noheader,nounits"])?.output().ok()?;
    s.status.success().then(|| lire_carte(&String::from_utf8_lossy(&s.stdout))).flatten()
}

#[derive(Debug, Clone, Serialize)]
pub struct Morceau { pub nom: &'static str, pub octets: u64, pub fait: bool }
#[derive(Debug, Clone, Serialize)]
pub struct ModeleVise { pub noms: Vec<&'static str>, pub nom: &'static str, pub depot: &'static str, pub licence: &'static str, pub octets: u64, pub quatre_bits: Option<&'static str>, pub avertissement: Option<&'static str>, /** Cette carte est trop petite pour lui. */ pub refus: Option<String>, pub present: bool }
#[derive(Debug, Clone, Serialize)]
pub struct Etat {
    pub installe: bool,
    /// Rien ne manque sur ce PC pour installer ou entraîner.
    pub possible: bool,
    pub versions: Value,
    pub morceaux: Vec<Morceau>,
    /// Ce qu'il reste à télécharger pour l'atelier, sans les poids.
    pub a_telecharger: u64,
    pub place_libre: Option<u64>, pub place_voulue: u64,
    pub carte: Option<Carte>,
    pub modeles: Vec<ModeleVise>,
    /// Ce qui manque, en français, prêt à être montré.
    pub manque: Vec<String>,
}

/// Ce qui est déjà en place, morceau par morceau.
#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Fiche { empreinte: String, faits: Vec<String>, versions: Value }
const ETAPES: [&str; 5] = ["uv", "python", "bibliotheques", "llama", "verifie"];

impl Atelier {
    fn livre(&self, nom: &str) -> std::path::PathBuf { self.programme.with_file_name(nom) }
    fn versions(&self) -> std::path::PathBuf { self.livre(if self.carte { "versions.txt" } else { "versions-sans-carte.txt" }) }
    /// Tout ce qui est figé, en une empreinte : si JARVIS change une version, l'atelier est à réinstaller, jamais mélangé.
    pub(crate) fn empreinte(&self) -> String {
        let mut h = Sha256::new();
        for f in [self.versions(), self.livre("convertisseur.txt")] { h.update(std::fs::read(f).unwrap_or_default()); }
        for t in [UV.3, LLAMA_PRET.3, PYTHON] { h.update(t); }
        hexa(h)
    }
    fn fiche(&self) -> Fiche { std::fs::read(self.racine.join("installe.json")).ok().and_then(|t| serde_json::from_slice::<Fiche>(&t).ok()).filter(|f| f.empreinte == self.empreinte()).unwrap_or(Fiche { empreinte: self.empreinte(), ..Default::default() }) }
    pub(crate) fn installe(&self) -> bool { self.fiche().faits.iter().any(|f| f == "verifie") && self.python().is_file() }

    fn torch(&self) -> Paquet { if self.carte { TORCH_CARTE } else { TORCH_SIMPLE } }

    pub fn etat(&self) -> Etat {
        let (fiche, installe) = (self.fiche(), self.installe());
        let fait = |e: &str| fiche.faits.iter().any(|f| f == e);
        let tout = if self.carte { TOUT.0 } else { TOUT.1 };
        let morceaux = vec![
            Morceau { nom: "uv, qui installe le reste", octets: UV.2, fait: fait("uv") },
            Morceau { nom: "Python 3.13, à part de tout autre Python", octets: 22_000_000, fait: fait("python") },
            Morceau { nom: "PyTorch, qui calcule sur la carte", octets: self.torch().2, fait: fait("bibliotheques") },
            Morceau { nom: "Unsloth et les bibliothèques d'entraînement", octets: tout - self.torch().2, fait: fait("bibliotheques") },
            Morceau { nom: "llama.cpp, qui prépare le modèle pour Ollama", octets: LLAMA_PRET.2 + 2_600_000, fait: fait("llama") },
        ];
        let a_telecharger = if installe { 0 } else { morceaux.iter().filter(|m| !m.fait).map(|m| m.octets).sum() };
        let place_libre = mains::telemetrie::libre(self.racine.ancestors().find(|d| d.is_dir()).unwrap_or(Path::new(".")));
        let place_voulue = if installe { 0 } else if self.carte { PLACE.0 } else { PLACE.1 };
        let carte = carte();
        let mut manque = self.manque(carte.as_ref());
        if place_libre.is_some_and(|l| l < place_voulue) { manque.push(format!("Il faut {} Go libres sur le disque pour installer l'atelier, et il en reste {}.", place_voulue >> 30, place_libre.unwrap_or(0) >> 30)); }
        let possible = manque.is_empty();
        if !installe { manque.push(if fiche.faits.is_empty() { "L'atelier d'entraînement n'est pas installé.".into() } else { "L'installation n'est pas finie : elle reprendra où elle s'est arrêtée.".to_string() }); }
        let modeles: Vec<ModeleVise> = ORIGINES.iter().chain((!self.carte).then_some(&ESSAI)).map(|o| ModeleVise { noms: o.noms.to_vec(), nom: o.nom, depot: o.depot, licence: o.licence, octets: o.octets(), quatre_bits: o.quatre_bits, avertissement: o.avertissement,
            // La carte entière, sans rien d'autre dessus : si même là il ne tient pas, inutile de télécharger ses poids.
            refus: carte.as_ref().and_then(|c| paliers(o, Some(c.totale_mo as f64 / 1024.0), 200.0).err()).filter(|t| t.contains("trop petite")).map(|_| format!("{} ne s'entraîne pas sur cette carte : il lui faut plus de mémoire. Il garde ses leçons et ses exemples.", o.nom)), present: self.poids_presents(o) }).collect();
        if !modeles.iter().any(|m| m.present) { manque.push("Aucun poids d'origine n'est téléchargé : choisis le modèle à entraîner.".into()); }
        Etat { installe, possible, versions: fiche.versions, morceaux, a_telecharger, place_libre, place_voulue, carte, modeles, manque }
    }
    /// Ce qui empêche ce PC d'entraîner, avant même de télécharger.
    fn manque(&self, carte: Option<&Carte>) -> Vec<String> {
        if !self.carte { return vec![]; }
        let mut l = vec![];
        match carte {
            None => l.push("Il faut une carte graphique NVIDIA : JARVIS n'en voit pas sur ce PC.".into()),
            Some(c) if !c.pilote_ok() => l.push(format!("Le pilote de ta carte graphique est trop ancien ({}) : mets-le à jour depuis l'application NVIDIA ({PILOTE} ou plus).", c.pilote)),
            _ => {}
        }
        // PyTorch et llama.cpp s'appuient dessus ; presque tous les PC l'ont déjà par un jeu ou un logiciel.
        #[cfg(windows)]
        if !std::env::var_os("SystemRoot").is_some_and(|r| Path::new(&r).join("System32").join("msvcp140.dll").is_file()) { l.push("Il manque « Microsoft Visual C++ 2015-2022 (x64) » : installe-le depuis le site de Microsoft.".into()); }
        l
    }

    /// Sur un clic de Kayd. Une coupure, un STOP ou une fermeture : le prochain appel reprend où il en était.
    pub async fn installer(&self, j: &Jeton, suivi: &(dyn Fn(Avance) + Sync)) -> Result<(), Panne> {
        let _place = self.place()?;
        if self.installe() { return Ok(()); }
        if let Some(m) = self.manque(carte().as_ref()).into_iter().next() { return Err(Panne(m)); }
        let r = &self.racine;
        let ecrit = |_| Panne::de("Impossible d'écrire dans le dossier de JARVIS : le disque est peut-être plein.");
        for d in ["paquets", "outils", "maison/tmp"] { std::fs::create_dir_all(r.join(d)).map_err(ecrit)?; }
        let mut fiche = self.fiche();
        let voulu = if self.carte { PLACE.0 } else { PLACE.1 };
        if fiche.faits.is_empty() && mains::telemetrie::libre(r).is_some_and(|l| l < voulu) { return Err(Panne::de(format!("Il faut {} Go libres sur le disque pour installer l'atelier.", voulu >> 30))); }
        let (paquets, journal) = (r.join("paquets"), r.join("installation.txt"));
        let dit = |t: &str| suivi(Avance { etape: t.into(), ..Default::default() });
        let uv = r.join("outils").join(format!("uv{}", std::env::consts::EXE_SUFFIX));
        for etape in ETAPES {
            if fiche.faits.iter().any(|f| f == etape) { continue; }
            if !j.vivant() { return Err(Panne::de(ARRETE)); }
            match etape {
                "uv" => {
                    let f = paquet(UV);
                    prendre(&paquets, &f, "Téléchargement de l'installateur", (0, f.octets), j, suivi).await?;
                    deballer(&paquets.join(&f.nom), &r.join("outils"), &["uv.exe"], &journal, j).await?;
                }
                "python" => {
                    dit("Installation d'un Python à part");
                    self.uv(&uv, &["python", "install", PYTHON, "--no-bin"], 15, &journal, j).await.map_err(|p| secours(p, "Python n'a pas pu être téléchargé. Vérifie ta connexion et réessaie."))?;
                    let env = r.join("env");
                    self.uv(&uv, &["venv", "--clear", "--python", PYTHON, &env.to_string_lossy()], 5, &journal, j).await.map_err(|p| secours(p, "Le Python de l'atelier n'a pas pu être préparé."))?;
                }
                "bibliotheques" => {
                    // Le plus gros morceau est pris par nous : une coupure à 1,9 Go ne fait pas tout recommencer.
                    let f = paquet(self.torch());
                    prendre(&paquets, &f, "Téléchargement de PyTorch", (0, f.octets), j, suivi).await?;
                    dit("Installation des bibliothèques : quelques minutes");
                    let v = r.join("paquets").join("versions.txt");
                    std::fs::write(&v, sur_place(&std::fs::read_to_string(self.versions()).unwrap_or_default(), &paquets.join(&f.nom), &f.empreinte)?).map_err(ecrit)?;
                    let (py, v) = (self.python().to_string_lossy().into_owned(), v.to_string_lossy().into_owned());
                    self.uv(&uv, &["pip", "sync", "--python", &py, "--torch-backend", if self.carte { "cu130" } else { "cpu" }, "--require-hashes", "--no-build", &v], 60, &journal, j).await
                        .map_err(|p| secours(p, "Les bibliothèques n'ont pas pu être installées. Vérifie ta connexion et la place sur le disque, puis réessaie : rien n'est à refaire."))?;
                }
                "llama" => {
                    let f = paquet(LLAMA_PRET);
                    prendre(&paquets, &f, "Téléchargement de llama.cpp", (0, f.octets), j, suivi).await?;
                    deballer(&paquets.join(&f.nom), &r.join("llama"), &["llama-quantize.exe", ".dll"], &journal, j).await?;
                    let l = convertisseur(&std::fs::read_to_string(self.livre("convertisseur.txt")).map_err(|_| Panne::de("Il manque un fichier de l'atelier : réinstalle JARVIS."))?)?;
                    let total = l.iter().map(|f| f.octets).sum();
                    let mut avant = 0;
                    for f in &l { prendre(&r.join("convertisseur"), f, "Téléchargement du convertisseur", (avant, total), j, suivi).await?; avant += f.octets; }
                }
                _ => {
                    dit("Vérification : un vrai calcul");
                    let v = match self.python_fait(&r.join("verification"), json!({ "action": "verifier" }), j, &|| true, &|_| {}).await {
                        Ok(Fin::Fini(v)) => v["versions"].clone(),
                        Err(Echec::Autre(p)) => return Err(p),
                        _ => return Err(Panne::de("La vérification de l'atelier n'a pas abouti. Réessaie.")),
                    };
                    let mut c = Command::new(self.python());
                    c.arg(r.join("convertisseur/convert_hf_to_gguf.py")).arg("--help").current_dir(r.join("verification"));
                    enfermer(&mut c, r, false);
                    if !attendre(c, &journal, 5, j, &|| {}).await? { return Err(Panne::de("Le convertisseur ne démarre pas. Désinstalle l'atelier et réessaie.")); }
                    // Sans rien à faire, il montre son mode d'emploi : s'il manque une bibliothèque à Windows, il ne montre rien.
                    let notice = r.join("verification").join("notice.txt");
                    let mut c = Command::new(self.reducteur());
                    c.arg("--help").current_dir(r.join("verification"));
                    attendre(c, &notice, 2, j, &|| {}).await?;
                    if !std::fs::read_to_string(&notice).unwrap_or_default().contains("Q4_K_M") { return Err(Panne::de("llama.cpp ne démarre pas : installe « Microsoft Visual C++ 2015-2022 (x64) » depuis le site de Microsoft, puis réessaie.")); }
                    fiche.versions = v;
                    fiche.versions["llama.cpp"] = json!(LLAMA);
                }
            }
            fiche.faits.push(etape.into());
            mains::ecrire_json(&r.join("installe.json"), &fiche).map_err(|_| Panne::de("Impossible d'écrire dans le dossier de JARVIS : le disque est peut-être plein."))?;
        }
        // Les paquets ont servi : autant de place rendue.
        for d in ["paquets", "cache", "verification", "maison/tmp"] { let _ = std::fs::remove_dir_all(r.join(d)); }
        Ok(())
    }

    pub(crate) fn reducteur(&self) -> std::path::PathBuf { self.racine.join("llama").join(format!("llama-quantize{}", std::env::consts::EXE_SUFFIX)) }
    async fn uv(&self, uv: &Path, a: &[&str], minutes: u64, journal: &Path, j: &Jeton) -> Result<(), Panne> {
        let mut c = Command::new(uv);
        c.args(a).current_dir(&self.racine);
        enfermer(&mut c, &self.racine, true);
        if attendre(c, journal, minutes, j, &|| {}).await? { Ok(()) } else { Err(Panne::de("")) }
    }

    /// Les poids d'origine d'un modèle, sur un clic de Kayd. Reprise possible à l'octet près.
    pub async fn poids(&self, origine: &str, j: &Jeton, suivi: &(dyn Fn(Avance) + Sync)) -> Result<(), Panne> {
        let _place = self.place()?;
        let o = self.origine(origine)?;
        let d = self.dossier_poids(o);
        std::fs::create_dir_all(&d).map_err(|_| Panne::de("Impossible d'écrire dans le dossier de JARVIS."))?;
        let l = fichiers(o);
        let deja = |f: &Fichier| if present(&d, f) { f.octets } else { std::fs::metadata(d.join(format!("{}.partiel", f.nom))).map_or(0, |m| m.len()) };
        let reste = o.octets().saturating_sub(l.iter().map(deja).sum());
        if mains::telemetrie::libre(&d).is_some_and(|p| p < reste + (2 << 30)) { return Err(Panne::de(format!("Il manque de la place : {} demande encore {:.0} Go sur le disque, plus 2 Go de marge.", o.nom, reste as f64 / 1e9))); }
        let mut avant = 0;
        for f in &l { prendre(&d, f, &format!("Téléchargement de {}", o.nom), (avant, o.octets()), j, suivi).await?; avant += f.octets; }
        Ok(())
    }

    /// Tout l'atelier, poids d'origine et entraînements en cours compris ; les modèles déjà dans Ollama restent.
    /// Pas de corbeille pour des dizaines de Go : la fenêtre de Windows demande d'abord. Faux : Kayd a dit non. À appeler hors du fil de l'interface.
    pub fn desinstaller(&self, mains: &Mains) -> Result<bool, Panne> { self.effacer(mains, &self.racine, "désinstaller l'atelier d'entraînement", "il faudra tout télécharger de nouveau pour entraîner un modèle") }
    /// Seulement les poids d'origine d'un modèle.
    pub fn effacer_poids(&self, mains: &Mains, origine: &str) -> Result<bool, Panne> { self.effacer(mains, &self.dossier_poids(self.origine(origine)?), "effacer des poids d'origine", "il faudra les télécharger de nouveau pour entraîner ce modèle") }
    fn effacer(&self, mains: &Mains, d: &Path, action: &'static str, raison: &str) -> Result<bool, Panne> {
        let _place = self.place()?;
        if !d.is_dir() { return Ok(true); }
        if !mains.confirmer(Verrou::Suppression, action, format!("{} ({:.1} Go)", d.display(), poids_du_dossier(d) as f64 / 1e9), raison) { return Ok(false); }
        // Un lien rencontré est effacé, jamais suivi.
        std::fs::remove_dir_all(d).map_err(|_| Panne::de("Windows n'a pas tout effacé : ferme ce qui utilise l'atelier et réessaie."))?;
        Ok(true)
    }
}

fn secours(p: Panne, t: &str) -> Panne { if p.0.is_empty() { Panne::de(t) } else { p } }
fn paquet(p: Paquet) -> Fichier { Fichier { nom: p.0.into(), adresse: p.1.into(), octets: p.2, empreinte: p.3.into() } }
fn fichiers(o: &Origine) -> Vec<Fichier> { o.fichiers.iter().map(|f| Fichier { nom: f.0.into(), adresse: format!("https://huggingface.co/{}/resolve/{}/{}", o.depot, o.version, f.0), octets: f.1, empreinte: f.2.into() }).collect() }
fn poids_du_dossier(d: &Path) -> u64 { std::fs::read_dir(d).into_iter().flatten().flatten().map(|e| match e.file_type() { Ok(t) if t.is_dir() => poids_du_dossier(&e.path()), Ok(t) if t.is_file() => e.metadata().map_or(0, |m| m.len()), _ => 0 }).sum() }

/// Les versions figées, avec le PyTorch déjà téléchargé et vérifié à la place de celui du site : jamais pris deux fois.
fn sur_place(versions: &str, torch: &Path, empreinte: &str) -> Result<String, Panne> {
    let casse = || Panne::de("Il manque un fichier de l'atelier : réinstalle JARVIS.");
    let u = reqwest::Url::from_file_path(torch).map_err(|_| casse())?;
    if !versions.lines().any(|l| l.starts_with("torch==")) { return Err(casse()); }
    Ok(versions.lines().map(|l| if l.starts_with("torch==") { format!("torch @ {u} --hash=sha256:{empreinte}\n") } else { format!("{l}\n") }).collect())
}

/// La liste livrée avec l'atelier : « empreinte taille chemin ». Le code de conversion de llama.cpp, fichier par fichier, à sa version figée.
fn convertisseur(t: &str) -> Result<Vec<Fichier>, Panne> {
    t.lines().map(|l| {
        let m: Vec<&str> = l.split(' ').collect();
        let [e, n, f] = m[..] else { return None };
        let sur = f.split('/').all(|p| !p.is_empty() && !p.starts_with('.') && p.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c)));
        (sur && e.len() == 64).then_some(())?;
        Some(Fichier { nom: f.into(), adresse: format!("https://raw.githubusercontent.com/ggml-org/llama.cpp/{LLAMA}/{f}"), octets: n.parse().ok()?, empreinte: e.into() })
    }).collect::<Option<Vec<_>>>().filter(|l| l.len() > 100).ok_or(Panne::de("Un fichier de l'atelier est abîmé : réinstalle JARVIS."))
}

/// Sort d'une archive vérifiée les seuls fichiers voulus, à plat. Ailleurs que sous Windows (essais), `tar` s'en charge.
async fn deballer(archive: &Path, vers: &Path, voulus: &[&str], journal: &Path, j: &Jeton) -> Result<(), Panne> {
    let casse = || Panne::de("Une archive de l'atelier n'a pas pu être ouverte. Réessaie.");
    std::fs::create_dir_all(vers).map_err(|_| casse())?;
    if cfg!(windows) {
        let mut z = zip::ZipArchive::new(std::fs::File::open(archive).map_err(|_| casse())?).map_err(|_| casse())?;
        for i in 0..z.len() {
            let mut f = z.by_index(i).map_err(|_| casse())?;
            let Some(n) = f.enclosed_name().and_then(|n| n.file_name().map(|n| n.to_string_lossy().into_owned())) else { continue };
            if f.is_file() && voulus.iter().any(|v| n == *v || (v.starts_with('.') && n.ends_with(v))) { std::io::copy(&mut f, &mut std::fs::File::create(vers.join(&n)).map_err(|_| casse())?).map_err(|_| casse())?; }
        }
        return Ok(());
    }
    let mut c = Command::new("tar");
    c.arg("xzf").arg(archive).args(["--strip-components", "1", "-C"]).arg(vers);
    if attendre(c, journal, 5, j, &|| {}).await? { Ok(()) } else { Err(casse()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    #[test]
    fn carte_et_pilote() {
        let c = lire_carte("NVIDIA GeForce RTX 5070, 591.44, 12227, 10880\n").unwrap();
        assert!(c.nom == "NVIDIA GeForce RTX 5070" && c.pilote_ok() && (c.libre_go() - 10.625).abs() < 0.01);
        assert!(!lire_carte("NVIDIA GeForce RTX 5070, 572.10, 12227, 10880").unwrap().pilote_ok());
        for t in ["", "NVIDIA-SMI has failed", "x, 580.1, [N/A], [N/A]"] { assert!(lire_carte(t).is_none(), "{t}"); }
    }
    fn vrai(donnees: &Path) -> Atelier { Atelier::ouvrir(donnees, PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("atelier/atelier.py")) }
    #[test]
    fn versions_figees() {
        let l = convertisseur(&std::fs::read_to_string(vrai(Path::new("x")).livre("convertisseur.txt")).unwrap()).unwrap();
        assert!(l.iter().any(|f| f.nom == "convert_hf_to_gguf.py") && l.iter().any(|f| f.nom == "conversion/gemma.py"));
        for t in ["", "abc 12 ../x.py", &format!("{} 12 ../x.py\n", "a".repeat(64))] { assert!(convertisseur(t).is_err()); }
        // Chaque bibliothèque a son numéro exact et son empreinte, et PyTorch est bien celui qu'on télécharge.
        for (f, torch) in [("versions.txt", TORCH_CARTE), ("versions-sans-carte.txt", TORCH_SIMPLE)] {
            let t = std::fs::read_to_string(vrai(Path::new("x")).livre(f)).unwrap();
            assert!(t.lines().count() > 40 && t.lines().all(|l| l.contains("==") && l.contains(" --hash=sha256:")), "{f}");
            assert!(t.lines().any(|l| l.starts_with("torch==2.14.1+") && l.contains(torch.3)), "{f}");
        }
    }
    #[test]
    fn pytorch_pris_une_seule_fois() {
        let f = std::env::temp_dir().join("Données de Léo").join(TORCH_SIMPLE.0);
        let t = sur_place("a==1 --hash=sha256:1\ntorch==2.14.1+cpu --hash=sha256:2\ntorchvision==3 --hash=sha256:3\n", &f, "abc").unwrap();
        let l: Vec<&str> = t.lines().collect();
        assert!(l.len() == 3 && l[1].starts_with("torch @ file:///") && l[1].contains("Donn%C3%A9es%20de%20L%C3%A9o") && l[1].ends_with(" --hash=sha256:abc"), "{t}");
        assert!(sur_place("a==1", &f, "abc").is_err());
    }
    #[test]
    fn etat_avant_installation() {
        let d = tempfile::tempdir().unwrap();
        let e = vrai(d.path()).etat();
        assert!(!e.installe && e.modeles.len() == ORIGINES.len() && e.modeles.iter().all(|m| !m.present));
        assert!(e.a_telecharger > 2_200_000_000 && e.manque.iter().any(|m| m.contains("n'est pas installé")));
        assert!(!d.path().join("entrainement").exists(), "regarder n'écrit rien");
    }
    #[test]
    fn effacer_demande_toujours() {
        use mains::{Confirmateur, Reponse};
        struct Dit(Reponse);
        impl Confirmateur for Dit { fn demander(&self, _: &mains::Demande) -> Reponse { self.0 } }
        let d = tempfile::tempdir().unwrap();
        let a = vrai(d.path());
        std::fs::create_dir_all(a.racine.join("poids")).unwrap();
        for (r, reste) in [(Reponse::Non, true), (Reponse::Oui, false)] {
            let m = Mains::avec_confirmateur(mains::Dossiers { racine: d.path().join("m") }, Box::new(Dit(r)));
            assert_eq!(a.desinstaller(&m).unwrap(), !reste);
            assert_eq!(a.racine.exists(), reste);
        }
    }
}
