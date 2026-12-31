//! Un mot douteux, corrigé par Kayd d'un clic : le contenu, la fiche et les notes suivent, et l'écriture s'apprend.
//!
//! - le même mot corrigé dans la note, dans Obsidian, donne le même résultat ;
//! - une ligne sans plus aucun doute devient un cas : l'image de la ligne, et son bon texte ;
//! - tout reste dans le tiroir de l'élément : ce qui est appris d'un projet étanche n'en sort pas.

use super::ecriture::{self, marques, Marque};
use super::{compter_doutes, extraire, images, liste, modifier, Document, Page};
use crate::analyse::{self, ficher, Fiche, Point};
use crate::apprendre::{cas::Cas, Origine as Source};
use crate::sensible::simplifier;
use crate::{Coeur, Panne};
use mains::Origine;
use std::path::PathBuf;

static UN_A_LA_FOIS: std::sync::Mutex<()> = std::sync::Mutex::new(());
pub(crate) const CONSIGNE_LIGNE: &str = "Transcris exactement ce qui est écrit sur cette image, mot à mot, sans rien corriger ni ajouter.";

/// Les mots autour d'une marque, pour la retrouver dans un texte où elle n'est pas au même rang.
fn autour(t: &str, m: &Marque) -> Vec<String> {
    let mots = |x: &str| simplifier(x).split(|c: char| !c.is_alphanumeric()).filter(|w| w.len() > 1).map(String::from).collect::<Vec<_>>();
    let (avant, apres) = (mots(t[..m.debut].lines().last().unwrap_or("")), mots(t[m.fin..].lines().next().unwrap_or("")));
    avant.into_iter().rev().take(4).chain(apres.into_iter().take(4)).collect()
}
/// La même marque dans un autre texte : au même rang s'il y en a autant, sinon celle dont les voisins ressemblent le plus.
fn retrouver(t: &str, dit: &str, rang: usize, total: usize, voisins: &[String]) -> Option<Marque> {
    let l: Vec<Marque> = marques(t).into_iter().filter(|m| &t[m.debut..m.fin] == dit).collect();
    if l.len() == total { return l.into_iter().nth(rang); }
    let mut par: Vec<(usize, Marque)> = l.into_iter().map(|m| (autour(t, &m).iter().filter(|x| voisins.contains(x)).count(), m)).collect();
    par.sort_by_key(|x| std::cmp::Reverse(x.0));
    if par.len() > 1 && par[0].0 == par[1].0 { return None; }
    par.into_iter().next().filter(|x| x.0 > 0).map(|x| x.1)
}
fn poser(t: &str, m: &Marque, bon: &str) -> String {
    let r = format!("{}{bon}{}", &t[..m.debut], &t[m.fin..]);
    if bon.is_empty() { r.replace("  ", " ") } else { r }
}
/// Remplace un mot entier, partout.
fn mot_pour_mot(t: &str, lu: &str, bon: &str) -> String {
    let (mut r, mut reste) = (String::new(), t);
    while let Some(i) = reste.find(lu) {
        let bord = |c: Option<char>| c.is_none_or(|c| !c.is_alphanumeric());
        let seul = bord(reste[..i].chars().last()) && bord(reste[i + lu.len()..].chars().next());
        r += &reste[..i];
        r += if seul { bon } else { lu };
        reste = &reste[i + lu.len()..];
    }
    r + reste
}

/// La page qui porte cette marque : son titre dans le contenu (« Page 3 »), ses lignes, et le rang de la bonne.
fn sa_page(contenu: &str, ou: usize) -> (Option<String>, Vec<String>, usize) {
    let (mut titre, mut debut) = (None, 0);
    let mut fin = contenu.len();
    let mut i = 0;
    for l in contenu.split_inclusive('\n') {
        if let Some(t) = l.strip_prefix("### ") { if i <= ou { (titre, debut) = (Some(t.trim().to_string()), i + l.len()); } else { fin = i; break; } }
        i += l.len();
    }
    let texte = &contenu[debut..fin];
    let texte = texte.split_once("\n\nCe qu'on voit : ").map_or(texte, |x| x.0);
    let avant = contenu.get(debut..ou).unwrap_or("");
    let lignes: Vec<String> = texte.lines().map(str::trim).filter(|l| !l.is_empty()).map(Into::into).collect();
    (titre, lignes, avant.lines().filter(|l| !l.trim().is_empty()).count().saturating_sub(usize::from(!avant.is_empty() && !avant.ends_with('\n') && !avant.lines().last().unwrap_or("").trim().is_empty())))
}
/// L'image de cette page, s'il n'y en a qu'une et qu'elle est écrite (une photo, une page scannée).
fn son_image(d: &Document, titre: Option<&str>) -> Option<Vec<u8>> {
    let mut ici = titre.is_none();
    let mut l: Vec<&Page> = Vec::new();
    for p in &d.pages {
        match p { Page::Titre(t) => { if titre.is_some() { ici = Some(t.as_str()) == titre; } } Page::Image(_) | Page::Pdf { scannee: true, .. } if ici => l.push(p), _ => {} }
    }
    if l.len() != 1 { return None; }
    l[0].clone().image()?.ok()
}

