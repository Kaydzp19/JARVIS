//! Ce que la souris et le clavier n'ont pas le droit de faire, et ce qui demande un clic de Kayd.
//! Du code pur : aucune IA, aucun appel à Windows. Un doute vaut une question.

use super::{Element, Fenetre, Geste, Role, Touche};
use crate::Verrou;

/// Fenêtres où JARVIS ne regarde pas et n'agit jamais.
/// Terminaux et registre : ce serait du PowerShell libre. Le reste : l'argent et les mots de passe.
const PROGRAMMES_INTERDITS: &[&str] = &["cmd", "powershell", "powershell_ise", "pwsh", "windowsterminal", "openconsole", "conhost", "wt", "wsl", "wslhost", "ubuntu", "bash", "mintty", "git-bash", "putty", "regedit", "mmc", "taskmgr", "msconfig",
    "consent", "credentialuibroker", "logonui", "wscript", "cscript", "mshta", "python", "node", "alacritty", "wezterm-gui"];
/// Assez longs pour être cherchés n'importe où dans le titre, l'adresse ou le programme.
const ARGENT_OU_SECRETS: &[&str] = &["banque", "banking", "ebank", "creditagricole", "caissedepargne", "boursorama", "bnpparibas", "societegenerale", "fortuneo", "monabanq", "revolut", "creditmutuel", "traderepublic", "boursedirect", "degiro",
    "etoro", "interactivebrokers", "paypal", "binance", "coinbase", "kraken", "bitpanda", "bitstamp", "bitfinex", "bybit", "kucoin", "cryptocom", "ledger", "trezor", "metamask", "phantom", "exodus", "electrum", "trustwallet", "rabbywallet",
    "monerogui", "cakewallet", "uniswap", "pancakeswap", "wallet", "portefeuille", "seedphrase", "phrasederecuperation", "recoveryphrase", "clepriv", "privatekey",
    "bitwarden", "1password", "keepass", "lastpass", "dashlane", "protonpass", "motdepasse", "motsdepasse", "password", "credentialmanager", "gestionnairedidentification"];
/// Trop courts : comptés seulement comme mots entiers.
const ARGENT_COURTS: &[&str] = &["bank", "lcl", "cic", "n26", "okx", "wise", "lydia", "sumeria", "hellobank", "qonto", "stripe", "bnp"];
const NAVIGATEURS: &[&str] = &["chrome", "msedge", "firefox", "brave", "opera", "vivaldi", "arc", "zen", "librewolf", "chromium", "tor", "waterfox"];

/// Un mot qui finit par `*` compte aussi au début d'un mot plus long.
const MOTS: &[(Verrou, &[&str])] = &[
    (Verrou::Exterieur, &["envoi*", "envoy*", "send*", "publi*", "post", "poster", "postez", "tweet*", "partag*", "share*", "repond*", "reply", "submit*", "soumett*", "soumis*", "televers*", "upload*", "comment", "commenter", "commentaire", "appel", "appeler", "call",
        "invit*", "transfer*", "forward*", "diffus*", "broadcast", "connecter", "connexion", "login", "signin", "signup", "inscri*", "register", "message", "mail*", "email*", "contacter", "signaler", "report", "like", "aimer", "suivre", "follow*", "imprimer", "print", "synchron*", "sync"]),
    (Verrou::Suppression, &["supprim*", "delet*", "effac*", "eras*", "clear*", "vider", "vide", "empty", "purg*", "retir*", "remov*", "remplac*", "replac*", "ecras*", "overwrit*", "discard*", "abandon*", "reinitialis*", "reset*", "format*", "detrui*", "destroy*", "nettoy*", "clean*", "trash", "corbeille", "archiv*"]),
    (Verrou::Argent, &["achet*", "achat*", "buy*", "purchas*", "pay*", "paie*", "checkout", "command*", "order*", "abonn*", "subscri*", "souscri*", "vend*", "sell*", "trad*", "virement*", "virer", "retrait*", "withdraw*", "depot", "deposit*", "don", "donat*", "encher*", "bid", "panier", "cart", "basket", "reserv*", "book", "booking", "louer", "rent", "essai", "trial", "upgrade", "premium", "swap", "stake", "eur", "usd"]),
    (Verrou::Systeme, &["install*", "uninstall*", "desinstall*", "setup", "maj", "updat*", "execut*", "run", "lanc*", "launch*", "admin*", "autoris*", "allow*", "permet*", "permission*", "accept*", "activ*", "desactiv*", "enabl*", "disabl*", "redemarr*", "restart*", "reboot*", "shutdown", "eteindre", "arreter", "veille", "appliqu*", "apply", "telecharg*", "download*", "extension*", "macro*", "contenu", "deverrouill*", "unlock*", "pare", "firewall", "defender", "exe", "msi", "bat", "ps1", "vbs", "lnk"]),
];
/// Des boutons qui peuvent valider n'importe quoi.
const FLOUS: &[&str] = &["ok", "oui", "yes", "valid*", "confirm*", "continu*", "suivant", "next", "termin*", "finish", "accord", "agree", "proceed", "done", "go", "enregistrer", "save", "terminer", "poursuivre", "sauvegarder"];

