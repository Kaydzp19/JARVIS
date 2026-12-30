//! L'état du PC, lu en vrai. Une valeur illisible reste absente : rien n'est inventé.

use crate::programmes::{commande, Programme};
use serde::Serialize;
use sysinfo::{Disks, System};

#[derive(Debug, Clone, Serialize, Default)]
pub struct Mesure {
    pub processeur: f32,
    pub memoire_utilisee: u64,
    pub memoire_totale: u64,
    pub disques: Vec<Disque>,
    pub carte: Option<Carte>,
    pub allume_depuis_s: u64,
}
#[derive(Debug, Clone, Serialize)]
pub struct Disque {
    pub nom: String,
    pub total: u64,
    pub libre: u64,
}
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Carte {
    pub nom: String,
    pub charge: Option<f32>,
    pub temperature: Option<f32>,
    pub memoire_utilisee_mo: Option<f32>,
    pub memoire_totale_mo: Option<f32>,
    pub watts: Option<f32>,
}

/// La mémoire totale de la carte graphique, en octets.
pub fn memoire_carte() -> Option<u64> { carte()?.memoire_totale_mo.map(|m| (m as f64 * 1_048_576.0) as u64) }

pub struct Telemetrie {
    s: System,
    disques: Disks,
}

impl Default for Telemetrie {
    fn default() -> Self {
        let mut s = System::new();
        s.refresh_cpu_usage();
        Telemetrie { s, disques: Disks::new_with_refreshed_list() }
    }
}

impl Telemetrie {
    /// La charge du processeur est la moyenne depuis la lecture d'avant.
    pub fn lire(&mut self) -> Mesure {
        self.s.refresh_cpu_usage();
        self.s.refresh_memory();
        self.disques.refresh(true);
        let mut disques: Vec<Disque> = self.disques.iter().filter(|d| !d.is_removable() && d.total_space() > 0)
            .map(|d| Disque { nom: d.mount_point().to_string_lossy().trim_end_matches('\\').to_string(), total: d.total_space(), libre: d.available_space() }).collect();
        disques.sort_by(|a, b| a.nom.cmp(&b.nom));
        Mesure {
            processeur: self.s.global_cpu_usage(),
            memoire_utilisee: self.s.used_memory(),
            memoire_totale: self.s.total_memory(),
            disques,
            carte: carte(),
            allume_depuis_s: System::uptime(),
        }
    }
}

fn carte() -> Option<Carte> {
    let s = commande(Programme::NvidiaSmi, &["--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw", "--format=csv,noheader,nounits"])?.output().ok()?;
    s.status.success().then(|| lire_carte(&String::from_utf8_lossy(&s.stdout))).flatten()
}
fn lire_carte(t: &str) -> Option<Carte> {
    let v: Vec<&str> = t.lines().next()?.split(',').map(str::trim).collect();
    let n = |i: usize| v.get(i).and_then(|x| x.parse::<f32>().ok());
    (v.len() >= 6).then(|| Carte { nom: v[0].into(), charge: n(1), temperature: n(2), memoire_utilisee_mo: n(3), memoire_totale_mo: n(4), watts: n(5) })
}

/// La place libre sur le disque qui contient ce dossier.
pub fn libre(p: &std::path::Path) -> Option<u64> {
    let vrai = std::fs::canonicalize(p).ok()?;
    let vrai = std::path::PathBuf::from(vrai.to_string_lossy().trim_start_matches(r"\\?\"));
    let d = Disks::new_with_refreshed_list();
    d.iter().filter(|d| vrai.starts_with(d.mount_point())).max_by_key(|d| d.mount_point().as_os_str().len()).map(|d| d.available_space())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn carte_graphique() {
        let c = lire_carte("NVIDIA GeForce RTX 5070, 12, 41, 1830, 12227, [N/A]\n").unwrap();
        assert_eq!((c.charge, c.temperature, c.watts), (Some(12.0), Some(41.0), None));
        assert_eq!(lire_carte("erreur"), None);
    }
    #[test]
    fn lecture_reelle() {
        let m = Telemetrie::default().lire();
        assert!(m.memoire_totale > 0 && m.memoire_utilisee <= m.memoire_totale);
    }
}
