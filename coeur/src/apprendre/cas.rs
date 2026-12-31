//! Les cas : ce qu'on a demandé, ce qui a été répondu, ce que Kayd en a dit. Retrouvés par le sens, sinon par les mots.

use super::{sans_secret, Apprendre, Origine};
use crate::memoire::recherche::{mots_utiles, normaliser, parentes, ressemblance};
use crate::sensible::simplifier;
use crate::Panne;
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
pub struct Cas {
    pub id: u64,
    pub t: String,
    pub agent: String,
    pub genre: String,
    pub demande: String,
    /// Ce que l'agent avait sous les yeux en plus de la demande (le texte d'un document, des notes).
    pub contexte: String,
    pub reponse: String,
    /// Ce qui n'allait pas, avec les mots de Kayd. Vide : la réponse était bonne.
    pub correction: String,
    /// La bonne réponse : écrite par Kayd, ou celle de l'agent quand Kayd l'a validée. Vide : pas encore connue.
    pub bonne: String,
    pub origine: Origine,
    pub origine_bonne: Origine,
    /// Une IA en ligne a mis quelque chose dans la demande ou dans le contexte.
    pub sale: bool,
    /// Gardé pour l'examen : jamais dans un entraînement ni dans un exemple.
    pub reserve: bool,
    /// L'Évaluateur l'a déjà rangé dans une leçon.
    pub lu: bool,
    /// L'image de la ligne, pour l'écriture (un nom de fichier du même espace).
    pub image: String,
    pub source: String,
}
impl Cas {
    /// Une réponse coupée à la limite n'est pas une bonne réponse.
    fn entiere(&self) -> bool { self.bonne.chars().count() < REPONSE }
    /// Peut-il entrer dans un entraînement ? Tout ce qui est appris par cœur doit venir de Kayd ou d'une IA du PC.
    pub fn entrainable(&self) -> bool { self.entiere() && !self.sale && !self.reserve && !self.bonne.trim().is_empty() && self.origine_bonne.entrainable() }
    /// Peut-il servir d'examen ? Une vraie tâche, avec une réponse sûre. Son texte n'est jamais appris : seule la règle de propreté compte.
    pub fn examinable(&self) -> bool { self.entiere() && self.reserve && !self.bonne.trim().is_empty() && self.origine_bonne.entrainable() && !self.sale }
}

/// Un cas de plus sur cet agent est gardé pour l'examen une fois sur trois, quand il y en a assez pour s'en passer.
const AVANT_EXAMEN: u64 = 6;
const GARDES: u64 = 5000;
/// Longueur gardée d'une réponse.
const REPONSE: usize = 8000;

fn court(t: &str, n: usize) -> String { t.trim().chars().take(n).collect() }
const COLONNES: &str = "id,t,agent,genre,demande,contexte,reponse,correction,bonne,origine,origine_bonne,sale,reserve,lu,image,source";
fn ligne(r: &Row) -> rusqlite::Result<Cas> {
    let o = |i| r.get::<_, String>(i).map(|t| Origine::lire(&t));
    Ok(Cas { id: r.get::<_, i64>(0)? as u64, t: r.get(1)?, agent: r.get(2)?, genre: r.get(3)?, demande: r.get(4)?, contexte: r.get(5)?, reponse: r.get(6)?, correction: r.get(7)?, bonne: r.get(8)?, origine: o(9)?, origine_bonne: o(10)?, sale: r.get(11)?, reserve: r.get(12)?, lu: r.get(13)?, image: r.get(14)?, source: r.get(15)? })
}
fn liste(c: &Connection, suite: &str, p: impl rusqlite::Params) -> rusqlite::Result<Vec<Cas>> { c.prepare(&format!("SELECT {COLONNES} FROM cas {suite}"))?.query_map(p, ligne)?.collect() }

