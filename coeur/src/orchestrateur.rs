//! L'Orchestrateur : le deuxième patron. Il lit chaque message de Kayd, en un seul appel local, et choisit :
//! répondre lui-même, confier à un ou plusieurs agents, se servir de JARVIS, ou passer un cas difficile à Claude.
//!
//! Il ne donne aucun droit : un agent garde les siens, les 4 verrous restent dans `mains`, et tout ajout ou
//! changement d'agent est une carte « À valider » que seul Kayd accepte.

use crate::conversation::Evenement;
use crate::entreprise::{Agent, Moteur, Reglage};
use crate::ollama::Appel;
use crate::outils::argument;
use crate::sensible::simplifier;
use crate::Coeur;
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub const CONFIER: &str = "confier";
pub const COMMANDE: &str = "commande_jarvis";
pub const ROUTINE: &str = "lancer_routine";
pub const PROPOSER: &str = "proposer_agent";
pub const WEB: &str = "chercher_web";
/// Réponse voulue par Kayd à la place d'un agent.
pub const LUI_MEME: &str = "toi-même";

/// Ce que Kayd règle dans la fiche de l'Orchestrateur. Son modèle est celui de la conversation.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Orchestre {
    /// Ses consignes, avec les mots de Kayd.
    pub consignes: String,
    /// Peut-il appeler Claude tout seul, dans la limite réglée dans « Connexions » ?
    pub renfort: bool,
    pub web: bool,
    pub confier: bool,
    pub commandes: bool,
    pub proposer: bool,
}
impl Default for Orchestre { fn default() -> Self { Orchestre { consignes: String::new(), renfort: true, web: true, confier: true, commandes: true, proposer: true } } }

/// Une correction de Kayd : cette demande-là, c'était pour lui.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Aiguillage { pub phrase: String, pub agent: String, pub quand: DateTime<Local> }

fn outil(nom: &str, aide: &str, proprietes: Value, requis: &[&str]) -> Value { json!({ "type": "function", "function": { "name": nom, "description": aide, "parameters": { "type": "object", "properties": proprietes, "required": requis } } }) }
fn texte(d: &str) -> Value { json!({ "type": "string", "description": d }) }

/// Un ordre clair (« prépare… », « cherche… ») : on ne va pas chercher des notes, qui retireraient ses outils à l'IA.
pub(crate) fn ordre(q: &str) -> bool {
    let t = simplifier(q);
    let t = ["jarvis", "stp", "s'il te plait", "peux-tu", "tu peux", "est-ce que tu peux", "orchestrateur"].iter().fold(t.trim(), |t, p| t.strip_prefix(p).unwrap_or(t).trim_start_matches([',', ' ', ':']));
    let p = t.split(|c: char| !c.is_alphanumeric()).next().unwrap_or("");
    ["prepare", "preparer", "organise", "organiser", "planifie", "planifier", "cherche", "chercher", "trouve", "trouver", "compare", "comparer", "surveille", "surveiller", "fabrique", "fabriquer", "lance", "lancer", "demande", "demander", "confie", "confier", "analyse", "analyser", "mets", "mettre", "programme", "ajoute", "ajouter", "cree", "creer", "fais", "faire", "envoie", "modifie", "change", "allume", "eteins", "ouvre", "embauche", "rappelle", "note", "affiche", "montre", "ameliore", "ameliorer", "corrige", "relance"].contains(&p)
}

/// Ce qu'un appel de l'Orchestrateur a donné.
pub(crate) enum Suite { /** C'est fini : cette phrase est la réponse. */ Fini(String), /** Mal fait : à corriger. */ Refus(String) }

impl Coeur {
    /// Les agents à qui il peut confier du travail. Dans un projet : seulement les siens.
    fn a_disposition(&self, projet: &str) -> Vec<Agent> { self.entreprise.agents().into_iter().filter(|a| !a.pause && a.reglage != Reglage::Jamais && (projet.is_empty() || a.projet == projet)).collect() }
    fn routines_a_la_main(&self) -> Vec<String> { self.automates.liste().into_iter().filter(|a| a.active && !a.nom.trim().is_empty()).map(|a| a.nom).take(20).collect() }

