/* =========================================================
   BUSTAPAGA.JS – previsione della busta paga
   Usa i valori del CCNL Mobilità/Area Attività Ferroviarie
   (22 maggio 2025) e i dati che inserisci nell'app.

   ⚠️ È una STIMA: la busta vera può cambiare per conguagli,
   rimborsi spese (vitto, km, alberghi), premi, arretrati.

   Regole usate:
   - la busta del mese M paga le voci variabili di tutto il mese
     prima (es. busta di dicembre = 1/11 → 30/11)
   - lo straordinario invece è di due mesi prima
     (es. busta di dicembre = straordinario dal 1/10 al 31/10)
   - lo stipendio fisso (minimo + APA + salario professionale)
     è quello del mese M
   - 13ª a dicembre, 14ª a luglio

   🔒 Qui ci sono SOLO valori del contratto, uguali per tutti.
      I dati personali (APA, sindacato, addizionali…) si
      inseriscono in Impostazioni e restano sul telefono.
   ========================================================= */

import {
  leggiImpostazioni, salvaImpostazioni, leggiGiornate, leggiInterventi, leggiCambiReperibilita, improntaDati,
} from './storage.js';
import { infoGiorno } from './turni.js';
import { aggiungiGiorni, giornoSettimana } from './date.js';
import { nomeFestivita } from './festivita.js';
import { oreScaduteTra } from './saldoore.js';
import { straordinariDaCambi } from './cambiriposo.js';
import { correzioniVoci } from './bustavera.js';
import { leggiBusteReali } from './storage.js';

// =========================================================
// TABELLE DEL CCNL
// =========================================================

// Le 16 posizioni retributive, dalla più alta alla più bassa (art. 26)
export const LIVELLI = [
  'Q1', 'Q2', 'A', 'B1', 'B2', 'B3', 'C1', 'C2',
  'D1', 'D2', 'D3', 'E1', 'E2', 'E3', 'F1', 'F2',
];

// Minimi contrattuali mensili (art. 68 punto 3), nello stesso ordine di LIVELLI
const MINIMI = [
  { dal: '2025-06-01', valori: [2678.55, 2353.41, 2275.99, 2167.61, 2074.71, 2043.75, 1997.30, 1966.33,
    1935.36, 1873.44, 1842.47, 1811.50, 1734.10, 1703.12, 1579.25, 1548.29] },
  { dal: '2025-11-01', valori: [2759.01, 2424.11, 2344.37, 2232.73, 2137.04, 2105.14, 2057.30, 2025.40,
    1993.51, 1929.72, 1897.82, 1865.92, 1786.18, 1754.29, 1626.70, 1594.81] },
  { dal: '2026-06-01', valori: [2826.07, 2483.02, 2401.34, 2286.99, 2188.97, 2156.31, 2107.30, 2074.62,
    2041.95, 1976.62, 1943.94, 1911.26, 1829.60, 1796.91, 1666.23, 1633.56] },
];

// Importo di ogni aumento periodico di anzianità (art. 69), massimo 7 aumenti
export const IMPORTO_APA = {
  Q1: 47.19, Q2: 38.27, A: 35.95, B1: 33.62, B2: 31.77, B3: 31.30, C1: 29.91, C2: 29.45,
  D1: 28.42, D2: 25.64, D3: 25.22, E1: 24.34, E2: 22.66, E3: 22.26, F1: 18.58, F2: 18.22,
};
const MAX_APA = 7;

const DIVISORE_ORARIO = 160;      // art. 68 punto 6
const DIVISORE_GIORNALIERO = 26;

// Straordinario (art. 74): maggiorazione sulla paga oraria
const MAGGIORAZIONI = {
  ferialeDiurno: 0.18,     // 6.01 – 22.00
  ferialeNotturno: 0.35,   // 22.01 – 6.00
  festivoDiurno: 0.35,
  festivoNotturno: 0.50,
};

const CCNL = {
  notturnoOra: 2.50,            // art. 75: per ogni ora tra le 22 e le 6
  domenicale: 23.50,            // art. 76: servizio di domenica (> 2 ore)
  festivoPercento: 0.35,        // art. 76 p.4: festivi infrasettimanali, per ora
  reperLavorativa: 14.00,       // art. 79 p.5.1
  reperRiposo: 32.00,
  reperSpeciale: 58.00,         // 1/1, Pasqua, 15/8, 25/12
  chiamataReperibilita: 20.00,  // art. 79 p.5.2 (chiamata fisica)
  chiamataDisponibilita: 33.00, // art. 79 p.6
  trasfertaOltre12h: 35.00,     // art. 77 p.1.1 d)
  trasfertaOltre4h: 16.00,      // art. 77 p.1.2 c)
  lineaFino10h: 4.00,           // art. 77 p.3
  lineaOltre10h: 4.80,
};

