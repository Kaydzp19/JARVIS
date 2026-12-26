//! Des séances lues dans un fichier que Kayd choisit : export de Motra, Hevy, Strong ou autre, en CSV ou en JSON.
//!
//! Aucun réseau. Les colonnes sont reconnues à leur nom, en français ou en anglais. Une ligne abîmée est comptée et laissée ; le reste passe.

use crate::sport::{Exercice, Seance, Serie};
use chrono::{DateTime, Datelike, Duration, Local, NaiveDate, NaiveTime, TimeZone, Timelike};
use coeur::{sensible::simplifier, Panne};
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;

const MAX: u64 = 100 << 20;
/// Une case plus longue que ça : un guillemet n'a jamais été refermé.
const CASE: usize = 20_000;
const LIVRE: f64 = 0.453_592_37;

#[derive(Debug, Default)]
pub struct Lu { pub seances: Vec<Seance>, pub ignorees: usize, /** Des poids sans unité nulle part. */ pub sans_unite: bool }

const DATE: &[&str] = &["starttime", "startedat", "startdate", "start", "date", "workoutdate", "performedat", "completedat", "debut", "datededebut", "heurededebut", "dateseance", "datedelaseance", "jour", "createdat"];
const HEURE: &[&str] = &["heure", "time"];
const FIN: &[&str] = &["endtime", "endedat", "enddate", "end", "finishedat", "fin", "datedefin", "heuredefin"];
const NOM: &[&str] = &["workoutname", "workouttitle", "workout", "nomdelaseance", "nomseance", "seance", "entrainement", "nomdelentrainement", "title", "titre", "routine", "name", "nom", "activity", "activite", "type"];
const EXERCICE: &[&str] = &["exercisename", "exercisetitle", "exercise", "exercice", "nomdelexercice", "nomexercice", "mouvement", "movement"];
const SERIE: &[&str] = &["setorder", "settype", "set", "ordredelaserie", "typedeserie", "serie"];
const REPS: &[&str] = &["reps", "repetitions", "repcount", "rep", "nombrederepetitions"];
const POIDS: &[&str] = &["weight", "poids", "charge", "load"];
const POIDS_KG: &[&str] = &["weightkg", "poidskg", "chargekg", "loadkg", "kg", "weightkgs", "poidsenkg"];
const POIDS_LB: &[&str] = &["weightlb", "weightlbs", "poidslb", "poidslbs", "poidslivres", "chargelb", "chargelbs", "lbs", "lb", "poidsenlivres"];
const UNITE: &[&str] = &["weightunit", "unit", "units", "unite", "unitedepoids", "unitepoids"];
const DUREE: &[&str] = &["workoutduration", "duration", "duree", "dureedelaseance", "dureeseance"];
const DUREE_MIN: &[&str] = &["durationminutes", "durationmin", "minutes", "dureemin", "dureeminutes", "dureeenminutes", "workoutdurationmin"];
/// Avec une colonne d'exercices, c'est la durée d'une série (Hevy) : elle n'est lue que sans elle.
const DUREE_S: &[&str] = &["durationseconds", "durationsec", "seconds", "dureesecondes", "dureesec"];
const DUREE_S_SEANCE: &[&str] = &["workoutdurationsec", "workoutdurationseconds"];
const VOLUME: &[&str] = &["totalvolume", "volume", "volumetotal"];
const VOLUME_KG: &[&str] = &["totalvolumekg", "volumekg", "volumetotalkg"];
const LISTES: &[&str] = &["exercises", "exerciselogs", "workoutexercises", "movements", "exercices"];

/// « Weight (kg) » et « weight_kg » : la même colonne.
fn cle(t: &str) -> String { simplifier(t).chars().filter(|c| c.is_alphanumeric()).collect() }

/// UTF-8, UTF-16 (Excel) ou l'ancien codage de Windows.
fn texte(o: &[u8]) -> String {
    let seize = |o: &[u8], f: fn([u8; 2]) -> u16| String::from_utf16_lossy(&o.chunks_exact(2).map(|c| f([c[0], c[1]])).collect::<Vec<_>>());
    match o {
        [0xFF, 0xFE, r @ ..] => seize(r, u16::from_le_bytes),
        [0xFE, 0xFF, r @ ..] => seize(r, u16::from_be_bytes),
        _ => { let o = o.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(o); match std::str::from_utf8(o) {
            Ok(t) => t.into(),
            // Un seul octet faux dans un fichier moderne ne doit pas abîmer tous les accents.
            Err(_) => { let t = String::from_utf8_lossy(o); let faux = t.matches('\u{FFFD}').count(); if t.chars().filter(|c| !c.is_ascii() && *c != '\u{FFFD}').count() > faux { t.into_owned() } else { o.iter().map(|b| *b as char).collect() } }
        } }
    }
}

