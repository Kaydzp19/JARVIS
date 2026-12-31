//! Remplir une fiche : l'IA du PC propose, le code vérifie.
//!
//! - un chiffre, un nom ou une date qui n'est pas dans le contenu est retiré ;
//! - une idée ou une tâche qui parle de quelque chose d'absent va dans « À vérifier » ;
//! - l'endroit (page, minute) est contrôlé, et corrigé quand le passage est ailleurs.

use super::{Fiche, Lien, Point};
use crate::documents::morceaux;
use crate::memoire::projets::Portee;
use crate::nuit::schema;
use crate::sensible::simplifier;
use crate::{briques, Coeur, Panne, ARRETE};
use chrono::Local;
use mains::Jeton;
use serde_json::{json, Value};
use std::collections::HashSet;

/// Un morceau tient dans la mémoire du modèle, avec la place de répondre.
const MORCEAU: usize = 6000;
const MORCEAUX: usize = 80;

/// Un vrai repère : une page, une diapositive, une feuille, une minute.
fn repere_sur(ligne: &str) -> Option<String> { repere(ligne).filter(|r| r.starts_with("p. ") || r.starts_with("diapo ") || r.starts_with("feuille ") || ligne.trim_start().starts_with('[')) }
/// Dans ce contenu, qu'est-ce qui sert de repère ? S'il a des pages ou des minutes, un simple titre n'en est pas un.
fn lecteur(contenu: &str) -> fn(&str) -> Option<String> { if contenu.lines().any(|l| repere_sur(l).is_some()) { repere_sur } else { repere } }
/// Le repère écrit sur cette ligne, s'il y en a un : « ### Page 3 », « [02:14] », ou un titre.
pub fn repere(ligne: &str) -> Option<String> {
    let l = ligne.trim_start();
    if let Some(m) = l.strip_prefix('[').and_then(|r| r.split_once(']')).map(|x| x.0).filter(|m| m.contains(':') && m.len() <= 9 && m.chars().all(|c| c.is_ascii_digit() || c == ':')) { return Some(m.into()); }
    let t = l.trim_start_matches('#');
    if t.len() == l.len() || l.len() - t.len() > 6 || !t.starts_with(' ') { return None; }
    let t = t.trim();
    let suite = |p: &str| t.strip_prefix(p).map(|r| r.trim().to_string()).filter(|r| !r.is_empty());
    if let Some(n) = suite("Page ").filter(|n| n.chars().all(|c| c.is_ascii_digit())) { return Some(format!("p. {n}")); }
    if let Some(n) = suite("Diapositive ").filter(|n| n.chars().all(|c| c.is_ascii_digit())) { return Some(format!("diapo {n}")); }
    if let Some(n) = suite("Feuille ") { return Some(format!("feuille {}", n.chars().take(60).collect::<String>())); }
    (!t.is_empty()).then(|| t.chars().take(60).collect())
}
/// Ce que l'IA a recopié comme repère, ramené à la forme d'une fiche.
fn normer(ou: &str) -> String {
    let t = ou.trim().trim_matches(['«', '»', '"', '#', ' ']).trim();
    repere(t).or_else(|| repere(&format!("### {t}"))).or_else(|| repere(&format!("[{t}]"))).unwrap_or_default()
}