// Compensi aziendali per i turni (dalle buste RFI)
const AZIENDALI = {
  sabatoTurno: 24.00,   // voce 0379 Com.sab. lav.turni su 5g
  domenicaTurno: 34.00, // voce 0380 Com.dom. lav.turni su 5g
  cantiereNotturno: 13.00, // voce 0423 Comp. cant. nott.: per ogni turno N
};

// Fisco 2026
const ALIQUOTA_INPS = 0.0919;              // Fondo speciale FS
const SCAGLIONI_IRPEF = [                  // annui
  { fino: 28000, aliquota: 0.23 },
  { fino: 50000, aliquota: 0.33 },
  { fino: Infinity, aliquota: 0.43 },
];
const DETASSAZIONE_ALIQUOTA = 0.15;        // indennità notturno/festivo/turni
const DETASSAZIONE_MASSIMO = 1500;         // all'anno
const DETASSAZIONE_REDDITO_MAX = 40000;

// Ore di turno (per indennità notturna e festiva)
// Ore lavorate di ogni turno: tutti 7 h 36 (il G dura 8 h 36 ma c'è 1 h di pausa)
const MINUTI_TURNO = { M: 456, P: 456, G: 456, N: 456 };
const MINUTI_NOTTE_TURNO_N = 456;          // 22:00 – 05:36

// =========================================================
// DATI PERSONALI (Impostazioni)
// =========================================================

export const BUSTA_PREDEFINITA = {
  livello: '',               // vuoto = non ancora impostata
  numeroApa: 0,
  dataProssimoApa: '',
  salarioProfessionale: 0,
  superminimo: 0,
  salarioProduttivita: 0,    // Sal.Prod 30.1 (+ MS)
  altreIndennita: 0,         // altre voci fisse imponibili del mese
  livelloSuperiore: '',      // per le mansioni superiori
  salProfSuperiore: 0,
  euroferPercento: 1,
  euroferAggPercento: 0,
  sindacato: 0,
  altreTrattenute: 0,
  addRegionale: 0,           // rata mensile (gen–nov)
  addComunale: 0,            // rata mensile (gen–nov)
  accontoComunale: 0,        // rata mensile (mar–nov)
  redditoAnnuo: 0,           // 0 = lo stima l'app
  detassazione: true,
  orarioSpezzato: 1.10,      // € per giorno di presenza (voce 0576)
  ticketImponibile: 0.50,    // parte tassata di ogni buono pasto
  rimborsoKm: 0,             // € al km con l'auto tua (tabelle ACI)
  correzione: true,          // correggi la previsione con le buste vere lette dal PDF
  correzioneAzzerataAl: '',  // "AAAA-MM": le buste fino a questo mese non contano più
};

/** I dati busta salvati, completati con quelli predefiniti */
export function leggiDatiBusta() {
  return { ...BUSTA_PREDEFINITA, ...(leggiImpostazioni().busta || {}) };
}

/**
 * Salva i dati busta dentro le impostazioni.
 * Non ridisegna tutta l'app: avvisa solo la scheda Busta.
 */
export function salvaDatiBusta(dati) {
  const imp = leggiImpostazioni();
  imp.busta = { ...leggiDatiBusta(), ...dati };
  salvaImpostazioni(imp, { silenzioso: true });
  window.dispatchEvent(new Event('busta-aggiornata'));
}

// =========================================================
// CALCOLI DI BASE
// =========================================================

const arrotonda = (n) => Math.round(n * 100) / 100;
const dueCifre = (n) => String(n).padStart(2, '0');

/** Minimo contrattuale di un livello in una data */
export function minimoPer(livello, iso) {
  const pos = LIVELLI.indexOf(livello);
  if (pos < 0) return 0;
  let tabella = MINIMI[0];
  for (const t of MINIMI) if (t.dal <= iso) tabella = t;
  return tabella.valori[pos];
}

/**
 * Quanti APA hai in quella data.
 * Ogni APA scatta dal 1° del mese DOPO la data indicata,
 * e il successivo arriva 2 anni dopo (massimo 7).
 */
export function numeroApaAl(b, iso) {
  let n = Number(b.numeroApa) || 0;
  let prossimo = b.dataProssimoApa;
  while (prossimo && n < MAX_APA) {
    const [a, m] = prossimo.split('-').map(Number);
    const decorrenza = m === 12 ? `${a + 1}-01-01` : `${a}-${dueCifre(m + 1)}-01`;
    if (decorrenza > iso) break;
    n++;
    prossimo = `${a + 2}${prossimo.slice(4)}`;
  }
  return n;
}

