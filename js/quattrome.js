/* =========================================================
   QUATTROME.JS – "Copia per 4me" (solo trasferte)
   Prepara i dati di una trasferta nell'ordine dei campi del
   modulo "Nuova Trasferta" di 4me, con un pulsante Copia per
   ognuno. L'app NON tocca 4me: copi, incolli e invii tu.

   Per ora la funzione è attiva solo per gli utenti in
   UTENTI_4ME (il nome è quello di js/codici.js).
   Per darla a tutti basta aggiungere i nomi qui sotto.
   ========================================================= */

import { utenteCorrente } from './accesso.js';
import { leggiInterventi, salvaIntervento, leggiImpostazioni, leggiGiornate } from './storage.js';
import { infoGiorno } from './turni.js';
import { aggiungiGiorni, daISO, formatoLungo } from './date.js';
import { protezioneHtml } from './utili.js';
import { apriFoglio, chiudiFoglio } from './interventi.js';

// Chi vede la funzione
const UTENTI_4ME = ['Armando'];

// Le voci del menu "Servizi richiesti" di 4me
export const SERVIZI_4ME = ['Auto aziendale', 'Auto a noleggio', 'Treno', 'Autobus', 'Aereo', 'Hotel'];
const SERVIZIO_PREDEFINITO = 'Auto aziendale';

/** La funzione è attiva per chi ha fatto accesso su questo telefono? */
export function funzione4meAttiva() {
  const utente = utenteCorrente();
  return Boolean(utente && UTENTI_4ME.includes(utente.nome));
}

/** Questo intervento deve mostrare "Copia per 4me"? */
export function serve4me(intervento) {
  return intervento.tipo === 'trasferta' && funzione4meAttiva();
}

/** Trasferta non ancora segnata come inserita su 4me */
export function daInserire4me(intervento) {
  return intervento.tipo === 'trasferta' && !intervento.inserito4me;
}

