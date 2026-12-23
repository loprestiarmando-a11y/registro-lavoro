/* =========================================================
   TRASFERIMENTO.JS – passaggio dall'app vecchia a quella nuova
   Nell'app vecchia (GitHub) compare in cima a Oggi il riquadro
   "L'app si è spostata". Toccando "Trasferisci":
   1. creo un codice di trasferimento (8 caratteri)
   2. cifro TUTTI i dati del telefono con quel codice
      (compresi accesso e chiave del telefono: niente da sbloccare)
   3. li mando al servizio, che non li può leggere (vale 1 ora)
   Nell'app nuova il collega scrive il codice e i dati arrivano.
   ========================================================= */

import { credenzialiTelefono, utenteCorrente } from './accesso.js';
import { avviso, chiediConferma } from './dialogo.js';

// Indirizzo della nuova app: vuoto = riquadro spento
export const NUOVO_INDIRIZZO = 'https://registro-lavoro.registro-lavoro-turni.workers.dev';
// false = il riquadro lo vede solo Armando (per provarlo); true = tutti i colleghi
const PER_TUTTI = true;

// Colleghi che si sono già spostati nell'app nuova: a loro il promemoria non compare
const GIA_TRASFERITI = ['Lorenzo', 'Armando'];

// Lettere e numeri facili da leggere (niente 0/O, 1/I/L)
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Sono nell'app vecchia e la nuova è pronta? */
export function sonoNellAppVecchia() {
  return Boolean(NUOVO_INDIRIZZO) && !location.href.startsWith(NUOVO_INDIRIZZO);
}

/** Byte → testo base64, a pezzi (con molti dati un colpo solo si bloccherebbe) */
function base64(b) {
  const u = new Uint8Array(b);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
const esa = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

function nuovoCodice() {
  const numeri = crypto.getRandomValues(new Uint8Array(8));
  return [...numeri].map((n) => ALFABETO[n % ALFABETO.length]).join('');
}

/** Cifra i dati con il codice (stesso metodo che usa il portinaio per decifrare) */
export async function cifra(codice, testo) {
  const sale = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(codice), 'PBKDF2', false, ['deriveKey']);
  const chiave = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sale, iterations: 200000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const dati = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chiave, new TextEncoder().encode(testo));
  return { sale: base64(sale), iv: base64(iv), dati: base64(dati) };
}

/** Prepara il trasferimento: restituisce il codice da scrivere nell'app nuova */
async function preparaTrasferimento() {
  const c = credenzialiTelefono();
  if (!c) throw new Error('Questo telefono non è ancora legato al tuo codice: apri l\'app con internet e riprova.');
  const tutto = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith('registroLavoro.')) tutto[k] = localStorage.getItem(k);
  }
  const codice = nuovoCodice();
  const id = esa(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codice)));
  const pacchetto = await cifra(codice, JSON.stringify(tutto));
  const r = await fetch(`${c.url}/trasferimento/crea`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hash: c.hash, chiave: c.chiave, id, pacchetto }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.errore || 'Non riesco a collegarmi: serve internet.');
  return codice;
}

/** Il riquadro in cima a Oggi (solo nell'app vecchia) */
export function htmlRiquadroTrasferimento() {
  if (!sonoNellAppVecchia()) return '';
  if (!PER_TUTTI && credenzialiTelefono()?.nome !== 'Armando') return '';
  return `
    <details class="striscia-aperta" id="riquadro-trasferimento">
      <summary class="striscia striscia-blu"><span>🚚 L'app si è spostata: trasferisci i dati</span><span aria-hidden="true">›</span></summary>
      <div class="card card-trasferimento">
      <p class="testo-aiuto">La nuova app è più protetta. Porta i tuoi dati in 3 passi:</p>
      <ol class="testo-aiuto passi-trasferimento">
        <li>tocca <b>Trasferisci</b> e tieni a mente il codice (vale 1 ora);</li>
        <li>apri <a href="${NUOVO_INDIRIZZO}" target="_blank" rel="noopener">la nuova app</a>. Su iPhone: Condividi → <b>Aggiungi alla schermata Home</b> e aprila dall'icona;</li>
        <li>scegli <b>Codice di trasferimento</b> e scrivi il codice.</li>
      </ol>
      <div id="codice-trasferimento"></div>
      <button type="button" class="pulsante-primario largo" id="pulsante-trasferisci">🚚 Trasferisci</button>
      </div>
    </details>`;
}

export function attivaRiquadroTrasferimento(contenitore) {
  const pulsante = contenitore.querySelector('#pulsante-trasferisci');
  if (!pulsante) return;
  pulsante.addEventListener('click', async () => {
    pulsante.disabled = true;
    pulsante.textContent = 'Preparo i dati…';
    try {
      const codice = await preparaTrasferimento();
      contenitore.querySelector('#codice-trasferimento').innerHTML = `
        <p class="etichetta">Il tuo codice di trasferimento</p>
        <p class="codice-trasferimento">${codice.slice(0, 4)}-${codice.slice(4)}</p>
        <p class="testo-aiuto piccolo">Vale 1 ora e una volta sola. Se scade, tocca di nuovo Trasferisci.</p>`;
      pulsante.textContent = '🚚 Nuovo codice';
    } catch (e) {
      avviso('Trasferimento non riuscito', e.message);
      pulsante.textContent = '🚚 Trasferisci';
    }
    pulsante.disabled = false;
  });
}

/**
 * Promemoria a ogni apertura dell'app vecchia, per chi non si è ancora spostato.
 * "Trasferisci ora" apre la striscia del trasferimento in cima a Oggi.
 */
export async function ricordaTrasferimento() {
  if (!htmlRiquadroTrasferimento()) return;                 // non sono nell'app vecchia
  const nome = utenteCorrente()?.nome;
  if (!nome || GIA_TRASFERITI.includes(nome)) return;
  // C'è già il riquadro Novità: aspetto che lo chiudi, poi compare questo
  if (document.getElementById('dialogo').classList.contains('aperto')) {
    window.addEventListener('novita-chiuse', ricordaTrasferimento, { once: true });
    return;
  }
  const si = await chiediConferma('🚚 Passa alla nuova app',
    'Questa app verrà sostituita da quella nuova, più protetta. Porta i tuoi dati adesso: ci vogliono 2 minuti e non perdi niente.',
    'Trasferisci ora', false);
  if (!si) return;
  window.dispatchEvent(new CustomEvent('vai-a-schermata', { detail: 'schermata-oggi' }));
  const riquadro = document.getElementById('riquadro-trasferimento');
  if (riquadro) {
    riquadro.open = true;
    riquadro.scrollIntoView({ behavior: 'smooth' });
  }
}
