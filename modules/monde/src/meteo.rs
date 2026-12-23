//! La météo d'Open-Meteo (données sous licence CC BY 4.0, usage personnel gratuit). Seule la position de la ville est envoyée.

use coeur::Panne;
use reqwest::{Client, Url};
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Ville { pub nom: String, pub pays: String, pub lat: f64, pub lon: f64 }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Heure { pub quand: String, pub temp: f64, pub pluie: f64, pub code: u32 }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Jour { pub jour: String, pub min: f64, pub max: f64, pub pluie: f64, pub code: u32, pub lever: String, pub coucher: String }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Meteo { pub temp: f64, pub ressenti: f64, pub vent: f64, pub code: u32, pub heures: Vec<Heure>, pub jours: Vec<Jour> }

async fn json(http: &Client, u: Url) -> Result<Value, Panne> {
    let r = http.get(u).send().await.map_err(|_| Panne::de("La météo ne répond pas."))?;
    let v: Value = r.json().await.map_err(|_| Panne::de("Réponse de la météo illisible."))?;
    if v["error"] == true { return Err(Panne::de("Open-Meteo refuse pour l'instant (trop de demandes aujourd'hui).")); }
    Ok(v)
}
pub async fn villes(http: &Client, base: &str, nom: &str) -> Result<Vec<Ville>, Panne> {
    let nom: String = nom.trim().chars().take(80).collect();
    if nom.chars().count() < 2 { return Err(Panne::de("Écris le nom de ta ville.")); }
    let u = Url::parse_with_params(&format!("{base}/v1/search"), [("name", nom.as_str()), ("count", "6"), ("language", "fr"), ("format", "json")]).map_err(|_| Panne::de("Nom de ville impossible."))?;
    let v = json(http, u).await?;
    Ok(v["results"].as_array().into_iter().flatten().filter_map(|x| Some(Ville { nom: x["name"].as_str()?.into(), pays: [x["admin1"].as_str(), x["country"].as_str()].into_iter().flatten().collect::<Vec<_>>().join(", "), lat: x["latitude"].as_f64()?, lon: x["longitude"].as_f64()? })).collect())
}
pub async fn lire(http: &Client, base: &str, v: &Ville) -> Result<Meteo, Panne> {
    // Deux décimales : un kilomètre environ. La météo n'a pas besoin de mieux.
    let u = Url::parse_with_params(&format!("{base}/v1/forecast"), [("latitude", format!("{:.2}", v.lat)), ("longitude", format!("{:.2}", v.lon)), ("current", "temperature_2m,apparent_temperature,wind_speed_10m,weather_code".into()),
        ("hourly", "temperature_2m,precipitation_probability,weather_code".into()), ("daily", "temperature_2m_min,temperature_2m_max,precipitation_probability_max,weather_code,sunrise,sunset".into()), ("timezone", "auto".into()), ("forecast_days", "7".into())]).map_err(|_| Panne::de("Adresse de la météo impossible."))?;
    comprendre(&json(http, u).await?).ok_or(Panne::de("Réponse de la météo incomplète."))
}
fn comprendre(v: &Value) -> Option<Meteo> {
    let (c, h, d) = (&v["current"], &v["hourly"], &v["daily"]);
    let n = |x: &Value| x.as_f64().unwrap_or(0.0);
    let maintenant = c["time"].as_str()?.get(..13)?;
    let heures = h["time"].as_array()?.iter().enumerate().filter(|(_, t)| t.as_str().is_some_and(|t| t >= maintenant)).take(24).filter_map(|(i, t)| Some(Heure { quand: t.as_str()?.get(11..16)?.into(), temp: h["temperature_2m"][i].as_f64()?, pluie: n(&h["precipitation_probability"][i]), code: n(&h["weather_code"][i]) as u32 })).collect();
    let jours = d["time"].as_array()?.iter().enumerate().filter_map(|(i, t)| Some(Jour { jour: t.as_str()?.into(), min: d["temperature_2m_min"][i].as_f64()?, max: d["temperature_2m_max"][i].as_f64()?, pluie: n(&d["precipitation_probability_max"][i]), code: n(&d["weather_code"][i]) as u32,
        lever: d["sunrise"][i].as_str().and_then(|t| t.get(11..16)).unwrap_or("").into(), coucher: d["sunset"][i].as_str().and_then(|t| t.get(11..16)).unwrap_or("").into() })).collect();
    Some(Meteo { temp: c["temperature_2m"].as_f64()?, ressenti: c["apparent_temperature"].as_f64()?, vent: n(&c["wind_speed_10m"]), code: n(&c["weather_code"]) as u32, heures, jours })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn a_partir_de_maintenant() {
        let m = comprendre(&json!({ "current": { "time": "2026-03-02T14:15", "temperature_2m": 12.3, "apparent_temperature": 10.0, "wind_speed_10m": 8, "weather_code": 61 },
            "hourly": { "time": ["2026-03-02T13:00", "2026-03-02T14:00", "2026-03-02T15:00"], "temperature_2m": [11, 12, 13], "precipitation_probability": [0, null, 80], "weather_code": [0, 1, 61] },
            "daily": { "time": ["2026-03-02"], "temperature_2m_min": [5], "temperature_2m_max": [14], "precipitation_probability_max": [80], "weather_code": [61], "sunrise": ["2026-03-02T07:20"], "sunset": ["2026-03-02T18:35"] } })).unwrap();
        assert_eq!((m.heures.len(), m.heures[0].quand.as_str(), m.jours[0].coucher.as_str()), (2, "14:00", "18:35"));
        assert!(comprendre(&json!({})).is_none());
    }
}
