//! Les modèles de voix : adresses figées sur une version, empreintes vérifiées. Rien n'est pris sans un clic de Kayd.

use coeur::telecharger::{present, Fichier};
use serde_json::{json, Value};
use std::path::Path;

macro_rules! w { ($n:literal) => { concat!("https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/", $n) } }
macro_rules! p { ($n:literal) => { concat!("https://huggingface.co/rhasspy/piper-voices/resolve/97f2183611472245675bc257b5849a85ad0e853e/", $n) } }

pub const EVEIL: Fichier = Fichier { nom: "ggml-base-q5_1.bin", adresse: w!("ggml-base-q5_1.bin"), octets: 59_707_625, empreinte: "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898" };
pub const PRECIS: Fichier = Fichier { nom: "ggml-small-q5_1.bin", adresse: w!("ggml-small-q5_1.bin"), octets: 190_085_487, empreinte: "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb" };
pub const FICHIERS: Fichier = Fichier { nom: "ggml-large-v3-turbo-q5_0.bin", adresse: w!("ggml-large-v3-turbo-q5_0.bin"), octets: 574_041_195, empreinte: "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2" };
/// Voix de secours. « alan » (britannique) est écartée : sa licence n'est pas libre.
pub const PAROLE: [Fichier; 4] = [
    Fichier { nom: "fr.onnx", adresse: p!("fr/fr_FR/upmc/medium/fr_FR-upmc-medium.onnx"), octets: 76_753_841, empreinte: "5fb1f33170653efe62f5d209d7c89743c5402e24e6010cb0b66cd39ec836e315" },
    Fichier { nom: "fr.onnx.json", adresse: p!("fr/fr_FR/upmc/medium/fr_FR-upmc-medium.onnx.json"), octets: 6307, empreinte: "ee6df9a4ee72b042c0f8dc666bf3045c8a0c126c71b7bc5e45d2c61bcbdf8954" },
    Fichier { nom: "en.onnx", adresse: p!("en/en_GB/northern_english_male/medium/en_GB-northern_english_male-medium.onnx"), octets: 63_221_984, empreinte: "41199d55776c142c151e018cf77bea80ca5f01b7b834f81cd781df5b751bf2fb" },
    Fichier { nom: "en.onnx.json", adresse: p!("en/en_GB/northern_english_male/medium/en_GB-northern_english_male-medium.onnx.json"), octets: 6267, empreinte: "0159d481609238e47e31114496d004b86d7b49d1f95a81adfb6e5ff758d99013" },
];

pub struct Paquet { pub id: &'static str, pub nom: &'static str, pub licence: &'static str, pub fichiers: Vec<Fichier> }
pub fn paquets() -> Vec<Paquet> {
    vec![
        Paquet { id: "ecoute", nom: "Écouter (Whisper)", licence: "MIT", fichiers: vec![EVEIL, PRECIS] },
        Paquet { id: "parole", nom: "Parler (Piper, une voix par langue)", licence: "voix CC BY-SA 4.0", fichiers: PAROLE.to_vec() },
        Paquet { id: "fichiers", nom: "Mieux lire les enregistrements (Whisper turbo)", licence: "MIT", fichiers: vec![FICHIERS] },
    ]
}
pub fn installe(dossier: &Path, id: &str) -> bool { paquets().iter().any(|p| p.id == id && p.fichiers.iter().all(|f| present(dossier, f))) }
pub fn vue(dossier: &Path) -> Value {
    json!(paquets().iter().map(|p| json!({ "id": p.id, "nom": p.nom, "licence": p.licence, "octets": p.fichiers.iter().map(|f| f.octets).sum::<u64>(), "installe": installe(dossier, p.id) })).collect::<Vec<_>>())
}
