/* =========================================================
   RECUPERI.JS – recupero riposi da festività (codice 7814)
   - Quando una festività cade in un giorno che IN TABELLA era RISE,
     nasce un recupero da usare entro 90 giorni.
   - Il recupero si usa segnando nel calendario un giorno "REC".
   - Ogni giorno REC consuma il recupero più vecchio ancora valido.
   ========================================================= */

import { leggiImpostazioni, leggiGiornate } from './storage.js';
import { turnoDaSchema } from './turni.js';
import { nomeFestivita } from './festivita.js';
import { oggiISO, aggiungiGiorni, giorniTra, daISO, formatoLungo } from './date.js';

export const GIORNI_VALIDITA = 90;
// Quanto avanti guardo per mostrare i recuperi in arrivo
const GIORNI_IN_ARRIVO = 60;
// Dopo quanti giorni dalla scadenza smetto di mostrare un recupero scaduto
const GIORNI_MOSTRA_SCADUTI = 60;
// Sotto questa soglia il recupero viene evidenziato
const GIORNI_URGENTE = 30;

/** "2026-12-08" → "8/12" */
function dataCorta(iso) {
  const d = daISO(iso);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

/**
 * Calcola tutti i recuperi e il loro stato.
 * Restituisce:
 *  - recuperi: [{ origine, festa, scadenza, usatoIl, stato }]
 *      stato = 'usato' | 'aperto' | 'scaduto' | 'in-arrivo'
 *  - giorniSenzaRecupero: giorni REC che non trovano un recupero valido
 */
export function calcolaRecuperi() {
  const imp = leggiImpostazioni();
  const giornate = leggiGiornate();
  const oggi = oggiISO();
  if (!imp.squadra) return { recuperi: [], giorniSenzaRecupero: [] };

  // 1. Festività cadute su un RISE (dalla data di partenza della tabella in poi)
  const recuperi = [];
  const fine = aggiungiGiorni(oggi, GIORNI_IN_ARRIVO);
  for (let iso = imp.dataRiferimento; iso <= fine; iso = aggiungiGiorni(iso, 1)) {
    const festa = nomeFestivita(iso);
    if (festa && turnoDaSchema(iso, imp) === 'RISE') {
      recuperi.push({ origine: iso, festa, scadenza: aggiungiGiorni(iso, GIORNI_VALIDITA), usatoIl: null });
    }
  }

  // 2. Giorni segnati come REC, dal più vecchio
  const giorniRec = Object.keys(giornate)
    .filter((iso) => giornate[iso].tipo === 'recupero')
    .sort();

  // 3. Ogni REC usa il recupero più vecchio non ancora usato e ancora valido quel giorno
  const giorniSenzaRecupero = [];
  for (const giorno of giorniRec) {
    const libero = recuperi.find((r) => !r.usatoIl && r.origine <= giorno && giorno <= r.scadenza);
    if (libero) libero.usatoIl = giorno;
    else giorniSenzaRecupero.push(giorno);
  }

  // 4. Stato di ogni recupero
  for (const r of recuperi) {
    if (r.usatoIl) r.stato = 'usato';
    else if (r.origine > oggi) r.stato = 'in-arrivo';
    else if (r.scadenza < oggi) r.stato = 'scaduto';
    else r.stato = 'aperto';
  }

  return { recuperi, giorniSenzaRecupero };
}

/** Esiste un recupero ancora libero che si può usare in quel giorno? */
export function recuperoDisponibile(giorno) {
  return calcolaRecuperi().recuperi.some(
    (r) => !r.usatoIl && r.origine <= giorno && giorno <= r.scadenza,
  );
}

/** Quanti giorni REC ci sono in un mese ("AAAA-MM") */
export function recuperiUsatiNelMese(prefisso) {
  const giornate = leggiGiornate();
  return Object.keys(giornate)
    .filter((iso) => iso.startsWith(prefisso) && giornate[iso].tipo === 'recupero')
    .sort()
    .map((iso) => Number(iso.slice(8, 10)));
}

/**
 * Riquadro per la schermata Oggi: sempre visibile quando ci sono
 * recuperi aperti, in arrivo o scaduti da poco.
 */
export function htmlRiquadroRecuperi() {
  const { recuperi, giorniSenzaRecupero } = calcolaRecuperi();
  const oggi = oggiISO();

  const daMostrare = recuperi.filter((r) => r.stato === 'aperto'
    || r.stato === 'in-arrivo'
    || (r.stato === 'scaduto' && giorniTra(r.scadenza, oggi) <= GIORNI_MOSTRA_SCADUTI));

  if (daMostrare.length === 0 && giorniSenzaRecupero.length === 0) return '';

  const righe = daMostrare
    .sort((a, b) => a.scadenza.localeCompare(b.scadenza))
    .map((r) => {
      const mancano = giorniTra(oggi, r.scadenza);
      let stato;
      let classe = '';
      if (r.stato === 'scaduto') {
        stato = `scaduto il ${dataCorta(r.scadenza)}`;
        classe = 'scaduto';
      } else if (r.stato === 'in-arrivo') {
        stato = `matura il ${dataCorta(r.origine)} · da usare entro il ${dataCorta(r.scadenza)}`;
        classe = 'in-arrivo';
      } else {
        stato = `entro il ${dataCorta(r.scadenza)} · ${mancano === 0 ? 'scade oggi' : `mancano ${mancano} giorni`}`;
        if (mancano <= GIORNI_URGENTE) classe = 'urgente';
      }
      return `
        <li class="recupero ${classe}">
          <span class="recupero-festa">${r.festa} <small>(${dataCorta(r.origine)})</small></span>
          <span class="recupero-stato">${stato}</span>
        </li>`;
    }).join('');

  const avvisoSenza = giorniSenzaRecupero.length
    ? `<p class="nota nota-festa">Giorni REC senza un recupero valido: ${giorniSenzaRecupero.map(formatoLungo).join(', ')}</p>`
    : '';

  const aperti = recuperi.filter((r) => r.stato === 'aperto').length;

  return `
    <div class="card riquadro-recuperi">
      <p class="etichetta">♻️ Recuperi festività (7814) · ${aperti} da usare</p>
      <ul class="elenco-recuperi">${righe}</ul>
      ${avvisoSenza}
      <p class="testo-aiuto piccolo">Per usarne uno: Calendario → tocca il giorno → ♻️ Recupero 7814.</p>
    </div>
  `;
}
