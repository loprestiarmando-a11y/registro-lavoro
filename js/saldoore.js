/* =========================================================
   SALDOORE.JS – monte ore dello straordinario
   - ogni ora di straordinario va nel monte ore
   - ogni giorno "RO" (Recupero ore) segnato nel calendario
     consuma le ore più vecchie ancora valide
   - le ore NON recuperate entro 2 mesi vengono pagate:
     finiscono nella busta del periodo in cui scadono
   ========================================================= */

import { leggiInterventi, leggiGiornate } from './storage.js';
import { oggiISO, aISO, formatoLungo } from './date.js';
import { straordinariDaCambi } from './cambiriposo.js';
import { leggiDatiFerie } from './ferie.js';
import { htmlRigaSaldo } from './utili.js';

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
 * Calcola il monte ore dello straordinario.
 * Restituisce:
 *  - accumuli: uno per ogni straordinario, con
 *    minuti, usati, residuo, scadenza e se è già stato pagato
 *  - usi: i giorni RO con i minuti coperti e quelli "scoperti"
 *  - saldoMinuti: ore ancora da recuperare oggi
 *  - prossimaScadenza: il primo accumulo che scadrà
 */
export function calcolaSaldoOre(prova = null) {
  const accumuli = [...leggiInterventi(), ...straordinariDaCambi()]
    .filter((i) => i.straordinario && i.minutiStraordinario)
    .map((i) => ({
      data: i.data,
      minuti: i.minutiStraordinario,
      usati: 0,
      prelievi: [],
      scadenza: dopoMesi(i.data, MESI_SCADENZA_RECUPERO),
    }))
    .sort((a, b) => a.data.localeCompare(b.data));

  // Ore che avevi già prima di usare l'app (Impostazioni)
  const f = leggiDatiFerie();
  if (Number(f.monteOreIniziale) > 0) {
    const data = f.monteOreData || oggiISO();
    accumuli.push({ data, minuti: Number(f.monteOreIniziale), usati: 0, prelievi: [], scadenza: dopoMesi(data, MESI_SCADENZA_RECUPERO), iniziale: true });
    accumuli.sort((a, b) => a.data.localeCompare(b.data));
  }

  // prova = { giorno, minuti }: come sarebbe se in quel giorno recuperassi quei minuti
  const giornate = { ...leggiGiornate() };
  if (prova) giornate[prova.giorno] = { tipo: 'recuperoOre', minuti: prova.minuti };
  const usi = Object.keys(giornate)
    .filter((iso) => giornate[iso].tipo === 'recuperoOre')
    .sort()
    .map((iso) => ({ data: iso, minuti: giornate[iso].minuti ?? MINUTI_GIORNO_RECUPERO, scoperti: 0 }));

  // Ogni recupero usa le ore più vecchie già fatte e non ancora scadute
  for (const uso of usi) {
    let resto = uso.minuti;
    for (const a of accumuli) {
      if (resto <= 0) break;
      if (a.data > uso.data || a.scadenza <= uso.data) continue;
      const prendo = Math.min(resto, a.minuti - a.usati);
      a.usati += prendo;
      if (prendo) a.prelievi.push({ data: uso.data, minuti: prendo });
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

/**
 * Ci sono abbastanza ore per recuperare quei minuti in quel giorno,
 * senza lasciare scoperti gli altri recuperi già segnati?
 * Restituisce i minuti che mancano (0 = va bene).
 */
export function minutiMancantiPerRecupero(giorno, minuti) {
  const scoperti = (s) => s.usi.reduce((t, u) => t + u.scoperti, 0);
  const giornate = leggiGiornate();
  // Senza il giorno scelto (se era già un recupero, lo sto modificando)
  const senza = giornate[giorno]?.tipo === 'recuperoOre'
    ? calcolaSaldoOre({ giorno, minuti: 0 })
    : calcolaSaldoOre();
  return Math.max(0, scoperti(calcolaSaldoOre({ giorno, minuti })) - scoperti(senza));
}

/** Le ore fatte tra due date e non ancora recuperate alla data di chiusura: { data, residuo } */
export function oreNonRecuperate(da, a, chiusura) {
  return calcolaSaldoOre().accumuli
    .filter((x) => x.data >= da && x.data <= a)
    .map((x) => ({
      data: x.data,
      residuo: x.minuti - x.prelievi.filter((p) => p.data <= chiusura).reduce((t, p) => t + p.minuti, 0),
    }))
    .filter((x) => x.residuo > 0);
}

/** 456 → "7 h 36" */
export function testoOre(minuti) {
  const h = Math.floor(minuti / 60);
  const m = minuti % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** Riquadro per la schermata Oggi (vuoto se non hai mai fatto straordinario) */
export function htmlRiquadroSaldoOre() {
  const s = calcolaSaldoOre();
  if (s.accumuli.length === 0 && s.usi.length === 0) return '';
  const righe = [];
  if (s.prossimaScadenza) {
    righe.push({ testo: `${testoOre(s.prossimaScadenza.residuo)} scadono il ${formatoLungo(s.prossimaScadenza.scadenza)}` });
  }
  const scoperti = s.usi.filter((u) => u.scoperti > 0);
  if (scoperti.length) {
    righe.push({ avviso: true, testo: `Recuperi senza abbastanza ore: ${scoperti.map((u) => `${formatoLungo(u.data)} (mancano ${testoOre(u.scoperti)})`).join(', ')}` });
  }
  return htmlRigaSaldo({ icona: '⏱️', nome: 'Ore a recupero', valore: testoOre(s.saldoMinuti), righe });
}