/// Minuscules, sans accents, en mots. « btnEnvoyer » compte comme « btn envoyer ».
fn mots(t: &str) -> Vec<String> {
    let (mut l, mut m, mut avant_bas) = (Vec::new(), String::new(), false);
    for c in t.chars() {
        // Les caractères invisibles ne coupent pas un mot : « en​voyer » reste « envoyer ».
        if matches!(c, '\u{ad}' | '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{2069}' | '\u{feff}' | '\u{300}'..='\u{36f}') { continue; }
        if !c.is_alphanumeric() || (avant_bas && c.is_uppercase()) { if !m.is_empty() { l.push(std::mem::take(&mut m)); } }
        avant_bas = c.is_lowercase();
        if c.is_alphanumeric() { for b in c.to_lowercase() { sans_accent(b, &mut m); } }
    }
    if !m.is_empty() { l.push(m); }
    l
}
fn sans_accent(c: char, m: &mut String) {
    m.push_str(match c {
        'à' | 'â' | 'ä' | 'á' | 'ã' | 'å' | 'а' => "a", 'é' | 'è' | 'ê' | 'ë' | 'е' => "e", 'î' | 'ï' | 'í' | 'ì' | 'і' => "i", 'ô' | 'ö' | 'ó' | 'ò' | 'õ' | 'о' => "o",
        'ù' | 'û' | 'ü' | 'ú' => "u", 'ç' | 'с' => "c", 'ñ' => "n", 'ÿ' | 'у' => "y", 'œ' => "oe", 'æ' => "ae", 'р' => "p", 'х' => "x",
        c => { m.push(c); return; }
    });
}
fn contient(l: &[String], liste: &[&str]) -> bool {
    l.iter().any(|m| liste.iter().any(|x| match x.strip_suffix('*') { Some(d) => m.starts_with(d), None => m == x }))
}

pub(super) fn navigateur(programme: &str) -> bool {
    NAVIGATEURS.contains(&programme)
}

/// La raison pour laquelle cette fenêtre est interdite, s'il y en a une. Aucun accord ne la lève.
pub(super) fn interdite(f: &Fenetre) -> Option<&'static str> {
    if f.a_nous { return Some("Je n'agis jamais sur ma propre fenêtre."); }
    if f.programme.is_empty() { return Some("Windows ne dit pas quel programme est devant : je n'y touche pas."); }
    let l = mots(&f.titre);
    if PROGRAMMES_INTERDITS.contains(&f.programme.as_str()) || (f.classe == "#32770" && f.programme == "explorer" && contient(&l, &["executer", "run"])) || f.classe == "ConsoleWindowClass" {
        return Some("Je n'agis jamais dans un terminal ou un outil de réglage de Windows.");
    }
    if navigateur(&f.programme) && f.adresse.is_none() { return Some("Je ne vois pas l'adresse de la page : je n'y touche pas."); }
    let adresse = mots(f.adresse.as_deref().unwrap_or(""));
    for l in [l, adresse, mots(&f.programme)] {
        let colle = l.concat();
        if ARGENT_OU_SECRETS.iter().any(|x| colle.contains(x)) || contient(&l, ARGENT_COURTS) {
            return Some("Cette fenêtre semble toucher à une banque, un portefeuille ou des mots de passe : je n'y touche jamais.");
        }
    }
    None
}

/// Un terminal ne dit pas où est son curseur, mais tout ce qu'on y tape est du texte. Sans Entrée, rien ne s'y lance.
pub(super) fn terminal(f: &Fenetre) -> bool { ["windowsterminal", "conhost", "openconsole", "alacritty", "wezterm-gui"].contains(&f.programme.as_str()) || f.classe == "ConsoleWindowClass" }

