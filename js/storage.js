/* =========================================================
   STORAGE.JS – salvataggio dei dati sul telefono
   Uso il "localStorage" del browser: una specie di piccolo
   archivio che resta salvato anche chiudendo l'app.
   TUTTO il salvataggio passa da questo file: se un giorno
   volessimo cambiare sistema, cambieremo solo qui.
   ========================================================= */

import { SCHEMA_PREDEFINITO, DATA_RIFERIMENTO } from './turni.js';

// Nome con cui i dati vengono salvati nel browser
/**
 * Legge un dato salvato. Se è rovinato (es. telefono spento mentre salvava)
 * l'app si apre lo stesso: parto da vuoto e tengo una copia di quello rovinato.
 */
function leggiJSON(testo, vuoto) {
  if (!testo) return vuoto;
  try {
    return JSON.parse(testo);
  } catch {
    // Una sola copia (questa funzione viene chiamata spesso): basta per recuperarlo a mano
    if (!localStorage.getItem('registroLavoro.copiaRovinata')) localStorage.setItem('registroLavoro.copiaRovinata', testo);
    console.warn('Dato salvato rovinato: ne ho tenuto una copia e riparto da vuoto');
    return vuoto;
  }
}

const CHIAVE_IMPOSTAZIONI = 'registroLavoro.impostazioni';

/** Le impostazioni di partenza, la prima volta che apri l'app */
function impostazioniPredefinite() {
  return {
    squadra: null,                               // A, B, C o D
    dataRiferimento: DATA_RIFERIMENTO,           // lunedì della tabella
    schema: structuredClone(SCHEMA_PREDEFINITO), // copia della tabella
    variazioni: [],                              // salti di riga, ognuno valido "dal" giorno X
    cambiSquadra: [],                            // cambi squadra { dal, prima, squadra }: valgono dal giorno "dal"
    tabelle: [],                                 // tabelle nuove, ognuna valida "dal" giorno X
  };
}

/** Legge le impostazioni salvate (o quelle di partenza) */
export function leggiImpostazioni() {
  const testo = localStorage.getItem(CHIAVE_IMPOSTAZIONI);
  const salvate = leggiJSON(testo, {});
  // Unisco: i valori salvati hanno la precedenza su quelli di partenza
  return { ...impostazioniPredefinite(), ...salvate };
}

/** Salva le impostazioni e avvisa l'app che qualcosa è cambiato */
export function salvaImpostazioni(impostazioni, { silenzioso = false } = {}) {
  localStorage.setItem(CHIAVE_IMPOSTAZIONI, JSON.stringify(impostazioni));
  // "silenzioso": non ridisegno tutto (serve mentre compili un modulo,
  // così il campo successivo non perde il cursore)
  if (!silenzioso) avvisaCambiamento();
}

// ---------------------------------------------------------
// GIORNATE SPECIALI (ferie, malattia, cambio turno)
// Salvo SOLO i giorni diversi dalla tabella, così:
// {
//   "2026-12-05": { "tipo": "ferie" },
//   "2026-12-09": { "tipo": "cambio", "turno": "P" }
// }
// ---------------------------------------------------------
const CHIAVE_GIORNATE = 'registroLavoro.giornate';

/** Legge tutte le giornate speciali */
export function leggiGiornate() {
  const testo = localStorage.getItem(CHIAVE_GIORNATE);
  return leggiJSON(testo, {});
}

/**
 * Salva (o cancella) la giornata speciale di uno o più giorni.
 * @param {string[]} date - elenco di date "AAAA-MM-GG"
 * @param {object|null} dati - es. { tipo: 'ferie' }; null = torna alla tabella
 */
export function salvaGiornate(date, dati) {
  const giornate = leggiGiornate();
  for (const iso of date) {
    if (dati) giornate[iso] = dati;
    else delete giornate[iso];
  }
  localStorage.setItem(CHIAVE_GIORNATE, JSON.stringify(giornate));
  avvisaCambiamento();
}

// ---------------------------------------------------------
// CAMBI DI REPERIBILITÀ (indipendenti dal turno)
// {
//   "2026-12-09": { "stato": "presa",   "collega": "Mario" },  // fai tu la sua
//   "2026-12-15": { "stato": "ceduta",  "collega": "Luca" }    // la fa lui al posto tuo
// }
// ---------------------------------------------------------
const CHIAVE_CAMBI_REP = 'registroLavoro.cambiReperibilita';

/** Legge tutti i cambi di reperibilità */
export function leggiCambiReperibilita() {
  const testo = localStorage.getItem(CHIAVE_CAMBI_REP);
  return leggiJSON(testo, {});
}

/**
 * Salva (o cancella) il cambio di reperibilità di un giorno.
 * @param {object|null} dati - { stato: 'presa'|'ceduta', collega } oppure null
 */
export function salvaCambioReperibilita(iso, dati) {
  const cambi = leggiCambiReperibilita();
  if (dati) cambi[iso] = dati;
  else delete cambi[iso];
  localStorage.setItem(CHIAVE_CAMBI_REP, JSON.stringify(cambi));
  avvisaCambiamento();
}

