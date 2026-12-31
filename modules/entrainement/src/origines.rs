//! Les modèles qui s'entraînent : d'où viennent leurs vrais poids, ce qu'ils pèsent, ce qu'ils demandent à la carte.
//! Adresses, tailles et empreintes sont écrites ici (relevées sur huggingface.co le 30/12/2026). Un modèle absent ne s'entraîne pas.

use serde::{Deserialize, Serialize};

pub struct Origine {
    /// Ses noms dans Ollama.
    pub noms: &'static [&'static str],
    pub nom: &'static str,
    pub depot: &'static str,
    /// La version figée du dépôt : ce qu'elle contient ne peut plus changer.
    pub version: &'static str,
    pub licence: &'static str,
    /// Une version déjà en 4 bits, plus légère. Pour information : la fusion demande les vrais poids, qui servent donc aux deux.
    pub quatre_bits: Option<&'static str>,
    /// Les 4 bits abîment-ils trop ce modèle ? Alors il s'entraîne en 16 bits, ou pas du tout.
    pub quatre_bits_ok: bool,
    /// Ce qu'il occupe sur la carte une fois chargé, en Go : (4 bits, 16 bits). Calculé d'après ses tenseurs, à vérifier par l'essai.
    pub charge_go: (f64, f64),
    pub avertissement: Option<&'static str>,
    /// Ce que devient sa ligne RENDERER : Ollama devine celle de Gemma 4 d'après le nom du modèle, et un nom neuf le tromperait.
    pub rendu: Option<&'static str>,
    /// Le modèle porte aussi un accélérateur, réglé sur les anciens poids : il est laissé de côté à la conversion.
    pub accelerateur: bool,
    /// (nom, octets, empreinte)
    pub fichiers: &'static [(&'static str, u64, &'static str)],
}
impl Origine {
    pub fn octets(&self) -> u64 { self.fichiers.iter().map(|f| f.1).sum() }
    /// Le nom de son dossier.
    pub fn dossier(&self) -> &'static str { self.depot.rsplit('/').next().unwrap_or(self.depot) }
}

/// Le modèle visé, par son nom dans Ollama (« qwen3-vl:8b-instruct »).
pub fn trouver(nom: &str) -> Option<&'static Origine> { ORIGINES.iter().find(|o| o.noms.iter().any(|n| *n == nom.trim())) }