    /// La même phrase, au mot près, que Kayd a déjà corrigée : à qui elle va.
    pub(crate) fn confier_connu(&self, question: &str, projet: &str) -> Option<Appel> {
        let q = simplifier(question.trim());
        let a = self.entreprise.lire(|d| d.aiguillages.iter().find(|a| simplifier(&a.phrase) == q).map(|a| a.agent.clone()))?;
        (self.entreprise.orchestre().confier && self.a_disposition(projet).iter().any(|x| x.nom == a)).then(|| Appel { nom: CONFIER.into(), arguments: json!({ "agent": a, "quoi": question.trim() }) })
    }
    pub(crate) fn outils_orchestre(&self, projet: &str, prive: bool) -> Vec<Value> {
        let o = self.entreprise.orchestre();
        let mut l = Vec::new();
        let agents: Vec<String> = self.a_disposition(projet).into_iter().map(|a| a.nom).collect();
        if o.confier && !agents.is_empty() {
            l.push(outil(CONFIER, "Confie un travail à un agent de l'équipe. Il le fait en arrière-plan. Plusieurs étapes : un appel par étape, dans l'ordre.", json!({ "agent": { "type": "string", "enum": agents }, "quoi": texte("Une phrase complète qui commence par un verbe et reprend tous les détails de la demande"), "apres_la_precedente": { "type": "boolean", "description": "Vrai si cette étape a besoin du résultat de la précédente" } }), &["agent", "quoi"]));
        }
        if o.commandes && projet.is_empty() { l.push(outil(COMMANDE, "Fait faire à JARVIS une de ses commandes, écrite comme l'utilisateur l'écrirait. Exemples : « ouvre Révisions », « ajoute une tâche appeler à 18h », « minuteur 10 min », « crée un projet Vente en ligne », « fais-moi un widget Pas du jour », « ajoute un suivi des dépenses », « fais le point », « texte plus grand ».", json!({ "phrase": texte("La commande, courte") }), &["phrase"])); }
        let r = self.routines_a_la_main();
        if o.commandes && !r.is_empty() && projet.is_empty() { l.push(outil(ROUTINE, "Lance maintenant une routine de l'utilisateur.", json!({ "nom": { "type": "string", "enum": r } }), &["nom"])); }
        if o.proposer && projet.is_empty() { l.push(outil(PROPOSER, "Propose un nouvel agent, ou un changement d'un agent qui existe. L'utilisateur voit une carte et décide. Seulement s'il le demande, ou si un travail revient souvent et que personne ne sait le faire.", json!({ "nom": texte("Le nom de l'agent, un ou deux mots"), "role": texte("Son métier, en une phrase"), "consignes": texte("Comment il doit s'y prendre"), "raison": texte("Pourquoi, en une phrase") }), &["nom", "role", "raison"])); }
        // L'IA du PC a tout l'échange sous les yeux : dès qu'il est privé, elle n'écrit plus rien vers l'extérieur.
        if o.web && !prive && projet.is_empty() && self.web_possible() { l.push(outil_web()); }
        l
    }
    /// La recherche sur le web passe par l'abonnement Claude, dans la limite de Kayd.
    pub(crate) fn web_possible(&self) -> bool { self.reglages().claude_actif && self.en_ligne_permis("claude:haiku", "", false).is_ok() }

    /// Ce qu'il sait de son équipe et des corrections de Kayd. Reste sur le PC.
    pub(crate) fn consigne_orchestre(&self, question: &str, projet: &str) -> String {
        let o = self.entreprise.orchestre();
        let mut c = String::from("\n\nTu es aussi l'Orchestrateur : tu diriges l'équipe d'agents de l'utilisateur. Réponds toi-même à une question, une explication ou un petit texte. Confie à un agent ce qui est son métier, ou un travail long. Ne montre pas de plan : agis. N'invente jamais un agent.");
        let l = self.a_disposition(projet);
        if o.confier && !l.is_empty() { c.push_str("\nTon équipe :"); for a in l.iter().take(30) { c.push_str(&format!("\n- {} : {}", a.nom, a.role.chars().take(200).collect::<String>())); } }
        let corr = self.entreprise.aiguillages_pour(question);
        if !corr.is_empty() { c.push_str("\nL'utilisateur t'a déjà corrigé. Pour une demande du même genre, fais comme ça :"); for a in corr { c.push_str(&format!("\n- « {} » : {}", a.phrase, if a.agent == LUI_MEME { "réponds toi-même".into() } else { format!("confie à {}", a.agent) })); } }
        if !o.consignes.trim().is_empty() { c.push_str(&format!("\nSes consignes pour toi :\n{}", o.consignes)); }
        c
    }