// ---------------------------------------------------------
// INTERVENTI
// Un elenco di oggetti, uno per ogni uscita:
// {
//   id, data, oraInizio, oraFine,
//   tipo: "trasferta" | "indennita" | "formazione",
//   motivazione, luoghi: ["Firenze SMN", "Prato"],
//   mansioniSuperiori: true/false, reperibilita: true/false,
//   creato, modificato   (date e ore di salvataggio)
// }
// ---------------------------------------------------------
const CHIAVE_INTERVENTI = 'registroLavoro.interventi';

/** Legge tutti gli interventi */
export function leggiInterventi() {
  const testo = localStorage.getItem(CHIAVE_INTERVENTI);
  return leggiJSON(testo, []);
}

function scriviInterventi(elenco) {
  localStorage.setItem(CHIAVE_INTERVENTI, JSON.stringify(elenco));
  avvisaCambiamento();
}

/** Salva un intervento: se esiste già (stesso id) lo sostituisce, altrimenti lo aggiunge */
export function salvaIntervento(intervento) {
  const elenco = leggiInterventi();
  const posizione = elenco.findIndex((i) => i.id === intervento.id);
  if (posizione >= 0) elenco[posizione] = intervento;
  else elenco.push(intervento);
  scriviInterventi(elenco);
}

/** Elimina l'intervento con quell'id */
export function eliminaIntervento(id) {
  scriviInterventi(leggiInterventi().filter((i) => i.id !== id));
}

// ---------------------------------------------------------
// BUSTE VERE (per il controllo con la previsione)
// { "2026-11": { netto: 2311.19, chiamateRep: 3, … } }
// ---------------------------------------------------------
const CHIAVE_BUSTE_REALI = 'registroLavoro.busteReali';

export function leggiBusteReali() {
  const testo = localStorage.getItem(CHIAVE_BUSTE_REALI);
  return leggiJSON(testo, {});
}

/** Salva (o cancella, con dati = null) la busta vera di un mese "AAAA-MM" */
export function salvaBustaReale(mese, dati) {
  const buste = leggiBusteReali();
  if (dati) buste[mese] = dati;
  else delete buste[mese];
  localStorage.setItem(CHIAVE_BUSTE_REALI, JSON.stringify(buste));
  window.dispatchEvent(new Event('busta-aggiornata'));
}

// ---------------------------------------------------------
// BACKUP: tutti i dati in un unico oggetto, e viceversa
// ---------------------------------------------------------
const CHIAVE_ULTIMO_BACKUP = 'registroLavoro.ultimoBackup';
export const NOME_APP_BACKUP = 'registroLavoro';

/** Raccoglie TUTTI i dati in un oggetto pronto da salvare in un file */
export function esportaTutto() {
  return {
    app: NOME_APP_BACKUP,   // per riconoscere i nostri file di backup
    versione: 1,
    esportato: new Date().toISOString(),
    impostazioni: leggiImpostazioni(),
    giornate: leggiGiornate(),
    cambiReperibilita: leggiCambiReperibilita(),
    interventi: leggiInterventi(),
    busteReali: leggiBusteReali(),
  };
}

/** Sostituisce TUTTI i dati con quelli di un backup (già controllato) */
export function importaTutto(backup) {
  localStorage.setItem(CHIAVE_IMPOSTAZIONI, JSON.stringify(backup.impostazioni));
  localStorage.setItem(CHIAVE_GIORNATE, JSON.stringify(backup.giornate));
  localStorage.setItem(CHIAVE_INTERVENTI, JSON.stringify(backup.interventi));
  // I backup fatti prima di questa funzione non hanno i cambi di reperibilità
  localStorage.setItem(CHIAVE_CAMBI_REP, JSON.stringify(backup.cambiReperibilita || {}));
  localStorage.setItem(CHIAVE_BUSTE_REALI, JSON.stringify(backup.busteReali || {}));
  avvisaCambiamento();
}

/** Data e ora dell'ultimo backup esportato (o null se mai fatto) */
export function leggiUltimoBackup() {
  return localStorage.getItem(CHIAVE_ULTIMO_BACKUP);
}

/** Segna che hai appena fatto un backup */
export function segnaBackupFatto() {
  localStorage.setItem(CHIAVE_ULTIMO_BACKUP, new Date().toISOString());
  avvisaCambiamento();
}

/**
 * Manda a tutta l'app il segnale "dati aggiornati":
 * ogni schermata lo ascolta e si ridisegna.
 */
export function avvisaCambiamento() {
  window.dispatchEvent(new Event('dati-aggiornati'));
}

/**
 * Chiede al browser di non cancellare mai i nostri dati
 * quando il telefono ha poco spazio.
 */
export async function chiediSpazioPersistente() {
  if (navigator.storage && navigator.storage.persist) {
    await navigator.storage.persist();
  }
}