pub static ORIGINES: [Origine; 4] = [
    Origine {
        noms: &["gemma4:12b"], nom: "Gemma 4 12B", depot: "google/gemma-4-12B-it", version: "43c9d014b231474fa7212dbb48a762566c2b255d", licence: "Apache 2.0",
        quatre_bits: None, quatre_bits_ok: true, charge_go: (7.3, 22.3),
        avertissement: Some("Juste sur une carte de 12 Go : ferme les jeux et les vidéos, et lance d'abord l'essai."),
        rendu: Some("gemma4-large"), accelerateur: false,
        fichiers: &[
            ("chat_template.jinja", 18_683, "ae53464bf3be25802b3a5b37def7fd89667067d7577049b3b2d74c4d8de4c6d4"),
            ("config.json", 4_423, "478c46e8d2c52d5c2d85bf67e3b3e8c90e7c9d91086cee27e3c267907e936bd9"),
            ("generation_config.json", 260, "a8349d9bd64cc5841297fcb5002f0fdc4749c473c8f1b10ea337f9ce4ee7014e"),
            ("model.safetensors", 23_919_549_408, "5a84cb313260ac447237b890387116dfa8682e49a6b44bc585ae8353abbff18d"),
            ("processor_config.json", 1_382, "6b938e76555b3e9946890770e1abcd442a4718f34041a58e8139dc8ad34545c9"),
            ("tokenizer.json", 32_157_161, "9788bdb6a021b3170357cd3587b5d622b1177561ad3c5bf43d73728fd71aeacb"),
            ("tokenizer_config.json", 3_089, "a62f4e85a47c0c136edaaa3a4f591fd6783717299a9def47e5ad03a49f6a5eb9"),
        ],
    },
    Origine {
        noms: &["qwen3-vl:8b-instruct"], nom: "Qwen3-VL 8B Instruct", depot: "Qwen/Qwen3-VL-8B-Instruct", version: "0c351dd01ed87e9c1b53cbc748cba10e6187ff3b", licence: "Apache 2.0",
        quatre_bits: Some("unsloth/Qwen3-VL-8B-Instruct-unsloth-bnb-4bit"), quatre_bits_ok: true, charge_go: (7.0, 16.4),
        avertissement: None,
        rendu: None, accelerateur: false,
        fichiers: &[
            ("chat_template.json", 5_499, "5c72a170d2a4a1a3bc5adad2e689ae28138a9700e5b8c96c0266331e86c0acce"),
            ("config.json", 1_474, "5cd452860dc1e9c29dd71cc3cef7f39b338b7a40793f7a260655c2d3568f3661"),
            ("generation_config.json", 269, "8469742d1fce0de951c8909b26a2c0c0d8490837ce476efb114da9e0cefc4d44"),
            ("merges.txt", 1_671_839, "599bab54075088774b1733fde865d5bd747cbcc7a547c5bc12610e874e26f5e3"),
            ("model-00001-of-00004.safetensors", 4_902_275_944, "d5d0aef0eb170fc7453a296c43c0849a56f510555d3588e4fd662bb35490aefa"),
            ("model-00002-of-00004.safetensors", 4_915_962_496, "8be88fb5501e4d5719a6d4cc212e6a13480330e74f3e8c77daa1a68f199106b5"),
            ("model-00003-of-00004.safetensors", 4_999_831_048, "83de00eafe6e0d57ccd009dbcf71c9974d74df2f016c27afb7e95aafd16b2192"),
            ("model-00004-of-00004.safetensors", 2_716_270_024, "0a88b98e9f96270973f567e6a2c103ede6ccdf915ca3075e21c755604d0377a5"),
            ("model.safetensors.index.json", 67_759, "520b2e05079402e9468a8701d03d1154d14b2599593afb6effa7fb60c1bff070"),
            ("preprocessor_config.json", 390, "27225450ac9c6529872ee1924fcb0962ff5634834f817040f444118116f4e516"),
            ("tokenizer.json", 7_032_403, "a5d85b6dcc535e6b93115a9ef287e6132fdbf30270da6218194ba742261173c7"),
            ("tokenizer_config.json", 10_868, "c2da771801886ad9ae98181793ffd3dfb7f1af30f6f7c6a4e15d7dbba52e2399"),
            ("video_preprocessor_config.json", 385, "7768af27c1fafa9cc9011c1dc20067e03f8915e03b63504550e11d5066986d13"),
            ("vocab.json", 2_776_833, "ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910"),
        ],
    },
    Origine {
        noms: &["qwen3-vl:8b", "qwen3-vl:8b-thinking", "qwen3-vl:latest"], nom: "Qwen3-VL 8B (qui réfléchit)", depot: "Qwen/Qwen3-VL-8B-Thinking", version: "92f3c4b4feadd3a016ef468d103bb5f58b2a2c6b", licence: "Apache 2.0",
        quatre_bits: Some("unsloth/Qwen3-VL-8B-Thinking-unsloth-bnb-4bit"), quatre_bits_ok: true, charge_go: (7.0, 16.4),
        avertissement: Some("Ce modèle réfléchit avant chaque réponse : l'entraînement n'apprend que la réponse. « qwen3-vl:8b-instruct » apprend mieux."),
        rendu: None, accelerateur: false,
        fichiers: &[
            ("chat_template.json", 5_412, "7dc0b863a3cf9320e063574e0adb1382a22a089f1eeb8bfbe33cc69c5c2cc1e5"),
            ("config.json", 1_474, "5cd452860dc1e9c29dd71cc3cef7f39b338b7a40793f7a260655c2d3568f3661"),
            ("generation_config.json", 270, "fe72e86576da6dc6886b1083d9216296dcfa085e7a86feb3c8888a1faa52e656"),
            ("merges.txt", 1_671_839, "599bab54075088774b1733fde865d5bd747cbcc7a547c5bc12610e874e26f5e3"),
            ("model-00001-of-00004.safetensors", 4_902_275_944, "9a2ad68570fe788a0bbf03ed07c1d32cea83884fa328c587a5ef97d797cf2e91"),
            ("model-00002-of-00004.safetensors", 4_915_962_496, "5192d62fbc367626d743551b6a91461bfae305db6cf71eaeade89598d21e4f7d"),
            ("model-00003-of-00004.safetensors", 4_999_831_048, "4931c8b5e85666292daa65153726b20030f54d81d8f51d732a367b9e051e5fbc"),
            ("model-00004-of-00004.safetensors", 2_716_270_024, "ef14a367ae345934318ea7b06bf404b97c3a312418f40dd5f92d8296af96de13"),
            ("model.safetensors.index.json", 67_759, "520b2e05079402e9468a8701d03d1154d14b2599593afb6effa7fb60c1bff070"),
            ("preprocessor_config.json", 390, "27225450ac9c6529872ee1924fcb0962ff5634834f817040f444118116f4e516"),
            ("tokenizer.json", 7_032_403, "a5d85b6dcc535e6b93115a9ef287e6132fdbf30270da6218194ba742261173c7"),
            ("tokenizer_config.json", 10_781, "7b501e639b4d107a23effbe30390ee33d553f722467f7ac8e2744d7ff5d3a7d5"),
            ("video_preprocessor_config.json", 385, "7768af27c1fafa9cc9011c1dc20067e03f8915e03b63504550e11d5066986d13"),
            ("vocab.json", 2_776_833, "ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910"),
        ],
    },
    Origine {
        noms: &["qwen3.5:9b"], nom: "Qwen 3.5 9B", depot: "Qwen/Qwen3.5-9B", version: "c202236235762e1c871ad0ccb60c8ee5ba337b9a", licence: "Apache 2.0",
        quatre_bits: None, quatre_bits_ok: false, charge_go: (7.5, 18.1),
        avertissement: Some("Ce modèle supporte mal d'être entraîné en 4 bits : il lui faut une carte de 22 Go environ."),
        rendu: None, accelerateur: true,
        fichiers: &[
            ("LICENSE", 11_544, "bbedc3fda3305820b977265f01b8619d87570a6739de3a5582c3464840f1e57a"),
            ("chat_template.jinja", 7_756, "a4aee8afcf2e0711942cf848899be66016f8d14a889ff9ede07bca099c28f715"),
            ("config.json", 3_126, "d0883072e01861ed0b2d47be3c16c36a8e81c224c7ffaa310c6558fb3f932b05"),
            ("merges.txt", 3_353_259, "a9d356d7bdf1ef4949e3e748e95b8e10ad9d4e2e838eddc38a0a7b6b94d1db8d"),
            ("model.safetensors-00001-of-00004.safetensors", 5_276_436_216, "db6f444b43d318c92f360a13a25561a6a65b10c0631b8ed305a426dbaa6c380e"),
            ("model.safetensors-00002-of-00004.safetensors", 5_335_161_512, "31c7d7e2dd5d207840b31cc59083c8f4c4718959149e0358c0364052bb9a0330"),
            ("model.safetensors-00003-of-00004.safetensors", 5_368_717_440, "7ec36ba3a4176a44c3c0876ad80c56a2f70c84bf008d82e9501df642f17dadec"),
            ("model.safetensors-00004-of-00004.safetensors", 3_325_995_712, "b62b0c4cd7e44edee103ee8f4fe225f246d5e768e07bfd5f25b63a8aa1fdd0c6"),
            ("model.safetensors.index.json", 79_657, "26d3539b516be613f39563617cb9d33b3f83d401298125be392c80cefb8f7fe5"),
            ("preprocessor_config.json", 390, "27225450ac9c6529872ee1924fcb0962ff5634834f817040f444118116f4e516"),
            ("tokenizer.json", 12_807_982, "5f9e4d4901a92b997e463c1f46055088b6cca5ca61a6522d1b9f64c4bb81cb42"),
            ("tokenizer_config.json", 16_710, "316230d6a809701f4db5ea8f8fc862bc3a6f3229c937c174e674ff3ca0a64ac8"),
            ("video_preprocessor_config.json", 385, "7768af27c1fafa9cc9011c1dc20067e03f8915e03b63504550e11d5066986d13"),
            ("vocab.json", 6_722_759, "ce99b4cb2983d118806ce0a8b777a35b093e2000a503ebde25853284c9dfa003"),
        ],
    },
];