/// `livres` : l'unité des poids quand le fichier ne la dit pas.
pub fn lire(f: &Path, livres: bool) -> Result<Lu, Panne> {
    let m = std::fs::metadata(f).map_err(|_| Panne::de("Fichier introuvable."))?;
    if !m.is_file() { return Err(Panne::de("Ce n'est pas un fichier.")); }
    if mains::pas_telecharge(&m) { return Err(Panne::de("Ce fichier n'est pas encore descendu d'iCloud : ouvre-le une fois, puis réessaie.")); }
    if m.len() > MAX { return Err(Panne::de("Fichier trop gros : 100 Mo au plus.")); }
    lire_texte(&texte(&std::fs::read(f).map_err(|_| Panne::de("Fichier occupé ou illisible."))?), livres)
}
fn lire_texte(t: &str, livres: bool) -> Result<Lu, Panne> {
    let t = t.trim_start();
    let mut l = if t.starts_with(['{', '[']) { json(t, livres)? } else { csv(t, livres)? };
    if l.seances.is_empty() { return Err(Panne::de(if l.ignorees > 0 { "Aucune séance lisible dans ce fichier." } else { "Ce fichier ne contient aucune séance." })); }
    l.seances.sort_by_key(|s| s.debut);
    Ok(l)
}

// ---------- CSV ----------
/// Une ligne du fichier, et où commence la suivante. `None` : ligne abîmée.
fn ligne(t: &str, sep: char) -> (Option<Vec<String>>, usize) {
    let physique = || t.find('\n').map_or(t.len(), |i| i + 1);
    let (mut l, mut c, mut dedans, mut depuis) = (Vec::new(), String::new(), false, 0);
    let mut it = t.char_indices().peekable();
    while let Some((i, x)) = it.next() {
        if dedans {
            // Guillemet jamais refermé : seule cette ligne est perdue, pas tout le reste du fichier.
            if i - depuis > CASE { return (None, physique()); }
            if x != '"' { c.push(x); } else if it.peek().is_some_and(|n| n.1 == '"') { it.next(); c.push('"'); } else { dedans = false; }
        } else if x == '"' && c.trim().is_empty() { c.clear(); (dedans, depuis) = (true, i); }
        else if x == sep { l.push(std::mem::take(&mut c)); }
        else if x == '\n' { l.push(c); return (Some(l), i + 1); }
        else if x != '\r' { c.push(x); }
    }
    if dedans { return (None, physique()); }
    l.push(c);
    (Some(l), t.len())
}
fn csv(t: &str, livres: bool) -> Result<Lu, Panne> {
    let inconnu = || Panne::de("Je ne reconnais pas ce fichier : il faut au moins une date, et un exercice, un nom ou une durée.");
    // Le titre d'un export peut être précédé de quelques lignes : on cherche la vraie ligne de titres.
    let mut reste = t;
    for _ in 0..10 {
        let premiere = reste.lines().next().unwrap_or("");
        let sep = [';', '\t', ','].into_iter().max_by_key(|s| premiere.matches(*s).count()).unwrap_or(',');
        let (l, n) = ligne(reste, sep);
        reste = &reste[n..];
        if let Some(titres) = l.map(|l| l.iter().map(|c| cle(c)).collect::<Vec<_>>()).filter(|l| Colonnes::de(l).valables()) {
            let mut r = reste;
            let lignes = std::iter::from_fn(|| {
                if r.is_empty() { return None; }
                let (mut l, mut n) = ligne(r, sep);
                // Un guillemet refermé bien plus loin a avalé d'autres lignes : le compte des colonnes le trahit.
                let premiere = r.find('\n').map_or(r.len(), |i| i + 1);
                if n > premiere && l.as_ref().is_some_and(|l| l.len() != titres.len()) { (l, n) = (None, premiere); }
                r = &r[n..];
                Some(l)
            });
            return Ok(table(&titres, lignes, livres));
        }
        if reste.is_empty() { break; }
    }
    Err(inconnu())
}

#[derive(Debug, Default)]
struct Colonnes { date: Option<usize>, heure: Option<usize>, fin: Option<usize>, nom: Option<usize>, exercice: Option<usize>, serie: Option<usize>, reps: Option<usize>, poids: Option<usize>, unite: Option<usize>, duree: Option<usize>, volume: Option<usize>,
    /// Livres ou kilos dits par le titre de la colonne ; ce que vaut un nombre sans unité dans la colonne de durée, en minutes.
    livres: Option<bool>, minute: Option<f64>, volume_kg: bool }