impl Coeur {
    /// Kayd corrige le passage douteux n° `rang` de cet élément. `lu` : ce que la page montrait, pour ne jamais corriger un autre mot.
    pub fn mot_corriger(&self, id: &str, rang: usize, lu: &str, bon: &str) -> Result<Fiche, Panne> {
        let _seul = UN_A_LA_FOIS.lock().unwrap_or_else(|p| p.into_inner());
        let bon = bon.split_whitespace().collect::<Vec<_>>().join(" ");
        if bon.chars().count() > 120 || bon.contains(['⚠', '[', ']', '|']) { return Err(Panne::de("Écris seulement le bon mot, ou les quelques mots.")); }
        let f = analyse::lire(self, id).ok_or(Panne::de("Cet élément n'existe plus."))?;
        let l = marques(&f.contenu);
        let pareilles: Vec<&Marque> = l.iter().filter(|m| f.contenu[m.debut..m.fin] == *lu).collect();
        let m = match l.get(rang).filter(|m| f.contenu[m.debut..m.fin] == *lu) { Some(m) => m, None if pareilles.len() == 1 => pareilles[0], None => return Err(Panne::de("Ce passage a déjà changé : rouvre la fiche.")) };
        // La ponctuation lue avec le mot n'est pas une faute.
        let bon = match m.choix.first().and_then(|c| c.chars().last()).filter(|c| ",.;:!?".contains(*c)) { Some(c) if !bon.is_empty() && !bon.ends_with(|x: char| ",.;:!?".contains(x)) => format!("{bon}{c}"), _ => bon };
        let (sien, total) = (pareilles.iter().position(|x| x.debut == m.debut).unwrap_or(0), pareilles.len());
        let voisins = autour(&f.contenu, m);
        let contenu = poser(&f.contenu, m, &bon);

        // La fiche : la marque, puis le mot mal lu s'il n'est nulle part ailleurs.
        let surs: std::collections::HashSet<String> = simplifier(&sans_marques(&contenu)).split(|c: char| !c.is_alphanumeric()).map(Into::into).collect();
        let faux: Vec<String> = m.choix.iter().map(|c| ecriture::nu(c)).filter(|c| c.chars().count() > 2 && c.chars().all(char::is_alphanumeric) && simplifier(c) != simplifier(&bon) && !surs.contains(&simplifier(c))).collect();
        let net = bon.trim_end_matches([',', '.', ';', ':', '!', '?']);
        let suivre = |t: &str| {
            let t = match retrouver(t, lu, sien, total, &voisins).or_else(|| marques(t).into_iter().find(|x| total == 1 && t[x.debut..x.fin] == *lu)) { Some(x) => poser(t, &x, &bon), None => t.to_string() };
            if net.is_empty() { t } else { faux.iter().fold(t, |t, c| mot_pour_mot(&t, c, net)) }
        };
        let points = |l: &[Point]| l.iter().map(|p| Point { texte: suivre(&p.texte), endroit: p.endroit.clone() }).collect::<Vec<_>>();
        let anciens = ficher::doutes(&f.contenu, 60);
        let neufs = ficher::doutes(&contenu, 60);
        let doutes = neufs.into_iter().chain(points(&f.doutes.iter().filter(|p| !anciens.contains(p)).cloned().collect::<Vec<_>>())).collect();
        let apres = Fiche { resume: suivre(&f.resume), idees: points(&f.idees), chiffres: points(&f.chiffres), noms: points(&f.noms), dates: points(&f.dates), taches: points(&f.taches), doutes, contenu, ..f.clone() };

        // Les notes : celle du document, et celle du chapitre s'il y en a une autre.
        let recu = liste(self).into_iter().find(|r| r.empreinte == id);
        let mut notes: Vec<String> = vec![f.note.clone()];
        if let Some(n) = recu.as_ref().and_then(|r| r.note.clone()) { notes.push(n); }
        notes.retain(|n| !n.is_empty());
        notes.dedup();
        for n in notes {
            let Ok(t) = self.mains.note_lire(&n) else { continue };
            let t2 = match (f.en_markdown(), apres.en_markdown()) { (a, b) if !a.is_empty() && t.contains(&a) => t.replacen(&a, &b, 1), _ => t.clone() };
            const COUPE: &str = "# Transcription complète\n";
            let morceau = |x: &str| match retrouver(x, lu, sien, total, &voisins) { Some(y) => poser(x, &y, &bon), None => x.to_string() };
            let t2 = match t2.split_once(COUPE) { Some((a, b)) => format!("{}{COUPE}{}", morceau(a), morceau(b)), None => morceau(&t2) };
            if t2 == t { continue; }
            // Sa note à lui reste la sienne ; celle de JARVIS reste à JARVIS, qui peut encore la compléter.
            let auteur = if self.mains.note_de_kayd(&n, &t) { Origine::Kayd } else { Origine::Agent("Analyseur".into()) };
            let r = self.mains.note_ecrire(&n, &t2, Some(&mains::empreinte_texte(&t)), auteur, "Mot corrigé");
            if r.etat != mains::Etat::Fait { return Err(Panne(r.message)); }
        }
        analyse::garder(self, &apres)?;
        if recu.is_some() { let _ = modifier(self, id, |r| { r.doutes = compter_doutes(&apres.contenu); r.passages = ecriture::passages(&apres.contenu); }); }
        self.apprendre_la_ligne(&f, &apres, m, net);
        let _ = self.memoire.actualiser();
        Ok(apres)
    }
    /// Le dictionnaire, puis l'image de la ligne quand plus rien n'y est douteux. Une panne ici ne gêne pas la correction.
    fn apprendre_la_ligne(&self, avant: &Fiche, f: &Fiche, m: &Marque, bon: &str) {
        // Seulement son écriture : une page lue sur ce PC, jamais une parole ni un contenu public.
        if f.public || ["video", "audio"].contains(&f.genre.as_str()) { return; }
        if !bon.is_empty() { let _ = ecriture::retenir(self, &f.espace, &m.choix, bon); }
        let (_, lues, _) = sa_page(&avant.contenu, m.debut);
        let (titre, lignes, i) = sa_page(&f.contenu, m.debut);
        let Some(ligne) = lignes.get(i).filter(|l| !douteux(l) && l.chars().count() >= 3) else { return };
        let Some(jpeg) = extraire::extraire(&f.original).ok().and_then(|d| son_image(&d, titre.as_deref())) else { return };
        // La ligne seule quand le découpage tombe juste ; sinon la page entière, une fois qu'elle est sans doute.
        let (image, bonne, lu, quoi) = match images::ligne(&jpeg, i, lignes.len()) {
            Some(o) => (o, ligne.clone(), lues.get(i).cloned().unwrap_or_default(), format!("l{i}")),
            None if !lignes.iter().any(|l| douteux(l)) => (jpeg, lignes.join("\n"), lues.join("\n"), "page".into()),
            None => return,
        };
        let nom = format!("{}-{}-{quoi}.jpg", &mains::empreinte_texte(&f.id)[..12], titre.as_deref().map_or(0, |t| t.chars().filter_map(|c| c.to_digit(10)).fold(0u32, |n, c| n.wrapping_mul(10) + c)));
        let d: PathBuf = crate::apprendre::racine(&self.mains, &f.espace).join("images");
        if std::fs::create_dir_all(&d).is_err() || mains::ecrire_atomique(&d.join(&nom), &image).is_err() { return; }
        let cas = Cas { agent: "Analyseur".into(), genre: "lire".into(), demande: CONSIGNE_LIGNE.into(), reponse: lu, correction: format!("Mal lu : {}", m.choix.join(" ou ")), bonne, origine: Source::Local, origine_bonne: Source::Kayd, image: nom.clone(), source: format!("fiche:{}", f.id), ..Default::default() };
        if self.apprendre.noter_cas(&f.espace, cas).is_err() { let _ = std::fs::remove_file(d.join(nom)); }
    }
    /// Les mots que Kayd a corrigés dans ses notes, sans passer par la fiche. Rend le nombre de passages appris.
    pub fn apprendre_des_notes(&self) -> usize {
        let mut n = 0;
        for r in liste(self).into_iter().filter(|r| !r.passages.is_empty()) {
            let Some(t) = r.note.as_ref().and_then(|x| self.mains.note_lire(x).ok()) else { continue };
            for p in &r.passages {
                let Some(bon) = ecriture::corrige(&t, p) else { continue };
                let place = analyse::lire(self, &r.empreinte).and_then(|f| marques(&f.contenu).into_iter().enumerate().find(|(_, m)| ecriture::passage(&f.contenu, m).as_ref() == Some(p)).map(|(i, m)| (i, f.contenu[m.debut..m.fin].to_string())));
                let fait = match place { Some((i, lu)) => self.mot_corriger(&r.empreinte, i, &lu, &bon).is_ok(), None => ecriture::retenir(self, &self.memoire.etanche_de(r.note.as_deref().unwrap_or("")).unwrap_or_default(), &p.choix, &bon).is_ok() };
                if fait { n += 1; let _ = modifier(self, &r.empreinte, |r| r.passages.retain(|x| x != p)); }
            }
        }
        n
    }
}
fn douteux(l: &str) -> bool { l.contains('⚠') || l.contains("[?]") }
fn sans_marques(t: &str) -> String { let mut r = String::new(); let mut i = 0; for m in marques(t) { r += &t[i..m.debut]; r.push(' '); i = m.fin; } r + &t[i..] }

