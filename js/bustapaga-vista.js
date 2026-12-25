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
import { leggiBusteReali, salvaBustaReale, avvisaCambiamento } from './storage.js';
import { leggiPdfBusta } from './lettorebusta.js';
import { datiDaBustaLetta, proposteDaBusta } from './bustavera.js';
import { salvaDatiFerie } from './ferie.js';
import { avviso, chiediConferma } from './dialogo.js';
import { apriSezione } from './impostazioni.js';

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
    ${htmlPremio(annoBusta, meseBusta)}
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
  attivaPremio(contenitore, annoBusta);
  attivaPrevisioneBusta(contenitore);
}

// Quando cambi i dati della busta nelle Impostazioni, ridisegno solo questa scheda
window.addEventListener('busta-aggiornata', () => disegnaBusta());
// Monte ore iniziale o ferie cambiati nelle Impostazioni: anche la busta cambia
window.addEventListener('ferie-aggiornate', () => disegnaBusta());

/** A giugno chiedo se ci sarà il premio di risultato (la risposta vale solo per quell'anno) */
function htmlPremio(anno, mese) {
  const b = leggiDatiBusta();
  if (mese !== 5 || !b.livello) return '';
  const premio = b.premi[anno];   // undefined = non hai ancora risposto
  // Propongo l'ultimo premio letto dalle buste vere
  const buste = leggiBusteReali();
  const ultimo = Object.keys(buste).sort().reverse()
    .map((k) => buste[k].voci?.['Premio di risultato']?.importo).find(Boolean);
  return `
    <form class="card modulo" id="modulo-premio">
      <p class="busta-titolo">🎁 Ci sarà il premio di risultato nel ${anno}?</p>
      <div class="riga-pulsanti">
        <button type="button" class="${premio === 0 ? 'pulsante-primario' : 'pulsante-secondario'}" aria-pressed="${premio === 0}" data-premio="no">No</button>
        <button type="submit" class="${premio > 0 ? 'pulsante-primario' : 'pulsante-secondario'}" aria-pressed="${premio > 0}">Sì, contalo</button>
      </div>
      <label class="campo">
        <span>Importo lordo (€)</span>
        <input type="number" inputmode="decimal" step="0.01" min="0.01" name="premio" required value="${premio || ultimo || ''}" placeholder="0,00">
        <small class="testo-aiuto">${ultimo ? `L'ultimo letto dalle buste è ${euro(ultimo)}.` : 'Scrivi quanto pensi di ricevere.'}
          ${premio === undefined ? 'Finché non rispondi non lo conto.' : ''}</small>
      </label>
    </form>`;
}

function attivaPremio(contenitore, anno) {
  const modulo = contenitore.querySelector('#modulo-premio');
  if (!modulo) return;
  const salva = (importo) => salvaDatiBusta({ premi: { ...leggiDatiBusta().premi, [anno]: importo } });
  modulo.addEventListener('submit', (e) => {
    e.preventDefault();
    salva(Number(modulo.elements.premio.value));
  });
  modulo.querySelector('[data-premio="no"]').addEventListener('click', () => salva(0));
}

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
      <p class="busta-periodo">Ore non recuperate: fatte dal ${giornoMese(r.periodo.nonRecuperato.da)} al ${giornoMese(r.periodo.nonRecuperato.a)}</p>

      <p class="busta-netto-etichetta">Netto stimato</p>
      <p class="busta-netto">${euro(r.netto)}</p>
      ${htmlCorrezione(anno, mese, r)}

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
        È una <b>stima</b>: non comprende gli arretrati. Il premio di risultato si sceglie nella busta di giugno. I rimborsi spese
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
      <p class="testo-aiuto">Quando arriva la busta caricala in PDF (o scrivi il netto a mano): vedi quanto si scosta
        dalla previsione. Il PDF viene letto solo sul telefono e poi buttato via: restano solo i numeri.</p>
      <label class="pulsante-secondario largo carica-pdf">📄 Leggi la busta dal PDF
        <input type="file" accept="application/pdf,.pdf" multiple hidden data-pdf-busta>
      </label>
      <small class="testo-aiuto">Puoi scegliere più buste insieme: ognuna va nel suo mese.</small>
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
        ${htmlConfrontoVoci(anno, mese, vera)}
        ${vera.netto ? '<button type="button" class="pulsante-secondario largo" data-cancella-vera>Cancella i dati di questo mese</button>' : ''}
      </form>
    </div>`;
}

