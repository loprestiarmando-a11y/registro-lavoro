/* =========================================================
   TURNI.JS – il "cervello" dei turni
   Qui si calcola che turno fai in un certo giorno,
   con quale orario e se sei reperibile.
   ========================================================= */

import { giorniTra, giornoSettimana, aggiungiGiorni, lunediDi } from './date.js';
import { nomeFestivita } from './festivita.js';
import { leggiCambiReperibilita } from './storage.js';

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
  G:    { sigla: 'G',    nome: 'Giornata',   classe: 'turno-g' },
  RISE: { sigla: 'RISE', nome: 'Riposo',     classe: 'turno-riposo', riposo: true },
  RGLS: { sigla: 'RGLS', nome: 'Riposo',     classe: 'turno-riposo', riposo: true },
  // Festività: nei giorni festivi prende il posto di qualsiasi turno (sei libero)
  FEST: { sigla: 'FEST', nome: 'Festività',  classe: 'turno-fest',   riposo: true },
  // Giornate di assenza (non vengono dalla tabella, le segni tu)
  FERIE:    { sigla: 'FER', nome: 'Ferie',    classe: 'turno-ferie',    assenza: true },
  MALATTIA: { sigla: 'MAL', nome: 'Malattia', classe: 'turno-malattia', assenza: true },
  // Recupero riposo da festività (7814): giorno libero che "consuma" un recupero
  RECUPERO: { sigla: 'REC', nome: 'Recupero festività', classe: 'turno-rec', assenza: true },
  // Giorno libero che "consuma" ore del monte ore straordinario
  RECUPERO_ORE: { sigla: 'RO', nome: 'Recupero ore', classe: 'turno-ro', assenza: true },
  FEST_SOPPRESSA: { sigla: 'FS', nome: 'Festività soppressa', classe: 'turno-fs', assenza: true },
  // Giorno libero che usa un riposo non goduto (7811)
  RIPOSO_7811: { sigla: '7811', nome: 'Riposo non goduto', classe: 'turno-rng', assenza: true },
  DONAZIONE: { sigla: 'DON', nome: 'Donazione sangue', classe: 'turno-don', assenza: true },
  STUDIO: { sigla: 'STU', nome: 'Permesso studio', classe: 'turno-stu', assenza: true },
};

// I turni che puoi scegliere con "Cambio turno"
export const TURNI_SCEGLIBILI = ['M', 'P', 'N', 'G', 'RISE', 'RGLS'];

/**
 * Quale riga della tabella usa la squadra in quella data.
 * Ogni settimana si scende di una riga: A → B → C → D → A …
 * Restituisce un numero da 0 (riga A) a 3 (riga D).
 */
function indiceRiga(iso, imp) {
  // Settimane intere passate dalla data di riferimento (negative se prima)
  let settimane = Math.floor(giorniTra(imp.dataRiferimento, iso) / 7);
  let indice = SQUADRE.indexOf(squadraDiPartenza(imp)) + settimane;

  // Salti di riga ("dal giorno X uso la riga Y") e cambi squadra ("dal giorno X
  // passo alla squadra Z"): vale l'ultimo già iniziato, SOLO dal giorno X in poi.
  // I giorni prima restano come erano.
  const eventi = [
    ...(imp.variazioni || []).map((v) => ({ dal: v.dal, riga: v.riga })),
    ...(imp.cambiSquadra || []).map((c) => ({ dal: c.dal, squadra: c.squadra })),
  ].sort((a, b) => a.dal.localeCompare(b.dal));
  for (const e of eventi) {
    if (e.dal > iso) break;
    if (e.riga) {
      // Le settimane si contano dal lunedì della settimana del salto
      settimane = Math.floor(giorniTra(lunediDi(e.dal), iso) / 7);
      indice = SQUADRE.indexOf(e.riga) + settimane;
    } else {
      // Squadra nuova: la sua riga normale di quel giorno
      settimane = Math.floor(giorniTra(imp.dataRiferimento, iso) / 7);
      indice = SQUADRE.indexOf(e.squadra) + settimane;
    }
  }

  // Il "% 4" fa ripartire il conto da A dopo D (anche con numeri negativi)
  return ((indice % 4) + 4) % 4;
}

/**
 * La squadra prima di qualsiasi cambio. imp.squadra è l'ultima squadra scelta;
 * se ci sono cambi squadra, quella di partenza è salvata nel primo cambio.
 */
function squadraDiPartenza(imp) {
  const cambi = [...(imp.cambiSquadra || [])].sort((a, b) => a.dal.localeCompare(b.dal));
  return cambi.length ? cambi[0].prima : imp.squadra;
}

