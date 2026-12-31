//! Le lien entre l'apprentissage et le travail : ce qu'on joint à une demande, ce que devient une correction, et la relecture des vrais travaux.

use super::cas::{self, Cas};
use super::niveaux::Confiance;
use super::{dans, Origine};
use crate::lecons::{CONVERSATION, EVALUATEUR, REVEUR};
use crate::memoire::recherche;
use crate::{Coeur, Panne, ARRETE};
use mains::Jeton;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::VecDeque;
use std::sync::Mutex;
use std::time::Duration;

/// Ce qu'on attend au plus d'un modèle de vecteurs avant de chercher par les mots : la réponse passe d'abord.
const PATIENCE: Duration = Duration::from_millis(150);
const JOINTS: usize = 2;

/// D'où viennent les dernières réponses. En mémoire seulement : après un redémarrage, l'origine est « inconnue », donc jamais entraînée.
#[derive(Default)]
pub struct Vues(Mutex<VecDeque<Vue>>);
#[derive(Clone, Debug, PartialEq)]
/// `sale` : la réponse a pu voir un texte venu d'ailleurs. `demande_sale` : la demande elle-même en contient un, ou ne se comprend pas sans lui.
pub struct Vue { pub cle: String, pub origine: Origine, pub sale: bool, pub demande_sale: bool, pub contexte: String }
impl Vues {
    pub fn noter(&self, espace: &str, reponse: &str, origine: Origine, (sale, demande_sale): (bool, bool), contexte: String) {
        let mut l = self.0.lock().unwrap_or_else(|p| p.into_inner());
        l.push_back(Vue { cle: Self::cle(espace, reponse), origine, sale, demande_sale, contexte });
        while l.len() > 200 { l.pop_front(); }
    }
    pub fn trouver(&self, espace: &str, reponse: &str) -> Option<Vue> { let c = Self::cle(espace, reponse); self.0.lock().unwrap_or_else(|p| p.into_inner()).iter().rev().find(|v| v.cle == c).cloned() }
    fn cle(espace: &str, reponse: &str) -> String { mains::empreinte_texte(&format!("{espace}\n{}", reponse.split_whitespace().collect::<Vec<_>>().join(" "))) }
}
/// Les derniers vecteurs de demandes : la recherche dans les notes en a déjà calculé un, il ressert.
#[derive(Default)]
pub struct Vecteurs(Mutex<VecDeque<(String, String, Vec<f32>)>>);
impl Vecteurs {
    pub fn garder(&self, modele: &str, q: &str, v: &[f32]) { let mut l = self.0.lock().unwrap_or_else(|p| p.into_inner()); l.push_back((modele.into(), q.into(), v.to_vec())); while l.len() > 12 { l.pop_front(); } }
    pub fn lire(&self, modele: &str, q: &str) -> Option<Vec<f32>> { self.0.lock().unwrap_or_else(|p| p.into_inner()).iter().find(|x| x.0 == modele && x.1 == q).map(|x| x.2.clone()) }
}

/// Une correction de Kayd, venue de n'importe quelle page.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Correction {
    /// Le projet, ou vide.
    pub espace: String,
    pub agent: String,
    /// « tache:12 », « idee:3 »… Vide : une réponse de la conversation.
    pub source: String,
    pub genre: String,
    pub demande: String,
    pub contexte: String,
    pub reponse: String,
    /// Ce qui n'allait pas.
    pub correction: String,
    /// La bonne réponse, si Kayd l'a écrite.
    pub bonne: String,
    /// Rempli par le programme, jamais par la page.
    #[serde(skip)]
    pub origine: Origine,
    #[serde(skip)]
    pub sale: bool,
    #[serde(skip)]
    pub image: String,
}

impl Coeur {
    /// Le métier d'un agent, comme il le lit : sa fiche, ou la consigne de JARVIS pour la conversation.
    pub(crate) fn metier(&self, agent: &str) -> String {
        match agent {
            CONVERSATION => crate::conversation::consigne_locale("", ""),
            REVEUR => "Tu proposes une idée neuve, utile et réalisable à partir de ces notes, en deux phrases.".into(),
            _ => match self.entreprise.agent(agent) { Some(a) => format!("Tu es « {} ». Ton métier : {}{}", a.nom, a.role, a.en_consigne()), None => format!("Tu es « {agent} », un agent de JARVIS. Réponds en français simple, sans rien inventer.") },
        }
    }
    /// Apprend-il quelque chose ? La brique, et l'interrupteur du Laboratoire.
    pub(crate) fn apprend(&self) -> bool { self.briques.active(crate::briques::APPRIS) && self.actif(crate::labo::LECONS) }