function attivaControlloBusta(contenitore, anno, mese) {
  const modulo = contenitore.querySelector('#modulo-busta-vera');
  if (!modulo) return;
  modulo.addEventListener('submit', (e) => e.preventDefault());
  modulo.addEventListener('change', () => {
    // Tengo le voci lette dal PDF: cambio solo i campi del modulo
    const dati = { ...(leggiBusteReali()[chiaveMese(anno, mese)] || {}) };
    for (const el of modulo.elements) {
      if (!el.name) continue;
      delete dati[el.name];
      if (el.value !== '') dati[el.name] = Number(el.value);
    }
    salvaBustaReale(chiaveMese(anno, mese), dati.netto ? dati : null);
  });
  modulo.querySelector('[data-cancella-vera]')?.addEventListener('click', () => {
    salvaBustaReale(chiaveMese(anno, mese), null);
  });
  contenitore.querySelector('[data-pdf-busta]')?.addEventListener('change', (e) => {
    const file = [...e.target.files];
    e.target.value = '';
    if (file.length) leggiBustePdf(file);
  });
}

/** Riga sotto il netto: di quanto la previsione è stata corretta con le buste vere */
function htmlCorrezione(anno, mese, r) {
  if (!r.corrette.length) return '';
  const senza = calcolaBusta(anno, mese, { senzaCorrezione: true });
  const diff = arrotondaEuro(r.netto - senza.netto);
  return `
    <details class="spiegazione busta-dettagli">
      <summary>Corretto di ${diff > 0 ? '+' : ''}${euro(diff)} in base alle ultime buste</summary>
      ${r.corrette.map((c) => `<div class="busta-riga"><p class="busta-nome">${protezioneHtml(c.nome)}</p>
        <p class="busta-importo">${c.euro > 0 ? '+' : ''}${euro(c.euro)}</p></div>`).join('')}
      <p class="busta-dettaglio">Senza correzione: ${euro(senza.netto)}. Per spegnerla: Impostazioni → Busta paga.</p>
    </details>`;
}

/** Busta letta dal PDF: ogni voce in busta contro la previsione (senza correzione) */
function htmlConfrontoVoci(anno, mese, vera) {
  if (!vera.voci) return '';
  const prevista = calcolaBusta(anno, mese, { senzaCorrezione: true });
  const nomi = [...new Set([...Object.keys(vera.voci), ...prevista.voci.map((v) => v.nome)])];
  const righe = nomi.map((nome) => {
    // Sindacato, fondi e addizionali nell'app sono tra le trattenute
    const p = [...prevista.voci, ...prevista.trattenute].find((v) => v.nome === nome);
    const v = vera.voci[nome];
    const diff = arrotondaEuro((v?.importo || 0) - (p?.importo || 0));
    if (Math.abs(diff) < 0.01) return '';
    const q = p?.quantita !== undefined && v?.quantita !== undefined && p.quantita !== v.quantita
      ? ` · quantità: busta ${numeroIt(v.quantita)}, app ${numeroIt(p.quantita)}` : '';
    return `<div class="busta-riga busta-diff"><div><p class="busta-nome">${protezioneHtml(nome)}</p>
      <p class="busta-dettaglio">busta ${euro(v?.importo || 0)} · app ${euro(p?.importo || 0)}${q}</p></div>
      <p class="busta-importo">${diff > 0 ? '+' : ''}${euro(diff)}</p></div>`;
  }).join('');
  const sconosciute = (vera.sconosciute || []).map((s) => `<div class="busta-riga"><div>
    <p class="busta-nome">${protezioneHtml(s.descrizione)}</p><p class="busta-dettaglio">codice ${protezioneHtml(s.codice)}</p></div>
    <p class="busta-importo">${euro(s.importo)}</p></div>`).join('');
  return `
    <details class="spiegazione busta-dettagli">
      <summary>Confronto voce per voce</summary>
      ${righe || '<p class="testo-aiuto">✅ Tutte le voci coincidono.</p>'}
    </details>
    ${sconosciute ? `<details class="spiegazione busta-dettagli"><summary>Voci non riconosciute (${vera.sconosciute.length})</summary>
      ${sconosciute}<p class="busta-dettaglio">Non le calcolo e non entrano nella correzione.</p></details>` : ''}`;
}