/** La squadra in quella data (tiene conto dei cambi squadra) */
export function squadraIl(iso, imp) {
  let squadra = squadraDiPartenza(imp);
  for (const c of [...(imp.cambiSquadra || [])].sort((a, b) => a.dal.localeCompare(b.dal))) {
    if (c.dal <= iso) squadra = c.squadra;
  }
  return squadra;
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
 * 1. Se hai segnato ferie, malattia o un cambio turno, vale quello
 *    (così puoi segnare un festivo in cui hai lavorato).
 * 2. Nei giorni FESTIVI il turno diventa FEST: sei libero.
 * 3. Altrimenti vale la tabella.
 * @param {object} giornate - le giornate speciali salvate
 */
export function turnoEffettivo(iso, imp, giornate = {}) {
  const speciale = giornate[iso];
  if (speciale) {
    if (speciale.tipo === 'ferie')    return 'FERIE';
    if (speciale.tipo === 'malattia') return 'MALATTIA';
    if (speciale.tipo === 'recupero') return 'RECUPERO';
    if (speciale.tipo === 'recuperoOre') return 'RECUPERO_ORE';
    if (speciale.tipo === 'festSoppressa') return 'FEST_SOPPRESSA';
    if (speciale.tipo === 'riposo7811') return 'RIPOSO_7811';
    if (speciale.tipo === 'donazione') return 'DONAZIONE';
    if (speciale.tipo === 'studio') return 'STUDIO';
    if (speciale.tipo === 'cambio')   return speciale.turno;
  }
  if (nomeFestivita(iso)) return 'FEST';
  return turnoDaSchema(iso, imp);
}

/**
 * Tutte le informazioni su un giorno, pronte da mostrare.
 * Restituisce null se non hai ancora scelto la squadra.
 * Le regole (M fino alle 13, reperibilità) usano i turni EFFETTIVI:
 * se domani sei in ferie invece che in N, oggi esci alle 14:36.
 */
export function infoGiorno(iso, imp, giornate = {}, cambiRep = null) {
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
    festa: nomeFestivita(iso),                  // es. "Natale", oppure null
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
  } else if (codice === 'G') {
    info.inizio = '08:30';
    info.fine = '17:06';
  } else if (codice === 'N') {
    info.inizio = '22:00';
    info.fine = '05:36';
    info.iniziaGiornoPrima = true;
  }

  // ---- Reperibilità ----
  // 1. Sempre nei giorni P.
  // 2. Un FEST che ha preso il posto di un P (festività) resta reperibile:
  //    per questa regola conta il turno della tabella.
  // 3. Il RGLS di DOMENICA è reperibile se il sabato prima c'era un P:
  //    vale il P della tabella anche se il sabato è diventato FEST
  //    o l'hai cambiato a mano (ferie, malattia, cambio turno).
  const turnoPerRegola = codice === 'FEST' && !giornate[iso] ? info.previsto : codice;
  const isoIeri = aggiungiGiorni(iso, -1);
  const sabatoEraP = turnoDaSchema(isoIeri, imp) === 'P' || ieri === 'P';
  const domenica = giornoSettimana(iso) === 6;
  info.reperibileDaRegola = turnoPerRegola === 'P'
    || (turnoPerRegola === 'RGLS' && domenica && sabatoEraP);

  // 4. Cambi di reperibilità segnati a mano: vincono sulla regola,
  //    e il turno del giorno resta quello che è.
  const cambi = cambiRep || leggiCambiReperibilita();
  info.cambioRep = cambi[iso] || null;   // { stato: 'presa'|'ceduta', collega }
  info.reperibile = info.cambioRep ? info.cambioRep.stato === 'presa' : info.reperibileDaRegola;

  return info;
}

/** Testo dell'orario da mostrare, es. "07:00 – 14:36" o "Giornata di riposo" */
export function testoOrario(info) {
  if (info.codice === 'FEST') return info.festa ? `Festività · ${info.festa}` : 'Festività';
  if (info.riposo) return 'Giornata di riposo';
  if (info.codice === 'FERIE') return 'Giornata di ferie';
  if (info.codice === 'MALATTIA') return 'Giornata di malattia';
  if (info.codice === 'RECUPERO') return 'Riposo recuperato (7814)';
  if (info.codice === 'RECUPERO_ORE') return 'Recupero ore di straordinario';
  if (info.codice === 'FEST_SOPPRESSA') return 'Permesso per festività soppressa';
  if (info.codice === 'RIPOSO_7811') return 'Riposo non goduto recuperato (7811)';
  if (info.codice === 'DONAZIONE') return 'Permesso per donazione sangue';
  if (info.codice === 'STUDIO') return 'Permesso studio (università)';
  return `${info.inizio} – ${info.fine}`;
}

/**
 * In quel giorno avresti lavorato? (turno M, N, P o G)
 * Vale il cambio turno se c'è, altrimenti la tabella; i festivi sono liberi.
 * Serve per non segnare ferie, permessi o recuperi in un giorno già libero.
 */
export function giornoLavorativo(iso, imp, giornate = {}) {
  const g = giornate[iso];
  if (g?.tipo === 'cambio') return ['M', 'N', 'P', 'G'].includes(g.turno);
  return !TIPI_TURNO[turnoDaSchema(iso, imp)].riposo && !nomeFestivita(iso);
}
