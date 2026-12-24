/* =========================================================
   BACKUP.JS – esportazione e importazione dei dati
   - JSON: backup completo, da reimportare (cambio telefono)
   - CSV:  elenco interventi da aprire con Excel
   - promemoria se non fai un backup da più di 30 giorni
   ========================================================= */

import {
  esportaTutto, importaTutto, leggiInterventi, leggiUltimoBackup,
  segnaBackupFatto, NOME_APP_BACKUP,
  leggiImpostazioni, leggiGiornate, leggiCambiReperibilita,
} from './storage.js';
import { turnoDaSchema, TIPI_TURNO } from './turni.js';
import { oggiISO, formatoLungo, daISO } from './date.js';
import { NOMI_TIPO } from './interventi.js';
import { chiediConferma, avviso } from './dialogo.js';

// Dopo quanti giorni senza backup compare il promemoria
export const GIORNI_PROMEMORIA = 30;

// =========================================================
// SCARICARE UN FILE
// =========================================================

/**
 * Fa scaricare un file al browser.
 * Creo un link invisibile al file e lo "clicco" da programma.
 */
export function scaricaFile(nomeFile, contenuto, tipo) {
  const file = new Blob([contenuto], { type: tipo });
  const indirizzo = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = indirizzo;
  link.download = nomeFile;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Libero la memoria dopo un attimo
  setTimeout(() => URL.revokeObjectURL(indirizzo), 1000);
}

/** Si può usare "Condividi" con un file? (di solito sì sui telefoni) */
export function condivisionePossibile() {
  try {
    const prova = new File(['x'], 'prova.json', { type: 'application/json' });
    return Boolean(navigator.canShare && navigator.canShare({ files: [prova] }));
  } catch {
    return false;
  }
}

// =========================================================
// JSON (backup completo)
// =========================================================

function nomeFileBackup() {
  return `registro-lavoro-backup-${oggiISO()}.json`;
}

/** Scarica il backup completo in un file .json */
export function esportaJSON() {
  const testo = JSON.stringify(esportaTutto(), null, 2);
  scaricaFile(nomeFileBackup(), testo, 'application/json');
  segnaBackupFatto();
}

/**
 * Apre il menu "Condividi" del telefono con il file di backup:
 * puoi mandarlo su WhatsApp, Google Drive, email…
 */
export async function condividiJSON() {
  const testo = JSON.stringify(esportaTutto(), null, 2);
  const file = new File([testo], nomeFileBackup(), { type: 'application/json' });
  try {
    await navigator.share({ files: [file], title: 'Backup Registro Lavoro' });
    segnaBackupFatto();
  } catch (errore) {
    // Se hai chiuso il menu senza scegliere non è un errore
    if (errore.name !== 'AbortError') {
      avviso('Condivisione non riuscita', 'Prova con "Scarica backup".');
    }
  }
}

/** Controlla che un oggetto letto da file sia davvero un nostro backup */
function backupValido(dati) {
  return dati
    && dati.app === NOME_APP_BACKUP
    && typeof dati.impostazioni === 'object' && dati.impostazioni !== null
    && typeof dati.giornate === 'object' && dati.giornate !== null
    && Array.isArray(dati.interventi);
}

/** Legge il file scelto e, dopo la conferma, sostituisce i dati */
export async function importaJSON(file) {
  let dati;
  try {
    dati = JSON.parse(await file.text());
  } catch {
    avviso('File non leggibile', 'Il file scelto non è un backup valido (.json).');
    return;
  }

  if (!backupValido(dati)) {
    avviso('File non riconosciuto', 'Questo file non è un backup di Registro Lavoro.');
    return;
  }

  const dataBackup = dati.esportato ? formatoLungo(dati.esportato.slice(0, 10)) : 'data sconosciuta';
  const conferma = await chiediConferma(
    'Ripristinare questo backup?',
    `Backup del ${dataBackup} con ${dati.interventi.length} interventi. ` +
      'I dati attuali su questo telefono verranno SOSTITUITI.',
    'Ripristina',
  );
  if (!conferma) return;

  if (!importaTutto(dati)) return;   // l'avviso "memoria piena" lo mostra app.js
  avviso('Backup ripristinato ✅', `${dati.interventi.length} interventi caricati.`);
}

// =========================================================
// CSV (per Excel)
// =========================================================

/**
 * Prepara una cella CSV: se contiene ; " o a capo la metto tra virgolette
 * (e raddoppio le virgolette interne), come vuole Excel.
 */