/** Legge i PDF scelti, fa controllare i numeri e li salva */
async function leggiBustePdf(file) {
  const lette = [];
  const scartati = [];
  for (const f of file) {
    try {
      const letta = await leggiPdfBusta(f);
      if (letta) lette.push({ chiave: chiaveMese(letta.anno, letta.mese), nome: `${maiuscola(NOMI_MESI[letta.mese])} ${letta.anno}`, dati: datiDaBustaLetta(letta) });
      else scartati.push(f.name);
    } catch (errore) {
      console.warn('PDF non letto:', errore);
      scartati.push(f.name);
    }
  }
  if (scartati.length) {
    await avviso('Busta non riconosciuta', `Non ho salvato niente da: ${scartati.join(', ')}.`);
  }
  if (!lette.length) return;
  lette.sort((a, b) => a.chiave.localeCompare(b.chiave));
  if (!await confermaBusteLette(lette)) return;
  for (const l of lette) salvaBustaReale(l.chiave, l.dati);

  // La busta più recente: propongo di aggiornare le Impostazioni
  const ultima = lette[lette.length - 1];
  const proposte = proposteDaBusta(ultima.dati, ultima.chiave);
  if (proposte.length && await chiediConferma('Aggiorno le Impostazioni?',
    `Dalla busta di ${ultima.nome}: ${proposte.map((p) => p.testo).join(' · ')}`, 'Aggiorna', false)) {
    const dati = Object.assign({}, ...proposte.filter((p) => p.dati).map((p) => p.dati));
    if (Object.keys(dati).length) salvaDatiBusta(dati);
    const ferie = proposte.find((p) => p.ferie);
    if (ferie) salvaDatiFerie(ferie.ferie);
    avvisaCambiamento();   // le Impostazioni mostrano i valori nuovi (e non rimettono quelli vecchi)
  }
  // Mostro il mese dell'ultima busta letta
  [annoBusta, meseBusta] = [Number(ultima.chiave.slice(0, 4)), Number(ultima.chiave.slice(5)) - 1];
  disegnaBusta();
}