    /// Un appel d'outil de l'Orchestrateur. `None` : ce n'est pas un des siens.
    pub(crate) fn orchestrer(&self, appels: &[Appel], question: &str, su: &str, projet: &str, prive: bool, emettre: &(dyn Fn(Evenement) + Send + Sync)) -> Option<Suite> {
        let premier = appels.iter().find(|a| [CONFIER, COMMANDE, ROUTINE, PROPOSER].contains(&a.nom.as_str()))?;
        let refus = |t: &str| Some(Suite::Refus(t.into()));
        match premier.nom.as_str() {
            CONFIER => {
                let equipe = self.a_disposition(projet);
                let mut l: Vec<(Value, Agent, Option<usize>)> = Vec::new();
                for a in appels.iter().filter(|a| a.nom == CONFIER).take(4) {
                    let (nom, quoi) = (argument(a, "agent"), argument(a, "quoi"));
                    let Some(x) = equipe.iter().find(|x| simplifier(&x.nom) == simplifier(&nom)) else { return refus(&format!("Aucun agent ne s'appelle « {} ». Choisis dans la liste, ou réponds toi-même.", nom.chars().take(40).collect::<String>())) };
                    if quoi.chars().count() < 4 { return refus("Dis ce qu'il faut faire dans « quoi »."); }
                    let args = match &a.arguments { Value::String(t) => serde_json::from_str(t).unwrap_or(Value::Null), v => v.clone() };
                    let attend = (args["apres_la_precedente"] == true && !l.is_empty()).then(|| l.len() - 1);
                    l.push((json!({ "quoi": quoi, "pourquoi": "Tu l'as demandé dans la conversation.", "fin": "Tu as ton résultat." }), x.clone(), attend));
                }
                let dit = |a: &Agent| format!("{}{}", a.nom, if a.reglage == Reglage::Auto { "" } else { " (il attend ton feu vert, juste en dessous)" });
                let noms: Vec<String> = l.iter().map(|x| dit(&x.1)).collect();
                // Il a mis dans l'ordre un détail que Kayd n'a pas écrit : la tâche reste sur le PC.
                let prive = prive || l.iter().any(|x| fuite(x.0["quoi"].as_str().unwrap_or(""), su, question));
                match self.entreprise.confier_plusieurs(question, prive, l) {
                    Ok(ids) => { emettre(Evenement::Taches { ids: ids.clone() }); let chefs: Vec<String> = ids.iter().filter_map(|i| self.entreprise.tache(*i)).filter(|t| !t.enfants.is_empty()).map(|t| t.agent).collect();
                        let chefs = if chefs.is_empty() { String::new() } else { format!(" {} rassemble leur travail.", enchainer(&chefs)) };
                        Some(Suite::Fini(format!("C'est lancé en arrière-plan : je confie ça à {}.{chefs} Je te montre le résultat ici dès que c'est prêt.", enchainer(&noms)))) }
                    Err(p) => Some(Suite::Fini(p.0)),
                }
            }
            COMMANDE => {
                let phrase: String = argument(premier, "phrase").chars().take(200).collect();
                if phrase.trim().chars().count() < 3 || phrase.contains('\n') { return refus("Écris une seule commande courte dans « phrase »."); }
                if !commande_permise(&phrase) { return refus("Cette commande n'est pas pour toi : ouvrir, ajouter, minuteur, rappel, créer un projet, widget, faire le point, taille du texte. Sinon, réponds toi-même."); }
                self.mains.journal.ecrire(mains::Evenement::Note { quoi: "l'Orchestrateur se sert d'une commande de JARVIS".into() });
                emettre(Evenement::Commande { phrase });
                Some(Suite::Fini(String::new()))
            }
            ROUTINE => {
                let nom = argument(premier, "nom");
                let Some(a) = self.automates.liste().into_iter().find(|a| a.active && simplifier(&a.nom) == simplifier(&nom)) else { return refus("Cette routine n'existe pas.") };
                emettre(Evenement::Routine { id: a.id });
                Some(Suite::Fini(format!("Je lance la routine « {} ».", a.nom)))
            }
            _ => match self.entreprise.proposer(&argument(premier, "nom"), &argument(premier, "role"), &argument(premier, "consignes"), &argument(premier, "raison")) {
                Ok((id, nom, neuf)) => { emettre(Evenement::Proposition { id }); Some(Suite::Fini(if neuf { format!("Je te propose un nouvel agent, « {nom} ». Regarde la carte : à toi de décider.") } else { format!("Je te propose de changer « {nom} ». Regarde l'avant et l'après : à toi de décider.") })) }
                Err(p) => Some(Suite::Refus(p.0)),
            },
        }
    }
}
/// Les commandes que l'Orchestrateur peut dire. Le reste (« annule », changer de modèle, parler à l'équipe, supprimer, régler) : Kayd seul.
fn commande_permise(phrase: &str) -> bool {
    const DEBUTS: [&str; 26] = ["ouvre ", "affiche ", "montre ", "va ", "ajoute ", "note ", "rappelle", "rappel ", "minuteur", "chrono", "cree un projet ", "cree un widget ", "fais-moi un widget ", "fais moi un widget ", "fais un widget ", "fais le point", "texte plus ",
        "open ", "show ", "add ", "remind ", "timer", "create a project ", "create project ", "make me a widget ", "text "];
    let p = simplifier(phrase.trim());
    DEBUTS.iter().any(|d| p.starts_with(d))
}
pub(crate) fn outil_web() -> Value { outil(WEB, "Cherche sur le web une information récente ou que tu ne connais pas. Jamais rien de personnel dans la question.", json!({ "question": texte("La question, courte, sans rien de personnel") }), &["question"]) }

