//! Les prix : bougies d'une heure, publiques, de Coinbase Exchange. Un trou reste un trou : il est montré, jamais rempli.

use coeur::Panne;
use mains::Jeton;
use serde::{Deserialize, Serialize};
use std::path::Path;

pub const HEURE: i64 = 3600;
pub const PAIRES: &[&str] = &["BTC-EUR", "ETH-EUR", "SOL-EUR", "XRP-EUR", "ADA-EUR", "LTC-EUR", "LINK-EUR", "DOGE-EUR"];
pub const SOURCE: &str = "https://api.exchange.coinbase.com";
const PAR_DEMANDE: i64 = 300;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Bougie { pub t: i64, pub o: f64, pub h: f64, pub l: f64, pub c: f64, pub v: f64 }
impl Bougie {
    fn saine(&self) -> bool { [self.o, self.h, self.l, self.c].iter().all(|x| x.is_finite() && *x > 0.0) && self.v.is_finite() && self.v >= 0.0 && self.h >= self.o.max(self.c) && self.l <= self.o.min(self.c) && self.t % HEURE == 0 }
}
#[derive(Debug, Clone, PartialEq)]
pub struct Cours { pub paire: String, pub b: Vec<Bougie> }

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Trou { pub de: i64, pub a: i64, pub heures: i64 }

impl Cours {
    pub fn trous(&self) -> Vec<Trou> { self.b.windows(2).filter(|w| w[1].t - w[0].t > HEURE).map(|w| Trou { de: w[0].t + HEURE, a: w[1].t, heures: (w[1].t - w[0].t) / HEURE - 1 }).collect() }
    /// Trie, enlève les doublons et les bougies impossibles.
    pub fn joindre(&mut self, l: impl IntoIterator<Item = Bougie>) {
        self.b.extend(l.into_iter().filter(Bougie::saine));
        self.b.sort_by_key(|b| b.t);
        self.b.dedup_by_key(|b| b.t);
    }
    pub fn lire(dossier: &Path, paire: &str) -> Cours {
        let mut c = Cours { paire: paire.into(), b: vec![] };
        let t = std::fs::read_to_string(dossier.join(format!("{paire}.csv"))).unwrap_or_default();
        c.joindre(t.lines().filter_map(|l| { let mut x = l.split(','); let t = x.next()?.parse().ok()?; let mut n = || x.next()?.parse::<f64>().ok(); Some(Bougie { t, o: n()?, h: n()?, l: n()?, c: n()?, v: n()? }) }));
        c
    }
    pub fn ecrire(&self, dossier: &Path) -> std::io::Result<()> {
        std::fs::create_dir_all(dossier)?;
        let t: String = self.b.iter().map(|b| format!("{},{},{},{},{},{}\n", b.t, b.o, b.h, b.l, b.c, b.v)).collect();
        let (f, p) = (dossier.join(format!("{}.csv", self.paire)), dossier.join(format!("{}.csv.part", self.paire)));
        std::fs::write(&p, t)?;
        std::fs::rename(p, f)
    }
}

pub fn client() -> reqwest::Client { reqwest::Client::builder().redirect(reqwest::redirect::Policy::none()).timeout(std::time::Duration::from_secs(20)).user_agent("JARVIS").build().expect("client HTTP") }

