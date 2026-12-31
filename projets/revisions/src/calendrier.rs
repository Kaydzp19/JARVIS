//! Où placer les séances dans l'agenda : seulement dans les blocs que Kayd a posés dans son calendrier de révisions.
//! Du code seul, sans réseau : on compare ce que JARVIS a écrit avec ce que l'agenda montre maintenant.

use crate::planning::{Etat, Seance, SEANCE};
use chrono::{DateTime, Duration, Local, NaiveDate};
use coeur::agenda::Rendez;
use std::collections::{BTreeMap, BTreeSet};

pub const CLE: &str = "revisions-";
/// Rien de scolaire dans l'agenda : il part chez Apple.
pub const TITRE: &str = "Séance JARVIS";

#[derive(Debug, Default, PartialEq)]
pub struct Changements {
    /// Déplacées par Kayd dans l'agenda : il a raison.
    pub deplacees: Vec<(u64, DateTime<Local>)>,
    /// Retirées par Kayd de l'agenda : elles n'y reviennent pas.
    pub refusees: Vec<u64>,
    pub retirer: Vec<Rendez>,
    pub poser: Vec<(u64, DateTime<Local>)>,
    /// Pas de bloc libre ce jour-là.
    pub sans_bloc: Vec<u64>,
}
fn numero(r: &Rendez) -> Option<u64> { r.uid.strip_prefix("jarvis-")?.strip_prefix(CLE)?.split('-').next()?.parse().ok() }

/// `calendrier` : tout ce qu'il y a dans le calendrier de révisions. `ailleurs` : les autres calendriers, seulement lus.
pub fn comparer(maintenant: DateTime<Local>, seances: &[Seance], poses: &BTreeMap<u64, DateTime<Local>>, refusees: &BTreeSet<u64>, calendrier: &[Rendez], ailleurs: &[Rendez]) -> Changements {
    let auj = maintenant.date_naive();
    let mut r = Changements::default();
    let (nous, blocs): (Vec<&Rendez>, Vec<&Rendez>) = calendrier.iter().partition(|x| x.a_nous());
    let blocs: Vec<&Rendez> = blocs.into_iter().filter(|b| !b.journee).collect();
    let mut jours: BTreeMap<u64, NaiveDate> = seances.iter().filter(|s| s.etat == Etat::Prevue).map(|s| (s.id, s.jour)).collect();
    let mut places: BTreeSet<u64> = BTreeSet::new();
    let mut pris: Vec<(DateTime<Local>, DateTime<Local>)> = ailleurs.iter().filter(|x| !x.journee).map(|x| (x.debut, x.fin)).collect();
    for x in nous {
        let Some(id) = numero(x) else { if !x.journee { pris.push((x.debut, x.fin)); } continue };
        let Some(jour) = jours.get(&id).copied() else { if x.fin > maintenant { r.retirer.push(x.clone()); } continue };
        if poses.get(&id).is_some_and(|p| *p != x.debut) && x.debut.date_naive() >= auj {
            if x.debut.date_naive() != jour { jours.insert(id, x.debut.date_naive()); }
            r.deplacees.push((id, x.debut));
        } else if x.debut.date_naive() != jour { r.retirer.push(x.clone()); continue; }
        places.insert(id);
        pris.push((x.debut, x.fin));
    }
    for id in poses.keys() { if jours.contains_key(id) && !places.contains(id) && !r.retirer.iter().any(|x| numero(x) == Some(*id)) { r.refusees.push(*id); } }
    let long = Duration::minutes(SEANCE as i64);
    let mut l: Vec<(&u64, &NaiveDate)> = jours.iter().filter(|(id, _)| !places.contains(id) && !refusees.contains(id) && !r.refusees.contains(id)).collect();
    l.sort_by_key(|x| (x.1, x.0));
    for (id, jour) in l {
        // De quart d'heure en quart d'heure dans chaque bloc du jour.
        let libre = blocs.iter().filter(|b| b.debut.date_naive() == *jour).flat_map(|b| (0..).map(move |k| b.debut + Duration::minutes(15 * k)).take_while(move |t| *t + long <= b.fin))
            .find(|t| *t >= maintenant && !pris.iter().any(|(a, b)| *t < *b && *a < *t + long));
        match libre { Some(t) => { pris.push((t, t + long)); r.poser.push((*id, t)); } None => r.sans_bloc.push(*id) }
    }
    r
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;
    fn t(j: u32, h: u32, m: u32) -> DateTime<Local> { Local.with_ymd_and_hms(2027, 1, j, h, m, 0).unwrap() }
    fn rdv(uid: &str, a: DateTime<Local>, b: DateTime<Local>) -> Rendez { Rendez { uid: uid.into(), titre: "x".into(), debut: a, fin: b, journee: false, adresse: format!("https://x/{uid}.ics"), etag: "\"1\"".into() } }
    fn s(id: u64, j: u32) -> Seance { Seance { id, jour: t(j, 0, 0).date_naive(), chapitre: "a".into(), controle: None, fixe: false, ouverte: false, etat: Etat::Prevue, note: None, confiance: None } }

    #[test]
    fn seulement_dans_mes_blocs() {
        let cal = [rdv("bloc", t(5, 17, 0), t(5, 19, 30)), rdv("court", t(6, 17, 0), t(6, 17, 45))];
        let autre = [rdv("dentiste", t(5, 17, 30), t(5, 18, 0))];
        let r = comparer(t(4, 12, 0), &[s(1, 5), s(2, 5), s(3, 6), s(4, 7)], &BTreeMap::new(), &BTreeSet::new(), &cal, &autre);
        assert_eq!((r.poser, r.sans_bloc), (vec![(1, t(5, 18, 0))], vec![2, 3, 4]));
    }
    #[test]
    fn mes_gestes_dans_l_agenda_priment() {
        let blocs = |d| rdv(&format!("bloc{d}"), t(d, 17, 0), t(d, 20, 0));
        let nous = |id: u64, a| rdv(&format!("jarvis-revisions-{id}-99"), a, a + Duration::hours(1));
        let poses: BTreeMap<u64, DateTime<Local>> = [(1, t(5, 17, 0)), (2, t(5, 18, 0)), (3, t(6, 17, 0)), (5, t(8, 17, 0))].into();
        // 1 : déplacée au 7 par Kayd. 2 : retirée par Kayd. 3 : le planning l'a mise au 8. 4 : n'existe plus.
        let cal = [blocs(5), blocs(6), blocs(7), blocs(8), nous(1, t(7, 10, 0)), nous(3, t(6, 17, 0)), nous(4, t(6, 18, 0)), nous(5, t(8, 17, 0))];
        let r = comparer(t(4, 12, 0), &[s(1, 5), s(2, 5), s(3, 8), s(5, 8)], &poses, &BTreeSet::new(), &cal, &[]);
        assert_eq!((r.deplacees, r.refusees), (vec![(1, t(7, 10, 0))], vec![2]));
        assert_eq!(r.retirer.iter().filter_map(numero).collect::<Vec<_>>(), [3, 4]);
        assert_eq!((r.poser, r.sans_bloc), (vec![(3, t(8, 18, 0))], vec![]));
        assert!(comparer(t(4, 12, 0), &[s(2, 5)], &BTreeMap::new(), &[2].into(), &[blocs(5)], &[]).poser.is_empty());
    }
}
