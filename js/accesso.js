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

// ---- Codice legato a UN telefono (servizio Cloudflare, vedi server/) ----
// Indirizzo del servizio: vuoto = controllo spento (l'app funziona come prima)
const URL_CONTROLLO = 'https://registro-lavoro-accesso.registro-lavoro-turni.workers.dev';
// La chiave segreta di questo telefono: resta anche se esci, così rientri dallo stesso telefono
const CHIAVE_TELEFONO = 'registroLavoro.chiaveTelefono';
// Messaggio da mostrare sulla schermata del codice dopo un blocco
const CHIAVE_MESSAGGIO = 'registroLavoro.messaggioAccesso';
// Ogni quanto ricontrollo mentre l'app resta aperta
const OGNI_QUANTO_CONTROLLO = 10 * 60 * 1000;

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

/** Descrizione del telefono per la pagina di Armando (es. "iPhone · Safari · app installata") */
function descriviTelefono() {
  const ua = navigator.userAgent;
  const sistema = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'PC Windows' : /Mac/.test(ua) ? 'Mac' : 'Dispositivo';
  const browser = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\//.test(ua) ? 'Edge'
    : /CriOS|Chrome/.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'browser';
  const installata = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone;
  return `${sistema} · ${browser}${installata ? ' · app installata' : ''}`;
}

/** Chiede qualcosa al servizio; restituisce { stato, dati } oppure null se manca internet */
async function chiamaServizio(percorso, corpo) {
  try {
    const r = await fetch(`${URL_CONTROLLO}${percorso}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    return { stato: r.status, dati: await r.json().catch(() => ({})) };
  } catch {
    return null;   // niente internet (o servizio irraggiungibile)
  }
}

/** Dati salvati dell'accesso, o null */
function accessoSalvato() {
  try {
    return JSON.parse(localStorage.getItem(CHIAVE_ACCESSO));
  } catch {
    return null;
  }
}

/** Il codice non vale più su questo telefono: torno alla schermata del codice */
function revocaAccesso(messaggio) {
  localStorage.removeItem(CHIAVE_ACCESSO);
  if (messaggio) sessionStorage.setItem(CHIAVE_MESSAGGIO, messaggio);
  window.location.reload();
}

/**
 * Controllo in sottofondo: il codice è ancora legato a QUESTO telefono?
 * Senza internet non faccio niente (l'app continua a funzionare offline).
 */
let ultimoControllo = 0;
async function controllaTelefono() {
  if (!URL_CONTROLLO) return;
  const salvato = accessoSalvato();
  const chiave = localStorage.getItem(CHIAVE_TELEFONO);
  if (!salvato || !chiave) return;
  if (Date.now() - ultimoControllo < 30 * 1000) return;
  ultimoControllo = Date.now();
  const risposta = await chiamaServizio('/controlla', { hash: salvato.hash, chiave });
  if (!risposta) return;
  if (risposta.stato === 401 || risposta.stato === 403) {
    revocaAccesso(risposta.dati.errore || 'Inserisci di nuovo il tuo codice personale.');
  }
}

/** Avvia i controlli: ora, quando torna internet, quando riapri l'app e ogni 10 minuti */
function avviaControlli() {
  if (!URL_CONTROLLO) return;
  controllaTelefono();
  window.addEventListener('online', controllaTelefono);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') controllaTelefono();
  });
  setInterval(controllaTelefono, OGNI_QUANTO_CONTROLLO);
}

/**
 * Per la gestione dei telefoni (solo amministratore): indirizzo del servizio
 * e credenziali di questo telefono, oppure null se il controllo è spento.
 */
export function credenzialiTelefono() {
  const salvato = accessoSalvato();
  const chiave = localStorage.getItem(CHIAVE_TELEFONO);
  if (!URL_CONTROLLO || !salvato || !chiave) return null;
  return { url: URL_CONTROLLO, hash: salvato.hash, chiave, nome: salvato.nome };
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
  // Messaggio lasciato da un blocco (es. "codice usato su un altro telefono")
  const messaggio = sessionStorage.getItem(CHIAVE_MESSAGGIO);
  if (messaggio) {
    errore.textContent = messaggio;
    sessionStorage.removeItem(CHIAVE_MESSAGGIO);
  }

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

    // Codice giusto: se il controllo è attivo, lo lego a questo telefono
    if (URL_CONTROLLO) {
      const pulsante = contenitore.querySelector('button[type="submit"]');
      pulsante.disabled = true;
      errore.textContent = '';
      const risposta = await chiamaServizio('/attiva', {
        codice,
        chiave: localStorage.getItem(CHIAVE_TELEFONO) || '',
        dispositivo: descriviTelefono(),
      });
      pulsante.disabled = false;
      if (!risposta) {
        errore.textContent = 'Per il primo accesso serve internet: riprova quando hai campo.';
        return;
      }
      if (risposta.stato !== 200) {
        errore.textContent = risposta.dati.errore || 'Accesso non riuscito, riprova.';
        return;
      }
      localStorage.setItem(CHIAVE_TELEFONO, risposta.dati.chiave);
    }

    // Ricordo il dispositivo (salvo l'impronta, mai il codice)
    localStorage.setItem(CHIAVE_ACCESSO, JSON.stringify({
      hash,
      nome: collega.nome,
      quando: new Date().toISOString(),
    }));
    sblocca();
    avviaControlli();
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
    // Con il controllo attivo serve anche la chiave del telefono:
    // chi era già entrato prima deve riscrivere il codice una volta
    const manca = URL_CONTROLLO && utenteCorrente() && !localStorage.getItem(CHIAVE_TELEFONO);
    if (manca) {
      sessionStorage.setItem(CHIAVE_MESSAGGIO,
        'Per sicurezza ora il codice vale su un solo telefono: scrivilo di nuovo (solo questa volta, serve internet).');
    }
    if (utenteCorrente() && !manca) {
      sblocca();
      avviaControlli();
      risolvi();
    } else {
      mostraSchermataAccesso(risolvi);
    }
  });
}
