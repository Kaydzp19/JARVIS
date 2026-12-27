//! Le vrai écran. Windows décrit lui-même chaque bouton (UI Automation) : l'IA ne peut pas mentir sur ce qui est cliqué.

use super::{juger, Ecran, Element, Fenetre, Photo, Rect, Role, Touche};
use crate::{Arret, Refus};
use std::cell::RefCell;
use std::sync::mpsc;
use std::time::Duration;
use windows::core::{w, Interface, BOOL, PCWSTR, PWSTR};
use windows::Win32::Foundation::*;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::Security::*;
use windows::Win32::System::Com::*;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::*;
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::*;
use windows::Win32::UI::HiDpi::*;
use windows::Win32::UI::Input::KeyboardAndMouse::*;
use windows::Win32::UI::WindowsAndMessaging::*;

const TROP: i32 = 150;

/// Le lecteur d'écran de Windows, un par fil.
struct Lecteur { uia: IUIAutomation, requete: IUIAutomationCacheRequest, cliquables: IUIAutomationCondition, tout: IUIAutomationCondition }
#[allow(non_upper_case_globals)] // les noms viennent de Windows
fn role(genre: UIA_CONTROLTYPE_ID, page_ecrite: bool) -> Role {
    match genre {
        UIA_ButtonControlTypeId | UIA_SplitButtonControlTypeId => Role::Bouton,
        UIA_HyperlinkControlTypeId => Role::Lien,
        UIA_EditControlTypeId => Role::Champ,
        UIA_DocumentControlTypeId if page_ecrite => Role::Champ,
        UIA_CheckBoxControlTypeId | UIA_RadioButtonControlTypeId => Role::Case,
        UIA_TabItemControlTypeId => Role::Onglet,
        UIA_MenuItemControlTypeId => Role::Menu,
        UIA_ListItemControlTypeId | UIA_TreeItemControlTypeId | UIA_DataItemControlTypeId | UIA_ComboBoxControlTypeId => Role::Liste,
        _ => Role::Autre,
    }
}

thread_local! { static LECTEUR: RefCell<Option<Lecteur>> = const { RefCell::new(None) }; }

fn lire<T>(f: impl FnOnce(&Lecteur) -> windows::core::Result<T>) -> Option<T> {
    LECTEUR.with(|l| {
        let mut l = l.borrow_mut();
        if l.is_none() { *l = Lecteur::nouveau().ok(); }
        f(l.as_ref()?).ok()
    })
}

const CLIQUABLES: [UIA_CONTROLTYPE_ID; 13] = [UIA_ButtonControlTypeId, UIA_HyperlinkControlTypeId, UIA_EditControlTypeId, UIA_DocumentControlTypeId, UIA_CheckBoxControlTypeId, UIA_RadioButtonControlTypeId, UIA_ComboBoxControlTypeId,
    UIA_TabItemControlTypeId, UIA_MenuItemControlTypeId, UIA_ListItemControlTypeId, UIA_TreeItemControlTypeId, UIA_SplitButtonControlTypeId, UIA_DataItemControlTypeId];

impl Lecteur {
    fn nouveau() -> windows::core::Result<Self> {
        // SAFETY: COM est prêt sur ce fil avant la création de l'objet ; tous les objets restent sur ce fil.
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let uia: IUIAutomation = CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER)?;
            // Un programme figé ne doit pas figer JARVIS.
            if let Ok(u) = uia.cast::<IUIAutomation2>() { let _ = u.SetConnectionTimeout(2000); let _ = u.SetTransactionTimeout(4000); }
            let requete = uia.CreateCacheRequest()?;
            for p in [UIA_NamePropertyId, UIA_AutomationIdPropertyId, UIA_HelpTextPropertyId, UIA_ClassNamePropertyId, UIA_ControlTypePropertyId, UIA_IsPasswordPropertyId, UIA_BoundingRectanglePropertyId, UIA_NativeWindowHandlePropertyId, UIA_ValueValuePropertyId, UIA_ProcessIdPropertyId] { requete.AddProperty(p)?; }
            requete.AddPattern(UIA_ValuePatternId)?;
            let genres = CLIQUABLES.iter().map(|t| uia.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(t.0)).map(Some)).collect::<Result<Vec<_>, _>>()?;
            let visible = uia.CreatePropertyCondition(UIA_IsOffscreenPropertyId, &VARIANT::from(false))?;
            let permis = uia.CreatePropertyCondition(UIA_IsEnabledPropertyId, &VARIANT::from(true))?;
            let cliquables = uia.CreateAndCondition(&uia.CreateOrConditionFromNativeArray(&genres)?, &uia.CreateAndCondition(&visible, &permis)?)?;
            let tout = uia.CreateTrueCondition()?;
            Ok(Lecteur { uia, requete, cliquables, tout })
        }
    }
}

