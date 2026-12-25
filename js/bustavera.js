/* =========================================================
   BUSTAVERA.JS – dalla busta vera (PDF) ai numeri dell'app
   - collega i codici delle voci in busta alle voci dell'app
   - calcola la correzione della previsione, voce per voce:
     media delle differenze delle ultime 3 buste vere,
     solo se le quantità (giorni, ore, chiamate…) coincidono
   ========================================================= */

import { leggiBusteReali, improntaDati } from './storage.js';
import {
  calcolaBusta, leggiDatiBusta, IMPORTO_APA, LIVELLI, minimoPer, mensilitaSindacato,
} from './bustapaga.js';
import { leggiDatiFerie } from './ferie.js';

// Codice in busta → voce dell'app.
// q: true = il "Parametro" è la quantità; 'riga' = ogni riga vale 1; meno: è una trattenuta
const CODICI = {
  '3B01': { voce: 'Minimo contrattuale' },
  '3B10': { voce: 'Salario professionale' },
  '3B20': { voce: 'Aumenti di anzianità (APA)' },
  '3B90': { voce: 'Salario di produttività' },
  '3B94': { voce: 'Salario di produttività' },
  '0C66': { voce: 'Premio di risultato' },
  '0114': { voce: 'Tredicesima' },
  '0A06': { voce: 'Quattordicesima' },
  '0379': { voce: 'Sabato in turno', q: true },
  '0380': { voce: 'Domenica in turno', q: true },
  '0457': { voce: 'Indennità lavoro domenicale', q: true },
  '0421': { voce: 'Indennità lavoro notturno', q: true },
  '0423': { voce: 'Compenso cantiere notturno', q: true },
  '0576': { voce: 'Orario spezzato', q: true },
  '0482': { voce: 'Reperibilità giorni lavorativi', q: true },
  '0584': { voce: 'Reperibilità giorni di riposo', q: true },
  '0195': { voce: 'Reperibilità giorni speciali', q: true },
  '0470': { voce: 'Chiamate in reperibilità', q: true },
  '0496': { voce: 'Chiamate in disponibilità', q: true },
  '0464': { voce: 'Mansioni superiori', q: true },
  '0467': { voce: 'Mansioni superiori' },
  '0AA1': { voce: 'Indennità di trasferta', q: 'riga' },
  '0AA2': { voce: 'Indennità di trasferta (parte tassata)' },
  '0687': { voce: 'Indennità di linea', q: true },
  '0341': { voce: 'Rimborso spese vitto' },
  '0AH6': { voce: 'Rimborso spese vitto' },
  '0AA6': { voce: 'Rimborso spese vitto' },
  '0056': { voce: 'Rimborso pernottamento' },
  '0024': { voce: 'Altri rimborsi spese' },
  '0027': { voce: 'Rimborso km auto propria' },
  '0028': { voce: 'Rimborso km auto propria' },
  '0032': { voce: 'Rimborso km per chiamate (tassato)' },
  '099A': { voce: 'Indennità giorni in turno', q: true },
  '0299': { voce: 'Buoni pasto (parte tassata, non pagata)', q: true },
  // Straordinario: in busta si paga tutto (+18%) e poi si "riprende" la parte
  // che va nel monte ore (0168): resta la maggiorazione oltre il 18%
  '0919': { voce: 'Straordinario (maggiorazione oltre il 18%)' },
  '0920': { voce: 'Straordinario (maggiorazione oltre il 18%)' },
  '0932': { voce: 'Straordinario (maggiorazione oltre il 18%)' },
  '0933': { voce: 'Straordinario (maggiorazione oltre il 18%)' },
  '0935': { voce: 'Straordinario (maggiorazione oltre il 18%)' },
  '0995': { voce: 'Straordinario (maggiorazione oltre il 18%)' },
  '0996': { voce: 'Straordinario (maggiorazione oltre il 18%)' },
  '0586': { voce: 'Straordinario (maggiorazione oltre il 18%)' },
  '0587': { voce: 'Straordinario (maggiorazione oltre il 18%)' },
  '0168': { voce: 'Straordinario (maggiorazione oltre il 18%)', q: true, meno: true },
  '0152': { voce: 'Straordinario non recuperato', q: true },
  '0635': { voce: 'Sindacato', meno: true },
  '0430': { voce: 'Fondo di solidarietà', meno: true },
  '6IDE': { voce: 'Contributo fondo di sostegno', meno: true },
  '/4C1': { voce: 'Addizionale regionale (rata)', meno: true },
  '/4N1': { voce: 'Addizionale comunale (rata)', meno: true },
  '/4N4': { voce: 'Acconto addizionale comunale', meno: true },
};

// Le voci che nell'app sono trattenute: le salvo in positivo
const TRATTENUTE = ['Sindacato', 'Fondo di solidarietà', 'Contributo fondo di sostegno',
  'Addizionale regionale (rata)', 'Addizionale comunale (rata)', 'Acconto addizionale comunale'];