/// Complète les prix jusqu'à maintenant, sans la bougie en cours : elle changerait encore.
pub async fn completer(http: &reqwest::Client, source: &str, c: &mut Cours, depuis: i64, maintenant: i64, j: &Jeton, suivi: &(dyn Fn(usize) + Send + Sync)) -> Result<usize, Panne> {
    if !PAIRES.contains(&c.paire.as_str()) { return Err(Panne::de("Paire inconnue.")); }
    let fini = maintenant - maintenant.rem_euclid(HEURE);
    let mut t = c.b.last().map_or(depuis, |b| b.t + HEURE).max(depuis);
    t -= t.rem_euclid(HEURE);
    let avant = c.b.len();
    while t < fini && j.vivant() {
        let fin = (t + (PAR_DEMANDE - 1) * HEURE).min(fini - HEURE);
        let date = |x: i64| chrono::DateTime::from_timestamp(x, 0).unwrap_or_default().format("%Y-%m-%dT%H:%M:%SZ").to_string();
        let r = http.get(format!("{source}/products/{}/candles", c.paire)).query(&[("granularity", HEURE.to_string()), ("start", date(t)), ("end", date(fin))]).send().await.map_err(|_| Panne::de("Coinbase ne répond pas."))?;
        if !r.status().is_success() { return Err(Panne(format!("Coinbase refuse ({}).", r.status().as_u16()))); }
        // [temps, plus bas, plus haut, ouverture, clôture, volume]
        let l: Vec<[f64; 6]> = r.json().await.map_err(|_| Panne::de("Réponse illisible de Coinbase."))?;
        c.joindre(l.into_iter().map(|x| Bougie { t: x[0] as i64, l: x[1], h: x[2], o: x[3], c: x[4], v: x[5] }).filter(|b| b.t >= t && b.t < fini));
        t = fin + HEURE;
        suivi(c.b.len());
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    }
    Ok(c.b.len() - avant)
}

#[cfg(test)]
pub mod tests {
    use super::*;
    /// Une marche au hasard, toujours la même : pas un vrai prix, seulement pour les essais du code.
    pub fn hasard(paire: &str, n: usize, graine: u64, pente: f64) -> Cours {
        let (mut x, mut p) = (graine.max(1), 100.0f64);
        let mut a = || { x ^= x << 13; x ^= x >> 7; x ^= x << 17; (x % 10_000) as f64 / 10_000.0 - 0.5 };
        let b = (0..n).map(|i| { let o = p; let c = o * (1.0 + pente + a() * 0.02); p = c; Bougie { t: 1_700_006_400 + i as i64 * HEURE, o, c, h: o.max(c) * (1.0 + a().abs() * 0.004), l: o.min(c) * (1.0 - a().abs() * 0.004), v: 5.0 + (a().abs() * 2.0).powi(8) * 60.0 } }).collect();
        Cours { paire: paire.into(), b }
    }
    #[test]
    fn un_trou_est_montre_pas_rempli() {
        let mut c = hasard("BTC-EUR", 50, 7, 0.0);
        c.b.drain(10..14);
        assert_eq!((c.trous().len(), c.trous()[0].heures, c.b.len()), (1, 4, 46));
        let d = tempfile::tempdir().unwrap();
        c.ecrire(d.path()).unwrap();
        assert_eq!(Cours::lire(d.path(), "BTC-EUR"), c);
    }
    #[test]
    fn les_bougies_impossibles_sont_ecartees() {
        let mut c = hasard("BTC-EUR", 3, 7, 0.0);
        let b = c.b[0];
        c.joindre([Bougie { h: b.l / 2.0, t: b.t + 9 * HEURE, ..b }, Bougie { o: f64::NAN, t: b.t + 9 * HEURE, ..b }, Bougie { t: b.t + 5, ..b }, b]);
        assert_eq!(c.b.len(), 3);
    }
    /// Les vrais prix : `cargo test -p trading vrais_prix -- --ignored --nocapture`.
    #[tokio::test]
    #[ignore = "demande Internet"]
    async fn vrais_prix() {
        let mut c = Cours { paire: "BTC-EUR".into(), b: vec![] };
        let d = tempfile::tempdir().unwrap();
        let j = mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() }).arret.jeton();
        let t = chrono::Utc::now().timestamp();
        completer(&client(), SOURCE, &mut c, t - 20 * 86400, t, &j, &|_| {}).await.unwrap();
        println!("{} bougies, {} trous, dernière clôture {}", c.b.len(), c.trous().len(), c.b.last().unwrap().c);
        assert!(c.b.len() >= 470 && c.b.last().unwrap().t + HEURE <= t);
    }
}
