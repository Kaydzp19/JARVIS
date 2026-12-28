//! Jetons et mots de passe d'application : dans le Gestionnaire d'identification Windows, jamais dans un fichier.
//! L'IA n'y a aucun accès : ce n'est pas une [`crate::Action`].

use crate::{Evenement, Mains, Refus};

/// Le nom montré par Windows (Gestionnaire d'identification > Informations d'identification génériques).
fn cible(nom: &str) -> String { format!("JARVIS 0.2/{nom}") }
/// Celui de la 0.1 : lu une fois, quand Kayd reprend ses données. Jamais modifié.
fn ancienne(nom: &str) -> String { format!("JARVIS/{nom}") }

impl Mains {
    /// Le nom du secret chez Windows. Dans les essais (option jamais compilée dans l'application) : un par dossier, ils tournent en même temps.
    fn cible(&self, nom: &str) -> String {
        if cfg!(feature = "essais") { format!("{}@{}", cible(nom), crate::empreinte_texte(&self.dossiers().racine.to_string_lossy())) } else { cible(nom) }
    }
    pub fn secret_garder(&self, nom: &str, valeur: &str) -> Result<(), Refus> {
        // La limite de Windows. Un secret coupé ne servirait à rien.
        if valeur.is_empty() || valeur.len() > 2560 { return Err(Refus::de("Ce secret n'a pas la bonne taille.")); }
        self.secret_ranger(&self.cible(nom), valeur)?;
        self.journal.ecrire(Evenement::Note { quoi: format!("secret rangé dans Windows : {nom}") });
        Ok(())
    }
    pub fn secret_lire(&self, nom: &str) -> Option<String> { self.secret_sortir(&self.cible(nom)) }
    /// Recopie un secret de la 0.1, s'il existe et s'il n'a pas déjà été redonné. Vrai : recopié.
    pub fn secret_reprendre(&self, nom: &str) -> bool {
        self.secret_lire(nom).is_none() && self.secret_sortir(&ancienne(nom)).is_some_and(|v| self.secret_garder(nom, &v).is_ok())
    }
    pub fn secret_oublier(&self, nom: &str) -> Result<(), Refus> {
        if self.secret_lire(nom).is_none() { return Ok(()); }
        self.secret_jeter(&self.cible(nom))?;
        self.journal.ecrire(Evenement::Note { quoi: format!("secret retiré de Windows : {nom}") });
        Ok(())
    }
}

#[cfg(windows)]
mod magasin {
    use super::*;
    use windows::core::{HSTRING, PCWSTR, PWSTR};
    use windows::Win32::Security::Credentials::{CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC};

    impl Mains {
        pub(super) fn secret_ranger(&self, cible: &str, valeur: &str) -> Result<(), Refus> {
            let (c, u) = (HSTRING::from(cible), HSTRING::from("JARVIS"));
            // LOCAL_MACHINE : reste sur ce PC, ne part pas avec un profil itinérant.
            let x = CREDENTIALW { Type: CRED_TYPE_GENERIC, TargetName: PWSTR(c.as_ptr() as *mut _), UserName: PWSTR(u.as_ptr() as *mut _), CredentialBlobSize: valeur.len() as u32, CredentialBlob: valeur.as_ptr() as *mut u8, Persist: CRED_PERSIST_LOCAL_MACHINE, ..Default::default() };
            // SAFETY : tous les pointeurs vivent jusqu'à la fin de l'appel, qui ne fait que les lire.
            unsafe { CredWriteW(&x, 0) }.map_err(|_| Refus::de("Windows refuse de ranger ce secret."))
        }
        pub(super) fn secret_sortir(&self, cible: &str) -> Option<String> {
            let (c, mut p) = (HSTRING::from(cible), std::ptr::null_mut());
            // SAFETY : en cas de succès, Windows rend un bloc valide, copié ici puis rendu.
            unsafe {
                CredReadW(PCWSTR(c.as_ptr()), CRED_TYPE_GENERIC, None, &mut p).ok()?;
                let x = &*p;
                let v = if x.CredentialBlob.is_null() { None } else { String::from_utf8(std::slice::from_raw_parts(x.CredentialBlob, x.CredentialBlobSize as usize).to_vec()).ok() };
                CredFree(p as *const _);
                v
            }
        }
        pub(super) fn secret_jeter(&self, cible: &str) -> Result<(), Refus> {
            let c = HSTRING::from(cible);
            // SAFETY : le nom vit jusqu'à la fin de l'appel.
            unsafe { CredDeleteW(PCWSTR(c.as_ptr()), CRED_TYPE_GENERIC, None) }.map_err(|_| Refus::de("Windows refuse de retirer ce secret."))
        }
    }
}
/// Ailleurs que sous Windows (essais) : en mémoire seulement, rien sur le disque.
#[cfg(not(windows))]
mod magasin {
    use super::*;
    use std::{collections::HashMap, path::PathBuf, sync::{LazyLock, Mutex}};
    static TOUS: LazyLock<Mutex<HashMap<(PathBuf, String), String>>> = LazyLock::new(Mutex::default);
    impl Mains {
        fn ou(&self, c: &str) -> (PathBuf, String) { (self.dossiers().racine.clone(), c.into()) }
        pub(super) fn secret_ranger(&self, c: &str, v: &str) -> Result<(), Refus> { TOUS.lock().unwrap().insert(self.ou(c), v.into()); Ok(()) }
        pub(super) fn secret_sortir(&self, c: &str) -> Option<String> { TOUS.lock().unwrap().get(&self.ou(c)).cloned() }
        pub(super) fn secret_jeter(&self, c: &str) -> Result<(), Refus> { TOUS.lock().unwrap().remove(&self.ou(c)); Ok(()) }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn un_secret_se_range_se_lit_et_s_oublie_sans_toucher_au_disque() {
        let d = tempfile::tempdir().unwrap();
        let m = crate::Mains::ouvrir(crate::Dossiers { racine: d.path().into() });
        let nom = format!("essai {}", std::process::id());
        assert_eq!(m.secret_lire(&nom), None);
        m.secret_garder(&nom, "jeton-é-123").unwrap();
        m.secret_garder(&nom, "jeton-é-456").unwrap();
        assert_eq!(m.secret_lire(&nom).as_deref(), Some("jeton-é-456"));
        assert!(m.secret_garder(&nom, &"x".repeat(2561)).is_err() && m.secret_garder(&nom, "").is_err());
        fn cherche(d: &std::path::Path) -> bool { std::fs::read_dir(d).unwrap().flatten().any(|e| if e.path().is_dir() { cherche(&e.path()) } else { std::fs::read(e.path()).unwrap().windows(9).any(|w| w == "jeton-é".as_bytes()) }) }
        assert!(!cherche(d.path()), "jamais dans un fichier ni au journal");
        m.secret_oublier(&nom).unwrap();
        m.secret_oublier(&nom).unwrap();
        assert_eq!(m.secret_lire(&nom), None);
    }
}