// Voci che non si correggono: rimborsi spese, una tantum
const SENZA_CORREZIONE = ['Indennità domenica di Pasqua', 'Rimborso spese vitto', 'Rimborso pernottamento', 'Altri rimborsi spese',
  'Rimborso km auto propria', 'Rimborso km per chiamate (tassato)', 'Indennità di trasferta (parte tassata)', ...TRATTENUTE, 'Tredicesima', 'Quattordicesima', 'Premio di risultato', 'Bonus taglio cuneo fiscale'];

// Codici che in busta sono solo "promemoria" (non pagati): non li mostro tra i non riconosciuti
const SOLO_INFO = ['9DT6', '9DT8', '9UNI', '9WLF', '6HEA', '0E99', '9QDP'];

const arrotonda = (n) => Math.round(n * 100) / 100;

/**
 * Dalla busta letta dal PDF ai dati da salvare:
 * netto, quantità del controllo, voci dell'app e voci non riconosciute.
 */
export function datiDaBustaLetta(letta) {
  const voci = {};
  const sconosciute = [];
  const param = (codice) => letta.voci.filter((v) => v.codice === codice).reduce((t, v) => t + (v.parametro || 0), 0);
  for (const v of letta.voci) {
    const c = CODICI[v.codice];
    const importo = (v.competenze || 0) - (v.trattenute || 0);
    if (!c) {
      if (importo && !SOLO_INFO.includes(v.codice) && !v.codice.startsWith('/')) {
        sconosciute.push({ codice: v.codice, descrizione: v.descrizione, importo: arrotonda(importo) });
      }
      continue;
    }
    const x = voci[c.voce] || (voci[c.voce] = { importo: 0 });
    x.importo = arrotonda(x.importo + (c.meno ? -1 : 1) * Math.abs(importo));
    if (c.q === 'riga') x.quantita = (x.quantita || 0) + 1;
    else if (c.q) x.quantita = arrotonda((x.quantita || 0) + (v.parametro || 0));
  }
  for (const nome of TRATTENUTE) if (voci[nome]) voci[nome].importo = Math.abs(voci[nome].importo);

  // Dati che servono per le Impostazioni e per i conti dell'anno
  const riga = (codice) => letta.voci.find((v) => v.codice === codice && v.parametro > 0);
  const testa = { ...letta.testa };
  const detassata = riga('9DT8') || letta.voci.find((v) => v.codice === '9DT8');
  if (detassata) testa.detassataAnnua = detassata.competenze ?? detassata.parametro;
  // Con le mansioni superiori la voce 3B90 cala di 1/26 al giorno: la riporto al mese intero
  const produttivita = letta.voci.filter((v) => v.codice === '3B90').reduce((t, v) => t + (v.competenze || 0), 0);
  if (produttivita && param('3B94') < 26) testa.salarioProduttivita = arrotonda(produttivita / (1 - param('3B94') / 26));
  testa.mansioniMinimo = riga('0464')?.aliquota;
  testa.mansioniSalProf = riga('0467')?.aliquota;
  testa.indennitaTurno = riga('099A')?.aliquota;

  return {
    netto: letta.netto,
    chiamateRep: param('0470'),
    chiamateDisp: param('0496'),
    giorniReperibilita: param('0482') + param('0584') + param('0195'),
    oreStraordinarioPagate: param('0152'),
    giorniTrasferta: letta.voci.filter((v) => v.codice === '0AA1').length,
    giorniLinea: param('0687'),
    notti: param('0423'),
    voci,
    sconosciute,
    testa,
    daPdf: true,
  };
}

/** Le buste vere lette dal PDF (con le voci), dalla più recente; escluse quelle prima dell'azzeramento */
function busteConVoci() {
  const b = leggiDatiBusta();
  const buste = leggiBusteReali();
  return Object.keys(buste)
    .filter((k) => buste[k].voci && (!b.correzioneAzzerataAl || k > b.correzioneAzzerataAl))
    .sort().reverse()
    .map((k) => ({ chiave: k, ...buste[k] }));
}

/**
 * Correzione voce per voce per la previsione: { nomeVoce: euro }.
 * Parte dalla seconda busta letta; media delle ultime 3 in cui le quantità coincidono.
 */
let memoria = { chiave: null, valore: {} };
export function correzioniVoci() {
  // Ricalcolo solo se sono cambiati i dati salvati (la scheda Busta la chiede per ogni mese)
  const chiave = improntaDati();
  if (memoria.chiave !== chiave) memoria = { chiave, valore: calcolaCorrezioni() };
  return memoria.valore;
}

