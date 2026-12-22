/* =========================================================
   FERIE.JS – giorni di ferie che ti restano
   Parti dal saldo scritto in una busta ("ferie residue al …"):
   l'app toglie i giorni di ferie segnati nel calendario dopo
   quella data e aggiunge le ferie annue ogni 1° gennaio.
   Contano solo i giorni in cui avresti lavorato (non riposi
   e non festivi).
   ========================================================= */

import { leggiImpostazioni, salvaImpostazioni, leggiGiornate } from './storage.js';
import { turnoDaSchema, TIPI_TURNO } from './turni.js';
import { nomeFestivita } from './festivita.js';
import { oggiISO, formatoLungo } from './date.js';
import { avviso } from './dialogo.js';
import { testoOre } from './saldoore.js';

// Una delle festività soppresse si può prendere a ore (entrare dopo / uscire prima):
// vale un giorno di lavoro, 7 h 36, da usare anche in più volte
export const MINUTI_FS_ORE = 456;

// soppresseAnno: permessi per festività soppresse all'anno (di legge sono 4)
// soppresseUsateExtra: { anno, giorni } già usati quell'anno ma non segnati nel calendario
// riposi7811Iniziali: riposi non goduti (7811) che avevi già prima di usare l'app
// monteOreIniziale: minuti di straordinario già nel monte ore; monteOreData: da quando contano i 2 mesi
export const FERIE_PREDEFINITE = {
  dataSaldo: '', giorniSaldo: 0, annue: 0, soppresseAnno: 4, soppresseUsateExtra: null, riposi7811Iniziali: 0, monteOreIniziale: 0, monteOreData: '',
};

export function leggiDatiFerie() {
  return { ...FERIE_PREDEFINITE, ...(leggiImpostazioni().ferie || {}) };
}

/** Salva senza ridisegnare le Impostazioni (il cursore resta nel campo) */
export function salvaDatiFerie(dati) {
  const imp = leggiImpostazioni();
  imp.ferie = { ...leggiDatiFerie(), ...dati };
  salvaImpostazioni(imp, { silenzioso: true });
  window.dispatchEvent(new Event('ferie-aggiornate'));
}

/**
 * Il saldo ferie.
 * Restituisce null se non hai ancora inserito il saldo di partenza.
 */
export function calcolaFerie() {
  const f = leggiDatiFerie();
  const imp = leggiImpostazioni();
  if (!f.dataSaldo || !imp.squadra) return null;

  const giornate = leggiGiornate();
  const oggi = oggiISO();
  let usate = 0;
  let programmate = 0;
  for (const iso of Object.keys(giornate)) {
    if (giornate[iso].tipo !== 'ferie' || iso <= f.dataSaldo) continue;
    // Conta solo se quel giorno avresti lavorato
    if (TIPI_TURNO[turnoDaSchema(iso, imp)].riposo || nomeFestivita(iso)) continue;
    if (iso <= oggi) usate++;
    else programmate++;
  }

  // Ferie dell'anno nuovo: si aggiungono ogni 1° gennaio dopo la data del saldo
  const anniNuovi = Math.max(0, Number(oggi.slice(0, 4)) - Number(f.dataSaldo.slice(0, 4)));
  const maturate = anniNuovi * (Number(f.annue) || 0);

  const residue = Number(f.giorniSaldo) + maturate - usate;
  return {
    residue, programmate, dopoProgrammate: residue - programmate, usate, maturate, dati: f,
    dataFutura: f.dataSaldo > oggi,   // saldo con una data futura: va corretto
  };
}

/** Conta come giorno di ferie solo se quel giorno avresti lavorato */
function contaComeFerie(iso, imp) {
  return !TIPI_TURNO[turnoDaSchema(iso, imp)].riposo && !nomeFestivita(iso);
}

/**
 * Puoi segnare ferie in queste date? Controlla che, per ogni anno
 * toccato, le ferie segnate (comprese le nuove) non superino quelle
 * che avrai fino a quell'anno. Restituisce null se va bene, altrimenti
 * { mancano, disponibili, anno }, oppure { senzaSaldo: true } se manca il saldo, { dataFutura: true } se la sua data è futura.
 */