/// Le modèle minuscule des essais automatiques, sans carte. Jamais montré dans l'application.
pub static ESSAI: Origine = Origine {
    noms: &["smollm2:135m-instruct-q4_K_M"], nom: "SmolLM2 135M", depot: "HuggingFaceTB/SmolLM2-135M-Instruct", version: "12fd25f77366fa6b3b4b768ec3050bf629380bac", licence: "Apache 2.0",
    quatre_bits: None, quatre_bits_ok: true, charge_go: (0.3, 0.4), avertissement: None, rendu: None, accelerateur: false,
    fichiers: &[
        ("config.json", 861, "8eb740e8bbe4cff95ea7b4588d17a2432deb16e8075bc5828ff7ba9be94d982a"),
        ("generation_config.json", 132, "87b916edaaab66b3899b9d0dd0752727dff6666686da0504d89ae0a6e055a013"),
        ("merges.txt", 466_391, "0b54e8aa4e53d5383e2e4bc635a56b43f9647f7b13832d5d9ecd8f82dac4f510"),
        ("model.safetensors", 269_060_552, "5af571cbf074e6d21a03528d2330792e532ca608f24ac70a143f6b369968ab8c"),
        ("special_tokens_map.json", 655, "2b7379f3ae813529281a5c602bc5a11c1d4e0a99107aaa597fe936c1e813ca52"),
        ("tokenizer.json", 2_104_556, "9ca9acddb6525a194ec8ac7a87f24fbba7232a9a15ffa1af0c1224fcd888e47c"),
        ("tokenizer_config.json", 3_764, "4ec77d44f62efeb38d7e044a1db318f6a939438425312dfa333b8382dbad98df"),
        ("vocab.json", 800_662, "82b84012e3add4d01d12ba14442026e49b8cbbaead1f79ecf3d919784f82dc79"),
    ],
};

