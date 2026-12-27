//! L'interface en anglais. Lu par `build.rs` (il fabrique les deux versions) et par l'essai `src/langue.rs`.
//! On écrit en français dans `interface/` ; `interface/langues/en.json` donne l'anglais de chaque phrase.
use std::collections::BTreeMap;

/// `courts` : des mots comme « note » ou « carte », traduits seulement là où ils sont montrés (ailleurs, le code s'en sert).
pub struct Dico { pub mots: BTreeMap<String, String>, pub courts: BTreeMap<String, String>, pub garder: Vec<String> }
impl Dico {
    /// Tous les fichiers `en*.json` du dossier, réunis.
    pub fn dossier(d: &std::path::Path) -> Self {
        let mut l: Vec<_> = std::fs::read_dir(d).expect("langues").flatten().map(|e| e.path()).filter(|p| p.file_name().is_some_and(|n| { let n = n.to_string_lossy(); n.starts_with("en") && n.ends_with(".json") })).collect();
        l.sort();
        let mut r = Dico { mots: BTreeMap::new(), courts: BTreeMap::new(), garder: vec![] };
        for f in l { let x = Self::lire(&std::fs::read_to_string(f).expect("dictionnaire")); r.mots.extend(x.mots); r.courts.extend(x.courts); r.garder.extend(x.garder); }
        r
    }
    pub fn lire(json: &str) -> Self {
        let v: serde_json::Value = serde_json::from_str(json).expect("langues/en.json illisible");
        Dico { mots: serde_json::from_value(v["mots"].clone()).expect("mots"), courts: serde_json::from_value(v["courts"].clone()).unwrap_or_default(), garder: serde_json::from_value(v["garder"].clone()).expect("garder") }
    }
}
const MARQUE: &str = "/* langue:non */";
fn serre(t: &str) -> String { t.split_whitespace().collect::<Vec<_>>().join(" ") }
/// La phrase traduite, avec les espaces du bord d'origine (les morceaux se collent entre eux).
fn traduire(t: &str, d: &Dico, montre: bool) -> Option<String> {
    let m = d.mots.get(&serre(t)).or_else(|| d.courts.get(&serre(t)).filter(|_| montre))?;
    let (debut, fin) = (&t[..t.len() - t.trim_start().len()], &t[t.trim_end().len()..]);
    Some(format!("{debut}{m}{fin}"))
}

