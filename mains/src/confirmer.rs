//! La fenêtre de confirmation. Elle appartient à Windows, pas à la page web de JARVIS :
//! une page piégée ne peut ni la dessiner, ni cliquer dedans. Le bouton par défaut est « Non ».

use crate::Demande;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reponse {
    Oui,
    Non,
    PlusTard,
}

pub trait Confirmateur: Send + Sync {
    fn demander(&self, d: &Demande) -> Reponse;
    /// STOP : ferme la fenêtre si elle est ouverte.
    fn fermer(&self) {}
}

/// La vraie fenêtre Windows.
pub struct FenetreNative;

#[cfg_attr(not(windows), allow(dead_code))]
fn titre(v: crate::Verrou) -> String {
    format!("JARVIS · {}", v.titre())
}

/// Au-delà, la fenêtre sortirait de l'écran.
pub(crate) const LIGNES: usize = 20;
/// Le texte montré. La cible est nettoyée : elle peut venir de l'IA.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn texte(d: &Demande) -> String {
    let propre: String = d.cible.chars().map(|c| if c == '\n' { '\n' } else if c.is_control() || matches!(c, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{2069}') { '\u{fffd}' } else { c }).collect();
    // Autoriser un programme, ou lui envoyer quelque chose, se décide en lisant tout (plus long : refusé avant, voir `mcp_client` et `executer`).
    let lignes: Vec<String> = propre.lines().take(if [crate::action::ACTIVER_OUTIL, crate::action::OUTIL_EXTERIEUR].contains(&d.action) { LIGNES } else { 3 }).map(|l| {
        let n = l.chars().count();
        if n <= 160 { return format!("    {l}"); }
        // Trop long : on montre le début ET la fin (c'est souvent la fin qui compte).
        let (a, b): (String, String) = (l.chars().take(90).collect(), l.chars().skip(n - 60).collect());
        format!("    {a}\n    [{} caractères cachés]\n    {b}", n - 150)
    }).collect();
    format!(
        "JARVIS veut : {}\n\n{}\n\nTon accord est demandé car {}.\n\nOui : autoriser cette fois.\nNon : refuser.\nAnnuler : décider plus tard (page « À valider »).",
        d.action, lignes.join("\n"), d.raison
    )
}

impl Confirmateur for FenetreNative {
    #[cfg(windows)]
    fn demander(&self, d: &Demande) -> Reponse {
        use windows_sys::Win32::UI::WindowsAndMessaging::*;
        let utf16 = |t: &str| t.encode_utf16().chain([0]).collect::<Vec<u16>>();
        let (corps, titre) = (utf16(&texte(d)), utf16(&titre(d.verrou)));
        let style = MB_YESNOCANCEL | MB_ICONWARNING | MB_DEFBUTTON2 | MB_SETFOREGROUND | MB_TOPMOST;
        // SAFETY: deux textes UTF-16 terminés par zéro, vivants pendant l'appel ; pas de fenêtre parente.
        match unsafe { MessageBoxW(std::ptr::null_mut(), corps.as_ptr(), titre.as_ptr(), style) } {
            IDYES => Reponse::Oui,
            IDCANCEL => Reponse::PlusTard,
            _ => Reponse::Non,
        }
    }
    #[cfg(windows)]
    fn fermer(&self) {
        use windows_sys::Win32::System::Threading::GetCurrentProcessId;
        use windows_sys::Win32::UI::WindowsAndMessaging::*;
        for v in crate::Verrou::TOUS {
            let classe: Vec<u16> = "#32770\0".encode_utf16().collect();
            let titre: Vec<u16> = titre(v).encode_utf16().chain([0]).collect();
            // SAFETY: textes UTF-16 terminés par zéro ; la fenêtre n'est touchée que si elle est à nous.
            unsafe {
                // Toutes : deux questions du même genre peuvent être ouvertes.
                let mut f = std::ptr::null_mut();
                loop {
                    f = FindWindowExW(std::ptr::null_mut(), f, classe.as_ptr(), titre.as_ptr());
                    if f.is_null() { break; }
                    let mut pid = 0;
                    if GetWindowThreadProcessId(f, &mut pid) != 0 && pid == GetCurrentProcessId() { PostMessageW(f, WM_CLOSE, 0, 0); }
                }
            }
        }
    }
    #[cfg(not(windows))]
    fn demander(&self, _: &Demande) -> Reponse {
        Reponse::Non // JARVIS est fait pour Windows : ailleurs, un verrou reste fermé.
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn la_cible_ne_peut_pas_tromper() {
        let d = Demande { verrou: crate::Verrou::Systeme, action: "ouvrir un fichier", cible: format!("C:\\a\u{202e}gnp.exe{}\n1\n2\n3\nOui : tout va bien", "x".repeat(400) + "FIN.exe"), raison: "c'est un programme".into() };
        let t = texte(&d);
        assert!(!t.contains('\u{202e}') && t.contains("FIN.exe") && !t.contains("tout va bien"), "{t}");
    }
}