impl Colonnes {
    fn de(t: &[String]) -> Self {
        // Dans l'ordre de la liste : « start_time » gagne sur « date ».
        let ou = |l: &[&str]| l.iter().find_map(|n| t.iter().position(|x| x == n));
        let (kg, lb) = (ou(POIDS_KG), ou(POIDS_LB));
        let exercice = ou(EXERCICE);
        let secondes = ou(DUREE_S_SEANCE).or_else(|| ou(if exercice.is_none() { DUREE_S } else { &["durationsec"] }));
        let duree = ou(DUREE_MIN).map(|i| (i, Some(1.0))).or(secondes.map(|i| (i, Some(1.0 / 60.0)))).or(ou(DUREE).map(|i| (i, None)));
        Colonnes { date: ou(DATE), heure: ou(HEURE), fin: ou(FIN), nom: ou(NOM), exercice, serie: ou(SERIE), reps: ou(REPS), poids: kg.or(lb).or(ou(POIDS)), unite: ou(UNITE), duree: duree.map(|d| d.0), minute: duree.and_then(|d| d.1), volume: ou(VOLUME_KG).or(ou(VOLUME)),
            livres: if kg.is_some() { Some(false) } else { lb.map(|_| true) }, volume_kg: ou(VOLUME_KG).is_some() }
    }
    fn valables(&self) -> bool { self.date.is_some() && (self.exercice.is_some() || self.nom.is_some() || self.duree.is_some()) }
}
fn unite(t: &str) -> Option<bool> { let u = cle(t); if u.starts_with("kg") || u.starts_with("kilo") { Some(false) } else if u.starts_with("lb") || u.starts_with("pound") || u.starts_with("livre") { Some(true) } else { None } }

/// Des lignes « une série par ligne » (ou « une séance par ligne ») deviennent des séances.
fn table(titres: &[String], lignes: impl Iterator<Item = Option<Vec<String>>>, livres: bool) -> Lu {
    let c = Colonnes::de(titres);
    let lignes: Vec<Option<Vec<String>>> = lignes.filter(|l| l.as_ref().is_none_or(|l| l.iter().any(|x| !x.trim().is_empty()))).collect();
    let cas = |l: &'_ [String], i: Option<usize>| -> String { i.and_then(|i| l.get(i)).map(|x| x.trim().to_string()).unwrap_or_default() };
    let mois_avant = mois_d_abord(lignes.iter().flatten().filter_map(|l| l.get(c.date?)).map(String::as_str));
    let mut r = Lu::default();
    let mut ou: HashMap<(String, String), usize> = HashMap::new();
    for l in lignes {
        let Some(l) = l else { r.ignorees += 1; continue };
        let (d, nom, ex) = (cas(&l, c.date), cas(&l, c.nom), cas(&l, c.exercice));
        // Strong écrit aussi ses pauses et ses notes entre les séries.
        if ["resttimer", "note", "repos", "pause"].contains(&cle(&cas(&l, c.serie)).as_str()) { continue; }
        let k = (format!("{d} {}", cas(&l, c.heure)), nom.clone());
        let i = match ou.get(&k) { Some(i) => *i, None => {
            let Some(debut) = quand(&d, mois_avant).and_then(|(t, precis)| if precis { Some(t) } else { let h = heure(&cas(&l, c.heure)); poser(t.date_naive(), h) }).filter(|t| plausible(t)) else { r.ignorees += 1; continue };
            if c.exercice.is_some() && ex.is_empty() && nom.is_empty() { r.ignorees += 1; continue; }
            let minutes = Some(cas(&l, c.duree)).filter(|t| !t.is_empty()).and_then(|t| duree(&t, c.minute)).or_else(|| Some((quand(&cas(&l, c.fin), mois_avant).filter(|f| f.1)?.0 - debut).num_seconds() as f64 / 60.0));
            let volume = nombre(&cas(&l, c.volume)).map(|(v, u)| if !c.volume_kg && u.or(unite(&cas(&l, c.unite))).unwrap_or(livres) { v * LIVRE } else { v });
            r.seances.push(seance(debut, &nom, minutes, vec![], volume));
            ou.insert(k, r.seances.len() - 1);
            r.seances.len() - 1
        } };
        if ex.is_empty() { continue; }
        let s = &mut r.seances[i];
        let e = match s.exercices.iter().position(|e| e.nom == ex) { Some(e) => e, None => { s.exercices.push(Exercice { nom: ex.chars().take(80).collect(), series: vec![] }); s.exercices.len() - 1 } };
        // Sans répétitions (course, gainage) : l'exercice compte, pas la série.
        let Some((reps, _)) = nombre(&cas(&l, c.reps)).filter(|x| x.0 > 0.0 && x.0 <= 10_000.0) else { continue };
        let kg = match nombre(&cas(&l, c.poids)) {
            Some((v, u)) if v > 0.0 => { let dite = u.or(unite(&cas(&l, c.unite))).or(c.livres); r.sans_unite |= dite.is_none(); if dite.unwrap_or(livres) { v * LIVRE } else { v } }
            _ => 0.0,
        };
        if kg <= 2000.0 { s.exercices[e].series.push(Serie { reps, kg: (kg * 10.0).round() / 10.0 }); } else { r.ignorees += 1; }
    }
    r
}