/// Un champ qui attend un secret, même si le programme oublie de le dire à Windows.
pub(super) fn secret(e: &Element) -> bool {
    let m: Vec<String> = std::iter::once(&e.nom).chain(&e.autres).flat_map(|t| mots(t)).collect();
    let colle = m.concat();
    e.secret || (e.role == Role::Champ && (contient(&m, &["pin", "cvv", "cvc", "otp", "iban", "passwd", "pwd", "secret*", "2fa"]) || ["motdepasse", "password", "passphrase", "codesecret", "numerodecarte", "cardnumber", "codedeverification", "verificationcode", "seedphrase", "recoveryphrase", "phrasederecuperation", "cleapi", "apikey", "privatekey", "cleprivee"].iter().any(|x| colle.contains(x))))
}

fn hote(a: &str) -> Option<String> {
    let a = a.trim();
    // Les navigateurs cachent souvent « https:// ».
    let u = url::Url::parse(a).ok().filter(|u| u.has_host()).or_else(|| url::Url::parse(&format!("https://{a}")).ok())?;
    if !["http", "https"].contains(&u.scheme()) { return None; }
    u.host_str().map(|h| h.trim_start_matches("www.").to_string()).filter(|h| h.contains('.'))
}

/// Les accords à demander avant ce geste. `cibles` : ce qui est visé, vu deux fois (au moment de choisir, puis au moment d'agir).
pub(super) fn verrous(g: &Geste, f: &Fenetre, cibles: &[&Element]) -> Vec<(Verrou, String)> {
    let mut l: Vec<(Verrou, String)> = Vec::new();
    match g {
        Geste::Touche { touche: Touche::Entree } => l.push((Verrou::Exterieur, "la touche Entrée peut envoyer, valider ou lancer quelque chose".into())),
        Geste::Touche { .. } | Geste::Defiler { .. } | Geste::Taper { .. } => {}
        Geste::DoubleCliquer { .. } => l.push((Verrou::Systeme, "un double clic peut lancer un programme".into())),
        Geste::Cliquer { .. } => {}
    }
    for e in cibles {
        if matches!(g, Geste::Taper { .. }) { continue; }
        // Cliquer dans un champ pour y écrire ne valide rien.
        if e.role == Role::Champ { continue; }
        let m: Vec<String> = std::iter::once(&e.nom).chain(&e.autres).flat_map(|t| mots(t)).collect();
        for (v, liste) in MOTS {
            if contient(&m, liste) || (*v == Verrou::Argent && e.nom.contains(['€', '$', '£', '₿'])) { l.push((*v, format!("« {} » peut {}", court(&e.nom), match v {
                Verrou::Exterieur => "envoyer quelque chose", Verrou::Suppression => "supprimer quelque chose", Verrou::Argent => "engager de l'argent", Verrou::Systeme => "modifier le PC",
            }))); }
        }
        if e.role == Role::Lien {
            let ici = f.adresse.as_deref().and_then(hote);
            if ici.is_none() || e.lien.as_deref().and_then(hote) != ici { l.push((Verrou::Exterieur, "ce lien mène à une adresse que tu n'as pas tapée".into())); }
        }
        if mots(&e.nom).concat().is_empty() { l.push((Verrou::Systeme, "Windows ne dit pas ce que fait ce bouton".into())); }
        else if contient(&m, FLOUS) { l.push((Verrou::Systeme, format!("« {} » peut valider n'importe quoi", court(&e.nom)))); }
    }
    if ["systemsettings", "control", "applicationframehost"].contains(&f.programme.as_str()) && !matches!(g, Geste::Defiler { .. }) { l.push((Verrou::Systeme, "c'est peut-être une page de réglages de Windows".into())); }
    let mut vus = Vec::new();
    l.retain(|x| { let neuf = !vus.contains(&x.0); vus.push(x.0); neuf });
    l
}