/// Les nombres d'un texte, écrits d'une seule façon : « 1 200,50 » donne « 1200.5 ».
fn nombres(t: &str, tous: bool) -> Vec<String> {
    let c: Vec<char> = t.chars().collect();
    let chiffre = |i: usize| c.get(i).is_some_and(char::is_ascii_digit);
    let suite = |mut i: usize| { let d = i; while chiffre(i) { i += 1; } (c[d..i].iter().collect::<String>(), i) };
    let net = |x: &str| { let y = x.trim_start_matches('0'); if y.is_empty() { "0".to_string() } else { y.to_string() } };
    let (mut l, mut i) = (Vec::new(), 0);
    while i < c.len() {
        if !chiffre(i) { i += 1; continue; }
        let (mut entier, mut j) = suite(i);
        let mut parts = vec![entier.clone()];
        while entier.len() <= 12 && parts[0].len() <= 3 && matches!(c.get(j), Some(' ' | '\u{a0}' | '\u{202f}')) && chiffre(j + 1) {
            let (g, k) = suite(j + 1);
            if g.len() != 3 { break; }
            entier += &g; parts.push(g); j = k;
        }
        if tous && parts.len() > 1 { l.extend(parts.iter().map(|p| net(p))); }
        let mut groupes = vec![];
        while matches!(c.get(j), Some(',' | '.')) && chiffre(j + 1) { let (d, k) = suite(j + 1); groupes.push(d); j = k; }
        i = j;
        l.push(net(&entier));
        match &groupes[..] {
            [] => {}
            [d] if d.len() == 3 => { l.pop(); if tous { l.push(net(&format!("{entier}{d}"))); } l.push(format!("{}.{d}", net(&entier))); }
            [d] => { let d = d.trim_end_matches('0'); if !d.is_empty() { l.pop(); l.push(format!("{}.{d}", net(&entier))); } }
            // « 12.03.2026 » : trois nombres, pas un seul à virgule.
            d => l.extend(d.iter().map(|x| net(x))),
        }
    }
    l
}
/// Un texte réduit à ses mots, séparés par une espace.
fn plat(t: &str) -> String { simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| !m.is_empty()).collect::<Vec<_>>().join(" ") }
fn debut(m: &str) -> String { m.chars().take(5).collect() }
fn mots(t: &str) -> HashSet<String> { plat(t).split(' ').filter(|m| m.chars().count() >= 4 && !m.chars().any(|c| c.is_ascii_digit())).map(debut).collect() }
fn anglais(t: &str) -> bool { let t = format!(" {} ", plat(&t.chars().take(20_000).collect::<String>())); let n = |l: &[&str]| l.iter().map(|m| t.matches(&format!(" {m} ")).count()).sum::<usize>(); n(&["the", "and", "of", "is"]) > n(&["le", "la", "les", "et", "de", "est"]) }

struct Section { endroit: String, plat: String, mots: HashSet<String>, nombres: HashSet<String> }
/// Le contenu, prêt à être interrogé par le code.
struct Lu { sections: Vec<Section>, plat: String, mots: HashSet<String>, nombres: HashSet<String>, /** Écrit dans une autre langue que la fiche : les mots ne se comparent plus. */ traduit: bool }

