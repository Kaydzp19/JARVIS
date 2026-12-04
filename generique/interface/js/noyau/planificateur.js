// Jumeau JS de noyau/planificateur.py. Heures « AAAA-MM-JJTHH:MM », sans fuseau (calcul en UTC pur).
export const JOURS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
const PAS = 15;
const ms = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13) || 0, +s.slice(14, 16) || 0);
const txt = (m) => new Date(m).toISOString().slice(0, 16);
const jourSemaine = (s) => (new Date(ms(s)).getUTCDay() + 6) % 7;

export function lireIcs(texte) {
  const evs = []; let cur = null;
  const lignes = String(texte || '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  for (let l of lignes) {
    l = l.trim();
    if (l === 'BEGIN:VEVENT') cur = { titre: '' };
    else if (l === 'END:VEVENT' && cur) {
      if (cur.debut) { if (!cur.fin) cur.fin = txt(ms(cur.debut) + 3600e3); evs.push(cur); }
      cur = null;
    } else if (cur && l.includes(':')) {
      const i = l.indexOf(':'), cle = l.slice(0, i), v = l.slice(i + 1), nom = cle.split(';')[0].toUpperCase();
      if (nom === 'DTSTART' || nom === 'DTEND') {
        const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(v);
        if (!m) continue;
        const [, y, mo, d, h, mi] = m;
        cur[nom === 'DTSTART' ? 'debut' : 'fin'] = `${y}-${mo}-${d}T${h || '00'}:${mi || '00'}`;
      } else if (nom === 'SUMMARY') cur.titre = v.replaceAll('\\,', ',').replaceAll('\\n', ' ');
    }
  }
  return evs.sort((a, b) => (a.debut < b.debut ? -1 : a.debut > b.debut ? 1 : a.fin < b.fin ? -1 : a.fin > b.fin ? 1 : 0));
}
const chevauche = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function planifier(regles, blocs, occupes, semaine, manuels = []) {
  const d0 = ms(semaine + 'T00:00'), d1 = d0 + 7 * 864e5;
  blocs = blocs.filter((b) => ms(b.debut) >= d0 && ms(b.debut) < d1);
  const plan = manuels.map((m) => ({ ...m, manuel: true }));
  const pris = [...plan.map((m) => [m.debut, m.fin]), ...occupes.map((o) => [o.debut, o.fin])];
  const tri = [...regles].sort((a, b) => ((a.priorite ?? 2) - (b.priorite ?? 2)) || cmp(a.nom, b.nom) || cmp(a.id, b.id));
  for (const r of tri) {
    const deja = plan.filter((s) => s.regle === r.id);
    let reste = r.frequence - deja.length;
    const jours = new Set(deja.map((s) => s.debut.slice(0, 10)));
    for (const b of blocs) {
      if (reste <= 0) break;
      const jour = b.debut.slice(0, 10);
      if (!r.jours.includes(JOURS[jourSemaine(b.debut)]) || jours.has(jour)) continue;
      const charge = plan.filter((s) => s.debut.slice(0, 10) === jour).reduce((a, s) => a + (ms(s.fin) - ms(s.debut)) / 60e3, 0);
      if (charge + r.duree > (r.charge_max ?? 10000)) continue;
      for (let t = ms(b.debut); t + r.duree * 60e3 <= ms(b.fin); t += PAS * 60e3) {
        const a0 = txt(t), a1 = txt(t + r.duree * 60e3);
        if (!pris.some(([p0, p1]) => chevauche(a0, a1, p0, p1))) {
          plan.push({ regle: r.id, titre: r.nom, debut: a0, fin: a1, manuel: false });
          pris.push([a0, a1]); jours.add(jour); reste--; break;
        }
      }
    }
  }
  return plan.sort((a, b) => cmp(a.debut, b.debut) || cmp(a.regle, b.regle));
}
export function comparer(ancien, nouveau) {
  const cle = (s) => `${s.regle}|${s.debut}`;
  const a = new Set(ancien.map(cle)), n = new Set(nouveau.map(cle));
  const pa = {}, pn = {};
  for (const s of ancien) pa[s.regle] = (pa[s.regle] || 0) + 1;
  for (const s of nouveau) pn[s.regle] = (pn[s.regle] || 0) + 1;
  const disparues = [...a].filter((x) => !n.has(x)).length, apparues = [...n].filter((x) => !a.has(x)).length;
  let dep = 0;
  for (const r of new Set([...Object.keys(pa), ...Object.keys(pn)])) dep += Math.min(pa[r] || 0, pn[r] || 0);
  dep = Math.min(dep, disparues, apparues);
  return { deplacees: dep, ajoutees: apparues - dep, retirees: disparues - dep };
}
export function lundi(jour) {
  const m = ms(jour + 'T00:00'), w = (new Date(m).getUTCDay() + 6) % 7;
  return txt(m - w * 864e5).slice(0, 10);
}
