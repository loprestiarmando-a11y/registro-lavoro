/* =========================================================
   GESTIONE.JS – gestione telefoni, solo per l'amministratore
   - in Impostazioni: elenco dei colleghi, a quale telefono è
     legato il loro codice, pulsante "Sblocca"
   - in Oggi: avviso quando ci sono anomalie nuove
     (codice usato su un altro telefono, troppi tentativi…)
   Il servizio riconosce l'amministratore dal suo telefono
   legato: nessuna password da scrivere nell'app.
   ========================================================= */

import { credenzialiTelefono } from './accesso.js';
import { chiediConferma, avviso } from './dialogo.js';
import { protezioneHtml } from './utili.js';
import { NUOVO_INDIRIZZO } from './trasferimento.js';

// Chi vede la gestione (deve essere anche ADMIN_NOME nel servizio Cloudflare)
export const ADMIN_NOME = 'Armando';

// La sezione in Impostazioni è chiusa di base; resta aperta se la apri tu
let aperta = false;
let giaApertaDaSola = false;

/** Questo telefono è quello dell'amministratore? */
export function sonoAdmin() {
  return credenzialiTelefono()?.nome === ADMIN_NOME;
}

/** Chiede qualcosa al servizio come amministratore */
async function chiama(percorso, dati = {}) {
  const c = credenzialiTelefono();
  const r = await fetch(`${c.url}${percorso}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hash: c.hash, chiave: c.chiave, ...dati }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.errore || 'Servizio non raggiungibile');
  return j;
}

const data = (iso) => (iso
  ? new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  : '—');

/** Testo di un'anomalia */
function testoAnomalia(a) {
  const nome = protezioneHtml(a.nome || '');
  if (a.tipo === 'altroTelefono') {
    return `<b>${nome}</b>: il suo codice è stato scritto su un altro telefono (${protezioneHtml(a.nuovo || '?')}). È legato a ${protezioneHtml(a.legatoA || '?')}.`;
  }
  if (a.tipo === 'chiaveDiversa') {
    return `<b>${nome}</b>: un telefono diverso da ${protezioneHtml(a.legatoA || 'quello legato')} ha provato a usare il suo accesso ed è stato buttato fuori.`;
  }
  if (a.tipo === 'troppiDispositivi') {
    return `<b>${nome}</b>: provato un sesto dispositivo (${protezioneHtml(a.nuovo || '?')}), rifiutato perché il massimo è 5.`;
  }
  if (a.tipo === 'troppiTentativi') return 'Troppi codici sbagliati di fila dallo stesso indirizzo: bloccato per un\'ora.';
  return protezioneHtml(a.tipo);
}

// =========================================================
// IMPOSTAZIONI → GESTIONE TELEFONI
// =========================================================

/**
 * Contatore del passaggio alla nuova app: chi è già passato e chi no.
 * Passato = ha trasferito i dati oppure ha già aperto l'app nuova.
 */
function htmlPassaggio(colleghi) {
  const stato = (c) => (c.trasferito || c.vistoNuova ? 'passato' : c.vistoVecchia ? 'vecchia' : 'mai');
  const ordine = { vecchia: 0, mai: 1, passato: 2 };
  const passati = colleghi.filter((c) => stato(c) === 'passato').length;
  const tutti = passati === colleghi.length;
  const righe = [...colleghi].sort((a, b) => ordine[stato(a)] - ordine[stato(b)]).map((c) => {
    const s = stato(c);
    const testo = s === 'passato'
      ? `✅ Passato${c.trasferito ? ` (dati trasferiti il ${data(c.trasferito)})` : ''}`
      : s === 'vecchia' ? `⏳ Ancora sulla vecchia · ultima volta ${data(c.vistoVecchia)}` : '○ Mai visto';
    return `<p class="busta-dettaglio"><b>${protezioneHtml(c.nome)}</b>: ${testo}</p>`;
  }).join('');
  return `
    <details class="spiegazione">
      <summary>🚚 Passaggio alla nuova app · ${passati} su ${colleghi.length} passati</summary>
      ${tutti ? '<p class="nota nota-festa">🎉 Sono passati tutti: puoi rendere privato il repository.</p>' : ''}
      ${righe}
    </details>`;
}

/** I dispositivi dell'amministratore, ognuno con "Togli" (tranne quello che stai usando) */
function htmlMieiDispositivi(dispositivi) {
  return `<p class="busta-dettaglio">${dispositivi.length} di 5 dispositivi:</p>` + dispositivi.map((d) => `
    <div class="riga-dispositivo">
      <span class="busta-dettaglio">● ${protezioneHtml(d.dispositivo)} · dal ${data(d.attivato)}${d.questo ? ' · <b>questo</b>' : ''}</span>
      ${d.questo ? '' : `<button type="button" class="pulsante-secondario piccolo" data-togli-dispositivo="${d.id}" data-nome-dispositivo="${protezioneHtml(d.dispositivo)}">Togli</button>`}
    </div>`).join('');
}

/** Il riquadro vuoto: si riempie da solo con attivaGestione() */
export function htmlImpostazioniGestione() {
  if (!sonoAdmin()) return '';
  return `
    <details class="card gestione-telefoni" id="sezione-gestione" ${aperta ? 'open' : ''}>
      <summary>
        <span class="etichetta">📱 Gestione telefoni</span>
        <span class="gestione-riepilogo" id="gestione-riepilogo"></span>
      </summary>
      <div id="gestione-contenuto"><p class="testo-aiuto">Carico l'elenco…</p></div>
    </details>`;
}

export async function attivaGestione(contenitore) {
  const box = contenitore.querySelector('#gestione-contenuto');
  if (!box) return;
  const sezione = contenitore.querySelector('#sezione-gestione');
  const riepilogo = contenitore.querySelector('#gestione-riepilogo');
  // Ricordo se l'hai aperta: le Impostazioni si ridisegnano spesso
  sezione.addEventListener('toggle', () => { aperta = sezione.open; });
  let elenco;
  let anomalie;
  try {
    [elenco, anomalie] = await Promise.all([chiama('/admin/elenco'), chiama('/admin/anomalie')]);
  } catch (e) {
    box.innerHTML = `<p class="testo-aiuto">Non riesco a caricare l'elenco (${protezioneHtml(e.message)}). Serve internet.</p>`;
    return;
  }

  const legati = elenco.colleghi.filter((c) => c.legato).length;
  riepilogo.innerHTML = anomalie.nonViste
    ? `<b class="testo-giallo">⚠️ ${anomalie.nonViste} ${anomalie.nonViste === 1 ? 'anomalia nuova' : 'anomalie nuove'}</b>`
    : `${legati}/${elenco.colleghi.length} legati`;
  // Anomalie nuove: la apro da sola
  if (anomalie.nonViste && !giaApertaDaSola) { giaApertaDaSola = true; sezione.open = true; }
  box.innerHTML = `
    <p class="testo-aiuto">Ogni codice funziona su un solo telefono: ${legati} su ${elenco.colleghi.length} colleghi sono già legati.
      "Sblocca" serve quando un collega cambia telefono: i suoi dati non vengono toccati.</p>
    ${anomalie.anomalie.length ? `
      <details class="spiegazione" ${anomalie.nonViste ? 'open' : ''}>
        <summary>⚠️ Anomalie${anomalie.nonViste ? ` · ${anomalie.nonViste} ${anomalie.nonViste === 1 ? 'nuova' : 'nuove'}` : ''}</summary>
        ${anomalie.anomalie.map((a) => `
          <p class="${a.quando > anomalie.visteFino ? 'nota nota-festa' : 'testo-aiuto'}">${data(a.quando)} · ${testoAnomalia(a)}</p>`).join('')}
        ${anomalie.nonViste ? '<button type="button" class="pulsante-secondario largo" data-anomalie-viste>✓ Segna come viste</button>' : ''}
      </details>` : '<p class="testo-aiuto">✅ Nessuna anomalia negli ultimi 90 giorni.</p>'}
    ${NUOVO_INDIRIZZO ? htmlPassaggio(elenco.colleghi) : ''}
    <input type="search" class="campo-ricerca-gestione" placeholder="Cerca un collega…">
    <div class="elenco-gestione">
      ${elenco.colleghi.map((c) => `
        <div class="riga-gestione" data-nome="${protezioneHtml(c.nome.toLowerCase())}">
          <div>
            <p class="busta-nome">${protezioneHtml(c.nome)}</p>
            ${c.dispositivi
              ? htmlMieiDispositivi(c.dispositivi)
              : c.legato
              ? `<p class="busta-dettaglio">● ${protezioneHtml(c.dispositivo)} · dal ${data(c.attivato)} · ultimo controllo ${data(c.ultimoControllo)}</p>`
              : '<p class="busta-dettaglio">○ Libero: il prossimo telefono che usa il codice lo prende</p>'}
          </div>
          ${c.legato && c.nome !== ADMIN_NOME
            ? `<button type="button" class="pulsante-secondario" data-sblocca="${c.hash}" data-nome-collega="${protezioneHtml(c.nome)}">Sblocca</button>`
            : ''}
        </div>`).join('')}
    </div>`;

  box.querySelector('.campo-ricerca-gestione').addEventListener('input', (e) => {
    const f = e.target.value.trim().toLowerCase();
    box.querySelectorAll('.riga-gestione').forEach((r) => { r.hidden = !r.dataset.nome.includes(f); });
  });
  box.querySelector('[data-anomalie-viste]')?.addEventListener('click', async () => {
    await chiama('/admin/anomalie-viste').catch(() => {});
    anomalieInMemoria = null;
    window.dispatchEvent(new Event('anomalie-viste'));
    attivaGestione(contenitore);
  });
  box.querySelectorAll('[data-togli-dispositivo]').forEach((b) => b.addEventListener('click', async () => {
    const ok = await chiediConferma('Togliere questo dispositivo?',
      `${b.dataset.nomeDispositivo}: per rientrare dovrà riscrivere il tuo codice (se c'è un posto libero).`, 'Togli', false);
    if (!ok) return;
    try {
      await chiama('/admin/togli-dispositivo', { id: b.dataset.togliDispositivo });
      attivaGestione(contenitore);
    } catch (e) {
      avviso('Non riuscito', e.message);
    }
  }));
  box.querySelectorAll('[data-sblocca]').forEach((b) => b.addEventListener('click', async () => {
    const ok = await chiediConferma('Sbloccare il telefono?',
      `${b.dataset.nomeCollega} potrà entrare con il suo codice da un altro telefono. Il telefono di adesso dovrà reinserire il codice.`,
      'Sblocca', false);
    if (!ok) return;
    try {
      await chiama('/admin/sblocca', { daSbloccare: b.dataset.sblocca });
      attivaGestione(contenitore);
    } catch (e) {
      avviso('Sblocco non riuscito', e.message);
    }
  }));
}