export function controllaFerie(date) {
  const f = leggiDatiFerie();
  const imp = leggiImpostazioni();
  if (!imp.squadra) return null;
  // Senza saldo di partenza non so quante ferie hai: non le faccio segnare
  if (!f.dataSaldo) return { senzaSaldo: true };
  // Saldo con data futura: prima di quella data non posso controllare
  if (f.dataSaldo > oggiISO()) return { dataFutura: true };
  const giornate = leggiGiornate();
  const tutte = new Set(Object.keys(giornate)
    .filter((iso) => giornate[iso].tipo === 'ferie' && iso > f.dataSaldo));
  for (const iso of date) if (iso > f.dataSaldo) tutte.add(iso);
  const valide = [...tutte].filter((iso) => contaComeFerie(iso, imp)).sort();
  const anni = [...new Set(date.map((iso) => Number(iso.slice(0, 4))))].sort();
  for (const anno of anni) {
    const disponibili = Number(f.giorniSaldo)
      + Math.max(0, anno - Number(f.dataSaldo.slice(0, 4))) * (Number(f.annue) || 0);
    const usateFinoA = valide.filter((iso) => Number(iso.slice(0, 4)) <= anno).length;
    if (usateFinoA > disponibili) return { mancano: usateFinoA - disponibili, disponibili, anno };
  }
  return null;
}

/**
 * Festività soppresse dell'anno: N all'anno, scadono il 31 dicembre.
 * Restituisce null se le hai disattivate (0 all'anno).
 */
export function calcolaSoppresse(anno = Number(oggiISO().slice(0, 4)), senza = null) {
  const f = leggiDatiFerie();
  const totali = Number(f.soppresseAnno) || 0;
  if (!totali) return null;
  const giornate = leggiGiornate();
  const oggi = oggiISO();
  // senza: giorno da non contare (quello che sto risalvando)
  const giorni = Object.keys(giornate)
    .filter((iso) => iso !== senza && iso.startsWith(`${anno}-`) && giornate[iso].tipo === 'festSoppressa')
    .sort();
  const interi = giorni.filter((iso) => !giornate[iso].minuti);
  const aOre = giorni.filter((iso) => giornate[iso].minuti);
  const minutiOre = aOre.reduce((tot, iso) => tot + giornate[iso].minuti, 0);
  const extra = f.soppresseUsateExtra?.anno === anno ? Number(f.soppresseUsateExtra.giorni) || 0 : 0;
  // La festività presa a ore conta come una sola, appena ne usi un pezzo
  const oreIniziate = aOre.some((iso) => iso <= oggi);
  const usate = interi.filter((iso) => iso <= oggi).length + extra + (oreIniziate ? 1 : 0);
  const programmate = interi.filter((iso) => iso > oggi).length + (aOre.length && !oreIniziate ? 1 : 0);
  return {
    anno, totali, usate, programmate, extra, giorni, minutiOre,
    minutiOreResidui: aOre.length ? MINUTI_FS_ORE - minutiOre : 0,
    residue: totali - usate - programmate,
    scadenza: `${anno}-12-31`,
  };
}

/** 1 → "1 giorno", 3 → "3 giorni" */
const giorniTesto = (n) => `${n.toLocaleString('it-IT')} ${n === 1 ? 'giorno' : 'giorni'}`;