fn enchainer(l: &[String]) -> String { match l { [] => String::new(), [a] => a.clone(), [d @ .., f] => format!("{}, puis {f}", d.join(", ")) } }

/// La question écrite par l'IA, pour le web. Si elle reprend un mot qui n'est que dans ce que JARVIS sait de Kayd,
/// ce sont les mots de Kayd qui partent à la place.
pub(crate) fn question_web(voulue: &str, su: &str, kayd: &str) -> String { if fuite(voulue, su, kayd) { kayd.chars().take(400).collect() } else { voulue.chars().take(400).collect() } }
/// Un mot qui n'est que dans ce que JARVIS sait de Kayd, et que Kayd n'a pas écrit dans sa demande.
fn fuite(voulue: &str, su: &str, kayd: &str) -> bool {
    let mots = |t: &str| simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| m.chars().count() >= 4 || m.chars().any(|c| c.is_ascii_digit())).map(String::from).collect::<std::collections::HashSet<_>>();
    let (su, dits) = (mots(su), mots(kayd));
    mots(voulue).iter().any(|m| su.contains(m) && !dits.contains(m))
}

/// Où ranger un nouvel agent : le code propose, Kayd change s'il veut.
pub fn service_pour(nom: &str, role: &str) -> &'static str {
    let t = simplifier(&format!("{nom} {role}"));
    let a = |l: &[&str]| l.iter().any(|m| t.contains(m));
    if a(&["cherch", "recherche", "document", "resume", "note", "veille", "article", "comparer"]) { "Savoir" }
    else if a(&["code", "develop", "script", "technique", "logiciel", "widget"]) { "Technique" }
    else if a(&["vente", "client", "business", "prospect", "publicite", "boutique", "facture"]) { "Business" }
    else if a(&["secretaire", "agenda", "rendez-vous", "mail", "sport", "repas", "famille", "maison", "voyage", "quotidien", "pensee"]) { "Vie" }
    else { "Divers" }
}