function cella(valore) {
  const testo = String(valore ?? '');
  return /[;"\n\r]/.test(testo) ? `"${testo.replaceAll('"', '""')}"` : testo;
}

/** Scarica gli interventi in un file .csv che si apre con Excel */
export function esportaCSV() {
  const intestazione = [
    'Data', 'Giorno', 'Ora inizio', 'Ora fine', 'Tipo', 'Luoghi',
    'Motivazione', 'Mansioni superiori', 'Reperibilità', 'Disponibilità',
    'Straordinario inizio', 'Straordinario fine', 'Ore straordinario',
    'Spese vitto', 'Spese pernottamento', 'Km auto propria', 'Altre spese',
  ];
  const numero = (n) => (Number(n) ? Number(n).toLocaleString('it-IT') : '');

  const righe = leggiInterventi()
    .sort((a, b) => (a.data + a.oraInizio).localeCompare(b.data + b.oraInizio))
    .map((i) => [
      daISO(i.data).toLocaleDateString('it-IT'),     // 01/12/2026
      formatoLungo(i.data).split(' ')[0],            // martedì
      i.oraInizio,
      i.oraFine,
      NOMI_TIPO[i.tipo],
      i.luoghi.join(' > '),
      i.motivazione,
      i.mansioniSuperiori ? 'Sì' : 'No',
      i.reperibilita ? 'Sì' : 'No',
      i.disponibilita ? 'Sì' : 'No',
      i.straordinario ? i.straordinarioInizio : '',
      i.straordinario ? i.straordinarioFine : '',
      // ore in decimali con la virgola (es. 2,5) così Excel le può sommare
      i.straordinario && i.minutiStraordinario
        ? (i.minutiStraordinario / 60).toLocaleString('it-IT', { maximumFractionDigits: 2 })
        : '',
      numero(i.spesaVitto),
      numero(i.spesaAlloggio),
      numero(i.km),
      numero(i.spesaAltro),
    ]);

  // Il ";" come separatore è quello che usa Excel in italiano.
  // "﻿" all'inizio serve a Excel per leggere bene gli accenti.
  const testo = '﻿' + [intestazione, ...righe]
    .map((riga) => riga.map(cella).join(';'))
    .join('\r\n');

  scaricaFile(`registro-lavoro-interventi-${oggiISO()}.csv`, testo, 'text/csv;charset=utf-8');
}


// Cosa vuol dire ogni giornata segnata nel calendario
const NOMI_GIORNATA = {
  ferie: 'Ferie',
  malattia: 'Malattia',
  recupero: 'Recupero festività',
  recuperoOre: 'Recupero ore (monte ore)',
  festSoppressa: 'Festività soppressa',
  riposo7811: 'Riposo non goduto',
  donazione: 'Donazione sangue',
  studio: 'Permesso studio',
  cambio: 'Cambio turno',
};

/** Scarica le giornate del calendario (ferie, permessi, cambi turno…) in un .csv per Excel */
export function esportaGiornateCSV() {
  const imp = leggiImpostazioni();
  const giornate = leggiGiornate();
  const cambiRep = leggiCambiReperibilita();
  const giorni = [...new Set([...Object.keys(giornate), ...Object.keys(cambiRep)])].sort();
  const sigla = (codice) => TIPI_TURNO[codice]?.sigla || codice || '';

  const intestazione = ['Data', 'Giorno', 'Turno da tabella', 'Cosa', 'Turno fatto', 'Ore usate', 'Reperibilità', 'Collega'];
  const righe = giorni.map((iso) => {
    const g = giornate[iso];
    const rep = cambiRep[iso];
    return [
      daISO(iso).toLocaleDateString('it-IT'),
      formatoLungo(iso).split(' ')[0],
      imp.squadra ? sigla(turnoDaSchema(iso, imp)) : '',
      g ? (NOMI_GIORNATA[g.tipo] || g.tipo) : '',
      g?.tipo === 'cambio' ? sigla(g.turno) : '',
      g?.tipo === 'recuperoOre' || (g?.tipo === 'festSoppressa' && g.minuti) ? ((g.minuti ?? 456) / 60).toLocaleString('it-IT', { maximumFractionDigits: 2 }) : '',
      rep ? (rep.stato === 'presa' ? 'Presa da un collega' : 'Ceduta a un collega') : '',
      rep?.collega || '',
    ];
  });

  if (!righe.length) {
    avviso('Niente da esportare', 'Nel calendario non hai ancora segnato ferie, permessi, recuperi o cambi turno.');
    return;
  }
  const testo = '\uFEFF' + [intestazione, ...righe].map((riga) => riga.map(cella).join(';')).join('\r\n');
  scaricaFile(`registro-lavoro-giornate-${oggiISO()}.csv`, testo, 'text/csv;charset=utf-8');
}
// =========================================================
// PROMEMORIA
// =========================================================

/**
 * Quanti giorni sono passati dall'ultimo backup.
 * null = backup mai fatto.
 */
export function giorniDallUltimoBackup() {
  const ultimo = leggiUltimoBackup();
  if (!ultimo) return null;
  return Math.floor((Date.now() - new Date(ultimo).getTime()) / 86400000);
}

/** Serve il promemoria? Solo se hai dei dati da salvare */
export function serveBackup() {
  if (leggiInterventi().length === 0) return false;
  const giorni = giorniDallUltimoBackup();
  return giorni === null || giorni >= GIORNI_PROMEMORIA;
}