/** Stipendio fisso mensile: minimo + APA + salario professionale + superminimo */
export function retribuzioneMensile(b, iso) {
  return minimoPer(b.livello, iso)
    + numeroApaAl(b, iso) * (IMPORTO_APA[b.livello] || 0)
    + (Number(b.salarioProfessionale) || 0)
    + (Number(b.superminimo) || 0);
}

/** Paga oraria (stipendio fisso / 160), arrotondata a 5 decimali come in busta */
export function pagaOraria(b, iso) {
  return Math.round((retribuzioneMensile(b, iso) / DIVISORE_ORARIO) * 1e5) / 1e5;
}

/** Minuti tra due orari "HH:MM" (dopo mezzanotte se la fine è prima) */
function minutiTra(inizio, fine) {
  if (!inizio || !fine) return 0;
  const [hi, mi] = inizio.split(':').map(Number);
  const [hf, mf] = fine.split(':').map(Number);
  let minuti = (hf * 60 + mf) - (hi * 60 + mi);
  if (minuti < 0) minuti += 24 * 60;
  return minuti;
}

/** Domenica o festa nazionale */
function eFestivo(iso) {
  return giornoSettimana(iso) === 6 || Boolean(nomeFestivita(iso));
}

/**
 * Divide uno straordinario nelle 4 fasce del CCNL.
 * Restituisce i minuti per fascia e i minuti notturni (22–6).
 */
export function fasceStraordinario(data, inizio, fine) {
  const fasce = { ferialeDiurno: 0, ferialeNotturno: 0, festivoDiurno: 0, festivoNotturno: 0 };
  const totale = minutiTra(inizio, fine);
  const [h, m] = inizio.split(':').map(Number);
  const partenza = h * 60 + m;
  const festivoPerGiorno = {};
  for (let k = 0; k < totale; k++) {
    const assoluto = partenza + k;
    const giorno = Math.floor(assoluto / 1440);
    const minuto = assoluto % 1440;
    if (festivoPerGiorno[giorno] === undefined) {
      festivoPerGiorno[giorno] = eFestivo(aggiungiGiorni(data, giorno));
    }
    const notte = minuto >= 22 * 60 || minuto < 6 * 60;
    const chiave = (festivoPerGiorno[giorno] ? 'festivo' : 'feriale') + (notte ? 'Notturno' : 'Diurno');
    fasce[chiave]++;
  }
  return { fasce, notturni: fasce.ferialeNotturno + fasce.festivoNotturno };
}

/** Dal primo all'ultimo giorno di un mese (mese da 0; va bene anche -1 o -2) */
function meseIntero(anno, mese) {
  const d = new Date(anno, mese, 1);
  const a = d.getFullYear();
  const m = d.getMonth() + 1;
  return { da: `${a}-${dueCifre(m)}-01`, a: `${a}-${dueCifre(m)}-${new Date(a, m, 0).getDate()}` };
}

/** Il periodo delle voci variabili: tutto il mese prima; lo straordinario è di due mesi prima */
export function periodoBusta(anno, mese) {
  return { ...meseIntero(anno, mese - 1), straordinario: meseIntero(anno, mese - 2) };
}

/** Ore intere con la regola CCNL: la frazione oltre 30 minuti vale 1 ora */
function oreArrotondate(minuti) {
  const ore = Math.floor(minuti / 60);
  return ore + (minuti % 60 > 30 ? 1 : 0);
}

/** Imposta lorda mensile con gli scaglioni annui divisi per 12 */
function impostaLorda(imponibileMese) {
  let resto = imponibileMese;
  let precedente = 0;
  let imposta = 0;
  for (const s of SCAGLIONI_IRPEF) {
    const tetto = s.fino / 12;
    const quota = Math.min(resto, tetto - precedente);
    if (quota <= 0) break;
    imposta += quota * s.aliquota;
    resto -= quota;
    precedente = tetto;
  }
  return imposta;
}

/** Detrazione annua per lavoro dipendente (art. 13 TUIR) */
function detrazioneLavoroAnnua(r) {
  let d = 0;
  if (r <= 15000) d = 1955;
  else if (r <= 28000) d = 1910 + 1190 * (28000 - r) / 13000;
  else if (r <= 50000) d = 1910 * (50000 - r) / 22000;
  if (r > 25000 && r <= 35000) d += 65;
  return d;
}