/** "2026-12-01" → "01/12/2026" (il formato delle date di 4me) */
function dataNumerica(iso) {
  return daISO(iso).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/**
 * I valori da inserire in 4me, nell'ordine del modulo.
 * Date "vere" del calendario:
 *  - un intervento delle 23:30 durante una N è salvato nel giorno del turno
 *    (il giorno dopo), ma su 4me va il giorno in cui è iniziato;
 *  - se finisce dopo mezzanotte, la data di fine è il giorno dopo.
 */
export function datiPer4me(i) {
  let dataInizio = i.data;
  const imp = leggiImpostazioni();
  if (imp.squadra && i.oraInizio >= '22:00') {
    const turno = infoGiorno(i.data, imp, leggiGiornate());
    if (turno.iniziaGiornoPrima) dataInizio = aggiungiGiorni(i.data, -1);
  }
  const dataFine = i.oraFine < i.oraInizio ? aggiungiGiorni(dataInizio, 1) : dataInizio;

  return {
    motivazione: i.motivazione || '',
    dataInizio: dataNumerica(dataInizio),
    dataFine: dataNumerica(dataFine),
    oraInizio: i.oraInizio,
    oraFine: i.oraFine,
    citta: i.luoghi[0] || '',
    tappe: i.luoghi.slice(1).map((localita) => ({ data: dataNumerica(dataInizio), localita })),
    servizio: i.servizio4me || SERVIZIO_PREDEFINITO,
  };
}

/** Riga sotto la card: stato verso 4me + pulsante */
export function htmlRiga4me(i) {
  const stato = i.inserito4me
    ? `<span class="stato-4me inserita">✓ Inserita su 4me il ${dataNumerica(i.inserito4me).slice(0, 5)}</span>`
    : '<span class="stato-4me da-inserire">● Da inserire su 4me</span>';
  return `
    <div class="riga-4me">
      ${stato}
      <button type="button" class="pulsante-secondario pulsante-4me" data-copia4me="${i.id}">📋 Copia per 4me</button>
    </div>
  `;
}

/** Una riga "valore + pulsante Copia" */
function rigaCopia(etichetta, valore) {
  const vuoto = !valore;
  return `
    <div class="campo-4me">
      <span class="campo-4me-etichetta">${etichetta}</span>
      <div class="campo-4me-riga">
        <span class="campo-4me-valore ${vuoto ? 'vuoto' : ''}">${vuoto ? 'vuoto: scrivilo su 4me' : protezioneHtml(valore)}</span>
        ${vuoto ? '' : `<button type="button" class="pulsante-secondario pulsante-copia" data-testo="${protezioneHtml(valore)}">Copia</button>`}
      </div>
    </div>
  `;
}

/** Copia un testo negli appunti del telefono/PC */
async function copiaTesto(testo) {
  try {
    await navigator.clipboard.writeText(testo);
    return true;
  } catch {
    // Piano B per i browser che non permettono la copia diretta
    const area = document.createElement('textarea');
    area.value = testo;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

/** Apre la scheda "Copia per 4me" di una trasferta */
export function apriCopia4me(id) {
  const intervento = leggiInterventi().find((i) => i.id === id);
  if (!intervento) return;
  const d = datiPer4me(intervento);

  const tappe = d.tappe.length
    ? d.tappe.map((t, n) => `
        <p class="sottotitolo-4me">Tappa ${n + 1}</p>
        ${rigaCopia('Data', t.data)}
        ${rigaCopia('Località', t.localita)}
      `).join('')
    : '<p class="testo-aiuto piccolo">Nessuna tappa intermedia: lascia la casella "Sì" vuota.</p>';

  const opzioni = SERVIZI_4ME.map((s) => `<option ${s === d.servizio ? 'selected' : ''}>${s}</option>`).join('');

  const stato = intervento.inserito4me
    ? `<p class="nota nota-4me-ok">✓ Segnata come inserita su 4me il ${dataNumerica(intervento.inserito4me)}</p>
       <button type="button" class="pulsante-secondario largo" id="annulla-4me">↺ Segna come NON inserita</button>`
    : '<button type="button" class="pulsante-grande" id="segna-4me">✅ Segna come inserita su 4me</button>';

  const corpo = `
    <p class="info-giorno">${formatoLungo(intervento.data)} · tocca "Copia", poi incolla nel campo di 4me.</p>

    <p class="titolo-4me">Motivo</p>
    ${rigaCopia('Motivazione', d.motivazione)}
    ${rigaCopia('Data inizio', d.dataInizio)}
    ${rigaCopia('Data fine', d.dataFine)}
    ${rigaCopia('Ora inizio', d.oraInizio)}
    ${rigaCopia('Ora fine', d.oraFine)}

    <p class="titolo-4me">Destinazione</p>
    <p class="testo-aiuto piccolo">Stato: Italia (è già scritto nel modulo).</p>
    ${rigaCopia('Città', d.citta)}

    <p class="titolo-4me">Tappe intermedie ${d.tappe.length ? '· spunta "Sì"' : ''}</p>
    ${tappe}

    <p class="titolo-4me">Servizi richiesti</p>
    <div class="campo-4me">
      <div class="campo-4me-riga">
        <select id="servizio-4me" class="selettore">${opzioni}</select>
        <button type="button" class="pulsante-secondario pulsante-copia" id="copia-servizio">Copia</button>
      </div>
    </div>

    ${stato}
  `;

  apriFoglio('Copia per 4me', corpo, (foglio) => {
    // Pulsanti "Copia": per un attimo diventano "Copiato ✓"
    foglio.querySelectorAll('.pulsante-copia[data-testo]').forEach((pulsante) => {
      pulsante.addEventListener('click', () => segnalaCopia(pulsante, pulsante.dataset.testo));
    });
    foglio.querySelector('#copia-servizio').addEventListener('click', (e) => {
      segnalaCopia(e.currentTarget, foglio.querySelector('#servizio-4me').value);
    });

    // Cambio servizio: lo ricordo per questa trasferta
    foglio.querySelector('#servizio-4me').addEventListener('change', (e) => {
      salvaIntervento({ ...intervento, servizio4me: e.target.value });
    });

    const segna = foglio.querySelector('#segna-4me');
    if (segna) {
      segna.addEventListener('click', () => {
        const attuale = leggiInterventi().find((i) => i.id === id);
        salvaIntervento({ ...attuale, inserito4me: new Date().toISOString().slice(0, 10) });
        chiudiFoglio();
      });
    }
    const annulla = foglio.querySelector('#annulla-4me');
    if (annulla) {
      annulla.addEventListener('click', () => {
        const attuale = leggiInterventi().find((i) => i.id === id);
        salvaIntervento({ ...attuale, inserito4me: null });
        chiudiFoglio();
      });
    }
  });
}

/** Copia e cambia per un attimo il testo del pulsante */
async function segnalaCopia(pulsante, testo) {
  const ok = await copiaTesto(testo);
  const testoOriginale = 'Copia';
  pulsante.textContent = ok ? 'Copiato ✓' : 'Errore';
  pulsante.classList.toggle('copiato', ok);
  setTimeout(() => {
    pulsante.textContent = testoOriginale;
    pulsante.classList.remove('copiato');
  }, 1500);
}