/// La description que Windows donne d'un élément.
fn decrire(e: &IUIAutomationElement, navigateur: bool) -> Element {
    // SAFETY: lecture de propriétés demandées d'avance ; une absence donne une erreur, traitée comme vide.
    unsafe {
        let t = |r: windows::core::Result<windows::core::BSTR>| r.map(|b| b.to_string()).unwrap_or_default().trim().to_string();
        let classe = t(e.CachedClassName());
        // La page d'un traitement de texte s'écrit ; une page web se lit.
        let page_ecrite = !navigateur && e.CachedNativeWindowHandle().is_ok_and(|h| !h.is_invalid()) && (classe.to_lowercase().contains("edit") || classe == "_WwG");
        let role = role(e.CachedControlType().unwrap_or_default(), page_ecrite);
        let r = e.CachedBoundingRectangle().unwrap_or_default();
        Element {
            nom: t(e.CachedName()).chars().take(200).collect(),
            autres: [t(e.CachedAutomationId()), t(e.CachedHelpText())].into_iter().filter(|x| !x.is_empty()).map(|x| x.chars().take(200).collect()).collect(),
            role,
            secret: e.CachedIsPassword().map(|b| b.as_bool()).unwrap_or(true),
            // Jamais la valeur d'un champ : seulement l'adresse d'un lien.
            lien: (role == Role::Lien).then(|| valeur(e)).flatten(),
            rect: Rect { x: r.left, y: r.top, l: r.right - r.left, h: r.bottom - r.top },
        }
    }
}
fn valeur(e: &IUIAutomationElement) -> Option<String> {
    // SAFETY: lecture d'une propriété demandée d'avance.
    unsafe { e.GetCachedPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId).ok()?.CachedValue().ok().map(|b| b.to_string()).filter(|v| !v.is_empty()) }
}

/// L'adresse de la page, lue sur le document lui-même. On n'entre jamais DANS la page : elle pourrait mentir.
fn adresse(l: &Lecteur, f: HWND) -> Option<String> {
    // SAFETY: parcours en lecture, borné.
    unsafe {
        let mut file = std::collections::VecDeque::from([l.uia.ElementFromHandleBuildCache(f, &l.requete).ok()?]);
        for _ in 0..500 {
            let e = file.pop_front()?;
            let enfants = e.FindAllBuildCache(TreeScope_Children, &l.tout, &l.requete).ok()?;
            for i in 0..enfants.Length().ok()? {
                let x = enfants.GetElement(i).ok()?;
                if x.CachedControlType().ok()? == UIA_DocumentControlTypeId {
                    let r = x.CachedBoundingRectangle().unwrap_or_default();
                    if r.right > r.left { if let Some(v) = valeur(&x) { return Some(v); } }
                } else { file.push_back(x); }
            }
        }
        None
    }
}