    /// Ce qu'on ajoute à la consigne d'un agent pour cette demande : ses leçons, puis les cas passés qui y ressemblent.
    /// Ne ralentit pas : le code d'abord ; le sens seulement si le vecteur arrive vite, et jamais pour un agent sans cas.
    pub(crate) async fn acquis(&self, espace: &str, agent: &str, question: &str, jeton: &Jeton) -> String {
        if !self.apprend() { return String::new(); }
        let mut c = crate::lecons::consigne(&self.mains, espace, agent);
        let espaces: Vec<&str> = if espace.is_empty() { vec![""] } else { vec![espace, ""] };
        let utiles: Vec<&str> = espaces.into_iter().filter(|e| self.apprendre.compte(e, agent).0 > 0).collect();
        if utiles.is_empty() || question.trim().is_empty() { return c; }
        let q: String = question.chars().take(1500).collect();
        let v = tokio::time::timeout(PATIENCE, self.vecteur_vite(&q, jeton)).await.ok().flatten();
        let mut l: Vec<Cas> = Vec::new();
        for e in utiles { if l.len() < JOINTS { l.extend(self.apprendre.proches(e, agent, &q, v.as_ref().map(|(m, v)| (m.as_str(), v.as_slice())), JOINTS - l.len())); } }
        c.push_str(&cas::en_consigne(&l));
        c
    }
    async fn vecteur_vite(&self, q: &str, jeton: &Jeton) -> Option<(String, Vec<f32>)> {
        if !self.actif(crate::labo::SENS) { return None; }
        let m = self.modele_recherche().await?;
        if let Some(v) = self.vecteurs.lire(&m, q) { return Some((m, v)); }
        // Un modèle pas encore chargé prendrait des secondes : cette fois, les mots suffisent.
        self.ollama.charge(&m).await?;
        let v = self.ollama.vecteurs(&m, &[recherche::preparer(&m, true, "", q)], jeton).await.ok()?;
        let v = recherche::normaliser(v.into_iter().next()?);
        self.vecteurs.garder(&m, q, &v);
        Some((m, v))
    }

