//! Trading en PAPIER. Aucune clé, aucun compte, aucun ordre : ce code ne sait que lire des prix publics et compter.

pub mod essai;
pub mod marche;
pub mod mur;
pub mod regle;
pub mod verif;

use chrono::{DateTime, Duration, Local, Utc};
use coeur::{nuit::schema, Coeur, Panne};
use essai::{jouer, partage, Frais, Resultat, CAPITAL};
use mains::Jeton;
use marche::{Cours, PAIRES};
use regle::{Famille, Regle};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use verif::{verifier, Verdict};

const MANIFESTE: &str = include_str!("../manifeste.json");
pub const PAR_NUIT: usize = 5;
pub const JOURS: i64 = 30;
/// Trois ans de prix : de quoi garder près d'un an intouché.
const HISTOIRE: i64 = 3 * 365 * 86400;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Idee {
    pub id: u64, pub regle: Regle, pub phrase: String, pub pourquoi: String, pub par: String, pub quand: DateTime<Local>,
    /// Combien de réglages voisins ont été essayés sur les 70 %.
    pub essais: usize,
    pub reglage: Verdict, pub intouche: Verdict,
    /// Début des 30 jours en papier, si Kayd l'a lancée.
    pub papier: Option<i64>, pub papier_fini: bool, pub retiree: bool,
}
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Donnees { actif: bool, paires: Vec<String>, frais: Frais, prochain: u64, idees: Vec<Idee>, essais: usize, lu: Option<DateTime<Local>>, essai: Option<DateTime<Local>>, nuit: Option<DateTime<Local>>, panne: String }

#[derive(Debug, Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Ordre { Actif { actif: bool }, Paire { paire: String, active: bool }, Frais { frais: Frais }, Papier { id: u64 }, Retirer { id: u64 } }

pub struct Trading { coeur: Arc<Coeur>, dossier: PathBuf, donnees: Mutex<Donnees>, cours: Mutex<Arc<Vec<Cours>>>, un: tokio::sync::Mutex<()> }

impl Trading {
    pub fn ouvrir(coeur: Arc<Coeur>) -> Self {
        let dossier = coeur.mains.dossiers().racine.join("trading");
        Trading { donnees: Mutex::new(mains::lire_json(&dossier.join("trading.json")).unwrap_or_default()), dossier, coeur, cours: Default::default(), un: Default::default() }
    }
    pub fn manifeste() -> Value { serde_json::from_str(MANIFESTE).unwrap_or_default() }
    fn lire<T>(&self, f: impl FnOnce(&Donnees) -> T) -> T { f(&self.donnees.lock().unwrap_or_else(|p| p.into_inner())) }
    fn changer<T>(&self, f: impl FnOnce(&mut Donnees) -> Result<T, Panne>) -> Result<T, Panne> {
        let mut g = self.donnees.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        let r = f(&mut n)?;
        std::fs::create_dir_all(&self.dossier).map_err(|e| Panne::de(e.to_string()))?;
        mains::ecrire_json(&self.dossier.join("trading.json"), &n).map_err(|e| Panne(e.0))?;
        *g = n;
        Ok(r)
    }
    pub fn actif(&self) -> bool { self.lire(|d| d.actif) }

    pub fn ordre(&self, o: Ordre) -> Result<(), Panne> {
        self.changer(|d| {
            match o {
                Ordre::Actif { actif } => { d.actif = actif; if actif && d.paires.is_empty() { d.paires = PAIRES[..4].iter().map(|p| p.to_string()).collect(); } }
                Ordre::Paire { paire, active } => { if !PAIRES.contains(&paire.as_str()) { return Err(Panne::de("Paire inconnue.")); } d.paires.retain(|p| *p != paire); if active { d.paires.push(paire); } if d.paires.is_empty() { return Err(Panne::de("Garde au moins une paire.")); } }
                Ordre::Frais { frais } => d.frais = frais.propre(),
                Ordre::Papier { id } => {
                    let i = d.idees.iter_mut().find(|i| i.id == id).ok_or(Panne::de("Idée introuvable."))?;
                    if !i.intouche.accepte { return Err(Panne::de("Le vérificateur a refusé cette règle : elle ne va pas en papier.")); }
                    if i.papier.is_none() { i.papier = Some(Utc::now().timestamp()); }
                }
                Ordre::Retirer { id } => d.idees.iter_mut().find(|i| i.id == id).ok_or(Panne::de("Idée introuvable."))?.retiree = true,
            }
            Ok(())
        })
    }

    /// Un relevé par heure quand le service est ouvert.
    pub fn du(&self) -> bool { self.lire(|d| d.actif && d.essai.is_none_or(|t| Local::now() - t > Duration::minutes(60))) }
    /// La recherche de nuit n'a pas encore eu lieu ces 20 dernières heures.
    pub fn recherche_due(&self) -> bool { self.lire(|d| d.actif && d.lu.is_some() && d.nuit.is_none_or(|t| Local::now() - t > Duration::hours(20))) }