/// Comment entraîner, décidé tout seul d'après la carte et les exemples.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Reglages {
    /// Exemples à la fois sur la carte, puis groupes ajoutés avant chaque pas : toujours quatre exemples par pas.
    pub lot: u32, pub accumulation: u32,
    /// Morceaux de texte au plus par exemple ; un exemple plus long est écarté, jamais coupé.
    pub longueur: u32,
    pub rang: u32,
    /// Seulement les N dernières couches. Vide : toutes.
    pub couches: Option<u32>,
    pub quatre_bits: bool,
    /// Zéro : d'après le nombre d'exemples.
    pub pas: u32, pub taux: f64,
    /// Plus grand côté d'une image, en points.
    pub image_max: u32,
}

/// Du plus généreux au plus petit : (lot, longueur, rang, seulement la moitié des couches).
const PALIERS: [(u32, u32, u32, bool); 6] = [(2, 2048, 16, false), (1, 2048, 16, false), (1, 1536, 16, false), (1, 1024, 16, false), (1, 1024, 8, false), (1, 768, 8, true)];
/// Ce que Windows, l'écran et CUDA reprennent en plus de ce qu'on lit au départ.
const RESERVE: f64 = 0.6;

/// La mémoire qu'il faudrait, en Go. Estimation prudente : c'est l'essai qui mesure.
fn besoin(charge: f64, (lot, longueur, rang, moitie): (u32, u32, u32, bool)) -> f64 {
    // Les couches apprises et leur suivi, puis le calcul lui-même, qui grandit avec le texte.
    charge + RESERVE + 0.45 * rang as f64 / 16.0 * if moitie { 0.5 } else { 1.0 } + 0.3 + 0.8 * (lot * longueur) as f64 / 1024.0 * if moitie { 0.7 } else { 1.0 }
}

/// Peu d'exemples : on y repasse ; beaucoup : un seul tour suffit. Jamais moins de 30 pas, jamais plus de 3000.
pub(crate) fn pas(exemples: f64) -> u32 {
    let tours = if exemples <= 300.0 { 3.0 } else if exemples <= 1500.0 { 2.0 } else { 1.0 };
    ((exemples * tours / 4.0).ceil() as u32).clamp(30, 3000)
}

