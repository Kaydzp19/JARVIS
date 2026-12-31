//! Le catalogue : chaque capacité de JARVIS est une brique. Toutes sont éteintes au départ ; Kayd allume ce qu'il veut.
//!
//! Une brique éteinte ne lit rien, n'écrit rien, n'appelle personne et ne tourne pas en fond.

use crate::Panne;
use mains::Mains;
use serde::Serialize;
use std::collections::BTreeSet;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const MEMOIRE: &str = "memoire";
pub const NUIT: &str = "nuit";
pub const DOCUMENTS: &str = "documents";
pub const APPRIS: &str = "appris";
pub const ENTRAINEUR: &str = "entraineur";

#[derive(Debug, Clone, Copy, Serialize)]
pub struct Brique {
    pub id: &'static str,
    pub nom: &'static str,
    pub groupe: &'static str,
    pub quoi: &'static str,
    /// Ce qu'elle a écrit dans le dossier de JARVIS : c'est ce que « Effacer ses données » retire. Jamais une note.
    #[serde(skip)]
    pub fichiers: &'static [&'static str],
}
const fn b(id: &'static str, nom: &'static str, groupe: &'static str, quoi: &'static str, fichiers: &'static [&'static str]) -> Brique { Brique { id, nom, groupe, quoi, fichiers } }

/// Plusieurs briques partagent un fichier : (brique, fichier, ce qui est à elle dedans).
const PARTIES: &[(&str, &str, &[&str])] = &[
    ("mails", "modules/monde.json", &["mails_actifs", "identifiant", "mails", "mails_suivi"]),
    ("meteo", "modules/monde.json", &["meteo_active", "ville", "meteo", "meteo_suivi"]),
    ("veille", "modules/monde.json", &["veille_active", "flux", "nouvelles", "veille_suivi"]),
    ("carnet", "modules/vie.json", &["jours"]),
    ("sante", "modules/vie.json", &["seances", "sante"]),
    ("maxxing", "modules/vie.json", &["objectifs", "retours"]),
];
/// Les secrets rangés dans Windows par une brique.
const SECRETS: &[(&str, &[&str])] = &[("mails", &["Mails iCloud"]), ("revisions", &["Pronote", "Agenda Apple"])];

