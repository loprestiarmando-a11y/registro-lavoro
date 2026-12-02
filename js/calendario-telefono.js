/* =========================================================
   CALENDARIO-TELEFONO.JS – turni nel calendario di iPhone/Android
   Crea un file .ics (il formato standard dei calendari) con i
   turni dei prossimi mesi. Aprendolo sul telefono, il calendario
   (Apple, Google, Samsung…) aggiunge tutti i turni in una volta.
   ========================================================= */

import { leggiImpostazioni, leggiGiornate } from './storage.js';
import { infoGiorno } from './turni.js';
import { oggiISO, aggiungiGiorni, giorniTra } from './date.js';

/** "2026-12-01" → "20261201" (formato date dei calendari) */
const dataIcs = (iso) => iso.replaceAll('-', '');

/** "07:00" → "070000" */
const oraIcs = (ora) => `${ora.replace(':', '')}00`;

/** Toglie dal testo i caratteri che nel formato .ics hanno un significato speciale */
const testoIcs = (testo) => testo.replace(/[\\,;]/g, (c) => `\\${c}`);

/** Data e ora di adesso in UTC, es. "20261201T173000Z" */
function adessoUtc() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
}

/**
 * Crea l'evento di un giorno (o null se quel giorno non va esportato).
 * Gli orari sono "locali": il telefono li mostra all'ora italiana.
 */
function eventoDelGiorno(info, includiRiposi) {
  const giorno = dataIcs(info.data);
  const dopo = dataIcs(aggiungiGiorni(info.data, 1));
  const rep = info.reperibile ? ' · reperibile' : '';
  const festa = info.festa && info.codice !== 'FEST' ? ` · ${info.festa}` : '';
  let inizio;
  let fine;
  let titolo;

  if (info.assenza) {
    // Ferie e malattia: evento di tutta la giornata
    inizio = `DTSTART;VALUE=DATE:${giorno}`;
    fine = `DTEND;VALUE=DATE:${dopo}`;
    titolo = info.nome;
  } else if (info.codice === 'FEST') {
    // Festività (giorno libero): sempre esportata
    inizio = `DTSTART;VALUE=DATE:${giorno}`;
    fine = `DTEND;VALUE=DATE:${dopo}`;
    titolo = `FEST · ${info.festa}${rep}`;
  } else if (info.riposo) {
    // Riposi: solo se richiesti, oppure se sei reperibile (RGLS dopo P)
    if (!includiRiposi && !info.reperibile) return null;
    inizio = `DTSTART;VALUE=DATE:${giorno}`;
    fine = `DTEND;VALUE=DATE:${dopo}`;
    titolo = `Riposo ${info.sigla}${rep}${festa}`;
  } else {
    // Turni di lavoro con orario. La N inizia la sera prima alle 22.
    const giornoInizio = info.iniziaGiornoPrima ? dataIcs(aggiungiGiorni(info.data, -1)) : giorno;
    inizio = `DTSTART:${giornoInizio}T${oraIcs(info.inizio)}`;
    fine = `DTEND:${giorno}T${oraIcs(info.fine)}`;
    titolo = `Turno ${info.sigla} · ${info.nome}${rep}${festa}`;
  }

  return [
    'BEGIN:VEVENT',
    // Codice fisso per ogni giorno: aiuta il calendario a riconoscere lo stesso turno
    `UID:turno-${giorno}@registro-lavoro`,
    `DTSTAMP:${adessoUtc()}`,
    inizio,
    fine,
    `SUMMARY:${testoIcs(titolo)}`,
    'TRANSP:TRANSPARENT',   // non segna il tempo come "occupato"
    'END:VEVENT',
  ].join('\r\n');
}

/**
 * Crea il testo del file .ics.
 * @param {number} mesi - quanti mesi esportare a partire da oggi
 * @param {boolean} includiRiposi - aggiungere anche i giorni di riposo
 */
export function creaCalendarioIcs(mesi, includiRiposi) {
  const imp = leggiImpostazioni();
  const giornate = leggiGiornate();
  const da = oggiISO();
  const fineData = new Date();
  fineData.setMonth(fineData.getMonth() + mesi);
  const giorni = giorniTra(da, fineData.toISOString().slice(0, 10));

  const eventi = [];
  for (let i = 0; i < giorni; i++) {
    const evento = eventoDelGiorno(infoGiorno(aggiungiGiorni(da, i), imp, giornate), includiRiposi);
    if (evento) eventi.push(evento);
  }

  return {
    numeroEventi: eventi.length,
    testo: [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Registro Lavoro//Turni//IT',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Turni lavoro',
      ...eventi,
      'END:VCALENDAR',
    ].join('\r\n') + '\r\n',
  };
}