impl Lu {
    fn de(contenu: &str, fiche_en_anglais: bool) -> Self {
        let mut l: Vec<(String, String)> = vec![(String::new(), String::new())];
        let repere = lecteur(contenu);
        for ligne in contenu.split_inclusive('\n') {
            if let Some(r) = repere(ligne) { l.push((r, String::new())); }
            l.last_mut().expect("jamais vide").1.push_str(ligne);
        }
        let sections: Vec<Section> = l.into_iter().filter(|x| !x.1.trim().is_empty()).map(|(endroit, t)| Section { endroit, plat: format!(" {} ", plat(&t)), mots: mots(&t), nombres: nombres(&t, true).into_iter().collect() }).collect();
        Lu { plat: format!(" {} ", plat(contenu)), mots: sections.iter().flat_map(|s| s.mots.iter().cloned()).collect(), nombres: sections.iter().flat_map(|s| s.nombres.iter().cloned()).collect(), traduit: anglais(contenu) != fiche_en_anglais, sections }
    }
    fn contient(&self, t: &str) -> bool { let p = plat(t); !p.is_empty() && self.plat.contains(&format!(" {p} ")) }
    /// Les nombres et les noms propres d'une phrase qui ne sont nulle part dans le contenu.
    fn inconnus(&self, t: &str) -> Vec<String> {
        let mut l: Vec<String> = nombres(t, false).into_iter().filter(|n| !self.nombres.contains(n)).collect();
        if self.traduit { return l; }
        let mut debut_de_phrase = true;
        for m in t.split_whitespace() {
            let net = m.trim_matches(|c: char| !c.is_alphanumeric());
            // « l'Islande », « d'Alice » : le nom est après l'apostrophe.
            let net = net.rsplit(['\'', '’']).next().unwrap_or(net);
            if !debut_de_phrase && net.chars().count() >= 3 && net.chars().next().is_some_and(char::is_uppercase) && !plat(net).split(' ').all(|p| self.plat.contains(&format!(" {p}")) || self.mots.contains(&debut(p))) { l.push(net.into()); }
            debut_de_phrase = m.ends_with(['.', '!', '?', ':', '«', '•', '-']);
        }
        l
    }
    /// Où est ce passage ? L'endroit donné par l'IA s'il tient debout, sinon le meilleur.
    fn placer(&self, t: &str, ou: &str) -> String {
        if self.sections.iter().all(|s| s.endroit.is_empty()) { return String::new(); }
        let (m, n, p) = (mots(t), nombres(t, false), format!(" {} ", plat(t)));
        let note = |s: &Section| {
            if s.plat.contains(&p) { return 2.0; }
            let part = |vus: usize, total: usize| if total == 0 { 0.0 } else { vus as f32 / total as f32 };
            part(m.iter().filter(|x| s.mots.contains(*x)).count(), m.len()) * 0.6 + part(n.iter().filter(|x| s.nombres.contains(*x)).count(), n.len()) * 0.4
        };
        let voulu = normer(ou);
        let dit = self.sections.iter().filter(|s| s.endroit == voulu).map(&note).fold(None, |a: Option<f32>, b| Some(a.map_or(b, |a| a.max(b))));
        let mieux = self.sections.iter().map(|s| (note(s), s)).fold((0.0, None), |a, b| if b.0 > a.0 { (b.0, Some(b.1)) } else { a });
        match dit { Some(d) if self.traduit || d >= mieux.0 * 0.6 => voulu, _ if mieux.0 >= 0.3 => mieux.1.map(|s| s.endroit.clone()).unwrap_or_default(), Some(_) => voulu, None => String::new() }
    }
}

/// Ajoute sans répéter.
fn ajouter(l: &mut Vec<Point>, max: usize, p: Point) { if l.len() < max && !p.texte.is_empty() && !l.iter().any(|x| plat(&x.texte) == plat(&p.texte)) { l.push(p); } }
fn court(t: &str, max: usize) -> String { let t = t.split_whitespace().collect::<Vec<_>>().join(" "); if t.chars().count() > max { t.chars().take(max - 1).collect::<String>() + "…" } else { t } }
fn phrases(t: &str) -> Vec<String> {
    let mut l = vec![String::new()];
    for m in t.split_whitespace() { let d = l.last_mut().expect("jamais vide"); if !d.is_empty() { d.push(' '); } d.push_str(m); if m.ends_with(['.', '!', '?', '…']) { l.push(String::new()); } }
    l.retain(|p| !p.is_empty());
    l
}

/// Une ligne « ⚠ Une image n'a pas été lue » : ce que la lecture n'a pas pu faire.
pub(crate) fn avertissement(l: &str) -> Option<&str> {
    let l = l.trim();
    let l = if l.starts_with('[') { l.split_once("] ").map_or(l, |x| x.1) } else { l };
    l.strip_prefix("⚠ ").map(str::trim).filter(|t| !t.is_empty())
}
/// Les passages marqués ⚠ ou [?] pendant la lecture.
pub(crate) fn doutes(contenu: &str, max: usize) -> Vec<Point> {
    let (mut l, mut ou, repere) = (Vec::new(), String::new(), lecteur(contenu));
    for ligne in contenu.lines() {
        if let Some(r) = repere(ligne) { ou = r; }
        if let Some(t) = avertissement(ligne) { ajouter(&mut l, max, Point { texte: t.into(), endroit: ou.clone() }); }
        for (i, _) in ligne.match_indices("⚠[").chain(ligne.match_indices("[?]")) {
            let debut = ligne[..i].char_indices().rev().nth(40).map_or(0, |x| x.0);
            let fin = i + ligne[i..].find(']').map_or(ligne.len() - i, |j| j + 1);
            let fin = ligne[fin..].char_indices().nth(40).map_or(ligne.len(), |x| fin + x.0);
            ajouter(&mut l, max, Point { texte: format!("Lecture peu sûre : {}", ligne[debut..fin].trim()), endroit: ou.clone() });
        }
    }
    l
}