pub const TOUTES: &[Brique] = &[
    b(MEMOIRE, "Mémoire et notes", "Savoir", "Garde tes notes en fichiers Markdown, les relie, et répond en citant celles qu'il a lues.", &["index.sqlite", "index.sqlite-wal", "index.sqlite-shm", "synapses.json", "propositions.json", "images_lues.json"]),
    b("obsidian", "Coffre Obsidian", "Savoir", "Lit et écrit directement dans le dossier de ton coffre Obsidian.", &[]),
    b(DOCUMENTS, "Documents", "Savoir", "Lit tes PDF, photos, diaporamas, classeurs, enregistrements et vidéos : une note au propre et une fiche pour chacun.", &["documents.json", "originaux", "depot_vu.json", "ecriture.json", "analyse", "analyse_notes.json"]),
    b("disques", "Index des disques", "Savoir", "Retient le nom des fichiers de tes disques pour les retrouver tout de suite. Jamais leur contenu.", &["fichiers.db", "fichiers.db-wal", "fichiers.db-shm"]),
    b("imports", "Import de conversations", "Savoir", "Retrouve tes anciens chats Claude, ChatGPT, Gemini et Grok, à partir du fichier que tu télécharges chez eux.", &["a_digerer", "digeres.json", "chats.db", "chats.db-wal", "chats.db-shm", "imports.json"]),
    b(NUIT, "Rangement et idées", "Savoir", "Quand le PC est libre, trie tes notes, les relie, cherche les contradictions et propose une idée.", &["idees.json", "etudes.json", "contradictions.json", "nuits.json", "calme.json"]),
    b("matin", "Résumé à l'allumage", "Savoir", "Quand tu ouvres JARVIS, dit en quelques lignes ce qui compte aujourd'hui, et l'idée trouvée en ton absence.", &[]),
    b(APPRIS, "Ce qu'il apprend", "Savoir", "Retient tes corrections comme des leçons, et tes habitudes comme des gestes à refaire.", &["apprentissage", "lecons.json", "corrections.json", "routines.json"]),
    b(ENTRAINEUR, "Entraînement", "Savoir", "Fabrique des exercices vérifiés pour tes agents quand tu n'es pas là, puis entraîne leurs modèles sur ta carte.", &["entrainement"]),
    b("laboratoire", "Laboratoire", "Savoir", "Mesure ce que chaque mécanisme de la mémoire apporte vraiment, avec et sans.", &["labo.json"]),
    b("pc", "Contrôle du PC", "PC", "Montre l'état du PC, et prend la souris et le clavier quand tu écris « prends la main ».", &[]),
    b("profils", "Profils du PC", "PC", "Force à la main ce que JARVIS fait tout seul : jeu, partage de la carte, ou silence complet.", &[]),
    b("raccourcis", "Raccourcis", "PC", "Pose sur le bureau des raccourcis pour changer de profil, et tes sites et applications favoris.", &[]),
    b("sauvegarde", "Sauvegarde", "PC", "Une fois par semaine, met tout dans un fichier vérifié sur ce PC, et sait le remettre.", &[]),
    b("maj", "Mise à jour", "PC", "Regarde chaque jour s'il y a une nouvelle version. Rien ne s'installe sans ton accord.", &["majs"]),
    b("voix", "Voix", "Parler", "Écoute « Jarvis », répond à voix haute, et écrit ce que tu dictes. Tout se passe sur ton PC.", &["voix", "voix.json"]),
    b("mails", "Mails iCloud", "Monde", "Lit tes mails sans jamais répondre ni supprimer, et te montre ceux qui comptent.", &[]),
    b("meteo", "Météo", "Monde", "Le temps qu'il fait dans la ville que tu choisis.", &[]),
    b("veille", "Veille", "Monde", "Rassemble les nouvelles des sites que tu choisis.", &[]),
    b("x", "Posts X", "Monde", "Lit les posts que tu as enregistrés sur X et les range par thème. Ne publie jamais.", &["modules/x.json", "x-navigateur", "x-medias", "comparaison.json", "analyse-publique.json"]),
    b("youtube", "Vidéos YouTube enregistrées", "Monde", "Lit une playlist à toi et résume ses vidéos d'après leurs sous-titres.", &["youtube.json", "video"]),
    b("suivis", "Suivis", "Vie", "Tes colis, rappels et garanties, avec un avis à la bonne date.", &["suivis.json"]),
    b("carnet", "Carnet de vie", "Vie", "Une ligne par jour : humeur, énergie, ce que tu as fait. Il en tire tes tendances.", &[]),
    b("sante", "Santé et sport", "Vie", "Lit tes exports Apple Santé et tes séances de sport. Rien ne quitte ton PC.", &[]),
    b("maxxing", "Maxxing", "Vie", "Tes objectifs, avec un plan réaliste, des étapes et des compétences.", &[]),
    b("reflexion", "Réflexion", "Vie", "Met au clair une pensée, sans rien y ajouter, et te montre ses points faibles.", &[]),
    b("revisions", "Révisions", "Études", "Range tes cours, prépare tes séances et te fait réviser. Tes cours restent sur ton PC.", &["projets/revisions.json", "pronote", "etanches/revisions"]),
    b("developpeur", "Développeur", "Construire", "Claude écrit pour toi un widget ou un outil, dans une copie à part. Tu l'essaies avant de le garder.", &["developpeur.json", "fabrique", "atelier"]),
    b("hologrammes", "Hologrammes", "Construire", "Dessine un sujet au centre de l'écran : schéma, frise, comparaison, carte d'idées.", &[]),
    b("trading", "Trading en papier", "Construire", "Essaie des règles d'achat et de vente sur le passé, puis en papier. Aucun argent réel.", &["trading"]),
    b("business", "Business", "Construire", "Prépare des équipes d'agents par activité, chacune avec ses notes à elle.", &["business"]),
];
pub fn trouver(id: &str) -> Option<&'static Brique> { TOUTES.iter().find(|b| b.id == id) }

/// A-t-elle quelque chose à effacer ?
pub fn a_des_donnees(racine: &Path, id: &str) -> bool {
    trouver(id).is_some_and(|b| b.fichiers.iter().any(|f| { let p = racine.join(f); p.is_file() || std::fs::read_dir(p).is_ok_and(|mut d| d.next().is_some()) }))
        || PARTIES.iter().filter(|p| p.0 == id).any(|(_, f, cles)| mains::lire_json::<Value>(&racine.join(f)).is_some_and(|v| cles.iter().any(|c| match &v[*c] { Value::Null | Value::Bool(_) => false, Value::String(t) => !t.is_empty(), Value::Array(l) => !l.is_empty(), Value::Object(o) => o.values().any(|x| !x.is_null() && *x != Value::from("") && *x != Value::from(0) && *x != Value::Array(vec![])), _ => true })))
}
fn demande(racine: &Path) -> PathBuf { racine.join("a_effacer.json") }
/// Kayd a dit oui : ce sera fait à la prochaine ouverture, avant que ces fichiers ne servent.
pub fn effacer_demander(m: &Mains, id: &str) -> Result<(), Panne> {
    let b = trouver(id).ok_or(Panne::de("Cette brique n'existe pas."))?;
    for s in SECRETS.iter().filter(|s| s.0 == b.id).flat_map(|s| s.1) { m.secret_oublier(s).map_err(|e| Panne(e.0))?; }
    let f = demande(&m.dossiers().racine);
    let mut l: BTreeSet<String> = mains::lire_json(&f).unwrap_or_default();
    l.insert(b.id.into());
    mains::ecrire_json(&f, &l).map_err(|e| Panne(e.0))
}
/// À l'ouverture. Rend les noms de ce qui a été effacé, et de ce qui a résisté.
pub fn effacer_si_demande(racine: &Path) -> Option<(Vec<&'static str>, Vec<&'static str>)> {
    let f = demande(racine);
    let l: BTreeSet<String> = mains::lire_json(&f)?;
    for x in [f.clone(), f.with_extension("avant")] { let _ = std::fs::remove_file(x); }
    let (mut faites, mut ratees) = (Vec::new(), Vec::new());
    for b in l.iter().filter_map(|i| trouver(i)) {
        let mut ok = true;
        // Chaque fichier de réglages garde sa version d'avant : elle part aussi.
        for p in b.fichiers.iter().map(|x| racine.join(x)).flat_map(|p| [p.with_extension("avant"), p]) {
            // Jamais à travers un lien : seulement le dossier de JARVIS.
            let Ok(m) = std::fs::symlink_metadata(&p) else { continue };
            ok &= if m.is_dir() { std::fs::remove_dir_all(&p) } else { std::fs::remove_file(&p) }.is_ok();
        }
        for (_, x, cles) in PARTIES.iter().filter(|p| p.0 == b.id) {
            let p = racine.join(x);
            if let Some(mut v) = mains::lire_json::<Value>(&p) { if let Some(o) = v.as_object_mut() { for c in *cles { o.remove(*c); } } ok &= mains::ecrire_json(&p, &v).is_ok(); let _ = std::fs::remove_file(p.with_extension("avant")); }
        }
        if ok { faites.push(b.nom) } else { ratees.push(b.nom) }
    }
    Some((faites, ratees))
}