function calcolaCorrezioni() {
  if (leggiDatiBusta().correzione === false) return {};
  const buste = busteConVoci();
  if (buste.length < 2) return {};
  const differenze = {};   // nome → [diff, …] dalla busta più recente
  for (const vera of buste) {
    const [a, m] = vera.chiave.split('-').map(Number);
    const prevista = calcolaBusta(a, m - 1, { senzaCorrezione: true });
    if (!prevista.configurata) continue;
    const nomi = new Set([...Object.keys(vera.voci), ...prevista.voci.map((v) => v.nome)]);
    for (const nome of nomi) {
      if (SENZA_CORREZIONE.includes(nome)) continue;
      const p = prevista.voci.find((v) => v.nome === nome);
      const v = vera.voci[nome];
      // Quantità diverse: non correggo (manca qualcosa nel calendario o in busta)
      if (!p) continue;   // voce che l'app non calcola: resta fuori
      const qv = v ? v.quantita : 0;
      if (p.quantita !== undefined && qv !== undefined && p.quantita !== qv) continue;
      const lista = differenze[nome] || (differenze[nome] = []);
      if (lista.length < 3) lista.push((v?.importo || 0) - p.importo);
    }
  }
  const correzioni = {};
  for (const [nome, lista] of Object.entries(differenze)) {
    const media = arrotonda(lista.reduce((t, d) => t + d, 0) / lista.length);
    if (Math.abs(media) >= 0.01) correzioni[nome] = media;
  }
  return correzioni;
}

/** Addizionale regionale della Lombardia sul reddito di un anno */
function regionaleLombardia(r) {
  return Math.min(r, 15000) * 0.0123 + Math.max(0, Math.min(r, 28000) - 15000) * 0.0158
    + Math.max(0, Math.min(r, 50000) - 28000) * 0.0172 + Math.max(0, r - 50000) * 0.0173;
}

/**
 * Dalla busta di dicembre, le rate delle addizionali dell'anno dopo.
 * Regionale e saldo comunale: 11 rate sul reddito di quest'anno.
 * Acconto comunale: 30% dell'addizionale intera, in 9 rate; quest'anno già pagato, si toglie dal saldo.
 */
function rateAnnoDopo(chiave, t) {
  if (!t.imponibileAnnuo || !t.imponibileAnnoPrima) return {};
  const buste = leggiBusteReali();
  // Le rate di quest'anno: dall'ultima busta letta che le ha
  const con = (nome) => Object.keys(buste).filter((k) => k.slice(0, 4) === chiave.slice(0, 4) && buste[k].voci?.[nome])
    .sort().map((k) => buste[k].voci[nome].importo).pop();
  const regionale = con('Addizionale regionale (rata)');
  const acconto = con('Acconto addizionale comunale');
  const rate = {};
  if (regionale) {
    // Se le rate di quest'anno tornano con le aliquote della Lombardia uso quelle, altrimenti in proporzione
    const lombardia = Math.abs(regionaleLombardia(t.imponibileAnnoPrima) / 11 - regionale) < 0.03;
    rate.regionale = arrotonda(lombardia ? regionaleLombardia(t.imponibileAnnuo) / 11
      : regionale * t.imponibileAnnuo / t.imponibileAnnoPrima);
  }
  if (acconto) {
    const aliquota = Math.round(acconto * 9 / 0.3 / t.imponibileAnnoPrima * 1e4) / 1e4;
    const intera = t.imponibileAnnuo * aliquota;
    rate.comunale = arrotonda((intera - acconto * 9) / 11);
    rate.acconto = arrotonda(intera * 0.3 / 9);
  }
  return rate;
}

/**
 * Cosa cambiare nelle Impostazioni (dati busta e ferie) secondo la busta letta.
 * Restituisce un elenco di { testo, dati } oppure { testo, ferie } da far confermare.
 */
