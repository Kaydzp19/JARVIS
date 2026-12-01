// Dates en nombres entiers (jours depuis 1970, minutes) — jumeau de noyau/regions/dates.py. Générique.
const fdiv = (a, b) => Math.floor(a / b);
const p2 = (n) => String(n).padStart(2, '0');

export function jourNum(iso) {
  let y = +iso.slice(0, 4); const m = +iso.slice(5, 7), d = +iso.slice(8, 10);
  y -= m <= 2 ? 1 : 0;
  const era = fdiv(y >= 0 ? y : y - 399, 400), yoe = y - era * 400;
  const doy = fdiv(153 * (m + (m > 2 ? -3 : 9)) + 2, 5) + d - 1;
  const doe = yoe * 365 + fdiv(yoe, 4) - fdiv(yoe, 100) + doy;
  return era * 146097 + doe - 719468;
}
export function isoJour(n) {
  const z = n + 719468, era = fdiv(z >= 0 ? z : z - 146096, 146097), doe = z - era * 146097;
  const yoe = fdiv(doe - fdiv(doe, 1460) + fdiv(doe, 36524) - fdiv(doe, 146096), 365), y = yoe + era * 400;
  const doy = doe - (365 * yoe + fdiv(yoe, 4) - fdiv(yoe, 100)), mp = fdiv(5 * doy + 2, 153);
  const d = doy - fdiv(153 * mp + 2, 5) + 1, m = mp + (mp < 10 ? 3 : -9);
  return `${String(y + (m <= 2 ? 1 : 0)).padStart(4, '0')}-${p2(m)}-${p2(d)}`;
}
export const jourSemaine = (n) => (((n + 3) % 7) + 7) % 7;
export const mn = (h) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
export const hhmm = (m) => `${p2(fdiv(m, 60))}:${p2(m % 60)}`;
export const instant = (iso) => [jourNum(iso.slice(0, 10)), iso.length > 10 ? mn(iso.slice(11, 16)) : 0];
export const absolu = (iso) => { const [j, m] = instant(iso); return j * 1440 + m; };