    /// « Corriger », sous n'importe quel travail. Sert dès la prochaine demande semblable. Rend le numéro du cas.
    pub fn corriger(&self, c: Correction) -> Result<u64, Panne> {
        if c.correction.trim().chars().count() < 3 && c.bonne.trim().is_empty() { return Err(Panne::de("Écris ce qui n'allait pas, ou la bonne réponse.")); }
        // Une fiche se corrige dans son tiroir : c'est le programme qui sait lequel, pas la page.
        let c = match c.source.strip_prefix("fiche:").and_then(|id| crate::analyse::lire(self, id)) { Some(f) => Correction { espace: f.espace, ..c }, None => c };
        let agent = if c.agent.trim().is_empty() { CONVERSATION.to_string() } else { c.agent.clone() };
        // D'où venait la réponse corrigée : ce que le programme a vu, jamais ce que la page dit.
        let vue = self.vues.trouver(&c.espace, &c.reponse);
        let (origine, sale, contexte) = match (&vue, c.origine) { (Some(v), Origine::Inconnue) => (v.origine, if c.bonne.trim().is_empty() { v.sale } else { v.demande_sale } || c.sale, if c.contexte.is_empty() { v.contexte.clone() } else { c.contexte.clone() }), (_, o) => (o, c.sale, c.contexte.clone()) };
        // Kayd a écrit la bonne réponse : celle qu'il corrige n'est pas apprise, seule sa demande compte. Sauf s'il recolle une réponse venue d'une IA en ligne.
        let origine_bonne = self.vues.trouver(&c.espace, &c.bonne).map_or(Origine::Kayd, |v| if v.origine.entrainable() { Origine::Kayd } else { v.origine });
        // Une demande dont on ne sait rien (avant un redémarrage) : elle sert de leçon, jamais d'entraînement.
        let sale = sale || origine == Origine::Inconnue || origine == Origine::EnLigne && !contexte.is_empty();
        let correction = if c.correction.trim().is_empty() { "Ce n'était pas la bonne réponse.".into() } else { c.correction.clone() };
        let genre = if c.genre.is_empty() { super::genre(&c.demande, false).into() } else { c.genre.clone() };
        let id = self.apprendre.noter_cas(&c.espace, Cas { agent, genre, demande: c.demande, contexte, reponse: c.reponse, correction: correction.clone(), bonne: c.bonne, origine, origine_bonne, sale, image: c.image, source: c.source.clone(), ..Default::default() })?;
        self.juger_le_juge(&c.espace, &c.source, false, &correction);
        let _ = self.apprendre.verdict(&c.espace, &c.source, false, &correction)?;
        self.mains.journal.ecrire(mains::Evenement::Note { quoi: "Correction notée".into() });
        self.oublier_reponses();
        Ok(id)
    }
    /// Kayd a dit oui à un vrai travail : il devient un bon exemple.
    pub fn approuver(&self, espace: &str, source: &str) -> Result<Option<Confiance>, Panne> {
        let Some(t) = self.apprendre.travail_de(espace, source) else { return Ok(None) };
        if self.briques.active(crate::briques::APPRIS) {
            let _ = self.apprendre.noter_cas(espace, Cas { agent: t.agent, genre: t.genre, demande: t.demande, reponse: t.reponse, origine: t.origine, sale: t.sale, source: source.into(), ..Default::default() });
            self.juger_le_juge(espace, source, true, "");
        }
        self.apprendre.verdict(espace, source, true, "")
    }
    /// L'Évaluateur n'apprend que des verdicts de Kayd : ce qu'il aurait dû dire de ce travail.
    fn juger_le_juge(&self, espace: &str, source: &str, bon: bool, raison: &str) {
        let Some(t) = self.apprendre.travail_de(espace, source).filter(|_| self.briques.active(crate::briques::APPRIS)) else { return };
        if t.agent == EVALUATEUR { return; }
        let dit = t.note.map_or(String::new(), |n| format!("{} : {n}/10. {}", if n >= 6 { "bon" } else { "mauvais" }, t.raison));
        let accord = t.note.is_some_and(|n| (n >= 6) == bon);
        let _ = self.apprendre.noter_cas(espace, Cas { agent: EVALUATEUR.into(), genre: "juger".into(), demande: format!("{}\n\nDemande : {}\nRéponse : {}", RELIRE, t.demande.chars().take(2000).collect::<String>(), t.reponse.chars().take(4000).collect::<String>()), reponse: dit,
            correction: if accord || t.note.is_none() { String::new() } else { format!("L'utilisateur a jugé ce travail {}. {raison}", if bon { "bon" } else { "mauvais" }) },
            bonne: if bon { "bon".into() } else { format!("mauvais : {raison}") }, origine: Origine::Local, origine_bonne: Origine::Kayd, sale: t.sale || !t.origine.entrainable(), lu: accord || t.note.is_none(), source: format!("juge:{source}"), ..Default::default() });
    }