export function proposteDaBusta(dati, chiave) {
  const b = leggiDatiBusta();
  const proposte = [];
  const t = dati.testa || {};
  if (t.livello && t.livello !== b.livello) {
    proposte.push({ testo: `Livello: ${b.livello || '—'} → ${t.livello}`, dati: { livello: t.livello } });
  }
  const salProf = dati.voci['Salario professionale']?.importo;
  if (salProf && salProf !== Number(b.salarioProfessionale)) {
    proposte.push({ testo: `Salario professionale: ${b.salarioProfessionale || 0} → ${salProf} €`, dati: { salarioProfessionale: salProf } });
  }
  const apa = dati.voci['Aumenti di anzianità (APA)']?.importo;
  const livello = t.livello || b.livello;
  if (apa && IMPORTO_APA[livello]) {
    const n = Math.round(apa / IMPORTO_APA[livello]);
    if (n !== Number(b.numeroApa)) proposte.push({ testo: `Numero APA: ${b.numeroApa || 0} → ${n}`, dati: { numeroApa: n } });
  }
  // Propone il valore nuovo se è diverso da quello delle Impostazioni (oltre la tolleranza)
  const proponi = (nome, campo, valore, unita = '€/mese', tolleranza = 0.005) => {
    if (valore === undefined || Math.abs(valore - (Number(b[campo]) || 0)) <= tolleranza) return;
    proposte.push({ testo: `${nome}: ${b[campo] || 0} → ${valore} ${unita}`, dati: { [campo]: valore } });
  };
  // Nelle buste di luglio e dicembre le quote sono doppie (14ª e 13ª): le riporto a un mese
  const alMese = (voce) => voce && arrotonda(voce.importo / mensilitaSindacato(Number(chiave.slice(5)) - 1));
  proponi('Sindacato', 'sindacato', alMese(dati.voci.Sindacato));
  proponi('Fondo di solidarietà', 'fondoSolidarieta', alMese(dati.voci['Fondo di solidarietà']));
  // Queste piccole trattenute prima si scrivevano a mano: ora l'app le conta da sola
  if (dati.voci['Fondo di solidarietà'] && Number(b.altreTrattenute) < 5) proponi('Altre trattenute', 'altreTrattenute', 0);
  proponi('Salario di produttività', 'salarioProduttivita', t.salarioProduttivita, '€/mese', 0.02);
  proponi('Indennità per giorno in turno', 'indennitaTurno', t.indennitaTurno, '€/giorno');
  // Prima l'indennità di turno si scriveva come cifra fissa (es. 9 × 4 €)
  if (t.indennitaTurno && Number(b.altreIndennita) <= 26 * t.indennitaTurno && Number(b.altreIndennita) % t.indennitaTurno === 0) {
    proponi('Altre indennità fisse', 'altreIndennita', 0);
  }
  if (t.imponibileEurofer) {
    const percento = (importo) => Math.round((importo || 0) / t.imponibileEurofer * 1000) / 10;
    proponi('Eurofer', 'euroferPercento', percento(t.eurofer), '%');
    proponi('Eurofer aggiuntivo', 'euroferAggPercento', percento(t.euroferAgg), '%');
  }
  if (t.mansioniMinimo && livello) {
    const minimo = minimoPer(livello, `${chiave}-01`);
    const superiore = LIVELLI.find((l) => Math.abs((minimoPer(l, `${chiave}-01`) - minimo) / 26 - t.mansioniMinimo) < 0.001);
    if (superiore && superiore !== b.livelloSuperiore) {
      proposte.push({ testo: `Livello superiore: ${b.livelloSuperiore || '—'} → ${superiore}`, dati: { livelloSuperiore: superiore } });
    }
    if (salProf) proponi('Salario professionale superiore', 'salProfSuperiore', arrotonda(salProf + (t.mansioniSalProf || 0) * 26), '€/mese', 0.02);
  }
  // Le detrazioni si calcolano sul mese, come fa l'ufficio paghe
  if (t.imponibileAnnuo && Number(b.redditoAnnuo)) {
    proposte.push({ testo: 'Reddito annuo previsto: vuoto (lo calcola l\'app)', dati: { redditoAnnuo: 0 } });
  }
  const rate = chiave.endsWith('-12') ? rateAnnoDopo(chiave, t) : {
    regionale: dati.voci['Addizionale regionale (rata)']?.importo,
    comunale: dati.voci['Addizionale comunale (rata)']?.importo,
    acconto: dati.voci['Acconto addizionale comunale']?.importo,
  };
  const quando = chiave.endsWith('-12') ? ` ${Number(chiave.slice(0, 4)) + 1} (stima)` : '';
  proponi(`Rata add. regionale${quando}`, 'addRegionale', rate.regionale, '€', 0.02);
  proponi(`Rata add. comunale${quando}`, 'addComunale', rate.comunale, '€', 0.02);
  proponi(`Rata acconto comunale${quando}`, 'accontoComunale', rate.acconto, '€', 0.02);
  // Ferie residue: la busta le conta fino alla fine del mese prima
  if (t.ferieAnnoCorrente !== undefined) {
    const giorni = (t.ferieAnnoPrec || 0) + t.ferieAnnoCorrente;
    const [a, m] = chiave.split('-').map(Number);
    const fine = new Date(a, m - 1, 0);
    const data = `${fine.getFullYear()}-${String(fine.getMonth() + 1).padStart(2, '0')}-${String(fine.getDate()).padStart(2, '0')}`;
    const f = leggiDatiFerie();
    if (data > (f.dataSaldo || '') && (data !== f.dataSaldo || giorni !== Number(f.giorniSaldo))) {
      proposte.push({ testo: `Saldo ferie: ${giorni} giorni al ${fine.toLocaleDateString('it-IT')}`, ferie: { dataSaldo: data, giorniSaldo: giorni } });
    }
  }
  return proposte;
}
