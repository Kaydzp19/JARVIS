//! Le mur de risque. Ces deux nombres sont dans le code : ni réglage, ni ordre, ni IA ne peut les changer.

/// Part du capital perdue si le stop est touché.
pub const PAR_TRADE: f64 = 0.005;
/// Perte d'une journée qui arrête tout jusqu'au lendemain.
pub const PAR_JOUR: f64 = 0.02;

/// Combien acheter, en euros. `Err` : le mur refuse.
/// `engage` : ce que les positions ouvertes perdraient si leur stop était touché. Il compte déjà dans la journée.
pub fn taille(capital: f64, debut_du_jour: f64, engage: f64, investi: f64, stop: f64) -> Result<f64, &'static str> {
    if ![capital, debut_du_jour, engage, investi, stop].iter().all(|x| x.is_finite()) || capital <= 0.0 || debut_du_jour <= 0.0 || engage < 0.0 || !(0.001..1.0).contains(&stop) { return Err("nombre impossible"); }
    let risque = capital * PAR_TRADE;
    let perdu = (debut_du_jour - capital).max(0.0);
    if perdu + engage + risque > debut_du_jour * PAR_JOUR + 1e-9 { return Err("limite du jour"); }
    // Jamais de levier : on n'achète pas plus que ce qu'on a.
    let libre = capital - investi;
    if libre <= 0.0 { return Err("tout est déjà investi"); }
    Ok((risque / stop).min(libre))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn un_trade_risque_un_demi_pour_cent() {
        let t = taille(10_000.0, 10_000.0, 0.0, 0.0, 0.05).unwrap();
        assert!((t * 0.05 - 50.0).abs() < 1e-9);
    }
    #[test]
    fn deux_pour_cent_par_jour_puis_plus_rien() {
        assert!(taille(9_800.0, 10_000.0, 0.0, 0.0, 0.05).is_err());
        assert!(taille(9_860.0, 10_000.0, 0.0, 0.0, 0.05).is_ok());
        assert!(taille(10_000.0, 10_000.0, 160.0, 0.0, 0.05).is_err(), "ce qui est déjà en jeu compte");
    }
    #[test]
    fn ni_levier_ni_nombre_truque() {
        assert_eq!(taille(10_000.0, 10_000.0, 0.0, 0.0, 0.002), Ok(10_000.0));
        assert!(taille(10_000.0, 10_000.0, 0.0, 10_000.0, 0.05).is_err());
        for s in [0.0, -1.0, 1.0, f64::NAN, f64::INFINITY] { assert!(taille(10_000.0, 10_000.0, 0.0, 0.0, s).is_err()); }
        assert!(taille(10_000.0, 10_000.0, -500.0, 0.0, 0.05).is_err() && taille(f64::NAN, 10_000.0, 0.0, 0.0, 0.05).is_err());
    }
}
