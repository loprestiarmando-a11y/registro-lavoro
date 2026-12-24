/* =========================================================
   BUSTAVERA.JS – dalla busta vera (PDF) ai numeri dell'app
   - collega i codici delle voci in busta alle voci dell'app
   - calcola la correzione della previsione, voce per voce:
     media delle differenze delle ultime 3 buste vere,
     solo se le quantità (giorni, ore, chiamate…) coincidono
   ========================================================= */

import { leggiBusteReali, improntaDati } from './storage.js';
import { calcolaBusta, leggiDatiBusta, IMPORTO_APA, mensilitaSindacato } from './bustapaga.js';
import { leggiDatiFerie } from './ferie.js';

// Codice in busta → voce dell'app.
// q: true = il "Parametro" è la quantità; 'riga' = ogni riga vale 1; meno: è una trattenuta
const CODICI = {
  '3B01': { voce: 'Minimo contrattuale' },
  '3B10': { voce: 'Salario professionale' },
  '3B20': { voce: 'Aumenti di anzianità (APA)' },
  '3B90': { voce: 'Salario di produttività' },
  '3B94': { voce: 'Salario di produttività' },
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
  '0AA2': { voce: 'Indennità di trasferta' },
  '0687': { voce: 'Indennità di linea', q: true },
  '0341': { voce: 'Rimborso spese vitto' },
  '0AH6': { voce: 'Rimborso spese vitto' },
  '0AA6': { voce: 'Rimborso spese vitto' },
  '0056': { voce: 'Rimborso pernottamento' },
  '0024': { voce: 'Altri rimborsi spese' },
  '0027': { voce: 'Rimborso km auto propria' },
  '0028': { voce: 'Rimborso km auto propria' },
  '0032': { voce: 'Rimborso km auto propria' },
  '099A': { voce: 'Altre indennità fisse' },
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
  '0152': { voce: 'Straordinario non recuperato entro 2 mesi', q: true },
  '0635': { voce: 'Sindacato', meno: true },
};

// Voci che non si correggono: rimborsi spese, una tantum
const SENZA_CORREZIONE = ['Rimborso spese vitto', 'Rimborso pernottamento', 'Altri rimborsi spese',
  'Rimborso km auto propria', 'Sindacato', 'Tredicesima', 'Quattordicesima', 'Bonus taglio cuneo fiscale'];

// Codici che in busta sono solo "promemoria" (non pagati): non li mostro tra i non riconosciuti
const SOLO_INFO = ['9DT6', '9DT8', '9UNI', '9WLF', '6HEA', '0E99'];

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
  // Il sindacato è una trattenuta: lo salvo in positivo
  if (voci.Sindacato) voci.Sindacato.importo = Math.abs(voci.Sindacato.importo);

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
    testa: letta.testa,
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
  // Nelle buste di luglio e dicembre la quota è doppia (14ª e 13ª): la riporto a un mese
  const quota = dati.voci.Sindacato?.importo;
  const sind = quota && arrotonda(quota / mensilitaSindacato(Number(chiave.slice(5)) - 1));
  if (sind && sind !== Number(b.sindacato)) {
    proposte.push({ testo: `Sindacato: ${b.sindacato || 0} → ${sind} €/mese`, dati: { sindacato: sind } });
  }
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