    /// Une question à l'Évaluateur, avec son propre modèle et ses propres leçons.
    pub(crate) async fn juger(&self, consigne: &str, texte: &str, forme: &Value, jeton: &Jeton) -> Result<Value, Panne> {
        let regles = if self.apprend() { crate::lecons::consigne(&self.mains, &super::espace_courant(), EVALUATEUR) } else { String::new() };
        self.interroger_brut(self.modele_juge().await?, EVALUATEUR, &format!("{consigne}{regles}"), texte, forme, 0.0, jeton).await
    }
    /// Les espaces montrés dans « Ce que j'ai appris » : jamais un projet étanche, qui a sa propre page.
    pub fn espaces_visibles(&self) -> Vec<String> { self.apprendre.espaces().into_iter().filter(|e| !self.memoire.etanche(e)).collect() }
    /// Kayd efface un souvenir : le cas, ses exercices, et la leçon qui ne venait que de lui. Le prochain entraînement ne le verra pas.
    pub fn souvenir_oublier(&self, espace: &str, id: u64) -> Result<(), Panne> {
        let x = self.apprendre.oublier_cas(espace, id)?;
        for l in crate::lecons::oublier_cas(&self.mains, espace, id)? { self.entreprise.oublier_regle(&l); }
        // La correction écrite sous la tâche.
        if let Some(t) = x.source.strip_prefix("tache:").and_then(|i| i.parse().ok()) { if self.entreprise.tache_changer(t, |t| { t.correction.clear(); Ok(()) }).is_ok() { self.entreprise.sans_trace(); } }
        self.oublier_reponses();
        self.mains.journal.ecrire(mains::Evenement::Note { quoi: "Souvenir effacé".into() });
        Ok(())
    }
    /// Kayd efface une règle : du carnet, et de la fiche de poste où elle était passée.
    pub fn lecon_oublier(&self, espace: &str, id: u64) -> Result<(), Panne> {
        if let Some(l) = crate::lecons::oublier(&self.mains, espace, id)? { self.entreprise.oublier_regle(&l); }
        self.oublier_reponses();
        Ok(())
    }
    /// La sauvegarde entière, avec ce que JARVIS a appris.
    pub fn sauvegarder(&self) -> Result<mains::sauvegarde::Bilan, Panne> {
        let r = self.apprendre.copier_pour_la_sauvegarde().and_then(|_| self.mains.sauvegarder().map_err(|r| Panne(r.0)));
        self.apprendre.oublier_les_copies();
        r
    }
    /// Tout ce que l'Évaluateur fait quand le PC est libre. Chaque espace est traité à part. Rend (travaux relus, leçons changées).
    pub async fn apprendre_au_calme(&self, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<(usize, usize), Panne> {
        if !self.briques.active(crate::briques::APPRIS) { return Ok((0, 0)); }
        let (mut relus, mut changees) = (0, 0);
        for e in self.apprendre.espaces() {
            relus += self.relire_travaux(&e, 40, jeton, continuer, suivi).await?;
            changees += self.evaluer(&e, jeton, continuer, suivi).await?;
            self.vectoriser_acquis(&e, jeton, continuer).await?;
        }
        for a in self.entreprise.agents() { if !continuer() { break; } let e = a.projet.clone(); let _ = dans(&e, self.proposer_evolution(&a.nom, jeton)).await; }
        Ok((relus, changees))
    }
    /// L'Évaluateur relit les vrais travaux qui l'attendent. Rend le nombre de travaux relus.
    pub async fn relire_travaux(&self, espace: &str, max: usize, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<usize, Panne> {
        let l = self.apprendre.a_noter(espace, max);
        let forme = json!({ "type": "object", "required": ["defaut", "note"], "properties": { "defaut": { "type": "string", "maxLength": 300 }, "note": { "type": "integer", "minimum": 0, "maximum": 10 } } });
        let mut faits = 0;
        for (n, t) in l.iter().enumerate() {
            if !continuer() { return Err(Panne::de(crate::nuit::INTERROMPU)); }
            suivi("Relecture des travaux", n, l.len());
            let v = match dans(espace, self.juger(&format!("{RELIRE} Le métier de l'agent :\n{}", self.metier(&t.agent)), &format!("Demande : {}\nRéponse : {}", t.demande, t.reponse), &forme, jeton)).await { Ok(v) => v, Err(p) if p.0 == ARRETE => return Err(p), Err(_) => continue };
            let note = v["note"].as_u64().unwrap_or(0).min(10) as u8;
            let kayd_valide = self.entreprise.agent(&t.agent).is_some_and(|a| a.moteur == crate::entreprise::Moteur::Ia);
            let raison = v["defaut"].as_str().unwrap_or("").trim().to_string();
            self.apprendre.noter_travail(espace, t.id, note, note >= 6, &raison, kayd_valide)?;
            self.noter_sur_la_fiche(&t.source, note, &raison);
            faits += 1;
        }
        Ok(faits)
    }
    /// Donne un vecteur aux cas et aux exercices nouveaux : c'est ce qui permet de les retrouver par le sens.
    pub async fn vectoriser_acquis(&self, espace: &str, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync)) -> Result<(), Panne> {
        let Some(m) = self.modele_recherche().await else { return Ok(()) };
        loop {
            let l = self.apprendre.a_vectoriser(espace, &m, 16);
            if l.is_empty() || !continuer() { return Ok(()); }
            let v = self.ollama.vecteurs(&m, &l.iter().map(|x| recherche::preparer(&m, true, "", &x.2)).collect::<Vec<_>>(), jeton).await?;
            self.apprendre.poser_vecteurs(espace, &m, l.into_iter().zip(v).map(|((t, i, _), v)| (t, i, v)).collect())?;
        }
    }
}
/// Ce que dit la consigne de l'Évaluateur devant un vrai travail.
const RELIRE: &str = "Tu relis sévèrement le travail d'un agent. « defaut » : le principal défaut en une phrase (demande mal suivie, fait inventé, réponse incomplète, erreur de calcul), vide s'il n'y en a pas. « note » : de 0 à 10 ; 6 ou plus seulement si le travail est juste et utilisable tel quel.";
