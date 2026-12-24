/* =========================================================
   APP.JS – punto di partenza dell'app
   Si occupa di:
   - cambiare schermata (barra in basso e tasto Indietro)
   - ridisegnare le schermate quando i dati o il giorno cambiano
   ========================================================= */

import { leggiImpostazioni, chiediSpazioPersistente } from './storage.js';
import { disegnaHome } from './home.js';
import { disegnaCalendario, cambiaGiorno } from './calendario.js';
import { disegnaImpostazioni, apriSezione, applicaTema } from './impostazioni.js';
import { disegnaStorico } from './storico.js';
import { apriModulo } from './interventi.js';
import { disegnaRiepilogo } from './riepilogo.js';
import { disegnaBusta } from './bustapaga-vista.js';
import { avviaServiceWorker } from './pwa.js';
import { assicuraAccesso } from './accesso.js';
import { mostraNovitaSeServe } from './novita.js';
import { ricordaTrasferimento } from './trasferimento.js';
import { avviso, chiudiDialogo } from './dialogo.js';
import { squadraIl } from './turni.js';
import { oggiISO } from './date.js';

// Prendo dalla pagina tutti i pulsanti della barra in basso e tutte le schermate
const pulsantiNav = document.querySelectorAll('.nav-pulsante');
const schermate   = document.querySelectorAll('.schermata');
const titolo      = document.getElementById('titolo-schermata');

// Chi disegna ogni schermata
const DISEGNA = {
  'schermata-oggi': disegnaHome,
  'schermata-calendario': disegnaCalendario,
  'schermata-storico': disegnaStorico,
  'schermata-riepilogo': disegnaRiepilogo,
  'schermata-busta': disegnaBusta,
  'schermata-impostazioni': disegnaImpostazioni,
};
const daRidisegnare = new Set();   // schermate nascoste con dati vecchi: le disegno quando le apri
let schermataAttiva = 'schermata-oggi';

/** Disegna la schermata aperta, se i suoi dati sono vecchi */
function disegnaAttiva() {
  if (daRidisegnare.delete(schermataAttiva)) DISEGNA[schermataAttiva]();
}

/**
 * Mostra la schermata con l'id indicato e nasconde le altre.
 * @param {string} idSchermata - per esempio "schermata-calendario"
 */
function mostraSchermata(idSchermata) {
  schermataAttiva = idSchermata;
  // 1. Attivo solo la schermata giusta
  schermate.forEach((s) => {
    s.classList.toggle('attiva', s.id === idSchermata);
  });

  // 2. Evidenzio solo il pulsante giusto nella barra in basso
  pulsantiNav.forEach((p) => {
    const attivo = p.dataset.schermata === idSchermata;
    p.classList.toggle('attivo', attivo);
    if (attivo) p.setAttribute('aria-current', 'page');
    else p.removeAttribute('aria-current');
  });

  // 3. Aggiorno il titolo in alto (lo leggo dall'attributo data-titolo)
  const schermata = document.getElementById(idSchermata);
  titolo.textContent = schermata.dataset.titolo;

  // 4. La disegno se serve e torno in cima alla pagina
  disegnaAttiva();
  window.scrollTo(0, 0);
}

/**
 * Apre una schermata tenendo in ordine il tasto Indietro del telefono:
 * da qualsiasi schermata torna a Oggi, e solo da Oggi esce dall'app.
 */
function vaiA(idSchermata) {
  if (idSchermata === schermataAttiva) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const stato = { schermata: idSchermata };
  if (idSchermata === 'schermata-oggi' && history.state?.schermata) {
    history.back();   // "popstate" qui sotto mostra Oggi
    return;
  }
  if (history.state?.schermata) history.replaceState(stato, '');
  else history.pushState(stato, '');
  mostraSchermata(idSchermata);
}

window.addEventListener('popstate', (evento) => {
  chiudiDialogo();   // una domanda rimasta aperta non deve finire su un'altra schermata
  const id = evento.state?.schermata || 'schermata-oggi';
  if (id !== schermataAttiva) mostraSchermata(id);   // uguale = si è chiuso solo il modulo
});

// Quando tocchi un pulsante della barra, apro la sua schermata
pulsantiNav.forEach((pulsante) => {
  pulsante.addEventListener('click', () => vaiA(pulsante.dataset.schermata));
});

/**
 * I dati sono cambiati: ridisegno subito la schermata aperta,
 * le altre quando le apri (così salvare è immediato).
 */
function aggiornaTutto() {
  const imp = leggiImpostazioni();
  // La squadra di oggi (dopo un cambio squadra può essere diversa da quella di prima)
  document.getElementById('badge-squadra').textContent =
    imp.squadra ? `Squadra ${squadraIl(oggiISO(), imp)}` : 'Squadra –';

  Object.keys(DISEGNA).forEach((id) => daRidisegnare.add(id));
  disegnaAttiva();
}

// Un'altra schermata chiede di aprirne una (es. promemoria → Impostazioni)
window.addEventListener('vai-a-schermata', (evento) => {
  if (evento.detail !== schermataAttiva) vaiA(evento.detail);
  if (evento.detail === 'schermata-impostazioni') {
    apriSezione('sezione-backup');
  }
});

// Memoria del telefono piena: lo dico subito, così non perdi dati senza saperlo
window.addEventListener('salvataggio-fallito', () => {
  avviso('Salvataggio non riuscito',
    'La memoria del telefono per l\'app è piena: l\'ultima modifica NON è stata salvata. Fai un backup da Impostazioni e libera spazio sul telefono.');
});

/** Passata la mezzanotte con l'app aperta: aggiorno "Oggi" (turno, scadenze, saldi) */
let giornoMostrato = oggiISO();
function controllaGiorno() {
  if (giornoMostrato === oggiISO()) return;
  cambiaGiorno(giornoMostrato);
  giornoMostrato = oggiISO();
  aggiornaTutto();
}

// Quando un file salva dei dati, lancia "dati-aggiornati": io ridisegno tutto
window.addEventListener('dati-aggiornati', aggiornaTutto);

// ---- Avvio dell'app ----
applicaTema();          // chiaro o scuro, prima di tutto il resto
avviaServiceWorker();   // offline + aggiornamenti automatici (anche prima dell'accesso)

// Prima il codice personale (o il dispositivo già riconosciuto), poi l'app
assicuraAccesso().then(() => {
  aggiornaTutto();
  // Se l'app si è ricaricata per un aggiornamento, resto dov'eri
  if (DISEGNA[history.state?.schermata]) mostraSchermata(history.state.schermata);
  else if (history.state) history.replaceState(null, '');
  // Tenendo premuta l'icona dell'app (Android) → "Nuovo intervento"
  if (new URLSearchParams(location.search).get('azione') === 'nuovo') {
    history.replaceState(null, '', location.pathname);
    apriModulo();
  }
  document.addEventListener('visibilitychange', controllaGiorno);
  setInterval(controllaGiorno, 60000);
  chiediSpazioPersistente();
  mostraNovitaSeServe();   // riquadro "Novità" solo la prima volta dopo un aggiornamento
  ricordaTrasferimento();  // app vecchia: promemoria per passare a quella nuova
});