pub struct Briques { fichier: PathBuf, actives: Mutex<BTreeSet<String>> }
impl Briques {
    pub fn ouvrir(m: &Mains) -> Self {
        let fichier = m.dossiers().racine.join("briques.json");
        let mut l: BTreeSet<String> = mains::lire_json(&fichier).unwrap_or_default();
        l.retain(|i| trouver(i).is_some());
        Briques { fichier, actives: Mutex::new(l) }
    }
    pub fn active(&self, id: &str) -> bool { self.actives.lock().unwrap_or_else(|p| p.into_inner()).contains(id) }
    pub fn actives(&self) -> Vec<String> { self.actives.lock().unwrap_or_else(|p| p.into_inner()).iter().cloned().collect() }
    /// Rend vrai si quelque chose a changé.
    pub fn regler(&self, id: &str, oui: bool) -> Result<bool, Panne> {
        let b = trouver(id).ok_or(Panne::de("Cette brique n'existe pas."))?;
        let mut g = self.actives.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        if !(if oui { n.insert(b.id.into()) } else { n.remove(b.id) }) { return Ok(false); }
        mains::ecrire_json(&self.fichier, &n).map_err(|e| Panne(e.0))?;
        *g = n;
        Ok(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn effacer_ne_touche_que_ses_donnees() {
        let d = tempfile::tempdir().unwrap();
        let r = d.path();
        for (f, t) in [("notes/Une.md", "x"), ("lecons.json", "[1]"), ("trading/trading.json", "{}"), ("modules/vie.json", r#"{"jours":{"2026-12-01":{}},"objectifs":[{"id":1}],"reglages":{}}"#)] { let p = r.join(f); std::fs::create_dir_all(p.parent().unwrap()).unwrap(); std::fs::write(p, t).unwrap(); }
        let m = Mains::ouvrir(mains::Dossiers { racine: r.into() });
        assert!(a_des_donnees(r, "appris") && a_des_donnees(r, "carnet") && a_des_donnees(r, "trading") && !a_des_donnees(r, "sante") && !a_des_donnees(r, "voix"));
        for i in ["appris", "carnet", "trading"] { effacer_demander(&m, i).unwrap(); }
        assert!(r.join("lecons.json").exists() && effacer_demander(&m, "tout").is_err());
        assert_eq!(effacer_si_demande(r).unwrap().0.len(), 3);
        let v: Value = mains::lire_json(&r.join("modules/vie.json")).unwrap();
        assert!(v.get("jours").is_none() && v["objectifs"][0]["id"] == 1 && r.join("notes/Une.md").exists() && !r.join("trading").exists() && !r.join("lecons.json").exists());
        assert!(!r.join("modules/vie.avant").exists() && effacer_si_demande(r).is_none(), "une seule fois");
    }
    #[test]
    fn tout_est_eteint_puis_garde() {
        let d = tempfile::tempdir().unwrap();
        let m = Mains::ouvrir(mains::Dossiers { racine: d.path().into() });
        let l = Briques::ouvrir(&m);
        assert!(l.actives().is_empty());
        assert!(l.regler("meteo", true).unwrap() && !l.regler("meteo", true).unwrap() && l.regler("inconnue", true).is_err());
        assert_eq!(Briques::ouvrir(&m).actives(), ["meteo"]);
        l.regler("meteo", false).unwrap();
        assert!(Briques::ouvrir(&m).actives().is_empty());
        let mut ids: Vec<_> = TOUTES.iter().map(|b| b.id).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), TOUTES.len());
        assert!(TOUTES.iter().flat_map(|b| b.fichiers).all(|f| !f.contains("..") && !["notes", "ia.json", "modeles.json", "briques.json"].contains(f)));
    }
}