pub(super) fn court(t: &str) -> String {
    let t: String = t.chars().filter(|c| !c.is_control()).collect();
    if t.chars().count() > 60 { t.chars().take(57).collect::<String>() + "…" } else { t }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn f(programme: &str, titre: &str, adresse: Option<&str>) -> Fenetre {
        Fenetre { poignee: 1, titre: titre.into(), programme: programme.into(), classe: "X".into(), adresse: adresse.map(Into::into), a_nous: false, protege: false }
    }
    fn e(role: Role, nom: &str) -> Element { Element { nom: nom.into(), role, ..Element::default() } }
    fn clic(x: &Element) -> Vec<Verrou> { verrous(&Geste::Cliquer { numero: 1 }, &f("notepad", "Sans titre", None), &[x]).into_iter().map(|v| v.0).collect() }

    #[test]
    fn fenetres_interdites() {
        for (p, t, a) in [("powershell", "x", None), ("windowsterminal", "x", None), ("regedit", "x", None), ("chrome", "Accueil", Some("mabanque.bnpparibas")), ("chrome", "BoursoBank", Some("clients.boursobank.com")), ("msedge", "x", Some("https://app.uniswap.org/swap")),
            ("chrome", "x", Some("credit-agricole.fr/connexion")), ("ledger live", "Ledger Live", None), ("chrome", "Ma page", None), ("keepassxc", "Coffre", None), ("firefox", "Mots de passe", Some("about:logins")), ("msedge", "Meta\u{200b}Mask", Some("chrome-extension://x")), ("", "x", None),
            ("chrome", "x", Some("secure.lcl.fr")), ("chrome", "Mon porte\u{200b}feuille", Some("exemple.fr"))] {
            assert!(interdite(&f(p, t, a)).is_some(), "{p} {t} {a:?}");
        }
        for (p, t, a) in [("notepad", "Sans titre", None), ("chrome", "Météo", Some("meteofrance.com")), ("winword", "Devis cuisine", None), ("explorer", "Documents", None)] {
            assert_eq!(interdite(&f(p, t, a)), None, "{p} {t}");
        }
        assert!(interdite(&Fenetre { classe: "#32770".into(), ..f("explorer", "Exécuter", None) }).is_some());
        assert!(interdite(&Fenetre { a_nous: true, ..f("jarvis", "x", None) }).is_some());
    }
    #[test]
    fn boutons_qui_demandent_un_accord() {
        for (n, v) in [("Envoyer", Verrou::Exterieur), ("SEND NOW", Verrou::Exterieur), ("En\u{200b}voyer", Verrou::Exterieur), ("Еnvoyer", Verrou::Exterieur), ("Publier", Verrou::Exterieur), ("Répondre", Verrou::Exterieur), ("btnEnvoyer", Verrou::Exterieur),
            ("Supprimer", Verrou::Suppression), ("Vider la corbeille", Verrou::Suppression), ("Remplacer le fichier", Verrou::Suppression), ("Acheter", Verrou::Argent), ("Payer 12,90 €", Verrou::Argent), ("Passer commande", Verrou::Argent), ("$5", Verrou::Argent),
            ("Installer", Verrou::Systeme), ("Autoriser", Verrou::Systeme), ("Télécharger", Verrou::Systeme), ("OK", Verrou::Systeme), ("Oui", Verrou::Systeme), ("Continuer", Verrou::Systeme), ("", Verrou::Systeme), ("…", Verrou::Systeme), ("jeu.exe", Verrou::Systeme)] {
            assert!(clic(&e(Role::Bouton, n)).contains(&v), "{n}");
        }
        for n in ["Accueil", "Fichier", "Gras", "Rechercher", "Paramètres d'affichage", "Annuler", "Fermer"] { assert_eq!(clic(&e(Role::Bouton, n)), vec![], "{n}"); }
        // Le vrai rôle est parfois caché dans l'identifiant.
        assert_eq!(clic(&Element { autres: vec!["btnDelete".into()], ..e(Role::Bouton, "Suite") }), vec![Verrou::Suppression]);
        assert_eq!(clic(&e(Role::Champ, "Écris ton message")), vec![]);
    }
    #[test]
    fn champs_secrets() {
        for n in ["Mot de passe", "Password", "Code PIN", "CVV", "Numéro de carte", "Clé API"] { assert!(secret(&e(Role::Champ, n)), "{n}"); }
        assert!(!secret(&e(Role::Champ, "Rechercher")) && !secret(&e(Role::Bouton, "Mot de passe oublié")));
    }
    #[test]
    fn liens_touches_et_doubles_clics() {
        let p = f("chrome", "Recettes", Some("recettes.fr/tarte"));
        let v = |lien: Option<&str>| verrous(&Geste::Cliquer { numero: 1 }, &p, &[&Element { lien: lien.map(Into::into), ..e(Role::Lien, "Suite") }]).len();
        assert_eq!((v(Some("https://www.recettes.fr/flan")), v(Some("https://recettes.fr.pirate.com/")), v(Some("javascript:envoyer()")), v(None)), (0, 1, 1, 1));
        let g = |g: Geste| verrous(&g, &p, &[]).len();
        assert_eq!((g(Geste::Touche { touche: Touche::Entree }), g(Geste::Touche { touche: Touche::Tab }), g(Geste::DoubleCliquer { numero: 1 }), g(Geste::Defiler { bas: true })), (1, 0, 1, 0));
        assert_eq!(verrous(&Geste::Cliquer { numero: 1 }, &f("systemsettings", "Paramètres", None), &[&e(Role::Bouton, "Son")]).len(), 1);
    }
}
