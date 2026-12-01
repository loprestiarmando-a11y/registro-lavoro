/* =========================================================
   DATE.JS – piccole funzioni per lavorare con le date
   In tutta l'app le date sono scritte come testo "AAAA-MM-GG"
   (per esempio "2026-12-01"): è semplice da salvare, da
   confrontare e non ha problemi di fuso orario.
   ========================================================= */

export const NOMI_MESI = [
  'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre',
];

// La settimana parte dal lunedì (indice 0) come nella tabella dei turni
export const NOMI_GIORNI = [
  'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica',
];

/** Aggiunge lo zero davanti ai numeri a una cifra: 5 → "05" */
function dueCifre(n) {
  return String(n).padStart(2, '0');
}

/** Trasforma un oggetto Date in testo "AAAA-MM-GG" */
export function aISO(data) {
  return `${data.getFullYear()}-${dueCifre(data.getMonth() + 1)}-${dueCifre(data.getDate())}`;
}

/** Trasforma il testo "AAAA-MM-GG" in un oggetto Date (ora locale) */
export function daISO(iso) {
  const [anno, mese, giorno] = iso.split('-').map(Number);
  return new Date(anno, mese - 1, giorno);
}

/** La data di oggi come "AAAA-MM-GG" */
export function oggiISO() {
  return aISO(new Date());
}

/** Aggiunge (o toglie, se negativo) dei giorni a una data */
export function aggiungiGiorni(iso, giorni) {
  const data = daISO(iso);
  data.setDate(data.getDate() + giorni);
  return aISO(data);
}

/**
 * Quanti giorni ci sono dalla data "da" alla data "a".
 * Uso Date.UTC così il cambio dell'ora legale non sbaglia il conto.
 */
export function giorniTra(da, a) {
  const [a1, m1, g1] = da.split('-').map(Number);
  const [a2, m2, g2] = a.split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, g2) - Date.UTC(a1, m1 - 1, g1)) / 86400000);
}

/** Giorno della settimana: 0 = lunedì … 6 = domenica */
export function giornoSettimana(iso) {
  // getDay() di JavaScript dà 0 = domenica, quindi lo sposto
  return (daISO(iso).getDay() + 6) % 7;
}

/** Il lunedì della settimana in cui cade la data */
export function lunediDi(iso) {
  return aggiungiGiorni(iso, -giornoSettimana(iso));
}

/** "2026-12-01" → "martedì 1 dicembre" */
export function formatoLungo(iso) {
  const data = daISO(iso);
  return `${NOMI_GIORNI[giornoSettimana(iso)]} ${data.getDate()} ${NOMI_MESI[data.getMonth()]}`;
}

/** Mette la prima lettera maiuscola: "martedì" → "Martedì" */
export function maiuscola(testo) {
  return testo.charAt(0).toUpperCase() + testo.slice(1);
}
