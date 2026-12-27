//! Les images et autres fichiers du coffre : les trouver, les montrer, en coller une nouvelle comme Obsidian.
//! La page ne lit jamais le disque : elle demande une image citée dans une note, le code vérifie qu'elle est bien dans le coffre.

use crate::action::{Action, Etat, Resultat};
use crate::annuler::{empreinte, Inverse};
use crate::chemins::{extension, verifier_nom};
use crate::coffre::{presence, verifier_dedans, Fichier, Presence};
use crate::liens::{cle, depuis, dossier, nom, Genre, Plan};
use crate::{rangement, Mains, Origine, Refus};
use chrono::Local;
use std::path::Path;
use std::sync::Arc;

const IMAGE_MAX: u64 = 25_000_000;
const MONTREES: &[&str] = &["png", "jpg", "jpeg", "gif", "webp", "bmp", "avif", "svg"];

/// Le vrai genre d'une image, lu dans ses premiers octets : le nom ne prouve rien.
pub fn genre_image(o: &[u8]) -> Option<&'static str> {
    Some(match o {
        [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, ..] => "png",
        [0xFF, 0xD8, 0xFF, ..] => "jpg",
        [b'G', b'I', b'F', b'8', b'7' | b'9', b'a', ..] => "gif",
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => "webp",
        _ => return None,
    })
}
/// Une image que la page peut montrer ; un SVG n'y est jamais qu'une image, sans script.
fn montrable(o: &[u8]) -> bool {
    let svg = || std::str::from_utf8(o).is_ok_and(|t| t.trim_start_matches('\u{feff}').trim_start().starts_with('<') && t.contains("<svg"));
    genre_image(o).is_some() || o.starts_with(b"BM") || o.get(4..12) == Some(b"ftypavif") || svg()
}

impl Mains {
    /// Les fichiers du coffre qui ne sont pas des notes. Relus au plus toutes les 3 secondes.
    pub fn pieces(&self) -> Arc<Vec<Fichier>> {
        self.pieces_et_plan().0
    }
    fn pieces_et_plan(&self) -> (Arc<Vec<Fichier>>, Arc<Plan>) {
        let vues = || self.coffre.pieces.lock().unwrap_or_else(|p| p.into_inner()).clone();
        if let Some((_, l, p)) = vues().filter(|(t, ..)| t.elapsed().as_secs() < 3) { return (l, p); }
        let _ = self.notes();
        vues().map_or_else(|| (Arc::default(), Arc::new(Plan::de(std::iter::empty()))), |x| (x.1, x.2))
    }
    /// Le fichier qu'une note cite : « a.png », « Images/a.png », « ../Images/a.png ». Comme Obsidian : par son chemin, sinon par son nom.
    pub fn piece_trouver(&self, cible: &str, note: &str) -> Result<String, Refus> {
        const NON: &str = "Introuvable dans ton coffre.";
        if cible.is_empty() || cible.len() > 1000 { return Err(Refus::de(NON)); }
        let (l, plan) = self.pieces_et_plan();
        plan.viser(cible, dossier(note), Genre::Markdown).and_then(|i| l.get(i)).map(|f| f.chemin.clone()).ok_or(Refus::de(NON))
    }
    /// Les octets d'une image citée par une note. Une vraie image, dans le coffre, de taille raisonnable ; rien d'autre.
    pub fn image_du_coffre(&self, cible: &str, note: &str) -> Result<Vec<u8>, Refus> {
        if !MONTREES.contains(&extension(Path::new(cible)).as_str()) { return Err(Refus::de("Ce n'est pas une image.")); }
        let rel = verifier_dedans(&self.piece_trouver(cible, note)?)?;
        let p = self.chemin_dedans(&rel)?;
        if Self::en_attente_icloud(&p) { return Err(Refus::de("Image encore dans iCloud.")); }
        let m = std::fs::symlink_metadata(&p)?;
        if !m.is_file() { return Err(Refus::de("Ce n'est pas une image.")); }
        if presence(&m) != Presence::Ici { return Err(Refus::de("Image encore dans iCloud.")); }
        if m.len() > IMAGE_MAX { return Err(Refus::de("Image trop grosse (25 Mo au plus).")); }
        let o = std::fs::read(&p)?;
        if !montrable(&o) { return Err(Refus::de("Ce n'est pas une image.")); }
        Ok(o)
    }
    /// Ouvre un PDF, un son, une vidéo cités par une note, avec le programme de Windows. Un programme passe par le verrou, comme partout.
    pub fn piece_ouvrir(&self, cible: &str, note: &str) -> Resultat {
        match self.piece_trouver(cible, note).and_then(|r| verifier_dedans(&r)).and_then(|r| self.chemin_dedans(&r)) {
            Ok(p) => self.demander(&Action::OuvrirFichier { chemin: p.to_string_lossy().into_owned() }, Origine::Kayd),
            Err(e) => Resultat { etat: Etat::Echec, message: e.0, annulable: None },
        }
    }