// =========================================================
// OGGI → AVVISO ANOMALIE
// =========================================================

let anomalieInMemoria = null;
let lettoAlle = 0;

/** Aggiunge in cima a Oggi un avviso se ci sono anomalie nuove (solo amministratore) */
export async function mostraAvvisoAnomalie(contenitore) {
  if (!sonoAdmin() || !contenitore) return;
  try {
    if (!anomalieInMemoria || Date.now() - lettoAlle > 60 * 1000) {
      anomalieInMemoria = await chiama('/admin/anomalie');
      lettoAlle = Date.now();
    }
  } catch {
    return;   // senza internet niente avviso
  }
  contenitore.querySelector('.avviso-anomalie')?.remove();
  const n = anomalieInMemoria.nonViste;
  if (!n) return;
  const ultima = anomalieInMemoria.anomalie[0];
  const card = document.createElement('div');
  card.className = 'card avviso-anomalie';
  card.innerHTML = `
    <p class="promemoria-titolo">⚠️ ${n === 1 ? 'Una anomalia' : `${n} anomalie`} con i codici</p>
    <p class="testo-aiuto">${testoAnomalia(ultima)}</p>
    <button type="button" class="pulsante-secondario largo">Vai a Gestione telefoni</button>`;
  card.querySelector('button').addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('vai-a-schermata', { detail: 'schermata-impostazioni' }));
    aperta = true;
    setTimeout(() => {
      const s = document.getElementById('sezione-gestione');
      if (s) { s.open = true; s.scrollIntoView({ behavior: 'smooth' }); }
    }, 80);
  });
  contenitore.prepend(card);
}
