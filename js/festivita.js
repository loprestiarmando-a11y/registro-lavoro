/* =========================================================
   FESTIVITA.JS – giorni festivi, calcolati in automatico
   Feste nazionali italiane + Santi Pietro e Paolo (29 giugno),
   festivo per chi lavora in RFI. Nei festivi il turno diventa FEST.
   La domenica di Pasqua NON è tra le festività del contratto: resta
   il turno della tabella. Il lunedì dell'Angelo invece c'è.
   Per aggiungere una festa fissa basta una riga in FESTE_FISSE.
   ========================================================= */

import { aggiungiGiorni } from './date.js';

// Feste che cadono sempre lo stesso giorno: "MM-GG": nome
const FESTE_FISSE = {
  '01-01': 'Capodanno',
  '01-06': 'Epifania',
  '04-25': 'Festa della Liberazione',
  '05-01': 'Festa dei Lavoratori',
  '06-02': 'Festa della Repubblica',
  '06-29': 'Santi Pietro e Paolo',
  '08-15': 'Ferragosto',
  '11-01': 'Ognissanti',
  '12-08': 'Immacolata Concezione',
  '12-25': 'Natale',
  '12-26': 'Santo Stefano',
};

// San Francesco (4 ottobre) è di nuovo festa nazionale dal 2026
const SAN_FRANCESCO_DAL = 2026;

/**
 * Data della Pasqua di un anno (calcolo di Gauss/Meeus).
 * Pasqua cambia ogni anno: è la domenica dopo la prima luna piena di primavera.
 */
function pasqua(anno) {
  const a = anno % 19;
  const b = Math.floor(anno / 100);
  const c = anno % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31);
  const giorno = ((h + l - 7 * m + 114) % 31) + 1;
  return `${anno}-${String(mese).padStart(2, '0')}-${String(giorno).padStart(2, '0')}`;
}

// Memoria delle Pasque già calcolate (per non ricalcolarle ogni volta)
const pasquePerAnno = {};

/** È la domenica di Pasqua? (non è un festivo, ma la reperibilità vale di più) */
export function ePasqua(iso) {
  const anno = Number(iso.slice(0, 4));
  if (!pasquePerAnno[anno]) pasquePerAnno[anno] = pasqua(anno);
  return iso === pasquePerAnno[anno];
}

/**
 * Il nome della festa di quel giorno, oppure null se non è festivo.
 * Esempio: nomeFestivita("2026-12-25") → "Natale"
 */
export function nomeFestivita(iso) {
  const anno = Number(iso.slice(0, 4));
  const meseGiorno = iso.slice(5);

  if (FESTE_FISSE[meseGiorno]) return FESTE_FISSE[meseGiorno];
  if (meseGiorno === '10-04' && anno >= SAN_FRANCESCO_DAL) return 'San Francesco';

  if (ePasqua(aggiungiGiorni(iso, -1))) return "Lunedì dell'Angelo";

  return null;
}