#[cfg(test)]
mod tests {
    use super::super::{garder, Recu};
    use super::*;
    use crate::memoire::projets::Projet;
    use crate::ollama::Ollama;
    use std::sync::Arc;

    /// Une page « écrite » : `n` lignes de petits traits.
    fn page(n: u32) -> image::RgbImage {
        image::RgbImage::from_fn(700, 80 + n * 90, |x, y| {
            let (l, dans) = ((y.saturating_sub(40)) / 90, (y.saturating_sub(40)) % 90);
            let encre = y >= 40 && l < n && dans < 40 && x > 40 && x < 600 - l * 40 && (x / 5 + dans / 9) % 3 == 0;
            // Une feuille un peu sombre d'un côté, comme une vraie photo.
            let papier = 235 - (x / 12) as u8;
            if encre { image::Rgb([40, 45, 90]) } else { image::Rgb([papier, papier, papier - 8]) }
        })
    }
    #[test]
    fn un_mot_corrige_change_la_fiche_la_note_et_ce_que_je_sais_de_ton_ecriture() {
        let d = tempfile::tempdir().unwrap();
        let c = Coeur::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })), Ollama::a_l_adresse("http://127.0.0.1:9"));
        for (espace, id) in [("", "aa"), ("Atelier", "bb")] {
            let dossier = if espace.is_empty() { "Divers" } else { "Terre" };
            if !espace.is_empty() { c.memoire.sceller(Projet { nom: espace.into(), dossier: dossier.into() }); }
            let copie = d.path().join(format!("originaux/{id}.png"));
            std::fs::create_dir_all(copie.parent().unwrap()).unwrap();
            page(3).save(&copie).unwrap();
            let lu = "La cuisson du biscuit\nLe grand ⚠[tour, | jour,] monte à 950 degrés\nPuis on ⚠[coupe | couve] tout doucement\n\nCe qu'on voit : une page écrite.";
            let chemin = format!("{dossier}/Page {id}.md");
            let f = Fiche { id: id.into(), genre: "image".into(), titre: "Page".into(), resume: "Le tour monte à 950 degrés.".into(), idees: vec![Point { texte: "On ⚠[coupe | couve] doucement".into(), ..Default::default() }], doutes: ficher::doutes(lu, 60), contenu: lu.into(), note: chemin.clone(), original: copie, ..Default::default() };
            assert_eq!(f.doutes.len(), 2);
            let note = format!("Au propre : le grand ⚠[tour, | jour,] monte.\n{}\n# Transcription complète\n{lu}\n", f.en_markdown());
            assert_eq!(c.mains.note_ecrire(&chemin, &note, None, Origine::Agent("Archiviste".into()), "").etat, mains::Etat::Fait);
            analyse::garder(&c, &f).unwrap();
            garder(&c, &Recu { empreinte: id.into(), etat: "fini".into(), note: Some(chemin.clone()), doutes: 2, passages: ecriture::passages(lu), ..Default::default() }).unwrap();

            assert!(c.mot_corriger(id, 0, "⚠[autre]", "four").is_err(), "jamais un autre mot que celui montré");
            let f = c.mot_corriger(id, 0, "⚠[tour, | jour,]", "four").unwrap();
            assert_eq!((f.resume.as_str(), f.doutes.len(), f.espace.as_str()), ("Le four monte à 950 degrés.", 1, espace));
            let t = c.mains.note_lire(&chemin).unwrap();
            assert!(t.contains("le grand four, monte.") && t.contains("Le grand four, monte à 950") && t.contains("Le four monte à 950 degrés.") && !t.contains("tour"), "{t}");
            assert!(!c.mains.note_de_kayd(&chemin, &t), "la note reste celle de JARVIS");
            // Le deuxième mot, corrigé directement dans la note.
            std::fs::write(c.mains.coffre().join(&chemin), t.replace("Puis on ⚠[coupe | couve]", "Puis on cuit")).unwrap();
            assert_eq!((c.apprendre_des_notes(), c.apprendre_des_notes()), (1, 0));
            let r = liste(&c).into_iter().find(|r| r.empreinte == id).unwrap();
            assert_eq!((r.doutes, r.passages.len(), analyse::lire(&c, id).unwrap().idees[0].texte.as_str()), (0, 0, "On cuit doucement"));

            // L'image de la ligne et son bon texte, dans le tiroir de l'élément.
            let l = c.apprendre.cas_de(espace, "Analyseur", 9);
            assert_eq!(l.iter().map(|x| x.bonne.as_str()).collect::<Vec<_>>(), ["Puis on cuit tout doucement", "Le grand four, monte à 950 degrés"]);
            let i = image::open(crate::apprendre::racine(&c.mains, espace).join("images").join(&l[0].image)).unwrap();
            assert!(i.height() < 110 && i.width() > 500, "{}x{}", i.width(), i.height());
            assert_eq!(ecriture::dictionnaire(&c, espace).len(), 6);
            // Toute l'histoire d'une ligne s'efface avec le souvenir.
            c.souvenir_oublier(espace, l[0].id).unwrap();
            assert!(!crate::apprendre::racine(&c.mains, espace).join("images").join(&l[0].image).exists());
        }
        // Rien du projet étanche dans le tiroir commun, ni dans la liste commune.
        assert_eq!((c.apprendre.cas_de("", "Analyseur", 9).len(), analyse::liste(&c, 9).len()), (1, 1));
        assert!(d.path().join("etanches/atelier/analyse/bb.json").is_file() && !d.path().join("analyse/bb.json").exists());
        assert!(c.mot_corriger("aa", 0, "⚠[tour, | jour,]", "x").is_err());
    }
    #[test]
    fn retrouve_la_bonne_marque() {
        let t = "un ⚠[a | b] ici\n### Page 2\nligne une\n\nligne ⚠[c] deux\n⚠[a | b] fin\n\nCe qu'on voit : rien";
        let m = marques(t);
        assert_eq!((m.len(), sa_page(t, m[2].debut).2, sa_page(t, m[1].debut)), (3, 2, (Some("Page 2".into()), vec!["ligne une".into(), "ligne ⚠[c] deux".into(), "⚠[a | b] fin".into()], 1)));
        assert_eq!(sa_page(t, m[0].debut).0, None);
        assert_eq!(retrouver("bla ⚠[a | b] fin", "⚠[a | b]", 1, 2, &autour(t, &m[2])).map(|m| m.debut), Some(4));
        assert_eq!((mot_pour_mot("le tour du tourneur, tour", "tour", "four").as_str(), poser("a ⚠[x] b", &marques("a ⚠[x] b")[0], "").as_str()), ("le four du tourneur, four", "a b"));
    }
}