/** Riquadro festività soppresse per la schermata Oggi */
export function htmlRiquadroSoppresse() {
  const s = calcolaSoppresse();
  if (!s) return '';
  const residue = Math.max(0, s.residue);
  const giorniAllaScadenza = Math.round((new Date(s.scadenza) - new Date(oggiISO())) / 86400000);
  const urgente = residue > 0 && giorniAllaScadenza <= 60;
  return `
    <div class="card">
      <p class="etichetta">🎗️ Festività soppresse ${s.anno}</p>
      <p class="saldo-fs">${residue} su ${s.totali} da usare</p>
      ${s.programmate ? `<p class="testo-aiuto">${s.programmate} già segnate nel calendario.</p>` : ''}
      ${s.minutiOre ? `<p class="testo-aiuto">Una è a ore: usate ${testoOre(s.minutiOre)}, ne restano <b>${testoOre(Math.max(0, s.minutiOreResidui))}</b>.</p>` : ''}
      ${s.residue < 0 ? `<p class="nota nota-festa">Ne hai segnate ${-s.residue} in più di quelle che hai: controlla il calendario.</p>` : ''}
      <p class="${urgente ? 'nota nota-festa' : 'testo-aiuto'}">
        ${residue > 0 ? `Scadono il 31 dicembre${urgente ? ` (tra ${giorniAllaScadenza} giorni)` : ''}: dopo si perdono.` : 'Le hai usate tutte per quest\'anno.'}
      </p>
      <p class="testo-aiuto piccolo">Per usarne una: Calendario → tocca il giorno → 🎗️ Fest. soppressa (giorno intero, oppure a ore per entrare dopo o uscire prima).</p>
    </div>`;
}

/** Riquadro ferie residue per la schermata Oggi */
export function htmlRiquadroFerie() {
  const r = calcolaFerie();
  if (!r) return '';
  const residue = Math.max(0, r.residue);
  const dopo = Math.max(0, r.dopoProgrammate);
  const inPiu = Math.max(0, -r.dopoProgrammate);
  return `
    <div class="card">
      <p class="etichetta">🌴 Ferie residue</p>
      <p class="saldo-ferie">${giorniTesto(residue)}</p>
      ${r.programmate ? `<p class="testo-aiuto">${r.programmate} già segnate nel calendario: dopo ne restano <b>${dopo.toLocaleString('it-IT')}</b>.</p>` : ''}
      ${inPiu ? `<p class="nota nota-festa">Hai segnato ${giorniTesto(inPiu)} di ferie in più di quelle che hai: controlla il calendario.</p>` : ''}
      ${r.dataFutura ? '<p class="nota nota-festa">La data del saldo è nel futuro: in Impostazioni metti la data dell\'ultima busta paga, altrimenti le ferie di questi giorni non vengono tolte.</p>' : ''}
      <p class="testo-aiuto piccolo">Dal saldo del ${formatoLungo(r.dati.dataSaldo)} (${giorniTesto(Number(r.dati.giorniSaldo))})${r.usate ? `, usate ${r.usate}` : ''}.</p>
    </div>`;
}

