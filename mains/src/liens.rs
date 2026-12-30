//! Les liens d'une note, et comment ils suivent un fichier qui change de nom ou de dossier.
//! Du texte seulement : rien n'est lu ni écrit ici. Le code (``` ``` ```, `…`, retrait) n'est jamais touché.

use std::collections::HashMap;
use unicode_normalization::UnicodeNormalization;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Genre {
    /// [[note]] ou ![[image.png]]
    Wiki,
    /// [texte](note.md) ou ![texte](image.png)
    Markdown,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Lien {
    /// Où est écrite la cible dans le texte, sans « #titre » ni « |alias ».
    pub debut: usize,
    pub fin: usize,
    /// La cible, lisible (« %20 » rendu en espace).
    pub cible: String,
    pub genre: Genre,
    /// Écrite entre < et >.
    pub chevrons: bool,
}

/// Vrai pour chaque octet qui est du code.
fn code(t: &str) -> Vec<bool> {
    let mut m = vec![false; t.len()];
    let (mut cloture, mut liste, mut vide, mut creux): (Option<(u8, usize)>, bool, bool, bool) = (None, false, true, false);
    let (mut i, mut debut) = (0, 0); // `debut` : le paragraphe en cours, pour les `…`
    for ligne in t.split_inclusive('\n') {
        let (fin, nue) = (i + ligne.len(), ligne.trim_start());
        let retrait: usize = ligne.bytes().take_while(|c| matches!(c, b' ' | b'\t')).map(|c| if c == b'\t' { 4 } else { 1 }).sum();
        let signe = nue.bytes().next().filter(|c| matches!(c, b'`' | b'~'));
        let long = signe.map_or(0, |s| nue.bytes().take_while(|c| *c == s).count());
        let mut est_code = true;
        if let Some((s, n)) = cloture {
            if signe == Some(s) && long >= n && nue[long..].trim().is_empty() { cloture = None; }
        } else if long >= 3 && !(signe == Some(b'`') && nue[long..].contains('`')) {
            cloture = signe.map(|s| (s, long));
        } else if ligne.trim().is_empty() {
            est_code = creux;
            vide = true;
        } else if retrait >= 4 && !liste && (vide || creux) {
            creux = true;
        } else {
            est_code = false;
            creux = false;
            if retrait < 2 { liste = nue.starts_with(['-', '*', '+']) || nue.split_once(['.', ')']).is_some_and(|(n, _)| !n.is_empty() && n.len() < 10 && n.bytes().all(|c| c.is_ascii_digit())); }
            vide = false;
        }
        if est_code || ligne.trim().is_empty() { accents(t, debut, i, &mut m); debut = fin; }
        if est_code { m[i..fin].fill(true); }
        i = fin;
    }
    accents(t, debut, t.len(), &mut m);
    m
}
/// Le code entre accents graves, dans un paragraphe.
fn accents(t: &str, de: usize, a: usize, m: &mut [bool]) {
    let o = t.as_bytes();
    // Les suites d'accents graves, et la prochaine de même longueur.
    let mut suites: Vec<(usize, usize)> = Vec::new();
    let mut i = de;
    while i < a {
        if o[i] == b'\\' { i += 2; continue; }
        if o[i] == b'`' { let d = i; while i < a && o[i] == b'`' { i += 1; } suites.push((d, i - d)); } else { i += 1; }
    }
    let (mut suivante, mut prochaine) = (vec![None; suites.len()], HashMap::new());
    for k in (0..suites.len()).rev() { suivante[k] = prochaine.insert(suites[k].1, k); }
    let mut k = 0;
    while k < suites.len() {
        match suivante[k] { Some(f) => { m[suites[k].0..suites[f].0 + suites[f].1].fill(true); k = f + 1; } None => k += 1 }
    }
}

pub fn liens(t: &str) -> Vec<Lien> {
    let (o, m, mut l, mut i) = (t.as_bytes(), code(t), Vec::new(), 0);
    // Une cible tient sur une ligne et reste courte : une note tordue ne fait pas tourner le programme en rond.
    let fin_de_ligne = |i: usize| { let mut f = (i + 1500).min(t.len()); while !t.is_char_boundary(f) { f -= 1; } t[i..f].find('\n').map_or(f, |k| i + k) };
    while i + 1 < o.len() {
        if m[i] { i += 1; continue; }
        if o[i] == b'\\' { i += 2; continue; }
        if o[i] == b'[' && o[i + 1] == b'[' {
            let d = i + 2;
            let Some(f) = t[d..fin_de_ligne(d)].find("]]").map(|k| d + k) else { i += 2; continue };
            let brut = &t[d..f];
            // « \| » : le trait d'un lien dans un tableau.
            let nue = brut.split(['|', '#']).next().unwrap_or("").trim_end_matches('\\');
            let cible = nue.trim();
            if !cible.is_empty() { let debut = d + nue.len() - nue.trim_start().len(); l.push(Lien { debut, fin: debut + cible.len(), cible: cible.into(), genre: Genre::Wiki, chevrons: false }); }
            i = f + 2;
            continue;
        }
        if o[i] == b']' && o[i + 1] == b'(' {
            let d = i + 2;
            i = d;
            let reste = &t[d..fin_de_ligne(d)];
            let (debut, brut, chevrons) = if let Some(r) = reste.strip_prefix('<') {
                let Some(f) = r.find('>') else { continue };
                (d + 1, &r[..f], true)
            } else {
                let mut n = 0;
                let Some(f) = reste.bytes().position(|c| { if c == b'(' { n += 1; } else if c == b')' { n -= 1; } n < 0 }) else { continue };
                let u = &reste[..f];
                // [x](a.md "un titre")
                (d, u.find(" \"").or(u.find(" '")).map_or(u, |k| &u[..k]), false)
            };
            let brut = brut.split('#').next().unwrap_or("").trim_end();
            let schema = brut.split_once(':').is_some_and(|(s, _)| !s.is_empty() && s.bytes().all(|c| c.is_ascii_alphanumeric() || b"+.-".contains(&c)));
            if brut.is_empty() || schema || brut.starts_with("//") { continue; }
            l.push(Lien { debut, fin: debut + brut.len(), cible: decoder(brut), genre: Genre::Markdown, chevrons });
            i = debut + brut.len();
            continue;
        }
        i += 1;
    }
    l
}
fn decoder(t: &str) -> String {
    let (o, mut r, mut i) = (t.as_bytes(), Vec::with_capacity(t.len()), 0);
    while i < o.len() {
        let hex = (o[i] == b'%').then(|| o.get(i + 1..i + 3)).flatten().filter(|h| h.iter().all(u8::is_ascii_hexdigit)).and_then(|h| u8::from_str_radix(std::str::from_utf8(h).ok()?, 16).ok());
        match hex { Some(c) => { r.push(c); i += 3; } None => { r.push(o[i]); i += 1; } }
    }
    String::from_utf8(r).unwrap_or_else(|_| t.into())
}
fn encoder(t: &str) -> String {
    t.chars().map(|c| match c { ' ' => "%20".into(), '%' => "%25".into(), '(' => "%28".into(), ')' => "%29".into(), '<' => "%3C".into(), '>' => "%3E".into(), c => c.to_string() }).collect()
}

pub(crate) fn dossier(chemin: &str) -> &str {
    chemin.rsplit_once('/').map_or("", |x| x.0)
}
pub(crate) fn nom(chemin: &str) -> &str {
    chemin.rsplit('/').next().unwrap_or(chemin)
}
fn sans_md(c: &str) -> &str {
    if c.len() > 3 && c.is_char_boundary(c.len() - 3) && c[c.len() - 3..].eq_ignore_ascii_case(".md") { &c[..c.len() - 3] } else { c }
}
pub(crate) fn cle(c: &str) -> String {
    c.nfc().flat_map(char::to_lowercase).collect()
}
/// « ../Images/a.png » vu depuis un dossier du coffre. `None` : ça en sort.
pub(crate) fn depuis(ici: &str, rel: &str) -> Option<String> {
    let mut l: Vec<&str> = ici.split('/').filter(|m| !m.is_empty()).collect();
    for m in rel.split(['/', '\\']) { match m { "" | "." => {} ".." => { l.pop()?; } m => l.push(m) } }
    Some(l.join("/"))
}

/// Tous les fichiers du coffre, pour trouver celui qu'un lien désigne.
pub(crate) struct Plan {
    chemins: HashMap<String, usize>,
    noms: HashMap<String, usize>,
}
impl Plan {
    pub fn de<'a>(l: impl Iterator<Item = &'a str>) -> Self {
        let mut l: Vec<(usize, &str)> = l.enumerate().collect();
        // Un nom porté deux fois : le chemin le plus court gagne, comme dans l'index.
        l.sort_by(|a, b| (a.1.chars().count(), a.1).cmp(&(b.1.chars().count(), b.1)));
        let mut p = Plan { chemins: HashMap::with_capacity(l.len()), noms: HashMap::with_capacity(l.len()) };
        for (i, c) in l { p.chemins.entry(cle(c)).or_insert(i); p.noms.entry(cle(nom(c))).or_insert(i); }
        p
    }
    fn dans(m: &HashMap<String, usize>, c: &str) -> Option<usize> {
        let c = cle(c);
        m.get(&format!("{c}.md")).or_else(|| m.get(&c)).copied()
    }
    pub fn viser(&self, cible: &str, ici: &str, genre: Genre) -> Option<usize> {
        let c = cible.replace('\\', "/");
        let racine = || Self::dans(&self.chemins, c.trim_start_matches('/'));
        let relatif = || depuis(ici, &c).and_then(|x| Self::dans(&self.chemins, &x));
        let force = c.starts_with("./") || c.starts_with("../");
        if c.starts_with('/') { return racine(); }
        if force { return relatif(); }
        match genre { Genre::Markdown => relatif().or_else(racine), Genre::Wiki => racine().or_else(|| c.contains('/').then(relatif).flatten()) }
            .or_else(|| if c.contains('/') { None } else { Self::dans(&self.noms, &c) })
    }
}