impl Coeur {
    /// Remplit une fiche à partir d'un contenu complet et de ses repères. Tout se fait sur le PC.
    pub async fn ficher(&self, base: Fiche, contenu: &str, jeton: &Jeton) -> Result<Fiche, Panne> { self.ficher_suivi(base, contenu, jeton, &|_, _, _| {}).await }

    pub async fn ficher_suivi(&self, base: Fiche, contenu: &str, jeton: &Jeton, suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<Fiche, Panne> {
        let lu = Lu::de(contenu, !self.en_anglais().is_empty());
        let mut f = Fiche { contenu: contenu.trim().into(), quand: base.quand.or_else(|| Some(Local::now())), par: if base.par.is_empty() { "sur ce PC".into() } else { base.par.clone() }, ..base };
        f.doutes.extend(doutes(contenu, 40));
        if lu.plat.trim().is_empty() { return Ok(f); }
        // Très long : des morceaux plus gros, puis une limite dite clairement.
        let l = morceaux(contenu, (contenu.len() / MORCEAUX + 1).clamp(MORCEAU, 14_000));
        let points = |max: usize| json!({ "type": "array", "maxItems": max, "items": schema(&[("texte", json!({ "type": "string" })), ("ou", json!({ "type": "string" }))]) });
        let forme = schema(&[("resume", json!({ "type": "string" })), ("idees", points(6)), ("chiffres", points(8)), ("noms", points(8)), ("dates", points(6)), ("taches", points(5))]);
        let consigne = "Tu fais la fiche d'un contenu, en français.\n« resume » : deux ou trois phrases, les faits précis.\n« idees » : les idées importantes, une phrase complète chacune.\n« chiffres » : les chiffres utiles, avec ce qu'ils mesurent.\n« noms » : personnes, entreprises, lieux, produits, recopiés tels quels.\n« dates » : recopiées telles quelles.\n« taches » : ce qu'il faut faire, seulement si le texte le demande vraiment.\n« ou » : le repère juste au-dessus du passage, recopié (« Page 3 », « 02:14 », un titre) ; sinon vide.\nUne liste peut rester vide.";
        let repere = lecteur(contenu);
        let (mut resumes, mut ou, mut lus) = (Vec::new(), String::new(), 0);
        for (n, m) in l.iter().enumerate().take(MORCEAUX) {
            suivi("Fiche", n, l.len());
            let texte = format!("Titre : {}\n{}{m}", f.titre, if ou.is_empty() || m.lines().find(|x| !x.trim().is_empty()).is_some_and(|x| repere(x).is_some()) { String::new() } else { format!("(suite de {ou})\n") });
            let debut_ici = ou.clone();
            if let Some(r) = m.lines().filter_map(repere).next_back() { ou = r; }
            let mut v = Err(Panne::de(""));
            // Une réponse mal formée est redemandée une fois.
            for t in [0.0, 0.3] {
                v = self.interroger("Analyseur", consigne, &texte, &forme, t, jeton).await;
                match &v { Ok(_) => break, Err(p) if p.0 == ARRETE => return Err(p.clone()), Err(_) => {} }
            }
            let Ok(v) = v else {
                // L'IA locale ne répond plus du tout : l'appelant garde l'élément en attente.
                if lus == 0 && n + 1 == l.len() || self.ollama.version().await.is_none() { return Err(v.unwrap_err()); }
                f.doutes.push(Point { texte: "Passage pas résumé : l'IA locale a mal répondu.".into(), endroit: m.lines().find_map(repere).unwrap_or(debut_ici) });
                continue;
            };
            lus += 1;
            self.trier(&mut f, &lu, &v);
            let r: Vec<String> = phrases(v["resume"].as_str().unwrap_or("")).into_iter().filter(|p| lu.inconnus(p).is_empty()).collect();
            if !r.is_empty() { resumes.push(r.join(" ")); }
        }
        if l.len() > MORCEAUX { f.doutes.push(Point { texte: "Contenu très long : la fiche s'arrête ici, le contenu complet est gardé.".into(), endroit: ou }); }
        f.resume = match resumes.len() { 0 => court(contenu, 300), 1 => resumes.remove(0), _ => {
            suivi("Résumé", 0, 1);
            let parties: String = resumes.iter().map(|r| format!("- {}\n", court(r, 14_000 / resumes.len()))).collect();
            let v = self.interroger("Analyseur", "Voici les résumés des parties d'un même contenu, dans l'ordre. « resume » : l'ensemble en cinq phrases au plus, en français, les faits précis d'abord.", &format!("Titre : {}\n{parties}", f.titre), &schema(&[("resume", json!({ "type": "string" }))]), 0.0, jeton).await;
            let r = match v { Ok(v) => phrases(v["resume"].as_str().unwrap_or("")).into_iter().filter(|p| lu.inconnus(p).is_empty()).collect::<Vec<_>>().join(" "), Err(p) if p.0 == ARRETE => return Err(p), Err(_) => String::new() };
            if r.is_empty() { court(&resumes.join(" "), 900) } else { r }
        } };
        f.resume = court(&f.resume, 1500);
        f.liens = self.liens_avec_les_notes(&f, jeton).await?;
        Ok(f)
    }

    /// Range ce que l'IA a proposé. Rien d'invérifié ne passe pour sûr.
    fn trier(&self, f: &mut Fiche, lu: &Lu, v: &Value) {
        let l = |k: &str| v[k].as_array().into_iter().flatten().map(|x| (court(x["texte"].as_str().unwrap_or(""), 400), x["ou"].as_str().unwrap_or("").to_string())).collect::<Vec<_>>();
        for (k, max) in [("idees", 40), ("taches", 30)] {
            for (t, ou) in l(k) {
                let inconnus = lu.inconnus(&t);
                let endroit = lu.placer(&t, &ou);
                if !inconnus.is_empty() { ajouter(&mut f.doutes, 80, Point { texte: format!("« {} » n'est pas dans le contenu : {t}", inconnus.join(", ")), endroit }); continue; }
                ajouter(if k == "idees" { &mut f.idees } else { &mut f.taches }, max, Point { texte: t, endroit });
            }
        }
        for (t, ou) in l("chiffres") {
            let n = nombres(&t, false);
            let m = mots(&t);
            let connus = m.iter().filter(|x| lu.mots.contains(*x)).count();
            if n.is_empty() || n.iter().any(|x| !lu.nombres.contains(x)) || (!lu.traduit && connus * 2 < m.len()) { continue; }
            let endroit = lu.placer(&t, &ou);
            ajouter(&mut f.chiffres, 60, Point { texte: t, endroit });
        }
        for (t, ou) in l("noms") { if t.chars().count() <= 80 && lu.contient(&t) { let endroit = lu.placer(&t, &ou); ajouter(&mut f.noms, 60, Point { texte: t, endroit }); } }
        for (t, ou) in l("dates") {
            // « lundi 12 mars » recopié, ou au moins tous ses morceaux au même endroit.
            let p = plat(&t);
            if p.is_empty() || t.chars().count() > 80 || !(lu.contient(&t) || lu.sections.iter().any(|s| p.split(' ').all(|m| s.plat.contains(&format!(" {m} "))))) { continue; }
            let endroit = lu.placer(&t, &ou);
            ajouter(&mut f.dates, 40, Point { texte: t, endroit });
        }
    }

    /// Les notes de Kayd qui parlent de la même chose. Seulement celles que cet élément a le droit de côtoyer.
    pub(crate) async fn liens_avec_les_notes(&self, f: &Fiche, jeton: &Jeton) -> Result<Vec<Lien>, Panne> {
        if !self.briques.active(briques::MEMOIRE) || self.memoire.vide() { return Ok(vec![]); }
        let portee = match Some(&f.note).filter(|n| !n.is_empty()).and_then(|n| self.memoire.projet(n)) { Some(p) => Portee::Projet(p), None => Portee::Libre };
        let (elle, q) = (f.note.clone(), court(&format!("{} {}", f.titre, f.resume), 600));
        let mut l = self.passages(q, portee, move |x| x.chemin != elle && x.chemin != crate::memoire::CONTEXTE, jeton).await;
        let mut vues = HashSet::new();
        l.retain(|s| vues.insert(s.chemin.clone()));
        if l.is_empty() { return Ok(vec![]); }
        let forme = schema(&[("liens", json!({ "type": "array", "maxItems": 5, "items": schema(&[("numero", json!({ "type": "integer" })), ("pourquoi", json!({ "type": "string" }))]) }))]);
        let texte = format!("Contenu : {}\n{}\n\nNotes :\n{}", f.titre, f.resume, l.iter().enumerate().map(|(i, s)| format!("{}. « {} » : {}\n", i + 1, s.titre, court(&s.passage, 500))).collect::<String>());
        let v = match self.interroger("Archiviste", "Quelles notes ont un vrai rapport avec ce contenu ? « numero » : celui de la note. « pourquoi » : le point commun précis, en une phrase courte. Aucune si le rapport est vague.", &texte, &forme, 0.0, jeton).await { Ok(v) => v, Err(p) if p.0 == ARRETE => return Err(p), Err(_) => return Ok(vec![]) };
        let ici = mots(&format!("{} {} {}", f.titre, f.resume, f.contenu));
        let mut r: Vec<Lien> = Vec::new();
        for x in v["liens"].as_array().into_iter().flatten() {
            let Some(s) = x["numero"].as_u64().and_then(|n| l.get((n as usize).checked_sub(1)?)) else { continue };
            // Le code veut au moins deux mots en commun.
            if mots(&format!("{} {}", s.titre, s.passage)).intersection(&ici).count() < 2 || r.iter().any(|y| y.note == s.chemin) { continue; }
            r.push(Lien { note: s.chemin.clone(), pourquoi: court(x["pourquoi"].as_str().unwrap_or(""), 200) });
        }
        Ok(r)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reperes() {
        for (l, r) in [("### Page 3", Some("p. 3")), ("[02:14] Bonjour", Some("02:14")), ("[1:02:14] a", Some("1:02:14")), ("### Diapositive 2", Some("diapo 2")), ("### Feuille Budget 2026", Some("feuille Budget 2026")), ("## Arrosage", Some("Arrosage")), ("#etiquette", None), ("[lien](x)", None), ("Page 3", None)] { assert_eq!(repere(l).as_deref(), r, "{l}"); }
        for o in ["Page 3", "p. 3", "### Page 3", "« Page 3 »"] { assert_eq!(normer(o), "p. 3", "{o}"); }
        assert_eq!((normer("[02:14]"), normer("02:14"), normer("")), ("02:14".into(), "02:14".into(), String::new()));
    }
    #[test]
    fn lit_les_nombres() {
        assert_eq!(nombres("1 200,50 € le 12.03.2026 à 9,40", false), ["1200.5", "12", "3", "2026", "9.4"]);
        let l = Lu::de("Il y a 3 120 pièces, 1,000 km et 07 h.", false);
        for n in ["3120", "3 120", "1000", "7"] { assert!(l.inconnus(n).is_empty(), "{n} {:?}", l.nombres); }
        assert_eq!(l.inconnus("312 pièces"), ["312"]);
    }
    #[test]
    fn verifie_et_place() {
        let l = Lu::de("### Page 1\nLe devis de Rosalie Martin : 500 boîtes.\n### Page 2\nUn acompte de 30 % avant le 12 mars.", false);
        assert_eq!(l.inconnus("L'acompte de 30 % demandé par Rosalie."), Vec::<String>::new());
        assert_eq!(l.inconnus("Un acompte de 40 % pour Gustave."), ["40", "Gustave"]);
        assert_eq!((l.placer("Un acompte de 30 %", "Page 1"), l.placer("500 boîtes", "Page 1"), l.placer("rien à voir", "Page 9")), ("p. 2".into(), "p. 1".into(), String::new()));
        assert!(l.contient("rosalie MARTIN") && !l.contient("Rosa"));
        assert_eq!(doutes("### Page 4\nLe ⚠[tour | four] monte", 9), [Point { texte: "Lecture peu sûre : Le ⚠[tour | four] monte".into(), endroit: "p. 4".into() }]);
    }
}
