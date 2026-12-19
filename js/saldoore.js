/* =========================================================
   SALDOORE.JS – ore di straordinario messe a recupero
   - ogni straordinario "A recupero" aggiunge ore al saldo
   - ogni giorno "RO" (Recupero ore) segnato nel calendario
     consuma le ore più vecchie ancora valide
   - le ore NON recuperate entro 2 mesi vengono pagate:
     finiscono nella busta del periodo in cui scadono
   ========================================================= */

import { leggiInterventi, leggiGiornate } from './storage.js';
import { oggiISO, aISO, formatoLungo } from './date.js';
import { straordinariDaCambi } from './cambiriposo.js';

export const MESI_SCADENZA_RECUPERO = 2;
// Ore di un giorno di recupero se non indicate (7 h 36)
export const MINUTI_GIORNO_RECUPERO = 456;

/** La stessa data N mesi dopo (31 dic + 2 mesi → ultimo giorno di febbraio) */
function dopoMesi(iso, mesi) {
  const [a, m, g] = iso.split('-').map(Number);
  const data = new Date(a, m - 1 + mesi, g);
  if (data.getDate() !== g) data.setDate(0);
  return aISO(data);
}

/**
 * Calcola il saldo delle ore a recupero.
 * Restituisce:
 *  - accumuli: uno per ogni straordinario a recupero, con
 *    minuti, usati, residuo, scadenza e se è già stato pagato
 *  - usi: i giorni RO con i minuti coperti e quelli "scoperti"
 *  - saldoMinuti: ore ancora da recuperare oggi
 *  - prossimaScadenza: il primo accumulo che scadrà
 */
export function calcolaSaldoOre() {
  const accumuli = [...leggiInterventi(), ...straordinariDaCambi()]
    .filter((i) => i.straordinario && i.straordinarioRecupero && i.minutiStraordinario)
    .map((i) => ({
      data: i.data,
      minuti: i.minutiStraordinario,
      usati: 0,
      scadenza: dopoMesi(i.data, MESI_SCADENZA_RECUPERO),
    }))
    .sort((a, b) => a.data.localeCompare(b.data));

  const giornate = leggiGiornate();
  const usi = Object.keys(giornate)
    .filter((iso) => giornate[iso].tipo === 'recuperoOre')
    .sort()
    .map((iso) => ({ data: iso, minuti: giornate[iso].minuti || MINUTI_GIORNO_RECUPERO, scoperti: 0 }));

  // Ogni recupero usa le ore più vecchie già fatte e non ancora scadute
  for (const uso of usi) {
    let resto = uso.minuti;
    for (const a of accumuli) {
      if (resto <= 0) break;
      if (a.data > uso.data || a.scadenza <= uso.data) continue;
      const prendo = Math.min(resto, a.minuti - a.usati);
      a.usati += prendo;
      resto -= prendo;
    }
    uso.scoperti = resto;
  }

  const oggi = oggiISO();
  let saldoMinuti = 0;
  for (const a of accumuli) {
    a.residuo = a.minuti - a.usati;
    a.pagato = a.residuo > 0 && a.scadenza <= oggi;   // scaduto → va in busta
    if (a.residuo > 0 && a.data <= oggi && a.scadenza > oggi) saldoMinuti += a.residuo;
  }
  const prossimaScadenza = accumuli.find((a) => a.residuo > 0 && a.scadenza > oggi) || null;

  return { accumuli, usi, saldoMinuti, prossimaScadenza };
}

/** Le ore a recupero che scadono (e vengono pagate) tra due date */
export function oreScaduteTra(da, a) {
  return calcolaSaldoOre().accumuli.filter((x) => x.residuo > 0 && x.scadenza >= da && x.scadenza <= a);
}

/** 456 → "7 h 36" */
export function testoOre(minuti) {
  const h = Math.floor(minuti / 60);
  const m = minuti % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** Riquadro per la schermata Oggi (vuoto se non hai mai messo ore a recupero) */
export function htmlRiquadroSaldoOre() {
  const s = calcolaSaldoOre();
  if (s.accumuli.length === 0 && s.usi.length === 0) return '';

  const prossima = s.prossimaScadenza
    ? `<p class="testo-aiuto">${testoOre(s.prossimaScadenza.residuo)} scadono il
        ${formatoLungo(s.prossimaScadenza.scadenza)}: se non le recuperi entro allora, vengono pagate.</p>`
    : '';
  const scoperti = s.usi.filter((u) => u.scoperti > 0);
  const avviso = scoperti.length
    ? `<p class="nota nota-festa">Recuperi senza abbastanza ore: ${scoperti.map((u) => `${formatoLungo(u.data)} (mancano ${testoOre(u.scoperti)})`).join(', ')}</p>`
    : '';

  return `
    <div class="card">
      <p class="etichetta">⏱️ Ore a recupero</p>
      <p class="saldo-ore">${testoOre(s.saldoMinuti)}</p>
      ${prossima}
      ${avviso}
      <p class="testo-aiuto piccolo">Per usarle: Calendario → tocca il giorno → ⏱️ Recupero ore.</p>
    </div>`;
}
