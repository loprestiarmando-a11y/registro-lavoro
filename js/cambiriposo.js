/* =========================================================
   CAMBIRIPOSO.JS – quando lavori in un giorno di riposo
   Guarda i cambi turno del calendario:
   - da RGLS a M / N / P / G → tutta la giornata è straordinario
     e va nel monte ore (come ogni straordinario)
   - da RISE a M / N / P / G → maturi un "riposo non goduto"
     (codice 7811) che non scade mai
   ========================================================= */

import { leggiImpostazioni, leggiGiornate } from './storage.js';
import { turnoDaSchema, infoGiorno } from './turni.js';
import { oggiISO, aggiungiGiorni, formatoLungo } from './date.js';
import { leggiDatiFerie } from './ferie.js';

export const TURNI_LAVORATIVI = ['M', 'N', 'P', 'G'];
// Ore di lavoro di una giornata (7 h 36)
const MINUTI_GIORNATA = 456;

/** "07:00" + 456 minuti → "14:36" */
function piuMinuti(ora, minuti) {
  const [h, m] = ora.split(':').map(Number);
  const tot = (h * 60 + m + minuti) % 1440;
  return `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
}

/** Elenco dei giorni di riposo (RGLS o RISE) in cui hai lavorato per un cambio turno */
function cambiSuRiposo(tipoRiposo) {
  const imp = leggiImpostazioni();
  if (!imp.squadra) return [];
  const giornate = leggiGiornate();
  return Object.keys(giornate)
    .filter((iso) => giornate[iso].tipo === 'cambio'
      && TURNI_LAVORATIVI.includes(giornate[iso].turno)
      && turnoDaSchema(iso, imp) === tipoRiposo)
    .sort()
    .map((iso) => ({ iso, giornata: giornate[iso], info: infoGiorno(iso, imp, giornate) }));
}

/**
 * Gli straordinari "automatici" dei cambi da RGLS.
 * Hanno gli stessi campi dello straordinario di un intervento,
 * così busta, riepilogo e saldo ore li contano allo stesso modo.
 * La N inizia alle 22 del giorno prima: la data è quella di inizio.
 */
export function straordinariDaCambi() {
  return cambiSuRiposo('RGLS').map(({ iso, giornata, info }) => {
    const minuti = Math.min(MINUTI_GIORNATA,
      (() => {
        const [h1, m1] = info.inizio.split(':').map(Number);
        const [h2, m2] = info.fine.split(':').map(Number);
        return ((h2 * 60 + m2) - (h1 * 60 + m1) + 1440) % 1440;
      })());
    return {
      id: `cambio-${iso}`,
      daCambio: true,
      giorno: iso,                                   // il giorno del turno
      data: info.iniziaGiornoPrima ? aggiungiGiorni(iso, -1) : iso,   // quando inizia
      turno: giornata.turno,
      straordinario: true,
      straordinarioInizio: info.inizio,
      straordinarioFine: piuMinuti(info.inizio, minuti),
      minutiStraordinario: minuti,
    };
  });
}

/** Riposi non goduti (7811): maturati con i cambi da RISE, usati con i giorni "7811" */
/**
 * Riposi non goduti. Con alGiorno: quanti ne puoi ancora usare in quel giorno
 * (contando quelli maturati prima di quella data e tutti quelli già segnati).
 */
export function calcolaRiposiNonGoduti(alGiorno = null) {
  const oggi = oggiISO();
  const maturati = cambiSuRiposo('RISE').map(({ iso }) => iso);
  const giornate = leggiGiornate();
  const usati = Object.keys(giornate).filter((iso) => giornate[iso].tipo === 'riposo7811').sort();
  const iniziali = Number(leggiDatiFerie().riposi7811Iniziali) || 0;   // quelli che avevi già
  const maturatiOggi = maturati.filter((iso) => iso <= oggi).length;
  return {
    maturati,
    usati,
    iniziali,
    // Quelli ancora da usare (contando anche i giorni 7811 già programmati)
    residui: iniziali + (alGiorno ? maturati.filter((iso) => iso < alGiorno).length : maturatiOggi) - usati.length,
    programmati: maturati.filter((iso) => iso > oggi).length,
  };
}

/** Riquadro per la schermata Oggi (vuoto se non ne hai mai maturati) */
export function htmlRiquadroRiposiNonGoduti() {
  const r = calcolaRiposiNonGoduti();
  if (!r.iniziali && !r.maturati.length && !r.usati.length) return '';
  const ultimo = r.maturati[r.maturati.length - 1];
  return `
    <div class="card">
      <p class="etichetta">🛌 Riposi non goduti (7811)</p>
      <p class="saldo-rng">${Math.max(0, r.residui)} da usare</p>
      ${r.residui < 0 ? `<p class="nota nota-festa">Ne hai segnati ${-r.residui} in più di quelli che hai: controlla il calendario.</p>` : ''}
      ${r.programmati ? `<p class="testo-aiuto">+ ${r.programmati} da cambi turno già segnati nei prossimi giorni.</p>` : ''}
      <p class="testo-aiuto">Non scadono mai.${r.iniziali ? ` Già tuoi ${r.iniziali},` : ''} Maturati con l'app ${r.maturati.length}${ultimo ? ` (ultimo il ${formatoLungo(ultimo)})` : ''}, usati ${r.usati.length}.</p>
      <p class="testo-aiuto piccolo">Nascono quando un RISE diventa M, N, P o G. Per usarne uno: Calendario → tocca il giorno → 🛌 Riposo 7811.</p>
    </div>`;
}
