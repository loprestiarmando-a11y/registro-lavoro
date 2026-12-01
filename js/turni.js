/* =========================================================
   TURNI.JS – il "cervello" dei turni
   Qui si calcola che turno fai in un certo giorno,
   con quale orario e se sei reperibile.
   ========================================================= */

import { giorniTra, giornoSettimana, aggiungiGiorni, lunediDi } from './date.js';

export const SQUADRE = ['A', 'B', 'C', 'D'];

// Il lunedì della tabella di partenza
export const DATA_RIFERIMENTO = '2026-11-30';

// La tabella dei turni (da lunedì a domenica), riga per riga.
// RISE e RGLS sono scritti sempre maiuscoli: non c'è differenza.
export const SCHEMA_PREDEFINITO = {
  A: ['RISE', 'M', 'N', 'M', 'N', 'RGLS', 'RISE'],
  B: ['M', 'M', 'M', 'N', 'RISE', 'M', 'M'],
  C: ['P', 'P', 'P', 'RGLS', 'M', 'RGLS', 'RISE'],
  D: ['M', 'N', 'M', 'P', 'P', 'P', 'RGLS'],
};

// Descrizione di ogni tipo di turno
export const TIPI_TURNO = {
  M:    { sigla: 'M',    nome: 'Mattina',    classe: 'turno-m' },
  P:    { sigla: 'P',    nome: 'Pomeriggio', classe: 'turno-p' },
  N:    { sigla: 'N',    nome: 'Notte',      classe: 'turno-n' },
  RISE: { sigla: 'RISE', nome: 'Riposo',     classe: 'turno-riposo', riposo: true },
  RGLS: { sigla: 'RGLS', nome: 'Riposo',     classe: 'turno-riposo', riposo: true },
  // Giornate di assenza (non vengono dalla tabella, le segni tu)
  FERIE:    { sigla: 'FER', nome: 'Ferie',    classe: 'turno-ferie',    assenza: true },
  MALATTIA: { sigla: 'MAL', nome: 'Malattia', classe: 'turno-malattia', assenza: true },
};

// I turni che puoi scegliere con "Cambio turno"
export const TURNI_SCEGLIBILI = ['M', 'P', 'N', 'RISE', 'RGLS'];

/**
 * Quale riga della tabella usa la squadra in quella data.
 * Ogni settimana si scende di una riga: A → B → C → D → A …
 * Restituisce un numero da 0 (riga A) a 3 (riga D).
 */
function indiceRiga(iso, imp) {
  // Settimane intere passate dalla data di riferimento (negative se prima)
  let settimane = Math.floor(giorniTra(imp.dataRiferimento, iso) / 7);
  let indice = SQUADRE.indexOf(imp.squadra) + settimane;

  // Variazioni ("dal giorno X uso la riga Y"): vale l'ultima già iniziata.
  // Valgono SOLO dal giorno X in poi: i giorni prima restano come erano.
  // Le settimane si contano comunque dal lunedì di quella settimana.
  const variazioni = [...(imp.variazioni || [])].sort((a, b) => a.dal.localeCompare(b.dal));
  for (const v of variazioni) {
    if (v.dal <= iso) {
      settimane = Math.floor(giorniTra(lunediDi(v.dal), iso) / 7);
      indice = SQUADRE.indexOf(v.riga) + settimane;
    }
  }

  // Il "% 4" fa ripartire il conto da A dopo D (anche con numeri negativi)
  return ((indice % 4) + 4) % 4;
}

/** La lettera della riga che usi in quella data (es. "B") */
export function rigaUsata(iso, imp) {
  return SQUADRE[indiceRiga(iso, imp)];
}

/**
 * La tabella dei turni in vigore in quella data.
 * imp.schema è la tabella di partenza; imp.tabelle contiene le
 * tabelle nuove, ognuna valida dal suo giorno "dal" in poi.
 * Così una tabella nuova NON cambia mai i giorni passati.
 */
export function tabellaInVigore(iso, imp) {
  let schema = imp.schema;
  const tabelle = [...(imp.tabelle || [])].sort((a, b) => a.dal.localeCompare(b.dal));
  for (const t of tabelle) {
    if (t.dal <= iso) schema = t.schema;
  }
  return schema;
}

/** Il turno previsto dalla tabella in quel giorno (es. "M") */
export function turnoDaSchema(iso, imp) {
  const riga = SQUADRE[indiceRiga(iso, imp)];
  return tabellaInVigore(iso, imp)[riga][giornoSettimana(iso)];
}

/**
 * Il turno che fai davvero quel giorno.
 * Prima guardo se hai segnato ferie, malattia o un cambio turno;
 * altrimenti vale la tabella.
 * @param {object} giornate - le giornate speciali salvate
 */
export function turnoEffettivo(iso, imp, giornate = {}) {
  const speciale = giornate[iso];
  if (speciale) {
    if (speciale.tipo === 'ferie')    return 'FERIE';
    if (speciale.tipo === 'malattia') return 'MALATTIA';
    if (speciale.tipo === 'cambio')   return speciale.turno;
  }
  return turnoDaSchema(iso, imp);
}

/**
 * Tutte le informazioni su un giorno, pronte da mostrare.
 * Restituisce null se non hai ancora scelto la squadra.
 * Le regole (M fino alle 13, reperibilità) usano i turni EFFETTIVI:
 * se domani sei in ferie invece che in N, oggi esci alle 14:36.
 */
export function infoGiorno(iso, imp, giornate = {}) {
  if (!imp.squadra) return null;

  const codice = turnoEffettivo(iso, imp, giornate);
  const ieri   = turnoEffettivo(aggiungiGiorni(iso, -1), imp, giornate);
  const domani = turnoEffettivo(aggiungiGiorni(iso, 1), imp, giornate);
  const tipo   = TIPI_TURNO[codice];

  const info = {
    data: iso,
    codice,
    ...tipo,
    previsto: turnoDaSchema(iso, imp),          // turno della tabella
    modifica: giornate[iso] ? giornate[iso].tipo : null, // ferie / malattia / cambio
    inizio: null,
    fine: null,
    iniziaGiornoPrima: false,   // vero per la N (parte alle 22 del giorno prima)
    uscitaAnticipata: false,    // vero per la M seguita da una N
    reperibile: false,
  };

  // ---- Orari ----
  if (codice === 'M') {
    info.inizio = '07:00';
    // Se domani c'è la N, stasera alle 22 riattacchi: esci alle 13
    info.uscitaAnticipata = domani === 'N';
    info.fine = info.uscitaAnticipata ? '13:00' : '14:36';
  } else if (codice === 'P') {
    info.inizio = '13:24';
    info.fine = '21:00';
  } else if (codice === 'N') {
    info.inizio = '22:00';
    info.fine = '05:36';
    info.iniziaGiornoPrima = true;
  }

  // ---- Reperibilità ----
  // Sempre nei giorni P. Nel RGLS solo se cade di DOMENICA
  // e il giorno prima (sabato) c'era un P.
  const domenica = giornoSettimana(iso) === 6;
  info.reperibile = codice === 'P' || (codice === 'RGLS' && domenica && ieri === 'P');

  return info;
}

/** Testo dell'orario da mostrare, es. "07:00 – 14:36" o "Giornata di riposo" */
export function testoOrario(info) {
  if (info.riposo) return 'Giornata di riposo';
  if (info.assenza) return info.codice === 'FERIE' ? 'Giornata di ferie' : 'Giornata di malattia';
  return `${info.inizio} – ${info.fine}`;
}
