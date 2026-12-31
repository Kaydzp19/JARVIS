//! Le cerveau : les notes .md sont la vérité, l'index se refait, les synapses s'apprennent.

pub mod images;
pub mod index;
pub mod note;
pub mod projets;
pub mod recherche;
pub mod synapses;

use crate::ollama::Ollama;
use crate::Panne;
use index::{Bilan, Fiche, Index};
use mains::{Jeton, Mains};
use projets::{projet_de, Portee, Projet};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};
use synapses::Synapses;

pub struct Memoire {
    pub mains: Arc<Mains>,
    index: Mutex<Index>,
    pub synapses: Synapses,
    lues: images::Lues,
    vecteurs: Mutex<Option<Arc<Vec<(i64, i64, Vec<f32>)>>>>,
    dernier: Mutex<Bilan>,
    mots_prives: Mutex<Vec<String>>,
    projets: Mutex<Vec<Projet>>,
    etanches: Mutex<Vec<Projet>>,
    /// L'index d'un projet étanche, à part : l'index général ne contient aucune de ses notes.
    scellees: Mutex<HashMap<String, Arc<Memoire>>>,
    /// Rempli : cette mémoire-ci est celle d'un projet étanche, et ne voit que lui.
    chez: Option<Projet>,
    /// Un projet vient d'être scellé : ses traces sont à effacer d'ici.
    a_purger: std::sync::atomic::AtomicBool,
}

/// Un passage choisi pour répondre.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Source {
    pub numero: usize,
    pub chemin: String,
    pub titre: String,
    pub section: String,
    pub passage: String,
    pub force: f32,
    pub directe: bool,
}

/// Ce que l'interface dessine.
#[derive(Debug, Clone, Serialize)]
pub struct Vue {
    pub coffre: Option<String>,
    pub notes: Vec<Fiche>,
    /// (note, note, force, archivé)
    pub liens: Vec<(i64, i64, f32, bool)>,
    pub attendues: usize,
    /// Notes encore dans iCloud.
    pub dans_icloud: Vec<String>,
    pub conflits: Vec<(String, String)>,
    pub sans_vecteur: i64,
    /// Liens écrits entre deux projets : ignorés.
    pub entre_projets: usize,
    pub projets: Vec<Projet>,
}

const PASSAGES: usize = 6;
pub const CONTEXTE: &str = "JARVIS/Contexte.md";

