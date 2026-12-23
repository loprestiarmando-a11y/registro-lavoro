/* =========================================================
   APP.JS – punto di partenza dell'app
   Si occupa di:
   - cambiare schermata quando tocchi un pulsante in basso
   - aggiornare il titolo in alto
   ========================================================= */

import { leggiImpostazioni, chiediSpazioPersistente } from './storage.js';
import { disegnaHome } from './home.js';
import { disegnaCalendario } from './calendario.js';
import { disegnaImpostazioni, apriSezione, applicaTema } from './impostazioni.js';
import { disegnaStorico } from './storico.js';
import { disegnaRiepilogo } from './riepilogo.js';
import { disegnaBusta } from './bustapaga-vista.js';
import { avviaServiceWorker } from './pwa.js';
import { assicuraAccesso } from './accesso.js';
import { mostraNovitaSeServe } from './novita.js';
import { ricordaTrasferimento } from './trasferimento.js';
import { squadraIl } from './turni.js';
import { oggiISO } from './date.js';

// Prendo dalla pagina tutti i pulsanti della barra in basso e tutte le schermate
const pulsantiNav = document.querySelectorAll('.nav-pulsante');
const schermate   = document.querySelectorAll('.schermata');
const titolo      = document.getElementById('titolo-schermata');

/**
 * Mostra la schermata con l'id indicato e nasconde le altre.
 * @param {string} idSchermata - per esempio "schermata-calendario"
 */
function mostraSchermata(idSchermata) {
  // 1. Attivo solo la schermata giusta
  schermate.forEach((s) => {
    s.classList.toggle('attiva', s.id === idSchermata);
  });

  // 2. Evidenzio solo il pulsante giusto nella barra in basso
  pulsantiNav.forEach((p) => {
    p.classList.toggle('attivo', p.dataset.schermata === idSchermata);
  });

  // 3. Aggiorno il titolo in alto (lo leggo dall'attributo data-titolo)
  const schermata = document.getElementById(idSchermata);
  titolo.textContent = schermata.dataset.titolo;

  // 4. Torno in cima alla pagina
  window.scrollTo(0, 0);
}

// Quando tocchi un pulsante della barra, apro la sua schermata
pulsantiNav.forEach((pulsante) => {
  pulsante.addEventListener('click', () => {
    mostraSchermata(pulsante.dataset.schermata);
  });
});

/**
 * Ridisegna tutte le schermate con i dati aggiornati.
 * Viene chiamata all'avvio e ogni volta che salvi qualcosa.
 */
function aggiornaTutto() {
  const imp = leggiImpostazioni();
  // La squadra di oggi (dopo un cambio squadra può essere diversa da quella di prima)
  document.getElementById('badge-squadra').textContent =
    imp.squadra ? `Squadra ${squadraIl(oggiISO(), imp)}` : 'Squadra –';

  disegnaHome();
  disegnaCalendario();
  disegnaStorico();
  disegnaRiepilogo();
  disegnaBusta();
  disegnaImpostazioni();
}

// Un'altra schermata chiede di aprirne una (es. promemoria → Impostazioni)
window.addEventListener('vai-a-schermata', (evento) => {
  mostraSchermata(evento.detail);
  if (evento.detail === 'schermata-impostazioni') {
    apriSezione('sezione-backup');
  }
});

// Quando un file salva dei dati, lancia "dati-aggiornati": io ridisegno tutto
window.addEventListener('dati-aggiornati', aggiornaTutto);

// ---- Avvio dell'app ----
applicaTema();          // chiaro o scuro, prima di tutto il resto
avviaServiceWorker();   // offline + aggiornamenti automatici (anche prima dell'accesso)

// Prima il codice personale (o il dispositivo già riconosciuto), poi l'app
assicuraAccesso().then(() => {
  aggiornaTutto();
  chiediSpazioPersistente();
  mostraNovitaSeServe();   // riquadro "Novità" solo la prima volta dopo un aggiornamento
  ricordaTrasferimento();  // app vecchia: promemoria per passare a quella nuova
});
