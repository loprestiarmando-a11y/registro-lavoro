/* =========================================================
   QUATTROME.JS – promemoria "inserita su 4me" (solo trasferte)
   Sotto ogni trasferta mostra se l'hai già inserita sul sito
   aziendale 4me, con un pulsante per segnarla o toglierla.
   L'app NON tocca 4me: è solo un promemoria per te.

   Per ora la funzione è attiva solo per gli utenti in
   UTENTI_4ME (il nome è quello di js/codici.js).
   Per darla a tutti basta aggiungere i nomi qui sotto.
   ========================================================= */

import { utenteCorrente } from './accesso.js';
import { leggiInterventi, salvaIntervento } from './storage.js';
import { daISO } from './date.js';

// Chi vede la funzione
const UTENTI_4ME = ['Armando'];

/** La funzione è attiva per chi ha fatto accesso su questo telefono? */
export function funzione4meAttiva() {
  const utente = utenteCorrente();
  return Boolean(utente && UTENTI_4ME.includes(utente.nome));
}

/** Questo intervento deve mostrare lo stato 4me? */
export function serve4me(intervento) {
  return intervento.tipo === 'trasferta' && funzione4meAttiva();
}

/** Trasferta non ancora segnata come inserita su 4me */
export function daInserire4me(intervento) {
  return intervento.tipo === 'trasferta' && !intervento.inserito4me;
}

/** "2026-12-03" → "03/12" */
function dataBreve(iso) {
  return daISO(iso).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
}

/** Riga sotto la card: stato verso 4me + pulsante per cambiarlo */
export function htmlRiga4me(i) {
  if (i.inserito4me) {
    return `
      <div class="riga-4me">
        <span class="stato-4me inserita">✓ Inserita su 4me il ${dataBreve(i.inserito4me)}</span>
        <button type="button" class="pulsante-secondario pulsante-4me" data-stato4me="${i.id}">↺ Annulla</button>
      </div>
    `;
  }
  return `
    <div class="riga-4me">
      <span class="stato-4me da-inserire">● Da inserire su 4me</span>
      <button type="button" class="pulsante-secondario pulsante-4me" data-stato4me="${i.id}">✅ Inserita</button>
    </div>
  `;
}

/** Inverte lo stato: da inserire ↔ inserita (con la data di oggi) */
export function cambiaStato4me(id) {
  const intervento = leggiInterventi().find((i) => i.id === id);
  if (!intervento) return;
  const oggi = new Date().toISOString().slice(0, 10);
  salvaIntervento({ ...intervento, inserito4me: intervento.inserito4me ? null : oggi });
}
