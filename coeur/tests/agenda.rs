//! Contre un vrai serveur d'agenda (Radicale) sur ce PC. RADICALE = l'interpréteur Python qui l'a.
//! RADICALE=…/python cargo test -p coeur --test agenda -- --ignored

use chrono::{Duration, Local, Timelike};
use coeur::agenda::Agenda;

#[tokio::test]
#[ignore = "demande Radicale"]
async fn un_vrai_agenda() {
    let d = tempfile::tempdir().unwrap();
    std::fs::write(d.path().join("qui"), "kayd:abcd-efgh\n").unwrap();
    let port = std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
    struct Fin(std::process::Child);
    impl Drop for Fin { fn drop(&mut self) { let _ = self.0.kill(); } }
    let _s = Fin(std::process::Command::new(std::env::var("RADICALE").unwrap()).args(["-m", "radicale", "--server-hosts", &format!("127.0.0.1:{port}"), "--auth-type", "htpasswd", "--auth-htpasswd-encryption", "plain", "--auth-htpasswd-filename"]).arg(d.path().join("qui")).arg("--storage-filesystem-folder").arg(d.path().join("s")).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null()).spawn().unwrap());
    let base = format!("http://127.0.0.1:{port}/");
    let h = reqwest::Client::builder().no_proxy().build().unwrap();
    for _ in 0..100 { if h.get(&base).send().await.is_ok() { break; } tokio::time::sleep(std::time::Duration::from_millis(100)).await; }
    let envoyer = |m: &str, u: String, c: String| h.request(m.parse().unwrap(), u).basic_auth("kayd", Some("abcd-efgh")).body(c).send();
    for (n, comp) in [("cours", "VEVENT"), ("taches", "VTODO"), ("blocs", "VEVENT")] {
        let c = format!("<c:mkcalendar xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\"><d:set><d:prop><d:displayname>{n} &amp; co</d:displayname><c:supported-calendar-component-set><c:comp name=\"{comp}\"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>");
        assert!(envoyer("MKCALENDAR", format!("{base}kayd/{n}/"), c).await.unwrap().status().is_success());
    }
    let matin = Local::now().with_hour(9).unwrap().with_minute(0).unwrap().with_second(0).unwrap().with_nanosecond(0).unwrap() + Duration::days(1);
    let bloc = format!("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\nBEGIN:VEVENT\r\nUID:bloc\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:{}\r\nDTEND:{}\r\nRRULE:FREQ=DAILY;COUNT=5\r\nSUMMARY:Bloc\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n", matin.with_timezone(&chrono::Utc).format("%Y%m%dT%H%M%SZ"), (matin + Duration::hours(2)).with_timezone(&chrono::Utc).format("%Y%m%dT%H%M%SZ"));
    assert!(envoyer("PUT", format!("{base}kayd/blocs/bloc.ics"), bloc).await.unwrap().status().is_success());

    assert!(Agenda::a_l_adresse(&base, "kayd", "faux").unwrap().calendriers().await.unwrap_err().0.contains("mot de passe d'application"));
    let a = Agenda::a_l_adresse(&base, "kayd", "abcd-efgh").unwrap();
    let l = a.calendriers().await.unwrap();
    assert_eq!(l.iter().map(|c| (c.nom.as_str(), c.ecriture)).collect::<Vec<_>>(), [("blocs & co", true), ("cours & co", true)]);
    let (cal, de, fin) = (l[0].adresse.clone(), Local::now(), Local::now() + Duration::days(10));
    let r = a.rendez_vous(&cal, de, fin).await.unwrap();
    assert_eq!(r.iter().map(|x| x.debut).collect::<Vec<_>>(), (0..5).map(|n| matin + Duration::days(n)).collect::<Vec<_>>());
    assert!(a.retirer(&r[0]).await.is_err(), "jamais un événement de Kayd");
    a.poser(&cal, "revisions-7", "Séance", matin, matin + Duration::hours(1)).await.unwrap();
    assert!(a.poser(&cal, "revisions-7", "Séance", matin, matin + Duration::hours(1)).await.is_err(), "rien n'est remplacé");
    let nous = |l: Vec<coeur::agenda::Rendez>| l.into_iter().find(|x| x.a_nous());
    let e = nous(a.rendez_vous(&cal, de, fin).await.unwrap()).unwrap();
    // Déplacé entre-temps par Kayd : JARVIS ne peut plus le retirer avec l'ancienne version.
    let u = |t: chrono::DateTime<Local>| t.with_timezone(&chrono::Utc).format("%Y%m%dT%H%M%SZ").to_string();
    let m2 = matin + Duration::days(2);
    envoyer("PUT", e.adresse.clone(), format!("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\nBEGIN:VEVENT\r\nUID:{}\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:{}\r\nDTEND:{}\r\nSUMMARY:Séance\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n", e.uid, u(m2), u(m2 + Duration::hours(1)))).await.unwrap();
    assert!(a.retirer(&e).await.is_err());
    let e = nous(a.rendez_vous(&cal, de, fin).await.unwrap()).unwrap();
    assert_eq!(e.debut, m2);
    a.retirer(&e).await.unwrap();
    assert!(nous(a.rendez_vous(&cal, de, fin).await.unwrap()).is_none());
}