    /// Kayd colle ou dépose une image dans une note : elle va dans le dossier de pièces jointes d'Obsidian.
    /// `voulu` : le nom du fichier déposé ; absent, le nom qu'Obsidian donne à une capture. Rend le lien à écrire dans la note.
    pub fn image_coller(&self, octets: &[u8], voulu: Option<&str>, note: &str) -> (Resultat, Option<String>) {
        let r = self.coller(octets, voulu, note);
        let (etat, message, annulable, lien) = match r { Ok((n, l)) => (Etat::Fait, "Image ajoutée.".to_string(), Some(n), Some(l)), Err(e) => (Etat::Echec, e.0, None, None) };
        self.journal.ecrire(crate::Evenement::Action { nom: "ajouter une image".into(), origine: Origine::Kayd, etat, verrou: None, extension: "image".into(), numero: annulable });
        (Resultat { etat, message, annulable }, lien)
    }
    fn coller(&self, octets: &[u8], voulu: Option<&str>, note: &str) -> Result<(u64, String), Refus> {
        if octets.len() as u64 > IMAGE_MAX { return Err(Refus::de("Image trop grosse (25 Mo au plus).")); }
        let ext = genre_image(octets).ok_or_else(|| Refus::de("Ce n'est pas une image PNG, JPEG, WebP ou GIF."))?;
        let reglage: serde_json::Value = std::fs::read(self.coffre().join(".obsidian/app.json")).ok().filter(|o| o.len() < 1_000_000).and_then(|o| serde_json::from_slice(&o).ok()).unwrap_or_default();
        let ici = dossier(note);
        // « / » ou absent : la racine ; « ./ » : à côté de la note ; « ./x » : dessous ; « x » : depuis la racine. Un réglage bizarre : la racine.
        let d = reglage["attachmentFolderPath"].as_str().unwrap_or("").trim().to_string();
        let d = if d.starts_with("./") || d == "." { depuis(ici, &d) } else { depuis("", &d) }.filter(|d| d.is_empty() || verifier_dedans(d).is_ok()).unwrap_or_default();
        let base = voulu.map(|n| { let n = nom(n).to_string(); n.rsplit_once('.').map_or(n.clone(), |x| x.0.to_string()) })
            .map(|n| n.chars().map(|c| if c.is_control() || "\\:*?\"<>|#^[]".contains(c) { ' ' } else { c }).collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ").chars().take(100).collect::<String>().trim_matches(['.', ' ']).to_string())
            .filter(|n| verifier_nom(&format!("{n}.{ext}")).is_ok() && !n.is_empty())
            .unwrap_or_else(|| format!("Pasted image {}", Local::now().format("%Y%m%d%H%M%S")));
        let _seul = self.coffre.ecriture.lock().unwrap_or_else(|p| p.into_inner());
        let (mut rel, mut p) = Default::default();
        for n in 0..1000 {
            let f = if n == 0 { format!("{base}.{ext}") } else { format!("{base} {n}.{ext}") };
            rel = if d.is_empty() { f } else { format!("{d}/{f}") };
            p = self.chemin_dedans(&verifier_dedans(&rel)?)?;
            if std::fs::symlink_metadata(&p).is_err() && !Self::en_attente_icloud(&p) { break; }
        }
        if std::fs::symlink_metadata(&p).is_ok() { return Err(Refus::de("Trop d'images portent ce nom.")); }
        rangement::ecrire_atomique(&p, octets)?;
        *self.coffre.pieces.lock().unwrap_or_else(|p| p.into_inner()) = None;
        let numero = self.registre.ajouter(format!("Image ajoutée : {}", nom(&rel)), Inverse::Retirer { empreinte: empreinte(&p), chemin: p });
        // Comme Obsidian : le nom seul quand il suffit, le chemin sinon ; ou le lien Markdown si Kayd l'a réglé ainsi.
        let seul = self.pieces().iter().filter(|f| cle(nom(&f.chemin)) == cle(nom(&rel))).count() < 2;
        let markdown = reglage["useMarkdownLinks"].as_bool().unwrap_or(false);
        let cible = if markdown || !seul { rel.clone() } else { nom(&rel).to_string() };
        Ok((numero, if markdown { format!("![](</{cible}>)").replace("(</", "(<") } else { format!("![[{cible}]]") }))
    }

    /// Fait venir d'iCloud un fichier du coffre. Peut durer : hors du fil de l'interface.
    pub fn telecharger(&self, chemin: &str) -> Result<(), Refus> {
        let p = self.chemin_dedans(&verifier_dedans(chemin)?)?;
        if Self::en_attente_icloud(&p) { return Err(Refus::de("iCloud n'a pas encore commencé à l'envoyer. Ouvre iCloud, puis réessaie.")); }
        let m = std::fs::symlink_metadata(&p)?;
        if !m.is_file() { return Err(Refus::de("Introuvable.")); }
        // Lire le fichier suffit : Windows demande alors son contenu à iCloud.
        std::io::copy(&mut std::fs::File::open(&p)?, &mut std::io::sink()).map_err(|_| Refus::de("iCloud ne répond pas. Vérifie qu'il est ouvert et que tu es connecté."))?;
        Ok(())
    }
}
