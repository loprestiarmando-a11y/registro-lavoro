/* =========================================================
   ACCESSO.JS – schermata di accesso con codice personale
   - il codice scritto viene trasformato in "impronta" SHA-256
     e confrontato con l'elenco in js/codici.js
   - dopo un accesso corretto il dispositivo viene ricordato
   - se un codice viene tolto dall'elenco, al prossimo
     aggiornamento dell'app quel collega dovrà rientrare
   ========================================================= */

import { CODICI } from './codici.js';

const CHIAVE_ACCESSO = 'registroLavoro.accesso';

// Dopo troppi tentativi sbagliati faccio aspettare un po'
const MAX_TENTATIVI = 5;
const ATTESA_SECONDI = 30;
let tentativiSbagliati = 0;
let bloccatoFinoA = 0;

/**
 * Prepara il codice prima di calcolare l'impronta:
 * maiuscolo, senza spazi né trattini. Così "abcd-efgh" e "ABCDEFGH" sono uguali.
 */
export function normalizzaCodice(testo) {
  return testo.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Calcola l'impronta SHA-256 di un testo (64 caratteri esadecimali) */
async function impronta(testo) {
  const dati = new TextEncoder().encode(testo);
  const risultato = await crypto.subtle.digest('SHA-256', dati);
  return [...new Uint8Array(risultato)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Il collega che ha fatto accesso su questo dispositivo, o null */
export function utenteCorrente() {
  let salvato = null;
  try {
    salvato = JSON.parse(localStorage.getItem(CHIAVE_ACCESSO));
  } catch {
    return null;
  }
  if (!salvato) return null;
  // Il codice deve essere ANCORA nell'elenco (se l'hai tolto, l'accesso decade)
  const trovato = CODICI.find((c) => c.hash === salvato.hash);
  return trovato ? { nome: trovato.nome } : null;
}

/** Esce da questo dispositivo: alla prossima apertura servirà di nuovo il codice */
export function esci() {
  localStorage.removeItem(CHIAVE_ACCESSO);
  window.location.reload();
}

/** Toglie il blocco e mostra l'app */
function sblocca() {
  document.body.classList.remove('bloccato');
  document.getElementById('schermata-accesso').innerHTML = '';
}

/** Disegna la schermata con il campo del codice */
function mostraSchermataAccesso(quandoEntrato) {
  const contenitore = document.getElementById('schermata-accesso');
  contenitore.innerHTML = `
    <form class="accesso" id="modulo-accesso" novalidate>
      <img src="icons/icon-192.png" alt="" class="accesso-logo">
      <h1>Registro Lavoro</h1>
      <p class="testo-aiuto">Inserisci il tuo codice personale.</p>
      <input type="text" id="campo-codice" class="campo-codice" placeholder="XXXX-XXXX-XXXX"
             autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text">
      <p class="errore" id="errore-accesso" role="alert"></p>
      <button type="submit" class="pulsante-grande">Entra</button>
      <p class="accesso-nota">Il codice viene chiesto solo la prima volta su questo telefono.</p>
    </form>
  `;

  const campo = contenitore.querySelector('#campo-codice');
  const errore = contenitore.querySelector('#errore-accesso');
  campo.focus();

  contenitore.querySelector('#modulo-accesso').addEventListener('submit', async (evento) => {
    evento.preventDefault();

    // Troppi tentativi sbagliati di fila → aspetta
    const attesa = Math.ceil((bloccatoFinoA - Date.now()) / 1000);
    if (attesa > 0) {
      errore.textContent = `Troppi tentativi. Riprova tra ${attesa} secondi.`;
      return;
    }

    const codice = normalizzaCodice(campo.value);
    if (!codice) {
      errore.textContent = 'Scrivi il tuo codice.';
      return;
    }
    if (!window.crypto || !crypto.subtle) {
      errore.textContent = 'Questo browser non permette l\'accesso: apri l\'app dal link https.';
      return;
    }

    const hash = await impronta(codice);
    const collega = CODICI.find((c) => c.hash === hash);

    if (!collega) {
      tentativiSbagliati++;
      if (tentativiSbagliati >= MAX_TENTATIVI) {
        tentativiSbagliati = 0;
        bloccatoFinoA = Date.now() + ATTESA_SECONDI * 1000;
        errore.textContent = `Codice non valido. Attendi ${ATTESA_SECONDI} secondi.`;
      } else {
        errore.textContent = 'Codice non valido.';
      }
      campo.select();
      return;
    }

    // Codice giusto: ricordo il dispositivo (salvo l'impronta, mai il codice)
    localStorage.setItem(CHIAVE_ACCESSO, JSON.stringify({
      hash,
      nome: collega.nome,
      quando: new Date().toISOString(),
    }));
    sblocca();
    quandoEntrato();
  });
}

/**
 * Da chiamare all'avvio: se il dispositivo è già riconosciuto
 * apre subito l'app, altrimenti chiede il codice.
 * Restituisce una Promise che si risolve quando si può entrare.
 */
export function assicuraAccesso() {
  return new Promise((risolvi) => {
    if (utenteCorrente()) {
      sblocca();
      risolvi();
    } else {
      mostraSchermataAccesso(risolvi);
    }
  });
}