fn a_des_notes(d: &std::path::Path) -> bool { std::fs::read_dir(d).is_ok_and(|l| l.flatten().any(|e| if e.path().is_dir() { a_des_notes(&e.path()) } else { e.path().extension().is_some_and(|x| x.eq_ignore_ascii_case("md")) })) }
impl Memoire {
    /// S'ouvre toujours : sans disque utilisable, l'index vit en mémoire le temps de la séance.
    pub fn ouvrir(mains: Arc<Mains>) -> Self {
        let r = mains.dossiers().racine.clone();
        let m = Self::a_l_endroit(mains, r, None);
        // Un autre programme de JARVIS (le serveur MCP) connaît aussi les projets étanches : il ne remet pas leurs notes dans l'index général.
        for p in mains::lire_json::<Vec<Projet>>(&m.liste_scellee()).unwrap_or_default() { m.poser_le_sceau(p); }
        m
    }
    fn a_l_endroit(mains: Arc<Mains>, r: std::path::PathBuf, chez: Option<Projet>) -> Self {
        let _ = std::fs::create_dir_all(&r);
        Memoire { chez, scellees: Mutex::default(), a_purger: false.into(),
            index: Mutex::new(Index::ouvrir(&r.join("index.sqlite")).or_else(|_| Index::ouvrir(std::path::Path::new(":memory:"))).expect("SQLite en mémoire")),
            synapses: Synapses::ouvrir(r.join("synapses.json")),
            lues: images::Lues::ouvrir(r.join("images_lues.json")),
            vecteurs: Mutex::default(), dernier: Mutex::default(), mots_prives: Mutex::default(), etanches: Mutex::default(),
            projets: Mutex::new(mains::lire_json(&r.join("projets.json")).unwrap_or_default()), mains,
        }
    }
    /// Les projets déclarés par Kayd (en plus des sous-dossiers de « Projets »).
    pub fn projets(&self) -> Vec<Projet> {
        if let Some(p) = &self.chez { return vec![p.clone()]; }
        let mut l = self.etanches.lock().unwrap_or_else(|p| p.into_inner()).clone();
        let d = self.projets.lock().unwrap_or_else(|p| p.into_inner()).clone();
        l.extend(d.into_iter().filter(|x| !l.iter().any(|e| e.nom == x.nom || e.dossier.eq_ignore_ascii_case(&x.dossier))).collect::<Vec<_>>());
        l
    }
    /// Une partie de JARVIS déclare son projet étanche : rien n'en sort (ni recherche, ni idées, ni profil), et aucune page ne peut l'ouvrir.
    /// Posé par le programme à chaque ouverture ; la copie sur le disque ne peut qu'ajouter un sceau, jamais en retirer un.
    pub fn sceller(&self, p: Projet) {
        // Le dossier a changé : tant que l'ancien contient des notes, il reste fermé, dans son propre tiroir.
        let ancien = self.etanches().into_iter().find(|x| x.nom == p.nom && !x.dossier.eq_ignore_ascii_case(&p.dossier) && !dedans(&x.dossier, &p.dossier) && a_des_notes(&self.mains.coffre().join(&x.dossier)));
        if let Some(v) = self.etanches().into_iter().find(|x| x.nom != p.nom && x.dossier.eq_ignore_ascii_case(&p.dossier)) { self.desceller(&v.nom); }
        if !self.poser_le_sceau(p) { return; }
        if let Some(a) = ancien { self.poser_le_sceau(Projet { nom: format!("{}, ancien dossier « {} »", a.nom, a.dossier.replace('/', " ")), dossier: a.dossier }); }
        self.a_purger.store(true, std::sync::atomic::Ordering::SeqCst);
        let _ = mains::ecrire_json(&self.liste_scellee(), &self.etanches());
    }
    /// Le projet a été effacé : ses notes redeviennent des notes comme les autres.
    pub fn desceller(&self, nom: &str) {
        if !self.etanche(nom) { return; }
        self.etanches.lock().unwrap_or_else(|p| p.into_inner()).retain(|x| x.nom != nom);
        self.scellees.lock().unwrap_or_else(|p| p.into_inner()).remove(nom);
        let _ = mains::ecrire_json(&self.liste_scellee(), &self.etanches());
    }
    fn liste_scellee(&self) -> std::path::PathBuf { self.mains.dossiers().racine.join("etanches").join("liste.json") }
    /// Faux : rien n'a changé.
    fn poser_le_sceau(&self, p: Projet) -> bool {
        if p.nom.is_empty() || p.dossier.trim_matches('/').is_empty() { return false; }
        let mut l = self.etanches.lock().unwrap_or_else(|p| p.into_inner());
        if l.contains(&p) { return false; }
        l.retain(|x| x.nom != p.nom);
        l.push(p.clone());
        drop(l);
        let sienne = Memoire::a_l_endroit(self.mains.clone(), crate::apprendre::racine(&self.mains, &p.nom), Some(p.clone()));
        *sienne.mots_prives.lock().unwrap_or_else(|p| p.into_inner()) = self.mots_prives.lock().unwrap_or_else(|p| p.into_inner()).clone();
        self.scellees.lock().unwrap_or_else(|p| p.into_inner()).insert(p.nom, Arc::new(sienne));
        true
    }
    /// La mémoire d'un projet étanche. Seul ce projet la demande.
    pub fn scellee(&self, nom: &str) -> Option<Arc<Memoire>> { self.scellees.lock().unwrap_or_else(|p| p.into_inner()).get(nom).cloned() }
    pub(crate) fn toutes_scellees(&self) -> Vec<(String, Arc<Memoire>)> { self.scellees.lock().unwrap_or_else(|p| p.into_inner()).iter().map(|(n, m)| (n.clone(), m.clone())).collect() }
    /// Le projet étanche de cette note, s'il y en a un.
    pub fn etanche_de(&self, chemin: &str) -> Option<String> { let c = chemin.replace('\\', "/"); self.etanches().into_iter().find(|p| dedans(&c, &p.dossier)).map(|p| p.nom) }
    /// Cette note est-elle du ressort de cette mémoire ?
    fn est_ici(&self, chemin: &str) -> bool { match &self.chez { Some(p) => dedans(chemin, &p.dossier), None => self.etanche_de(chemin).is_none() } }
    pub fn etanche(&self, projet: &str) -> bool { !projet.is_empty() && self.etanches.lock().unwrap_or_else(|p| p.into_inner()).iter().any(|e| e.nom == projet) }
    pub fn etanches(&self) -> Vec<Projet> { self.etanches.lock().unwrap_or_else(|p| p.into_inner()).clone() }
    pub fn regler_projets(&self, l: Vec<Projet>) -> Result<(), Panne> {
        mains::ecrire_json(&self.mains.dossiers().racine.join("projets.json"), &l).map_err(|e| Panne(e.0))?;
        *self.projets.lock().unwrap_or_else(|p| p.into_inner()) = l;
        self.mains.journal.ecrire(mains::Evenement::Reglage { nom: "projets".into() });
        self.accorder_synapses(&self.index())
    }
    pub fn projet(&self, chemin: &str) -> Option<String> {
        projet_de(chemin, &self.projets())
    }
    /// Le dossier d'un projet dans le coffre : déclaré, ou rangé dans « Projets ».
    pub fn dossier_du_projet(&self, nom: &str) -> Option<String> {
        let d = self.projets();
        d.iter().find(|p| p.nom == nom).map(|p| p.dossier.clone()).or_else(|| {
            let l = self.index().fiches().ok()?;
            let f = l.iter().find(|f| projet_de(&f.chemin, &d).as_deref() == Some(nom))?;
            Some(f.chemin.split('/').take(2).collect::<Vec<_>>().join("/"))
        })
    }
    /// Le titre d'une note d'après son chemin.
    pub fn nom_de(chemin: &str) -> &str {
        let n = chemin.rsplit('/').next().unwrap_or(chemin);
        n.strip_suffix(".md").unwrap_or(n)
    }
    /// Les liens permis : jamais entre deux projets.
    fn liens(&self, i: &Index, fiches: &HashMap<i64, Fiche>) -> Result<Vec<(i64, i64)>, Panne> {
        let d = self.projets();
        let p: HashMap<i64, Option<String>> = fiches.iter().map(|(id, f)| (*id, projet_de(&f.chemin, &d))).collect();
        Ok(i.liens()?.into_iter().filter(|(a, b)| p.contains_key(a) && p.contains_key(b) && projets::reliables(p[a].as_deref(), p[b].as_deref())).collect())
    }
    fn accorder_synapses(&self, i: &Index) -> Result<(), Panne> {
        let f: HashMap<i64, Fiche> = i.fiches()?.into_iter().map(|f| (f.id, f)).collect();
        let l: Vec<_> = self.liens(i, &f)?.iter().map(|(a, b)| (f[a].chemin.clone(), f[b].chemin.clone())).collect();
        self.synapses.accorder(&l);
        Ok(())
    }
    fn index(&self) -> MutexGuard<'_, Index> {
        self.index.lock().unwrap_or_else(|p| p.into_inner())
    }
    pub fn mots_prives(&self, l: Vec<String>) {
        for (_, m) in self.toutes_scellees() { m.mots_prives(l.clone()); }
        *self.mots_prives.lock().unwrap_or_else(|p| p.into_inner()) = l;
    }

    pub fn dernier(&self) -> Bilan {
        self.dernier.lock().unwrap_or_else(|p| p.into_inner()).clone()
    }
    /// Relit les notes changées. Rapide quand rien n'a bougé ; ne demande pas d'IA.
    pub fn actualiser(&self) -> Result<Bilan, Panne> {
        let mots = self.mots_prives.lock().unwrap_or_else(|p| p.into_inner()).clone();
        let mut i = self.index();
        let b = i.actualiser(&self.mains, &mots, &self.lues, &|c| self.est_ici(c))?;
        if b.changees + b.retirees > 0 {
            for (a, n) in &b.renommees { self.synapses.renommer(a, n); }
            self.accorder_synapses(&i)?;
            *self.vecteurs.lock().unwrap_or_else(|p| p.into_inner()) = None;
        }
        *self.dernier.lock().unwrap_or_else(|p| p.into_inner()) = b.clone();
        drop(i);
        if self.a_purger.swap(false, std::sync::atomic::Ordering::SeqCst) { self.purger()?; }
        for (_, m) in self.toutes_scellees() { m.actualiser()?; }
        Ok(b)
    }

    /// Calcule les vecteurs manquants, par paquets, sans bloquer la recherche. Renvoie combien il en reste.
    pub async fn vectoriser(&self, ollama: &Ollama, modele: &str, max: usize, jeton: &Jeton) -> Result<i64, Panne> {
        self.index().modele_vecteurs(modele)?;
        let mut faits = 0;
        while faits < max {
            let l = self.index().sans_vecteur(16)?;
            if l.is_empty() { break; }
            let textes: Vec<String> = l.iter().map(|(_, t, s, x)| recherche::preparer(modele, false, &if s.is_empty() { t.clone() } else { format!("{t} > {s}") }, x)).collect();
            let v = ollama.vecteurs(modele, &textes, jeton).await?;
            let paires: Vec<(i64, Vec<f32>)> = l.iter().map(|x| x.0).zip(v.into_iter().map(recherche::normaliser)).collect();
            self.index().poser_vecteurs(&paires)?;
            faits += paires.len();
            *self.vecteurs.lock().unwrap_or_else(|p| p.into_inner()) = None;
        }
        let mut reste = self.index().reste_sans_vecteur();
        for (_, m) in self.toutes_scellees() { reste += Box::pin(m.vectoriser(ollama, modele, max.saturating_sub(faits), jeton)).await?; }
        Ok(reste)
    }
    fn vecteurs(&self) -> Result<Arc<Vec<(i64, i64, Vec<f32>)>>, Panne> {
        if let Some(v) = &*self.vecteurs.lock().unwrap_or_else(|p| p.into_inner()) { return Ok(v.clone()); }
        let v = Arc::new(self.index().vecteurs()?);
        *self.vecteurs.lock().unwrap_or_else(|p| p.into_inner()) = Some(v.clone());
        Ok(v)
    }

    /// Les passages utiles pour une question, ou rien si les notes n'en parlent pas.
    /// `vecteur` : la question transformée par le modèle `modele` ; absent, la recherche se fait par les mots seulement.
    pub fn chercher(&self, question: &str, vecteur: Option<(&str, Vec<f32>)>, portee: &Portee) -> Result<Vec<Source>, Panne> {
        self.chercher_dans(question, vecteur, portee, &|_| true)
    }
    /// Pareil, seulement parmi les notes acceptées par `garder` : les autres n'influencent même pas le résultat.
    pub fn chercher_dans(&self, question: &str, vecteur: Option<(&str, Vec<f32>)>, portee: &Portee, garder: &dyn Fn(&Fiche) -> bool) -> Result<Vec<Source>, Panne> {
        self.chercher_ainsi(question, vecteur, portee, garder, true)
    }
    /// `par_liens` : faux, la recherche ne suit pas les liens (réglable au Laboratoire).
    pub fn chercher_ainsi(&self, question: &str, vecteur: Option<(&str, Vec<f32>)>, portee: &Portee, garder: &dyn Fn(&Fiche) -> bool, par_liens: bool) -> Result<Vec<Source>, Panne> {
        let declares = self.projets();
        let fiches: HashMap<i64, Fiche> = self.index().fiches()?.into_iter().filter(|f| portee.permet(projet_de(&f.chemin, &declares).as_deref()) && garder(f)).map(|f| (f.id, f)).collect();
        let mots: Vec<_> = self.index().par_mots(question, 60)?.into_iter().filter(|m| fiches.contains_key(&m.1)).take(30).collect();
        let mut sens: Vec<(i64, i64, f32)> = Vec::new();
        let sans_sens = vecteur.is_none();
        if let Some((modele, v)) = vecteur {
            let (bas, haut) = recherche::echelle(modele);
            sens = self.vecteurs()?.iter().filter(|x| fiches.contains_key(&x.1)).map(|(p, n, x)| (*p, *n, ((recherche::ressemblance(&v, x) - bas) / (haut - bas)).clamp(0.0, 1.0))).filter(|x| x.2 > 0.0).collect();
            sens.sort_by(|a, b| b.2.total_cmp(&a.2));
            sens.truncate(30);
        }
        // Force d'un passage : surtout le sens ; les mots départagent, et suffisent quand plusieurs mots rares se retrouvent.
        let utiles = recherche::mots_utiles(question);
        let i = self.index();
        let mut force: HashMap<i64, (i64, f32)> = sens.iter().map(|(p, n, s)| (*p, (*n, *s * 0.85))).collect();
        for (p, n, _) in &mots {
            let (_, section, texte) = i.passage(*p)?;
            let titre = crate::sensible::simplifier(&self.titre_de(&i, *n)?);
            let t = format!("{titre} {}", crate::sensible::simplifier(&format!("{section} {texte}")));
            let contient = |t: &str, m: &str| t.split(|c: char| !c.is_alphanumeric()).any(|x| x.starts_with(m));
            let vus = utiles.iter().filter(|m| contient(&t, m)).count();
            let part = vus as f32 / utiles.len().max(1) as f32;
            let f = if vus >= 2 { part * 0.75 } else if utiles.len() == 1 { 0.6 } else { part * 0.4 };
            // Sans le modèle du sens, un mot de la question dans le titre suffit : l'IA écartera un passage hors sujet.
            let f = if sans_sens && utiles.iter().any(|m| m.len() > 3 && contient(&titre, m)) { f.max(0.35) } else { f };
            force.entry(*p).and_modify(|x| x.1 = (x.1 + f * 0.3).min(1.0).max(f)).or_insert((*n, f));
        }
        let mut passages: Vec<(i64, i64, f32)> = force.into_iter().map(|(p, (n, f))| (p, n, f)).collect();
        passages.sort_by(|a, b| b.2.total_cmp(&a.2).then(a.0.cmp(&b.0)));
        const SEUIL: f32 = 0.30;
        if passages.first().is_none_or(|p| p.2 < SEUIL) { return Ok(Vec::new()); }
        let tete = passages[0].2;
        let mut notes: Vec<(i64, f32)> = Vec::new();
        for (_, n, f) in &passages { if *f >= SEUIL && *f >= tete * 0.5 && !notes.iter().any(|x| x.0 == *n) { notes.push((*n, *f)); } }
        notes.truncate(8);

        let mut voisins: HashMap<i64, Vec<(i64, f32)>> = HashMap::new();
        for (a, b) in if par_liens { self.liens(&i, &fiches)? } else { Vec::new() } {
            let p = self.synapses.poids(&fiches[&a].chemin, &fiches[&b].chemin);
            if p < synapses::ARCHIVE { continue; }
            voisins.entry(a).or_default().push((b, p));
            voisins.entry(b).or_default().push((a, p));
        }
        let actives = recherche::propager(&notes, &voisins);
        // Mémoire de travail : 6 passages au plus ; deux au plus par note, un seul pour une note atteinte par un lien.
        let mut l: Vec<(f32, i64, i64, bool)> = Vec::new();
        for a in &actives {
            let mut siens: Vec<(i64, f32)> = passages.iter().filter(|p| p.1 == a.note).map(|p| (p.0, p.2)).collect();
            if siens.is_empty() {
                if let Some(p) = premier_passage(&i, a.note)? { siens.push((p, 0.0)); }
            }
            for (k, (p, f)) in siens.iter().take(if a.directe { 2 } else { 1 }).enumerate() {
                if k > 0 && *f < tete * 0.6 { break; }
                l.push((if a.directe { *f } else { a.force }, *p, a.note, a.directe));
            }
        }
        l.sort_by(|a, b| b.0.total_cmp(&a.0));
        l.truncate(PASSAGES);
        l.into_iter().enumerate().filter_map(|(k, (f, p, n, directe))| {
            let fiche = fiches.get(&n)?;
            Some(i.passage(p).map(|(_, section, texte)| Source { numero: k + 1, chemin: fiche.chemin.clone(), titre: fiche.titre.clone(), section, passage: texte, force: f, directe }))
        }).collect()
    }
    fn titre_de(&self, i: &Index, n: i64) -> Result<String, Panne> {
        i.base.query_row("SELECT titre FROM note WHERE id = ?1", [n], |r| r.get(0)).map_err(|_| Panne::de("Note introuvable."))
    }

    /// La réponse a cité ces notes : leurs liens se renforcent.
    pub fn utiliser(&self, sources: &[Source]) {
        let mut l: Vec<String> = Vec::new();
        for s in sources { if !l.contains(&s.chemin) { l.push(s.chemin.clone()); } }
        self.renforcer(&l);
    }
    /// Les liens entre ces notes ont servi.
    pub fn renforcer(&self, chemins: &[String]) {
        if chemins.len() > 1 { self.synapses.renforcer(chemins); }
    }

    /// Le contexte écrit dans « JARVIS/Contexte.md » : ce que JARVIS doit toujours savoir. La version de Kayd prime.
    pub fn contexte(&self) -> String {
        let t = self.mains.note_lire(CONTEXTE).unwrap_or_default();
        note::sans_entete(&t).1.trim().chars().take(4000).collect()
    }

    /// Un nom de fichier pas encore pris, dans ce dossier (vide : la racine).
    pub fn chemin_libre(&self, dossier: &str, titre: &str) -> String {
        let titre = Some(propre(titre, 80)).filter(|t| !t.is_empty()).unwrap_or("Sans titre".into());
        let d = if dossier.is_empty() { String::new() } else { format!("{dossier}/") };
        (1..1000).map(|n| if n == 1 { format!("{d}{titre}.md") } else { format!("{d}{titre} - {n}.md") })
            .find(|c| !self.mains.note_existe(c)).unwrap_or_else(|| format!("{d}{titre} - {}.md", chrono::Local::now().timestamp_millis()))
    }

    /// Range une nouvelle note de Kayd sous un nom libre. Rien n'est écrasé.
    pub fn nouvelle(&self, titre: &str, branche: &str, texte: &str, auteur: mains::Origine) -> (String, mains::Resultat) {
        // « Projets/Jardin » reste un dossier dans un dossier : nettoyé morceau par morceau, sinon la note sortirait du projet.
        let voulue = branche.split('/').map(|m| propre(m, 80)).filter(|m| !m.is_empty()).take(6).collect::<Vec<_>>().join("/");
        let dossier: String = if voulue.is_empty() || voulue == "Libre" {
            // Dans un vrai coffre, les notes rapides ne s'éparpillent pas à la racine.
            if self.mains.coffre_choisi() { "JARVIS/Notes rapides".into() } else { String::new() }
        } else {
            // « sport » va dans le dossier « Sport » s'il existe déjà.
            let c = note::cle(&voulue);
            let connue = self.index().fiches().unwrap_or_default().into_iter().map(|f| f.branche).find(|b| note::cle(b) == c);
            connue.unwrap_or(voulue)
        };
        let chemin = self.chemin_libre(&dossier, titre);
        let r = self.mains.note_ecrire(&chemin, texte, None, auteur, "");
        (chemin, r)
    }

    pub fn reste_a_vectoriser(&self) -> bool {
        self.index().reste_sans_vecteur() > 0 || self.toutes_scellees().iter().any(|(_, m)| m.reste_a_vectoriser())
    }
    pub fn fiches(&self) -> Result<Vec<Fiche>, Panne> {
        self.index().fiches()
    }
    /// L'empreinte du contenu indexé d'une note.
    pub fn empreinte(&self, id: i64) -> Option<String> {
        self.index().base.query_row("SELECT empreinte FROM note WHERE id = ?1", [id], |r| r.get(0)).ok()
    }
    /// Le « centre » de chaque note : la moyenne de ses passages.
    pub fn centres(&self) -> Result<HashMap<i64, Vec<f32>>, Panne> {
        let mut c: HashMap<i64, Vec<f32>> = HashMap::new();
        for (_, n, v) in self.vecteurs()?.iter() {
            let x = c.entry(*n).or_insert_with(|| vec![0.0; v.len()]);
            if x.len() == v.len() { for (a, b) in x.iter_mut().zip(v) { *a += b; } }
        }
        Ok(c.into_iter().map(|(n, v)| (n, recherche::normaliser(v))).collect())
    }
    /// L'importance de chaque note, de 0 à 1, calculée par du code : ses liens et leur force, sa longueur, sa fraîcheur.
    /// Une note écrite par JARVIS compte moitié moins qu'une note de Kayd.
    pub fn importance(&self) -> Result<HashMap<i64, f32>, Panne> {
        let fiches: HashMap<i64, Fiche> = self.fiches()?.into_iter().map(|f| (f.id, f)).collect();
        let mut force: HashMap<i64, f32> = HashMap::new();
        for (a, b) in self.relies()? {
            let (Some(x), Some(y)) = (fiches.get(&a), fiches.get(&b)) else { continue };
            let p = self.synapses.poids(&x.chemin, &y.chemin);
            for n in [a, b] { *force.entry(n).or_default() += p; }
        }
        let t = chrono::Local::now().timestamp_millis();
        Ok(fiches.values().map(|f| (f.id, recherche::importance(force.get(&f.id).copied().unwrap_or(0.0), f.mots, (t - f.modifie).max(0) / 86_400_000, f.chemin.starts_with("JARVIS/")))).collect())
    }
    pub fn relies(&self) -> Result<std::collections::HashSet<(i64, i64)>, Panne> {
        Ok(self.index().liens()?.into_iter().collect())
    }
    pub fn vide(&self) -> bool {
        self.index().base.query_row("SELECT count(*) FROM note", [], |r| r.get::<_, i64>(0)).unwrap_or(0) == 0
    }
    pub fn vue(&self) -> Result<Vue, Panne> {
        let i = self.index();
        let notes = i.fiches()?;
        let par: HashMap<i64, Fiche> = notes.iter().map(|f| (f.id, f.clone())).collect();
        let ecrits = i.liens()?.len();
        let permis = self.liens(&i, &par)?;
        let entre_projets = ecrits - permis.len();
        let liens = permis.into_iter().map(|(a, b)| { let p = self.synapses.poids(&par[&a].chemin, &par[&b].chemin); (a, b, p, p < synapses::ARCHIVE) }).collect();
        let d = self.dernier.lock().unwrap_or_else(|p| p.into_inner()).clone();
        let coffre = self.mains.coffre_choisi().then(|| self.mains.coffre().file_name().unwrap_or_default().to_string_lossy().into_owned());
        Ok(Vue { coffre, liens, attendues: d.attendues, dans_icloud: d.dans_icloud, conflits: d.conflits, sans_vecteur: i.reste_sans_vecteur(), entre_projets, projets: self.projets(), notes })
    }
    /// Recherche instantanée de Kayd (barre de recherche), sans IA : les notes, les plus proches d'abord.
    pub fn trouver(&self, mots: &str) -> Result<Vec<i64>, Panne> {
        let mut l: Vec<i64> = Vec::new();
        for (_, n, _) in self.index().par_mots(mots, 200)? { if !l.contains(&n) { l.push(n); } }
        Ok(l)
    }
}