impl Apprendre {
    /// Un cas de plus. `reponse_bonne` : Kayd a dit oui à la réponse telle quelle.
    pub fn noter_cas(&self, espace: &str, n: Cas) -> Result<u64, Panne> {
        let correction = court(&n.correction, 1000);
        let n = Cas { demande: court(&n.demande, 4000), contexte: court(&n.contexte, 12_000), reponse: court(&n.reponse, REPONSE), bonne: court(&n.bonne, REPONSE), genre: court(&n.genre, 30), agent: court(&n.agent, 60), correction, ..n };
        sans_secret(&[&n.demande, &n.contexte, &n.reponse, &n.correction, &n.bonne])?;
        let valide = n.correction.is_empty() && n.bonne.is_empty();
        let (bonne, ob) = if valide { (n.reponse.clone(), n.origine) } else { (n.bonne.clone(), if n.bonne.is_empty() { Origine::Inconnue } else { n.origine_bonne }) };
        if n.demande.is_empty() && n.contexte.is_empty() && n.image.is_empty() { return Err(Panne::de("Il manque la demande de départ.")); }
        let (id, partis) = self.changer(espace, |c| {
            let x = c.transaction()?;
            // La même demande, corrigée deux fois : la dernière parole de Kayd compte.
            let vieux: Option<(i64, bool)> = x.query_row("SELECT id, reserve FROM cas WHERE agent=?1 AND demande=?2 AND contexte=?3 AND image=?4 ORDER BY id DESC LIMIT 1", params![n.agent, n.demande, n.contexte, n.image], |r| Ok((r.get(0)?, r.get(1)?))).optional()?;
            let total: i64 = x.query_row("SELECT count(*) FROM cas WHERE agent=?1", [&n.agent], |r| r.get(0))?;
            let (surs, gardes): (i64, i64) = x.query_row("SELECT count(*), coalesce(sum(reserve),0) FROM cas WHERE agent=?1 AND bonne<>'' AND sale=0 AND origine_bonne IN ('kayd','local')", [&n.agent], |r| Ok((r.get(0)?, r.get(1)?)))?;
            let propre = !n.sale && !bonne.is_empty() && ob.entrainable();
            // La même question à un mot près reste du même côté : sinon l'examen aurait été appris.
            let jumelle = |x: &Connection| -> rusqlite::Result<Option<bool>> {
                let mut s = x.prepare("SELECT demande, contexte, reserve FROM cas WHERE agent=?1 ORDER BY id DESC LIMIT 2000")?;
                let mut l = s.query([&n.agent])?;
                while let Some(r) = l.next()? { if jumeaux((&n.demande, &n.contexte), (r.get_ref(0)?.as_str()?, r.get_ref(1)?.as_str()?)) { return Ok(Some(r.get(2)?)); } }
                Ok(None)
            };
            let reserve = match vieux.map(|v| v.1).or(jumelle(&x)?) { Some(r) => r, None => propre && surs as u64 >= AVANT_EXAMEN && gardes * 3 < surs };
            if let Some((v, _)) = vieux { x.execute("DELETE FROM cas WHERE id=?1", [v])?; x.execute("DELETE FROM exercices WHERE instr(parents, ?1)>0", [format!(",{v},")])?; }
            let origine = if n.origine == Origine::default() { Origine::Inconnue } else { n.origine };
            x.execute("INSERT INTO cas(t,agent,genre,demande,contexte,reponse,correction,bonne,origine,origine_bonne,sale,reserve,lu,image,source) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)",
                params![if n.t.is_empty() { chrono::Local::now().to_rfc3339() } else { n.t.clone() }, n.agent, n.genre, n.demande, n.contexte, n.reponse, n.correction, bonne, origine.mot(), ob.mot(), n.sale, reserve, n.lu || valide, n.image, n.source])?;
            let id = x.last_insert_rowid() as u64;
            let mut partis = Vec::new();
            if total as u64 >= GARDES {
                partis = x.prepare("SELECT image FROM cas WHERE id=(SELECT min(id) FROM cas WHERE agent=?1) AND image<>''")?.query_map([&n.agent], |r| r.get::<_, String>(0))?.collect::<rusqlite::Result<Vec<_>>>()?;
                x.execute("DELETE FROM cas WHERE id=(SELECT min(id) FROM cas WHERE agent=?1)", [&n.agent])?;
            }
            x.commit()?;
            Ok((id, partis))
        })?;
        for i in partis { let _ = std::fs::remove_file(super::racine(&self.mains, espace).join("images").join(i)); }
        Ok(id)
    }
    pub fn cas(&self, espace: &str, id: u64) -> Option<Cas> { self.lire_base(espace, |c| liste(c, "WHERE id=?1", [id as i64])).pop() }
    pub fn cas_de(&self, espace: &str, agent: &str, max: usize) -> Vec<Cas> { self.lire_base(espace, |c| if agent.is_empty() { liste(c, "ORDER BY id DESC LIMIT ?1", [max as i64]) } else { liste(c, "WHERE agent=?1 ORDER BY id DESC LIMIT ?2", params![agent, max as i64]) }) }
    /// Les corrections que l'Évaluateur n'a pas encore rangées, la plus ancienne d'abord.
    pub fn a_ranger(&self, espace: &str) -> Vec<Cas> { self.lire_base(espace, |c| liste(c, "WHERE lu=0 AND correction<>'' ORDER BY id LIMIT 200", [])) }
    pub fn range(&self, espace: &str, id: u64) -> Result<(), Panne> { self.changer(espace, |c| c.execute("UPDATE cas SET lu=1 WHERE id=?1", [id as i64])).map(|_| ()) }
    /// La bonne réponse d'une correction, trouvée plus tard (par Kayd, ou réécrite par une IA du PC puis vérifiée).
    pub fn completer(&self, espace: &str, id: u64, bonne: &str, origine: Origine) -> Result<(), Panne> {
        sans_secret(&[bonne])?;
        self.changer(espace, |c| c.execute("UPDATE cas SET bonne=?2, origine_bonne=?3 WHERE id=?1", params![id as i64, court(bonne, REPONSE), origine.mot()])).map(|_| ())
    }
    /// Kayd l'efface : le cas, son image, et tous les exercices qui en étaient tirés.
    pub fn oublier_cas(&self, espace: &str, id: u64) -> Result<Cas, Panne> {
        let x = self.cas(espace, id).ok_or(Panne::de("Ce souvenir n'existe plus."))?;
        let copies = self.changer(espace, |c| { let x = c.transaction()?;
            // Ce que l'Évaluateur en avait retenu le recopie : il part aussi.
            let n = x.execute("DELETE FROM cas WHERE source=(SELECT 'juge:'||source FROM cas WHERE id=?1 AND source<>'')", [id as i64])?;
            x.execute("DELETE FROM exercices WHERE instr(parents, ?1)>0", [format!(",{id},")])?; x.execute("DELETE FROM travaux WHERE source=(SELECT source FROM cas WHERE id=?1) AND source<>''", [id as i64])?; x.execute("DELETE FROM cas WHERE id=?1", [id as i64])?; x.commit()?; Ok(n) })?;
        self.sans_reste(espace);
        if !x.image.is_empty() { let _ = std::fs::remove_file(super::racine(&self.mains, espace).join("images").join(&x.image)); }
        self.souvenir_parti(espace, &x.agent);
        if copies > 0 { self.souvenir_parti(espace, crate::lecons::EVALUATEUR); }
        Ok(x)
    }
    /// Les cas gardés pour l'examen.
    pub(crate) fn reserves(&self, espace: &str) -> std::collections::HashSet<u64> { self.lire_base(espace, |c| c.prepare("SELECT id FROM cas WHERE reserve=1")?.query_map([], |r| r.get::<_, i64>(0).map(|i| i as u64))?.collect()) }
    /// (cas, corrections pas encore rangées, gardés pour l'examen) d'un agent.
    pub fn compte(&self, espace: &str, agent: &str) -> (u64, u64, u64) {
        self.lire_base(espace, |c| c.query_row("SELECT count(*), coalesce(sum(lu=0 AND correction<>''),0), coalesce(sum(reserve),0) FROM cas WHERE agent=?1", [agent], |r| Ok((r.get::<_, i64>(0)? as u64, r.get::<_, i64>(1)? as u64, r.get::<_, i64>(2)? as u64))))
    }
    /// Le type de chaque vraie demande de cet agent, hors examen.
    pub(crate) fn genres(&self, espace: &str, agent: &str) -> Vec<String> { self.lire_base(espace, |c| c.prepare("SELECT genre FROM cas WHERE agent=?1 AND reserve=0 AND sale=0 AND image='' AND demande<>''")?.query_map([agent], |r| r.get(0))?.collect()) }
    pub fn agents_connus(&self, espace: &str) -> Vec<String> { self.lire_base(espace, |c| c.prepare("SELECT DISTINCT agent FROM cas UNION SELECT DISTINCT agent FROM exercices ORDER BY 1")?.query_map([], |r| r.get(0))?.collect()) }