    pub async fn completer(&self, j: &Jeton, suivi: &(dyn Fn(&str, usize) + Send + Sync)) -> Result<(), Panne> {
        let _un = self.un.try_lock().map_err(|_| Panne::de("Les prix sont déjà en cours de lecture."))?;
        if !self.actif() { return Err(Panne::de("Le service Trading est fermé.")); }
        let r = self.telecharger(j, suivi).await;
        self.changer(|d| { d.essai = Some(Local::now()); match &r { Ok(()) => { d.lu = d.essai; d.panne.clear(); } Err(p) => d.panne = p.0.clone() } Ok(()) })?;
        r
    }
    async fn telecharger(&self, j: &Jeton, suivi: &(dyn Fn(&str, usize) + Send + Sync)) -> Result<(), Panne> {
        let http = marche::client();
        let t = Utc::now().timestamp();
        let dossier = self.dossier.join("prix");
        let mut l = Vec::new();
        for p in self.lire(|d| d.paires.clone()) {
            let mut c = Cours::lire(&dossier, &p);
            let r = marche::completer(&http, marche::SOURCE, &mut c, t - HISTOIRE, t, j, &|n| suivi(&p, n)).await;
            // Ce qui est lu est gardé, même si la suite rate.
            c.ecrire(&dossier).map_err(|e| Panne::de(e.to_string()))?;
            r?;
            l.push(c);
        }
        if !j.vivant() { return Err(Panne::de("Arrêté.")); }
        *self.cours.lock().unwrap_or_else(|p| p.into_inner()) = Arc::new(l);
        Ok(())
    }
    fn cours(&self) -> Arc<Vec<Cours>> {
        let voulues = self.lire(|d| d.paires.clone());
        let mut g = self.cours.lock().unwrap_or_else(|p| p.into_inner());
        if g.iter().map(|c| &c.paire).ne(voulues.iter()) { *g = Arc::new(voulues.iter().map(|p| Cours::lire(&self.dossier.join("prix"), p)).collect()); }
        g.clone()
    }

    /// Essaie une règle : réglage sur 70 %, puis UNE SEULE fois sur les 30 % restants. Tout va au journal des essais.
    pub fn essayer(&self, r: Regle, pourquoi: &str, par: &str) -> Result<u64, Panne> {
        let r = r.propre();
        let l = self.cours();
        let (de, m, a) = partage(&l).filter(|(d, _, a)| a - d > 200 * 86400).ok_or(Panne::de("Pas assez de prix : lis-les d'abord."))?;
        if self.lire(|d| d.idees.iter().any(|i| voisine(&i.regle, &r))) { return Err(Panne::de("Cette règle ressemble trop à une règle déjà essayée : l'essayer encore fausserait le résultat.")); }
        let f = self.lire(|d| d.frais);
        let mut mieux: Option<(Regle, Verdict)> = None;
        let essais = r.voisines();
        for v in &essais {
            let x = verifier(&l, &jouer(&l, v, f, de, m).trades, f, de, m);
            self.noter(v, "70 %", &x);
            // Le réglage choisi doit avoir assez de trades pour que son résultat veuille dire quelque chose.
            let note = |x: &Verdict| if x.trades < 30 { f64::NEG_INFINITY } else { x.t };
            if mieux.as_ref().is_none_or(|(_, b)| note(&x) > note(b)) { mieux = Some((*v, x)); }
        }
        let (regle, reglage) = mieux.expect("au moins un réglage");
        let intouche = verifier(&l, &jouer(&l, &regle, f, m, a).trades, f, m, a);
        self.noter(&regle, "30 %", &intouche);
        self.changer(|d| {
            d.prochain += 1;
            d.essais += essais.len() + 1;
            d.idees.push(Idee { id: d.prochain, phrase: regle.phrase(), regle, pourquoi: pourquoi.trim().chars().take(300).collect(), par: par.into(), quand: Local::now(), essais: essais.len(), reglage, intouche, papier: None, papier_fini: false, retiree: false });
            Ok(d.prochain)
        })
    }
    /// Le journal de tous les essais, même ratés : sans lui, on oublierait combien de fois on a tenté sa chance.
    fn noter(&self, r: &Regle, part: &str, v: &Verdict) {
        use std::io::Write;
        let _ = std::fs::create_dir_all(&self.dossier);
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(self.dossier.join("essais.jsonl")) { let _ = writeln!(f, "{}", json!({ "quand": Local::now(), "part": part, "regle": r, "phrase": r.phrase(), "verdict": v })); }
    }