/// Réécrit les liens d'une note pour que chacun mène au même fichier qu'avant. `None` : rien à changer.
/// `apres_chemins` : où est chaque fichier maintenant, dans l'ordre du plan d'avant.
pub(crate) fn suivre(t: &str, ici_avant: &str, ici_apres: &str, avant: &Plan, apres: &Plan, apres_chemins: &[String]) -> Option<String> {
    let (mut r, mut fait) = (String::new(), 0);
    for l in liens(t) {
        let Some(i) = avant.viser(&l.cible, ici_avant, l.genre) else { continue };
        if apres.viser(&l.cible, ici_apres, l.genre) == Some(i) { continue; }
        let vers = &apres_chemins[i];
        let garde_md = sans_md(&l.cible).len() < l.cible.len();
        let court = |c: &str| if garde_md { c.to_string() } else { sans_md(c).to_string() };
        let neuf = match l.genre {
            Genre::Wiki => { let n = court(nom(vers)); if !l.cible.contains('/') && apres.viser(&n, ici_apres, l.genre) == Some(i) { n } else { court(vers) } }
            Genre::Markdown => {
                // Écrit depuis la racine du coffre, il le reste ; sinon depuis le dossier de la note.
                let racine = !l.cible.starts_with('.') && depuis(ici_avant, &l.cible).and_then(|x| Plan::dans(&avant.chemins, &x)) != Some(i);
                let n = if racine { court(vers) } else { court(&relatif(ici_apres, vers)) };
                if l.chevrons { n } else { encoder(&n) }
            }
        };
        if neuf == t[l.debut..l.fin] { continue; }
        r.push_str(&t[fait..l.debut]);
        r.push_str(&neuf);
        fait = l.fin;
    }
    if fait == 0 { return None; }
    r.push_str(&t[fait..]);
    Some(r)
}
fn relatif(ici: &str, vers: &str) -> String {
    let (a, b): (Vec<&str>, Vec<&str>) = (ici.split('/').filter(|m| !m.is_empty()).collect(), vers.split('/').collect());
    let n = a.iter().zip(&b[..b.len() - 1]).take_while(|(x, y)| x == y).count();
    [vec![".."; a.len() - n], b[n..].to_vec()].concat().join("/")
}

