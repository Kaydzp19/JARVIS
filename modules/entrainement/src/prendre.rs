//! Prendre un gros fichier sur un clic de Kayd : adresse, taille et empreinte sont écrites dans le code. Une coupure ne fait
//! rien perdre : on repart de l'octet où l'on s'était arrêté, et l'empreinte de tout le fichier est vérifiée à la fin.

use crate::{Avance, Panne, ARRETE};
use mains::Jeton;
use sha2::{Digest, Sha256};
use std::io::{Read, Seek, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

#[derive(Debug, Clone)]
pub(crate) struct Fichier { pub nom: String, pub adresse: String, pub octets: u64, pub empreinte: String }

/// Les seuls sites d'où l'atelier prend quelque chose.
fn permise(u: &reqwest::Url) -> bool {
    let h = u.host_str().unwrap_or("");
    u.scheme() == "https" && ["huggingface.co", "hf.co", "github.com", "githubusercontent.com", "pytorch.org"].iter().any(|d| h == *d || h.ends_with(&format!(".{d}")))
}
pub(crate) fn present(d: &Path, f: &Fichier) -> bool { std::fs::metadata(d.join(&f.nom)).is_ok_and(|m| m.is_file() && m.len() == f.octets) }
pub(crate) fn hexa(h: Sha256) -> String { h.finalize().iter().map(|o| format!("{o:02x}")).collect() }
fn place<E>(_: E) -> Panne { Panne::de("Impossible d'écrire sur le disque : il est peut-être plein.") }

/// Un seul pour tous : les nombreux petits fichiers passent par la même connexion.
fn client() -> Result<reqwest::Client, Panne> {
    static C: std::sync::Mutex<Option<reqwest::Client>> = std::sync::Mutex::new(None);
    let mut c = C.lock().unwrap_or_else(|p| p.into_inner());
    if c.is_none() {
        *c = Some(reqwest::Client::builder().connect_timeout(Duration::from_secs(20)).read_timeout(Duration::from_secs(60)).user_agent("JARVIS")
            .redirect(reqwest::redirect::Policy::custom(|a| if a.previous().len() < 6 && permise(a.url()) { a.follow() } else { a.stop() })).build().map_err(|_| Panne::de("Windows refuse d'ouvrir une connexion."))?);
    }
    c.clone().ok_or(Panne::de("Windows refuse d'ouvrir une connexion."))
}

/// Ce qui est déjà arrivé, relu pour continuer l'empreinte.
async fn deja(p: PathBuf, max: u64, j: &Jeton) -> Result<(Sha256, u64), Panne> {
    let mut h = Sha256::new();
    let Ok(mut f) = std::fs::File::open(&p) else { return Ok((h, 0)) };
    let (mut n, mut bloc) = (0u64, vec![0u8; 4 << 20]);
    loop {
        let l = f.read(&mut bloc).map_err(place)?;
        if l == 0 { break; }
        n += l as u64;
        h.update(&bloc[..l]);
        if !j.vivant() { return Err(Panne::de(ARRETE)); }
        tokio::task::yield_now().await;
    }
    if n > max { let _ = std::fs::remove_file(&p); return Ok((Sha256::new(), 0)); }
    Ok((h, n))
}

/// `base` : ce qui est déjà fait avant ce fichier, pour une seule barre sur plusieurs fichiers.
pub(crate) async fn prendre(d: &Path, f: &Fichier, etape: &str, (base, total): (u64, u64), j: &Jeton, suivi: &(dyn Fn(Avance) + Sync)) -> Result<(), Panne> {
    if present(d, f) { return Ok(()); }
    let partiel = d.join(format!("{}.partiel", f.nom));
    std::fs::create_dir_all(partiel.parent().unwrap_or(d)).map_err(place)?;
    let http = client()?;
    let u = reqwest::Url::parse(&f.adresse).ok().filter(permise).ok_or(Panne::de("Adresse de téléchargement refusée."))?;
    let (mut h, mut n) = deja(partiel.clone(), f.octets, j).await?;
    let mut rate = 0;
    // Un fichier vide existe aussi : il n'y a rien à demander.
    if f.octets == 0 { std::fs::write(&partiel, b"").map_err(place)?; }
    while n < f.octets {
        let avant = n;
        // Une coupure n'arrête pas tout : on reprend tout seul, de plus en plus tard.
        match suite(&http, &u, &partiel, f, (&mut h, &mut n), j, &|n| suivi(Avance { etape: etape.into(), fait: base + n, total, ..Default::default() })).await {
            Ok(()) => {}
            Err(p) if p.0 == ARRETE || rate >= 5 || p.0.starts_with("Impossible") => return Err(p),
            Err(_) => {
                rate = if n > avant { 1 } else { rate + 1 };
                for _ in 0..(rate * 10) { if !j.vivant() { return Err(Panne::de(ARRETE)); } tokio::time::sleep(Duration::from_millis(200)).await; }
            }
        }
    }
    if hexa(h) != f.empreinte || n != f.octets { let _ = std::fs::remove_file(&partiel); return Err(Panne::de(format!("Le fichier « {} » reçu n'est pas le bon : il a été jeté. Réessaie.", f.nom))); }
    std::fs::rename(&partiel, d.join(&f.nom)).map_err(place)
}

async fn suite(http: &reqwest::Client, u: &reqwest::Url, partiel: &Path, f: &Fichier, (h, n): (&mut Sha256, &mut u64), j: &Jeton, suivi: &(dyn Fn(u64) + Sync)) -> Result<(), Panne> {
    let coupe = |_| Panne::de("Le téléchargement a été coupé. Réessaie : il reprendra où il en était.");
    let mut q = http.get(u.clone());
    if *n > 0 { q = q.header("Range", format!("bytes={n}-")); }
    let mut r = ou_stop(j, q.send()).await?.map_err(coupe)?;
    match r.status().as_u16() {
        206 => {}
        // Le site renvoie tout depuis le début.
        200 => { *h = Sha256::new(); *n = 0; }
        s => return Err(Panne::de(format!("Le site a répondu {s}. Réessaie plus tard."))),
    }
    // Pas « append » : Windows refuse alors de vider le fichier.
    let mut s = std::fs::OpenOptions::new().create(true).write(true).truncate(*n == 0).open(partiel).map_err(place)?;
    s.seek(std::io::SeekFrom::End(0)).map_err(place)?;
    while let Some(m) = ou_stop(j, r.chunk()).await?.map_err(coupe)? {
        if *n + m.len() as u64 > f.octets { let _ = s.set_len(0); (*h, *n) = (Sha256::new(), 0); return Err(Panne::de("Le fichier reçu est trop gros.")); }
        s.write_all(&m).map_err(place)?;
        h.update(&m);
        *n += m.len() as u64;
        suivi(*n);
    }
    s.sync_all().map_err(place)?;
    if *n < f.octets { return Err(Panne::de("Le téléchargement a été coupé. Réessaie : il reprendra où il en était.")); }
    Ok(())
}

/// Attend une réponse, ou STOP.
pub(crate) async fn ou_stop<T>(j: &Jeton, f: impl std::future::Future<Output = T>) -> Result<T, Panne> {
    tokio::pin!(f);
    loop {
        tokio::select! {
            r = &mut f => return Ok(r),
            _ = tokio::time::sleep(Duration::from_millis(150)) => if !j.vivant() { return Err(Panne::de(ARRETE)); }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    #[test]
    fn seulement_les_sites_prevus() {
        for (u, ok) in [("https://huggingface.co/x", true), ("https://us.aws.cdn.hf.co/x", true), ("https://release-assets.githubusercontent.com/x", true), ("https://download-r2.pytorch.org/x", true), ("http://github.com/x", false), ("https://github.com.pirate.fr/x", false), ("https://pirate-hf.co/x", false)] { assert_eq!(permise(&reqwest::Url::parse(u).unwrap()), ok, "{u}"); }
    }
    /// Un faux site qui coupe au milieu, puis donne la suite demandée : le fichier entier est le bon.
    #[tokio::test]
    async fn reprend_apres_une_coupure() {
        let tout: Vec<u8> = (0..200_000u32).map(|i| (i % 251) as u8).collect();
        let s = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let u = reqwest::Url::parse(&format!("http://{}/x", s.local_addr().unwrap())).unwrap();
        let t = tout.clone();
        tokio::spawn(async move {
            loop {
                let (mut c, _) = s.accept().await.unwrap();
                let mut b = vec![0; 4000];
                let k = c.read(&mut b).await.unwrap();
                let q = String::from_utf8_lossy(&b[..k]).to_lowercase();
                let de: usize = q.split("range: bytes=").nth(1).and_then(|x| x.split('-').next()).and_then(|x| x.parse().ok()).unwrap_or(0);
                let tete = if de == 0 { format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n", t.len()) } else { format!("HTTP/1.1 206 Partial Content\r\nContent-Length: {}\r\n\r\n", t.len() - de) };
                let _ = c.write_all(tete.as_bytes()).await;
                let _ = c.write_all(&t[de..(de + 90_000).min(t.len())]).await;
            }
        });
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("x.partiel");
        let f = Fichier { nom: "x".into(), adresse: String::new(), octets: tout.len() as u64, empreinte: String::new() };
        let (http, j) = (reqwest::Client::builder().no_proxy().build().unwrap(), mains::Arret::default().jeton());
        let mut tours = 0;
        loop {
            // Comme après une fermeture : l'empreinte est refaite depuis ce qui est sur le disque.
            let (mut h, mut n) = deja(p.clone(), f.octets, &j).await.unwrap();
            assert_eq!(n, (tours * 90_000).min(tout.len() as u64));
            tours += 1;
            if suite(&http, &u, &p, &f, (&mut h, &mut n), &j, &|_| {}).await.is_ok() {
                assert_eq!(hexa(h), hexa(Sha256::new_with_prefix(&tout)));
                break;
            }
        }
        assert!(tours == 3 && std::fs::read(&p).unwrap() == tout);
    }
}