/** Taglio del cuneo fiscale (dal 2025): ulteriore detrazione annua */
function ulterioreDetrazioneAnnua(r) {
  if (r > 20000 && r <= 32000) return 1000;
  if (r > 32000 && r < 40000) return 1000 * (40000 - r) / 8000;
  return 0;
}

/** Taglio del cuneo fiscale per redditi fino a 20.000 €: somma esente in % */
function percentualeBonusCuneo(r) {
  if (r <= 8500) return 0.071;
  if (r <= 15000) return 0.053;
  if (r <= 20000) return 0.048;
  return 0;
}

// =========================================================
// LA PREVISIONE
// =========================================================

/** Quante mensilità di sindacato ci sono nella busta di quel mese (0 = gennaio) */
export const mensilitaSindacato = (mese) => (mese === 6 || mese === 11 ? 2 : 1);

/** Le voci "detassabili" (notturno, festivi, turni) di un mese, senza calcolare il resto */
// Già calcolati: servono per ogni mese dell'anno, li rifaccio solo se cambiano i dati salvati
let memoriaDetassabili = { impronta: null, mesi: {} };
function detassabiliDelMese(anno, mese) {
  const impronta = improntaDati();
  if (memoriaDetassabili.impronta !== impronta) memoriaDetassabili = { impronta, mesi: {} };
  const chiave = `${anno}-${mese}`;
  memoriaDetassabili.mesi[chiave] ??= calcolaBusta(anno, mese, { soloDetassabili: true });
  return memoriaDetassabili.mesi[chiave];
}

/**
 * Calcola la previsione della busta paga di un mese.
 * @param {number} anno
 * @param {number} mese - 0 = gennaio
 */