#[cfg(test)]
mod tests {
    use super::*;
    fn cibles(t: &str) -> Vec<String> { liens(t).into_iter().map(|l| { assert!(l.genre == Genre::Markdown || t[l.debut..l.fin] == l.cible); l.cible }).collect() }
    #[test]
    fn trouve_les_liens() {
        assert_eq!(cibles("[[a]] ![[b.png|300]] [[ c #t|x]] [[#ici]] [[d\\|e]] \\[[non]] [[ouvert"), ["a", "b.png", "c", "d"]);
        assert_eq!(cibles("[x](a%20b.md#t) ![](i(1).png \"titre\") [y](<c d.md>) [z](https://e.fr/a.md) [m](mailto:a@b.fr) [v](#ici) [é](%C3%A9.md)"), ["a b.md", "i(1).png", "c d.md", "é.md"]);
    }
    #[test]
    fn jamais_dans_du_code() {
        assert_eq!(cibles("`[[a]]` ``[[b]] ` [[c]]`` [[oui]]\n```\n[[d]]\n~~~\n[[e]]\n```\n[[encore]]\n~~~~\n[[f]]\n~~~\n[[g]]\n~~~~\n\n    [[h]]\n\n    [[i]]\n\nfin [[bien]]\n- a\n\n    [[dans la liste]]\n\n`ouvert [[seul]]\n\nautre` [[la]]"), ["oui", "encore", "bien", "dans la liste", "seul", "la"]);
        assert_eq!(cibles("```\n[[a]]"), [""; 0], "un bloc jamais fermé reste du code");
        for t in ["", "[", "[[", "](", "`", "\\", "[[]]", "é]]", "[é](é", "%", "[a](%)"] { liens(t); }
    }
    /// (chemins avant, déplacements, note qui cite, son texte, texte attendu)
    fn cas(avant: &[&str], dep: &[(&str, &str)], ici: &str, t: &str) -> String {
        let apres: Vec<String> = avant.iter().map(|c| dep.iter().find(|d| d.0 == *c).map_or(c.to_string(), |d| d.1.into())).collect();
        let ici2 = dep.iter().find(|d| d.0 == ici).map_or(ici, |d| d.1);
        let p = Plan::de(apres.iter().map(String::as_str));
        suivre(t, dossier(ici), dossier(ici2), &Plan::de(avant.iter().copied()), &p, &apres).unwrap_or_else(|| t.into())
    }
    #[test]
    fn les_liens_suivent() {
        let v = ["a.md", "x/note.md", "img/p.png"];
        assert_eq!(cas(&v, &[("a.md", "Le jardin.md")], "x/note.md", "[[a]] [[A|x]] [[a#t|y]] ![[a]] [[a.md]] [z](../a.md#t) `[[a]]` [[autre]]"), "[[Le jardin]] [[Le jardin|x]] [[Le jardin#t|y]] ![[Le jardin]] [[Le jardin.md]] [z](../Le%20jardin.md#t) `[[a]]` [[autre]]");
        // Changer de dossier : un lien par le nom marche encore, on n'y touche pas.
        assert_eq!(cas(&v, &[("a.md", "b/a.md")], "x/note.md", "[[a]] [z](../a.md) [r](a.md)"), "[[a]] [z](../b/a.md) [r](a.md)");
        // La note qui bouge garde ses propres liens relatifs.
        assert_eq!(cas(&v, &[("x/note.md", "x/y/note.md")], "x/note.md", "![](../img/p.png) [[a]] [](<../a.md>)"), "![](../../img/p.png) [[a]] [](<../../a.md>)");
        assert_eq!(cas(&v, &[("img/p.png", "img/q.png")], "x/note.md", "![[p.png|300]]"), "![[q.png|300]]");
    }
    #[test]
    fn les_noms_en_double() {
        // Deux « a » : renommer le long ne touche pas les liens vers le court.
        let v = ["a.md", "loin/a.md", "n.md"];
        assert_eq!(cas(&v, &[("loin/a.md", "loin/b.md")], "n.md", "[[a]] [[loin/a|x]]"), "[[a]] [[loin/b|x]]");
        // Le nouveau nom est déjà pris plus haut : le lien donne le chemin entier.
        assert_eq!(cas(&["b.md", "loin/a.md", "n.md"], &[("loin/a.md", "loin/b.md")], "n.md", "[[a]] [[b]]"), "[[loin/b]] [[b]]");
        // La note renommée prend le nom court d'une autre : les anciens liens gardent leur note.
        assert_eq!(cas(&["c.md", "loin/a.md", "n.md"], &[("c.md", "a.md")], "n.md", "[[a]] [[c]]"), "[[loin/a]] [[a]]");
    }
}
