/* =========================================================
   IMPOSTAZIONI.JS – schermata Impostazioni
   Per ora: scelta della squadra.
   Più avanti: schema turni, salto di riga, backup.
   ========================================================= */

import { SQUADRE, squadraIl } from './turni.js';
import { leggiImpostazioni, salvaImpostazioni } from './storage.js';
import {
  esportaJSON, condividiJSON, esportaCSV, esportaGiornateCSV, importaJSON,
  condivisionePossibile, giorniDallUltimoBackup, GIORNI_PROMEMORIA,
} from './backup.js';
import { disegnaImpostazioniTurni } from './impostazioni-turni.js';
import { creaCalendarioIcs } from './calendario-telefono.js';
import { scaricaFile } from './backup.js';
import { avviso, chiediConferma } from './dialogo.js';
import { utenteCorrente, esci } from './accesso.js';
import { protezioneHtml } from './utili.js';
import { oggiISO, formatoLungo } from './date.js';
import { htmlImpostazioniBusta, attivaImpostazioniBusta } from './bustapaga-vista.js';
import { htmlImpostazioniFerie, attivaImpostazioniFerie } from './ferie.js';
import { htmlImpostazioniGestione, attivaGestione } from './gestione.js';
import {
  installazionePossibile, installaApp, appInstallata, eIPhone, versioneOffline,
} from './pwa.js';

/**
 * Crea i 4 pulsanti A, B, C, D per scegliere la squadra.
 * La usano sia la schermata Impostazioni sia la schermata Oggi
 * (quando apri l'app per la prima volta).
 */
export function htmlSceltaSquadra(squadraAttuale) {
  const pulsanti = SQUADRE.map((s) => `
    <button type="button" class="pulsante-squadra ${s === squadraAttuale ? 'selezionata' : ''}"
            data-squadra="${s}">${s}</button>
  `).join('');
  return `<div class="griglia-squadre">${pulsanti}</div>`;
}

/**
 * Collega i pulsanti squadra dentro un contenitore:
 * quando ne tocchi uno, la squadra viene salvata.
 */