/// Les réglages à essayer, dans l'ordre : au premier « plus de mémoire », le suivant. `libre` : Go libres sur la carte, `None` sans carte (essais).
pub fn paliers(o: &Origine, libre: Option<f64>, exemples: f64) -> Result<Vec<Reglages>, String> {
    let fait = |(lot, longueur, rang, moitie): (u32, u32, u32, bool), quatre_bits| {
        Reglages { lot, accumulation: 4 / lot, longueur, rang, couches: moitie.then_some(16), quatre_bits, pas: pas(exemples), taux: 2e-4, image_max: if longueur >= 1536 { 768 } else { 512 } }
    };
    let Some(libre) = libre else { return Ok(vec![Reglages { accumulation: 1, taux: 1e-3, ..fait((1, 1024, 16, false), false) }]) };
    // En 16 bits si la carte est assez grande ; sinon en 4 bits, sauf pour un modèle qui ne le supporte pas.
    for (charge, q) in [(o.charge_go.1, false), (o.charge_go.0, true)] {
        if q && !o.quatre_bits_ok { continue; }
        let l: Vec<Reglages> = PALIERS.iter().filter(|p| besoin(charge, **p) <= libre).map(|p| fait(*p, q)).collect();
        if !l.is_empty() { return Ok(l); }
    }
    let petit = besoin(if o.quatre_bits_ok { o.charge_go.0 } else { o.charge_go.1 }, PALIERS[PALIERS.len() - 1]);
    let v = |x: f64| format!("{x:.1}").replace('.', ",");
    Err(format!("{} a besoin d'environ {} Go libres sur la carte graphique, et il y en a {}.{}", o.nom, v(petit), v(libre), if petit < 12.0 { " Ferme les jeux et les vidéos, puis réessaie." } else { " Cette carte est trop petite pour l'entraîner." }))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn table_des_origines() {
        for (n, d) in [("gemma4:12b", "google/gemma-4-12B-it"), ("qwen3.5:9b", "Qwen/Qwen3.5-9B"), ("qwen3-vl:8b-instruct", "Qwen/Qwen3-VL-8B-Instruct"), ("qwen3-vl:8b", "Qwen/Qwen3-VL-8B-Thinking")] { assert_eq!(trouver(n).unwrap().depot, d); }
        for n in ["gemma4:e4b", "llama3", "", "gemma4", "jarvis-coach-12b"] { assert!(trouver(n).is_none(), "{n}"); }
        for o in &ORIGINES {
            assert!(o.version.len() == 40 && o.octets() > 17_000_000_000 && o.octets() < 25_000_000_000, "{}", o.nom);
            assert!(["config.json", "tokenizer.json"].iter().all(|f| o.fichiers.iter().any(|x| x.0 == *f)));
            assert!(o.fichiers.iter().all(|f| f.2.len() == 64 && !f.0.contains(['/', '\\'])));
        }
    }
    #[test]
    fn reglages_selon_la_memoire() {
        let g = trouver("gemma4:12b").unwrap();
        // Une carte de 12 Go presque libre : en 4 bits, un texte assez long, et des plans plus petits derrière.
        let l = paliers(g, Some(11.2), 200.0).unwrap();
        assert!(l[0].quatre_bits && l[0].lot == 1 && l[0].longueur >= 1536 && l.len() >= 3, "{l:?}");
        assert!(l.windows(2).all(|p| p[1].longueur <= p[0].longueur && p[1].rang <= p[0].rang));
        assert_eq!((l[0].lot * l[0].accumulation, l[0].pas), (4, 150));
        // Un modèle plus léger a droit à plus ; une carte à moitié prise : moins, puis non, avec les chiffres.
        assert!(paliers(trouver("qwen3-vl:8b-instruct").unwrap(), Some(10.0), 200.0).unwrap()[0].longueur > paliers(g, Some(10.0), 200.0).unwrap()[0].longueur);
        assert_eq!(paliers(g, Some(15.5), 200.0).unwrap()[0].lot, 2);
        assert!(paliers(g, Some(9.4), 200.0).unwrap()[0].longueur <= 1024);
        let e = paliers(g, Some(6.0), 200.0).unwrap_err();
        assert!(e.contains("6,0") && e.contains("Ferme les jeux"), "{e}");
        // Qwen 3.5 : jamais en 4 bits, donc non sur 12 Go ; oui, en 16 bits, sur 24.
        assert!(paliers(trouver("qwen3.5:9b").unwrap(), Some(11.5), 200.0).unwrap_err().contains("trop petite"));
        assert!(!paliers(trouver("qwen3.5:9b").unwrap(), Some(23.0), 200.0).unwrap()[0].quatre_bits);
        for (n, p) in [(3.0, 30), (300.0, 225), (1000.0, 500), (100_000.0, 3000)] { assert_eq!(paliers(g, None, n).unwrap()[0].pas, p); }
    }
}