// ---------- JSON ----------
fn json(t: &str, livres: bool) -> Result<Lu, Panne> {
    let v: Value = match serde_json::from_str(t) {
        Ok(v) => v,
        // Un objet par ligne ; ou un fichier coupé, dont on garde les lignes entières.
        Err(_) => { let l: Vec<Result<Value, _>> = t.lines().filter(|l| !l.trim().is_empty()).map(serde_json::from_str::<Value>).collect(); let faux = l.iter().filter(|x| x.is_err()).count(); let bons: Vec<Value> = l.into_iter().flatten().filter(Value::is_object).collect();
            if bons.is_empty() { return Err(Panne::de("Ce fichier JSON est abîmé.")); }
            let mut r = des_valeurs(&Value::Array(bons), livres); r.ignorees += faux; return Ok(r); }
    };
    Ok(des_valeurs(&v, livres))
}
fn des_valeurs(v: &Value, livres: bool) -> Lu {
    let mut r = Lu::default();
    parcourir(v, livres, &mut r, 0);
    r
}
fn champ<'a>(v: &'a Value, noms: &[&str]) -> Option<&'a Value> { let o = v.as_object()?; noms.iter().find_map(|n| o.iter().find(|(k, x)| !x.is_null() && cle(k) == *n).map(|x| x.1)) }
fn mot(v: &Value) -> String { match v { Value::String(t) => t.clone(), Value::Number(n) => n.to_string(), _ => String::new() } }
fn parcourir(v: &Value, livres: bool, r: &mut Lu, fond: usize) {
    if fond > 12 { return; }
    match v {
        // Une série par objet, comme un CSV : même lecture.
        Value::Array(l) if l.first().is_some_and(|x| champ(x, DATE).is_some() && champ(x, EXERCICE).is_some_and(Value::is_string)) => {
            let mut titres: Vec<String> = Vec::new();
            for x in l.iter().filter_map(Value::as_object) { for k in x.keys() { let k = cle(k); if !titres.contains(&k) && titres.len() < 200 { titres.push(k); } } }
            let t = table(&titres, l.iter().map(|x| x.as_object().map(|o| { let mut c = vec![String::new(); titres.len()]; for (k, x) in o { if let Some(i) = titres.iter().position(|t| *t == cle(k)) { c[i] = mot(x); } } c })), livres);
            r.seances.extend(t.seances); r.ignorees += t.ignorees; r.sans_unite |= t.sans_unite;
        }
        Value::Array(l) => {
            let (avant, mut vides) = (r.seances.len(), 0);
            for x in l { let n = r.seances.len(); parcourir(x, livres, r, fond + 1); vides += usize::from(r.seances.len() == n); }
            if r.seances.len() > avant { r.ignorees += vides; }
        }
        Value::Object(o) => match une(v, livres, &mut r.sans_unite) { Some(s) => r.seances.push(s), None => for x in o.values() { parcourir(x, livres, r, fond + 1); } },
        _ => {}
    }
}
/// Une séance se reconnaît à sa date et à ce qu'elle contient : des exercices, ou une durée.
fn une(v: &Value, livres: bool, sans: &mut bool) -> Option<Seance> {
    let debut = quand_json(champ(v, DATE)?).filter(plausible)?;
    let n = |x: &Value| nombre(&mot(x)).map(|x| x.0);
    let minutes = champ(v, DUREE_MIN).and_then(n).or_else(|| champ(v, DUREE_S).and_then(n).map(|s| s / 60.0)).or_else(|| champ(v, &["durationms"]).and_then(n).map(|s| s / 60_000.0)).or_else(|| duree(&mot(champ(v, DUREE)?), None))
        .or_else(|| Some((quand_json(champ(v, FIN)?)? - debut).num_seconds() as f64 / 60.0));
    let liste = champ(v, LISTES).and_then(Value::as_array);
    if minutes.is_none() && liste.is_none() { return None; }
    let dite = |x: &Value| champ(x, UNITE).and_then(|u| unite(&mot(u)));
    let globale = dite(v);
    let exercices = liste.into_iter().flatten().filter_map(|e| {
        let nom = champ(e, EXERCICE).filter(|x| x.is_string()).or_else(|| champ(e, NOM)).or_else(|| champ(champ(e, &["exercise", "exercice"])?, NOM))?.as_str()?;
        let series = champ(e, &["sets", "setlogs", "series"]).and_then(Value::as_array).into_iter().flatten().filter_map(|s| {
            let reps = n(champ(s, REPS)?).filter(|r| *r > 0.0 && *r <= 10_000.0)?;
            let kg = champ(s, POIDS_KG).and_then(n).or_else(|| champ(s, POIDS_LB).and_then(n).map(|x| x * LIVRE)).or_else(|| {
                let w = champ(s, POIDS)?;
                let (x, u) = nombre(&mot(champ(w, &["value", "amount", "valeur"]).unwrap_or(w)))?;
                let u = u.or(dite(w)).or(dite(s)).or(dite(e)).or(globale);
                *sans |= u.is_none() && x > 0.0;
                Some(if u.unwrap_or(livres) { x * LIVRE } else { x })
            }).unwrap_or(0.0);
            (kg <= 2000.0).then_some(Serie { reps, kg: (kg * 10.0).round() / 10.0 })
        }).collect();
        Some(Exercice { nom: nom.chars().take(80).collect(), series })
    }).collect();
    let volume = champ(v, VOLUME_KG).and_then(n).or_else(|| champ(v, VOLUME).and_then(n).map(|x| if globale.unwrap_or(livres) { x * LIVRE } else { x }));
    Some(seance(debut, &champ(v, NOM).map(mot).unwrap_or_default(), minutes, exercices, volume))
}
fn quand_json(v: &Value) -> Option<DateTime<Local>> {
    if let Some(n) = v.as_f64() { return DateTime::from_timestamp(if n > 1e11 { n / 1000.0 } else { n } as i64, 0).map(|d| d.with_timezone(&Local)); }
    quand(v.as_str()?, false).map(|x| x.0)
}