fn texte(f: HWND, lire: unsafe fn(HWND, &mut [u16]) -> i32) -> String {
    let mut b = [0u16; 512];
    // SAFETY: Windows écrit au plus la taille du tampon.
    let n = unsafe { lire(f, &mut b) };
    String::from_utf16_lossy(&b[..(n.max(0) as usize).min(512)])
}
fn processus(f: HWND) -> u32 {
    let mut p = 0;
    // SAFETY: `p` est valide.
    unsafe { GetWindowThreadProcessId(f, Some(&mut p)) };
    p
}
fn programme(pid: u32) -> String {
    let mut b = [0u16; 1024];
    let mut n = b.len() as u32;
    // SAFETY: le tampon et sa taille vont ensemble ; la poignée est fermée.
    unsafe {
        let Ok(p) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return String::new() };
        let r = QueryFullProcessImageNameW(p, PROCESS_NAME_WIN32, PWSTR(b.as_mut_ptr()), &mut n);
        let _ = CloseHandle(p);
        if r.is_err() { return String::new(); }
    }
    let t = String::from_utf16_lossy(&b[..n as usize]).to_lowercase();
    t.rsplit('\\').next().unwrap_or("").trim_end_matches(".exe").to_string()
}
unsafe extern "system" fn ranger(f: HWND, l: LPARAM) -> BOOL {
    // SAFETY: `l` pointe vers le vecteur de l'appelant, vivant pendant toute l'énumération.
    unsafe { (*(l.0 as *mut Vec<HWND>)).push(f) };
    TRUE
}
/// La fenêtre et ses menus ou listes ouvertes.
fn famille(f: HWND) -> Vec<HWND> {
    let mut l: Vec<HWND> = Vec::new();
    // SAFETY: voir `ranger`.
    let _ = unsafe { EnumWindows(Some(ranger), LPARAM(&mut l as *mut _ as isize)) };
    let p = processus(f);
    l.retain(|x| *x != f && processus(*x) == p && unsafe { IsWindowVisible(*x) }.as_bool() && (unsafe { GetWindow(*x, GW_OWNER) }.is_ok_and(|o| o == f) || texte(*x, GetClassNameW) == "#32768"));
    l.insert(0, f);
    l
}
fn cadre(f: HWND) -> RECT {
    let mut r = RECT::default();
    // SAFETY: `r` est valide ; en cas d'échec il reste vide.
    let _ = unsafe { GetWindowRect(f, &mut r) };
    r
}

pub(super) const SOURIS: &str = "JARVIS tient la souris et le clavier  ·  clique ici ou Ctrl+Alt+J pour arrêter";
pub(super) const DICTEE: &str = "JARVIS t'écoute : relâche la touche pour écrire  ·  clique ici pour annuler";

/// Le niveau de droits d'un programme. `None` : Windows refuse de le dire, donc il en a plus que nous.
fn droits(pid: u32) -> Option<u32> {
    // SAFETY: chaque poignée est fermée ; le tampon, aligné sur 8 octets, a la taille annoncée et contient le SID que Windows y écrit.
    unsafe {
        let p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut j = HANDLE::default();
        let r = OpenProcessToken(p, TOKEN_QUERY, &mut j);
        let _ = CloseHandle(p);
        r.ok()?;
        let (mut b, mut n) = ([0u64; 32], 0);
        let r = GetTokenInformation(j, TokenIntegrityLevel, Some(b.as_mut_ptr().cast()), size_of_val(&b) as u32, &mut n);
        let _ = CloseHandle(j);
        r.ok()?;
        let sid = (*b.as_ptr().cast::<TOKEN_MANDATORY_LABEL>()).Label.Sid;
        let rang = (*GetSidSubAuthorityCount(sid)).checked_sub(1)?;
        Some(*GetSidSubAuthority(sid, rang as u32))
    }
}
fn protege(pid: u32) -> bool { match (droits(pid), droits(std::process::id())) { (Some(lui), Some(moi)) => lui > moi, _ => true } }

pub(super) struct Bureau { bandeau: isize, fil: Option<std::thread::JoinHandle<()>> }