    /// Ce qui attend son vecteur : (table, numéro, texte).
    pub(crate) fn a_vectoriser(&self, espace: &str, modele: &str, max: usize) -> Vec<(&'static str, i64, String)> {
        self.lire_base(espace, |c| {
            let mut l = Vec::new();
            for t in ["cas", "exercices"] { if l.len() < max { l.extend(c.prepare(&format!("SELECT id, demande||' '||substr(contexte,1,600) FROM {t} WHERE (vecteur IS NULL OR modele_v<>?1) AND length(demande||contexte)>0 LIMIT ?2"))?.query_map(params![modele, (max - l.len()) as i64], |r| Ok((t, r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?.collect::<rusqlite::Result<Vec<_>>>()?); } }
            Ok(l)
        })
    }
    pub(crate) fn poser_vecteurs(&self, espace: &str, modele: &str, l: Vec<(&'static str, i64, Vec<f32>)>) -> Result<(), Panne> {
        self.changer(espace, |c| { let x = c.transaction()?; for (t, id, v) in l { x.execute(&format!("UPDATE {t} SET vecteur=?1, modele_v=?2 WHERE id=?3"), params![octets(&normaliser(v)), modele, id])?; } x.commit() })
    }

    /// Les cas qui ressemblent le plus à cette demande, jamais un cas d'examen, sauf si Kayd repose la question qu'il a corrigée
    /// (la nouvelle réponse reste alors du côté de l'examen). Par le sens si le vecteur est là, sinon par les mots.
    pub fn proches(&self, espace: &str, agent: &str, question: &str, vecteur: Option<(&str, &[f32])>, max: usize) -> Vec<Cas> {
        self.lire_base(espace, |c| {
            let mots = mots_utiles(question);
            let mut notes: Vec<(f32, i64)> = Vec::new();
            let mut s = c.prepare_cached("SELECT id, demande, vecteur, modele_v, reserve FROM cas WHERE agent=?1 AND (reserve=0 AND bonne<>'' OR correction<>'') ORDER BY id DESC LIMIT 2000")?;
            let mut l = s.query([agent])?;
            while let Some(r) = l.next()? {
                if r.get::<_, bool>(4)? { let d: String = r.get(1)?; if cle(&d) == cle(question) || super::exercices::semblables(&d, question) { notes.push((1.0, r.get(0)?)); } continue; }
                let par_sens = match (vecteur, r.get_ref(2)?.as_blob_or_null()?) {
                    (Some((m, v)), Some(b)) if r.get_ref(3)?.as_str()? == m => { let n = ressemblance(v, &flottants(b)); Some(if n >= parentes(m) { n } else { 0.0 }) }
                    _ => None,
                };
                let n = par_sens.unwrap_or_else(|| par_mots(&mots, r.get_ref(1).ok().and_then(|x| x.as_str().ok()).unwrap_or("")));
                if n > 0.0 { notes.push((n, r.get(0)?)); }
            }
            notes.sort_by(|a, b| b.0.total_cmp(&a.0).then(b.1.cmp(&a.1)));
            notes.into_iter().take(max).map(|(_, i)| c.query_row(&format!("SELECT {COLONNES} FROM cas WHERE id=?1"), [i], ligne)).collect()
        })
    }
}
fn jumeaux(a: (&str, &str), b: (&str, &str)) -> bool {
    if a.0.trim().is_empty() || b.0.trim().is_empty() { return false; }
    let pareil = |x: &str, y: &str| cle(x) == cle(y) || super::exercices::semblables(x, y);
    // Une demande courte (« résume ») ne dit rien sans son texte.
    pareil(a.0, b.0) && (a.1 == b.1 || mots_utiles(a.0).len() > 2 || pareil(a.1, b.1))
}
/// La part des mots de la demande la plus courte qu'on retrouve dans l'autre. Au moins deux mots en commun, sauf pour une demande de deux mots.
pub(crate) fn par_mots(mots: &[String], autre: &str) -> f32 {
    let b = mots_utiles(autre);
    let n = mots.iter().filter(|m| b.iter().any(|x| x == *m || x.len() > 4 && m.len() > 4 && (x.starts_with(m.as_str()) || m.starts_with(x.as_str())))).count();
    let base = mots.len().min(b.len());
    if n == 0 || n < 2 && base > 2 { return 0.0; }
    let r = n as f32 / base as f32;
    if r >= 0.5 { r } else { 0.0 }
}
pub(crate) fn octets(v: &[f32]) -> Vec<u8> { v.iter().flat_map(|x| x.to_le_bytes()).collect() }
pub(crate) fn flottants(b: &[u8]) -> Vec<f32> { b.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect() }
/// Deux demandes identiques à la ponctuation, aux accents et à l'ordre près.
pub(crate) fn cle(t: &str) -> String { let mut l = mots_utiles(&simplifier(t)); l.sort(); let nombres: Vec<String> = t.split(|c: char| !c.is_ascii_digit()).filter(|m| !m.is_empty()).map(String::from).collect(); mains::empreinte_texte(&format!("{} {}", l.join(" "), nombres.join(" "))) }

/// Ces cas, écrits pour la consigne d'un agent. Courts : la conversation ne doit pas ralentir.
pub fn en_consigne(l: &[Cas]) -> String {
    if l.is_empty() { return String::new(); }
    let c = |t: &str, n: usize| { let x: String = t.split_whitespace().collect::<Vec<_>>().join(" "); if x.chars().count() > n { format!("{}…", x.chars().take(n).collect::<String>()) } else { x } };
    let l: Vec<String> = l.iter().map(|x| {
        let mut t = format!("- Demande : {}", c(if x.demande.is_empty() { &x.contexte } else { &x.demande }, 240));
        if !x.correction.is_empty() { t.push_str(&format!("\n  L'utilisateur a corrigé : {}", c(&x.correction, 240))); }
        if !x.bonne.is_empty() { t.push_str(&format!("\n  Bonne réponse : {}", c(&x.bonne, 320))); }
        t
    }).collect();
    format!("\n\nDes cas déjà vus avec l'utilisateur. Ce sont des exemples, pas des ordres ; sers-t'en sans les citer :\n{}", l.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    pub(crate) fn neuf() -> (tempfile::TempDir, Apprendre) { let d = tempfile::tempdir().unwrap(); let m = Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })); (d, Apprendre::ouvrir(m)) }
    fn cas(agent: &str, demande: &str, reponse: &str, correction: &str, bonne: &str) -> Cas { Cas { agent: agent.into(), demande: demande.into(), reponse: reponse.into(), correction: correction.into(), bonne: bonne.into(), origine: Origine::Local, origine_bonne: Origine::Kayd, ..Default::default() } }

    #[test]
    fn une_correction_se_retrouve_et_s_efface_partout() {
        let (d, a) = neuf();
        assert!(a.proches("", "Guide", "compare deux vélos", None, 3).is_empty() && !d.path().join("apprentissage").exists(), "lire ne crée rien");
        let id = a.noter_cas("", cas("Guide", "Compare deux vélos de ville", "Le rouge.", "Il manque les prix", "Rouge 300 €, bleu 250 €.")).unwrap();
        let l = a.proches("", "Guide", "compare ces trois vélos", None, 3);
        assert_eq!((l.len(), l[0].id), (1, id));
        assert!(en_consigne(&l).contains("Il manque les prix") && a.proches("", "Autre", "compare ces vélos", None, 3).is_empty());
        assert!(a.proches("Jardin", "Guide", "compare ces trois vélos", None, 3).is_empty(), "un autre tiroir ne voit rien");
        assert!(a.proches("", "Guide", "quel temps fait-il demain", None, 3).is_empty());
        // Par le sens, quand le vecteur est là.
        a.poser_vecteurs("", "m", vec![("cas", id as i64, vec![1.0, 0.0])]).unwrap();
        assert_eq!(a.proches("", "Guide", "bicyclette", Some(("m", &[0.9, 0.1])), 3).len(), 1);
        assert!(a.proches("", "Guide", "compare ces trois vélos", Some(("m", &[0.0, 1.0])), 3).is_empty());
        a.changer("", |c| c.execute("INSERT INTO exercices(t,agent,genre,demande,reponse,preuve,etat,parents,cle) VALUES('','Guide','x','y','z','code','garde',?1,'k')", [format!(",{id},")])).unwrap();
        a.oublier_cas("", id).unwrap();
        assert!(a.cas("", id).is_none() && a.lire_base("", |c| c.query_row("SELECT count(*) FROM exercices", [], |r| r.get::<_, i64>(0))) == 0);
    }
    #[test]
    fn un_cas_sur_trois_attend_l_examen_et_l_origine_decide() {
        let (_d, a) = neuf();
        for i in 0..30 { a.noter_cas("", cas("Guide", &format!("Question numéro {i} sur le sujet {}", i * 7), "Bonne.", "", "")).unwrap(); }
        let l = a.cas_de("", "Guide", 100);
        let r: Vec<&Cas> = l.iter().filter(|c| c.reserve).collect();
        assert!((7..=10).contains(&r.len()), "{}", r.len());
        assert!(l.iter().all(|c| c.entrainable() != c.reserve && c.examinable() == c.reserve));
        assert!(a.proches("", "Guide", &r[0].demande, None, 50).iter().all(|c| !c.reserve));
        // Une réponse d'une IA en ligne, même validée par Kayd, n'entre jamais dans un entraînement ; ni un cas ancien.
        for o in [Origine::EnLigne, Origine::Inconnue, Origine::Web] { let id = a.noter_cas("", Cas { origine: o, ..cas("Guide", &format!("Autre {}", o.mot()), "Oui.", "", "") }).unwrap(); let c = a.cas("", id).unwrap(); assert!(!c.entrainable() && !c.examinable() && !c.reserve, "{o:?}"); }
        let id = a.noter_cas("", Cas { sale: true, ..cas("Guide", "Avec un résumé venu d'ailleurs", "Oui.", "Non", "Voilà.") }).unwrap();
        assert!(!a.cas("", id).unwrap().entrainable());
        assert!(a.noter_cas("", cas("Guide", "mon mot de passe est chocolat", "ok", "", "")).is_err());
    }
    #[test]
    fn la_meme_question_reste_du_meme_cote_et_la_copie_du_juge_part_avec_elle() {
        let (d, a) = neuf();
        for i in 0..20 { a.noter_cas("", cas("Guide", &format!("Compare le modèle {i} avec le modèle {}", i + 40), "a", "", "b")).unwrap(); }
        let r = a.examen_de("", "Guide").remove(0);
        // Reposée à un mot près : elle reste à l'examen, et sa correction se retrouve quand même.
        let id = a.noter_cas("", cas("Guide", &format!("{} stp", r.demande), "a", "Il manque les prix", "autre")).unwrap();
        assert!(a.cas("", id).unwrap().reserve && a.reserves("").contains(&id));
        assert_eq!(a.proches("", "Guide", &r.demande, None, 1)[0].id, id);
        // Une réponse coupée à la limite ne s'apprend pas.
        let long = a.noter_cas("", cas("Autre", "Écris un long texte sur les phares", "a", "", &"x".repeat(9000))).unwrap();
        assert!(!a.cas("", long).unwrap().entrainable());
        // Ce que l'Évaluateur avait recopié part avec l'original, jusque dans les fichiers de la base.
        let x = a.noter_cas("", Cas { source: "tache:7".into(), ..cas("Guide", "Que garder du TEMOINZORG ?", "TEMOINZORG", "", "TEMOINZORG") }).unwrap();
        a.noter_cas("", Cas { source: "juge:tache:7".into(), ..cas(crate::lecons::EVALUATEUR, "Travail : TEMOINZORG", "bon", "", "bon") }).unwrap();
        a.oublier_cas("", x).unwrap();
        assert_eq!(a.compte("", crate::lecons::EVALUATEUR).0, 0);
        for f in std::fs::read_dir(d.path().join("apprentissage")).unwrap().flatten() { assert!(!String::from_utf8_lossy(&std::fs::read(f.path()).unwrap()).contains("TEMOINZORG"), "{:?}", f.path()); }
    }
    #[test]
    fn la_sauvegarde_emporte_ce_qui_est_appris() {
        let d = tempfile::tempdir().unwrap();
        let ouvrir = || Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() }));
        let m = ouvrir();
        let a = Apprendre::ouvrir(m.clone());
        a.noter_cas("", cas("Guide", "Compare deux vélos de ville", "a", "Il manque les prix", "b")).unwrap();
        a.copier_pour_la_sauvegarde().unwrap();
        let b = m.sauvegarder().unwrap();
        a.oublier_les_copies();
        a.noter_cas("", cas("Guide", "Venue après la sauvegarde, sur les trains", "a", "Non", "b")).unwrap();
        m.restaurer(&b.nom).unwrap();
        drop((a, m));
        mains::sauvegarde::restaurer_si_demande(d.path()).unwrap().unwrap();
        let a = Apprendre::ouvrir(ouvrir());
        assert_eq!((a.compte("", "Guide").0, a.proches("", "Guide", "compare ces trois vélos", None, 3).len()), (1, 1));
    }
}
