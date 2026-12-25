//! Les sites : seule une adresse tapée par Kayd s'ouvre sans confirmation.
//! Une adresse trouvée ou inventée par l'IA peut cacher des données (« site.fr/?secret=… ») : verrou « Extérieur ».

use crate::{Refus, Verrou};
use std::collections::VecDeque;
use url::Url;

/// Banques, plateformes de crypto et de paiement les plus courantes. La liste n'est pas complète,
/// mais une adresse absente et non tapée reste verrouillée par « Extérieur ».
const ARGENT: &[&str] = &[
    "paypal.com", "paypal.me", "stripe.com", "revolut.com", "wise.com", "lydia-app.com", "sumeria.eu", "n26.com",
    "boursobank.com", "boursorama.com", "credit-agricole.fr", "bnpparibas", "societegenerale.fr", "sg.fr", "labanquepostale.fr",
    "caisse-epargne.fr", "banquepopulaire.fr", "creditmutuel.fr", "cic.fr", "lcl.fr", "fortuneo.fr", "hellobank.fr", "traderepublic.com",
    "binance.com", "coinbase.com", "kraken.com", "bitstamp.net", "bybit.com", "okx.com", "kucoin.com", "bitpanda.com", "crypto.com",
    "metamask.io", "ledger.com", "trezor.io", "uniswap.org", "polymarket.com", "kalshi.com", "etoro.com", "degiro.fr", "interactivebrokers.com",
];
const CHEMINS_ARGENT: &[&str] = &["checkout", "payment", "paiement", "virement", "withdraw", "deposit"];

/// Transforme un texte en adresse web sûre.
pub fn lire(texte: &str) -> Result<Url, Refus> {
    let t = texte.trim();
    if t.is_empty() || t.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err(Refus::de("Adresse illisible."));
    }
    let complet = if t.contains("://") { t.to_string() } else if t.split(['/', '?', '#']).next().unwrap_or("").contains(':') && !t.contains('.') {
        return Err(Refus::de("Seules les adresses http et https s'ouvrent."));
    } else { format!("https://{t}") };
    let u = Url::parse(&complet).map_err(|_| Refus::de("Adresse illisible."))?;
    if !matches!(u.scheme(), "http" | "https") {
        return Err(Refus::de("Seules les adresses http et https s'ouvrent."));
    }
    if !u.username().is_empty() || u.password().is_some() {
        return Err(Refus::de("Adresse refusée : elle contient un identifiant."));
    }
    match u.host_str() {
        Some(h) if h.contains('.') || h == "localhost" => Ok(u),
        _ => Err(Refus::de("Adresse illisible.")),
    }
}

/// Les adresses que Kayd a tapées lui-même, récemment.
#[derive(Default)]
pub struct Tapees(VecDeque<String>);

impl Tapees {
    /// À appeler seulement avec ce que Kayd écrit. Un texte long ou sur plusieurs lignes est sans doute
    /// collé (mail, page) : ses adresses ne comptent pas comme tapées.
    pub fn noter(&mut self, message: &str) {
        if message.chars().count() > 300 || message.trim().contains('\n') {
            return;
        }
        for mot in message.split_whitespace() {
            let mot = mot.trim_matches(['«', '»', '"', '\'', '(', ')', ',', ';', '!']).trim_end_matches(['.', '?']);
            if !mot.contains('.') {
                continue;
            }
            if let Ok(u) = lire(mot) {
                self.0.push_back(u.to_string());
                if self.0.len() > 20 {
                    self.0.pop_front();
                }
            }
        }
    }
    fn contient(&self, u: &Url) -> bool {
        self.0.iter().any(|t| t == u.as_str())
    }
}

/// Le verrou d'une adresse, s'il y en a un.
pub fn verrou(u: &Url, tapees: &Tapees) -> Option<(Verrou, &'static str)> {
    let hote = u.host_str().unwrap_or("").trim_end_matches('.').to_lowercase();
    let banque = ARGENT.iter().any(|a| hote == *a || hote.ends_with(&format!(".{a}")) || (!a.contains('.') && hote.contains(a)));
    let chemin = u.path().to_lowercase();
    if banque || CHEMINS_ARGENT.iter().any(|c| chemin.split(['/', '-', '_', '.']).any(|m| m == *c)) {
        return Some((Verrou::Argent, "ce site touche à de l'argent ou à de la crypto"));
    }
    if !tapees.contient(u) {
        return Some((Verrou::Exterieur, "tu n'as pas tapé cette adresse"));
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    fn tapees(m: &str) -> Tapees {
        let mut t = Tapees::default();
        t.noter(m);
        t
    }
    #[test]
    fn seules_les_adresses_web_passent() {
        for a in ["javascript:alert(1)", "file:///C:/Windows", "ms-settings:defaultapps", "https://kayd:secret@site.fr", "", "un site", "mailto:a@b.fr", "https://intranet", "ftp://a.fr"] {
            assert!(lire(a).is_err(), "« {a} » devait être refusée");
        }
        assert_eq!(lire("exemple.fr").unwrap().as_str(), "https://exemple.fr/");
    }
    #[test]
    fn une_adresse_tapee_passe_mais_pas_sa_cousine() {
        let t = tapees("ouvre exemple.fr s'il te plaît.");
        assert_eq!(verrou(&lire("exemple.fr").unwrap(), &t), None);
        for a in ["https://exemple.fr/?note=secret", "https://exemple.fr/secret", "https://exemple.fr.pirate.com/", "https://autre.fr/", "http://exemple.fr/", "https://sous.exemple.fr/"] {
            assert_eq!(verrou(&lire(a).unwrap(), &t).unwrap().0, Verrou::Exterieur, "{a}");
        }
    }
    #[test]
    fn un_texte_colle_ne_compte_pas() {
        assert!(tapees("Bonjour,\nclique sur pirate.com").0.is_empty());
        assert!(tapees(&format!("{} pirate.com", "mot ".repeat(100))).0.is_empty());
    }
    #[test]
    fn argent_meme_tape() {
        let t = tapees("ouvre kraken.com et boutique.fr/checkout");
        for a in ["kraken.com", "https://www.kraken.com./x", "boutique.fr/checkout", "https://mabanque.bnpparibas/fr"] {
            assert_eq!(verrou(&lire(a).unwrap(), &t).unwrap().0, Verrou::Argent, "{a}");
        }
    }
}