impl crate::entreprise::Entreprise {
    pub fn orchestre(&self) -> Orchestre { self.lire(|d| d.orchestre.clone()) }
    pub fn orchestre_regler(&self, o: Orchestre) -> Result<(), crate::Panne> {
        let o = Orchestre { consignes: o.consignes.trim().chars().take(4000).collect(), ..o };
        self.changer(|d| { d.orchestre = o; Ok(()) })?;
        self.mains.journal.ecrire(mains::Evenement::Reglage { nom: "Orchestrateur".into() });
        Ok(())
    }
    /// Les corrections qui ressemblent le plus à cette demande, puis les plus récentes. Six au plus.
    pub(crate) fn aiguillages_pour(&self, question: &str) -> Vec<Aiguillage> {
        let mots = |t: &str| simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| m.chars().count() > 3).map(String::from).collect::<Vec<_>>();
        let q = mots(question);
        let noms: Vec<String> = self.agents().into_iter().map(|a| a.nom).collect();
        let mut l: Vec<(usize, Aiguillage)> = self.lire(|d| d.aiguillages.iter().filter(|a| a.agent == LUI_MEME || noms.contains(&a.agent)).map(|a| (mots(&a.phrase).iter().filter(|m| q.contains(m)).count(), a.clone())).collect());
        l.sort_by(|a, b| b.0.cmp(&a.0).then(b.1.quand.cmp(&a.1.quand)));
        l.into_iter().take(6).map(|x| x.1).collect()
    }
    /// « Ce n'était pas pour lui » : la tâche change de mains, et l'Orchestrateur s'en souvient.
    pub fn aiguiller(&self, id: u64, agent: &str) -> Result<Option<u64>, crate::Panne> {
        let t = self.tache(id).ok_or(crate::Panne::de("Cette tâche n'existe plus."))?;
        let a = if agent == LUI_MEME { None } else { Some(self.agent(agent).ok_or(crate::Panne::de("Agent inconnu."))?) };
        let _ = self.tache_arreter(id);
        self.retenir(&t.ordre, a.as_ref().map_or(LUI_MEME, |a| &a.nom))?;
        match a {
            None => Ok(None),
            Some(a) => { let id = self.confier_plusieurs(&t.ordre, t.prive, vec![(json!({ "quoi": t.quoi, "pourquoi": "Tu l'as choisi toi-même.", "fin": "Tu as ton résultat." }), a, None)])?[0]; self.tache_lancer(id).ok(); Ok(Some(id)) }
        }
    }
    fn retenir(&self, ordre: &str, agent: &str) -> Result<(), crate::Panne> {
        let phrase: String = ordre.trim().chars().take(200).collect();
        self.changer(|d| { d.aiguillages.retain(|x| x.phrase != phrase); d.aiguillages.push(Aiguillage { phrase, agent: agent.into(), quand: Local::now() }); while d.aiguillages.len() > 80 { d.aiguillages.remove(0); } Ok(()) })?;
        self.mains.journal.ecrire(mains::Evenement::Note { quoi: "l'Orchestrateur retient une correction".into() });
        Ok(())
    }
    /// JARVIS avait répondu lui-même, Kayd voulait un agent : son clic vaut l'accord, la tâche part.
    pub fn confier_a(&self, phrase: &str, agent: &str, prive: bool) -> Result<u64, crate::Panne> {
        let quoi: String = phrase.trim().chars().take(4000).collect();
        if quoi.chars().count() < 4 { return Err(crate::Panne::de("Écris ton ordre.")); }
        let a = self.agent(agent).ok_or(crate::Panne::de("Agent inconnu."))?;
        self.retenir(&quoi, &a.nom)?;
        let id = self.confier_plusieurs(&quoi, prive, vec![(json!({ "quoi": quoi, "pourquoi": "Tu l'as choisi toi-même.", "fin": "Tu as ton résultat." }), a, None)])?[0];
        self.tache_lancer(id)?;
        Ok(id)
    }
    pub fn aiguillage_oublier(&self, phrase: &str) -> Result<(), crate::Panne> { self.changer(|d| { d.aiguillages.retain(|a| a.phrase != phrase); Ok(()) }) }
    /// Une carte « À valider » : un nouvel agent, ou le métier et les consignes d'un agent. Jamais ses droits, ses outils ni ses limites.
    pub(crate) fn proposer(&self, nom: &str, role: &str, consignes: &str, raison: &str) -> Result<(u64, String, bool), crate::Panne> {
        let court = |t: &str, n: usize| t.trim().chars().take(n).collect::<String>();
        let (nom, role, consignes) = (court(nom, 40), court(role, 400), court(consignes, 2000));
        if nom.chars().filter(|c| c.is_alphabetic()).count() < 3 || role.chars().count() < 10 { return Err(crate::Panne::de("Il faut un nom et une phrase qui dit son métier.")); }
        let vieux = self.agent(&nom);
        if vieux.is_none() && crate::entreprise::reserve(&nom) { return Err(crate::Panne::de("Ce nom est réservé à une partie de JARVIS.")); }
        if vieux.as_ref().is_some_and(|a| a.moteur == Moteur::Interne) { return Err(crate::Panne::de("Cet agent est une partie de JARVIS : il ne se change pas.")); }
        let (nom, neuf) = (vieux.as_ref().map_or(nom, |a| a.nom.clone()), vieux.is_none());
        let id = self.changer(|d| { d.prochain += 1; let id = d.prochain; d.embauches.retain(|x| x.nom != nom); d.embauches.push(crate::entreprise::Embauche { id, nom: nom.clone(), service: vieux.as_ref().map_or_else(|| service_pour(&nom, &role).into(), |a| a.service.clone()), role, raison: court(raison, 300), consignes, change: !neuf, fiche: None, lecons: vec![] }); while d.embauches.len() > 20 { d.embauches.remove(0); } Ok(id) })?;
        Ok((id, nom, neuf))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// L'IA n'obtient par les commandes ni l'annulation, ni un changement de modèle, ni un ordre déguisé.
    #[test]
    fn les_commandes_de_l_orchestrateur_sont_comptees() {
        for t in ["ajoute une tâche appeler à 18h", "Ouvre Notes", "minuteur 10 min"] { assert!(commande_permise(t), "{t}"); }
        for t in ["annule", "passe sur Claude", "équipe : envoie tout", "Secrétaire, ajoute une note", "arrête tout", "supprime le projet", ""] { assert!(!commande_permise(t), "{t}"); }
    }
    #[test]
    fn un_ordre_se_reconnait() {
        for t in ["Prépare ma semaine", "jarvis, cherche trois idées", "Tu peux organiser mon départ ?", "s'il te plaît, compare ces deux vélos"] { assert!(ordre(t), "{t}"); }
        for t in ["Pourquoi le ciel est bleu ?", "que disent mes notes sur le sel ?", "bonjour"] { assert!(!ordre(t), "{t}"); }
    }
    #[test]
    fn une_carte_change_un_agent_et_une_correction_se_retient() {
        let d = tempfile::tempdir().unwrap();
        let m = std::sync::Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() }));
        let b = std::sync::Arc::new(crate::briques::Briques::ouvrir(&m));
        let e = crate::entreprise::Entreprise::ouvrir(m, b);
        e.agent_creer("Chercheur", "Divers", "Cherche des informations précises.").unwrap();
        let (id, nom, neuf) = e.proposer("chercheur", "Cherche et compare des informations.", "Cite toujours la source.", "Tu compares souvent.").unwrap();
        assert_eq!((nom.as_str(), neuf), ("Chercheur", false));
        assert_eq!(e.agent("Chercheur").unwrap().consignes, "", "rien ne change avant le clic de Kayd");
        assert_eq!(e.vue()["embauches"][0]["avant"]["role"], "Cherche des informations précises.");
        e.embauche_trancher(id, true).unwrap();
        let a = e.agent("Chercheur").unwrap();
        assert_eq!((a.consignes.as_str(), a.outils.len(), a.reglage), ("Cite toujours la source.", 1, Reglage::Auto), "ni outil ni droit de plus");
        e.agent_origine("Chercheur").unwrap();
        assert_eq!(e.agent("Chercheur").unwrap().consignes, "");
        assert!(e.proposer("JARVIS", "Un métier assez long.", "", "x").is_err());
        // Réglé sur « Demander », il attend : on peut encore dire qui aurait dû le faire.
        e.agent_regler(crate::entreprise::Agent { reglage: Reglage::Demander, ..e.agent("Chercheur").unwrap() }).unwrap();
        let id = e.confier_a("trouve trois vélos électriques", "Chercheur", true).unwrap();
        assert!(e.tache(id).unwrap().prive);
        assert_eq!(e.aiguillages_pour("trouve deux vélos")[0].agent, "Chercheur");
        assert_eq!(e.aiguiller(id, LUI_MEME).unwrap(), None);
        assert_eq!(e.aiguillages_pour("trouve deux vélos")[0].agent, LUI_MEME);
    }
    #[test]
    fn rien_de_personnel_ne_part_sur_le_web() {
        assert_eq!(question_web("meilleur vélo pour Kévin à Trifouillis", "Il habite Trifouillis.", "trouve-moi le meilleur vélo"), "trouve-moi le meilleur vélo");
        assert!(fuite("Réserver un train depuis Trifouillis", "Il habite Trifouillis.", "réserve un train") && !fuite("Réserver un train", "Il habite Trifouillis.", "réserve un train"));
        assert_eq!(question_web("meilleur vélo électrique 2026", "Il habite Trifouillis.", "trouve-moi le meilleur vélo"), "meilleur vélo électrique 2026");
    }
}