/** Scheda nelle Impostazioni */
export function htmlImpostazioniFerie() {
  const f = leggiDatiFerie();
  const anno = Number(oggiISO().slice(0, 4));
  const extraAnno = f.soppresseUsateExtra?.anno === anno ? f.soppresseUsateExtra.giorni : 0;
  return `
    <div class="card" id="sezione-ferie">
      <p class="etichetta">🌴 Monte ore, ferie, festività soppresse e riposi</p>
      <p class="testo-aiuto">
        Scrivi da dove parti: l'app poi aggiorna tutto da sola con quello che segni.
      </p>
      <form id="modulo-ferie" class="modulo">
        <p class="etichetta spazio-sopra">Monte ore straordinario</p>
        <div class="riga-due">
          <label class="campo">
            <span>Ore già nel monte ore</span>
            <input type="number" inputmode="numeric" step="1" min="0" name="monteOreOre" value="${f.monteOreIniziale ? Math.floor(f.monteOreIniziale / 60) : ''}" placeholder="0">
          </label>
          <label class="campo">
            <span>e minuti</span>
            <input type="number" inputmode="numeric" step="1" min="0" max="59" name="monteOreMinuti" value="${f.monteOreIniziale % 60 || ''}" placeholder="0">
          </label>
        </div>
        <label class="campo">
          <span>Fatte il (da qui contano i 2 mesi)</span>
          <input type="date" name="monteOreData" value="${f.monteOreData || ''}">
          <small class="testo-aiuto">Se non le recuperi entro 2 mesi da questa data, vengono pagate.</small>
        </label>
        <p class="etichetta spazio-sopra">Ferie</p>
        <p class="testo-aiuto">Copia dalla busta paga le ferie che ti restano ("Ferie anno corrente" + "Ferie anno prec.")
        e la data della busta. L'app toglie da sola i giorni di ferie che segni nel calendario.</p>
        <div class="riga-due">
          <label class="campo">
            <span>Saldo al</span>
            <input type="date" name="dataSaldo" value="${f.dataSaldo || ''}" max="${oggiISO()}">
          </label>
          <label class="campo">
            <span>Giorni residui</span>
            <input type="number" inputmode="decimal" step="0.5" min="0" name="giorniSaldo" value="${f.giorniSaldo || ''}" placeholder="0">
          </label>
        </div>
        <label class="campo">
          <span>Ferie all'anno (giorni)</span>
          <input type="number" inputmode="decimal" step="0.5" min="0" name="annue" value="${f.annue || ''}" placeholder="0">
          <small class="testo-aiuto">Si aggiungono ogni 1° gennaio.</small>
        </label>
        <p class="etichetta spazio-sopra">Festività soppresse</p>
        <div class="riga-due">
          <label class="campo">
            <span>All'anno (giorni)</span>
            <input type="number" inputmode="numeric" step="1" min="0" name="soppresseAnno" value="${f.soppresseAnno ?? 4}">
          </label>
          <label class="campo">
            <span>Già usate nel ${anno}</span>
            <input type="number" inputmode="numeric" step="1" min="0" name="soppresseUsateExtra" value="${extraAnno || ''}" placeholder="0">
          </label>
        </div>
        <small class="testo-aiuto">Scadono ogni 31 dicembre. Metti 0 all'anno per non vederle. Segna nel secondo campo
          quelle che hai già preso quest'anno prima di segnarle nel calendario.</small>
        <p class="etichetta spazio-sopra">Riposi non goduti (7811)</p>
        <label class="campo">
          <span>Riposi 7811 che hai già</span>
          <input type="number" inputmode="numeric" step="1" min="0" name="riposi7811Iniziali" value="${f.riposi7811Iniziali || ''}" placeholder="0">
          <small class="testo-aiuto">Copia il numero dalla busta di oggi. Da qui in poi l'app aggiunge da sola quelli dei cambi turno su RISE e toglie i giorni "Riposo 7811" che segni.</small>
        </label>
        <p class="testo-aiuto" id="ferie-salvate"></p>
      </form>
    </div>`;
}

export function attivaImpostazioniFerie(contenitore) {
  const modulo = contenitore.querySelector('#modulo-ferie');
  if (!modulo) return;
  modulo.addEventListener('submit', (e) => e.preventDefault());
  modulo.addEventListener('change', () => {
    // Il saldo è quello scritto in una busta già arrivata: niente date future
    if (modulo.elements.dataSaldo.value > oggiISO()) {
      avviso('Data nel futuro',
        'Metti la data dell\'ultima busta paga e le ferie che risultano lì. Le ferie che hai già segnato nel calendario dopo quella data le toglie l\'app.');
      modulo.elements.dataSaldo.value = leggiDatiFerie().dataSaldo > oggiISO() ? '' : leggiDatiFerie().dataSaldo;
      return;
    }
    salvaDatiFerie({
      dataSaldo: modulo.elements.dataSaldo.value,
      giorniSaldo: Number(modulo.elements.giorniSaldo.value) || 0,
      annue: Number(modulo.elements.annue.value) || 0,
      soppresseAnno: modulo.elements.soppresseAnno.value === '' ? 0 : Number(modulo.elements.soppresseAnno.value),
      soppresseUsateExtra: {
        anno: Number(oggiISO().slice(0, 4)),
        giorni: Number(modulo.elements.soppresseUsateExtra.value) || 0,
      },
      riposi7811Iniziali: Number(modulo.elements.riposi7811Iniziali.value) || 0,
      monteOreIniziale: (Number(modulo.elements.monteOreOre.value) || 0) * 60 + (Number(modulo.elements.monteOreMinuti.value) || 0),
      monteOreData: modulo.elements.monteOreData.value,
    });
    modulo.querySelector('#ferie-salvate').textContent = '✅ Salvato: il saldo è nella schermata Oggi.';
  });
}