impl Bureau {
    /// Ouvre le bandeau d'abord : sans lui, aucun geste.
    pub(super) fn ouvrir(arret: Arret, texte: &'static str) -> Result<Self, Refus> {
        let (dire, entendre) = mpsc::channel();
        let fil = std::thread::spawn(move || bandeau(arret, texte, dire));
        let bandeau = entendre.recv_timeout(Duration::from_secs(5)).ok().filter(|b| *b != 0).ok_or_else(|| Refus::de("Mon bandeau ne s'affiche pas : je ne prends pas la souris."))?;
        // Le lecteur d'écran, dès maintenant : un échec se dit avant de commencer.
        lire(|_| Ok(())).ok_or_else(|| Refus::de("Windows ne me laisse pas lire l'écran."))?;
        Ok(Bureau { bandeau, fil: Some(fil) })
    }
    /// Le trait vertical d'un éditeur classique, là où Windows le dessine.
    fn curseur_clignote(&self) -> bool {
        // SAFETY: lectures simples ; la structure porte sa taille.
        unsafe {
            let mut i = GUITHREADINFO { cbSize: size_of::<GUITHREADINFO>() as u32, ..Default::default() };
            GetGUIThreadInfo(GetWindowThreadProcessId(GetForegroundWindow(), None), &mut i).is_ok() && !i.hwndCaret.is_invalid()
        }
    }
    fn b(&self) -> HWND { HWND(self.bandeau as *mut _) }
}
impl Drop for Bureau {
    fn drop(&mut self) {
        // SAFETY: message à notre propre fenêtre.
        let _ = unsafe { PostMessageW(Some(self.b()), WM_CLOSE, WPARAM(0), LPARAM(0)) };
        if let Some(f) = self.fil.take() { let _ = f.join(); }
    }
}

fn envoyer(l: &[INPUT]) -> bool {
    // SAFETY: tableau valide ; tout part d'un bloc, rien ne s'intercale.
    unsafe { SendInput(l, size_of::<INPUT>() as i32) == l.len() as u32 }
}
fn souris(x: i32, y: i32, molette: i32, f: MOUSE_EVENT_FLAGS) -> INPUT {
    INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dx: x, dy: y, mouseData: molette as u32, dwFlags: f, time: 0, dwExtraInfo: 0 } } }
}
fn clavier(vk: u16, scan: u16, f: KEYBD_EVENT_FLAGS) -> INPUT {
    INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(vk), wScan: scan, dwFlags: f, time: 0, dwExtraInfo: 0 } } }
}