/// Un script : chaque texte entre guillemets est remplacé. `manque` reçoit les phrases sans traduction.
pub fn script(js: &str, d: &Dico, manque: &mut Vec<String>) -> String {
    let c: Vec<char> = js.chars().collect();
    let (mut s, mut i) = (String::with_capacity(js.len()), 0);
    // Le dernier signe utile : il dit si « / » ouvre une expression régulière ou divise.
    let mut avant = '\n';
    while i < c.len() {
        let suite = c.get(i + 1).copied().unwrap_or(' ');
        if c[i] == '/' && suite == '/' { while i < c.len() && c[i] != '\n' { s.push(c[i]); i += 1; } continue; }
        if c[i] == '/' && suite == '*' {
            // Entre ces deux marques, les mots sont compris par le code : ils restent en français.
            if c[i..].starts_with(&MARQUE.chars().collect::<Vec<_>>()) {
                let r: String = c[i..].iter().collect();
                let f = r.find("/* langue:oui */").map_or(r.len(), |k| k + 16);
                s.push_str(&r[..f]); i += r[..f].chars().count(); continue;
            }
            while i < c.len() && !(c[i] == '*' && c.get(i + 1) == Some(&'/')) { s.push(c[i]); i += 1; }
            s.push_str("*/"); i += 2; continue;
        }
        if c[i] == '/' && ("(,=:[!&|?{};\n+".contains(avant) || s.trim_end().ends_with("return")) {
            let mut classe = false;
            s.push('/'); i += 1;
            while i < c.len() && (classe || c[i] != '/') {
                if c[i] == '\\' { s.push(c[i]); i += 1; } else if c[i] == '[' { classe = true } else if c[i] == ']' { classe = false }
                s.push(c[i]); i += 1;
            }
            s.push('/'); i += 1; avant = ')'; continue;
        }
        if c[i] == '\'' || c[i] == '"' {
            let (q, debut) = (c[i], i);
            i += 1;
            let mut t = String::new();
            while i < c.len() && c[i] != q {
                if c[i] == '\\' {
                    i += 1;
                    match c[i] {
                        'n' => t.push('\n'),
                        'u' => { t.push(char::from_u32(u32::from_str_radix(&c[i + 1..i + 5].iter().collect::<String>(), 16).unwrap()).unwrap()); i += 4; }
                        x => t.push(x),
                    }
                } else { t.push(c[i]) }
                i += 1;
            }
            i += 1;
            let brut: String = c[debut..i.min(c.len())].iter().collect();
            let apres: String = c[i.min(c.len())..].iter().take(4).collect();
            let devant = s.trim_end();
            // Une clé, une comparaison, une attente d'événement : ce n'est pas du texte montré.
            let donnee = apres.starts_with(':') || apres.trim_start().starts_with("==") || apres.trim_start().starts_with("!=") || devant.ends_with("==") || devant.ends_with("indexOf(") || devant.ends_with("case") || devant.ends_with(" id:");
            avant = ')';
            match traduire(&t, d, court(&t, devant)) {
                Some(m) if !donnee => { s.push_str(&serde_json::to_string(&m).unwrap()); }
                _ => { if !donnee && texte(&t, devant) && !d.garder.contains(&serre(&t)) { manque.push(serre(&t)); } s.push_str(&brut); }
            }
            continue;
        }
        if !c[i].is_whitespace() || c[i] == '\n' && ";{}".contains(avant) { avant = c[i]; }
        s.push(c[i]); i += 1;
    }
    s
}
/// Un mot court est montré s'il est compté (« pluriel »), s'il suit un nombre (« unite: ») ou s'il se colle à un autre texte.
fn court(t: &str, devant: &str) -> bool {
    // Encore entre les parenthèses de cet appel ?
    let entre = |f: &str| devant.rfind(f).is_some_and(|k| { let mut n = 0; devant[k..].chars().all(|c| { if c == '(' { n += 1 } else if c == ')' { n -= 1 } n > 0 || c != ')' }) });
    let bord = t.starts_with(' ') || t.ends_with(' ');
    let classe = devant.rfind("class: ").is_some_and(|k| !devant[k..].contains([',', '}'])) || entre("classList") || devant.rfind("className").is_some_and(|k| !devant[k..].contains(';'));
    let unite = devant.rfind("unite: ").is_some_and(|k| !devant[k..].contains(','));
    entre("pluriel(") || unite || bord && !classe && t.trim_matches([' ', '·', ',', ':']).split(' ').all(|m| m.chars().all(char::is_alphabetic))
}
/// Ce texte est-il montré à l'écran ? Sinon c'est un mot du code.
fn texte(t: &str, devant: &str) -> bool {
    let bord = t.starts_with(' ') || t.ends_with(' ');
    let t = t.trim();
    let accent = t.chars().any(|c| "àâçéèêëîïôûùüœÀÉÈÊÔ’«".contains(c));
    let lettres = t.chars().filter(|c| c.is_alphabetic()).count();
    if lettres < 2 || t.starts_with('<') || t.contains("=\"") || t.contains("style=") { return false }
    if accent { return true }
    if t.contains(|c| "{};=".contains(c)) || t.starts_with(['#', '.', '/', '-']) || t.contains("px") || t.contains("rgb") || t.contains("sans-serif") || t.starts_with("btn") { return false }
    let montre = ["text:", "titre:", "placeholder:", "'aria-label':", "title:", "unite:", "ligne:", "aide:", "texte:", "nom:", "detail:", "action:"].iter().any(|m| devant.ends_with(m)) || devant.ends_with("dire(") || devant.ends_with("panneau(") || devant.ends_with("champ(");
    if montre { return true }
    // Une phrase commence par une majuscule, ou contient une espace et un mot français courant.
    if court(&format!("{}{t}", if bord { " " } else { "" }), devant) { return true }
    let phrase = t.contains(' ') && t.split(|c: char| !c.is_alphabetic()).any(|m| ["le", "la", "les", "un", "une", "des", "du", "de", "par", "sur", "en", "et", "ton", "ta", "tes", "ce", "pour", "dans", "pas", "est", "sont"].contains(&m));
    phrase || (t.chars().next().is_some_and(char::is_uppercase) && t.chars().skip(1).any(char::is_lowercase) && !t.chars().any(|c| c.is_ascii_digit() || "_:/#".contains(c)))
}

/// La page elle-même : les textes entre balises et trois attributs.
pub fn page(html: &str, d: &Dico, manque: &mut Vec<String>) -> String {
    let (mut s, mut reste) = (String::with_capacity(html.len()), html);
    let dire = |t: &str, manque: &mut Vec<String>| match traduire(t, d, true) {
        Some(m) => m,
        None => { if t.chars().filter(|c| c.is_alphabetic()).count() > 1 && !d.garder.contains(&serre(t)) { manque.push(serre(t)); } t.to_string() }
    };
    while let Some(i) = reste.find('<') {
        s.push_str(&dire(&reste[..i], manque));
        reste = &reste[i..];
        // Commentaires, styles et scripts passent tels quels.
        let fin = if reste.starts_with("<!--") { "-->" } else if reste.starts_with("<style") { "</style>" } else if reste.starts_with("<script") { "</script>" } else { ">" };
        let j = reste.find(fin).map_or(reste.len(), |j| j + fin.len());
        let mut balise = reste[..j].to_string();
        if fin == ">" {
            for a in ["placeholder=\"", "aria-label=\"", "title=\""] {
                if let Some(k) = balise.find(a) {
                    let k = k + a.len();
                    let f = k + balise[k..].find('"').unwrap();
                    let t = dire(&balise[k..f], manque);
                    balise.replace_range(k..f, &t.replace('"', "&quot;"));
                }
            }
        }
        s.push_str(&balise);
        reste = &reste[j..];
    }
    s.push_str(reste);
    s.replacen("lang=\"fr\"", "lang=\"en\"", 1)
}