export function calcolaBusta(anno, mese, opzioni = {}) {
  const imp = leggiImpostazioni();
  const b = leggiDatiBusta();
  const giornate = leggiGiornate();
  const cambiRep = leggiCambiReperibilita();
  const periodo = periodoBusta(anno, mese);
  const primoDelMese = `${anno}-${dueCifre(mese + 1)}-01`;
  const avvisi = [];

  if (!b.livello) return { configurata: false, periodo };

  const fisso = retribuzioneMensile(b, primoDelMese);
  // Correzione imparata dalle buste vere: solo per i mesi senza busta vera letta
  const correggi = !opzioni.senzaCorrezione && !opzioni.soloDetassabili
    && !leggiBusteReali()[`${anno}-${dueCifre(mese + 1)}`]?.voci;
  const correzioni = correggi ? correzioniVoci() : {};
  const corrette = [];    // { nome, euro } voci corrette
  const voci = [];        // competenze: { nome, dettaglio, importo, tipo: 'imponibile' | 'esente' | 'figurativo', detassabile, quantita }
  const aggiungi = (nome, importo, tipo = 'imponibile', dettaglio = '', detassabile = false, quantita = undefined) => {
    if (importo && correzioni[nome]) {
      corrette.push({ nome, euro: correzioni[nome] });
      importo = Math.max(0, importo + correzioni[nome]);
    }
    if (importo) voci.push({ nome, importo: arrotonda(importo), tipo, dettaglio, detassabile, quantita });
  };

  // ---- Fisse ----
  const minimo = minimoPer(b.livello, primoDelMese);
  const apa = numeroApaAl(b, primoDelMese);
  aggiungi('Minimo contrattuale', minimo, 'imponibile', b.livello);
  aggiungi('Salario professionale', Number(b.salarioProfessionale));
  aggiungi('Aumenti di anzianità (APA)', apa * IMPORTO_APA[b.livello], 'imponibile', `${apa} × ${IMPORTO_APA[b.livello].toFixed(2)} €`);
  aggiungi('Superminimo', Number(b.superminimo));
  aggiungi('Salario di produttività', Number(b.salarioProduttivita));
  aggiungi('Altre indennità fisse', Number(b.altreIndennita));
  if (mese === 11) aggiungi('Tredicesima', fisso);
  if (mese === 6) aggiungi('Quattordicesima', fisso);

  // ---- Dal calendario turni ----
  let presenze = 0;
  let sabati = 0;
  let domeniche = 0;
  let minutiNotte = 0;
  let notti = 0;
  let euroFestivi = 0;
  let oreFestive = 0;
  const reper = { lavorativa: 0, riposo: 0, speciale: 0 };

  if (!imp.squadra) {
    avvisi.push('Scegli la squadra nelle Impostazioni: senza turni non calcolo presenze, notti, sabati/domeniche e reperibilità.');
  } else {
    for (let iso = periodo.da; iso <= periodo.a; iso = aggiungiGiorni(iso, 1)) {
      const info = infoGiorno(iso, imp, giornate, cambiRep);
      const lavora = Boolean(MINUTI_TURNO[info.codice]);
      if (lavora) {
        presenze++;
        const gs = giornoSettimana(iso);
        if (gs === 5) sabati++;
        if (gs === 6) domeniche++;
        if (info.codice === 'N') { minutiNotte += MINUTI_NOTTE_TURNO_N; notti++; }
        // Festa infrasettimanale lavorata (cambio turno su un festivo)
        if (nomeFestivita(iso) && gs !== 6) {
          oreFestive += MINUTI_TURNO[info.codice] / 60;
          euroFestivi += (MINUTI_TURNO[info.codice] / 60) * pagaOraria(b, iso) * CCNL.festivoPercento;
        }
      }
      if (info.reperibile) {
        const md = iso.slice(5);
        if (md === '01-01' || md === '08-15' || md === '12-25' || info.festa === 'Pasqua') reper.speciale++;
        else if (info.riposo) reper.riposo++;
        else reper.lavorativa++;
      }
    }
  }

  // ---- Dagli interventi ----
  const interventi = leggiInterventi().filter((i) => i.data >= periodo.da && i.data <= periodo.a);
  const str = {
    pagato: { ferialeDiurno: 0, ferialeNotturno: 0, festivoDiurno: 0, festivoNotturno: 0 },
    recupero: { ferialeDiurno: 0, ferialeNotturno: 0, festivoDiurno: 0, festivoNotturno: 0 },
    euroPagato: 0,
    euroRecupero: 0,
  };
  const durataTrasfertaPerGiorno = {};
  const durataLineaPerGiorno = {};
  const giorniMansioni = new Set();
  let chiamateRep = 0;
  let chiamateDisp = 0;
  const spese = { vitto: 0, alloggio: 0, km: 0, altro: 0 };

  for (const i of interventi) {
    spese.vitto += Number(i.spesaVitto) || 0;
    spese.alloggio += Number(i.spesaAlloggio) || 0;
    spese.km += Number(i.km) || 0;
    spese.altro += Number(i.spesaAltro) || 0;
    if (i.reperibilita) chiamateRep++;
    if (i.disponibilita) chiamateDisp++;
    if (i.mansioniSuperiori) giorniMansioni.add(i.data);

    const durata = minutiTra(i.oraInizio, i.oraFine);
    if (i.tipo === 'trasferta') {
      durataTrasfertaPerGiorno[i.data] = Math.max(durataTrasfertaPerGiorno[i.data] || 0, durata);
    } else if (i.tipo === 'indennita') {
      durataLineaPerGiorno[i.data] = Math.max(durataLineaPerGiorno[i.data] || 0, durata);
    }
  }

  // Straordinario: si paga due mesi dopo (busta di dicembre = ottobre)
  const ps = periodo.straordinario;
  for (const i of leggiInterventi()) {
    if (i.data < ps.da || i.data > ps.a) continue;
    if (i.straordinario && i.straordinarioInizio && i.straordinarioFine) {
      minutiNotte += contaStraordinario(i);
    }
  }

  // Giornate intere di straordinario: cambio turno su un RGLS.
  // Le ore notturne del turno N sono già contate con i turni, quindi non le riaggiungo.
  for (const s of straordinariDaCambi()) {
    if (s.giorno >= ps.da && s.giorno <= ps.a) contaStraordinario(s);
  }

  /** Aggiunge uno straordinario ai totali; restituisce i minuti notturni */
  function contaStraordinario(i) {
    const { fasce, notturni } = fasceStraordinario(i.data, i.straordinarioInizio, i.straordinarioFine);
    const orario = pagaOraria(b, i.data);
    // Tutte le ore vanno nel monte ore: in questa busta si paga solo la parte
    // di maggiorazione oltre il 18% (art. 79 p.5.3). Se poi non le recuperi
    // entro 2 mesi, le ore vengono pagate (vedi sotto).
    const dove = 'recupero';
    for (const [fascia, minuti] of Object.entries(fasce)) {
      str[dove][fascia] += minuti;
      const ore = minuti / 60;
      if (dove === 'pagato') str.euroPagato += ore * orario * (1 + MAGGIORAZIONI[fascia]);
      // A recupero: le ore tornano come riposo, ma si paga la differenza
      // tra la maggiorazione della fascia e quella feriale diurna (art. 79 p.5.3)
      else str.euroRecupero += ore * orario * (MAGGIORAZIONI[fascia] - MAGGIORAZIONI.ferialeDiurno);
    }
    return notturni;
  }

  // Straordinari
  const testoFasce = (f) => Object.entries(f).filter(([, m]) => m)
    .map(([k, m]) => `${(m / 60).toLocaleString('it-IT', { maximumFractionDigits: 2 })} h ${NOMI_FASCE[k]}`).join(', ');
  aggiungi('Straordinario (maggiorazione oltre il 18%)', str.euroRecupero, 'imponibile', testoFasce(str.recupero),
    false, arrotonda(Object.values(str.recupero).reduce((t, m) => t + m, 0) / 60));

  // Ore del monte ore non usate entro 2 mesi: pagate nel periodo in cui scadono
  // (paga oraria + 18%: il resto della maggiorazione è già stato pagato)
  const scadute = oreScaduteTra(periodo.da, periodo.a);
  const minutiScaduti = scadute.reduce((t, x) => t + x.residuo, 0);
  const euroScaduti = scadute.reduce((t, x) => t + (x.residuo / 60) * pagaOraria(b, x.data) * (1 + MAGGIORAZIONI.ferialeDiurno), 0);
  aggiungi('Straordinario non recuperato entro 2 mesi', euroScaduti, 'imponibile',
    `${(minutiScaduti / 60).toLocaleString('it-IT', { maximumFractionDigits: 2 })} h`, false, arrotonda(minutiScaduti / 60));

  // Turni
  aggiungi('Sabato in turno', sabati * AZIENDALI.sabatoTurno, 'imponibile', `${sabati} × ${AZIENDALI.sabatoTurno.toFixed(2)} €`, true, sabati);
  aggiungi('Domenica in turno', domeniche * AZIENDALI.domenicaTurno, 'imponibile', `${domeniche} × ${AZIENDALI.domenicaTurno.toFixed(2)} €`, true, domeniche);
  aggiungi('Indennità lavoro domenicale', domeniche * CCNL.domenicale, 'imponibile', `${domeniche} × ${CCNL.domenicale.toFixed(2)} €`, true, domeniche);
  const oreNotte = oreArrotondate(minutiNotte);
  aggiungi('Indennità lavoro notturno', oreNotte * CCNL.notturnoOra, 'imponibile', `${oreNotte} h × ${CCNL.notturnoOra.toFixed(2)} €`, true, oreNotte);
  aggiungi('Compenso cantiere notturno', notti * AZIENDALI.cantiereNotturno, 'imponibile', `${notti} notti × ${AZIENDALI.cantiereNotturno.toFixed(2)} €`, true, notti);
  aggiungi('Indennità festivi lavorati', euroFestivi, 'imponibile', `${oreFestive.toLocaleString('it-IT', { maximumFractionDigits: 1 })} h al 35%`, true);
  aggiungi('Orario spezzato', presenze * Number(b.orarioSpezzato), 'imponibile', `${presenze} presenze`, false, presenze);

  // Reperibilità e chiamate
  aggiungi('Reperibilità giorni lavorativi', reper.lavorativa * CCNL.reperLavorativa, 'imponibile', `${reper.lavorativa} × ${CCNL.reperLavorativa.toFixed(2)} €`, false, reper.lavorativa);
  aggiungi('Reperibilità giorni di riposo', reper.riposo * CCNL.reperRiposo, 'imponibile', `${reper.riposo} × ${CCNL.reperRiposo.toFixed(2)} €`, false, reper.riposo);
  aggiungi('Reperibilità giorni speciali', reper.speciale * CCNL.reperSpeciale, 'imponibile', `${reper.speciale} × ${CCNL.reperSpeciale.toFixed(2)} €`, false, reper.speciale);
  aggiungi('Chiamate in reperibilità', chiamateRep * CCNL.chiamataReperibilita, 'imponibile', `${chiamateRep} × ${CCNL.chiamataReperibilita.toFixed(2)} €`, false, chiamateRep);
  aggiungi('Chiamate in disponibilità', chiamateDisp * CCNL.chiamataDisponibilita, 'imponibile', `${chiamateDisp} × ${CCNL.chiamataDisponibilita.toFixed(2)} €`, false, chiamateDisp);

  // Mansioni superiori: differenza giornaliera (minimo + salario professionale) / 26
  if (giorniMansioni.size) {
    if (!b.livelloSuperiore) {
      avvisi.push(`Hai ${giorniMansioni.size} ${giorniMansioni.size === 1 ? 'giorno' : 'giorni'} di mansioni superiori: imposta il livello superiore nelle Impostazioni per contarli.`);
    } else {
      const diffMinimo = minimoPer(b.livelloSuperiore, primoDelMese) - minimo;
      const diffSalProf = (Number(b.salProfSuperiore) || 0) - (Number(b.salarioProfessionale) || 0);
      const alGiorno = Math.max(0, (diffMinimo + Math.max(0, diffSalProf)) / DIVISORE_GIORNALIERO);
      aggiungi('Mansioni superiori', giorniMansioni.size * alGiorno, 'imponibile', `${giorniMansioni.size} gg × ${alGiorno.toFixed(2)} €`, false, giorniMansioni.size);
    }
  }

  // Trasferte e indennità di linea (esenti). Nello stesso giorno vince la trasferta.
  let euroTrasferte = 0;
  let nTrasferte = 0;
  for (const durata of Object.values(durataTrasfertaPerGiorno)) {
    if (durata > 12 * 60) { euroTrasferte += CCNL.trasfertaOltre12h; nTrasferte++; }
    else if (durata > 4 * 60) { euroTrasferte += CCNL.trasfertaOltre4h; nTrasferte++; }
  }
  let euroLinea = 0;
  let nLinea = 0;
  for (const [giorno, durata] of Object.entries(durataLineaPerGiorno)) {
    if (durataTrasfertaPerGiorno[giorno] !== undefined || durata < 120) continue;
    euroLinea += durata > 10 * 60 ? CCNL.lineaOltre10h : CCNL.lineaFino10h;
    nLinea++;
  }
  aggiungi('Indennità di trasferta', euroTrasferte, 'esente', `${nTrasferte} ${nTrasferte === 1 ? 'giorno' : 'giorni'}`, false, nTrasferte);
  aggiungi('Indennità di linea', euroLinea, 'esente', `${nLinea} ${nLinea === 1 ? 'giorno' : 'giorni'}`, false, nLinea);

  // Rimborsi spese segnati negli interventi (non tassati)
  aggiungi('Rimborso spese vitto', spese.vitto, 'esente');
  aggiungi('Rimborso pernottamento', spese.alloggio, 'esente');
  if (spese.km && !Number(b.rimborsoKm)) {
    avvisi.push(`Hai segnato ${spese.km} km con l'auto tua: inserisci il rimborso al km in Impostazioni → Busta paga.`);
  }
  aggiungi('Rimborso km auto propria', spese.km * (Number(b.rimborsoKm) || 0), 'esente',
    `${spese.km} km × ${(Number(b.rimborsoKm) || 0).toLocaleString('it-IT', { maximumFractionDigits: 4 })} €`);
  aggiungi('Altri rimborsi spese', spese.altro, 'esente');

  // Buoni pasto: non arrivano in busta, ma la parte oltre la soglia esente si tassa
  aggiungi('Buoni pasto (parte tassata, non pagata)', presenze * Number(b.ticketImponibile), 'figurativo', `${presenze} buoni`, false, presenze);

  // Solo per il conto annuo della detassazione
  const detassabile = voci.filter((v) => v.detassabile).reduce((t, v) => t + v.importo, 0);
  if (opzioni.soloDetassabili) return detassabile;

  // ---- Totali competenze ----
  const somma = (filtro) => arrotonda(voci.filter(filtro).reduce((t, v) => t + v.importo, 0));
  const imponibileVoci = somma((v) => v.tipo !== 'esente');   // imponibile + figurativo
  const pagatoImponibile = somma((v) => v.tipo === 'imponibile');
  const esenti = somma((v) => v.tipo === 'esente');

  // ---- Contributi ----
  const imponibileInps = Math.round(imponibileVoci);
  const inps = arrotonda(imponibileInps * ALIQUOTA_INPS);
  const baseEurofer = fisso;
  const eurofer = arrotonda(baseEurofer * (Number(b.euroferPercento) || 0) / 100);
  const euroferAgg = arrotonda(baseEurofer * (Number(b.euroferAggPercento) || 0) / 100);

  // ---- Reddito annuo (serve per detrazioni e detassazione) ----
  // Come l'ufficio paghe: imponibile IRPEF del mese × 14 (12 mesi + 13ª + 14ª).
  // In luglio e dicembre tolgo la mensilità aggiuntiva prima di moltiplicare.
  const mensilitaExtra = mese === 11 || mese === 6 ? fisso : 0;
  const imponibileOrdinario = imponibileVoci - mensilitaExtra - inps - eurofer - euroferAgg;
  const redditoStimato = Math.max(0, imponibileOrdinario * 14);
  const reddito = Number(b.redditoAnnuo) > 0 ? Number(b.redditoAnnuo) : redditoStimato;
  // Le detrazioni del mese sono in proporzione ai giorni: annua × giorni / 365
  const giorniMese = new Date(anno, mese + 1, 0).getDate();

  // ---- Detassazione 15% (notturno, festivi, turni) fino a 1.500 € l'anno ----
  let detassata = 0;
  if (b.detassazione && reddito <= DETASSAZIONE_REDDITO_MAX && detassabile > 0) {
    let usata = 0;
    for (let m = 0; m < mese; m++) usata += detassabiliDelMese(anno, m);
    const residuo = Math.max(0, DETASSAZIONE_MASSIMO - usata);
    detassata = arrotonda(Math.min(detassabile, residuo));
  }

  // ---- IRPEF ----
  const imponibileIrpef = arrotonda(Math.max(0, imponibileVoci - inps - eurofer - euroferAgg - detassata));
  const lorda = arrotonda(impostaLorda(imponibileIrpef));
  const detrLavoro = arrotonda(detrazioneLavoroAnnua(reddito) * giorniMese / 365);
  const detrUlteriore = arrotonda(ulterioreDetrazioneAnnua(reddito) * giorniMese / 365);
  const irpefNetta = arrotonda(Math.max(0, lorda - detrLavoro - detrUlteriore));
  const sostitutiva = arrotonda(detassata * DETASSAZIONE_ALIQUOTA);
  const bonusCuneo = arrotonda(pagatoImponibile * percentualeBonusCuneo(reddito));
  if (bonusCuneo) aggiungi('Bonus taglio cuneo fiscale', bonusCuneo, 'esente');

  // ---- Altre trattenute ----
  const trattenute = [];
  const trattieni = (nome, importo, dettaglio = '') => {
    if (importo) trattenute.push({ nome, importo: arrotonda(importo), dettaglio });
  };
  trattieni('Contributi INPS', inps, `9,19% di ${imponibileInps.toLocaleString('it-IT')} €`);
  trattieni('Eurofer', eurofer, `${b.euroferPercento}%`);
  trattieni('Eurofer contributo aggiuntivo', euroferAgg, `${b.euroferAggPercento}%`);
  trattieni('IRPEF', irpefNetta, `lorda ${lorda.toFixed(2)} − detrazioni ${(detrLavoro + detrUlteriore).toFixed(2)}`);
  trattieni('Imposta 15% indennità detassate', sostitutiva, `15% di ${detassata.toFixed(2)} €`);
  if (mese <= 10) {
    trattieni('Addizionale regionale (rata)', Number(b.addRegionale));
    trattieni('Addizionale comunale (rata)', Number(b.addComunale));
  }
  if (mese >= 2 && mese <= 10) trattieni('Acconto addizionale comunale', Number(b.accontoComunale));
  // A luglio e dicembre si paga anche sulla 14ª e sulla 13ª: il doppio
  trattieni('Sindacato', Number(b.sindacato) * mensilitaSindacato(mese));
  trattieni('Altre trattenute fisse', Number(b.altreTrattenute));

  const totaleCompetenze = arrotonda(pagatoImponibile + esenti + bonusCuneo);
  const totaleTrattenute = arrotonda(trattenute.reduce((t, v) => t + v.importo, 0));

  if (mese === 11) avvisi.push('A dicembre ci sono i conguagli di fine anno: la stima del netto è meno precisa.');

  return {
    configurata: true,
    periodo,
    corrette,
    voci,
    trattenute,
    fisso: arrotonda(fisso),
    totaleCompetenze,
    totaleTrattenute,
    netto: arrotonda(totaleCompetenze - totaleTrattenute),
    imponibileIrpef,
    reddito: Math.round(reddito),
    redditoStimato: !(Number(b.redditoAnnuo) > 0),
    avvisi,
    detassata,
    // Quantità del periodo: servono per il controllo con la busta vera
    conteggi: {
      chiamateRep,
      chiamateDisp,
      giorniReperibilita: reper.lavorativa + reper.riposo + reper.speciale,
      oreStraordinarioPagate: arrotonda((Object.values(str.pagato).reduce((t, m) => t + m, 0) + minutiScaduti) / 60),
      oreStraordinarioRecupero: arrotonda(Object.values(str.recupero).reduce((t, m) => t + m, 0) / 60),
      giorniTrasferta: nTrasferte,
      giorniLinea: nLinea,
      notti,
    },
  };
}

const NOMI_FASCE = {
  ferialeDiurno: 'feriali diurne',
  ferialeNotturno: 'feriali notturne',
  festivoDiurno: 'festive diurne',
  festivoNotturno: 'festive notturne',
};