fn premier_passage(i: &Index, note: i64) -> Result<Option<i64>, Panne> {
    use rusqlite::OptionalExtension;
    i.base.query_row("SELECT id FROM passage WHERE note = ?1 ORDER BY id LIMIT 1", [note], |r| r.get(0)).optional().map_err(|_| Panne::de("Index illisible."))
}

/// Les dossiers étanches, en chemins complets : ni l'index des disques ni une IA n'y entrent.
pub fn dossiers_scelles(m: &Mains) -> Vec<std::path::PathBuf> {
    mains::lire_json::<Vec<Projet>>(&m.dossiers().racine.join("etanches").join("liste.json")).unwrap_or_default().into_iter().map(|p| m.coffre().join(p.dossier.trim_matches('/'))).collect()
}
/// Ce chemin mène-t-il dans un dossier étanche ? Écrit autrement (« .. », lien, majuscules), c'est le vrai chemin qui compte.
pub fn chemin_scelle(m: &Mains, chemin: &str) -> bool {
    let plat = |p: &std::path::Path| { let p = std::fs::canonicalize(p).unwrap_or_else(|_| p.parent().and_then(|d| std::fs::canonicalize(d).ok()).map_or(p.to_path_buf(), |d| d.join(p.file_name().unwrap_or_default()))); p.to_string_lossy().replace('\\', "/").to_lowercase() };
    let c = plat(std::path::Path::new(chemin.trim().trim_matches('"')));
    dossiers_scelles(m).iter().any(|d| { let d = plat(d); c == d || c.starts_with(&format!("{}/", d.trim_end_matches('/'))) })
}
/// Cette note est-elle dans ce dossier ? Sans tenir compte des majuscules, comme Windows.
fn dedans(chemin: &str, dossier: &str) -> bool { chemin.to_lowercase().starts_with(&format!("{}/", dossier.trim_matches('/').to_lowercase())) }

/// Un texte qui peut devenir un nom de fichier ou de dossier.
fn propre(t: &str, max: usize) -> String {
    let t: String = t.chars().map(|c| if c.is_control() || "/\\:*?\"<>|[]#^".contains(c) { ' ' } else { c }).collect();
    t.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(max).collect::<String>().trim_matches(['.', ' ']).to_string()
}