/** Finestra con i numeri letti: puoi correggerli prima di salvare */
function confermaBusteLette(lette) {
  return new Promise((risolvi) => {
    const contenitore = document.getElementById('dialogo');
    const sovrascrive = lette.filter((l) => leggiBusteReali()[l.chiave]).map((l) => l.nome);
    contenitore.innerHTML = `
      <div class="dialogo-sfondo"></div>
      <div class="dialogo dialogo-novita" role="dialog" aria-modal="true">
        <p class="dialogo-titolo">Controlla i numeri letti</p>
        ${sovrascrive.length ? `<p class="testo-aiuto">Sostituisce quelli già salvati di: ${sovrascrive.join(', ')}.</p>` : ''}
        <form class="modulo" id="modulo-buste-lette">
          ${lette.map((l, i) => `
            <p class="etichetta spazio-sopra">Busta di ${l.nome}</p>
            ${[['netto', 'Netto (€)'], ...CONTROLLI].map(([k, nome]) => `
              <label class="campo">
                <span>${nome}</span>
                <input type="number" inputmode="decimal" step="0.01" min="0" name="${i}.${k}" value="${l.dati[k] ?? ''}">
              </label>`).join('')}
            ${l.dati.sconosciute.length ? `<p class="testo-aiuto">${l.dati.sconosciute.length} voci non riconosciute: le vedi dopo nel controllo.</p>` : ''}
          `).join('')}
        </form>
        <div class="riga-pulsanti">
          <button type="button" class="pulsante-secondario" data-risposta="no">Annulla</button>
          <button type="button" class="pulsante-primario" data-risposta="si">Conferma</button>
        </div>
      </div>`;
    contenitore.classList.add('aperto');
    const rispondi = (si) => {
      if (si) {
        for (const el of contenitore.querySelectorAll('#modulo-buste-lette input')) {
          const [i, k] = el.name.split('.');
          lette[i].dati[k] = el.value === '' ? 0 : Number(el.value);
        }
      }
      contenitore.classList.remove('aperto');
      contenitore.innerHTML = '';
      risolvi(si);
    };
    contenitore.querySelector('[data-risposta="si"]').addEventListener('click', () => rispondi(true));
    contenitore.querySelector('[data-risposta="no"]').addEventListener('click', () => rispondi(false));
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
      setTimeout(() => apriSezione('sezione-busta'), 50);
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
  // Senza livello scelto resta selezionato "Scegli…": altrimenti il telefono mostrerebbe Q1 e lo salverebbe
  return (conVuoto ? '<option value="">—</option>' : `<option value="" disabled ${scelto ? '' : 'selected'}>Scegli…</option>`)
    + LIVELLI.map((l) => `<option value="${l}" ${l === scelto ? 'selected' : ''}>${l}</option>`).join('');
}

/** La scheda "Busta paga" delle Impostazioni */
export function htmlImpostazioniBusta() {
  const b = leggiDatiBusta();
  const apaOggi = b.livello ? numeroApaAl(b, oggiISO()) : null;

  return `
    <div class="card" id="sezione-busta">
      <p class="etichetta">💶 Busta paga (previsione)</p>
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
        ${campoNumero('altreIndennita', 'Altre indennità fisse (€/mese)', b.altreIndennita, 'Voci uguali ogni mese. Il compenso cantiere notturno (13 € a notte) lo calcolo io dai turni N.')}
        ${campoNumero('indennitaTurno', 'Indennità per giorno in turno (€/giorno)', b.indennitaTurno, 'Voce "Ind. &lt;6 N progr.": di solito 4 €. La conto per ogni giorno M, P o N: non scriverla anche sopra.')}

        <details class="spiegazione">
          <summary>Mansioni superiori</summary>
        <div class="riga-due">
          <label class="campo">
            <span>Livello superiore</span>
            <select name="livelloSuperiore" class="selettore">${opzioniLivelli(b.livelloSuperiore, true)}</select>
          </label>
          ${campoNumero('salProfSuperiore', 'Sal. prof. superiore (€)', b.salProfSuperiore)}
        </div>
        </details>

        <details class="spiegazione">
          <summary>Trattenute e addizionali</summary>
        <div class="riga-due">
          ${campoNumero('euroferPercento', 'Eurofer (%)', b.euroferPercento, '', '0.1')}
          ${campoNumero('euroferAggPercento', 'Eurofer aggiuntivo (%)', b.euroferAggPercento, '', '0.1')}
        </div>
        <div class="riga-due">
          ${campoNumero('sindacato', 'Sindacato (€/mese)', b.sindacato)}
          ${campoNumero('fondoSolidarieta', 'Fondo solidarietà (€/mese)', b.fondoSolidarieta)}
        </div>
        <div class="riga-due">
          ${campoNumero('altreTrattenute', 'Altre trattenute (€/mese)', b.altreTrattenute)}
        </div>
        <small class="testo-aiuto">Sindacato e fondo: scrivi la quota di un mese normale. A luglio e dicembre l'app le conta doppie (14ª e 13ª).</small>
        <div class="riga-due">
          ${campoNumero('addRegionale', 'Rata add. regionale (€)', b.addRegionale)}
          ${campoNumero('addComunale', 'Rata add. comunale (€)', b.addComunale)}
        </div>
        ${campoNumero('accontoComunale', 'Rata acconto add. comunale (€)', b.accontoComunale, 'Le rate regionale e comunale si pagano da gennaio a novembre, l\'acconto da marzo a novembre.')}
        </details>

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
        <p class="etichetta spazio-sopra">Correzione con le buste vere</p>
        <label class="interruttore">
          <span>Correggi la previsione con le buste lette dal PDF</span>
          <input type="checkbox" name="correzione" ${b.correzione !== false ? 'checked' : ''}>
          <i class="levetta"></i>
        </label>
        <small class="testo-aiuto">Parte dalla seconda busta letta: per ogni voce usa la differenza media delle ultime 3.
          ${b.correzioneAzzerataAl ? `Azzerata: contano le buste dopo ${b.correzioneAzzerataAl}.` : ''}</small>
        <button type="button" class="pulsante-secondario largo" data-azzera-correzione>Azzera la correzione</button>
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
    const scritta = modulo.querySelector('#busta-salvata');
    if (scritta) scritta.textContent = '✅ Salvato: la previsione nella scheda Busta è aggiornata.';
  });
  // Azzera: le buste lette finora non contano più (es. dopo un rinnovo del contratto)
  modulo.querySelector('[data-azzera-correzione]').addEventListener('click', async () => {
    const chiavi = Object.keys(leggiBusteReali()).sort();
    if (!chiavi.length) return;
    if (!await chiediConferma('Azzerare la correzione?', 'Le buste lette finora restano salvate ma non correggono più la previsione.', 'Azzera')) return;
    salvaDatiBusta({ correzioneAzzerataAl: chiavi[chiavi.length - 1] });
  });
}