export function attivaSceltaSquadra(contenitore) {
  contenitore.querySelectorAll('.griglia-squadre .pulsante-squadra').forEach((pulsante) => {
    pulsante.addEventListener('click', () => {
      const imp = leggiImpostazioni();
      const nuova = pulsante.dataset.squadra;
      const pannello = contenitore.querySelector('#pannello-cambio-squadra');
      // Prima scelta (o schermata Oggi): salvo e basta
      if (!imp.squadra || !pannello) {
        imp.squadra = nuova;
        salvaImpostazioni(imp); // tutta l'app si aggiorna da sola
        return;
      }
      if (nuova === squadraIl(oggiISO(), imp)) { pannello.hidden = true; return; }
      // Cambio squadra: chiedo da che giorno vale
      pannello.dataset.squadra = nuova;
      pannello.querySelector('#nuova-squadra').textContent = nuova;
      pannello.hidden = false;
      pannello.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });
}

/** Il pannello "da che giorno passi alla squadra X" e l'elenco dei cambi già fatti */
function htmlCambiSquadra(imp) {
  const cambi = [...(imp.cambiSquadra || [])].sort((a, b) => a.dal.localeCompare(b.dal));
  // Il più recente per primo: è l'unico che si può annullare
  const elenco = cambi.map((c, i) => `
    <div class="riga-cambio-squadra">
      <span>Dal ${formatoLungo(c.dal)}: da <b>${c.prima}</b> a <b>${c.squadra}</b></span>
      ${i === cambi.length - 1 ? `<button type="button" class="pulsante-secondario" data-annulla-cambio="${c.dal}">Annulla</button>` : ''}
    </div>`).reverse().slice(0, 3).join('');   // nel menu solo gli ultimi 3
  const ultimo = cambi[cambi.length - 1];
  return `
    ${cambi.length ? `
      <details class="spiegazione elenco-cambi-squadra">
        <summary>Ultimi cambi squadra · dal ${formatoLungo(ultimo.dal)} in ${ultimo.squadra}</summary>
        ${elenco}
      </details>` : ''}
    <div class="pannello-modifica" id="pannello-cambio-squadra" hidden>
      <p class="etichetta">Passi alla squadra <span id="nuova-squadra"></span></p>
      <label class="campo">
        <span>Da che giorno?</span>
        <input type="date" id="data-cambio-squadra" value="${oggiISO()}">
        <small class="testo-aiuto">I giorni prima restano con la squadra di adesso, compresi recuperi e calcoli.</small>
      </label>
      <div class="riga-pulsanti">
        <button type="button" class="pulsante-secondario" data-cambio-squadra="annulla">Annulla</button>
        <button type="button" class="pulsante-primario" data-cambio-squadra="salva">Salva</button>
      </div>
    </div>`;
}

/** Collega il pannello del cambio squadra */
function attivaCambiSquadra(contenitore) {
  const pannello = contenitore.querySelector('#pannello-cambio-squadra');
  if (!pannello) return;
  pannello.querySelectorAll('[data-cambio-squadra]').forEach((b) => b.addEventListener('click', async () => {
    const imp = leggiImpostazioni();
    const nuova = pannello.dataset.squadra;
    const azione = b.dataset.cambioSquadra;
    if (azione === 'annulla') { pannello.hidden = true; return; }
    // Salva il cambio dal giorno scelto
    const dal = pannello.querySelector('#data-cambio-squadra').value;
    if (!dal) { avviso('Data mancante', 'Scegli da che giorno passi alla squadra nuova.'); return; }
    const cambi = [...(imp.cambiSquadra || [])].sort((a, b2) => a.dal.localeCompare(b2.dal));
    if (cambi.length && dal <= cambi[cambi.length - 1].dal) {
      avviso('Data non valida', `C'è già un cambio squadra dal ${formatoLungo(cambi[cambi.length - 1].dal)}: il nuovo deve venire dopo.`);
      return;
    }
    const prima = squadraIl(dal, imp);
    if (prima === nuova) { avviso('Stessa squadra', `Dal ${formatoLungo(dal)} sei già nella squadra ${nuova}.`); return; }
    imp.cambiSquadra = [...cambi, { dal, prima, squadra: nuova }];
    imp.squadra = nuova;
    salvaImpostazioni(imp);
  }));

  // Annullo l'ultimo cambio: torna la squadra di prima
  contenitore.querySelector('[data-annulla-cambio]')?.addEventListener('click', async (e) => {
    const imp = leggiImpostazioni();
    const dal = e.currentTarget.dataset.annullaCambio;
    const cambio = (imp.cambiSquadra || []).find((c) => c.dal === dal);
    if (!cambio) { disegnaImpostazioni(); return; }   // già annullato (doppio tocco)
    const ok = await chiediConferma('Annullare il cambio squadra?',
      `Dal ${formatoLungo(dal)} torni nella squadra ${cambio.prima}.`, 'Annulla cambio', false);
    if (!ok) return;
    const attuale = leggiImpostazioni();
    if (!(attuale.cambiSquadra || []).some((c) => c.dal === dal)) return;
    attuale.cambiSquadra = attuale.cambiSquadra.filter((c) => c.dal !== dal);
    attuale.squadra = cambio.prima;
    salvaImpostazioni(attuale);
  });
}

/** Testo "Ultimo backup: …" con colore verde/giallo/rosso */
function htmlStatoBackup() {
  const giorni = giorniDallUltimoBackup();
  if (giorni === null) {
    return '<p class="stato-backup rosso">● Non hai ancora fatto nessun backup</p>';
  }
  const quando = giorni === 0 ? 'oggi' : giorni === 1 ? 'ieri' : `${giorni} giorni fa`;
  const colore = giorni >= GIORNI_PROMEMORIA ? 'giallo' : 'verde';
  return `<p class="stato-backup ${colore}">● Ultimo backup: ${quando}</p>`;
}

// Tema: 'auto' segue il telefono (chiaro di giorno, scuro di sera), oppure 'chiaro' / 'scuro'
const CHIAVE_TEMA = 'registroLavoro.tema';
const telefonoChiaro = window.matchMedia('(prefers-color-scheme: light)');

/** Mette il tema giusto sulla pagina (lo legge il CSS: data-tema="chiaro") */
export function applicaTema() {
  const scelta = localStorage.getItem(CHIAVE_TEMA) || 'auto';
  const chiaro = scelta === 'chiaro' || (scelta === 'auto' && telefonoChiaro.matches);
  document.documentElement.dataset.tema = chiaro ? 'chiaro' : 'scuro';
  // Anche la barra del telefono in alto segue il tema
  document.querySelector('meta[name="theme-color"]').content = chiaro ? '#f3f5f8' : '#0d1117';
}
telefonoChiaro.addEventListener('change', applicaTema);

// Titoli dei riquadri aperti: restano aperti anche quando la schermata si ridisegna
const sezioniAperte = new Set();

/**
 * Ogni riquadro delle Impostazioni si apre e si chiude toccando il titolo.
 * Parte chiuso, così la schermata resta corta.
 */
function attivaSezioniPieghevoli(contenitore) {
  if (contenitore.dataset.pieghevoli) return;   // collegato una volta sola
  contenitore.dataset.pieghevoli = '1';
  const prepara = () => contenitore.querySelectorAll('.card').forEach((card) => {
    const titolo = card.firstElementChild;
    if (!titolo?.matches('p.etichetta') || card.classList.contains('piega')) return;
    card.classList.add('piega');
    if (sezioniAperte.has(titolo.textContent)) card.classList.add('aperta');
  });
  prepara();
  // Alcuni riquadri (tabella turni) arrivano dopo: li preparo appena compaiono
  new MutationObserver(prepara).observe(contenitore, { childList: true, subtree: true });
  contenitore.addEventListener('click', (e) => {
    const titolo = e.target.closest('.card.piega > p.etichetta:first-child');
    if (!titolo) return;
    const aperta = titolo.parentElement.classList.toggle('aperta');
    if (aperta) sezioniAperte.add(titolo.textContent);
    else sezioniAperte.delete(titolo.textContent);
  });
}

/** Apre un riquadro delle Impostazioni e ci porta lo schermo */
export function apriSezione(id) {
  const card = document.getElementById(id);
  if (!card) return;
  card.classList.add('aperta');
  if (card.firstElementChild) sezioniAperte.add(card.firstElementChild.textContent);
  card.scrollIntoView({ behavior: 'smooth' });
}

/** Disegna la schermata Impostazioni */
export function disegnaImpostazioni() {
  const contenitore = document.getElementById('contenuto-impostazioni');
  const imp = leggiImpostazioni();

  contenitore.innerHTML = `
    ${htmlImpostazioniGestione()}

    <div class="card">
      <p class="etichetta">👥 La mia squadra</p>
      <p class="testo-aiuto">Tocca la tua squadra: l'app calcolerà i tuoi turni. Se cambi squadra, ti chiedo da che giorno.</p>
      ${htmlSceltaSquadra(imp.squadra ? squadraIl(oggiISO(), imp) : null)}
      ${imp.squadra ? htmlCambiSquadra(imp) : ''}
    </div>

    <!-- Salto di riga e tabella turni: riempito da js/impostazioni-turni.js -->
    <div class="pila" id="impostazioni-turni"></div>

    ${htmlImpostazioniFerie()}

    ${htmlImpostazioniBusta()}

    <div class="card" id="sezione-backup">
      <p class="etichetta">💾 Backup dei dati</p>
      ${htmlStatoBackup()}
      <p class="testo-aiuto">
        I dati sono salvati solo su questo telefono. Fai un backup ogni tanto
        e conservalo (Drive, email, WhatsApp…): ti serve se cambi telefono
        o se cancelli i dati del browser.
      </p>
      <div class="pila-pulsanti">
        <button type="button" class="pulsante-primario" data-backup="scarica">💾 Scarica backup completo (.json)</button>
        ${condivisionePossibile()
          ? '<button type="button" class="pulsante-secondario" data-backup="condividi">📤 Invia backup (Drive, WhatsApp…)</button>'
          : ''}
        <button type="button" class="pulsante-secondario" data-backup="csv">📊 Esporta interventi per Excel (.csv)</button>
        <button type="button" class="pulsante-secondario" data-backup="csv-giornate">📅 Esporta giornate per Excel (.csv)</button>
        <button type="button" class="pulsante-secondario" data-backup="importa">📥 Ripristina da un backup…</button>
      </div>
      <!-- Campo per scegliere il file: nascosto, lo apre il pulsante "Ripristina" -->
      <input type="file" id="file-backup" accept=".json,application/json" hidden>
    </div>

    <div class="card" id="sezione-calendario-telefono">
      <p class="etichetta">📅 Turni nel calendario del telefono</p>
      <p class="testo-aiuto">
        Crea un file con i tuoi turni da aprire nel calendario dell'iPhone o di Android:
        li vedrai insieme ai tuoi appuntamenti.
      </p>
      <label class="campo">
        <span>Periodo da oggi</span>
        <select id="mesi-calendario" class="selettore">
          <option value="1">1 mese</option>
          <option value="3" selected>3 mesi</option>
          <option value="6">6 mesi</option>
          <option value="12">12 mesi</option>
        </select>
      </label>
      <label class="interruttore spazio-sopra">
        <span>Includi i giorni di riposo</span>
        <input type="checkbox" id="riposi-calendario">
        <i class="levetta"></i>
      </label>
      <button type="button" class="pulsante-primario largo spazio-sopra" id="esporta-calendario">
        📅 Crea file per il calendario (.ics)
      </button>
      <details class="spiegazione">
        <summary>Come si aggiunge al telefono?</summary>
        <p><b>iPhone:</b> apri il file scaricato (da Safari o dall'app File) e tocca
          <b>Aggiungi tutti</b>. Consiglio: scegli un calendario apposito, ad esempio "Turni".</p>
        <p><b>Android:</b> il calendario Samsung apre direttamente il file. Con Google Calendar
          vai da computer su calendar.google.com → Impostazioni → <b>Importa</b>.</p>
        <p><b>Se i turni cambiano</b> (cambi turno, ferie, nuova tabella) crea di nuovo il file.
          Per non avere doppioni, prima elimina il calendario "Turni" e ricrealo vuoto.</p>
        <p>La sincronizzazione automatica non è possibile perché l'app non usa server:
          i tuoi dati restano solo sul telefono.</p>
      </details>
    </div>

    ${htmlSezioneApp()}
  `;

  attivaSezioniPieghevoli(contenitore);
  contenitore.querySelector('#scelta-tema')?.addEventListener('change', (e) => {
    localStorage.setItem(CHIAVE_TEMA, e.target.value);
    applicaTema();
  });
  attivaSceltaSquadra(contenitore);
  attivaCambiSquadra(contenitore);
  attivaBackup(contenitore);
  attivaImpostazioniBusta(contenitore);
  attivaImpostazioniFerie(contenitore);
  attivaGestione(contenitore);
  disegnaImpostazioniTurni();

  // Turni nel calendario del telefono
  contenitore.querySelector('#esporta-calendario').addEventListener('click', () => {
    if (!leggiImpostazioni().squadra) {
      avviso('Scegli la squadra', 'Prima scegli la tua squadra, poi crea il file.');
      return;
    }
    const mesi = Number(contenitore.querySelector('#mesi-calendario').value);
    const riposi = contenitore.querySelector('#riposi-calendario').checked;
    const { testo, numeroEventi } = creaCalendarioIcs(mesi, riposi);
    scaricaFile(`turni-${oggiISO()}.ics`, testo, 'text/calendar;charset=utf-8');
    avviso('File creato 📅', `${numeroEventi} turni pronti. Aprilo per aggiungerli al calendario.`);
  });

  // Esci da questo dispositivo
  const pulsanteEsci = contenitore.querySelector('#esci-dispositivo');
  if (pulsanteEsci) {
    pulsanteEsci.addEventListener('click', async () => {
      const ok = await chiediConferma(
        'Uscire da questo telefono?',
        'Alla prossima apertura servirà di nuovo il codice. I tuoi dati restano salvati.',
        'Esci',
      );
      if (ok) esci();
    });
  }

  // Pulsante "Installa l'app" (solo se Chrome lo permette)
  const pulsanteInstalla = contenitore.querySelector('#installa-app');
  if (pulsanteInstalla) pulsanteInstalla.addEventListener('click', installaApp);

  // La versione offline la leggo dopo (richiede un attimo)
  versioneOffline().then((versione) => {
    const campo = contenitore.querySelector('#versione-offline');
    if (!campo) return;
    campo.innerHTML = versione
      ? `<span class="stato-backup verde">● Pronta per l'uso senza campo</span> <small>(versione ${versione})</small>`
      : '<span class="stato-backup giallo">● Preparazione offline in corso…</span>';
  });
}

/** Riquadro "App": installazione e stato offline */
function htmlSezioneApp() {
  let installazione;
  if (appInstallata()) {
    installazione = '<p class="testo-aiuto">✅ Stai usando l\'app installata.</p>';
  } else if (installazionePossibile()) {
    installazione = `
      <p class="testo-aiuto">Installala: avrai l'icona sulla schermata Home e si aprirà a schermo intero.</p>
      <button type="button" class="pulsante-primario largo" id="installa-app">📲 Installa l'app</button>`;
  } else if (eIPhone()) {
    installazione = `
      <p class="testo-aiuto">
        Per installarla su iPhone: in Safari tocca <b>Condividi</b> (il quadrato con la freccia)
        e poi <b>Aggiungi alla schermata Home</b>.
      </p>`;
  } else {
    installazione = `
      <p class="testo-aiuto">
        Per installarla: nel menu del browser (⋮) scegli <b>Installa app</b>
        oppure <b>Aggiungi a schermata Home</b>.
      </p>`;
  }

  const utente = utenteCorrente();
  return `
    <div class="card">
      <p class="etichetta">📱 App</p>
      <p id="versione-offline" class="riga-versione"></p>
      <label class="campo">
        <span>Tema</span>
        <select id="scelta-tema" class="selettore">
          ${[['auto', 'Come il telefono'], ['chiaro', 'Chiaro (per il sole)'], ['scuro', 'Scuro']].map(([v, t]) =>
            `<option value="${v}" ${(localStorage.getItem(CHIAVE_TEMA) || 'auto') === v ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </label>
      ${installazione}
      ${utente ? `
        <div class="riga-accesso">
          <span>👤 Accesso come <b>${protezioneHtml(utente.nome)}</b></span>
          <button type="button" class="pulsante-secondario" id="esci-dispositivo">Esci</button>
        </div>` : ''}
    </div>
  `;
}

/** Collega i pulsanti della sezione Backup */
function attivaBackup(contenitore) {
  const sceltaFile = contenitore.querySelector('#file-backup');

  contenitore.querySelectorAll('[data-backup]').forEach((pulsante) => {
    pulsante.addEventListener('click', () => {
      const azione = pulsante.dataset.backup;
      if (azione === 'scarica') esportaJSON();
      if (azione === 'condividi') condividiJSON();
      if (azione === 'csv') esportaCSV();
      if (azione === 'csv-giornate') esportaGiornateCSV();
      if (azione === 'importa') sceltaFile.click();   // apre la scelta del file
    });
  });

  // Hai scelto un file → lo importo
  sceltaFile.addEventListener('change', () => {
    const file = sceltaFile.files[0];
    if (file) importaJSON(file);
    sceltaFile.value = '';   // così puoi riscegliere lo stesso file
  });
}