impl Ecran for Bureau {
    fn devant(&self) -> Option<Fenetre> {
        lire(|l| {
            // SAFETY: lectures simples sur la fenêtre de devant.
            let f = unsafe { GetForegroundWindow() };
            if f.is_invalid() { return Err(windows::core::Error::empty()); }
            let pid = processus(f);
            let mut p = programme(pid);
            // Les applications du Store sont dans un cadre commun : le vrai programme est à l'intérieur.
            if p == "applicationframehost" {
                let mut enfants: Vec<HWND> = Vec::new();
                // SAFETY: voir `ranger`.
                let _ = unsafe { EnumChildWindows(Some(f), Some(ranger), LPARAM(&mut enfants as *mut _ as isize)) };
                if let Some(v) = enfants.into_iter().map(processus).find(|x| *x != pid) { p = programme(v); }
            }
            let adresse = if juger::navigateur(&p) { adresse(l, f) } else { None };
            Ok(Fenetre { poignee: f.0 as isize, titre: texte(f, GetWindowTextW), classe: texte(f, GetClassNameW), programme: p, adresse, a_nous: pid == std::process::id(), protege: protege(pid) })
        })
    }
    fn elements(&self, f: &Fenetre) -> Vec<Element> {
        let (f0, nav) = (HWND(f.poignee as *mut _), juger::navigateur(&f.programme));
        lire(|l| {
            let mut res: Vec<Element> = Vec::new();
            for x in famille(f0) {
                let c = cadre(x);
                // SAFETY: recherche en lecture ; les objets restent sur ce fil.
                unsafe {
                    let Ok(e) = l.uia.ElementFromHandle(x) else { continue };
                    let Ok(tous) = e.FindAllBuildCache(TreeScope_Descendants, &l.cliquables, &l.requete) else { continue };
                    for i in 0..tous.Length()?.min(600) {
                        let Ok(e) = tous.GetElement(i) else { continue };
                        let e = decrire(&e, nav);
                        let (cx, cy) = e.rect.centre();
                        if e.role == Role::Autre || e.rect.l < 4 || e.rect.h < 4 || cx < c.left || cx >= c.right || cy < c.top || cy >= c.bottom { continue; }
                        res.push(e);
                        if res.len() as i32 >= TROP { return Ok(res); }
                    }
                }
            }
            Ok(res)
        }).unwrap_or_default()
    }
    fn sous(&self, f: &Fenetre, x: i32, y: i32) -> Option<Element> {
        let (f0, p, nav) = (HWND(f.poignee as *mut _), POINT { x, y }, juger::navigateur(&f.programme));
        // SAFETY: lectures simples.
        let r = unsafe { GetAncestor(WindowFromPoint(p), GA_ROOT) };
        if !famille(f0).contains(&r) { return None; }
        lire(|l| unsafe {
            // SAFETY: remontée bornée vers les parents, en lecture.
            let mut e = l.uia.ElementFromPointBuildCache(p, &l.requete)?;
            let premier = decrire(&e, nav);
            let monter = l.uia.ControlViewWalker()?;
            for _ in 0..6 {
                let d = decrire(&e, nav);
                if d.role != Role::Autre { return Ok(d); }
                let Ok(x) = monter.GetParentElementBuildCache(&e, &l.requete) else { break };
                e = x;
            }
            Ok(premier)
        })
    }
    fn curseur(&self) -> Option<Element> {
        let nav = self.devant().is_some_and(|f| juger::navigateur(&f.programme));
        // SAFETY: lecture.
        lire(|l| unsafe { l.uia.GetFocusedElementBuildCache(&l.requete) }.map(|e| decrire(&e, nav)))
    }
    fn photo(&self, f: &Fenetre) -> Option<Photo> {
        let c = cadre(HWND(f.poignee as *mut _));
        // SAFETY: chaque objet GDI créé ici est rendu à la fin ; le tampon a la taille annoncée.
        unsafe {
            let (vx, vy, vl, vh) = (GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN), GetSystemMetrics(SM_CXVIRTUALSCREEN), GetSystemMetrics(SM_CYVIRTUALSCREEN));
            let (x, y) = (c.left.max(vx), c.top.max(vy));
            let (l, h) = (c.right.min(vx + vl) - x, c.bottom.min(vy + vh) - y);
            if l < 10 || h < 10 { return None; }
            let ecran = GetDC(None);
            let dc = CreateCompatibleDC(Some(ecran));
            let bmp = CreateCompatibleBitmap(ecran, l, h);
            let avant = SelectObject(dc, bmp.into());
            let copie = BitBlt(dc, 0, 0, l, h, Some(ecran), x, y, SRCCOPY).is_ok();
            SelectObject(dc, avant);
            let mut i = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: size_of::<BITMAPINFOHEADER>() as u32, biWidth: l, biHeight: -h, biPlanes: 1, biBitCount: 32, ..Default::default() }, ..Default::default() };
            let mut o = vec![0u8; (l * h * 4) as usize];
            let n = GetDIBits(dc, bmp, 0, h as u32, Some(o.as_mut_ptr().cast()), &mut i, DIB_RGB_COLORS);
            let _ = DeleteObject(bmp.into());
            let _ = DeleteDC(dc);
            ReleaseDC(None, ecran);
            (copie && n == h).then(|| Photo { l: l as u32, h: h as u32, rvb: o.chunks_exact(4).flat_map(|p| [p[2], p[1], p[0]]).collect() })
        }
    }
    fn raccourci_en_cours(&self) -> bool {
        // SAFETY: lecture de l'état des touches.
        [VK_CONTROL, VK_MENU, VK_LWIN, VK_RWIN].iter().any(|k| unsafe { GetAsyncKeyState(k.0 as i32) } < 0)
    }
    fn cliquer(&self, x: i32, y: i32, fois: u8) -> bool {
        // SAFETY: lectures simples.
        let m = |i| unsafe { GetSystemMetrics(i) };
        let (vx, vy, vl, vh) = (m(SM_XVIRTUALSCREEN), m(SM_YVIRTUALSCREEN), m(SM_CXVIRTUALSCREEN).max(2), m(SM_CYVIRTUALSCREEN).max(2));
        let n = |v: i32, d: i32, t: i32| (((v - d) as i64 * 65535 + (t as i64 - 1) / 2) / (t as i64 - 1)) as i32;
        let (bas, haut) = if m(SM_SWAPBUTTON) != 0 { (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP) } else { (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP) };
        let mut l = vec![souris(n(x, vx, vl), n(y, vy, vh), 0, MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK)];
        for _ in 0..fois { l.push(souris(0, 0, 0, bas)); l.push(souris(0, 0, 0, haut)); }
        let ok = envoyer(&l);
        std::thread::sleep(Duration::from_millis(300));
        ok
    }
    fn caractere(&self, c: char) -> bool {
        let mut b = [0u16; 2];
        let l: Vec<INPUT> = c.encode_utf16(&mut b).iter().flat_map(|u| [clavier(0, *u, KEYEVENTF_UNICODE), clavier(0, *u, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP)]).collect();
        std::thread::sleep(Duration::from_millis(8));
        envoyer(&l)
    }
    fn touche(&self, t: Touche) -> bool {
        let k = match t {
            Touche::Entree => VK_RETURN, Touche::Echap => VK_ESCAPE, Touche::Tab => VK_TAB, Touche::Haut => VK_UP, Touche::Bas => VK_DOWN, Touche::Gauche => VK_LEFT, Touche::Droite => VK_RIGHT,
            Touche::PagePrecedente => VK_PRIOR, Touche::PageSuivante => VK_NEXT, Touche::Debut => VK_HOME, Touche::Fin => VK_END, Touche::Effacer => VK_BACK,
        }.0;
        let ok = envoyer(&[clavier(k, 0, KEYBD_EVENT_FLAGS(0)), clavier(k, 0, KEYEVENTF_KEYUP)]);
        std::thread::sleep(Duration::from_millis(200));
        ok
    }
    fn molette(&self, bas: bool) -> bool {
        // SAFETY: lectures simples et déplacement du pointeur au milieu de la fenêtre.
        unsafe {
            let c = cadre(GetForegroundWindow());
            let _ = SetCursorPos((c.left + c.right) / 2, (c.top + c.bottom) / 2);
        }
        let ok = envoyer(&[souris(0, 0, if bas { -480 } else { 480 }, MOUSEEVENTF_WHEEL)]);
        std::thread::sleep(Duration::from_millis(400));
        ok
    }
    fn ramener(&self, f: &Fenetre) {
        let f = HWND(f.poignee as *mut _);
        for _ in 0..10 {
            // SAFETY: appels simples.
            unsafe {
                if GetForegroundWindow() == f { break; }
                let _ = SetForegroundWindow(f);
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    fn bandeau(&self) -> bool {
        // SAFETY: notre propre fenêtre.
        unsafe {
            if !IsWindowVisible(self.b()).as_bool() { return false; }
            let _ = SetWindowPos(self.b(), Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            let c = cadre(self.b());
            WindowFromPoint(POINT { x: (c.left + c.right) / 2, y: (c.top + c.bottom) / 2 }) == self.b()
        }
    }
    fn texte_ici(&self) -> bool {
        let Some(c) = self.curseur() else { return self.curseur_clignote() };
        match c.role {
            Role::Champ => true,
            Role::Autre => self.curseur_clignote() || lire(|l| {
                // SAFETY: lecture de l'élément qui a le clavier ; une page qu'on ne peut que lire le dit.
                unsafe { l.uia.GetFocusedElement()?.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId)?.CurrentIsReadOnly() }
            }).is_some_and(|lecture_seule| !lecture_seule.as_bool()),
            // Un bouton, un lien, une liste : une lettre y déclencherait autre chose.
            _ => false,
        }
    }
    fn eviter(&self, y: i32) {
        placer(self.b(), y);
    }
}

/// En haut de l'écran de devant, ou en bas si le point visé est en haut.
fn placer(b: HWND, y: i32) {
    // SAFETY: lectures simples, puis déplacement de notre fenêtre.
    unsafe {
        let mut i = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
        if !GetMonitorInfoW(MonitorFromWindow(GetForegroundWindow(), MONITOR_DEFAULTTOPRIMARY), &mut i).as_bool() { return; }
        let (z, d) = (i.rcWork, GetDpiForWindow(b).max(96) as i32);
        let (l, h) = (760 * d / 96, 44 * d / 96);
        let haut = y - z.top > h * 2;
        let (x, y) = ((z.left + z.right - l) / 2, if haut { z.top } else { z.bottom - h });
        let _ = SetWindowPos(b, Some(HWND_TOPMOST), x, y, l, h, SWP_NOACTIVATE | SWP_SHOWWINDOW);
    }
}

thread_local! { static TEXTE: std::cell::Cell<&'static str> = const { std::cell::Cell::new("") }; }
thread_local! { static ARRET: RefCell<Option<Arret>> = const { RefCell::new(None) }; }

unsafe extern "system" fn peindre(f: HWND, m: u32, a: WPARAM, b: LPARAM) -> LRESULT {
    // SAFETY: procédure standard d'une fenêtre à nous ; chaque objet GDI est rendu.
    unsafe {
        match m {
            WM_LBUTTONDOWN => { ARRET.with(|x| if let Some(x) = x.borrow().as_ref() { x.stop(); }); LRESULT(0) }
            WM_PAINT => {
                let mut p = PAINTSTRUCT::default();
                let dc = BeginPaint(f, &mut p);
                let mut r = RECT::default();
                let _ = GetClientRect(f, &mut r);
                let (fond, bord) = (CreateSolidBrush(COLORREF(0x0009_0401)), CreateSolidBrush(COLORREF(0x003D_8AFF)));
                FillRect(dc, &r, fond);
                for i in 0..2 { FrameRect(dc, &RECT { left: r.left + i, top: r.top + i, right: r.right - i, bottom: r.bottom - i }, bord); }
                let police = CreateFontW(-(r.bottom * 40 / 100), 0, 0, 0, 600, 0, 0, 0, DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY, 0, w!("Segoe UI"));
                let avant = SelectObject(dc, police.into());
                SetBkMode(dc, TRANSPARENT);
                SetTextColor(dc, COLORREF(0x003D_8AFF));
                let mut t: Vec<u16> = TEXTE.get().encode_utf16().collect();
                DrawTextW(dc, &mut t, &mut r, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
                SelectObject(dc, avant);
                for o in [HGDIOBJ::from(fond), bord.into(), police.into()] { let _ = DeleteObject(o); }
                let _ = EndPaint(f, &p);
                LRESULT(0)
            }
            WM_DESTROY => { PostQuitMessage(0); LRESULT(0) }
            _ => DefWindowProcW(f, m, a, b),
        }
    }
}

fn bandeau(arret: Arret, texte: &'static str, dire: mpsc::Sender<isize>) {
    ARRET.with(|x| *x.borrow_mut() = Some(arret));
    TEXTE.set(texte);
    // SAFETY: fenêtre créée, servie et détruite sur ce même fil.
    unsafe {
        SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let Ok(h) = GetModuleHandleW(PCWSTR::null()) else { return };
        let classe = w!("JarvisBandeau");
        RegisterClassW(&WNDCLASSW { lpfnWndProc: Some(peindre), hInstance: h.into(), lpszClassName: classe, hCursor: LoadCursorW(None, IDC_HAND).unwrap_or_default(), style: CS_HREDRAW | CS_VREDRAW, ..Default::default() });
        let Ok(f) = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, classe, w!("JARVIS tient la souris"), WS_POPUP, 0, 0, 10, 10, None, None, Some(h.into()), None) else { return };
        placer(f, i32::MAX / 2);
        let _ = UpdateWindow(f);
        let _ = dire.send(f.0 as isize);
        let mut m = MSG::default();
        while GetMessageW(&mut m, None, 0, 0).as_bool() { DispatchMessageW(&m); }
    }
}