    /// La nuit : 5 règles proposées par l'IA du PC, une phrase chacune, essayées par le code.
    pub async fn chercher(self: &Arc<Self>, j: &Jeton) -> Result<usize, Panne> {
        if !self.actif() { return Err(Panne::de("Le service Trading est fermé.")); }
        // L'IA ne voit que les essais sur la part de réglage : jamais ce qui s'est passé sur les 30 %.
        let deja = self.lire(|d| d.idees.iter().rev().take(20).map(|i| format!("- {} t = {:.1}", i.phrase, i.reglage.t)).collect::<Vec<_>>().join("\n"));
        let mut une = regle::forme();
        une["properties"]["pourquoi"] = json!({ "type": "string" });
        une["required"].as_array_mut().expect("liste").push(json!("pourquoi"));
        let v = self.coeur.interroger("Analyste papier", &format!("Propose {PAR_NUIT} règles d'achat simples et différentes à essayer sur des cryptos, heure par heure. Varie les familles et les durées. « pourquoi » : une phrase simple. Les frais coûtent 1,3 % par aller-retour : vise des objectifs bien plus grands.\n{}", regle::FAMILLES), &format!("Déjà essayées, à ne pas refaire :\n{}", if deja.is_empty() { "aucune" } else { &deja }), &schema(&[("regles", json!({ "type": "array", "minItems": PAR_NUIT, "maxItems": PAR_NUIT, "items": une }))]), 0.7, j).await?;
        self.changer(|d| { d.nuit = Some(Local::now()); Ok(()) })?;
        let mut n = 0;
        for x in v["regles"].as_array().into_iter().flatten().take(PAR_NUIT) {
            if !j.vivant() { break; }
            let Ok(r) = serde_json::from_value::<Regle>(x.clone()) else { continue };
            let (moi, p) = (self.clone(), x["pourquoi"].as_str().unwrap_or("").to_string());
            if tokio::task::spawn_blocking(move || moi.essayer(r, &p, "IA")).await.is_ok_and(|r| r.is_ok()) { n += 1; }
        }
        Ok(n)
    }

    /// Le papier se recalcule depuis son premier jour avec le même moteur : rien ne peut être retouché après coup.
    fn papier(&self, i: &Idee, l: &[Cours], f: Frais) -> Option<(Resultat, i64)> { let de = i.papier?; let fin = de + JOURS * 86400; Some((jouer(l, &i.regle, f, de, fin), ((Utc::now().timestamp().min(fin) - de) / 86400).max(0))) }

    pub fn vue(&self) -> Value {
        let l = if self.actif() { self.cours() } else { Default::default() };
        let d = self.donnees.lock().unwrap_or_else(|p| p.into_inner()).clone();
        let marches: Vec<Value> = l.iter().map(|c| { let t = c.trous(); json!({ "paire": c.paire, "heures": c.b.len(), "depuis": c.b.first().map(|b| b.t * 1000), "dernier": c.b.last().map(|b| b.c), "trous": t.len(), "manquantes": t.iter().map(|x| x.heures).sum::<i64>(), "pire_trou": t.iter().max_by_key(|x| x.heures), "courbe": c.b.iter().rev().step_by(24).take(90).map(|b| b.c).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>() }) }).collect();
        let idees: Vec<Value> = d.idees.iter().rev().filter(|i| !i.retiree).take(60).map(|i| { let mut v = json!(i); v["quand"] = json!(i.quand.timestamp_millis()); if let Some((r, j)) = self.papier(i, &l, d.frais) { v["en_papier"] = json!({ "jours": j, "capital": r.capital, "trades": r.trades.iter().rev().take(20).collect::<Vec<_>>(), "nombre": r.trades.len(), "ouvertes": r.ouvertes, "courbe": r.courbe.iter().map(|x| x.1).collect::<Vec<_>>(), "refus": r.refus, "pire_jour": r.pire_jour, "fini": j >= JOURS }); } v }).collect();
        json!({ "actif": d.actif, "paires": PAIRES.iter().map(|p| json!({ "nom": p, "active": d.paires.iter().any(|x| x == p) })).collect::<Vec<_>>(), "frais": d.frais, "marches": marches, "idees": idees, "essais": d.essais, "lu": d.lu, "panne": d.panne,
            "capital": CAPITAL, "mur": { "trade": mur::PAR_TRADE, "jour": mur::PAR_JOUR }, "verif": { "t": verif::T_MIN, "trades": verif::TRADES_MIN }, "jours": JOURS, "familles": json!(["moyennes", "plus_haut", "chute", "hausse", "epuise", "volume"]) })
    }
    pub fn point(&self) -> String {
        if !self.actif() { return "Le service Trading est fermé.".into(); }
        let v = self.lire(|d| (d.idees.len(), d.essais, d.idees.iter().filter(|i| i.intouche.accepte).count(), d.idees.iter().filter(|i| i.papier.is_some() && !i.retiree).count()));
        format!("En papier seulement. {} règles essayées, {} essais en tout, {} acceptée{} par le vérificateur, {} en papier.", v.0, v.1, v.2, if v.2 > 1 { "s" } else { "" }, v.3)
    }
}

/// Deux règles assez proches pour que la seconde profite de ce qu'on a vu de la première.
fn voisine(a: &Regle, b: &Regle) -> bool {
    let p = |x: f64, y: f64| x == y || (x / y).ln().abs() < 0.25;
    a.famille == b.famille && p(a.n as f64, b.n as f64) && (a.famille != Famille::Moyennes || p(a.m as f64, b.m as f64)) && p(a.seuil.max(0.1), b.seuil.max(0.1)) && p(a.stop, b.stop) && p(a.objectif, b.objectif)
}

#[cfg(test)]
mod tests;
