/* =========================================================
   BUSTAPAGA-VISTA.JS – come si vede la previsione
   - scheda "Busta" (tra Riepilogo e Impostazioni) con la previsione
   - scheda "Busta paga" nelle Impostazioni (dati personali)
   I calcoli sono in bustapaga.js
   ========================================================= */

import {
  calcolaBusta, leggiDatiBusta, salvaDatiBusta, LIVELLI, numeroApaAl,
} from './bustapaga.js';
import { NOMI_MESI, maiuscola, oggiISO } from './date.js';
import { protezioneHtml } from './utili.js';
import { leggiBusteReali, salvaBustaReale } from './storage.js';

/** 1234.5 → "1.234,50 €" */
export function euro(n) {
  return `${n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

/** "2026-11-16" → "16/11" */
const giornoMese = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Una riga voce: nome, dettaglio piccolo, importo */
function htmlRiga(v, segno = '') {
  return `
    <div class="busta-riga ${v.tipo === 'figurativo' ? 'busta-figurativa' : ''}">
      <div>
        <p class="busta-nome">${protezioneHtml(v.nome)}${v.tipo === 'esente' ? ' <small class="busta-esente">esente</small>' : ''}</p>
        ${v.dettaglio ? `<p class="busta-dettaglio">${protezioneHtml(v.dettaglio)}</p>` : ''}
      </div>
      <p class="busta-importo">${segno}${euro(v.importo)}</p>
    </div>`;
}

// ---- Mese mostrato nella scheda Busta (parte dal mese corrente) ----
const adesso = new Date();
let annoBusta = adesso.getFullYear();
let meseBusta = adesso.getMonth();   // 0 = gennaio

/** Disegna la scheda "Busta" (tra Riepilogo e Impostazioni) */
export function disegnaBusta() {
  const contenitore = document.getElementById('contenuto-busta');
  if (!contenitore) return;
  contenitore.innerHTML = `
    <div class="card mese-selettore">
      <button type="button" class="cal-freccia" data-mese-busta="-1" aria-label="Mese precedente">‹</button>
      <p class="cal-mese">${maiuscola(NOMI_MESI[meseBusta])} ${annoBusta}</p>
      <button type="button" class="cal-freccia" data-mese-busta="1" aria-label="Mese successivo">›</button>
    </div>
    ${htmlPrevisioneBusta(annoBusta, meseBusta)}
    ${htmlControlloBusta(annoBusta, meseBusta)}
    ${htmlRiepilogoAnnuo(annoBusta)}
  `;
  attivaControlloBusta(contenitore, annoBusta, meseBusta);
  contenitore.querySelectorAll('[data-mese-busta]').forEach((pulsante) => {
    pulsante.addEventListener('click', () => {
      meseBusta += Number(pulsante.dataset.meseBusta);
      if (meseBusta > 11) { meseBusta = 0; annoBusta++; }
      if (meseBusta < 0) { meseBusta = 11; annoBusta--; }
      disegnaBusta();
    });
  });
  attivaPrevisioneBusta(contenitore);
}

// Quando cambi i dati della busta nelle Impostazioni, ridisegno solo questa scheda
window.addEventListener('busta-aggiornata', () => disegnaBusta());
// Monte ore iniziale o ferie cambiati nelle Impostazioni: anche la busta cambia
window.addEventListener('ferie-aggiornate', () => disegnaBusta());

/** Il riquadro della previsione */
function htmlPrevisioneBusta(anno, mese) {
  const nomeMese = `${maiuscola(NOMI_MESI[mese])} ${anno}`;
  const r = calcolaBusta(anno, mese);

  if (!r.configurata) {
    return `
      <div class="card">
        <p class="busta-titolo">💶 Previsione busta di ${nomeMese}</p>
        <p class="testo-aiuto">
          Per vedere la previsione inserisci livello, APA e trattenute in
          <b>Impostazioni → Busta paga</b>.
        </p>
        <button type="button" class="pulsante-secondario largo" data-vai-busta>Vai alle impostazioni</button>
      </div>`;
  }

  const competenze = r.voci.filter((v) => v.tipo !== 'figurativo');
  const figurative = r.voci.filter((v) => v.tipo === 'figurativo');

  return `
    <div class="card busta">
      <p class="busta-titolo">💶 Previsione busta di ${nomeMese}</p>
      <p class="busta-periodo">Voci variabili dal ${giornoMese(r.periodo.da)} al ${giornoMese(r.periodo.a)}</p>
      <p class="busta-periodo">Straordinario dal ${giornoMese(r.periodo.straordinario.da)} al ${giornoMese(r.periodo.straordinario.a)}</p>

      <p class="busta-netto-etichetta">Netto stimato</p>
      <p class="busta-netto">${euro(r.netto)}</p>

      <div class="busta-totali">
        <div><span>Competenze</span><b>${euro(r.totaleCompetenze)}</b></div>
        <div><span>Trattenute</span><b>− ${euro(r.totaleTrattenute)}</b></div>
      </div>

      ${r.avvisi.map((a) => `<p class="busta-avviso">⚠️ ${protezioneHtml(a)}</p>`).join('')}

      <details class="spiegazione busta-dettagli">
        <summary>Competenze (${competenze.length} voci)</summary>
        ${competenze.map((v) => htmlRiga(v)).join('')}
        ${figurative.map((v) => htmlRiga(v)).join('')}
      </details>
      <details class="spiegazione busta-dettagli">
        <summary>Trattenute (${r.trattenute.length} voci)</summary>
        ${r.trattenute.map((v) => htmlRiga(v, '− ')).join('')}
        <p class="busta-dettaglio">
          Reddito annuo ${r.redditoStimato ? 'stimato' : 'impostato'}: ${euro(r.reddito)} (serve per le detrazioni)
        </p>
      </details>

      <p class="nota-conteggio">
        È una <b>stima</b>: non comprende premi, arretrati e conguagli. I rimborsi spese
        ci sono solo se li segni negli interventi. Lo straordinario usa le maggiorazioni del CCNL
        (18% feriale diurno, 35% notturno o festivo, 50% festivo notturno).
      </p>
    </div>`;
}

// =========================================================
// CONTROLLO: previsione contro busta vera
// =========================================================

// Le quantità che puoi confrontare (chiave del conteggio → etichetta)
const CONTROLLI = [
  ['chiamateRep', 'Chiamate in reperibilità'],
  ['chiamateDisp', 'Chiamate in disponibilità'],
  ['giorniReperibilita', 'Giorni di reperibilità'],
  ['oreStraordinarioPagate', 'Ore straordinario pagate'],
  ['giorniTrasferta', 'Giorni di trasferta'],
  ['giorniLinea', 'Giorni indennità di linea'],
  ['notti', 'Notti (cantiere notturno)'],
];

const chiaveMese = (anno, mese) => `${anno}-${String(mese + 1).padStart(2, '0')}`;
const numeroIt = (n) => n.toLocaleString('it-IT', { maximumFractionDigits: 2 });

/** Riquadro: scrivi il netto della busta vera e vedi le differenze */
function htmlControlloBusta(anno, mese) {
  const r = calcolaBusta(anno, mese);
  if (!r.configurata) return '';
  const vera = leggiBusteReali()[chiaveMese(anno, mese)] || {};

  let confronto = '';
  if (vera.netto) {
    const diff = arrotondaEuro(vera.netto - r.netto);
    const classe = Math.abs(diff) < 5 ? 'busta-ok' : 'busta-diff';
    confronto += `
      <div class="busta-riga ${classe}">
        <div><p class="busta-nome">Differenza netto</p>
          <p class="busta-dettaglio">Busta vera ${euro(vera.netto)} · previsione ${euro(r.netto)}</p></div>
        <p class="busta-importo">${diff > 0 ? '+' : ''}${euro(diff)}</p>
      </div>`;
  }
  // Quantità diverse tra quello che hai segnato nell'app e la busta
  const diverse = CONTROLLI.filter(([k]) => vera[k] !== undefined && vera[k] !== '' && Number(vera[k]) !== r.conteggi[k]);
  for (const [k, nome] of diverse) {
    const d = Number(vera[k]) - r.conteggi[k];
    confronto += `<p class="busta-avviso">⚠️ ${nome}: in busta ${numeroIt(Number(vera[k]))}, nell'app ${numeroIt(r.conteggi[k])}
      (${d > 0 ? `ne mancano ${numeroIt(d)} nell'app` : `in busta ne mancano ${numeroIt(-d)}`})</p>`;
  }
  if (vera.netto && !diverse.length && CONTROLLI.some(([k]) => vera[k] !== undefined && vera[k] !== '')) {
    confronto += '<p class="testo-aiuto">✅ Le quantità che hai scritto coincidono con l\'app.</p>';
  }

  const campi = CONTROLLI.map(([k, nome]) => `
    <label class="campo">
      <span>${nome} <small>(app: ${numeroIt(r.conteggi[k])})</small></span>
      <input type="number" inputmode="decimal" step="0.01" min="0" name="${k}" value="${vera[k] ?? ''}" placeholder="—">
    </label>`).join('');

  return `
    <div class="card">
      <p class="busta-titolo">🔍 Controllo con la busta vera</p>
      <p class="testo-aiuto">Quando arriva la busta scrivi il netto: vedi quanto si scosta dalla previsione.
        Se vuoi, scrivi anche le quantità per scoprire cosa manca.</p>
      <form id="modulo-busta-vera" class="modulo">
        <label class="campo">
          <span>Netto della busta vera (€)</span>
          <input type="number" inputmode="decimal" step="0.01" min="0" name="netto" value="${vera.netto || ''}" placeholder="0,00">
        </label>
        <details class="spiegazione" ${diverse.length ? 'open' : ''}>
          <summary>Quantità in busta (facoltativo)</summary>
          ${campi}
        </details>
        ${confronto}
        ${vera.netto ? '<button type="button" class="pulsante-secondario largo" data-cancella-vera>Cancella i dati di questo mese</button>' : ''}
      </form>
    </div>`;
}

function attivaControlloBusta(contenitore, anno, mese) {
  const modulo = contenitore.querySelector('#modulo-busta-vera');
  if (!modulo) return;
  modulo.addEventListener('submit', (e) => e.preventDefault());
  modulo.addEventListener('change', () => {
    const dati = {};
    for (const el of modulo.elements) {
      if (el.name && el.value !== '') dati[el.name] = Number(el.value);
    }
    salvaBustaReale(chiaveMese(anno, mese), Object.keys(dati).length ? dati : null);
  });
  modulo.querySelector('[data-cancella-vera]')?.addEventListener('click', () => {
    salvaBustaReale(chiaveMese(anno, mese), null);
  });
}

const arrotondaEuro = (n) => Math.round(n * 100) / 100;

// =========================================================
// RIEPILOGO ANNUO
// =========================================================

function htmlRiepilogoAnnuo(anno) {
  if (!calcolaBusta(anno, 0).configurata) return '';
  const vere = leggiBusteReali();
  const t = { lordo: 0, trattenute: 0, netto: 0, nettoVero: 0, mesiVeri: 0, nettoPrevistoMesiVeri: 0, ore: 0, trasferte: 0, chiamate: 0 };
  let detassata = 0;
  const righe = [];

  for (let m = 0; m < 12; m++) {
    const r = calcolaBusta(anno, m);
    const vera = vere[chiaveMese(anno, m)];
    t.lordo += r.totaleCompetenze;
    t.trattenute += r.totaleTrattenute;
    t.netto += r.netto;
    t.ore += r.conteggi.oreStraordinarioPagate + r.conteggi.oreStraordinarioRecupero;
    t.trasferte += r.conteggi.giorniTrasferta;
    t.chiamate += r.conteggi.chiamateRep + r.conteggi.chiamateDisp;
    detassata += r.detassata;
    if (vera?.netto) {
      t.nettoVero += vera.netto;
      t.nettoPrevistoMesiVeri += r.netto;
      t.mesiVeri++;
    }
    righe.push(`
      <tr>
        <td>${maiuscola(NOMI_MESI[m]).slice(0, 3)}</td>
        <td>${euro(r.netto)}</td>
        <td>${vera?.netto ? euro(vera.netto) : '—'}</td>
      </tr>`);
  }

  return `
    <div class="card">
      <p class="busta-titolo">📅 Riepilogo ${anno}</p>
      <div class="busta-totali">
        <div><span>Lordo previsto</span><b>${euro(t.lordo)}</b></div>
        <div><span>Trattenute</span><b>− ${euro(t.trattenute)}</b></div>
        <div><span>Netto previsto</span><b>${euro(t.netto)}</b></div>
        ${t.mesiVeri ? `<div><span>Netto vero (${t.mesiVeri} mesi)</span><b>${euro(t.nettoVero)}</b></div>` : ''}
      </div>
      ${t.mesiVeri ? `<p class="testo-aiuto">Nei mesi con la busta vera la previsione si è scostata di
        ${euro(arrotondaEuro(t.nettoVero - t.nettoPrevistoMesiVeri))} in totale.</p>` : ''}
      <div class="busta-totali">
        <div><span>Ore straordinario</span><b>${numeroIt(t.ore)} h</b></div>
        <div><span>Giorni di trasferta</span><b>${t.trasferte}</b></div>
        <div><span>Chiamate</span><b>${t.chiamate}</b></div>
        <div><span>Detassazione usata</span><b>${euro(detassata)} / 1.500 €</b></div>
      </div>
      <details class="spiegazione busta-dettagli">
        <summary>Mese per mese</summary>
        <table class="tabella-annua">
          <thead><tr><th>Mese</th><th>Previsto</th><th>Vero</th></tr></thead>
          <tbody>${righe.join('')}</tbody>
        </table>
      </details>
      <p class="nota-conteggio">13ª a dicembre e 14ª a luglio sono comprese. I mesi futuri contano solo i turni e il fisso.</p>
    </div>`;
}

/** Collega il pulsante "Vai alle impostazioni" */
function attivaPrevisioneBusta(contenitore) {
  const pulsante = contenitore.querySelector('[data-vai-busta]');
  if (pulsante) {
    pulsante.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('vai-a-schermata', { detail: 'schermata-impostazioni' }));
      setTimeout(() => document.getElementById('sezione-busta')?.scrollIntoView({ behavior: 'smooth' }), 50);
    });
  }
}

// =========================================================
// IMPOSTAZIONI → BUSTA PAGA
// =========================================================

/** Un campo numerico in euro o percentuale */
function campoNumero(nome, etichetta, valore, aiuto = '', passo = '0.01') {
  return `
    <label class="campo">
      <span>${etichetta}</span>
      <input type="number" inputmode="decimal" step="${passo}" min="0" name="${nome}" value="${valore || ''}" placeholder="0">
      ${aiuto ? `<small class="testo-aiuto">${aiuto}</small>` : ''}
    </label>`;
}

function opzioniLivelli(scelto, conVuoto) {
  return (conVuoto ? '<option value="">—</option>' : '<option value="" disabled>Scegli…</option>')
    + LIVELLI.map((l) => `<option value="${l}" ${l === scelto ? 'selected' : ''}>${l}</option>`).join('');
}

/** La scheda "Busta paga" delle Impostazioni */
export function htmlImpostazioniBusta() {
  const b = leggiDatiBusta();
  const apaOggi = b.livello ? numeroApaAl(b, oggiISO()) : null;

  return `
    <div class="card" id="sezione-busta">
      <p class="etichetta">Busta paga (previsione)</p>
      <p class="testo-aiuto">
        Copia i valori dalla tua ultima busta. Restano solo su questo telefono.
        La previsione la trovi nella scheda <b>Busta</b>.
      </p>
      <form id="modulo-busta" class="modulo modulo-busta">
        <div class="riga-due">
          <label class="campo">
            <span>Livello</span>
            <select name="livello" class="selettore">${opzioniLivelli(b.livello, false)}</select>
          </label>
          <label class="campo">
            <span>N° A.P.A.</span>
            <select name="numeroApa" class="selettore">
              ${[0, 1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}" ${Number(b.numeroApa) === n ? 'selected' : ''}>${n}</option>`).join('')}
            </select>
          </label>
        </div>
        <label class="campo">
          <span>Data prossimo A.P.A.</span>
          <input type="date" name="dataProssimoApa" value="${b.dataProssimoApa || ''}">
          <small class="testo-aiuto">
            Dal mese dopo questa data l'app aggiunge un APA da sola (ogni 2 anni, massimo 7).
            ${apaOggi !== null ? `Oggi conti <b>${apaOggi}</b> APA.` : ''}
          </small>
        </label>
        ${campoNumero('salarioProfessionale', 'Salario professionale (€/mese)', b.salarioProfessionale)}
        ${campoNumero('superminimo', 'Superminimo / assegni personali (€/mese)', b.superminimo)}
        ${campoNumero('salarioProduttivita', 'Salario di produttività (€/mese)', b.salarioProduttivita, 'Voci "Sal.Prod" della busta.')}
        ${campoNumero('altreIndennita', 'Altre indennità fisse (€/mese)', b.altreIndennita, 'Voci uguali ogni mese, es. "Ind. &lt;6 N progr." (9 × 4 € = 36 € se fai meno di 6 notti nel turno). Il compenso cantiere notturno (13 € a notte) lo calcolo io dai turni N.')}

        <p class="etichetta spazio-sopra">Mansioni superiori</p>
        <div class="riga-due">
          <label class="campo">
            <span>Livello superiore</span>
            <select name="livelloSuperiore" class="selettore">${opzioniLivelli(b.livelloSuperiore, true)}</select>
          </label>
          ${campoNumero('salProfSuperiore', 'Sal. prof. superiore (€)', b.salProfSuperiore)}
        </div>

        <p class="etichetta spazio-sopra">Trattenute</p>
        <div class="riga-due">
          ${campoNumero('euroferPercento', 'Eurofer (%)', b.euroferPercento, '', '0.1')}
          ${campoNumero('euroferAggPercento', 'Eurofer aggiuntivo (%)', b.euroferAggPercento, '', '0.1')}
        </div>
        <div class="riga-due">
          ${campoNumero('sindacato', 'Sindacato (€/mese)', b.sindacato)}
          ${campoNumero('altreTrattenute', 'Altre trattenute (€/mese)', b.altreTrattenute)}
        </div>
        <div class="riga-due">
          ${campoNumero('addRegionale', 'Rata add. regionale (€)', b.addRegionale)}
          ${campoNumero('addComunale', 'Rata add. comunale (€)', b.addComunale)}
        </div>
        ${campoNumero('accontoComunale', 'Rata acconto add. comunale (€)', b.accontoComunale, 'Le rate regionale e comunale si pagano da gennaio a novembre, l\'acconto da marzo a novembre.')}

        <details class="spiegazione">
          <summary>Avanzate</summary>
          ${campoNumero('redditoAnnuo', 'Reddito annuo previsto (€)', b.redditoAnnuo, 'Lascia vuoto e l\'app lo stima. Serve per le detrazioni.', '1')}
          <label class="interruttore">
            <span>Detassazione 15% notturno/festivi/turni</span>
            <input type="checkbox" name="detassazione" ${b.detassazione ? 'checked' : ''}>
            <i class="levetta"></i>
          </label>
          <div class="riga-due spazio-sopra">
            ${campoNumero('orarioSpezzato', 'Orario spezzato (€/giorno)', b.orarioSpezzato)}
            ${campoNumero('ticketImponibile', 'Parte tassata buono pasto (€)', b.ticketImponibile)}
          </div>
          ${campoNumero('rimborsoKm', 'Rimborso km auto tua (€/km)', b.rimborsoKm, 'Dalle tabelle ACI della tua auto. Serve per i km segnati negli interventi.', '0.0001')}
        </details>
        <p class="testo-aiuto" id="busta-salvata"></p>
      </form>
    </div>`;
}

/** Salva i dati appena cambi un campo */
export function attivaImpostazioniBusta(contenitore) {
  const modulo = contenitore.querySelector('#modulo-busta');
  if (!modulo) return;
  modulo.addEventListener('submit', (e) => e.preventDefault());
  modulo.addEventListener('change', () => {
    const dati = {};
    for (const el of modulo.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') dati[el.name] = el.checked;
      else if (el.type === 'number') dati[el.name] = el.value === '' ? 0 : Number(el.value);
      else dati[el.name] = el.value;
    }
    dati.numeroApa = Number(dati.numeroApa);
    salvaDatiBusta(dati);   // aggiorna solo la scheda Busta
    const avviso = modulo.querySelector('#busta-salvata');
    if (avviso) avviso.textContent = '✅ Salvato: la previsione nella scheda Busta è aggiornata.';
  });
}
