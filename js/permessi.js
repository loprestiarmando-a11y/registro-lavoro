/* =========================================================
   PERMESSI.JS – regole di donazione sangue e permessi studio
   - Donazione sangue: tra una donazione e l'altra almeno 2 mesi
   - Studio (università), per ogni esame:
       · giorno d'esame: uno per ogni prova (scritto, orale, ritentativi)
       · preparazione: i 2 giorni subito prima della prova (esame il 21
         → 19 e 20), una sola volta per esame (non tornano se lo rifai)
       · nei giorni di riposo non si segna niente (si è già a casa)
   ========================================================= */

import { leggiGiornate } from './storage.js';
import { daISO, aISO, formatoLungo, giorniTra } from './date.js';

/** La data spostata di qualche mese (es. 20/12/2026 + 2 = 20/02/2027) */
function piuMesi(iso, mesi) {
  const d = daISO(iso);
  d.setMonth(d.getMonth() + mesi);
  return aISO(d);
}

/**
 * Si può segnare una donazione in questo giorno?
 * Restituisce null se va bene, altrimenti il testo del problema.
 */
export function problemaDonazione(iso) {
  const giornate = leggiGiornate();
  const vicina = Object.keys(giornate).find((altra) => altra !== iso
    && giornate[altra].tipo === 'donazione'
    && altra > piuMesi(iso, -2) && altra < piuMesi(iso, 2));
  if (!vicina) return null;
  return `Hai già una donazione il ${formatoLungo(vicina)}: tra una donazione e l'altra devono passare almeno 2 mesi.`;
}

/** "Analisi 1 " e "analisi 1" sono lo stesso esame */
const chiaveEsame = (nome) => nome.trim().toLowerCase();

/** Nomi degli esami già segnati (per suggerirli mentre scrivi) */
export function esamiSegnati() {
  const nomi = new Map();
  for (const g of Object.values(leggiGiornate())) {
    if (g.tipo === 'studio') nomi.set(chiaveEsame(g.esame), g.esame);
  }
  return [...nomi.values()];
}

/**
 * Si può segnare un giorno di studio?
 * ruolo: 'esame' (giorno della prova) oppure 'preparazione'.
 * dataProva: il giorno dell'esame (serve per la preparazione, anche se cade di riposo).
 * Restituisce null se va bene, altrimenti il testo del problema.
 */
export function problemaStudio(iso, esame, ruolo, dataProva) {
  if (!esame.trim()) return 'Scrivi il nome dell\'esame.';
  if (ruolo === 'esame') return null;

  const giornate = leggiGiornate();
  const stesso = Object.keys(giornate).filter((altra) => altra !== iso
    && giornate[altra].tipo === 'studio'
    && chiaveEsame(giornate[altra].esame) === chiaveEsame(esame));
  const preparazioni = stesso.filter((altra) => giornate[altra].ruolo === 'preparazione');
  if (preparazioni.length >= 2) {
    return `Per "${esame.trim()}" hai già usato i 2 giorni di preparazione: se rifai l'esame o ha più parti, ti spetta solo il giorno della prova.`;
  }
  if (!dataProva) return 'Scrivi la data della prova.';
  // Solo i 2 giorni attaccati alla prova (esame il 21 → 19 e 20)
  const prima = giorniTra(iso, dataProva);
  if (prima < 1 || prima > 2) {
    return 'La preparazione vale solo nei 2 giorni subito prima della prova (esempio: esame il 21 → preparazione il 19 e il 20).';
  }
  return null;
}