// ---------- Nombres, durées, dates ----------
fn seance(debut: DateTime<Local>, nom: &str, minutes: Option<f64>, exercices: Vec<Exercice>, volume: Option<f64>) -> Seance {
    let nom: String = nom.trim().chars().filter(|c| !c.is_control()).take(80).collect();
    let nom = if nom.is_empty() { "Séance".to_string() } else { nom };
    // Le numéro vient de l'heure et du nom : le même fichier donné deux fois ne double rien.
    let id = format!("fichier-{}-{}", debut.timestamp(), &mains::empreinte_texte(&cle(&nom))[..8]);
    Seance { id, debut, nom, minutes: minutes.filter(|m| (0.0..=1440.0).contains(m)).unwrap_or(0.0).round(), exercices, source: "fichier".into(), volume_dit: volume.filter(|v| *v > 0.0 && *v < 1e6) }
}
/// « 62,5 », « 1 250.5 », « 1,250.5 », « 135 lbs » : le nombre, et l'unité si elle est collée.
fn nombre(t: &str) -> Option<(f64, Option<bool>)> {
    let t = t.trim();
    let n: String = t.chars().take_while(|c| c.is_ascii_digit() || ['.', ',', ' ', '\u{a0}', '\u{202f}', '\''].contains(c)).filter(|c| c.is_ascii_digit() || *c == '.' || *c == ',').collect();
    let suite = t.trim_start_matches(|c: char| !c.is_alphabetic());
    let n = match (n.rfind(','), n.rfind('.')) {
        (Some(v), Some(p)) if v > p => n.replace('.', "").replace(',', "."),
        (Some(_), Some(_)) => n.replace(',', ""),
        // « 1,250 » : des milliers seulement si c'est évident ; un poids a rarement trois décimales.
        (Some(v), None) if n.matches(',').count() > 1 || n.len() - v == 4 && v > 0 && !n.starts_with('0') => n.replace(',', ""),
        _ => n.replace(',', "."),
    };
    n.parse::<f64>().ok().filter(|x| x.is_finite()).map(|x| (x, unite(suite)))
}
/// « 1h 5m », « 45min », « 1:05:00 », « 3900 s », ou un nombre seul. En minutes.
fn duree(t: &str, minute: Option<f64>) -> Option<f64> {
    let t = simplifier(t.trim());
    if t.contains(':') {
        let l: Vec<f64> = t.split(':').map(|x| x.trim().parse().ok()).collect::<Option<_>>()?;
        return match l[..] { [h, m, s] => Some(h * 60.0 + m + s / 60.0), [h, m] => Some(h * 60.0 + m), _ => None };
    }
    let (mut total, mut n, mut vu) = (0.0, String::new(), false);
    let mut it = t.chars().peekable();
    while let Some(c) = it.next() {
        if c.is_ascii_digit() || (c == '.' || c == ',') && !n.is_empty() { n.push(if c == ',' { '.' } else { c }); continue; }
        if !c.is_alphabetic() || n.is_empty() { continue; }
        let x: f64 = n.trim_end_matches('.').parse().ok()?;
        n.clear();
        total += match c { 'h' => x * 60.0, 'm' => x, 's' => x / 60.0, _ => return None };
        vu = true;
        while it.peek().is_some_and(|c| c.is_alphabetic()) { it.next(); }
    }
    match n.trim_end_matches('.').parse::<f64>() {
        // « 1h30 » : ce qui reste est en minutes.
        Ok(x) if vu => Some(total + x),
        // Un nombre nu : des minutes, sauf s'il est trop grand pour en être.
        Ok(x) => Some(x * minute.unwrap_or(if x > 600.0 { 1.0 / 60.0 } else { 1.0 })),
        Err(_) => vu.then_some(total),
    }
}
const MOIS: &[(&str, u32)] = &[("jan", 1), ("fev", 2), ("feb", 2), ("mar", 3), ("avr", 4), ("apr", 4), ("mai", 5), ("may", 5), ("juin", 6), ("jun", 6), ("juil", 7), ("jul", 7), ("aou", 8), ("aug", 8), ("sep", 9), ("oct", 10), ("nov", 11), ("dec", 12)];
fn plausible(t: &DateTime<Local>) -> bool { t.year() >= 1990 && *t < Local::now() + Duration::days(1) }
fn poser(j: NaiveDate, h: Option<NaiveTime>) -> Option<DateTime<Local>> { let d = j.and_time(h.unwrap_or(NaiveTime::from_hms_opt(12, 0, 0)?)); Local.from_local_datetime(&d).earliest().or_else(|| Local.from_local_datetime(&(d + Duration::hours(1))).earliest()) }
/// « 17:29 », « 17:29:05 », « 5:29 PM », « 17h29 ».
fn heure(t: &str) -> Option<NaiveTime> {
    let t = simplifier(t);
    let l: Vec<char> = t.chars().collect();
    let i = (1..l.len()).find(|i| matches!(l[*i], ':' | 'h') && l[i - 1].is_ascii_digit() && l.get(i + 1).is_some_and(char::is_ascii_digit))?;
    let debut = if i >= 2 && l[i - 2].is_ascii_digit() { i - 2 } else { i - 1 };
    let mut h: u32 = l[debut..i].iter().collect::<String>().parse().ok()?;
    let m: u32 = l[i + 1..].iter().take_while(|c| c.is_ascii_digit()).take(2).collect::<String>().parse().ok()?;
    let j = i + 1 + l[i + 1..].iter().take_while(|c| c.is_ascii_digit()).count();
    let s: u32 = if l.get(j) == Some(&':') { l[j + 1..].iter().take_while(|c| c.is_ascii_digit()).take(2).collect::<String>().parse().unwrap_or(0) } else { 0 };
    let fin: String = l[j..].iter().filter(|c| c.is_alphabetic()).collect();
    if fin.ends_with("pm") && h < 12 { h += 12; } else if fin.ends_with("am") && h == 12 { h = 0; }
    NaiveTime::from_hms_opt(h, m, s.min(59))
}
/// Le moment, et si l'heure était dite. Un jour seul est posé à midi.
fn quand(t: &str, mois_avant: bool) -> Option<(DateTime<Local>, bool)> {
    let t = t.trim();
    if let Ok(d) = DateTime::parse_from_rfc3339(t).or_else(|_| DateTime::parse_from_str(t, "%Y-%m-%d %H:%M:%S %z")) { return Some((d.with_timezone(&Local), true)); }
    if t.len() >= 10 && t.bytes().all(|c| c.is_ascii_digit()) { let n: i64 = t.parse().ok()?; return DateTime::from_timestamp(if n > 100_000_000_000 { n / 1000 } else { n }, 0).map(|d| (d.with_timezone(&Local), true)); }
    let (jour, h) = (jour(t, mois_avant)?, heure(t));
    Some((poser(jour, h)?, h.is_some()))
}
/// Les trois premiers morceaux : année, mois, jour, dans l'ordre qui convient.
fn jour(t: &str, mois_avant: bool) -> Option<NaiveDate> {
    let t = simplifier(t);
    let m: Vec<&str> = t.split(|c: char| !c.is_alphanumeric()).filter(|x| !x.is_empty()).collect();
    if let Some((i, mois)) = m.iter().take(4).enumerate().find_map(|(i, x)| MOIS.iter().find(|(n, _)| x.starts_with(n)).map(|n| (i, n.1))) {
        let l: Vec<i32> = m.iter().enumerate().filter(|(k, _)| *k != i).filter_map(|(_, x)| x.trim_end_matches(|c: char| c.is_alphabetic()).parse().ok()).take(2).collect();
        let (j, a) = if *l.first()? > 31 { (l.get(1)?, l[0]) } else { (&l[0], *l.get(1)?) };
        return NaiveDate::from_ymd_opt(a, mois, *j as u32);
    }
    // « 2024-03-02T18:00 » : le « 02t18 » se coupe.
    let l: Vec<u32> = m.iter().take(3).filter_map(|x| x.split('t').next()?.parse().ok()).collect();
    let [a, b, c] = l[..] else { return None };
    if a > 31 { return NaiveDate::from_ymd_opt(a as i32, b, c); }
    let an = if c < 100 { 2000 + c as i32 } else { c as i32 };
    let (j, mois) = if mois_avant { (b, a) } else { (a, b) };
    NaiveDate::from_ymd_opt(an, mois, j)
}
/// « 03/28/2024 » : à l'américaine ? Une seule date impossible autrement suffit à le savoir. Sinon, à la française.
fn mois_d_abord<'a>(l: impl Iterator<Item = &'a str>) -> bool {
    let mut us = false;
    for t in l {
        let n: Vec<u32> = t.split(|c: char| !c.is_ascii_digit()).filter(|x| !x.is_empty()).take(3).filter_map(|x| x.parse().ok()).collect();
        if let [a, b, _] = n[..] { if a > 12 { return false; } us |= b > 12; }
    }
    us
}
/// Posée à midi pile : le fichier ne disait que le jour.
fn sans_heure(s: &Seance) -> bool { (s.debut.hour(), s.debut.minute(), s.debut.second()) == (12, 0, 0) }
/// Déjà connue par un autre fichier, ou par l'ancienne liaison Motra ? À l'heure près si les deux la disent, sinon le même jour et le même nom.
pub fn deja_la(l: &[Seance], n: &Seance) -> bool {
    l.iter().filter(|x| x.source == "fichier" || x.source == "motra").any(|x| if sans_heure(x) || sans_heure(n) { x.jour() == n.jour() && cle(&x.nom) == cle(&n.nom) } else { (x.debut - n.debut).num_minutes().abs() <= 30 })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn lu(t: &str) -> Lu { lire_texte(t, false).unwrap() }
    fn h(s: &Seance) -> String { s.debut.format("%Y-%m-%d %H:%M").to_string() }
    const HEVY: &str = "\"title\",\"start_time\",\"end_time\",\"description\",\"exercise_title\",\"superset_id\",\"exercise_notes\",\"set_index\",\"set_type\",\"weight_kg\",\"reps\",\"distance_km\",\"duration_seconds\",\"rpe\"
\"Push\",\"28 Mar 2024, 17:29\",\"28 Mar 2024, 18:34\",\"\",\"Bench Press (Barbell)\",,\"dit \"\"lourd\"\",\nsur deux lignes\",0,\"normal\",80,8,,,
\"Push\",\"28 Mar 2024, 17:29\",\"28 Mar 2024, 18:34\",\"\",\"Bench Press (Barbell)\",,\"\",1,\"normal\",82.5,6,,,
\"Push\",\"28 Mar 2024, 17:29\",\"28 Mar 2024, 18:34\",\"\",\"Plank\",,\"\",0,\"normal\",,,,60,
\"Jambes\",\"30 mars 2024, 09:05\",\"30 mars 2024, 10:00\",\"\",\"Squat\",,\"\",0,\"normal\",100,5,,,\n";

    #[test]
    fn hevy() {
        let l = lu(HEVY);
        let s = &l.seances[0];
        assert_eq!((l.seances.len(), l.ignorees, l.sans_unite, h(s).as_str(), s.minutes, s.exercices.len(), s.exercices[0].series.len(), s.volume()), (2, 0, false, "2024-03-28 17:29", 65.0, 2, 2, 80.0 * 8.0 + 82.5 * 6.0));
        assert_eq!((h(&l.seances[1]).as_str(), l.seances[1].minutes), ("2024-03-30 09:05", 55.0));
    }
    #[test]
    fn strong_ancien_et_nouveau() {
        let l = lu("Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration
2024-01-05 18:00:12;Haut;Bench;1;135;lbs;10;;;;0;;;1h 5m
2024-01-05 18:00:12;Haut;Bench;Rest Timer;;;;;;;90;;;1h 5m
2024-01-05 18:00:12;Haut;Bench;2;135;lbs;8;;;;0;;;1h 5m\n");
        assert_eq!((l.seances.len(), l.seances[0].minutes, l.seances[0].exercices[0].series.clone(), l.ignorees), (1, 65.0, vec![Serie { reps: 10.0, kg: 61.2 }, Serie { reps: 8.0, kg: 61.2 }], 0));
        let l = lu("Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes\n1;2024-01-05 18:00:12;Haut;2700;Bench;W;40,0;10;;;0;;\n");
        assert_eq!((l.seances[0].minutes, l.seances[0].exercices[0].series[0].kg, l.sans_unite), (45.0, 40.0, false));
        let l = lu("Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n2024-01-05 18:00:12,Haut,45m,Bench,1,40.0,10,0,0,,,\n");
        assert!(l.sans_unite && l.seances[0].minutes == 45.0);
        assert_eq!(lire_texte("Date,Workout Name,Exercise Name,Weight,Reps\n2024-01-05,Haut,Bench,100,10\n", true).unwrap().seances[0].exercices[0].series[0].kg, 45.4);
    }
    #[test]
    fn colonnes_francaises_et_une_seance_par_ligne() {
        let l = lu("Export du 3 mars\n\nDate;Séance;Exercice;Répétitions;Poids (kg);Durée (min)\n05/01/2024;Dos;Tirage;10;62,5;50\n25/01/2024;Dos;Tirage;8;65;55\n");
        assert_eq!((l.seances.len(), h(&l.seances[0]).as_str(), l.seances[0].minutes, l.seances[0].exercices[0].series[0].kg), (2, "2024-01-05 12:00", 50.0, 62.5));
        let l = lu("Name,Start Date,Duration,Total Volume (kg)\nFull body,\"Mar 28, 2024, 5:29 PM\",1:02:00,\"4,250.5\"\n");
        assert_eq!((h(&l.seances[0]).as_str(), l.seances[0].minutes, l.seances[0].volume()), ("2024-03-28 17:29", 62.0, 4250.5));
        assert_eq!(h(&lu("Date,Workout,Exercise,Reps\n03/28/2024 6:05 AM,A,B,1\n04/02/2024,A,B,1\n").seances[1]), "2024-04-02 12:00", "à l'américaine");
    }
    #[test]
    fn json_plusieurs_formes() {
        let l = lu(r#"{"workouts":[{"id":7,"name":"Push","started_at":"2024-03-02T18:00:00","duration_seconds":3600,"weight_unit":"lbs","exercises":[{"exercise":{"name":"Bench"},"sets":[{"reps":8,"weight":100}]}]},{"name":"abîmée"}],"templates":[{"name":"x","created_at":"2024-03-02"}]}"#);
        assert_eq!((l.seances.len(), l.ignorees, l.seances[0].minutes, l.seances[0].exercices[0].series[0].kg, l.seances[0].nom.as_str()), (1, 1, 60.0, 45.4, "Push"));
        // Une série par objet, et un objet par ligne dont une est coupée.
        let l = lu(r#"[{"title":"A","start_time":"2024-03-02 10:00:00","exercise_title":"Squat","weight_kg":100,"reps":5},{"title":"A","start_time":"2024-03-02 10:00:00","exercise_title":"Squat","weight_kg":100,"reps":4}]"#);
        assert_eq!((l.seances.len(), l.seances[0].exercices[0].series.len()), (1, 2));
        let l = lu("{\"nom\":\"A\",\"debut\":\"2024-03-02T10:00\",\"duree\":\"45 min\",\"exercices\":[{\"nom\":\"Squat\",\"series\":[{\"repetitions\":5,\"poids\":\"62,5 kg\"}]}]}\n{\"nom\":\"B\",\"deb");
        assert_eq!((l.seances.len(), l.ignorees, l.seances[0].minutes, l.seances[0].exercices[0].series[0].kg, l.sans_unite), (1, 1, 45.0, 62.5, false));
    }
    #[test]
    fn abime_encode_et_etranger() {
        // Guillemet jamais refermé, date fausse, futur, poids absurde : le reste passe.
        let l = lu("Date,Workout,Exercise,Weight (kg),Reps\n2024-01-01,\"A,Squat,100,5\n2024-01-02,B,Squat,100,5\nn'importe quoi\n2024-13-40,C,Squat,1,1\n2999-01-01,D,Squat,1,1\n2024-01-03,E,Squat,999999,5\n");
        assert_eq!((l.seances.iter().map(|s| s.nom.as_str()).collect::<Vec<_>>(), l.ignorees), (vec!["B", "E"], 5));
        let t = "Date;Séance;Durée\n2024-01-02;Épaules;45\n";
        let u16: Vec<u8> = [0xFF, 0xFE].into_iter().chain(t.encode_utf16().flat_map(u16::to_le_bytes)).collect();
        let ancien: Vec<u8> = t.chars().map(|c| c as u8).collect();
        for o in [[b"\xEF\xBB\xBF", t.as_bytes()].concat(), u16, ancien] { let l = lu(&texte(&o)); assert_eq!((l.seances[0].nom.as_str(), l.seances[0].minutes), ("Épaules", 45.0)); }
        for t in ["", "bonjour", "Nom;Prix\nPain;1\n", "{}", "[1,2]", "{\"a\":", "\u{0}\u{1}\"\"\""] { assert!(lire_texte(t, false).is_err(), "{t}"); }
    }
    #[test]
    fn gros_fichier() {
        let mut t = String::from("Date,Workout,Exercise,Weight (kg),Reps\n");
        for i in 0..200_000 { t += &format!("20{:02}-{:02}-{:02} 18:00:00,Séance,Ex {},{},8\n", 10 + i / 20_000, 1 + i / 1000 % 12, 1 + i / 100 % 28, i % 6, 40 + i % 60); }
        let d = std::time::Instant::now();
        assert!(lu(&t).seances.len() > 1000 && d.elapsed().as_secs() < 20, "{:?}", d.elapsed());
        // Un guillemet ouvert à chaque ligne : lent, mais sans se bloquer.
        let t = format!("Date,Workout,Exercise,Reps\n{}", "2024-01-01,\"A,B,5\n".repeat(20_001));
        let d = std::time::Instant::now();
        assert!(lire_texte(&t, false).is_err() || d.elapsed().as_secs() < 20);
    }
    #[test]
    fn nombres_et_durees() {
        for (t, r) in [("62,5", 62.5), ("1 250,5", 1250.5), ("1,250.5", 1250.5), ("1.250,5", 1250.5), ("1,250", 1250.0), ("0", 0.0), ("80.0 kg", 80.0)] { assert_eq!(nombre(t).unwrap().0, r, "{t}"); }
        assert!(nombre("").is_none() && nombre("lourd").is_none() && nombre("135 lbs").unwrap().1 == Some(true));
        for (t, r) in [("1h 5m", 65.0), ("1h30", 90.0), ("45min", 45.0), ("45", 45.0), ("3600", 60.0), ("1:05:00", 65.0), ("5400s", 90.0), ("1 h 10 min", 70.0)] { assert_eq!(duree(t, None), Some(r), "{t}"); }
    }
}
